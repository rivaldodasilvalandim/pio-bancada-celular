// Pio-Bancada - Ordens de Serviço (versão de servidor)
// Criado por Rivaldo Landim. Node.js sem dependências externas + SQLite (node:sqlite).
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const net = require('net');
const tls = require('tls');
const zlib = require('zlib');

const PORT = parseInt(process.env.PORT || '3211', 10);
const DEFAULT_COMPANY_NAME = 'Pio-Bancada Celular'; // marca padrão; pessoa troca em Configurações → Emitente
const DEFAULT_COMPANY_LOGO = '/logo.png'; // logo padrão do Pio-Bancada (pessoa troca em Configurações → Emitente)
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const PUBLIC_DIR = path.join(__dirname, 'public');
fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(path.join(DATA_DIR, 'backups'), { recursive: true });
const BIOS_DIR = path.join(DATA_DIR, 'bios');
fs.mkdirSync(BIOS_DIR, { recursive: true }); // arquivos .bin/.rom do Banco de BIOS
const BOARDVIEW_DIR = path.join(DATA_DIR, 'boardviews');
const MODEL_PHOTO_DIR = path.join(DATA_DIR, 'model-photos');
fs.mkdirSync(MODEL_PHOTO_DIR, { recursive: true }); // fotos de modelo em disco, fora do JSON do registro
fs.mkdirSync(BOARDVIEW_DIR, { recursive: true }); // arquivos .brd/.bv/.pdf do Banco de Boardviews

// ---------- Banco de dados (SQLite; fallback JSON se node:sqlite indisponível) ----------
let db = null;
const dbFile = path.join(DATA_DIR, 'landim.db');
const dbExisted = (() => { try { return fs.statSync(dbFile).size > 0; } catch (e) { return false; } })();
try {
  const { DatabaseSync } = require('node:sqlite');
  db = new DatabaseSync(dbFile);
  // WAL + FULL: fechar/matar o processo no meio de uma gravação (ex.: o
  // instalador encerrando a versão antiga) não corrompe nem perde a senha.
  try { db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; PRAGMA cache_size=-4000; PRAGMA mmap_size=0; PRAGMA temp_store=FILE;'); } catch (e) {}
  if (dbExisted) {
    const chk = db.prepare('PRAGMA quick_check(1)').get();
    const verdict = chk ? String(Object.values(chk)[0]) : '';
    if (verdict && verdict !== 'ok') throw new Error('integridade do banco: ' + verdict);
  }
  db.exec(`CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT);
           CREATE TABLE IF NOT EXISTS col (name TEXT, id INTEGER, json TEXT, PRIMARY KEY(name,id));
           CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, expires INTEGER);`);
  // Sessões por usuário (administrador + usuários criados em Configurações → Usuários)
  try {
    const cols = db.prepare('PRAGMA table_info(sessions)').all().map(r => r.name);
    if (!cols.includes('user_id')) db.exec('ALTER TABLE sessions ADD COLUMN user_id TEXT');
  } catch (e) {}
} catch (e) {
  // NUNCA cair num banco JSON vazio por cima de um banco existente: era isso
  // que fazia o programa pedir "crie a senha do administrador" de novo como
  // se os dados tivessem sumido. Se o banco existe e não abre, para com
  // erro claro (os dados continuam no disco, intactos).
  if (dbExisted) {
    console.error('ERRO: o banco de dados existente (' + dbFile + ') não pôde ser aberto: ' + e.message);
    console.error('Os dados NÃO foram apagados. Feche o programa, confira se outro processo/antivírus está segurando o arquivo e abra de novo. Se continuar, restaure um backup da pasta backups.');
    throw e;
  }
  db = null;
}
const jsonFile = path.join(DATA_DIR, 'landim.json');
let jsonStore = { kv: {}, col: {}, sessions: {} };
if (!db && fs.existsSync(jsonFile)) { try { jsonStore = JSON.parse(fs.readFileSync(jsonFile, 'utf8')); } catch (e) {} }
function persistJson() { if (!db) fs.writeFileSync(jsonFile + '.tmp', JSON.stringify(jsonStore)), fs.renameSync(jsonFile + '.tmp', jsonFile); }


// ---------- Correção de mojibake (texto duplamente codificado) ----------
// Causa: parte dos dados do MAP-OS já está gravada duplamente codificada no
// banco dele (ex.: "CartÃ£o de CrÃ©dito", "Fatura de OS NÂº: 1" no backup da
// SysGO), embora as tabelas sejam utf8mb4. A exportação/sincronização traz o
// texto fielmente, então corrigimos aqui: se a string tem marcas típicas
// (Ã£ Ã© Ãº Âº etc.), tentamos reinterpretar os bytes latin1/cp1252 como
// UTF-8 e só aceitamos se o resultado for UTF-8 válido e tiver menos marcas.
// Texto correto (sem marcas, ou que não decodifica) fica intacto.
const MOJIBAKE_RE = /Ã[\u0080-\u00BF]|Â[\u0080-\u00BFºª°]|â€|Ãƒ|Ã‚/g;
const CP1252_EXTRA = {'€':0x80,'‚':0x82,'ƒ':0x83,'„':0x84,'…':0x85,'†':0x86,'‡':0x87,'ˆ':0x88,'‰':0x89,'Š':0x8A,'‹':0x8B,'Œ':0x8C,'Ž':0x8E,'‘':0x91,'’':0x92,'“':0x93,'”':0x94,'•':0x95,'–':0x96,'—':0x97,'˜':0x98,'™':0x99,'š':0x9A,'›':0x9B,'œ':0x9C,'ž':0x9E,'Ÿ':0x9F};
function mojibakeCount(s){ const m=String(s).match(MOJIBAKE_RE); return m?m.length:0; }
function fixMojibakeText(s){
  if(typeof s!=='string' || !mojibakeCount(s) || s.startsWith('data:')) return s;
  let cur=s;
  for(let pass=0; pass<2 && mojibakeCount(cur); pass++){
    const bytes=[];
    for(const ch of cur){
      const code=ch.codePointAt(0);
      if(code<=0xFF) bytes.push(code);
      else if(CP1252_EXTRA[ch]!=null) bytes.push(CP1252_EXTRA[ch]);
      else return s; // caractere fora de latin1/cp1252: não é mojibake simples
    }
    let decoded;
    try{ decoded=new TextDecoder('utf-8',{fatal:true}).decode(new Uint8Array(bytes)); }
    catch(e){ return s; }
    if(decoded.includes('\uFFFD') || mojibakeCount(decoded)>=mojibakeCount(cur)) return s;
    cur=decoded;
  }
  return cur;
}
const MOJIBAKE_SKIP_KEYS=new Set(['photoUrl','imageUrl','equipmentImageUrl','photoBefore','photoAfter','signature','techSignature','portalToken','portalShortCode','portalLogo','profilePhoto','passwordEnc','modelPhoto','photo']);
function fixMojibakeDeep(v,key){
  if(typeof v==='string') return MOJIBAKE_SKIP_KEYS.has(key)?v:fixMojibakeText(v);
  if(Array.isArray(v)) return v.map(x=>fixMojibakeDeep(x,key));
  if(v && typeof v==='object'){ const o={}; for(const k of Object.keys(v)) o[k]=fixMojibakeDeep(v[k],k); return o; }
  return v;
}

const COLLECTIONS = ['clients', 'services', 'products', 'orders', 'sales', 'finance', 'stock_moves', 'visits', 'reminders', 'bios', 'boardviews', 'loans', 'used_items', 'contracts', 'tasks', 'time_entries', 'chat_messages', 'coupons', 'returns', 'budgets'];
// Configurações que NUNCA sincronizam nem vão para backup/importação.
const SECRET_SETTING_KEYS = ['geminiApiKey','iaApiKey','cloudSyncToken','cloudSyncConfig','telegramApiId','telegramApiHash','telegramSession','telegramConfig','mpAccessToken','mpConfig','mercadoPagoToken','adminHash','password','emailConfig','smtpPassword','emailPassword','users'];
function sanitizeSettings(obj) {
  const st = Object.assign({}, obj || {});
  for (const k of SECRET_SETTING_KEYS) delete st[k];
  // Foto de perfil: só data URL de imagem pequena (redimensionada no cliente)
  if (st.profilePhoto && !(typeof st.profilePhoto === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(st.profilePhoto) && st.profilePhoto.length <= 600000)) delete st.profilePhoto;
  // Assinatura padrão do técnico: mesmo cuidado (data URL de imagem pequena)
  if (st.companyLogo && !(typeof st.companyLogo === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(st.companyLogo) && st.companyLogo.length <= 900000)) delete st.companyLogo;
  // Foto/logo própria do portal do cliente (cabeçalho editável em Configurações → Emitente)
  if (st.portalLogo && !(typeof st.portalLogo === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(st.portalLogo) && st.portalLogo.length <= 900000)) delete st.portalLogo;
  for (const [k, max] of [['portalTitle', 80], ['portalSubtitle', 140], ['portalFooter', 200]]) {
    if (st[k] != null) { st[k] = String(st[k]).slice(0, max); if (!st[k].trim()) delete st[k]; }
  }
  // Endereço público dos links do portal/WhatsApp (settings.publicUrl):
  // só http/https, guardado como origem (sem caminho), sincroniza/backup.
  if (st.publicUrl != null) {
    let text = String(st.publicUrl).trim();
    if (text && !/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) text = 'http://' + text;
    try { const u = new URL(text); st.publicUrl = /^https?:$/.test(u.protocol) ? u.origin : ''; }
    catch (e) { st.publicUrl = ''; }
    if (!st.publicUrl) delete st.publicUrl;
  }
  if (st.techSignature && !(typeof st.techSignature === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(st.techSignature) && st.techSignature.length <= 600000)) delete st.techSignature;
  return st;
}
function kvGet(k) {
  if (db) { const r = db.prepare('SELECT v FROM kv WHERE k=?').get(k); return r ? JSON.parse(r.v) : null; }
  return jsonStore.kv[k] ?? null;
}
function kvSet(k, v) {
  if (k === 'settings') v = fixMojibakeDeep(v);
  if (db) db.prepare('INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(k, JSON.stringify(v));
  else { jsonStore.kv[k] = v; persistJson(); }
}
const _stmtCache = new Map();
function stmt(sql) { let st = _stmtCache.get(sql); if (!st) { st = db.prepare(sql); if (_stmtCache.size > 64) _stmtCache.clear(); _stmtCache.set(sql, st); } return st; }
function colAll(name) {
  if (db) { const out = []; for (const r of stmt('SELECT json FROM col WHERE name=? ORDER BY id').iterate(name)) out.push(JSON.parse(r.json)); return out; }
  return Object.values(jsonStore.col[name] || {}).sort((a, b) => a.id - b.id);
}
// Leitura pontual sem parsear a coleção inteira (fotos/base64 pesavam muito).
function colGet(name, id) {
  if (db) { const r = stmt('SELECT json FROM col WHERE name=? AND id=?').get(name, id); return r ? JSON.parse(r.json) : null; }
  return (jsonStore.col[name] || {})[id] || null;
}
function colCount(name) {
  if (db) return stmt('SELECT COUNT(*) AS n FROM col WHERE name=?').get(name).n;
  return Object.keys(jsonStore.col[name] || {}).length;
}
function colIds(name) {
  if (db) { const out = []; for (const r of stmt('SELECT id FROM col WHERE name=? ORDER BY id').iterate(name)) out.push(r.id); return out; }
  return Object.keys(jsonStore.col[name] || {}).map(Number).sort((a, b) => a - b);
}
function colPage(name, limit, offset) {
  if (db) { const out = []; for (const r of stmt('SELECT json FROM col WHERE name=? ORDER BY id LIMIT ? OFFSET ?').iterate(name, limit, offset)) out.push(JSON.parse(r.json)); return out; }
  return colAll(name).slice(offset, offset + limit);
}
// Foto de modelo (BIOS/boardview) guardada em DISCO, não no JSON do registro:
// com centenas de fotos em base64 o banco passava de 90 MB e cada listagem
// parseava tudo de novo, derrubando servidor pequeno. No registro ficam só
// hasModelPhoto/modelPhotoHash/modelPhotoSize/modelPhotoType (compatível com
// sincronização e backup antigos, que continuam recebendo a foto separada).
const MODEL_PHOTO_EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };
function modelPhotoFile(col, id) {
  for (const e of Object.values(MODEL_PHOTO_EXT)) { const f = path.join(MODEL_PHOTO_DIR, col + '-' + id + e); if (fs.existsSync(f)) return f; }
  return null;
}
function saveModelPhoto(col, id, dataUrl) {
  const m = String(dataUrl || '').match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!m) return null;
  const old = modelPhotoFile(col, id); if (old) fs.unlinkSync(old);
  fs.writeFileSync(path.join(MODEL_PHOTO_DIR, col + '-' + id + MODEL_PHOTO_EXT[m[1]]), Buffer.from(m[2], 'base64'));
  return { hasModelPhoto: true, modelPhotoHash: crypto.createHash('sha256').update(String(dataUrl)).digest('hex'),
    modelPhotoSize: String(dataUrl).length, modelPhotoType: m[1] };
}
function deleteModelPhoto(col, id) { const f = modelPhotoFile(col, id); if (f) fs.unlinkSync(f); }
function modelPhotoDataUrl(col, rec) {
  if (!rec) return '';
  if (rec.modelPhoto) return rec.modelPhoto; // registro antigo ainda não migrado
  const f = modelPhotoFile(col, rec.id); if (!f) return '';
  const type = rec.modelPhotoType || (f.endsWith('.png') ? 'image/png' : f.endsWith('.webp') ? 'image/webp' : 'image/jpeg');
  return 'data:' + type + ';base64,' + fs.readFileSync(f).toString('base64');
}
function syncDeviceId() {
  let id = kvGet('syncDeviceId');
  if (!id) { id = crypto.randomBytes(6).toString('hex'); kvSet('syncDeviceId', id); }
  return id;
}
function newSyncUid() { return syncDeviceId() + ':' + crypto.randomBytes(8).toString('hex'); }
function legacySyncUid(name, id) { return 'legacy:' + name + ':' + id; }
function colPut(name, obj) {
  obj = fixMojibakeDeep(obj);
  const isNewId = !obj.id;
  if (isNewId) { obj.id = db ? (stmt('SELECT COALESCE(MAX(id),0) AS m FROM col WHERE name=?').get(name).m + 1) : (colIds(name).pop() || 0) + 1; }
  // Identidade de sincronização: registro novo ganha UID único deste ambiente
  // (evita colisão quando PC e nuvem criam registros ao mesmo tempo, pois os
  // dois usariam o mesmo número). Registro com número já existente/importado
  // ganha UID "legacy" determinístico, igual nos dois lados.
  if (!obj.syncUid) obj.syncUid = isNewId ? newSyncUid() : legacySyncUid(name, obj.id);
  if ((name === 'bios' || name === 'boardviews') && 'modelPhoto' in obj) {
    if (obj.modelPhoto) { const meta = saveModelPhoto(name, obj.id, obj.modelPhoto); if (meta) Object.assign(obj, meta); }
    else { deleteModelPhoto(name, obj.id); obj.hasModelPhoto = false; delete obj.modelPhotoHash; delete obj.modelPhotoSize; delete obj.modelPhotoType; }
    delete obj.modelPhoto;
  }
  if (db) db.prepare('INSERT INTO col(name,id,json) VALUES(?,?,?) ON CONFLICT(name,id) DO UPDATE SET json=excluded.json').run(name, obj.id, JSON.stringify(obj));
  else { (jsonStore.col[name] ||= {})[obj.id] = obj; persistJson(); }
  return obj;
}
function colDel(name, id) {
  if (db) db.prepare('DELETE FROM col WHERE name=? AND id=?').run(name, id);
  else { delete (jsonStore.col[name] || {})[id]; persistJson(); }
}
function colClear(name) {
  if (db) db.prepare('DELETE FROM col WHERE name=?').run(name);
  else { jsonStore.col[name] = {}; persistJson(); }
}

// Migração de memória: tira fotos de modelo em base64 de dentro dos
// registros e grava em disco, uma linha por vez (sem carregar tudo).
(function externalizeModelPhotos(){
  try{
    let moved=0;
    for(const c of ['bios','boardviews']){
      if(db){
        const rows=[...stmt("SELECT id,json FROM col WHERE name=? AND json LIKE '%\"modelPhoto\":\"data:%'").iterate(c)];
        for(const r of rows){ const rec=JSON.parse(r.json); const meta=saveModelPhoto(c,rec.id,rec.modelPhoto);
          if(meta){ Object.assign(rec,meta); delete rec.modelPhoto;
            stmt('UPDATE col SET json=? WHERE name=? AND id=?').run(JSON.stringify(rec),c,rec.id); moved++; } }
      } else {
        for(const rec of Object.values(jsonStore.col[c]||{})){ if(rec.modelPhoto){ const meta=saveModelPhoto(c,rec.id,rec.modelPhoto);
          if(meta){ Object.assign(rec,meta); delete rec.modelPhoto; moved++; } } }
        if(moved) persistJson();
      }
    }
    if(moved){ console.log('Fotos de modelo movidas para disco:',moved); if(db&&moved>20){ try{db.exec('VACUUM');}catch(e){} } }
  }catch(e){ console.error('Migração de fotos de modelo falhou (sistema segue):',e.message); }
})();

// Migração segura dos dados já gravados com mojibake: roda na abertura,
// corrige todas as coleções e as settings, e só regrava o que mudou.
// Idempotente: texto já correto não é tocado.
(function fixStoredMojibake(){
  try{
    let changed=0;
    for(const c of COLLECTIONS){
      for(const row of colAll(c)){
        const fixed=fixMojibakeDeep(row);
        if(JSON.stringify(fixed)!==JSON.stringify(row)){ colPut(c,fixed); changed++; }
      }
    }
    const st=kvGet('settings');
    if(st){ const fixed=fixMojibakeDeep(st); if(JSON.stringify(fixed)!==JSON.stringify(st)){ kvSet('settings',fixed); changed++; } }
    if(changed) console.log('Mojibake corrigido em',changed,'registro(s)/settings.');
  }catch(e){ console.error('Correção de mojibake falhou (sistema segue):',e.message); }
})();

// Migração de identidade de sincronização: registros antigos ganham UID
// legacy determinístico (mesmo nos dois lados) sem mexer no updatedAt.
(function ensureSyncUids(){
  try{
    let changed=0;
    for(const c of COLLECTIONS){
      for(const row of colAll(c)){
        if(!row.syncUid){ row.syncUid=legacySyncUid(c,row.id); colPut(c,row); changed++; }
      }
    }
    if(changed) console.log('UID de sincronização criado em',changed,'registro(s).');
  }catch(e){ console.error('Migração de UID de sincronização falhou (sistema segue):',e.message); }
})();

// ---------- Autenticação ----------
function hashPassword(pw, salt) {
  salt = salt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(pw, salt, 64).toString('hex');
  return salt + ':' + hash;
}
function checkPassword(pw, stored) {
  if (!stored) return false;
  const [salt, hash] = stored.split(':');
  const calc = crypto.scryptSync(pw, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(calc, 'hex'));
}
function newSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const expires = Date.now() + 1000 * 60 * 60 * 24 * 30;
  const uid = String(userId || 'admin');
  if (db) {
    try { db.prepare('INSERT INTO sessions(token,expires,user_id) VALUES(?,?,?)').run(token, expires, uid); }
    catch (e) { db.prepare('INSERT INTO sessions(token,expires) VALUES(?,?)').run(token, expires); }
  }
  else { jsonStore.sessions[token] = { expires, userId: uid }; persistJson(); }
  return token;
}
function sessionRecord(token) {
  if (!token) return null;
  if (db) {
    let r = null;
    try { r = db.prepare('SELECT expires,user_id FROM sessions WHERE token=?').get(token); }
    catch (e) { r = db.prepare('SELECT expires FROM sessions WHERE token=?').get(token); }
    return r ? { expires: r.expires, userId: r.user_id || 'admin' } : null;
  }
  const v = jsonStore.sessions[token];
  if (!v) return null;
  return typeof v === 'number' ? { expires: v, userId: 'admin' } : v;
}
function sessionOk(token) {
  const r = sessionRecord(token);
  return !!r && r.expires > Date.now();
}

// ---------- Usuários e permissões (Configurações → Usuários) ----------
// O administrador (senha criada no primeiro acesso) continua existindo e tem
// acesso total. Usuários criados têm login/senha próprios (hash scrypt, nunca
// exibido), papel e permissões por módulo. Usuários e senhas NÃO vão para
// backup exportado nem sincronizam (cada ambiente tem os seus).
const PERMISSIONS = ['painel','ordens','agenda','lembretes','clientes','servicos','estoque','bios','boardviews','telegram','vendas','financeiro','relatorios','emprestimos','feira','equipe','contratos','marketing'];
const ROLE_PRESETS = {
  admin: PERMISSIONS.slice(),
  tecnico: ['painel','ordens','agenda','lembretes','clientes','servicos','estoque','bios','boardviews','emprestimos','feira','equipe'],
  atendimento: ['painel','ordens','agenda','lembretes','clientes','vendas','feira','marketing','equipe'],
  financeiro: ['painel','ordens','clientes','vendas','financeiro','relatorios','contratos']
};
function cleanPermissions(list, role) {
  const arr = Array.isArray(list) ? list.filter(x => PERMISSIONS.includes(x)) : [];
  return arr.length ? [...new Set(arr)] : (ROLE_PRESETS[role] || ROLE_PRESETS.tecnico).slice();
}
function usersAll() { const u = kvGet('users'); return Array.isArray(u) ? u : []; }
function saveUsers(list) { kvSet('users', list); }
function publicUser(u) {
  if (!u) return null;
  return { id: u.id, name: u.name || '', username: u.username || '', role: u.role || 'tecnico',
    permissions: u.role === 'admin' ? ['*'] : cleanPermissions(u.permissions, u.role),
    active: u.active !== false, createdAt: u.createdAt || '', updatedAt: u.updatedAt || '' };
}
function adminPublicUser() {
  return { id: 'admin', name: 'Administrador', username: 'admin', role: 'admin', permissions: ['*'], active: true };
}
function sessionUser(token) {
  const r = sessionRecord(token);
  if (!r || r.expires <= Date.now()) return null;
  if (!r.userId || r.userId === 'admin') return adminPublicUser();
  const u = usersAll().find(x => String(x.id) === String(r.userId));
  if (!u || u.active === false) return null;
  return publicUser(u);
}
function isAdminUser(u) { return !!u && u.role === 'admin'; }
function hasPermission(u, perm) {
  if (!u) return false;
  if (u.role === 'admin') return true;
  return Array.isArray(u.permissions) && u.permissions.includes(perm);
}
function dropSession(token) {
  if (db) db.prepare('DELETE FROM sessions WHERE token=?').run(token);
  else { delete jsonStore.sessions[token]; persistJson(); }
}
function cookie(req, name) {
  const c = req.headers.cookie || '';
  const m = c.split(';').map(s => s.trim()).find(s => s.startsWith(name + '='));
  return m ? decodeURIComponent(m.slice(name.length + 1)) : null;
}


// ---------- Logs do sistema (aba Logs, só administrador) ----------
// Registro do que acontece: logins, OS criadas/editadas, sincronizações,
// backups, configurações e erros. Guardado só neste ambiente (kv
// 'systemLogs', últimos 1000), fora de backup exportado e de sincronização.
// NUNCA registra senha, chave de API ou token: textos passam por limpeza.
const LOG_MAX = 1000;
function logClean(v, max) {
  let s = String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
  s = s.replace(/(senha|password|passwd|token|chave|api[_-]?key|authorization|secret)\s*[:=]\s*\S+/gi, '$1: •••');
  s = s.replace(/AIza[0-9A-Za-z_-]{10,}/g, '•••');
  s = s.replace(/\b[0-9a-f]{48,}\b/gi, '•••');
  return s.slice(0, max || 320);
}
function logUserLabel(u) {
  if (!u) return 'sistema';
  if (typeof u === 'string') return logClean(u, 80) || 'sistema';
  return logClean(u.name ? (u.name + ' (@' + (u.username || '') + ')') : (u.username || 'sistema'), 80);
}
function logEvent(level, category, action, message, user, detail) {
  try {
    const list = kvGet('systemLogs');
    const logs = Array.isArray(list) ? list : [];
    logs.push({
      id: Date.now().toString(36) + crypto.randomBytes(3).toString('hex'),
      at: new Date().toISOString(),
      level: ['ok', 'info', 'warn', 'error'].includes(level) ? level : 'info',
      category: logClean(category || 'sistema', 30),
      action: logClean(action || '', 90),
      message: logClean(message || '', 360),
      user: logUserLabel(user),
      detail: detail ? logClean(detail, 360) : ''
    });
    kvSet('systemLogs', logs.slice(-LOG_MAX));
  } catch (e) { /* log nunca derruba o sistema */ }
}
const LOG_COL_LABELS = { clients: 'Cliente', services: 'Serviço', products: 'Produto', orders: 'OS',
  sales: 'Venda', finance: 'Financeiro', stock_moves: 'Movimentação de estoque', visits: 'Visita',
  reminders: 'Lembrete preventivo', bios: 'BIOS', boardviews: 'Boardview', loans: 'Peça emprestada', used_items: 'Usado da feira' };
const LOG_ORDER_STATUS = { aberta: 'Aberta', aguardando_aprovacao: 'Aguardando aprovação', em_reparo: 'Em reparo',
  aguardando_peca: 'Aguardando peça', pronta: 'Pronta', entregue: 'Entregue',
  orcamento_recusado: 'Orçamento recusado', cancelada: 'Cancelada' };
function logDescribeRecord(collection, rec) {
  if (!rec) return (LOG_COL_LABELS[collection] || collection);
  if (collection === 'orders')
    return 'OS #' + rec.id + (rec.equipment ? ' · ' + logClean(rec.equipment, 80) : '') +
      (rec.status ? ' · ' + (LOG_ORDER_STATUS[rec.status] || rec.status) : '');
  const name = rec.name || rec.title || rec.description || rec.equipment || '';
  return (LOG_COL_LABELS[collection] || collection) + ' #' + rec.id + (name ? ' · ' + logClean(name, 90) : '');
}

// ---------- Termos de garantia (importados do MAP-OS do Rivaldo) ----------
// Seed automático na primeira abertura: se a biblioteca estiver vazia e nunca
// tiver sido importada, os 8 termos dele entram nas settings (vão no backup).
// A flag warrantyTermsImported impede duplicar/reimportar se ele excluir termos.
const WARRANTY_TERMS_SEED = [{"id": "celular-1", "title": "1-Garantia celular", "text": "GARANTIA — MANUTENÇÃO DE CELULAR\n\n1. A garantia é de 90 dias para o serviço executado e a peça instalada, conforme a legislação vigente.\n2. Não cobre queda, trinca nova, líquido, mau uso, intervenção de terceiros ou defeito sem relação com o serviço.\n3. Tela, bateria e componentes têm garantia limitada ao item trocado.\n4. O cliente deve conferir tela, touch, câmeras, som, carga e biometria na entrega.", "isDefault": true}, {"id": "celular-2", "title": "2-Dados e conta", "text": "DADOS, SENHA E CONTA VINCULADA\n\n1. O cliente é responsável pelo backup dos dados antes do reparo.\n2. Reparo de placa/software pode exigir restauração e causar perda de dados.\n3. Conta Google/iCloud vinculada pode impedir a ativação após restauração; nunca informe a senha da conta à loja.\n4. Senha/padrão de desbloqueio, quando informada para testes, é opcional, fica mascarada no sistema e não é impressa nem mostrada no portal.", "isDefault": false}, {"id": "celular-3", "title": "3-Risco de placa", "text": "RISCO TÉCNICO — PLACA E APARELHO MOLHADO\n\nAparelhos com oxidação, curto ou dano prévio podem apresentar novos defeitos ou parar durante o diagnóstico/reparo. Defeitos ocultos serão orçados antes de qualquer serviço adicional.", "isDefault": false}, {"id": "celular-4", "title": "4-Pagamento e retirada", "text": "PAGAMENTO E RETIRADA\n\nPeças sob encomenda podem exigir entrada. Aparelhos não retirados em 30 dias após o aviso de conclusão ficam sujeitos às condições combinadas e à legislação vigente.", "isDefault": false}];
function ensureWarrantyTerms() {
  const st = kvGet('settings') || {};
  // Preventiva: padrão novo de 3 meses (antes 6). Migra uma vez quem estava
  // no padrão antigo; se o Rivaldo mudar o prazo depois, a escolha dele fica.
  if (!st.preventiveThreeMonthsApplied && (!st.preventiveMonths || st.preventiveMonths === 6)) {
    st.preventiveMonths = 3;
    st.preventiveThreeMonthsApplied = true;
    kvSet('settings', st);
  }
  const list = Array.isArray(st.warrantyTerms) ? st.warrantyTerms : [];
  if (!list.length && !st.warrantyTermsImported) {
    st.warrantyTerms = JSON.parse(JSON.stringify(WARRANTY_TERMS_SEED));
    st.warrantyTermsImported = true;
    kvSet('settings', st);
  } else if (list.length && !st.warrantyTermsImported) {
    st.warrantyTermsImported = true;
    kvSet('settings', st);
  }
  return kvGet('settings') || st;
}

// ---------- Banco de BIOS (arquivos .bin/.rom) ----------
// Metadados na coleção 'bios'; o arquivo em si fica em DATA_DIR/bios/<id>.<ext>,
// fora da pasta pública, e só é entregue para usuário logado. No backup JSON os
// arquivos vão em base64 (biosFiles) para o backup ficar completo — atenção:
// muitas BIOS deixam o backup grande.
const BIOS_EXTS = ['.bin', '.rom', '.hex', '.fd', '.cap'];
function biosExt(name) { const e = path.extname(String(name || '')).toLowerCase(); return BIOS_EXTS.includes(e) ? e : ''; }
function biosFileOnDisk(id) {
  for (const e of BIOS_EXTS) { const f = path.join(BIOS_DIR, id + e); if (fs.existsSync(f)) return f; }
  return null;
}
function biosSafeName(name, id) {
  const base = path.basename(String(name || '')).replace(/[^\w.\- ]+/g, '_').slice(0, 120);
  return base && biosExt(base) ? base : ('bios-' + id + '.bin');
}
const BOARDVIEW_EXTS = ['.brd', '.bv', '.bvr', '.bdv', '.fz', '.cad', '.tvw', '.asc', '.pdf', '.png', '.jpg', '.jpeg', '.zip'];
function boardviewExt(name) { const e = path.extname(String(name || '')).toLowerCase(); return BOARDVIEW_EXTS.includes(e) ? e : ''; }
function boardviewFileOnDisk(id) {
  for (const e of BOARDVIEW_EXTS) { const f = path.join(BOARDVIEW_DIR, id + e); if (fs.existsSync(f)) return f; }
  return null;
}
function boardviewSafeName(name, id) {
  const base = path.basename(String(name || '')).replace(/[^\w.\- ]+/g, '_').slice(0, 120);
  return base && boardviewExt(base) ? base : ('boardview-' + id + '.brd');
}


// ---------- Base de demonstração (GitHub / primeira abertura) ----------
// Registros fictícios marcados com demo:true e IDs altos (910001+) para nunca
// colidir com dados reais. "Excluir demonstração" apaga SÓ esses registros,
// preservando configurações, usuários, senhas e qualquer dado real.
const DEMO_COLLECTIONS = ['clients','services','products','orders','sales','finance','stock_moves','visits','reminders','bios','boardviews','loans','used_items','contracts','tasks','time_entries','chat_messages','coupons','returns','budgets'];
function demoCounts() {
  const counts = {}; let total = 0;
  for (const c of DEMO_COLLECTIONS) { counts[c] = db ? stmt('SELECT COUNT(*) AS n FROM col WHERE name=? AND json LIKE ?').get(c, '%"demo":true%').n : colAll(c).filter(r => r && r.demo).length; total += counts[c]; }
  return { present: total > 0, total, counts };
}
function demoDate(offsetDays) {
  const d = new Date(); d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}
function demoData() {
  const B = 910000, now = new Date().toISOString();
  const mark = rows => rows.map(r => Object.assign({ demo: true, updatedAt: now }, r));
  const services = [{"id": 910011, "name": "Troca de tela (demonstração)", "description": "", "priceCents": 18000, "active": 1}, {"id": 910012, "name": "Troca de bateria (demonstração)", "description": "", "priceCents": 9000, "active": 1}, {"id": 910013, "name": "Troca de conector de carga (demonstração)", "description": "", "priceCents": 12000, "active": 1}, {"id": 910014, "name": "Reparo de placa (demonstração)", "description": "", "priceCents": 25000, "active": 1}, {"id": 910015, "name": "Troca de câmera (demonstração)", "description": "", "priceCents": 15000, "active": 1}, {"id": 910016, "name": "Atualização / software (demonstração)", "description": "", "priceCents": 8000, "active": 1}, {"id": 910017, "name": "Limpeza e desoxidação (demonstração)", "description": "", "priceCents": 10000, "active": 1}, {"id": 910018, "name": "Diagnóstico completo (demonstração)", "description": "", "priceCents": 5000, "active": 1}], products = [{"id": 910021, "name": "Tela modelo exemplo (demonstração)", "category": "Telas", "sku": "DEMO-1", "costCents": 18000, "priceCents": 29900, "stock": 4, "minStock": 2, "active": 1}, {"id": 910022, "name": "Bateria modelo exemplo (demonstração)", "category": "Baterias", "sku": "DEMO-2", "costCents": 7000, "priceCents": 12900, "stock": 8, "minStock": 2, "active": 1}, {"id": 910023, "name": "Conector de carga (demonstração)", "category": "Componentes", "sku": "DEMO-3", "costCents": 2500, "priceCents": 5900, "stock": 12, "minStock": 2, "active": 1}, {"id": 910024, "name": "Câmera traseira (demonstração)", "category": "Câmeras", "sku": "DEMO-4", "costCents": 9000, "priceCents": 16900, "stock": 3, "minStock": 2, "active": 1}, {"id": 910025, "name": "Película de vidro (demonstração)", "category": "Acessórios", "sku": "DEMO-5", "costCents": 800, "priceCents": 2490, "stock": 30, "minStock": 2, "active": 1}, {"id": 910026, "name": "Capa protetora (demonstração)", "category": "Acessórios", "sku": "DEMO-6", "costCents": 1200, "priceCents": 3490, "stock": 20, "minStock": 2, "active": 1}];
  const orders = [{"id": 910031, "clientId": 910001, "equipment": "Celular", "brandModel": "ExemploPhone 12", "serial": "DEMOCELULAR1", "accessories": "Conforme checklist", "problem": "Tela trincada e touch falhando (demonstração)", "diagnosis": "Tela danificada; demais testes ok.", "solution": "", "status": "em_reparo", "priority": "normal", "openedDate": "__D-3__", "dueDate": "__D2__", "deliveredDate": "", "discountCents": 0, "notes": "[DEMONSTRAÇÃO]", "editionData": {"imei1": "350000000000001", "accountLinked": "Sim — cliente sabe a senha", "carrier": "Operadora Exemplo", "simCard": "Retirado pelo cliente", "batteryHealth": "82"}, "editionChecklist": {"Tela": "Defeito", "Touch": "OK"}, "items": [{"kind": "servico", "refId": 910011, "name": "Troca de tela (demonstração)", "qty": 1, "unitCents": 18000}]}, {"id": 910032, "clientId": 910002, "equipment": "Celular", "brandModel": "Exemplo Galaxy A54", "serial": "DEMOCELULAR2", "accessories": "Conforme checklist", "problem": "Bateria descarregando rápido (demonstração)", "diagnosis": "Saúde da bateria baixa.", "solution": "", "status": "pronta", "priority": "normal", "openedDate": "__D-3__", "dueDate": "__D2__", "deliveredDate": "", "discountCents": 0, "notes": "[DEMONSTRAÇÃO]", "editionData": {"imei1": "350000000000002", "accountLinked": "Sim — cliente sabe a senha", "carrier": "Operadora Exemplo", "simCard": "Retirado pelo cliente", "batteryHealth": "82"}, "editionChecklist": {"Tela": "Defeito", "Touch": "OK"}, "items": [{"kind": "servico", "refId": 910012, "name": "Troca de bateria (demonstração)", "qty": 1, "unitCents": 9000}]}, {"id": 910033, "clientId": 910003, "equipment": "Celular", "brandModel": "Exemplo iPhone 11", "serial": "DEMOCELULAR3", "accessories": "Conforme checklist", "problem": "Não carrega (demonstração)", "diagnosis": "Conector de carga com mau contato.", "solution": "", "status": "aberta", "priority": "normal", "openedDate": "__D-3__", "dueDate": "__D2__", "deliveredDate": "", "discountCents": 0, "notes": "[DEMONSTRAÇÃO]", "editionData": {"imei1": "350000000000003", "accountLinked": "Sim — cliente sabe a senha", "carrier": "Operadora Exemplo", "simCard": "Retirado pelo cliente", "batteryHealth": "82"}, "editionChecklist": {"Tela": "Defeito", "Touch": "OK"}, "items": [{"kind": "servico", "refId": 910013, "name": "Troca de conector de carga (demonstração)", "qty": 1, "unitCents": 12000}]}].map(o => Object.assign(o, {openedDate:demoDate(-3),dueDate:demoDate(2)}));
  return {
    clients: mark([
      {id:B+1,name:'Maria Silva (demonstração)',phone:'(11) 90000-0001',email:'maria@exemplo.com',document:'',address:'Rua Exemplo, 100',notes:'[DEMONSTRAÇÃO]'},
      {id:B+2,name:'João Santos (demonstração)',phone:'(11) 90000-0002',email:'joao@exemplo.com',document:'',address:'Av. Exemplo, 200',notes:'[DEMONSTRAÇÃO]'},
      {id:B+3,name:'Ana Oliveira (demonstração)',phone:'(11) 90000-0004',email:'ana@exemplo.com',document:'',address:'',notes:'[DEMONSTRAÇÃO]'}
    ]),
    services: mark(services), products: mark(products), orders: mark(orders),
    sales: mark([{id:B+41,clientId:B+2,date:demoDate(-2),totalCents:products[5].priceCents,paymentMethod:'Pix',notes:'[DEMONSTRAÇÃO]',items:[{kind:'produto',refId:products[5].id,name:products[5].name,qty:1,unitCents:products[5].priceCents}]}]),
    finance: mark([
      {id:B+51,kind:'receita',description:'OS demonstração a receber',category:'Ordem de serviço',amountCents:orders[0].items[0].unitCents,dueDate:demoDate(2),paidDate:'',paymentMethod:'',clientId:B+1,orderId:B+31,saleId:null,notes:'[DEMONSTRAÇÃO]'},
      {id:B+52,kind:'despesa',description:'Compra de peças (demonstração)',category:'Estoque',amountCents:30000,dueDate:demoDate(4),paidDate:'',paymentMethod:'Boleto',clientId:null,orderId:null,saleId:null,notes:'[DEMONSTRAÇÃO]'}
    ]),
    stock_moves: mark([{id:B+61,productId:products[0].id,type:'entrada',qty:products[0].stock,reason:'Estoque inicial (demonstração)',date:demoDate(-5)}]),
    visits: mark([{id:B+71,clientId:B+1,date:demoDate(1),time:'10:00',address:'Rua Exemplo, 100',status:'agendada',notes:'[DEMONSTRAÇÃO]',orderId:B+31}]),
    reminders: mark([]), bios: mark([]), boardviews: mark([]),
    loans: mark([{id:B+93,item:'Peça de teste (demonstração)',who:'João Santos (demonstração)',clientId:B+2,orderId:B+32,loanDate:demoDate(-1),dueDate:demoDate(3),returnedDate:'',status:'emprestado',notes:'[DEMONSTRAÇÃO]'}]),
    used_items: mark([{id:B+94,name:'Celular usado revisado (demonstração)',description:'Revisado e com garantia da loja. [DEMONSTRAÇÃO]',priceCents:89900,photo:'',status:'disponivel',notes:''}]),
    contracts: mark([]), tasks: mark([{id:B+102,title:'Testar aparelho da OS demonstração',assignee:'Técnico',date:demoDate(0),status:'pendente',orderId:B+31,notes:'[DEMONSTRAÇÃO]'}]),
    time_entries: mark([]), chat_messages: mark([]),
    coupons: mark([{id:B+105,code:'BANCADA10',percent:10,active:1,validUntil:demoDate(30),notes:'[DEMONSTRAÇÃO]'}]),
    returns: mark([]),
    budgets: mark([{id:B+106,clientId:B+2,equipment:'Celular Exemplo',description:'Orçamento de reparo (demonstração)',amountCents:orders[1].items[0].unitCents,status:'aprovado',date:demoDate(-1),notes:'[DEMONSTRAÇÃO]'}])
  };
}
function loadDemoData() {
  clearDemoData(false);
  const data = demoData(); const counts = {};
  for (const c of DEMO_COLLECTIONS) { for (const r of data[c] || []) colPut(c, r); counts[c] = (data[c] || []).length; }
  kvSet('demoLoadedAt', new Date().toISOString());
  return counts;
}
function clearDemoData(withTombstones) {
  const counts = {};
  for (const c of DEMO_COLLECTIONS) {
    const rows = colAll(c).filter(r => r && r.demo);
    for (const r of rows) {
      colDel(c, r.id);
      if (withTombstones !== false && typeof addTombstone === 'function') { try { addTombstone(c, r.id); } catch (e) {} }
      if (c === 'bios') { const f = biosFileOnDisk(r.id); if (f) fs.unlinkSync(f); }
      if (c === 'boardviews') { const f = boardviewFileOnDisk(r.id); if (f) fs.unlinkSync(f); }
    }
    counts[c] = rows.length;
  }
  kvSet('demoLoadedAt', null);
  return counts;
}

// ---------- Backup ----------
function exportData(opts) {
  const light = !(opts && opts.full); // leve por padrão: sem base64 de arquivos/fotos
  const out = { app: 'pio-bancada-celular', version: 1, exportedAt: new Date().toISOString(), settings: ensureWarrantyTerms() };
  for (const c of COLLECTIONS) out[c] = c === 'orders' ? colAll(c).map(o => stripSupportSecrets(o)) : colAll(c);
  out.biosFiles = {};
  out.boardviewFiles = {};
  if (light) {
    // Backup de segurança rápido (antes de sincronizar/restaurar): só registros
    // e configurações. Os arquivos de BIOS/boardview continuam no disco e NÃO
    // são apagados pela sincronização; incluí-los em base64 aqui (centenas de
    // MB ou GB com o banco cheio) travava o servidor e derrubava a troca.
    out.filesOmitted = true;
    out.filesOmittedReason = 'Arquivos de BIOS/boardview não incluídos neste backup de segurança (continuam guardados no disco).';
    return out;
  }
  for (const b of out.bios || []) {
    const f = biosFileOnDisk(b.id);
    if (f) out.biosFiles[b.id] = { fileName: b.fileName || path.basename(f), dataBase64: fs.readFileSync(f).toString('base64') };
  }
  for (const b of out.boardviews || []) {
    const f = boardviewFileOnDisk(b.id);
    if (f) out.boardviewFiles[b.id] = { fileName: b.fileName || path.basename(f), dataBase64: fs.readFileSync(f).toString('base64') };
  }
  out.modelPhotos = {};
  for (const c of ['bios', 'boardviews']) for (const r of out[c] || []) {
    const url = modelPhotoDataUrl(c, r); if (url) out.modelPhotos[c + ':' + r.id] = url;
  }
  return out;
}
function importData(data, replace) {
  // Aceita: backup deste sistema, backup do espaço Muse e payloads de importação do MAP-OS
  const counts = {};
  if (data.settings) { const st = sanitizeSettings(data.settings); const cur = kvGet('settings') || {}; if ((!Array.isArray(st.warrantyTerms) || !st.warrantyTerms.length) && Array.isArray(cur.warrantyTerms) && cur.warrantyTerms.length) { st.warrantyTerms = cur.warrantyTerms; st.warrantyTermsImported = true; } kvSet('settings', Object.assign({}, cur, st)); }
  const oldBiosIds = colIds('bios');
  const oldBoardviewIds = colIds('boardviews');
  for (const c of COLLECTIONS) {
    const rows = data[c] || data[c === 'stock_moves' ? 'stockMoves' : c];
    if (!Array.isArray(rows)) continue;
    if (replace) colClear(c);
    for (const r of rows) colPut(c, c === 'orders' ? stripSupportSecrets(r) : r);
    counts[c] = rows.length;
  }
  // Arquivos do Banco de BIOS que vieram no backup (base64)
  if (data.biosFiles && typeof data.biosFiles === 'object') {
    for (const [idStr, entry] of Object.entries(data.biosFiles)) {
      const id = parseInt(idStr, 10);
      if (!id || !entry || !entry.dataBase64) continue;
      const ext = biosExt(entry.fileName) || '.bin';
      const old = biosFileOnDisk(id); if (old) fs.unlinkSync(old);
      fs.writeFileSync(path.join(BIOS_DIR, id + ext), Buffer.from(String(entry.dataBase64), 'base64'));
    }
  }
  if (data.boardviewFiles && typeof data.boardviewFiles === 'object') {
    for (const [idStr, entry] of Object.entries(data.boardviewFiles)) {
      const id = parseInt(idStr, 10);
      if (!id || !entry || !entry.dataBase64) continue;
      const ext = boardviewExt(entry.fileName) || '.brd';
      const old = boardviewFileOnDisk(id); if (old) fs.unlinkSync(old);
      fs.writeFileSync(path.join(BOARDVIEW_DIR, id + ext), Buffer.from(String(entry.dataBase64), 'base64'));
    }
  }
  if (data.modelPhotos && typeof data.modelPhotos === 'object') {
    for (const [key, url] of Object.entries(data.modelPhotos)) {
      const [c, idStr] = key.split(':'); const id = parseInt(idStr, 10);
      if ((c === 'bios' || c === 'boardviews') && id && typeof url === 'string') {
        const rec = colGet(c, id); if (rec) colPut(c, Object.assign({}, rec, { modelPhoto: url }));
      }
    }
  }
  if (replace && Array.isArray(data.bios)) {
    const keep = new Set(data.bios.map(b => b.id));
    for (const id of oldBiosIds) if (!keep.has(id)) { const f = biosFileOnDisk(id); if (f) fs.unlinkSync(f); }
  }
  if (replace && Array.isArray(data.boardviews)) {
    const keep = new Set(data.boardviews.map(b => b.id));
    for (const id of oldBoardviewIds) if (!keep.has(id)) { const f = boardviewFileOnDisk(id); if (f) fs.unlinkSync(f); }
  }
  return counts;
}
function backupFilesTotalBytes() {
  let total = 0;
  for (const id of colIds('bios')) { const f = biosFileOnDisk(id); if (f) total += fs.statSync(f).size; }
  for (const id of colIds('boardviews')) { const f = boardviewFileOnDisk(id); if (f) total += fs.statSync(f).size; }
  return total;
}
function writeBackup(kind, opts) {
  const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
  const file = path.join(DATA_DIR, 'backups', `backup-${kind || 'manual'}-${stamp}.json`);
  // Com o banco de BIOS/boardviews cheio, o backup automático/de segurança
  // vira leve sozinho (sem os arquivos em base64) para não travar o sistema.
  const light = !(opts && opts.full); // automático/manual leve; completo só sob pedido
  fs.writeFileSync(file, JSON.stringify(exportData({ light, full: !light }), null, 1));
  // retenção: últimos 30
  const files = fs.readdirSync(path.join(DATA_DIR, 'backups')).filter(f => f.endsWith('.json')).sort();
  while (files.length > 30) fs.unlinkSync(path.join(DATA_DIR, 'backups', files.shift()));
  kvSet('lastBackup', { at: new Date().toISOString(), file: path.basename(file), kind: kind || 'manual' });
  logEvent('ok', 'backup', 'Backup criado',
    'Backup "' + (kind || 'manual') + '" criado: ' + path.basename(file) + (light ? ' (leve, sem arquivos de BIOS/boardview)' : ''), opts && opts.user);
  return path.basename(file);
}



// ---------- E-mail (SMTP) — Configurações → E-mail ----------
// Configuração guardada só no servidor (kv 'emailConfig'), fora das settings:
// a senha SMTP nunca aparece na tela (só mascarada), nem vai para backup ou
// sincronização. Envio com cliente SMTP próprio (sem dependências), com
// STARTTLS (porta 587) ou SSL direto (porta 465).
function emailConfig() {
  const c = kvGet('emailConfig') || {};
  return {
    host: String(c.host || '').trim(), port: parseInt(c.port, 10) || 587,
    secure: !!c.secure, user: String(c.user || '').trim(),
    password: String(c.password || ''), from: String(c.from || '').trim(),
    fromName: String(c.fromName || '').trim()
  };
}
function emailPublic() {
  const c = emailConfig();
  return { configured: !!(c.host && c.from), host: c.host, port: c.port, secure: c.secure,
    user: c.user, from: c.from, fromName: c.fromName,
    maskedPassword: c.password ? '••••••••' + c.password.slice(-2) : '' };
}
function validEmail(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v || '').trim()); }
function smtpSend({ to, subject, body }) {
  const cfg = emailConfig();
  if (!cfg.host || !cfg.from) { const e = new Error('E-mail ainda não configurado. Preencha o SMTP em Configurações → E-mail.'); e.status = 400; throw e; }
  if (!validEmail(to)) { const e = new Error('E-mail do destinatário inválido.'); e.status = 400; throw e; }
  return new Promise((resolve, reject) => {
    let socket = null, buffer = '', waiter = null, settled = false;
    const fail = msg => { if (settled) return; settled = true; try { socket && socket.destroy(); } catch (e) {}
      const e = new Error(msg); e.status = 502; reject(e); };
    const onData = chunk => {
      buffer += chunk.toString('utf8');
      let idx;
      while ((idx = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, idx).replace(/\r$/, '');
        buffer = buffer.slice(idx + 1);
        // Resposta SMTP completa: "250 texto" (hífen = continua na próxima linha)
        if (/^\d{3} /.test(line) && waiter) { const w = waiter; waiter = null; w({ code: parseInt(line.slice(0, 3), 10), line }); }
        else if (/^\d{3}$/.test(line) && waiter) { const w = waiter; waiter = null; w({ code: parseInt(line, 10), line }); }
      }
    };
    const attach = sock => { socket = sock; sock.setTimeout(20000, () => fail('O servidor de e-mail demorou demais para responder. Confira host/porta em Configurações → E-mail.'));
      sock.on('data', onData); sock.on('error', err => fail('Não consegui falar com o servidor de e-mail (' + cfg.host + '): ' + err.message)); };
    const waitReply = () => new Promise(res => { waiter = res; });
    const cmd = async (line, okCodes, what) => {
      if (line) socket.write(line + '\r\n');
      const r = await waitReply();
      if (!okCodes.includes(r.code)) { const e = new Error((what || 'O servidor de e-mail recusou') + ' (resposta ' + r.code + '). Confira host, porta, usuário e senha em Configurações → E-mail.'); e.status = 502; throw e; }
      return r;
    };
    (async () => {
      try {
        attach(cfg.secure
          ? tls.connect({ host: cfg.host, port: cfg.port, servername: cfg.host })
          : net.connect({ host: cfg.host, port: cfg.port }));
        await new Promise((res, rej) => { socket.once(cfg.secure ? 'secureConnect' : 'connect', res); socket.once('error', rej); });
        await cmd(null, [220], 'O servidor de e-mail não respondeu à conexão');
        let ehlo = await cmd('EHLO landim.local', [250], 'O servidor de e-mail recusou a apresentação (EHLO)');
        if (!cfg.secure) {
          // Tenta STARTTLS (padrão da porta 587); se o servidor não oferecer, segue sem.
          socket.write('STARTTLS\r\n');
          const r = await waitReply();
          if (r.code === 220) {
            socket.removeAllListeners('data'); socket.removeAllListeners('error');
            const plain = socket;
            attach(tls.connect({ socket: plain, servername: cfg.host }));
            await new Promise((res, rej) => { socket.once('secureConnect', res); socket.once('error', rej); });
            ehlo = await cmd('EHLO landim.local', [250], 'O servidor de e-mail recusou a apresentação após o STARTTLS');
          }
        }
        if (cfg.user && cfg.password) {
          await cmd('AUTH LOGIN', [334], 'O servidor de e-mail recusou o login (AUTH)');
          await cmd(Buffer.from(cfg.user).toString('base64'), [334], 'O servidor de e-mail recusou o usuário');
          await cmd(Buffer.from(cfg.password).toString('base64'), [235], 'Usuário ou senha do e-mail incorretos');
        }
        await cmd('MAIL FROM:<' + cfg.from + '>', [250], 'O servidor recusou o remetente');
        await cmd('RCPT TO:<' + String(to).trim() + '>', [250, 251], 'O servidor recusou o destinatário');
        await cmd('DATA', [354], 'O servidor recusou o início da mensagem');
        const fromName = cfg.fromName || (kvGet('settings') || {}).companyName || DEFAULT_COMPANY_NAME;
        const enc = t => '=?UTF-8?B?' + Buffer.from(String(t || ''), 'utf8').toString('base64') + '?=';
        const headers = [
          'From: ' + enc(fromName) + ' <' + cfg.from + '>',
          'To: <' + String(to).trim() + '>',
          'Subject: ' + enc(subject || '(sem assunto)'),
          'Date: ' + new Date().toUTCString(),
          'MIME-Version: 1.0',
          'Content-Type: text/plain; charset=UTF-8',
          'Content-Transfer-Encoding: base64', ''
        ].join('\r\n');
        const payload = Buffer.from(String(body || ''), 'utf8').toString('base64').replace(/(.{76})/g, '$1\r\n');
        socket.write(headers + '\r\n' + payload + '\r\n.\r\n');
        const sent = await waitReply();
        if (sent.code !== 250) { const e = new Error('O servidor de e-mail não confirmou o envio (resposta ' + sent.code + ').'); e.status = 502; throw e; }
        try { socket.write('QUIT\r\n'); } catch (e) {}
        settled = true; try { socket.end(); } catch (e) {}
        resolve({ ok: true });
      } catch (e) { fail(e.message); }
    })();
  });
}

// ---------- Inteligência Artificial (Google Gemini) ----------
// A chave fica só no servidor (kv 'iaConfig'), fora das settings: não vai para a
// tela (só a versão mascarada), nem para o backup exportado.
const IA_DEFAULT_MODEL = 'gemini-3.5-flash-lite'; // modelo rápido (lite) por padrão
function iaModelOf(c) { const m = String((c && c.model) || '').trim(); return (!m || m === 'gemini-3.5-flash') ? IA_DEFAULT_MODEL : m; }
const IA_CACHE = new Map(); const IA_INFLIGHT = new Map(); // cache curto + dedupe de pedidos iguais
function iaConfig() { return kvGet('iaConfig') || {}; }
function iaPublic() {
  const c = iaConfig();
  const k = c.apiKey || '';
  return { configured: !!k, model: iaModelOf(c), maskedKey: k ? '••••••••' + k.slice(-4) : '' };
}
const IA_PROMPTS = {
  corrigir: 'Você é um revisor de português brasileiro de uma assistência técnica de informática. Corrija ortografia, gramática, pontuação e clareza do texto, mantendo exatamente o mesmo sentido, os mesmos dados, números, nomes e variáveis entre chaves como {cliente}, {os}, {equipamento}, {status}, {total}, {empresa} (não altere essas variáveis). Não acrescente informações novas. Responda somente com o texto corrigido, sem comentários.',
  melhorar: 'Você é um técnico de informática experiente escrevendo para uma ordem de serviço. Reescreva o texto de forma profissional, clara e objetiva, em português brasileiro, corrigindo erros e organizando as informações. Mantenha todos os dados, números e nomes; não invente diagnósticos, peças ou valores que não estejam no texto. Responda somente com o texto melhorado, sem comentários.',
  gerar: 'Você é um técnico de informática experiente. A partir das anotações curtas a seguir, gere um texto completo e profissional para a ordem de serviço, em português brasileiro, organizado e claro. Use somente as informações das anotações; não invente dados, peças, valores ou diagnósticos. Responda somente com o texto gerado, sem comentários.',
  mensagem: 'Você é um atendente cordial da empresa. Corrija e melhore esta mensagem para o cliente (WhatsApp ou e-mail), em português brasileiro, mantendo tom acolhedor e profissional, o mesmo sentido e todas as variáveis entre chaves como {cliente}, {os}, {equipamento}, {status}, {total}, {empresa} exatamente como estão. Não acrescente promessas ou valores novos. Responda somente com a mensagem corrigida, sem comentários.',
  mensagem_melhorar: 'Você é um atendente cordial da empresa. Reescreva esta mensagem para o cliente (WhatsApp ou e-mail) de forma profissional, acolhedora e organizada, em português brasileiro, mantendo o mesmo sentido, todos os dados e todas as variáveis entre chaves como {cliente}, {os}, {equipamento}, {status}, {total}, {empresa} exatamente como estão. Não acrescente promessas ou valores novos. Responda somente com a mensagem melhorada, sem comentários.',
  mensagem_gerar: 'Você é um atendente cordial da empresa. A partir das anotações curtas a seguir, gere uma mensagem completa e cordial para o cliente (WhatsApp ou e-mail), em português brasileiro. Use somente as informações das anotações; não invente dados, valores ou promessas. Se as anotações contiverem variáveis entre chaves como {cliente}, {os}, {equipamento}, {status}, {total}, {empresa}, mantenha-as exatamente como estão. Responda somente com a mensagem gerada, sem comentários.',
  cadastro: 'Você organiza cadastros de clientes de uma assistência técnica de informática no Brasil. Receberá dados brutos de um CNPJ (Receita Federal/BrasilAPI) e/ou os campos já digitados no cadastro. Limpe e padronize SOMENTE com base nos dados enviados, sem inventar nada: nome fantasia ou razão social com capitalização correta (mantenha siglas como LTDA, ME, EIRELI, S/A), endereço completo e legível (rua, número, complemento, bairro, cidade/UF, CEP formatado 00000-000), telefone formatado (00) 00000-0000 ou (00) 0000-0000, e-mail em minúsculas. Em notes, sugira uma observação curta e útil com ramo de atividade (CNAE) e situação cadastral, somente se esses dados estiverem no texto enviado. Se um campo não estiver nos dados, devolva string vazia nele. Responda SOMENTE com JSON válido, sem comentários e sem cercas de código, exatamente neste formato: {"name":"","address":"","phone":"","email":"","notes":""}',
  relatorio: [
    'Você é o analista da empresa, uma assistência técnica de informática. O dono lê no celular, entre um atendimento e outro: seja claro, direto e prático, em português brasileiro.',
    'Analise SOMENTE os números do resumo enviado (não há nomes de clientes). Nunca invente valor, percentual, causa ou dado que não esteja no resumo; se faltar base, diga isso em uma frase curta em vez de concluir.',
    'Respeite as definições do resumo: mês atual é PARCIAL (ainda não fechou) e não deve ser tratado como queda ou alta em relação ao mês anterior fechado sem essa ressalva; financeiro é caixa já baixado; tempo de atendimento só conta OS com data de entrega.',
    'Cite os números-chave que sustentam cada conclusão (ex.: "12 produtos em estoque baixo"), sem repetir o resumo inteiro. Não use tabelas.',
    'Responda EXATAMENTE com estas cinco seções, nesta ordem, com o título em linha própria começando com ## e itens com "- " quando for lista:',
    '## Resumo',
    '2 ou 3 frases com o retrato geral do período.',
    '## O que está bom',
    '- até 3 itens curtos, cada um com o número que comprova.',
    '## O que precisa de atenção',
    '- até 3 itens curtos, do mais urgente para o menos urgente, com o número que comprova.',
    '## Tendência dos gráficos',
    '- fluxo de caixa, OS abertas/entregues e tempo de atendimento nos meses enviados, lembrando do mês parcial.',
    '## Ações para os próximos dias',
    '1. primeira ação prática e concreta;',
    '2. segunda ação;',
    '3. terceira ação.',
    'Não escreva nada antes de "## Resumo" nem depois das ações. Máximo de cerca de 450 palavras.'
  ].join('\n')
};
async function callGemini(prompt, text, opts) {
  opts = opts || {};
  const cacheKey = crypto.createHash('sha256').update(JSON.stringify([iaModelOf(iaConfig()), prompt, text, opts.contents || null, opts.temperature ?? 0.3, opts.maxTokens || 1024])).digest('hex');
  const hit = IA_CACHE.get(cacheKey);
  if (hit && Date.now() - hit.at < 10 * 60 * 1000) return hit.result;
  if (IA_INFLIGHT.has(cacheKey)) return IA_INFLIGHT.get(cacheKey);
  const job = callGeminiReal(prompt, text, opts).then(result => {
    IA_CACHE.set(cacheKey, { at: Date.now(), result });
    while (IA_CACHE.size > 50) IA_CACHE.delete(IA_CACHE.keys().next().value);
    return result;
  }).finally(() => IA_INFLIGHT.delete(cacheKey));
  IA_INFLIGHT.set(cacheKey, job);
  return job;
}
async function callGeminiReal(prompt, text, opts) {
  const maxTokens = (opts && opts.maxTokens) || 1024;
  const c = iaConfig();
  if (!c.apiKey) { const e = new Error('Configure a chave da API do Google Gemini em Configurações → Inteligência Artificial para usar a IA.'); e.status = 400; throw e; }
  const model = iaModelOf(c).replace(/[^a-zA-Z0-9._-]/g, '');
  const ctrl = new AbortController();
  const hasImage = !!(opts && Array.isArray(opts.contents) && JSON.stringify(opts.contents).includes('inlineData'));
  const timer = setTimeout(() => ctrl.abort(), (opts && opts.timeoutMs) || (hasImage ? 90000 : 45000));
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': String(c.apiKey).trim() },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: prompt }] },
        contents: (opts && Array.isArray(opts.contents) && opts.contents.length)
          ? opts.contents
          : [{ role: 'user', parts: [{ text }] }],
        generationConfig: { temperature: (opts && opts.temperature != null) ? opts.temperature : 0.3, maxOutputTokens: maxTokens }
      }),
      signal: ctrl.signal
    });
    let data = await r.json().catch(() => ({}));
    if (r.status === 503 && !(opts && opts._retried)) {
      clearTimeout(timer);
      await new Promise(res => setTimeout(res, 700));
      return callGeminiReal(prompt, text, Object.assign({}, opts, { _retried: true }));
    }
    if (!r.ok) {
      const msg = (data.error && data.error.message) || '';
      let friendly = 'A IA do Google recusou o pedido. Confira a chave e o modelo em Configurações → Inteligência Artificial.';
      if (r.status === 429) friendly = 'Limite de uso da API do Google atingido por agora. Tente de novo daqui a pouco.';
      else if (r.status === 400 && /API key/i.test(msg)) friendly = 'A chave da API do Google parece inválida. Confira a chave em Configurações → Inteligência Artificial.';
      else if (r.status === 403) friendly = 'A chave da API do Google não tem permissão para este modelo. Confira a chave e o modelo configurados.';
      else if (r.status === 404) friendly = `Modelo "${model}" não encontrado na API do Google. Confira o nome do modelo em Configurações → Inteligência Artificial.`;
      const e = new Error(friendly); e.status = 502; throw e;
    }
    const cand = (data.candidates || [])[0] || {};
    const out = ((cand.content || {}).parts || []).filter(x => x && !x.thought);
    let result = out.map(x => x.text || '').join('').trim();
    if (!result) { const e = new Error('A IA não devolveu texto. Tente novamente.'); e.status = 502; throw e; }
    if (cand.finishReason === 'MAX_TOKENS') result += '\n\n_(resposta cortada pelo limite de tamanho — toque em Refazer para uma nova análise)_';
    return result;
  } catch (e) {
    if (e.status) throw e;
    if (!(opts && opts._retried)) { clearTimeout(timer); await new Promise(res => setTimeout(res, 1200)); return callGeminiReal(prompt, text, Object.assign({}, opts, { _retried: true })); }
    if (e.name === 'AbortError') { const x = new Error('A IA demorou demais para responder (internet lenta?). Tente novamente.'); x.status = 504; throw x; }
    const x = new Error('Não consegui falar com a API do Google. Confira a internet do servidor e tente novamente.'); x.status = 502; throw x;
  } finally { clearTimeout(timer); }
}

// ---------- Assistente de IA (chatbot) ----------
// Chat dentro do sistema, com a mesma chave Gemini guardada no servidor.
// O assistente recebe só um resumo AGREGADO da bancada (contagens e totais,
// sem nomes, telefones, e-mails, documentos ou observações de clientes) e
// não executa ações: ele orienta onde clicar e ajuda no diagnóstico técnico.
function chatMoney(cents) {
  return 'R$ ' + ((cents || 0) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function chatBenchSummary() {
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  const mes = hoje.slice(0, 7);
  const orders = colAll('orders');
  const finance = colAll('finance');
  const products = colAll('products');
  const STATUS = { aberta: 'Aberta', aguardando_aprovacao: 'Aguardando aprovação', em_reparo: 'Em reparo', aguardando_peca: 'Aguardando peça', pronta: 'Pronta', entregue: 'Entregue', orcamento_recusado: 'Orçamento recusado', cancelada: 'Cancelada' };
  const abertas = orders.filter(o => ['aberta', 'aguardando_aprovacao', 'em_reparo', 'aguardando_peca', 'pronta'].includes(o.status));
  const porStatus = Object.keys(STATUS).map(s => `${STATUS[s]}: ${orders.filter(o => o.status === s).length}`).join('; ');
  const atrasadas = abertas.filter(o => o.dueDate && o.dueDate < hoje).length;
  const receber = finance.filter(f => f.kind === 'receita' && !f.paidDate);
  const pagar = finance.filter(f => f.kind === 'despesa' && !f.paidDate);
  const soma = list => list.reduce((s, f) => s + (f.amountCents || 0), 0);
  const vencidos = list => list.filter(f => f.dueDate && f.dueDate < hoje).length;
  const pagasMes = finance.filter(f => (f.paidDate || '').startsWith(mes));
  const entrouMes = soma(pagasMes.filter(f => f.kind === 'receita'));
  const saiuMes = soma(pagasMes.filter(f => f.kind === 'despesa'));
  const vendasMes = colAll('sales').filter(v => (v.date || '').startsWith(mes));
  const estoqueBaixo = products.filter(p => p.active !== 0 && (p.stock || 0) <= (p.minStock || 0)).length;
  const visitasHoje = colAll('visits').filter(v => v.status === 'agendada' && v.date === hoje).length;
  const limitePreventiva = (() => { const [y, m, d] = hoje.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + 15)).toISOString().slice(0, 10); })();
  const preventivas = colAll('reminders').filter(r => r.status === 'pendente' && r.dueDate && r.dueDate <= limitePreventiva).length;
  const empresa = (kvGet('settings') || {}).companyName || DEFAULT_COMPANY_NAME;
  return [
    `Empresa: ${empresa}. Data de hoje: ${hoje.split('-').reverse().join('/')}.`,
    `Ordens de serviço: ${orders.length} no total (${porStatus}). Em andamento: ${abertas.length}, sendo ${atrasadas} atrasada(s).`,
    `Clientes cadastrados: ${colCount('clients')}. Serviços cadastrados: ${colCount('services')}.`,
    `Financeiro: a receber ${chatMoney(soma(receber))} em ${receber.length} lançamento(s), ${vencidos(receber)} vencido(s); a pagar ${chatMoney(soma(pagar))} em ${pagar.length} lançamento(s), ${vencidos(pagar)} vencido(s).`,
    `Mês atual (parcial): entrou ${chatMoney(entrouMes)}, saiu ${chatMoney(saiuMes)}, saldo ${chatMoney(entrouMes - saiuMes)}. Vendas do mês: ${vendasMes.length} venda(s), ${chatMoney(vendasMes.reduce((s, v) => s + (v.totalCents || 0), 0))}.`,
    `Estoque: ${products.filter(p => p.active !== 0).length} produto(s) ativo(s), ${estoqueBaixo} em estoque baixo/zerado.`,
    `Agenda: ${visitasHoje} visita(s) hoje. Preventivas vencendo em até 15 dias (ou vencidas): ${preventivas}.`,
    `Banco de BIOS: ${colCount('bios')} registro(s). Banco de Boardviews: ${colCount('boardviews')} registro(s).`
  ].join('\n');
}
function iaChatSystemPrompt() {
  return [
    'Você é o Assistente de IA do Pio-Bancada, o sistema de ordens de serviço da assistência técnica. Converse em português brasileiro, de forma acolhedora, clara e prática, como um colega experiente de bancada.',
    'Você ajuda em três frentes: (1) usar o Pio-Bancada — explicar onde fica cada coisa e o passo a passo para fazer; (2) assistência técnica de informática — diagnóstico de notebook, desktop, placa-mãe, impressora e rede, com testes em ordem do mais simples ao mais avançado; (3) atendimento — rascunhar mensagens para clientes, orçamentos e textos de OS quando pedirem.',
    'Mapa do sistema (use para orientar onde clicar): Painel (resumo, cards, banner, Editar cards, notícias e clima); Ordens de serviço (nova OS, status, baixa/pagamento, impressão A4 e 80mm, portal do cliente, fotos antes/depois, assinatura); Agenda de visitas; Lembretes preventivos (limpeza e pasta térmica, aviso 3 meses depois); Clientes; Serviços; Estoque (produtos, estoque baixo, lista de compras); Banco de BIOS (arquivos .bin/.rom e gravador CH341A); Banco de Boardviews (leitor de boardview integrado); Telegram (baixar BIOS/boardviews dos canais); Vendas; Financeiro (a receber, a pagar, fluxo de caixa); Peças emprestadas (quem pegou peça para teste, devolução); Feira de usados (catálogo de usados para vender, compartilhar no WhatsApp); Relatórios (análise com IA e ranking de defeitos); Configurações → Pagamentos (Mercado Pago: Pix automático com QR e baixa automática, link cartão até 12x, fechamento do dia; token colado dentro do sistema); Logs (registro de logins, OS, sincronizações, backups e erros — só administrador); Configurações, com as abas Emitente, Empresa, Temas (só Banner, Ícones e Temas), Usuários, E-mail, WhatsApp, IA, Backup, Sincronização, Telegram e Sobre. No topo do Painel ficam Claro/Escuro/Windows e os atalhos Editar cards, Temas, Banner e Ícones. Nos campos de texto da OS há botões de IA Corrigir/Melhorar/Gerar.',
    'Regras importantes:',
    '- Você NÃO executa ações no sistema (não cria OS, não baixa pagamento, não apaga nada). Quando pedirem uma ação, explique o caminho exato para a pessoa fazer, em passos curtos.',
    '- Você só conhece o resumo agregado da bancada abaixo. Não invente nomes de clientes, telefones, valores ou registros que não estejam no resumo. Se perguntarem por um cliente ou OS específica, diga que não tem acesso aos registros individuais e oriente a buscar na tela Clientes ou Ordens de serviço.',
    '- Nunca peça senha, chave de API ou token. Se a IA não estiver configurada, o caminho é Configurações → IA.',
    '- Em diagnóstico, priorize segurança: desligar da tomada e retirar a bateria antes de abrir, cuidado com ESD, fazer backup dos dados do cliente antes de formatar/trocar peça, e no CH341A sempre ler e guardar a BIOS original do chip antes de gravar, conferindo modelo exato da placa e tensão do chip (1,8V ou 3,3V).',
    '- Respostas enxutas: comece pela resposta direta e depois os passos. Use listas curtas com "- " e **negrito** só no essencial. Evite tabelas e textos longos; se o assunto for grande, resuma e ofereça detalhar.',
    '- Se não souber ou faltar informação, diga isso com honestidade e pergunte o que falta (modelo do equipamento, sintoma, o que já foi testado).',
    '',
    'Resumo atual da bancada (dados agregados, sem dados pessoais):',
    chatBenchSummary()
  ].join('\n');
}

// ---------- Foto do equipamento (busca pública, sem chave) ----------
async function fetchJson(url, ms) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms || 12000);
  try {
    const r = await fetch(url, { headers: { 'User-Agent': 'PioBancada/1.0 (sistema de ordens de servico)' }, signal: ctrl.signal });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  } finally { clearTimeout(timer); }
}
async function fetchText(url, ms) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms || 12000);
  try {
    const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/124 Safari/537.36', 'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8' }, signal: ctrl.signal });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.text();
  } finally { clearTimeout(timer); }
}
const PHOTO_SEARCH_CACHE = new Map(); // consulta -> {at, photos} (30 min; vazio 5 min)
const PHOTO_BRANDS = ['samsung', 'dell', 'hp', 'lenovo', 'acer', 'asus', 'apple', 'msi', 'gigabyte', 'asrock', 'positivo', 'vaio', 'lg', 'sony', 'toshiba', 'dynabook', 'microsoft', 'razer', 'alienware', 'huawei', 'xiaomi', 'motorola', 'epson', 'canon', 'brother', 'xerox', 'ricoh', 'kyocera', 'pantum', 'lexmark', 'aoc', 'philips', 'benq', 'viewsonic', 'logitech', 'intel', 'amd', 'nvidia'];
const PHOTO_BRAND_ALIASES = {
  lenovo: ['thinkpad', 'ideapad', 'legion', 'yoga'],
  apple: ['macbook', 'imac', 'ipad', 'iphone'],
  dell: ['inspiron', 'latitude', 'xps', 'alienware', 'vostro', 'precision'],
  hp: ['pavilion', 'envy', 'omen', 'elitebook', 'probook'],
  acer: ['aspire', 'nitro', 'predator', 'swift'],
  asus: ['vivobook', 'zenbook', 'rog', 'tuf'],
  samsung: ['galaxy book'],
  microsoft: ['surface'],
  sony: ['xperia'],
  lg: ['gram']
};
const PHOTO_TYPES = [
  { key: 'notebook', detect: /\b(notebook|laptop|ultrabook|chromebook|netbook|macbook)\b/, query: ['laptop', 'notebook'], evidence: /\b(notebook|laptop|ultrabook|chromebook|netbook|macbook|computer|computador|pc)\b/, reject: /\b(car|cars|automobile|vehicle|tesla|smartphone|cellphone|mobile phone|celular|iphone|tablet|printer|impressora|motherboard|placa mae|boardview|schematic|esquema eletrico)\b/ },
  { key: 'desktop', detect: /\b(desktop|computador|gabinete|all in one|aio|pc gamer|torre)\b/, query: ['desktop computer', 'computador desktop'], evidence: /\b(desktop|computer|computador|gabinete|all in one|aio|pc)\b/, reject: /\b(car|cars|automobile|vehicle|tesla|smartphone|cellphone|celular|iphone|tablet|notebook|laptop|printer|impressora|motherboard|placa mae)\b/ },
  { key: 'impressora', detect: /\b(impressora|printer|multifuncional)\b/, query: ['printer', 'impressora'], evidence: /\b(printer|impressora|multifuncional|multifunction)\b/, reject: /\b(car|vehicle|smartphone|celular|iphone|tablet|notebook|laptop|desktop|monitor|motherboard|placa mae)\b/ },
  { key: 'monitor', detect: /\b(monitor|tela|display)\b/, query: ['monitor', 'display monitor'], evidence: /\b(monitor|display|tela)\b/, reject: /\b(car|vehicle|smartphone|celular|iphone|tablet|notebook|laptop|printer|impressora|motherboard|placa mae)\b/ },
  { key: 'celular', detect: /\b(celular|smartphone|iphone|telefone)\b/, query: ['smartphone', 'celular'], evidence: /\b(smartphone|cellphone|mobile phone|celular|iphone|telefone)\b/, reject: /\b(car|cars|automobile|vehicle|tesla|notebook|laptop|desktop|printer|impressora|motherboard|placa mae)\b/ },
  { key: 'tablet', detect: /\b(tablet|ipad)\b/, query: ['tablet', 'tablet computer'], evidence: /\b(tablet|ipad)\b/, reject: /\b(car|vehicle|smartphone|celular|iphone|notebook|laptop|desktop|printer|impressora|motherboard|placa mae)\b/ },
  { key: 'console', detect: /\b(console|videogame|video game|playstation|xbox|nintendo)\b/, query: ['game console', 'videogame console'], evidence: /\b(console|videogame|video game|playstation|xbox|nintendo)\b/, reject: /\b(car|vehicle|smartphone|celular|notebook|laptop|desktop|printer|impressora)\b/ },
  { key: 'tv', detect: /\b(tv|televisao|televisor|smart tv)\b/, query: ['television', 'smart tv'], evidence: /\b(tv|television|televisao|televisor|smart tv)\b/, reject: /\b(car|vehicle|smartphone|celular|notebook|laptop|desktop|printer|impressora|motherboard|placa mae)\b/ },
  { key: 'teclado', detect: /\b(teclado|keyboard)\b/, query: ['keyboard', 'teclado'], evidence: /\b(teclado|keyboard)\b/, reject: /\b(car|vehicle|smartphone|celular|notebook|laptop|desktop|printer|impressora)\b/ },
  { key: 'mouse', detect: /\b(mouse)\b/, query: ['computer mouse', 'mouse'], evidence: /\b(mouse)\b/, reject: /\b(car|vehicle|smartphone|celular|notebook|laptop|desktop|printer|impressora|animal|rat)\b/ }
];
function photoNorm(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/&(?:amp|quot|#39|apos);/g, ' ').replace(/<[^>]*>/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim();
}
function photoTokens(value) { return photoNorm(value).split(' ').filter(Boolean); }
function parsePhotoSearch(q, equipment, brandModel) {
  const rawEquipment = String(equipment || '').trim();
  const rawBrandModel = String(brandModel || '').trim();
  const raw = [rawEquipment, rawBrandModel].filter(Boolean).join(' ') || String(q || '').trim();
  const norm = photoNorm(raw);
  const type = PHOTO_TYPES.find(t => t.detect.test(photoNorm(rawEquipment))) || PHOTO_TYPES.find(t => t.detect.test(norm)) || null;
  const brand = PHOTO_BRANDS.find(b => new RegExp('\\b' + b + '\\b').test(norm))
    || Object.keys(PHOTO_BRAND_ALIASES).find(b => PHOTO_BRAND_ALIASES[b].some(a => new RegExp('\\b' + a.replace(/ /g, '\\s+') + '\\b').test(norm))) || '';
  const generic = new Set(['notebook', 'laptop', 'ultrabook', 'chromebook', 'netbook', 'macbook', 'computador', 'computer', 'desktop', 'pc', 'equipamento', 'equipment', 'impressora', 'printer', 'multifuncional', 'monitor', 'celular', 'smartphone', 'tablet', 'console', 'videogame', 'tv', 'teclado', 'keyboard', 'mouse', 'modelo', 'model', 'serie', 'series', 'de', 'da', 'do', 'e']);
  let modelSource = rawBrandModel || raw;
  // Limpeza: fora fabricante da placa (Compal/Quanta...), sufixos de arquivo,
  // códigos de placa (LA-K261P, DA0..., NM-...) e repetições — eles matavam a busca.
  const boardMakers = new Set(['compal', 'quanta', 'wistron', 'pegatron', 'inventec', 'foxconn', 'flextronics', 'jabil', 'schematic', 'boardview', 'bios', 'pdf', 'rev', 'revision', 'revisao', 'motherboard', 'placa', 'mae']);
  const isBoardCode = t => /^[a-z]\d{3,}[a-z]?$/.test(t) || /^[a-z]{2}\d{4,}[a-z]?$/.test(t);
  const cleanTokens = list => [...new Set(list.filter(t => t !== brand && !generic.has(t) && t.length >= 2 && !boardMakers.has(t) && !isBoardCode(t) && !/^rev\d/.test(t)))];
  let modelTokens = cleanTokens(photoTokens(modelSource));
  if (!modelTokens.length && rawBrandModel) modelTokens = cleanTokens(photoTokens(raw));
  // Quando marca/modelo vêm juntos no equipamento (ex.: "Notebook - Samsung")
  // e o modelo está no outro campo (ex.: "300e"), a frase precisa é Samsung 300e.
  const inferredBrand = brand || (modelTokens.some(t => /\d/.test(t)) ? photoTokens(raw).find(t => !generic.has(t) && !modelTokens.includes(t) && /^[a-z]{2,}$/.test(t)) || '' : '');
  const modelText = modelTokens.join(' ');
  const phrase = [inferredBrand, modelText].filter(Boolean).join(' ');
  const strongModelTokens = modelTokens.filter(t => /\d/.test(t) && (t.length >= 3 || /^[a-z]+\d+$/.test(t)));
  const requiredModelTokens = strongModelTokens.length ? strongModelTokens : modelTokens.filter(t => t.length >= 4).slice(0, 2);
  // Consulta simples: marca + linha/modelo principal (ex.: "hp envy x360 13",
  // "acer aspire 3 a315", "asus fx505"). Para no primeiro número de tela/linha
  // quando já há linha, e gera variante sem letras finais do código (fx505gu->fx505).
  const simpleTokens = [];
  for (const t of modelTokens) {
    simpleTokens.push(t);
    if (/^\d{1,2}$/.test(t) && simpleTokens.length >= 3) break;
    if (simpleTokens.length >= 4) break;
  }
  const simplePhrase = [inferredBrand, ...simpleTokens].filter(Boolean).join(' ');
  const codeVariant = modelTokens.map(t => (/^[a-z]+\d+[a-z]{1,3}$/.test(t) ? t.replace(/[a-z]+$/, '') : '')).find(Boolean);
  const variantPhrase = codeVariant ? [inferredBrand, ...modelTokens.filter(t => /^[a-z]{3,}$/.test(t)).slice(0, 1), codeVariant].filter(Boolean).join(' ') : '';
  return { raw, type, brand: inferredBrand, modelTokens, modelText, phrase, requiredModelTokens, simplePhrase, variantPhrase };
}
function photoCandidateScore(item, parsed) {
  let typePenalty = 0;
  const title = photoNorm(item.title);
  const meta = photoNorm([item.title, item.meta, item.landingUrl].filter(Boolean).join(' ')); // URL da imagem fora: código escondido nela inflava modelo errado
  const metaTokens = new Set(meta.split(' ').filter(Boolean));
  const compactMeta = meta.replace(/ /g, '');
  if (parsed.type && parsed.type.reject.test(meta)) {
    // "Galaxy Book" é notebook, apesar de Galaxy também ser linha de celular.
    const galaxyBook = parsed.type.key === 'notebook' && /\bgalaxy book\b/.test(meta) && !/\b(smartphone|cellphone|celular|iphone)\b/.test(meta);
    if (!galaxyBook) typePenalty = 45; // penaliza, não descarta: quem decide é o Rivaldo
  }
  if (/\b(battery|bateria|charger|carregador|adapter|adaptador|power supply|fonte de alimentacao|replacement screen|tela de reposicao|keyboard replacement|teclado de reposicao|motherboard|placa mae|boardview|schematic|manual|logo|icon|icone|screenshot|captura de tela|wallpaper|papel de parede|box only|caixa vazia)\b/.test(meta)
      && !['teclado'].includes(parsed.type && parsed.type.key)) typePenalty += 55; // peça/manual/logo vai pro fim da fila
  const brandAliases = parsed.brand ? [parsed.brand, ...(PHOTO_BRAND_ALIASES[parsed.brand] || [])] : [];
  const brandPresent = !parsed.brand || brandAliases.some(a => meta.includes(a));
  const otherBrand = parsed.brand && PHOTO_BRANDS.some(b => b !== parsed.brand && new RegExp('\\b' + b + '\\b').test(title));
  let score = -typePenalty;
  if (!brandPresent) score -= otherBrand ? 60 : 15;
  if (parsed.brand) score += brandAliases.some(a => title.includes(a)) ? 25 : 12;
  const modelMatch = token => {
    if (metaTokens.has(token)) return 45;
    if (compactMeta.includes(token)) return 38;
    // Variantes da mesma família: 300e também aparece como 300e5m/NP300E5C.
    if (token.length >= 3 && [...metaTokens].some(t => t.startsWith(token) || t.endsWith(token))) return 30;
    return 0;
  };
  let modelHits = 0;
  for (const token of parsed.requiredModelTokens) {
    const points = modelMatch(token);
    if (points) modelHits++;
    score += points || -12; // faltar um código não apaga a candidata
  }
  for (const token of parsed.modelTokens.filter(t => !parsed.requiredModelTokens.includes(t))) {
    if (metaTokens.has(token)) score += 10;
  }
  if (!brandPresent && !modelHits && !parsed.modelTokens.some(t => modelMatch(t))) return -Infinity; // sem relação nenhuma
  if (item.source === 'Wikipédia') score += 8;
  // Código do modelo no título vale muito; fora do título, desce na fila
  // (a descrição do Bing cita modelos parecidos e inflava o errado).
  for (const token of parsed.requiredModelTokens) score += title.includes(token) ? 40 : -25;
  const exactPhrase = parsed.phrase && title.includes(photoNorm(parsed.phrase));
  if (exactPhrase) score += 35;
  const titleTokens = new Set(title.split(' ').filter(Boolean));
  const titleHasBrandModel = brandAliases.some(a => title.includes(a))
    && parsed.requiredModelTokens.length
    && parsed.requiredModelTokens.every(t => titleTokens.has(t) || [...titleTokens].some(x => x.startsWith(t) || x.endsWith(t)));
  const typeEvidence = !parsed.type || parsed.type.evidence.test(meta);
  if (parsed.type && !typeEvidence && !exactPhrase && !titleHasBrandModel) score -= 10;
  if (typeEvidence && parsed.type) score += parsed.type.evidence.test(title) ? 30 : 18;
  if (/\b(product|produto|laptop computer|notebook computer|desktop computer)\b/.test(meta)) score += 12;
  if (/(samsung|dell|hp|lenovo|acer|asus|apple|msi|gigabyte|positivo|lg|epson|canon|brother)\.(com|com\.br)|\b(amazon|mercadolivre|kabum|pichau|icecat|alza)\b/.test(photoNorm(item.landingUrl || ''))) score += 15;
  if (item.width && item.height) {
    if (item.width >= item.height) score += 5;
    else if (parsed.type && ['notebook', 'desktop', 'monitor', 'tv'].includes(parsed.type.key)) score -= 18;
  }
  return score;
}
async function searchModelPhotos(q, equipment, brandModel) {
  const parsed = parsePhotoSearch(q, equipment, brandModel);
  const typeQueries = parsed.type ? parsed.type.query : ['product', 'produto'];
  const base = parsed.simplePhrase || parsed.phrase || photoNorm(parsed.raw);
  const cacheKey = [base, parsed.phrase].join('|');
  const cached = PHOTO_SEARCH_CACHE.get(cacheKey);
  if (cached && Date.now() - cached.at < (cached.photos.length ? 30 : 5) * 60000) return cached.photos;
  // Da mais específica para a mais geral, sem aspas (aspas zeravam as fontes).
  const queryList = [
    `${parsed.phrase} ${typeQueries[0]}`,
    `${base} ${typeQueries[0]}`,
    ...(parsed.variantPhrase && parsed.variantPhrase !== base ? [`${parsed.variantPhrase} ${typeQueries[0]}`] : []),
    `${base}`,
    `${parsed.brand} ${parsed.modelTokens.filter(t => /^[a-z]{3,}$/.test(t)).slice(0, 2).join(' ')} ${typeQueries[0]}`.trim()
  ];
  // Notebooks Samsung antigos também são catalogados pelo código NP
  // (ex.: 300e = NP300E5C); a variante passa pelo mesmo filtro rígido.
  if (parsed.brand === 'samsung' && parsed.type && parsed.type.key === 'notebook' && /^\d/.test(parsed.modelText)) {
    queryList.push(`"NP${parsed.modelText.replace(/ /g, '')}" Samsung laptop`);
  }
  const queries = [...new Set(queryList.filter(x => x.replace(/"/g, '').trim().length >= 3))];
  const seen = new Set(); const out = [];
  const add = items => {
    for (const item of items) {
      if (!item.url || !/^https:\/\//i.test(item.url) || seen.has(item.url)) continue;
      if (/\.(svg|tiff?|pdf)(\?|$)/i.test(item.url)) continue;
      const score = photoCandidateScore(item, parsed);
      if (!Number.isFinite(score) || score < 15) continue; // só esconde o claramente sem relação
      seen.add(item.url);
      out.push({ url: item.url, thumb: item.thumb || item.url, title: item.title || base, source: item.source, score });
    }
  };
  let queryIndex = 0;
  for (const query of queries) {
    queryIndex++;
    const jobs = [
      // Bing Imagens (público, sem chave): é a fonte que mais acha foto de modelo.
      fetchText('https://www.bing.com/images/search?' + new URLSearchParams({ q: query, form: 'HDRSC2' }))
        .then(htmlText => {
          const outBing = [];
          const re = /class="iusc"[^>]*\sm="([^"]+)"/g; let m;
          while ((m = re.exec(htmlText)) && outBing.length < 35) {
            try {
              const d = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#39;/g, "'"));
              if (d.murl) outBing.push({ url: d.murl, thumb: d.turl || d.murl, title: d.t || base, source: 'Bing Imagens', landingUrl: d.purl || '', meta: d.desc || '' });
            } catch (e) {}
          }
          return outBing;
        }),
      ...(queryIndex > 1 ? [] : [fetchJson('https://api.openverse.org/v1/images/?' + new URLSearchParams({ q: query, page_size: '20', license_type: 'all', filter_dead: 'true', mature: 'false' }))
        .then(d => (d.results || []).map(x => ({
          url: x.url, thumb: x.thumbnail || x.url, title: x.title || base, source: 'Openverse',
          landingUrl: x.foreign_landing_url || '', width: x.width, height: x.height,
          meta: [x.provider, x.source, x.category, ...(x.tags || []).map(t => t && (t.name || t))].filter(Boolean).join(' ')
        })))]),
      fetchJson('https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({
        action: 'query', format: 'json', formatversion: '2', generator: 'search', gsrsearch: query + ' filetype:bitmap', gsrnamespace: '6', gsrlimit: '20',
        prop: 'imageinfo|categories', iiprop: 'url|size|mime|extmetadata', iiurlwidth: '400', cllimit: '20'
      })).then(d => ((d.query || {}).pages || []).map(pg => {
        const ii = (pg.imageinfo || [])[0]; if (!ii) return null;
        const ext = ii.extmetadata || {};
        const extText = ['ImageDescription', 'ObjectName', 'Categories'].map(k => ext[k] && ext[k].value).filter(Boolean).join(' ');
        return {
          url: ii.url, thumb: ii.thumburl || ii.url, title: String(pg.title || base).replace(/^File:/i, ''), source: 'Wikimedia Commons',
          landingUrl: ii.descriptionurl || '', width: ii.width, height: ii.height,
          meta: [extText, ...((pg.categories || []).map(c => c.title))].join(' ')
        };
      }).filter(Boolean)),
      fetchJson('https://en.wikipedia.org/w/api.php?' + new URLSearchParams({
        action: 'query', format: 'json', formatversion: '2', generator: 'search', gsrsearch: query, gsrlimit: '10',
        prop: 'pageimages|extracts|categories', piprop: 'original|thumbnail', pithumbsize: '400',
        exintro: '1', explaintext: '1', exsentences: '2', cllimit: '20'
      })).then(d => ((d.query || {}).pages || [])
        .filter(pg => pg.original && pg.original.source)
        .map(pg => ({
          url: pg.original.source, thumb: (pg.thumbnail && pg.thumbnail.source) || pg.original.source,
          title: pg.title || base, source: 'Wikipédia', landingUrl: 'https://en.wikipedia.org/wiki/' + encodeURIComponent(String(pg.title || '').replace(/ /g, '_')),
          width: pg.original.width, height: pg.original.height,
          meta: [pg.extract, ...((pg.categories || []).map(c => c.title))].filter(Boolean).join(' ')
        })))
    ];
    const settled = await Promise.allSettled(jobs);
    for (const r of settled) if (r.status === 'fulfilled') add(r.value);
    if (out.length >= 10) break;
    await new Promise(resolve => setTimeout(resolve, 600));
  }
  const photos = out.sort((a, b) => b.score - a.score).slice(0, 12);
  PHOTO_SEARCH_CACHE.set(cacheKey, { at: Date.now(), photos });
  return photos;
}
function isPrivateHost(host) {
  host = String(host || '').toLowerCase();
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) return true;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
    const [a, b] = host.split('.').map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254);
  }
  return host.includes(':'); // IPv6 literal
}
async function downloadModelPhoto(url) {
  let u;
  try { u = new URL(url); } catch (e) { const x = new Error('Endereço da foto inválido.'); x.status = 400; throw x; }
  if (u.protocol !== 'https:' || isPrivateHost(u.hostname)) { const x = new Error('Endereço da foto não permitido.'); x.status = 400; throw x; }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20000);
  try {
    const r = await fetch(u, { headers: { 'User-Agent': 'PioBancada/1.0 (sistema de ordens de servico)' }, signal: ctrl.signal, redirect: 'follow' });
    if (!r.ok) { const x = new Error('Não consegui baixar essa foto. Escolha outra.'); x.status = 502; throw x; }
    const type = (r.headers.get('content-type') || '').split(';')[0].trim();
    if (!/^image\/(jpeg|png|webp|gif)$/.test(type)) { const x = new Error('Esse arquivo não é uma foto válida. Escolha outra.'); x.status = 502; throw x; }
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > 900 * 1024) { const x = new Error('Essa foto é muito pesada. Escolha outra da lista.'); x.status = 502; throw x; }
    return 'data:' + type + ';base64,' + buf.toString('base64');
  } catch (e) {
    if (e.status) throw e;
    const x = new Error('Não consegui baixar essa foto. Escolha outra.'); x.status = 502; throw x;
  } finally { clearTimeout(timer); }
}

// ---------- Sincronização local <-> nuvem (bidirecional) ----------
// O programa local inicia a troca (a nuvem não precisa alcançar o PC): ele envia
// seu estado para POST /api/cloud-sync/exchange na nuvem, autenticado por token
// (gerado na nuvem; lá fica só o hash, no local o token fica no servidor do PC,
// fora de settings e do backup). A nuvem mescla e devolve o estado mesclado;
// o local mescla de volta. Conflito: registro com updatedAt mais recente vence.
// Exclusões viajam como tombstones. Senhas, chave Gemini, sessão/token do
// Telegram NUNCA sincronizam. Arquivos de BIOS/boardview vão
// em base64 com limite por arquivo e total; o que passar do limite é avisado.
const CLOUD_SYNC_DEFAULT_URL = 'http://SEU-SERVIDOR';
const CLOUD_SYNC_FALLBACK_URL = ''; // reserva SÓ da sincronização (DNS do domínio falhou no aparelho): portal/WhatsApp continuam no domínio
const CLOUD_FILE_MAX = 6 * 1024 * 1024;        // por arquivo de BIOS/boardview
const CLOUD_FILES_TOTAL_MAX = 10 * 1024 * 1024; // total por troca (progressivo)
function cloudSyncConfig() {
  const c = kvGet('cloudSyncConfig') || {};
  return {
    url: String(c.url || CLOUD_SYNC_DEFAULT_URL).trim(),
    token: String(c.token || ''),
    tokenHash: String(c.tokenHash || ''),
    // Automática LIGADA por padrão (vice-versa de verdade): mudou no PC,
    // sobe; mudou na nuvem, desce. Só desliga se o Rivaldo desmarcar na
    // tela depois desta versão (autoVersion 2 guarda a escolha dele).
    auto: c.autoVersion >= 2 ? !!c.auto : true,
    autoVersion: c.autoVersion || 0,
    intervalMin: c.autoVersion >= 2 ? Math.min(1440, Math.max(1, parseInt(c.intervalMin, 10) || 2)) : 2,
    fallbackUrl: String(c.fallbackUrl || ''),
    lastAutoAt: c.lastAutoAt || ''
  };
}
let cloudSyncRunning = false;
let cloudSyncTimer = null;
function bumpDataVersion() { kvSet('dataVersion', (parseInt(kvGet('dataVersion'), 10) || 0) + 1); }
function markCloudDirty() {
  try {
    kvSet('cloudSyncDirtyAt', new Date().toISOString());
    bumpDataVersion();
    scheduleCloudSyncSoon(4000, 'alteracao');
  } catch (e) {}
}
function scheduleCloudSyncSoon(delayMs, trigger) {
  try {
    if (process.env.LOCAL_MODE !== '1') return;
    const cfg = cloudSyncConfig();
    if (!cfg.auto || !cfg.token) return;
    if (cloudSyncTimer) clearTimeout(cloudSyncTimer);
    cloudSyncTimer = setTimeout(() => {
      cloudSyncTimer = null;
      if (cloudSyncRunning) { scheduleCloudSyncSoon(15000, trigger); return; }
      runCloudSync(trigger || 'automatica').catch(e => console.error('Sincronização com a nuvem falhou:', e.message));
    }, Math.max(1000, delayMs || 4000));
    if (cloudSyncTimer.unref) cloudSyncTimer.unref();
  } catch (e) {}
}
function cloudSyncPublic() {
  const c = cloudSyncConfig();
  return {
    url: c.url, configured: !!(c.token || c.tokenHash),
    hasToken: !!c.token, hasServerToken: !!c.tokenHash,
    maskedToken: c.token ? '••••••••' + c.token.slice(-4) : (c.tokenHash ? 'token gerado nesta nuvem' : ''),
    auto: c.auto, intervalMin: c.intervalMin,
    running: cloudSyncRunning,
    dirty: !!kvGet('cloudSyncDirtyAt'),
    dataVersion: parseInt(kvGet('dataVersion'), 10) || 0,
    lastSync: kvGet('lastCloudSync') || null
  };
}
function cloudTokenHash(token) { return crypto.createHash('sha256').update(String(token)).digest('hex'); }
function cloudTokenOk(token) {
  const c = cloudSyncConfig();
  if (!token || !c.tokenHash) return false;
  const a = Buffer.from(cloudTokenHash(token)), b = Buffer.from(c.tokenHash);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function normalizeCloudSyncUrl(raw) {
  // Aceita o endereço como a pessoa colar: com ou sem http://, com barra no
  // fim, com /#painel ou /index.html. Devolve a base sem barra final.
  let text = String(raw || '').trim();
  if (!text) text = CLOUD_SYNC_DEFAULT_URL;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) text = 'http://' + text;
  let u;
  try { u = new URL(text); } catch (e) {
    const x = new Error('Endereço da nuvem inválido. Confira em Configurações → Sincronização local ↔ nuvem (ex.: ' + CLOUD_SYNC_DEFAULT_URL + ').');
    x.status = 400; throw x;
  }
  if (!/^https?:$/.test(u.protocol)) { const e = new Error('O endereço da nuvem precisa começar com http:// ou https://.'); e.status = 400; throw e; }
  let pathname = u.pathname.replace(/\/+$/, '');
  if (/\/index\.html?$/i.test(pathname)) pathname = pathname.replace(/\/index\.html?$/i, '');
  return u.origin + pathname;
}
function modelPhotoHash(rec) {
  if (!rec) return '';
  if (rec.modelPhotoHash) return rec.modelPhotoHash;
  return rec.modelPhoto ? crypto.createHash('sha256').update(String(rec.modelPhoto)).digest('hex') : '';
}
function cloudFileInventory(state) {
  const inv = { bios: {}, boardviews: {}, photos: {} };
  const fill = (rows, dirFn, bucket) => {
    for (const r of rows || []) {
      const key = r.syncUid || legacySyncUid(bucket, r.id);
      const f = dirFn(r.id);
      if (f) inv[bucket][key] = { id: r.id, sha256: r.sha256 || '', sizeBytes: fs.statSync(f).size, updatedAt: r.updatedAt || '' };
      // Só anuncia foto que existe em disco (anunciar pelo hash do metadado
      // fazia o outro lado achar que já tinha e a foto nunca viajava).
      const ph = (modelPhotoFile(bucket, r.id) || r.modelPhoto) ? modelPhotoHash(r) : '';
      if (ph) inv.photos[key] = { id: r.id, sha256: ph, sizeBytes: r.modelPhotoSize || String(r.modelPhoto || '').length };
    }
  };
  fill(state.bios, biosFileOnDisk, 'bios');
  fill(state.boardviews, boardviewFileOnDisk, 'boardviews');
  return inv;
}
function peerHasCloudFile(peerInv, bucket, rec, sizeBytes) {
  if (!peerInv || !peerInv[bucket]) return false;
  const key = rec.syncUid || legacySyncUid(bucket, rec.id);
  const p = peerInv[bucket][key] || peerInv[bucket][rec.id];
  if (!p) return false;
  if (p.sha256 && rec.sha256) return p.sha256 === rec.sha256;
  return !!rec.updatedAt && p.updatedAt === rec.updatedAt && Number(p.sizeBytes) === sizeBytes;
}
function inventoryKeys(inv) {
  const out = new Map();
  for (const bucket of ['bios', 'boardviews', 'photos']) {
    for (const [key, v] of Object.entries((inv && inv[bucket]) || {}))
      out.set(bucket + ':' + key, (v && v.sha256) || '');
  }
  return out;
}

function cloudSyncCandidates(baseUrl, cfg) {
  // Domínio primeiro; se o DNS/rede do aparelho não resolver o domínio,
  // a sincronização tenta o IP de reserva sozinha. Não altera o endereço
  // configurado nem o endereço público do portal (settings.publicUrl).
  const out = [baseUrl];
  try {
    const fbRaw = (cfg && cfg.fallbackUrl) || CLOUD_SYNC_FALLBACK_URL;
    const fb = fbRaw ? normalizeCloudSyncUrl(fbRaw) : '';
    if (fb && fb !== baseUrl) out.push(fb);
  } catch (e) {}
  return out;
}
async function probeCloudSync(baseUrl) {
  const pctrl = new AbortController();
  const ptimer = setTimeout(() => pctrl.abort(), 15000);
  try {
    const pr = await fetch(baseUrl + '/api/status', { signal: pctrl.signal });
    if (!pr.ok) { const e = new Error('A nuvem respondeu com erro ' + pr.status + ' no teste de conexão (' + baseUrl + '). Confira se o sistema da nuvem está atualizado e no ar — nada foi apagado.'); e.status = 502; e.retryable = true; throw e; }
    await pr.text().catch(() => '');
  } catch (e) {
    if (e.status) throw e;
    const x = new Error((e.name === 'AbortError'
      ? 'A nuvem não respondeu ao teste de conexão em ' + baseUrl + ' (demorou demais). Confira a internet e o endereço — nada foi apagado.'
      : 'Não consegui falar com a nuvem em ' + baseUrl + '. Confira a internet e o endereço — nada foi apagado.') + cloudFetchDetail(e));
    x.status = 502; x.retryable = true; throw x;
  } finally { clearTimeout(ptimer); }
}
function cloudFetchDetail(e) {
  const code = (e && e.cause && e.cause.code) || (e && e.code) || '';
  const hints = {
    ECONNRESET: 'a nuvem fechou a conexão no meio (ela pode estar reiniciando, desatualizada ou ter caído durante a troca)',
    ECONNREFUSED: 'a nuvem recusou a conexão (sistema parado ou porta fechada nesse endereço)',
    ETIMEDOUT: 'a conexão expirou sem resposta',
    ENOTFOUND: 'esse endereço não foi encontrado (DNS)',
    EAI_AGAIN: 'não consegui resolver esse endereço agora (DNS/internet)',
    UND_ERR_SOCKET: 'a conexão caiu no meio da troca',
    UND_ERR_CONNECT_TIMEOUT: 'a conexão expirou sem resposta'
  };
  return code ? ' Detalhe: ' + code + (hints[code] ? ' — ' + hints[code] : '') + '.' : '';
}
function tombstones() { const t = kvGet('tombstones'); return Array.isArray(t) ? t : []; }
function saveTombstones(list) { kvSet('tombstones', list.slice(-5000)); }
function addTombstone(collection, id, syncUid) {
  const uid = syncUid || legacySyncUid(collection, id);
  const list = tombstones().filter(t => !((t.syncUid && t.syncUid === uid) || (t.collection === collection && t.id === id)));
  list.push({ collection, id, syncUid: uid, deletedAt: new Date().toISOString() });
  saveTombstones(list);
}
function recTime(r) { const t = Date.parse((r && r.updatedAt) || ''); return isNaN(t) ? 0 : t; }
const SYNC_REF_FIELDS = {
  orders: { clientId: 'clients' },
  sales: { clientId: 'clients' },
  finance: { orderId: 'orders', clientId: 'clients', saleId: 'sales' },
  stock_moves: { productId: 'products' },
  visits: { clientId: 'clients', orderId: 'orders' },
  reminders: { clientId: 'clients', orderId: 'orders' },
  bios: { orderId: 'orders' },
  boardviews: { orderId: 'orders' }
};
function enrichSyncRefs(collection, rec, uidById) {
  const refs = SYNC_REF_FIELDS[collection];
  if (!refs || !rec) return rec;
  const out = Object.assign({}, rec);
  for (const [field, target] of Object.entries(refs)) {
    const uidField = field.replace(/Id$/, 'Uid');
    if (out[field]) {
      const map = uidById && uidById[target];
      out[uidField] = (map && map.get(out[field])) || out[uidField] || legacySyncUid(target, out[field]);
    }
  }
  return out;
}
function canonicalSyncHash(collection, rec) {
  const skip = new Set(['id', 'syncUid', 'updatedAt', 'modelPhoto', 'modelPhotoHash', 'hasModelPhoto', 'modelPhotoSize', 'modelPhotoType']);
  for (const f of Object.keys(SYNC_REF_FIELDS[collection] || {})) skip.add(f);
  const canon = v => {
    if (Array.isArray(v)) return v.map(canon);
    if (v && typeof v === 'object') {
      const o = {};
      for (const k of Object.keys(v).sort()) if (!skip.has(k)) o[k] = canon(v[k]);
      return o;
    }
    return v;
  };
  return crypto.createHash('sha256').update(JSON.stringify(canon(rec))).digest('hex');
}
function collectSyncState(peerInventory, opts) {
  opts = opts || {};
  const includeFiles = opts.includeFiles !== false;
  const want = Array.isArray(opts.wantFiles) && opts.wantFiles.length ? new Set(opts.wantFiles) : null;
  const state = { app: 'pio-bancada-celular', kind: 'cloud-sync', version: 2,
    settings: sanitizeSettings(ensureWarrantyTerms()),
    settingsUpdatedAt: kvGet('settingsUpdatedAt') || '',
    tombstones: tombstones(), biosFiles: {}, boardviewFiles: {}, modelPhotos: {}, skippedFiles: [] };
  const rowsByCol = {}; // uma passada por coleção (antes eram 3-4 parses)
  for (const c of COLLECTIONS) rowsByCol[c] = colAll(c);
  const uidById = {};
  for (const c of COLLECTIONS) uidById[c] = new Map(rowsByCol[c].map(r => [r.id, r.syncUid || legacySyncUid(c, r.id)]));
  for (const c of COLLECTIONS) {
    state[c] = rowsByCol[c].map(r => {
      let out = c === 'orders' ? stripSupportSecrets(r) : Object.assign({}, r);
      out.syncUid = out.syncUid || legacySyncUid(c, out.id);
      out = enrichSyncRefs(c, out, uidById);
      // Foto do modelo NÃO vai dentro do registro (centenas de fotos em
      // base64 estouravam o limite da troca e derrubavam a sincronização):
      // vai separada, progressiva, só a que o outro lado ainda não tem.
      out.modelPhotoHash = modelPhotoHash(out) || undefined; delete out.modelPhoto; delete out.hasModelPhoto;
      return out;
    });
  }
  state.fileInventory = cloudFileInventory({ bios: rowsByCol.bios, boardviews: rowsByCol.boardviews });
  let total = 0;
  const addFiles = (rows, dirFn, bucket, kind) => {
    for (const r of rows || []) {
      const f = dirFn(r.id);
      if (!f) continue;
      const key = r.syncUid || legacySyncUid(kind, r.id);
      if (want && !want.has(kind + ':' + key)) continue;
      const size = fs.statSync(f).size;
      if (peerHasCloudFile(peerInventory, kind, r, size)) continue;
      if (!includeFiles || size > CLOUD_FILE_MAX || total + size > CLOUD_FILES_TOTAL_MAX) {
        state.skippedFiles.push({ kind, id: r.id, syncUid: key, fileName: r.fileName || path.basename(f), sizeBytes: size });
        continue;
      }
      total += size;
      state[bucket][key] = { id: r.id, fileName: r.fileName || path.basename(f), sha256: r.sha256 || '',
        dataBase64: fs.readFileSync(f).toString('base64') };
    }
  };
  // Fotos primeiro (pequenas, é o que a tela mostra); arquivos grandes depois.
  for (const c of ['bios', 'boardviews']) {
    for (const r of rowsByCol[c]) {
      if (!r.modelPhoto && !r.hasModelPhoto) continue;
      const key = r.syncUid || legacySyncUid(c, r.id);
      if (want && !want.has('photos:' + key)) continue;
      const hash = modelPhotoHash(r);
      const peerPhoto = peerInventory && peerInventory.photos && peerInventory.photos[key];
      if (peerPhoto && peerPhoto.sha256 === hash) continue;
      const url = modelPhotoDataUrl(c, r);
      if (!url) continue; // metadado sem arquivo aqui: download pendente, não envio
      const size = url.length;
      if (!includeFiles || total + size > CLOUD_FILES_TOTAL_MAX) {
        state.skippedFiles.push({ kind: 'foto-modelo', id: r.id, syncUid: key, sizeBytes: size });
        continue;
      }
      total += size;
      state.modelPhotos[key] = url;
    }
  }
  addFiles(rowsByCol.bios, biosFileOnDisk, 'biosFiles', 'bios');
  addFiles(rowsByCol.boardviews, boardviewFileOnDisk, 'boardviewFiles', 'boardviews');
  return state;
}
function syncStateWouldChange(state) {
  if (!state || typeof state !== 'object') return false;
  if ((state.settingsUpdatedAt || '') > (kvGet('settingsUpdatedAt') || '')) return true;
  const tombs = new Map(tombstones().map(t => [(t.syncUid || legacySyncUid(t.collection, t.id)), t.deletedAt]));
  for (const t of state.tombstones || []) {
    const cur = tombs.get(t.syncUid || legacySyncUid(t.collection, t.id));
    if (!cur || t.deletedAt > cur) return true;
  }
  for (const c of COLLECTIONS) {
    if (!Array.isArray(state[c])) continue;
    const mine = new Map(colAll(c).map(r => [r.syncUid || legacySyncUid(c, r.id), r]));
    for (const r of state[c]) {
      const cur = mine.get((r && r.syncUid) || legacySyncUid(c, r && r.id));
      if (!cur) return true;
      if (recTime(r) > recTime(cur)) return true;
    }
  }
  return false;
}
function mergeSyncState(state) {
  // Mescla por UID (não só pelo número): PC e nuvem podem criar registros
  // ao mesmo tempo com o mesmo número sem um apagar o outro — o que chega
  // ganha número livre aqui e as referências são resolvidas pelo UID.
  // Conflito no mesmo registro: alteração mais recente vence; empate de
  // horário é desempatado de forma determinística (mesmo resultado dos
  // dois lados). Exclusão (tombstone) mais nova vence; registro mais novo
  // que a exclusão ressuscita. Nunca apaga tudo.
  const report = { created: 0, updated: 0, deleted: 0, unchanged: 0, remapped: 0, filesReceived: 0, skippedFiles: state.skippedFiles || [] };
  if (syncStateWouldChange(state)) report.backupFile = writeBackup('antes-sincronizacao-nuvem', { light: true });
  const tombs = new Map(tombstones().map(t => [(t.syncUid || legacySyncUid(t.collection, t.id)),
    Object.assign({}, t, { syncUid: t.syncUid || legacySyncUid(t.collection, t.id) })]));
  for (const t of state.tombstones || []) {
    if (!COLLECTIONS.includes(t.collection) || !t.deletedAt) continue;
    const uid = t.syncUid || legacySyncUid(t.collection, t.id);
    const cur = tombs.get(uid);
    if (!cur || t.deletedAt > cur.deletedAt)
      tombs.set(uid, { collection: t.collection, id: t.id, syncUid: uid, deletedAt: t.deletedAt });
  }
  // Mapas UID -> número local, por coleção (atualizados conforme mescla).
  const localIdByUid = {};
  const localByUid = {};
  for (const c of COLLECTIONS) {
    localByUid[c] = new Map();
    localIdByUid[c] = new Map();
    for (const r of colAll(c)) {
      const uid = r.syncUid || legacySyncUid(c, r.id);
      localByUid[c].set(uid, r);
      localIdByUid[c].set(uid, r.id);
    }
  }
  const resolveRefs = (collection, rec) => {
    const refs = SYNC_REF_FIELDS[collection];
    if (!refs) return rec;
    for (const [field, target] of Object.entries(refs)) {
      const uidField = field.replace(/Id$/, 'Uid');
      const uid = rec[uidField];
      if (uid && localIdByUid[target] && localIdByUid[target].has(uid)) rec[field] = localIdByUid[target].get(uid);
    }
    return rec;
  };
  for (const c of COLLECTIONS) {
    if (!Array.isArray(state[c])) continue;
    const existingIds = [...localByUid[c].values()].map(r => r.id);
    const usedIds = new Set(existingIds);
    for (const t of tombs.values()) if (t.collection === c && t.id) usedIds.add(t.id);
    // Próximo número livre a partir dos registros existentes (tombstones
    // antigos, ex.: demonstração 910001+, não empurram a numeração).
    let nextId = existingIds.length ? Math.max(...existingIds) + 1 : 1;
    while (usedIds.has(nextId)) nextId++;
    for (const raw of state[c]) {
      const rawId = parseInt(raw && raw.id, 10);
      if (!rawId || rawId < 1) continue;
      const uid = (raw && raw.syncUid) || legacySyncUid(c, rawId);
      let incoming = Object.assign({}, raw, { syncUid: uid });
      const tomb = tombs.get(uid);
      if (tomb && Date.parse(tomb.deletedAt) >= recTime(incoming)) continue;
      if (tomb) tombs.delete(uid);
      const cur = localByUid[c].get(uid);
      if (c === 'orders') {
        if (cur && Array.isArray(cur.remoteSupport)) {
          if (!Array.isArray(incoming.remoteSupport) || !incoming.remoteSupport.length) incoming.remoteSupport = cur.remoteSupport;
          else incoming.remoteSupport = incoming.remoteSupport.map(e => {
            const old = cur.remoteSupport.find(x => x.id === e.id);
            return old && old.passwordEnc && !e.passwordEnc ? Object.assign({}, e, { passwordEnc: old.passwordEnc }) : e;
          });
        }
        incoming = stripSupportSecrets(incoming, true);
      }
      // Foto do modelo viaja separada: preserva a daqui se não veio foto.
      if (!incoming.modelPhoto && cur && (cur.modelPhoto || cur.hasModelPhoto)) {
        incoming.hasModelPhoto = true; incoming.modelPhotoHash = cur.modelPhotoHash;
        incoming.modelPhotoSize = cur.modelPhotoSize; incoming.modelPhotoType = cur.modelPhotoType;
      }
      if (incoming.modelPhotoHash && !incoming.modelPhoto) {
        // Foto existe do outro lado e virá na fase de arquivos: mantém meta.
        incoming.hasModelPhoto = true;
      }
      incoming = resolveRefs(c, incoming);
      if (!cur) {
        let id = rawId;
        if (usedIds.has(id)) { id = nextId; report.remapped++; }
        usedIds.add(id);
        nextId = Math.max(nextId, id + 1);
        while (usedIds.has(nextId)) nextId++;
        incoming.id = id;
        const saved = colPut(c, incoming);
        localByUid[c].set(uid, saved);
        localIdByUid[c].set(uid, id);
        report.created++;
      } else {
        incoming.id = cur.id;
        const tIn = recTime(incoming), tCur = recTime(cur);
        const hashIn = canonicalSyncHash(c, incoming), hashCur = canonicalSyncHash(c, cur);
        const wins = tIn > tCur || (tIn === tCur && hashIn > hashCur);
        if (wins && hashIn !== hashCur) {
          const saved = colPut(c, incoming);
          localByUid[c].set(uid, saved);
          report.updated++;
        } else {
          // Converge o updatedAt para o mais novo sem contar como mudança.
          if (tIn > tCur) colPut(c, Object.assign({}, cur, { updatedAt: incoming.updatedAt }));
          report.unchanged++;
        }
      }
    }
  }
  // Aplica tombstones sobre registros locais mais antigos que a exclusão.
  for (const t of [...tombs.values()]) {
    const cur = localByUid[t.collection] && localByUid[t.collection].get(t.syncUid);
    if (cur && Date.parse(t.deletedAt) >= recTime(cur)) {
      colDel(t.collection, cur.id); report.deleted++;
      localByUid[t.collection].delete(t.syncUid);
      localIdByUid[t.collection].delete(t.syncUid);
      if (t.collection === 'bios') { const f = biosFileOnDisk(cur.id); if (f) fs.unlinkSync(f); }
      if (t.collection === 'boardviews') { const f = boardviewFileOnDisk(cur.id); if (f) fs.unlinkSync(f); }
    } else if (cur) tombs.delete(t.syncUid);
  }
  saveTombstones([...tombs.values()]);
  // Arquivos de BIOS/boardview recebidos (chave = UID; aceita número antigo).
  const applyFiles = (bucket, extFn, dir, collection) => {
    for (const [key, entry] of Object.entries(state[bucket] || {})) {
      if (!entry || !entry.dataBase64) continue;
      const rec = localByUid[collection].get(key) ||
        colGet(collection, parseInt(entry.id || key, 10));
      if (!rec) continue;
      const buf = Buffer.from(String(entry.dataBase64), 'base64');
      if (buf.length > CLOUD_FILE_MAX) { report.skippedFiles.push({ kind: collection, id: rec.id, sizeBytes: buf.length }); continue; }
      if (entry.sha256 && crypto.createHash('sha256').update(buf).digest('hex') !== entry.sha256) continue;
      const ext = extFn(entry.fileName) || (collection === 'bios' ? '.bin' : '.brd');
      const target = path.join(dir, rec.id + ext);
      const existing = collection === 'bios' ? biosFileOnDisk(rec.id) : boardviewFileOnDisk(rec.id);
      if (existing && fs.readFileSync(existing).equals(buf)) continue;
      if (existing && existing !== target) fs.unlinkSync(existing);
      fs.writeFileSync(target, buf);
      report.filesReceived++;
    }
  };
  applyFiles('biosFiles', biosExt, BIOS_DIR, 'bios');
  applyFiles('boardviewFiles', boardviewExt, BOARDVIEW_DIR, 'boardviews');
  // Fotos de modelo recebidas (progressivas).
  for (const [uid, photo] of Object.entries(state.modelPhotos || {})) {
    if (typeof photo !== 'string' || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(photo) || photo.length > 700000) continue;
    for (const c of ['bios', 'boardviews']) {
      const rec = localByUid[c].get(uid);
      if (rec && (modelPhotoHash(rec) !== crypto.createHash('sha256').update(photo).digest('hex') || !modelPhotoFile(c, rec.id))) {
        const saved = colPut(c, Object.assign({}, rec, { modelPhoto: photo }));
        localByUid[c].set(uid, saved);
        report.filesReceived++;
      }
    }
  }
  if (state.settings && (state.settingsUpdatedAt || '') > (kvGet('settingsUpdatedAt') || '')) {
    const cur = kvGet('settings') || {};
    const incoming = sanitizeSettings(state.settings);
    if ((!Array.isArray(incoming.warrantyTerms) || !incoming.warrantyTerms.length) && Array.isArray(cur.warrantyTerms) && cur.warrantyTerms.length) {
      incoming.warrantyTerms = cur.warrantyTerms; incoming.warrantyTermsImported = true;
    }
    kvSet('settings', Object.assign({}, cur, incoming));
    kvSet('settingsUpdatedAt', state.settingsUpdatedAt);
    report.settingsUpdated = true;
  }
  if (report.created || report.updated || report.deleted || report.settingsUpdated) bumpDataVersion();
  return report;
}
async function cloudExchange(baseUrl, cfg, payload) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 180000);
  try {
    const r = await fetch(baseUrl + '/api/cloud-sync/exchange', { method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Cloud-Sync-Token': cfg.token },
      body: JSON.stringify(payload), signal: ctrl.signal });
    if (r.status === 401 || r.status === 403) { const e = new Error('A nuvem recusou o token de sincronização. Gere um token novo na nuvem e cole aqui de novo.'); e.status = 502; throw e; }
    if (!r.ok) {
      let detail = '';
      try { const j = await r.json(); if (j && j.error) detail = ' (' + j.error + ')'; } catch (e2) {}
      const e = new Error('A nuvem respondeu com erro ' + r.status + detail + '. Confira se o sistema da nuvem está atualizado e no ar — nada foi apagado.');
      e.status = 502; e.retryable = r.status >= 500; throw e;
    }
    const data = await r.json().catch(() => null);
    if (!data || !data.ok || !data.state) { const e = new Error('A nuvem respondeu, mas não vieram dados reconhecíveis. Confira se o sistema da nuvem está atualizado.'); e.status = 502; throw e; }
    return data;
  } catch (e) {
    if (e.status) throw e;
    const x = new Error((e.name === 'AbortError'
      ? 'A sincronização demorou demais (a nuvem respondeu ao teste, mas a troca não terminou). Confira a internet, atualize a nuvem e tente de novo — nada foi apagado.'
      : 'A nuvem respondeu ao teste de conexão, mas a sincronização caiu no meio da troca. Atualize o sistema da nuvem e tente de novo — nada foi apagado.') + cloudFetchDetail(e));
    x.status = 502; x.retryable = true; throw x;
  } finally { clearTimeout(timer); }
}
async function runCloudSyncOnce(cfg, baseUrl, trigger, startedAt) {
  // Fase 1: só registros/configurações/exclusões + inventário de arquivos.
  // (Antes os arquivos subiam de novo a cada sincronização, sem saber o que
  // a nuvem já tinha, e as fotos de modelo dentro dos registros estouravam
  // o limite da troca — a sincronização caía ou nunca terminava.)
  const payload1 = collectSyncState(null, { includeFiles: false });
  payload1.includeFiles = false;
  const data1 = await cloudExchange(baseUrl, cfg, payload1);
  const received = mergeSyncState(data1.state);
  let sent = data1.report || null;
  // Fase 2: só os arquivos/fotos que faltam de cada lado, com limite por
  // troca; o restante continua nas próximas sincronizações (progressivo).
  let cloudInv = (data1.state && data1.state.fileInventory) || {};
  const localInv = collectSyncState(null, { includeFiles: false }).fileInventory;
  const cloudKeys = inventoryKeys(cloudInv);
  const localKeys = inventoryKeys(localInv);
  let missingDownload = [...cloudKeys.keys()].filter(k => localKeys.get(k) !== cloudKeys.get(k));
  let missingUpload = [...localKeys.keys()].filter(k => cloudKeys.get(k) !== localKeys.get(k));
  let pendingFiles = 0;
  // Progressivo: repete a fase de arquivos (10 MB/troca) enquanto faltar
  // foto do modelo, até 8 rodadas, para as fotos chegarem numa sync só.
  for (let round = 0; round < 8 && (missingDownload.length || missingUpload.length); round++) {
    const payload2 = collectSyncState(cloudInv, { includeFiles: true });
    payload2.includeFiles = true;
    payload2.wantFiles = missingDownload;
    const data2 = await cloudExchange(baseUrl, cfg, payload2);
    const received2 = mergeSyncState(data2.state);
    received.created += received2.created; received.updated += received2.updated;
    received.deleted += received2.deleted; received.filesReceived += received2.filesReceived;
    received.remapped = (received.remapped || 0) + (received2.remapped || 0);
    sent = data2.report || sent;
    pendingFiles = (payload2.skippedFiles || []).length +
      ((data2.state && data2.state.skippedFiles) || []).length;
    cloudInv = (data2.state && data2.state.fileInventory) || cloudInv;
    const ck2 = inventoryKeys(cloudInv);
    const lk2 = inventoryKeys(collectSyncState(null, { includeFiles: false }).fileInventory);
    missingDownload = [...ck2.keys()].filter(k => lk2.get(k) !== ck2.get(k));
    missingUpload = [...lk2.keys()].filter(k => ck2.get(k) !== lk2.get(k));
    if (!missingDownload.some(k => k.startsWith('photos:')) &&
        !missingUpload.some(k => k.startsWith('photos:'))) break;
  }
  return { received, sent, pendingFiles };
}
async function runCloudSync(trigger) {
  if (cloudSyncRunning) { const e = new Error('Já existe uma sincronização com a nuvem em andamento. Aguarde ela terminar.'); e.status = 409; throw e; }
  const cfg = cloudSyncConfig();
  if (!cfg.token) { const e = new Error('Cole o token gerado na nuvem em Configurações → Sincronização local ↔ nuvem antes de sincronizar.'); e.status = 400; throw e; }
  let baseUrl;
  try { baseUrl = normalizeCloudSyncUrl(cfg.url); } catch (e) { const x = new Error('Endereço da nuvem inválido. Confira em Configurações → Sincronização local ↔ nuvem (ex.: http://SEU-SERVIDOR).'); x.status = 400; throw x; }
  cloudSyncRunning = true;
  const startedAt = new Date().toISOString();
  try {
    const candidates = cloudSyncCandidates(baseUrl, cfg);
    let activeUrl = baseUrl, viaFallback = false, outcome = null, lastError = null;
    for (let ci = 0; ci < candidates.length && !outcome; ci++) {
      activeUrl = candidates[ci]; viaFallback = ci > 0;
      try { await probeCloudSync(activeUrl); }
      catch (e) { lastError = e; if (!e.retryable || ci === candidates.length - 1) throw e; continue; }
      for (let attempt = 1; attempt <= 2; attempt++) {
        try { outcome = await runCloudSyncOnce(cfg, activeUrl, trigger, startedAt); break; }
        catch (e) {
          lastError = e;
          if (!e.retryable) throw e;
          if (attempt === 2 && ci === candidates.length - 1) throw e;
          if (attempt < 2) await new Promise(r => setTimeout(r, 3000));
        }
      }
    }
    if (!outcome) throw lastError || new Error('Sincronização não concluída.');
    const { received, sent, pendingFiles } = outcome;
    const result = { ok: true, at: new Date().toISOString(), startedAt, trigger: trigger || 'manual',
      sent, received, pendingFiles,
      skippedFiles: received.skippedFiles || [], viaFallback, cloudUrlUsed: activeUrl };
    kvSet('lastCloudSync', result);
    kvSet('cloudSyncFails', 0);
    const dirtyAt = kvGet('cloudSyncDirtyAt') || '';
    if (!dirtyAt || dirtyAt <= startedAt) kvSet('cloudSyncDirtyAt', '');
    logEvent('ok', 'sync', 'Sincronização local ↔ nuvem',
      'Sincronização ' + (trigger || 'manual') + ' concluída: recebidos ' + received.created + ' novo(s), ' +
      received.updated + ' atualizado(s), ' + received.deleted + ' excluído(s), ' + received.filesReceived + ' arquivo(s)' +
      (pendingFiles ? '; ' + pendingFiles + ' arquivo(s) ainda pendente(s), continuam na próxima.' : '.'));
    if (pendingFiles) scheduleCloudSyncSoon(60000, 'arquivos-pendentes');
    else if (dirtyAt > startedAt) scheduleCloudSyncSoon(5000, 'alteracao');
    return result;
  } catch (e) {
    kvSet('lastCloudSync', { ok: false, at: new Date().toISOString(), startedAt, trigger: trigger || 'manual', error: e.message });
    logEvent('error', 'sync', 'Sincronização local ↔ nuvem falhou', e.message);
    // Fila com retry: as alterações ficam marcadas como pendentes e o
    // programa tenta de novo sozinho (30s, 1min, 2min, 5min, 5min...)
    // até a internet/nuvem voltar — sem precisar apertar o botão.
    const fails = (parseInt(kvGet('cloudSyncFails'), 10) || 0) + 1;
    kvSet('cloudSyncFails', fails);
    if (!kvGet('cloudSyncDirtyAt')) kvSet('cloudSyncDirtyAt', new Date().toISOString());
    scheduleCloudSyncSoon(Math.min(300000, 30000 * Math.pow(2, fails - 1)), 'retry');
    throw e;
  } finally { cloudSyncRunning = false; }
}
// Automática só no programa local: a nuvem nunca inicia (não alcança o PC).
// Sincroniza ao abrir, logo depois de salvar qualquer alteração, a cada
// poucos minutos enquanto aberto e manualmente pelo botão.
setInterval(() => {
  try {
    if (process.env.LOCAL_MODE !== '1' || cloudSyncRunning) return;
    const cfg = cloudSyncConfig();
    if (!cfg.auto || !cfg.token) return;
    const last = cfg.lastAutoAt ? Date.parse(cfg.lastAutoAt) : 0;
    if (Date.now() - last < cfg.intervalMin * 60000) return;
    kvSet('cloudSyncConfig', Object.assign({}, kvGet('cloudSyncConfig') || {}, { lastAutoAt: new Date().toISOString() }));
    runCloudSync('automatica').catch(e => console.error('Sincronização automática com a nuvem falhou:', e.message));
  } catch (e) { /* nunca derrubar o programa por causa do agendador */ }
}, 20000);
setTimeout(() => scheduleCloudSyncSoon(1000, 'abertura'), 6000);

// ---------- Portal do cliente (link público por OS, sem login) ----------
// Cada OS pode ter um token aleatório (portalToken). Quem tem o link vê só os
// dados públicos daquela OS: status, equipamento, previsão, valor, forma de
// pagamento, itens do orçamento e fotos antes/depois se marcadas como públicas.
// Nunca expõe observações internas, custos nem dados de outros clientes.
const PORTAL_STATUS = {aberta:'Aberta', aguardando_aprovacao:'Aguardando sua aprovação', em_reparo:'Em reparo',
  aguardando_peca:'Aguardando peça', pronta:'Pronta para entrega', entregue:'Entregue',
  orcamento_recusado:'Orçamento recusado', cancelada:'Cancelada'};
function escHtml(v) {
  return String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function moneyBR(c) { return 'R$ ' + ((c || 0) / 100).toLocaleString('pt-BR', {minimumFractionDigits: 2}); }
function fmtDateBR(d) { return d ? String(d).slice(0, 10).split('-').reverse().join('/') : '—'; }
function orderByPortalToken(token) {
  if (!token || token.length < 20) return null;
  const tb = Buffer.from(token);
  for (const o of colAll('orders')) {
    if (!o.portalToken) continue;
    const ob = Buffer.from(String(o.portalToken));
    if (ob.length === tb.length && crypto.timingSafeEqual(ob, tb)) return o;
  }
  return null;
}
// Link curto de encaminhamento do portal: /os/<codigo> (8 caracteres sem
// letras/numeros confundiveis) redireciona para o portal da OS. E o link que
// vai no WhatsApp/copiar/etiqueta, no lugar do token longo. O token longo
// continua valendo (links antigos nao quebram); trocar o link troca os dois.
const PORTAL_SHORT_ALPHABET = '23456789abcdefghjkmnpqrstuvwxyz';
function newPortalShortCode(excludeId) {
  for (let attempt = 0; attempt < 50; attempt++) {
    let code = '';
    for (let i = 0; i < 8; i++) code += PORTAL_SHORT_ALPHABET[crypto.randomInt(PORTAL_SHORT_ALPHABET.length)];
    const taken = colAll('orders').some(o => o.id !== excludeId && String(o.portalShortCode || '').toLowerCase() === code);
    if (!taken) return code;
  }
  return crypto.randomBytes(6).toString('hex').slice(0, 8);
}
function orderByPortalShortCode(code) {
  const clean = String(code || '').trim().toLowerCase();
  if (!/^[a-z0-9]{8}$/.test(clean)) return null;
  for (const o of colAll('orders')) {
    if (o.portalToken && String(o.portalShortCode || '').toLowerCase() === clean) return o;
  }
  return null;
}
// Garante codigo curto valido e unico na OS; devolve true se mudou algo.
function ensurePortalShortCode(order) {
  const code = String(order.portalShortCode || '').trim().toLowerCase();
  const valid = /^[23456789abcdefghjkmnpqrstuvwxyz]{8}$/.test(code)
    && !colAll('orders').some(o => o.id !== order.id && String(o.portalShortCode || '').toLowerCase() === code);
  if (valid) { order.portalShortCode = code; return false; }
  order.portalShortCode = newPortalShortCode(order.id);
  return true;
}
// Freio simples contra tentativa de adivinhar codigo curto: muitas falhas
// seguidas do mesmo endereco esperam um pouco (o cliente legitimo nao sente).
const shortLinkFails = new Map();
function shortLinkThrottled(req) {
  const ip = (req.socket && req.socket.remoteAddress) || '?';
  const now = Date.now();
  const rec = shortLinkFails.get(ip);
  if (!rec || now - rec.since > 10 * 60 * 1000) { shortLinkFails.set(ip, { since: now, count: 0 }); return false; }
  return rec.count >= 30;
}
function shortLinkFailed(req) {
  const ip = (req.socket && req.socket.remoteAddress) || '?';
  const now = Date.now();
  const rec = shortLinkFails.get(ip);
  if (!rec || now - rec.since > 10 * 60 * 1000) shortLinkFails.set(ip, { since: now, count: 1 });
  else rec.count++;
  if (shortLinkFails.size > 5000) shortLinkFails.clear();
}
function portalPixPayload(key, amountCents, name, city) {
  const f = (id, v) => id + String(v.length).padStart(2, '0') + v;
  const clean = (v, max) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim().toUpperCase().slice(0, max);
  const merchant = f('00', 'BR.GOV.BCB.PIX') + f('01', String(key).trim());
  let payload = f('00', '01') + f('26', merchant) + f('52', '0000') + f('53', '986');
  if (amountCents > 0) payload += f('54', (amountCents / 100).toFixed(2));
  payload += f('58', 'BR') + f('59', clean(name, 25) || clean(DEFAULT_COMPANY_NAME, 25))
    + f('60', clean(city, 15) || 'MINDURI') + f('62', f('05', '***')) + '6304';
  let crc = 0xFFFF;
  for (const ch of payload) {
    crc ^= ch.charCodeAt(0) << 8;
    for (let i = 0; i < 8; i++) crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) : (crc << 1);
    crc &= 0xFFFF;
  }
  return payload + crc.toString(16).toUpperCase().padStart(4, '0');
}
function portalQrSvg(text, label) {
  try {
    const qrcode = require('qrcode-generator');
    const qr = qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    const n = qr.getModuleCount(), cell = 8, quiet = 4, size = (n + quiet * 2) * cell;
    let rects = '';
    for (let r = 0; r < n; r++) for (let col = 0; col < n; col++)
      if (qr.isDark(r, col)) rects += `<rect x="${(col + quiet) * cell}" y="${(r + quiet) * cell}" width="${cell}" height="${cell}"/>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" role="img" aria-label="${label || 'QR Code Pix para pagar esta ordem de serviço'}"><rect width="${size}" height="${size}" fill="#fff"/><g fill="#111827">${rects}</g></svg>`;
  } catch (e) { return ''; }
}
function portalTimeline(o) {
  const approvalDate = o.approval && o.approval.at ? String(o.approval.at).slice(0, 10) : '';
  const updatedDate = o.updatedAt ? String(o.updatedAt).slice(0, 10) : '';
  const stages = [
    {key: 'recebido', icon: '📥', label: 'Recebido', hint: 'Equipamento recebido pela loja', date: o.openedDate, dateLabel: 'Abertura'},
    {key: 'diagnostico', icon: '🔎', label: 'Diagnóstico', hint: o.diagnosis ? 'Diagnóstico registrado' : 'Avaliação do equipamento', date: '', dateLabel: ''},
    {key: 'aguardando', icon: o.status === 'aguardando_peca' ? '🧩' : '⏳',
      label: o.status === 'aguardando_peca' ? 'Aguardando peça' : 'Aguardando aprovação',
      hint: o.status === 'aguardando_peca' ? 'Esperando a peça para continuar' : 'Orçamento aguardando sua decisão',
      date: approvalDate, dateLabel: o.approval ? 'Decisão' : ''},
    {key: 'reparo', icon: '🛠️', label: 'Em reparo', hint: 'Serviço em execução', date: '', dateLabel: ''},
    {key: 'pronto', icon: '✅', label: 'Pronto', hint: 'Pronto para entrega', date: o.dueDate, dateLabel: 'Previsão'},
    {key: 'entregue', icon: '🎉', label: 'Entregue', hint: 'Equipamento entregue', date: o.deliveredDate, dateLabel: 'Entrega'}
  ];
  const currentByStatus = {aberta: 0, aguardando_aprovacao: 2, aguardando_peca: 2,
    em_reparo: 3, pronta: 4, entregue: 5, orcamento_recusado: 2, cancelada: 0};
  const current = currentByStatus[o.status] ?? 0;
  const stopped = o.status === 'cancelada' || o.status === 'orcamento_recusado';
  const progress = o.status === 'entregue' ? 100 : Math.round((current / (stages.length - 1)) * 100);
  const rows = stages.map((s, i) => {
    const done = o.status === 'entregue' || i < current || (stopped && i < current);
    const isCurrent = !done && i === current;
    const state = done ? 'done' : isCurrent ? (stopped ? 'stopped' : 'current') : 'todo';
    const marker = done ? '✓' : stopped && isCurrent ? '✕' : s.icon;
    const date = s.date ? `${s.dateLabel ? s.dateLabel + ': ' : ''}${fmtDateBR(s.date)}`
      : (isCurrent && updatedDate ? `Atualizado em ${fmtDateBR(updatedDate)}` : '');
    return `<li class="step ${state}"${isCurrent ? ' aria-current="step"' : ''}>
      <span class="step-dot" aria-hidden="true">${marker}</span>
      <span class="step-text"><b>${escHtml(s.label)}${isCurrent ? ' <em>· etapa atual</em>' : ''}</b>
      <small>${escHtml(s.hint)}${date ? ' · ' + escHtml(date) : ''}</small></span></li>`;
  }).join('');
  return `<section class="card timeline-card"><div class="timeline-head"><h2>📈 Andamento do serviço</h2>
    <span class="progress-label">${stopped ? escHtml(PORTAL_STATUS[o.status] || o.status) : progress + '% do caminho'}</span></div>
    <div class="progress" role="progressbar" aria-label="Andamento do serviço" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progress}">
      <span style="width:${progress}%"></span></div>
    <ol class="timeline">${rows}</ol></section>`;
}

// ---------- Suporte remoto (RustDesk) pelo portal do cliente ----------
// O cliente aciona o suporte no link da OS (ou pelo programa Pio Suporte)
// e envia o ID do RustDesk dele; a senha temporária é opcional (o cliente
// pode só aceitar o acesso no RustDesk quando a loja conectar). Tudo fica
// registrado na OS (o.remoteSupport). A senha, quando enviada, é cifrada
// (AES-256-GCM, chave só neste servidor/PC, fora de backup/sincronização),
// só o administrador revela, nunca vai para log/portal e some ao encerrar.
const RUSTDESK_DOWNLOAD_URL = 'https://rustdesk.com/download';
function supportKey() {
  let k = kvGet('supportKey');
  if (!k || !/^[0-9a-f]{64}$/.test(k)) { k = crypto.randomBytes(32).toString('hex'); kvSet('supportKey', k); }
  return Buffer.from(k, 'hex');
}
function supportEncrypt(plain) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', supportKey(), iv);
  const enc = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
  return 'v1:' + iv.toString('base64') + ':' + cipher.getAuthTag().toString('base64') + ':' + enc.toString('base64');
}
function supportDecrypt(stored) {
  try {
    const parts = String(stored || '').split(':');
    if (parts.length !== 4 || parts[0] !== 'v1') return '';
    const decipher = crypto.createDecipheriv('aes-256-gcm', supportKey(), Buffer.from(parts[1], 'base64'));
    decipher.setAuthTag(Buffer.from(parts[2], 'base64'));
    return Buffer.concat([decipher.update(Buffer.from(parts[3], 'base64')), decipher.final()]).toString('utf8');
  } catch (e) { return ''; }
}
// Tira a senha cifrada do registro (backup, sincronização, tela, importação).
// keepEnc=true só na mescla interna, para não perder a senha deste ambiente.
function stripSupportSecrets(order, keepEnc) {
  if (!order) return order;
  const clone = Object.assign({}, order);
  delete clone.unlockCode;
  if (clone.editionData) { clone.editionData = Object.assign({}, clone.editionData); delete clone.editionData.unlockCode; }
  if (!Array.isArray(order.remoteSupport)) return clone;
  clone.remoteSupport = order.remoteSupport.map(e => {
    const entry = Object.assign({}, e);
    entry.hasPassword = !!entry.passwordEnc;
    if (!keepEnc) delete entry.passwordEnc;
    return entry;
  });
  return clone;
}
function supportEntries(o) { return o && Array.isArray(o.remoteSupport) ? o.remoteSupport : []; }
function supportWaiting(o) { return supportEntries(o).find(e => e.status === 'aguardando') || null; }
function portalSupportBox(o, client) {
  const waiting = supportWaiting(o);
  const token = escHtml(o.portalToken);
  return `<section class="card support-card" id="suporte">
      <h2>🖥️ Suporte remoto</h2>
      <p>Precisa de ajuda no seu computador? Acione o suporte da loja por aqui.
      Com o programa <b>Pio Suporte</b>, ele prepara tudo sozinho: baixa e abre o
      <b>RustDesk</b> oficial, pega o ID do seu PC e envia o pedido para a loja.
      Você só precisa <b>aceitar o acesso</b> quando a loja conectar.</p>
      ${waiting ? `<p class="support-waiting">✅ <b>Pedido de suporte enviado</b> em ${escHtml(new Date(waiting.requestedAt).toLocaleString('pt-BR'))}.
        Mantenha o RustDesk aberto e clique em <b>Aceitar</b> quando a loja conectar.
        Para encerrar, feche o RustDesk a qualquer hora.</p>` : ''}
      <ol class="support-steps">
        <li><b>Baixe e abra o programa Pio Suporte</b> (Windows) — ele já vem ligado a esta ordem de serviço.</li>
        <li>Clique em <b>“Pedir suporte”</b> no programa e confirme. Ele baixa/abre o RustDesk oficial e envia o pedido sozinho, sem você digitar ID nem senha.</li>
        <li>Quando a loja conectar, o RustDesk pede sua permissão: clique em <b>Aceitar</b>. Você vê tudo o que é feito e pode fechar o RustDesk para encerrar.</li>
      </ol>
      <div class="actions">
        <a class="btn support-btn" href="/portal/${token}/suporte-programa" download>⬇️ Baixar o Pio Suporte (Windows)</a>
        <a class="btn support-ghost" href="${RUSTDESK_DOWNLOAD_URL}" target="_blank" rel="noopener">Baixar só o RustDesk oficial</a>
      </div>
      <p class="support-warn">⚠️ <b>Só acione se você pediu o suporte da loja.</b> Nunca envie ID/senha de acesso
      para desconhecidos nem instale programa de acesso remoto a pedido de estranhos por telefone.
      A loja só acessa com você aceitando na tela, e você encerra fechando o RustDesk.</p>
      <details class="support-manual">
        <summary>Prefere enviar manualmente? (ID e senha do RustDesk)</summary>
        <p class="muted">Abra o RustDesk no seu PC e copie o <b>ID</b> e a <b>senha temporária</b> que aparecem na tela dele.</p>
        <form method="POST" action="/portal/${token}/suporte">
          <label>Seu nome</label>
          <input name="name" maxlength="120" placeholder="Seu nome" value="${escHtml(client.name || '')}">
          <label>ID do RustDesk (só números)</label>
          <input name="rustdeskId" required inputmode="numeric" maxlength="20" placeholder="Ex.: 123 456 789" autocomplete="off">
          <label>Senha temporária do RustDesk (opcional)</label>
          <input name="password" maxlength="64" placeholder="Senha que aparece no RustDesk" autocomplete="off">
          <label>O que está acontecendo? (opcional)</label>
          <textarea name="message" rows="2" maxlength="500" placeholder="Descreva o problema…"></textarea>
          <label class="check-line"><input type="checkbox" name="consent" value="1" required>
            <span>Eu pedi este suporte e autorizo a loja a acessar meu computador pelo RustDesk para me ajudar.
            Sei que posso encerrar fechando o RustDesk.</span></label>
          <div class="actions"><button class="btn support-btn" type="submit">🖥️ Acionar suporte</button></div>
        </form>
      </details>
    </section>`;
}
function portalPage(o, notice) {
  const st = ensureWarrantyTerms();
  const client = colGet('clients', o.clientId) || {};
  const total = (o.items || []).reduce((sum, i) => sum + i.qty * i.unitCents, 0) - (o.discountCents || 0);
  const payments = colAll('finance').filter(f => f.orderId === o.id && f.kind === 'receita');
  const paid = payments.filter(f => f.paidDate || f.orderPayment).reduce((sum, f) => sum + f.amountCents, 0);
  const falta = Math.max(0, total - paid);
  const methods = [...new Set(payments.filter(f => f.paidDate || f.orderPayment).map(f => f.paymentMethod).filter(Boolean))];
  const whatsDigits = String(st.whatsapp || '').replace(/\D/g, '');
  const whatsFull = whatsDigits.length >= 12 ? whatsDigits : (whatsDigits ? '55' + whatsDigits : '');
  const whatsText = encodeURIComponent(`Olá! Sou ${client.name || 'cliente'} e estou acompanhando minha ordem de serviço #${o.id} pelo portal.`);
  const c1 = st.themeCustom1 || '#062a6b', c2 = st.themeCustom2 || '#0b6fd6', c3 = st.themeCustom3 || '#19c2e6';
  // Cabeçalho do portal editável (Configurações → Emitente → Portal do cliente):
  // foto própria do portal > logo da empresa > logo padrão; título/subtítulo/rodapé próprios ou padrão.
  const portalImg = (typeof st.portalLogo === 'string' && st.portalLogo.startsWith('data:image/')) ? st.portalLogo
    : ((typeof st.companyLogo === 'string' && st.companyLogo.startsWith('data:image/')) ? st.companyLogo : DEFAULT_COMPANY_LOGO);
  const portalTitle = (st.portalTitle && String(st.portalTitle).trim()) || st.companyName || DEFAULT_COMPANY_NAME;
  const portalSubtitle = (st.portalSubtitle && String(st.portalSubtitle).trim()) || 'Acompanhe sua ordem de serviço';
  const portalFooter = (st.portalFooter && String(st.portalFooter).trim()) || '';
  const awaiting = o.status === 'aguardando_aprovacao';
  const approval = o.approval || null;
  const photos = o.photosPublic && (o.photoBefore || o.photoAfter)
    ? `<section class="card"><h2>📷 Fotos do equipamento</h2><div class="photos">
        ${o.photoBefore ? `<figure><img src="${escHtml(o.photoBefore)}" alt="Foto antes do serviço"><figcaption>Antes</figcaption></figure>` : ''}
        ${o.photoAfter ? `<figure><img src="${escHtml(o.photoAfter)}" alt="Foto depois do serviço"><figcaption>Depois</figcaption></figure>` : ''}
      </div></section>` : '';
  const items = (o.items || []).length
    ? `<section class="card"><h2>🧾 Orçamento / itens</h2><table>
        ${(o.items || []).map(i => `<tr><td>${escHtml(i.name)}<small>${i.qty} × ${moneyBR(i.unitCents)}</small></td><td class="r">${moneyBR(i.qty * i.unitCents)}</td></tr>`).join('')}
        ${o.discountCents ? `<tr><td>Desconto</td><td class="r">− ${moneyBR(o.discountCents)}</td></tr>` : ''}
        <tr class="total"><td>Total</td><td class="r">${moneyBR(total)}</td></tr>
        <tr><td>Já recebido</td><td class="r">${moneyBR(paid)}</td></tr>
        <tr class="total"><td>Falta</td><td class="r">${moneyBR(falta)}</td></tr></table>
        ${methods.length ? `<p class="muted">Forma de pagamento: <b>${escHtml(methods.join(', '))}</b></p>` : ''}
      </section>` : '';
  const pixPayload = st.pixKey && falta > 0
    ? portalPixPayload(st.pixKey, falta, st.companyName, st.city || 'São Paulo') : '';
  const pixBox = pixPayload ? `<section class="card pix-card">
      <div class="pix-copy"><p class="pix-eyebrow">◆ Pague com Pix</p>
        <h2>${moneyBR(falta)}</h2>
        <p>Escaneie o QR Code com o aplicativo do seu banco ou copie o código Pix abaixo.</p>
        <p class="pix-key"><small>Chave Pix</small><b>${escHtml(st.pixKey)}</b></p>
        <button class="btn pix-btn" type="button" data-copy-target="pix-key-value">📋 Copiar chave Pix</button>
        <input id="pix-key-value" class="sr-only" readonly value="${escHtml(st.pixKey)}" aria-label="Chave Pix">
      </div>
      <div class="pix-qr">${portalQrSvg(pixPayload)}</div>
      <div class="pix-code-wrap"><label for="pix-code">Pix copia e cola</label>
        <textarea id="pix-code" rows="3" readonly>${escHtml(pixPayload)}</textarea>
        <button class="btn pix-btn" type="button" data-copy-target="pix-code">📋 Copiar código Pix</button>
        <p class="copy-feedback" id="copy-feedback" role="status" aria-live="polite"></p>
      </div>
    </section>`
    : (total > 0 && falta === 0 ? `<section class="card paid-card"><h2>✅ Pagamento concluído</h2>
        <p class="muted">Não há valor em aberto nesta ordem de serviço. Obrigado!</p></section>` : '');
  const approvalBox = awaiting ? `<section class="card approve">
      <h2>✅ Aprovar orçamento</h2>
      <p>Confira os itens e o total acima. Ao aprovar, autorizamos o início do serviço. Ao recusar, nada é executado e combinamos a retirada pelo WhatsApp.</p>
      <form method="POST" action="/portal/${escHtml(o.portalToken)}/decidir">
        <label>Seu nome (para registrar a decisão)</label>
        <input name="name" required maxlength="120" placeholder="Nome de quem está aprovando" value="${escHtml(client.name || '')}">
        <div class="actions">
          <button class="btn ok" type="submit" name="decision" value="aprovado">✅ Aprovar orçamento</button>
          <button class="btn no" type="submit" name="decision" value="recusado" onclick="return confirm('Recusar este orçamento?')">✕ Recusar</button>
        </div>
      </form></section>`
    : (approval ? `<section class="card"><h2>${approval.decision === 'aprovado' ? '✅ Orçamento aprovado' : '✕ Orçamento recusado'}</h2>
        <p class="muted">Decisão registrada em ${escHtml(new Date(approval.at).toLocaleString('pt-BR'))}${approval.name ? ' por <b>' + escHtml(approval.name) + '</b>' : ''}.</p></section>` : '');
  const mpPendPix = (o.mpPayments || []).filter(x => x.kind === 'pix' && x.status !== 'approved').slice(-1)[0];
  const mpPendLink = (o.mpPayments || []).filter(x => x.kind === 'link' && x.status !== 'approved').slice(-1)[0];
  const mpBox = (mpPublic().configured && falta > 0) ? `<section class="card pix-card">
      <div class="pix-copy"><p class="pix-eyebrow">◆ Mercado Pago</p>
        <h2>${moneyBR(falta)}</h2>
        <p>Pague com <b>Pix automático</b> (baixa na hora que cair) ou <b>cartão em até 12x</b> pelo link.</p>
        ${mpPendPix && mpPendPix.qrCode ? `<p class="pix-key"><small>Pix copia e cola (Mercado Pago)</small><b style="word-break:break-all;font-size:12px">${escHtml(mpPendPix.qrCode)}</b></p>` : ''}
        <form method="POST" action="/portal/${escHtml(o.portalToken)}/pix-mp" style="display:inline">
          <button class="btn pix-btn" type="submit">◆ ${mpPendPix ? 'Mostrar QR Code Pix' : 'Gerar Pix automático'}</button></form>
        ${mpPendLink && mpPendLink.initPoint
          ? `<a class="btn pix-btn" style="display:inline-block" href="${escHtml(mpPendLink.initPoint)}" target="_blank" rel="noopener">💳 Pagar no cartão (até 12x)</a>`
          : `<form method="POST" action="/portal/${escHtml(o.portalToken)}/link-mp" style="display:inline">
              <button class="btn pix-btn" type="submit">💳 Link cartão até 12x</button></form>`}
      </div>
      ${mpPendPix && mpPendPix.qrCodeBase64 ? `<div class="pix-qr"><img src="data:image/png;base64,${escHtml(mpPendPix.qrCodeBase64)}" alt="QR Code Pix Mercado Pago" style="width:100%;height:auto"></div>` : ''}
    </section>` : '';
  const signBox = o.signature
    ? `<section class="card"><h2>✍️ Assinatura registrada</h2>
        <p><img src="${escHtml(o.signature)}" alt="Assinatura do cliente" style="max-width:280px;max-height:120px;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:6px"></p>
        <p class="muted">${escHtml(o.signatureName || client.name || 'Cliente')}${o.signedAt ? ' · assinado em ' + escHtml(new Date(o.signedAt).toLocaleString('pt-BR')) : ''}${o.signedVia === 'portal' ? ' · pelo link' : ''}</p></section>`
    : `<section class="card"><h2>✍️ Assinar pelo celular</h2>
        <p class="muted">Assine no quadro abaixo com o dedo. A assinatura fica registrada nesta ordem de serviço.</p>
        <form method="POST" action="/portal/${escHtml(o.portalToken)}/assinar" id="sign-form">
          <label>Seu nome</label>
          <input name="name" required maxlength="120" placeholder="Nome de quem está assinando" value="${escHtml(client.name || '')}">
          <label>Sua assinatura</label>
          <canvas id="sign-pad" width="560" height="200" style="width:100%;height:180px;background:#fff;border:2px dashed #b8c4d4;border-radius:14px;touch-action:none"></canvas>
          <input type="hidden" name="signature" id="sign-data">
          <div class="actions">
            <button class="btn ok" type="submit">✍️ Assinar</button>
            <button class="btn no" type="button" id="sign-clear">Limpar</button>
          </div>
        </form></section>`;
  const reviewBox = o.status === 'entregue' ? (o.review && o.review.stars
    ? `<section class="card"><h2>⭐ Sua avaliação</h2><p class="review-stars">${'★'.repeat(o.review.stars)}${'☆'.repeat(5 - o.review.stars)}</p>${o.review.comment ? `<p>“${escHtml(o.review.comment)}”</p>` : ''}<p class="muted">Obrigado pela avaliação! 💙</p></section>`
    : `<section class="card"><h2>⭐ Avalie nosso serviço</h2>
      <p class="muted">Como foi o atendimento? Sua avaliação ajuda a loja a melhorar.</p>
      <form method="POST" action="/portal/${escHtml(o.portalToken)}/avaliar">
        <div class="star-pick" role="radiogroup" aria-label="Nota em estrelas">
          ${[5,4,3,2,1].map(n => `<input type="radio" id="star${n}" name="stars" value="${n}" required><label for="star${n}" title="${n} estrela(s)">★</label>`).join('')}
        </div>
        <label>Comentário (opcional)</label>
        <textarea name="comment" rows="3" maxlength="500" placeholder="Conte como foi o serviço…"></textarea>
        <label>Seu nome (opcional)</label>
        <input name="name" maxlength="80" placeholder="Só aparece se você autorizar abaixo">
        <label class="check-line"><input type="checkbox" name="showName" value="1"> Autorizo mostrar meu nome junto da avaliação</label>
        <div class="actions"><button class="btn ok" type="submit">⭐ Enviar avaliação</button></div>
      </form></section>`) : '';
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>OS #${o.id} — ${escHtml(st.companyName || DEFAULT_COMPANY_NAME)}</title>
<link rel="icon" type="image/png" href="${portalImg}">
<style>
*{box-sizing:border-box}body{margin:0;font-family:system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif;background:#f3f6f8;color:#1f2937}
header{background:linear-gradient(120deg,${c1},${c2} 55%,${c3});color:#fff;padding:26px 18px 22px;text-align:center}
header img{width:96px;height:96px;border-radius:50%;object-fit:cover;background:#222;box-shadow:0 4px 14px rgba(0,0,0,.25)}
header h1{margin:10px 0 2px;font-size:24px}header p{margin:0;opacity:.94}
main{max-width:640px;margin:0 auto;padding:16px 14px 34px}
.card{background:#fff;border-radius:20px;padding:20px;margin-bottom:14px;box-shadow:0 2px 10px rgba(15,40,30,.07)}
.card h2{margin:0 0 12px;font-size:18px}
.status{display:inline-block;padding:7px 16px;border-radius:999px;font-weight:800;color:#fff;background:linear-gradient(90deg,${c2},${c3})}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:14px}
.grid div{background:#f8fafc;border:1px solid #e2e8f0;border-radius:14px;padding:12px}
.grid small{display:block;color:#64748b;font-weight:700;text-transform:uppercase;font-size:11px;letter-spacing:.04em}
.grid b{font-size:16px}
table{width:100%;border-collapse:collapse}td{padding:9px 4px;border-bottom:1px solid #e2e8f0;vertical-align:top}
td small{display:block;color:#64748b}.r{text-align:right;white-space:nowrap}
tr.total td{font-weight:850;font-size:16px;border-bottom:0}
.muted{color:#64748b}.photos{display:grid;grid-template-columns:1fr 1fr;gap:12px}
figure{margin:0;text-align:center}figure img{width:100%;max-height:260px;object-fit:contain;border-radius:14px;border:1px solid #e2e8f0;background:#f8fafc}
figcaption{font-weight:800;margin-top:6px}
label{font-weight:700;display:block;margin:10px 0 5px}
input{width:100%;padding:12px 14px;border:1px solid #b8c4d4;border-radius:12px;font:inherit}
.actions{display:flex;gap:10px;flex-wrap:wrap;margin-top:14px}
.btn{flex:1;min-width:170px;border:0;border-radius:999px;padding:14px 18px;font:inherit;font-weight:800;cursor:pointer;color:#fff;text-decoration:none;text-align:center}
.btn.ok{background:linear-gradient(90deg,#059669,#10b981)}
.btn.no{background:#fff;color:#b91c1c;border:2px solid #fecaca}
.btn.whats{display:block;background:linear-gradient(135deg,#128c4a,#25d366)}
.notice{background:#ecfdf5;border:1px solid #a7f3d0;color:#065f46;border-radius:16px;padding:14px 16px;margin-bottom:14px;font-weight:700}
.timeline-head{display:flex;align-items:center;justify-content:space-between;gap:12px}
.timeline-head h2{margin-bottom:0}.progress-label{font-weight:850;color:${c2};white-space:nowrap}
.progress{height:10px;background:#e2e8f0;border-radius:999px;overflow:hidden;margin:14px 0 18px}
.progress span{display:block;height:100%;border-radius:inherit;background:linear-gradient(90deg,${c1},${c2},${c3});transition:width .5s ease}
.timeline{list-style:none;margin:0;padding:0;position:relative}
.timeline:before{content:"";position:absolute;left:21px;top:24px;bottom:24px;width:3px;border-radius:99px;background:#e2e8f0}
.step{position:relative;display:flex;gap:14px;align-items:flex-start;padding:8px 0}
.step-dot{position:relative;z-index:1;flex:0 0 44px;width:44px;height:44px;border-radius:50%;display:grid;place-items:center;background:#f1f5f9;border:3px solid #e2e8f0;font-size:19px;font-weight:900;color:#64748b}
.step.done .step-dot{background:linear-gradient(135deg,${c2},${c3});border-color:#fff;color:#fff;box-shadow:0 3px 10px rgba(11,111,214,.28)}
.step.current .step-dot{background:#fff;border-color:${c2};box-shadow:0 0 0 6px rgba(25,194,230,.18),0 4px 14px rgba(11,111,214,.22);transform:scale(1.06)}
.step.stopped .step-dot{background:#fef2f2;border-color:#fca5a5;color:#b91c1c}
.step-text{padding-top:3px}.step-text b{display:block;font-size:16px}.step-text em{color:${c2};font-style:normal}
.step-text small{display:block;color:#64748b;margin-top:2px;line-height:1.35}
.step.todo{opacity:.58}.step.current .step-text b{font-size:17px}
.pix-card{display:grid;grid-template-columns:1fr 250px;gap:20px;align-items:center;border:2px solid rgba(25,194,230,.45);background:linear-gradient(145deg,#fff,#effaff)}
.pix-eyebrow{margin:0;color:#0f766e;font-weight:900;letter-spacing:.04em;text-transform:uppercase}
.pix-copy h2{font-size:34px;margin:4px 0 8px;color:${c1}}
.pix-copy p{line-height:1.45}.pix-key{background:#fff;border:1px solid #bae6fd;border-radius:14px;padding:11px 13px;word-break:break-all}
.pix-key small{display:block;color:#64748b;font-weight:800;text-transform:uppercase;font-size:11px}.pix-key b{font-size:16px}
.pix-qr{background:#fff;border-radius:22px;padding:12px;box-shadow:0 8px 24px rgba(6,42,107,.14)}
.pix-qr svg{display:block;width:100%;height:auto}
.pix-code-wrap{grid-column:1/-1}.pix-code-wrap label{margin-top:0}
textarea{width:100%;padding:12px 14px;border:1px solid #b8c4d4;border-radius:12px;font:13px ui-monospace,SFMono-Regular,Consolas,monospace;resize:vertical;word-break:break-all;background:#f8fafc;color:#334155}
.btn.pix-btn{background:linear-gradient(90deg,#0f766e,#14b8a6);margin-top:10px}
.copy-feedback{min-height:22px;margin:8px 0 0;color:#047857;font-weight:800}
.paid-card{border:1px solid #a7f3d0;background:#ecfdf5}
.review-stars{color:#f59e0b;font-size:30px;letter-spacing:4px;margin:4px 0}
.star-pick{display:flex;flex-direction:row-reverse;justify-content:flex-end;gap:4px;margin:6px 0}
.star-pick input{position:absolute;opacity:0;width:1px;height:1px}
.star-pick label{font-size:42px;line-height:1;color:#cbd5e1;cursor:pointer;margin:0}
.star-pick label:hover,.star-pick label:hover~label,.star-pick input:checked~label{color:#f59e0b}
.check-line{display:flex;gap:8px;align-items:flex-start;font-weight:600}
.check-line input{width:auto;margin-top:3px}
.sr-only{position:absolute!important;width:1px!important;height:1px!important;opacity:0;pointer-events:none}
footer{text-align:center;color:#64748b;font-size:13px;padding:0 14px 26px}
@media(max-width:560px){.grid{grid-template-columns:1fr 1fr}.photos{grid-template-columns:1fr 1fr}
.pix-card{grid-template-columns:1fr;text-align:center}.pix-qr{width:min(300px,100%);margin:0 auto}.pix-key{text-align:left}}
.support-card{border:2px solid rgba(25,194,230,.45)}
.support-steps{margin:10px 0;padding-left:22px;line-height:1.55}
.support-steps li{margin:6px 0}
.btn.support-btn{background:linear-gradient(90deg,${c2},${c3})}
.btn.support-ghost{background:#fff;color:${c2};border:2px solid #bae6fd}
.support-warn{background:#fffbeb;border:1px solid #fde68a;color:#92400e;border-radius:14px;padding:12px 14px;line-height:1.45}
.support-waiting{background:#ecfdf5;border:1px solid #a7f3d0;color:#065f46;border-radius:14px;padding:12px 14px;line-height:1.45}
.support-manual{margin-top:14px}
.support-manual summary{font-weight:800;cursor:pointer;color:${c2}}
@media(prefers-color-scheme:dark){
body{background:#000;color:#f3f4f6}
.card{background:#0a0a0a;border:1px solid rgba(255,255,255,.14);box-shadow:none}
.grid div{background:#111;border-color:rgba(255,255,255,.14)}
.grid small,.muted,.step-text small,footer{color:#9ca3af}
td{border-bottom-color:rgba(255,255,255,.12)}td small{color:#9ca3af}
input,textarea{background:#111;border-color:rgba(255,255,255,.25);color:#f3f4f6}
.btn.no{background:#000;color:#fca5a5;border-color:#7f1d1d}
.btn.support-ghost{background:#000;color:#7dd3fc;border-color:rgba(125,211,252,.5)}
.support-warn{background:#1c1503;border-color:#854d0e;color:#fde68a}
.support-waiting{background:#02120b;border-color:#065f46;color:#a7f3d0}
.notice{background:#02120b;border-color:#065f46;color:#a7f3d0}
.pix-card{background:linear-gradient(145deg,#0a0a0a,#031525)}
.pix-key{background:#111;border-color:rgba(125,211,252,.4)}
.paid-card{background:#02120b;border-color:#065f46}
.progress{background:rgba(255,255,255,.14)}
.timeline:before{background:rgba(255,255,255,.14)}
.step-dot{background:#111;border-color:rgba(255,255,255,.2);color:#9ca3af}
.step.current .step-dot{background:#000}
figure img{background:#111;border-color:rgba(255,255,255,.14)}
}
@media(prefers-reduced-motion:reduce){.progress span{transition:none}.step.current .step-dot{transform:none}}
</style></head><body>
<header><img src="${portalImg}" alt="${escHtml(portalTitle)}">
<h1>${escHtml(portalTitle)}</h1><p>${escHtml(portalSubtitle)}</p></header>
<main>
${notice ? `<div class="notice">${escHtml(notice)}</div>` : ''}
<section class="card"><h2>Ordem de serviço #${o.id}</h2>
<span class="status">${escHtml(PORTAL_STATUS[o.status] || o.status)}</span>
<div class="grid">
<div><small>Cliente</small><b>${escHtml(client.name || '—')}</b></div>
<div><small>Equipamento</small><b>${escHtml([o.equipment, o.brandModel].filter(Boolean).join(' ') || '—')}</b></div>
<div><small>Abertura</small><b>${fmtDateBR(o.openedDate)}</b></div>
<div><small>Previsão / prazo</small><b>${fmtDateBR(o.dueDate)}</b></div>
${o.deliveredDate ? `<div><small>Entrega</small><b>${fmtDateBR(o.deliveredDate)}</b></div>` : ''}
<div><small>Total</small><b>${moneyBR(total)}</b></div>
</div>
${o.problem ? `<p><b>Defeito relatado:</b> ${escHtml(o.problem)}</p>` : ''}
${o.diagnosis ? `<p><b>Diagnóstico:</b> ${escHtml(o.diagnosis)}</p>` : ''}
${o.solution ? `<p><b>Serviço realizado:</b> ${escHtml(o.solution)}</p>` : ''}
</section>
${portalTimeline(o)}
${approvalBox}
${portalSupportBox(o, client)}
${mpBox}
${signBox}
${reviewBox}
<section class="card"><h2>🤖 Pergunte sobre sua OS</h2><form method="POST" action="/portal/${escHtml(o.portalToken)}/perguntar"><label>Sua pergunta</label><input name="question" required maxlength="500" placeholder="Ex.: já ficou pronto?"><div class="actions"><button class="btn ok" type="submit">Perguntar</button></div></form></section>
${pixBox}
${items}
${photos}
${whatsFull ? `<a class="btn whats" href="https://wa.me/${whatsFull}?text=${whatsText}" target="_blank" rel="noopener">💬 Falar com a loja no WhatsApp</a>` : ''}
</main>
<footer>${portalFooter ? escHtml(portalFooter) + '<br>' : ''}${escHtml(st.companyName || DEFAULT_COMPANY_NAME)}${st.address ? ' · ' + escHtml(st.address) : ''}<br>Criado por Rivaldo Landim</footer>
<script>
(function(){
  var pad=document.getElementById('sign-pad'); if(!pad) return;
  var ctx=pad.getContext('2d'); ctx.lineWidth=3; ctx.lineCap='round'; ctx.lineJoin='round'; ctx.strokeStyle='#111827';
  var drawing=false, drew=false, last=null;
  function pos(e){ var r=pad.getBoundingClientRect(); return {x:(e.clientX-r.left)*pad.width/r.width, y:(e.clientY-r.top)*pad.height/r.height}; }
  pad.addEventListener('pointerdown',function(e){ drawing=true; drew=true; last=pos(e); pad.setPointerCapture(e.pointerId); e.preventDefault(); });
  pad.addEventListener('pointermove',function(e){ if(!drawing) return; var p=pos(e); ctx.beginPath(); ctx.moveTo(last.x,last.y); ctx.lineTo(p.x,p.y); ctx.stroke(); last=p; e.preventDefault(); });
  ['pointerup','pointercancel'].forEach(function(ev){ pad.addEventListener(ev,function(){ drawing=false; }); });
  var clear=document.getElementById('sign-clear');
  if(clear) clear.addEventListener('click',function(){ ctx.clearRect(0,0,pad.width,pad.height); drew=false; });
  var form=document.getElementById('sign-form');
  if(form) form.addEventListener('submit',function(e){
    if(!drew){ e.preventDefault(); alert('Desenhe sua assinatura no quadro primeiro.'); return; }
    document.getElementById('sign-data').value=pad.toDataURL('image/png');
  });
})();
document.querySelectorAll('[data-copy-target]').forEach(function(btn){
  btn.addEventListener('click', async function(){
    var field=document.getElementById(btn.getAttribute('data-copy-target'));
    var feedback=document.getElementById('copy-feedback');
    if(!field)return;
    var text=field.value;
    try{
      if(navigator.clipboard&&window.isSecureContext){await navigator.clipboard.writeText(text);}
      else{field.focus();field.select();field.setSelectionRange(0,text.length);document.execCommand('copy');}
      if(feedback)feedback.textContent='Copiado! Agora é só colar no aplicativo do banco. ✅';
      btn.textContent='✅ Copiado';
      setTimeout(function(){btn.textContent=field.id==='pix-code'?'📋 Copiar código Pix':'📋 Copiar chave Pix';},2200);
    }catch(e){
      field.focus();field.select();
      if(feedback)feedback.textContent='Selecione o texto e copie manualmente.';
    }
  });
});
</script>
</body></html>`;
}
function portalNotFound(res) {
  return send(res, 404, `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Link não encontrado</title></head>
<body style="font-family:system-ui,Arial,sans-serif;text-align:center;padding:48px 18px;color:#1f2937">
<img src="${DEFAULT_COMPANY_LOGO}" width="96" height="96" style="border-radius:50%" alt="Pio-Bancada">
<h1>Link não encontrado</h1><p>Este link de acompanhamento não é válido ou foi trocado.<br>Peça um novo link para a loja pelo WhatsApp.</p>
<p style="color:#64748b;font-size:13px">Pio-Bancada · Criado por Rivaldo Landim</p></body></html>`, 'text/html; charset=utf-8');
}



// ---------- Mercado Pago (Pix automático, link cartão, baixa automática) ----------
// O Access Token é colado pelo próprio dono em Configurações → Pagamentos e
// fica SÓ no servidor (kv 'mpConfig'): nunca vai para a tela (só mascarado),
// backup, sincronização ou GitHub. Sem token, o Pix manual continua como hoje.
const MP_API_BASE = (process.env.MP_API_BASE || 'https://api.mercadopago.com').replace(/\/$/, '');
function mpConfig() { return kvGet('mpConfig') || {}; }
function mpPublic() {
  const t = mpConfig().accessToken || '';
  return { configured: !!t, maskedToken: t ? '••••••••' + t.slice(-4) : '' };
}
async function mpFetch(pathname, opts) {
  const token = mpConfig().accessToken || '';
  if (!token) { const e = new Error('Configure o Access Token do Mercado Pago em Configurações → Pagamentos.'); e.status = 400; throw e; }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 30000);
  try {
    const r = await fetch(MP_API_BASE + pathname, {
      method: (opts && opts.method) || 'GET',
      headers: Object.assign({ 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json' },
        (opts && opts.idempotency) ? { 'X-Idempotency-Key': opts.idempotency } : {}),
      body: opts && opts.body ? JSON.stringify(opts.body) : undefined,
      signal: ctrl.signal
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      const msg = (data && (data.message || (data.cause && data.cause[0] && data.cause[0].description))) || '';
      let friendly = 'O Mercado Pago recusou o pedido. Confira o Access Token em Configurações → Pagamentos.';
      if (r.status === 401 || r.status === 403) friendly = 'Access Token do Mercado Pago inválido ou sem permissão. Confira em Configurações → Pagamentos.';
      else if (msg) friendly = 'Mercado Pago: ' + String(msg).slice(0, 200);
      const e = new Error(friendly); e.status = 502; throw e;
    }
    return data;
  } catch (e) {
    if (e.name === 'AbortError') { const x = new Error('O Mercado Pago demorou para responder. Tente de novo.'); x.status = 504; throw x; }
    if (e.status) throw e;
    const x = new Error('Não consegui falar com o Mercado Pago. Confira a internet do servidor.'); x.status = 502; throw x;
  } finally { clearTimeout(timer); }
}
function mpOrderAmount(order, amountCents) {
  const total = (order.items || []).reduce((sum, i) => sum + i.qty * i.unitCents, 0) - (order.discountCents || 0);
  const paid = colAll('finance').filter(f => f.orderId === order.id && f.kind === 'receita' && (f.paidDate || f.orderPayment))
    .reduce((sum, f) => sum + f.amountCents, 0);
  const falta = Math.max(0, total - paid);
  const amount = amountCents ? Math.round(amountCents) : falta;
  return { total, paid, falta, amount };
}
function mpSaveOnOrder(order, entry) {
  const list = (Array.isArray(order.mpPayments) ? order.mpPayments : [])
    .filter(x => String(x.id) !== String(entry.id));
  list.push(entry);
  const updated = Object.assign({}, order, { mpPayments: list.slice(-20), updatedAt: new Date().toISOString() });
  colPut('orders', updated);
  return updated;
}
async function mpCreatePix(order, amountCents, notificationUrl) {
  const { amount, falta } = mpOrderAmount(order, amountCents);
  if (!amount || amount <= 0) { const e = new Error(falta <= 0 ? 'Esta OS já está paga. ✅' : 'Informe um valor maior que zero.'); e.status = 400; throw e; }
  const client = colGet('clients', order.clientId) || {};
  const st = ensureWarrantyTerms();
  const body = {
    transaction_amount: amount / 100,
    description: 'OS #' + order.id + ' - ' + (st.companyName || DEFAULT_COMPANY_NAME),
    payment_method_id: 'pix',
    external_reference: 'os-' + order.id,
    payer: { email: client.email || 'cliente@exemplo.com' }
  };
  if (notificationUrl) body.notification_url = notificationUrl;
  const data = await mpFetch('/v1/payments', { method: 'POST', body, idempotency: crypto.randomUUID() });
  const tx = (data.point_of_interaction && data.point_of_interaction.transaction_data) || {};
  const entry = { id: String(data.id), kind: 'pix', amountCents: amount, status: data.status || 'pending',
    qrCode: tx.qr_code || '', qrCodeBase64: tx.qr_code_base64 || '', ticketUrl: tx.ticket_url || '',
    createdAt: new Date().toISOString() };
  mpSaveOnOrder(order, entry);
  logEvent('info', 'os', 'Pix Mercado Pago gerado', 'OS #' + order.id + ' · ' + moneyBR(amount) + ' · aguardando pagamento (baixa automática ao confirmar).');
  return entry;
}
async function mpCreateLink(order, amountCents, notificationUrl) {
  const { amount, falta } = mpOrderAmount(order, amountCents);
  if (!amount || amount <= 0) { const e = new Error(falta <= 0 ? 'Esta OS já está paga. ✅' : 'Informe um valor maior que zero.'); e.status = 400; throw e; }
  const st = ensureWarrantyTerms();
  const body = {
    items: [{ title: 'OS #' + order.id + ' - ' + (st.companyName || DEFAULT_COMPANY_NAME),
      quantity: 1, currency_id: 'BRL', unit_price: amount / 100 }],
    external_reference: 'os-' + order.id,
    payment_methods: { installments: 12 }
  };
  if (notificationUrl) body.notification_url = notificationUrl;
  const data = await mpFetch('/checkout/preferences', { method: 'POST', body, idempotency: crypto.randomUUID() });
  const entry = { id: String(data.id), kind: 'link', amountCents: amount, status: 'pending',
    initPoint: data.init_point || data.sandbox_init_point || '', createdAt: new Date().toISOString() };
  mpSaveOnOrder(order, entry);
  logEvent('info', 'os', 'Link de pagamento criado', 'OS #' + order.id + ' · ' + moneyBR(amount) + ' · cartão em até 12x pelo Mercado Pago.');
  return entry;
}
// Baixa automática: pagamento aprovado no MP vira receita baixada na OS (sem duplicar).
function mpApplyApprovedPayment(payment) {
  const ref = String(payment.external_reference || '');
  const m = ref.match(/^os-(\d+)$/);
  if (!m) return { applied: false, reason: 'sem OS no external_reference' };
  const order = colGet('orders', parseInt(m[1], 10));
  if (!order) return { applied: false, reason: 'OS não encontrada' };
  if (payment.status !== 'approved') {
    const entry = (order.mpPayments || []).find(x => String(x.id) === String(payment.id));
    if (entry && entry.status !== payment.status)
      mpSaveOnOrder(order, Object.assign({}, entry, { status: payment.status }));
    return { applied: false, reason: 'status ' + payment.status, orderId: order.id };
  }
  const already = colAll('finance').some(f => String(f.mpPaymentId || '') === String(payment.id));
  const amountCents = Math.round((payment.transaction_amount || 0) * 100);
  const isPix = payment.payment_method_id === 'pix' || payment.payment_type_id === 'bank_transfer';
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  if (!already && amountCents > 0) {
    colPut('finance', {
      kind: 'receita', category: 'Ordem de serviço',
      description: 'OS #' + order.id + ' - ' + (isPix ? 'Pix Mercado Pago' : 'Cartão Mercado Pago'),
      amountCents, dueDate: hoje, paidDate: hoje,
      paymentMethod: isPix ? 'Pix' : 'Cartão de Crédito',
      clientId: order.clientId, orderId: order.id, saleId: null,
      mpPaymentId: String(payment.id), notes: 'Baixa automática Mercado Pago'
    });
  }
  const entry = (order.mpPayments || []).find(x => String(x.id) === String(payment.id)) || { id: String(payment.id), kind: isPix ? 'pix' : 'link', amountCents };
  const updated = mpSaveOnOrder(order, Object.assign({}, entry, { status: 'approved', approvedAt: new Date().toISOString() }));
  colPut('orders', Object.assign({}, updated, { mpPaidAt: new Date().toISOString() }));
  if (!already) logEvent('ok', 'os', isPix ? 'Pix caiu! 💰' : 'Pagamento cartão aprovado! 💰',
    'OS #' + order.id + ' · ' + moneyBR(amountCents) + ' confirmado no Mercado Pago e baixado automaticamente.');
  return { applied: !already, duplicate: already, orderId: order.id, amountCents };
}
async function mpCheckOrder(order) {
  const pending = (order.mpPayments || []).filter(x => x.kind === 'pix' && x.status !== 'approved');
  const results = [];
  for (const entry of pending) {
    const payment = await mpFetch('/v1/payments/' + encodeURIComponent(entry.id));
    results.push(mpApplyApprovedPayment(payment));
  }
  // Link de cartão: procura pagamentos aprovados da OS pelo external_reference.
  if ((order.mpPayments || []).some(x => x.kind === 'link' && x.status !== 'approved')) {
    const search = await mpFetch('/v1/payments/search?external_reference=' + encodeURIComponent('os-' + order.id) + '&status=approved');
    for (const payment of (search.results || [])) results.push(mpApplyApprovedPayment(payment));
  }
  return results;
}
async function mpFechamento(dateStr) {
  const hoje = dateStr || new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  const sistema = colAll('finance').filter(f => f.mpPaymentId && f.paidDate === hoje);
  const sistemaTotal = sistema.reduce((s, f) => s + f.amountCents, 0);
  let mpTotal = null, mpCount = null, mpError = '';
  if (mpPublic().configured) {
    try {
      const begin = hoje + 'T00:00:00.000-03:00', end = hoje + 'T23:59:59.999-03:00';
      const search = await mpFetch('/v1/payments/search?status=approved&range=date_approved&begin_date=' +
        encodeURIComponent(begin) + '&end_date=' + encodeURIComponent(end) + '&limit=100');
      const rows = search.results || [];
      mpCount = rows.length;
      mpTotal = rows.reduce((s, p) => s + Math.round((p.transaction_amount || 0) * 100), 0);
    } catch (e) { mpError = e.message; }
  }
  const pendentes = [];
  for (const o of colAll('orders'))
    for (const x of (o.mpPayments || []))
      if (x.status !== 'approved' && String(x.createdAt || '').slice(0, 10) === hoje)
        pendentes.push({ orderId: o.id, kind: x.kind, amountCents: x.amountCents, status: x.status });
  return { date: hoje, sistemaCount: sistema.length, sistemaTotalCents: sistemaTotal,
    mpCount, mpTotalCents: mpTotal, diffCents: mpTotal == null ? null : mpTotal - sistemaTotal,
    mpError, pendentes,
    items: sistema.map(f => ({ orderId: f.orderId, description: f.description, amountCents: f.amountCents, method: f.paymentMethod })) };
}

// ---------- Telegram (grupos de BIOS/boardview) ----------
// Login oficial do Telegram SÓ por QR Code (MTProto, GramJS embutida).
// O Rivaldo não cadastra api_id/api_hash: usa credencial de aplicativo
// embutida (pública do cliente Desktop open-source) ou, se um dia houver,
// a própria já guardada / variável de ambiente interna. Nada disso vai
// para a tela, backup ou settings. Sessão só neste servidor/PC (kv).
// O QR é desenhado aqui dentro
// (qrcode-generator embutido) — o token de login nunca vai para serviço
// externo de QR. Nada é baixado sem o Rivaldo escolher o grupo/canal.
function telegramConfig() { return kvGet('telegramConfig') || {}; }
function tgApiCredentials() {
  const c = telegramConfig();
  const envId = String(process.env.LANDIM_TG_API_ID || '').replace(/\D/g, '');
  const envHash = String(process.env.LANDIM_TG_API_HASH || '').trim();
  if (envId && /^[a-fA-F0-9]{16,64}$/.test(envHash)) return { apiId: Number(envId), apiHash: envHash };
  if (c.apiId && c.apiHash) return { apiId: Number(c.apiId), apiHash: String(c.apiHash) };
  // Credencial pública do Telegram Desktop (código aberto), só para o
  // login por QR funcionar sem cadastro. Não é segredo do Rivaldo.
  return { apiId: 2040, apiHash: ['b18441a1','ff607e10','a989891a','5462e627'].join('') };
}
let tgClient = null;
let tgLogin = { state: 'idle', qrSvg: '', expiresAt: 0, error: '', needsPassword: false, passwordHint: '' };
let tgPasswordResolve = null;
let tgDownload = { running: false, last: null };
function telegramPublic() {
  const c = telegramConfig();
  return {
    configuredApi: true, qrOnly: true,
    connected: !!c.session,
    user: c.user || null,
    connectedAt: c.connectedAt || null,
    login: { state: tgLogin.state, qrSvg: tgLogin.state === 'waiting' ? tgLogin.qrSvg : '',
      expiresAt: tgLogin.expiresAt || 0, error: tgLogin.error || '',
      needsPassword: !!tgLogin.needsPassword, passwordHint: tgLogin.passwordHint || '' },
    download: tgDownload
  };
}
function tgQrSvg(text) {
  const qrcode = require('qrcode-generator');
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount(), cell = 8, quiet = 4, size = (n + quiet * 2) * cell;
  let rects = '';
  for (let r = 0; r < n; r++) for (let col = 0; col < n; col++)
    if (qr.isDark(r, col)) rects += `<rect x="${(col + quiet) * cell}" y="${(r + quiet) * cell}" width="${cell}" height="${cell}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="264" height="264" role="img" aria-label="QR Code de login do Telegram"><rect width="${size}" height="${size}" fill="#fff"/><g fill="#111">${rects}</g></svg>`;
}
async function tgGetClient() {
  const c = telegramConfig();
  const cred = tgApiCredentials();
  if (tgClient) return tgClient;
  let TelegramClient, StringSession;
  try {
    ({ TelegramClient } = require('telegram'));
    ({ StringSession } = require('telegram/sessions'));
  } catch (e) {
    const x = new Error('A biblioteca do Telegram não foi encontrada neste servidor/PC. Reinstale/atualize o sistema para ela vir junto.');
    x.status = 500; throw x;
  }
  tgClient = new TelegramClient(new StringSession(c.session || ''), cred.apiId, cred.apiHash, {
    connectionRetries: 5,
    deviceModel: 'Pio-Bancada',
    systemVersion: 'Pio-Bancada',
    appVersion: '1.0',
    langCode: 'pt-br'
  });
  tgClient.setLogLevel('error');
  return tgClient;
}
async function tgEnsureConnected() {
  const client = await tgGetClient();
  if (!client.connected) await client.connect();
  return client;
}
function tgSaveSession(user) {
  const c = telegramConfig();
  let session = '';
  try { session = tgClient.session.save(); } catch (e) {}
  const next = Object.assign({}, c, { session: session || c.session || '', connectedAt: new Date().toISOString() });
  if (user) next.user = {
    id: String(user.id && user.id.toString ? user.id.toString() : user.id || ''),
    firstName: user.firstName || '', lastName: user.lastName || '',
    username: user.username || '', phone: user.phone ? '••••' + String(user.phone).slice(-4) : ''
  };
  kvSet('telegramConfig', next);
}
async function tgStartQrLogin() {
  if (tgLogin.state === 'waiting' || tgLogin.state === 'password') return telegramPublic();
  const client = await tgEnsureConnected();
  if (telegramConfig().session && await client.checkAuthorization().catch(() => false)) {
    const me = await client.getMe().catch(() => null);
    tgSaveSession(me);
    tgLogin = { state: 'connected', qrSvg: '', expiresAt: 0, error: '', needsPassword: false, passwordHint: '' };
    return telegramPublic();
  }
  tgLogin = { state: 'waiting', qrSvg: '', expiresAt: 0, error: '', needsPassword: false, passwordHint: '' };
  client.signInUserWithQrCode(
    tgApiCredentials(),
    {
      qrCode: async ({ token, expires }) => {
        if (tgLogin.state !== 'waiting') return;
        const url = 'tg://login?token=' + Buffer.from(token).toString('base64url');
        tgLogin.qrSvg = tgQrSvg(url);
        tgLogin.expiresAt = Number(expires) * 1000;
      },
      password: async (hint) => {
        tgLogin.state = 'password';
        tgLogin.needsPassword = true;
        tgLogin.passwordHint = hint || '';
        tgLogin.qrSvg = '';
        return new Promise(resolve => { tgPasswordResolve = resolve; });
      },
      onError: async (err) => {
        tgLogin.error = tgFriendlyError(err);
        return true;
      }
    }
  ).then(async user => {
    tgSaveSession(user);
    tgLogin = { state: 'connected', qrSvg: '', expiresAt: 0, error: '', needsPassword: false, passwordHint: '' };
  }).catch(err => {
    if (tgLogin.state === 'cancelled') return;
    tgLogin = { state: 'error', qrSvg: '', expiresAt: 0, error: tgFriendlyError(err), needsPassword: false, passwordHint: '' };
  });
  return telegramPublic();
}
function tgFriendlyError(err) {
  const msg = String((err && (err.errorMessage || err.message)) || err || '');
  if (/API_ID_INVALID|API_ID_PUBLISHED_FLOOD/.test(msg)) return 'O Telegram recusou a conexão do programa. Aguarde alguns minutos e tente gerar o QR Code de novo.';
  if (/PASSWORD_HASH_INVALID/.test(msg)) return 'Senha de verificação em duas etapas incorreta. Tente de novo.';
  if (/FLOOD_WAIT/.test(msg)) return 'O Telegram pediu para aguardar um pouco (limite de tentativas). Espere alguns minutos e tente de novo.';
  if (/AUTH_USER_CANCEL|cancel/i.test(msg)) return 'Login cancelado.';
  if (/network|timeout|ECONN|ENOTFOUND|ETIMEDOUT/i.test(msg)) return 'Não consegui falar com o Telegram. Confira a internet deste servidor/PC e tente de novo.';
  return 'Não consegui concluir o login no Telegram: ' + msg.slice(0, 200);
}
async function tgCancelLogin() {
  tgLogin = { state: 'cancelled', qrSvg: '', expiresAt: 0, error: '', needsPassword: false, passwordHint: '' };
  if (tgPasswordResolve) { tgPasswordResolve(''); tgPasswordResolve = null; }
  if (tgClient) { try { await tgClient.disconnect(); } catch (e) {} tgClient = null; }
  tgLogin.state = 'idle';
  return telegramPublic();
}
async function tgDisconnect(clearApi) {
  await tgCancelLogin();
  const c = telegramConfig();
  kvSet('telegramConfig', clearApi ? {} : (c.apiId && c.apiHash ? { apiId: c.apiId, apiHash: c.apiHash } : {}));
  return telegramPublic();
}
async function tgDialogs() {
  if (!telegramConfig().session) { const e = new Error('Conecte o Telegram primeiro (QR Code na tela Telegram).'); e.status = 400; throw e; }
  const client = await tgEnsureConnected();
  const dialogs = await client.getDialogs({ limit: 500 });
  return dialogs.map(d => ({
    id: String(d.id && d.id.toString ? d.id.toString() : d.id),
    title: d.title || d.name || 'Sem nome',
    type: d.isChannel && !d.isGroup ? 'canal' : d.isGroup ? 'grupo' : 'contato',
    username: (d.entity && d.entity.username) || '',
    phone: (d.entity && d.entity.phone) ? '••••' + String(d.entity.phone).slice(-4) : '',
    participants: (d.entity && d.entity.participantsCount) || null,
    unread: d.unreadCount || 0,
    lastMessage: d.message ? String(d.message.message || '').slice(0, 120) : '',
    lastDate: d.message && d.message.date ? new Date(d.message.date * 1000).toISOString() : null
  }));
}
const TG_BIOS_EXTS = ['.bin', '.rom', '.hex', '.fd', '.cap'];
const TG_BOARDVIEW_EXTS = ['.brd', '.bv', '.bvr', '.bdv', '.fz', '.cad', '.tvw', '.asc', '.pdf', '.png', '.jpg', '.jpeg', '.zip'];
function tgParseModel(fileName) {
  // Organiza pelo nome do arquivo: primeira palavra conhecida = marca;
  // o resto do nome vira modelo/placa para ele conferir depois.
  const base = path.basename(String(fileName || '')).replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
  const brands = ['Dell', 'HP', 'Lenovo', 'Acer', 'Asus', 'ASUS', 'MSI', 'Gigabyte', 'Samsung', 'Positivo', 'VAIO', 'Apple', 'Toshiba', 'Sony', 'LG', 'ASRock', 'Compal', 'Quanta', 'Wistron', 'Pegatron', 'Foxconn', 'Clevo', 'Eurocom'];
  const found = brands.find(b => new RegExp('(^| )' + b + '( |$)', 'i').test(base));
  const model = found ? base.replace(new RegExp(found, 'i'), '').trim() : base;
  return { brand: found || '', model: model.slice(0, 120) };
}
async function tgFindDialog(client, dialogId) {
  const dialogs = await client.getDialogs({ limit: 500 });
  return dialogs.find(d => String(d.id && d.id.toString ? d.id.toString() : d.id) === String(dialogId)) || null;
}
function tgMsgFile(msg) {
  const doc = msg && msg.media && msg.media.document;
  if (!doc) return null;
  let fileName = '';
  for (const attr of doc.attributes || []) if (attr.fileName) fileName = attr.fileName;
  const ext = path.extname(fileName).toLowerCase();
  return { fileName: fileName || 'arquivo', ext,
    sizeBytes: Number(doc.size && doc.size.toString ? doc.size.toString() : doc.size || 0),
    kind: TG_BIOS_EXTS.includes(ext) ? 'bios' : TG_BOARDVIEW_EXTS.includes(ext) ? 'boardviews' : '' };
}
async function tgMessages(dialogId, limit) {
  if (!telegramConfig().session) { const e = new Error('Conecte o Telegram primeiro (QR Code na tela Telegram).'); e.status = 400; throw e; }
  const client = await tgEnsureConnected();
  const dialog = await tgFindDialog(client, dialogId);
  if (!dialog) { const e = new Error('Conversa não encontrada na sua conta. Atualize a lista.'); e.status = 404; throw e; }
  const max = Math.min(Math.max(parseInt(limit, 10) || 100, 1), 300);
  const out = [];
  for await (const msg of client.iterMessages(dialog.entity, { limit: max })) {
    out.push({ id: msg.id, date: msg.date ? new Date(msg.date * 1000).toISOString() : null,
      text: String(msg.message || '').slice(0, 2000), out: !!msg.out, file: tgMsgFile(msg) });
  }
  return { dialog: { id: String(dialogId), title: dialog.title || dialog.name || '' }, messages: out.reverse() };
}
async function tgDownloadMessage(dialogId, messageId) {
  if (!telegramConfig().session) { const e = new Error('Conecte o Telegram primeiro (QR Code na tela Telegram).'); e.status = 400; throw e; }
  const client = await tgEnsureConnected();
  const dialog = await tgFindDialog(client, dialogId);
  if (!dialog) { const e = new Error('Conversa não encontrada.'); e.status = 404; throw e; }
  const msgs = await client.getMessages(dialog.entity, { ids: [Number(messageId)] });
  const msg = msgs && msgs[0];
  const f = msg && tgMsgFile(msg);
  if (!f || !f.kind) { const e = new Error('Este arquivo não é BIOS nem boardview reconhecido.'); e.status = 400; throw e; }
  if (!f.sizeBytes || f.sizeBytes > 64 * 1024 * 1024) { const e = new Error('Arquivo muito grande (máximo de 64 MB).'); e.status = 413; throw e; }
  const buf = await client.downloadMedia(msg, {});
  const sha = crypto.createHash('sha256').update(buf).digest('hex');
  const known = [...colAll('bios'), ...colAll('boardviews')].some(x => x.sha256 === sha);
  if (known) return { duplicate: true, fileName: f.fileName, kind: f.kind };
  const parsed = tgParseModel(f.fileName), at = new Date().toISOString();
  const notes = ('Baixado do Telegram · ' + (dialog.title || dialog.name || '') + (msg.message ? ' · ' + String(msg.message).slice(0, 500) : '')).slice(0, 800);
  let rec;
  if (f.kind === 'bios') {
    rec = colPut('bios', { brand: parsed.brand, model: parsed.model, motherboard: '', version: '', chip: '',
      fileName: biosSafeName(f.fileName, 0), sizeBytes: buf.length, sha256: sha, notes, sourceUrl: '',
      telegram: { dialogId: String(dialogId), messageId: msg.id, at }, createdAt: at, updatedAt: at });
    fs.writeFileSync(path.join(BIOS_DIR, rec.id + f.ext), buf);
  } else {
    rec = colPut('boardviews', { category: 'Notebook', brand: parsed.brand, model: parsed.model, motherboard: '', version: '',
      fileName: boardviewSafeName(f.fileName, 0), sizeBytes: buf.length, sha256: sha, notes, sourceUrl: '',
      telegram: { dialogId: String(dialogId), messageId: msg.id, at }, createdAt: at, updatedAt: at });
    fs.writeFileSync(path.join(BOARDVIEW_DIR, rec.id + f.ext), buf);
  }
  return { duplicate: false, fileName: f.fileName, kind: f.kind, id: rec.id };
}
async function tgDownloadFromDialog(dialogId, kind, limit) {
  // Só roda quando o Rivaldo escolhe o grupo/canal e confirma na tela.
  if (tgDownload.running) { const e = new Error('Já existe um download do Telegram em andamento. Aguarde terminar.'); e.status = 409; throw e; }
  if (!telegramConfig().session) { const e = new Error('Conecte o Telegram primeiro (QR Code na tela Telegram).'); e.status = 400; throw e; }
  const wanted = kind === 'boardviews' ? TG_BOARDVIEW_EXTS : kind === 'bios' ? TG_BIOS_EXTS : [...TG_BIOS_EXTS, ...TG_BOARDVIEW_EXTS];
  const maxFiles = Math.min(Math.max(parseInt(limit, 10) || 100, 1), 500);
  tgDownload = { running: true, last: null };
  try {
    const client = await tgEnsureConnected();
    const dialogs = await client.getDialogs({ limit: 200 });
    const dialog = dialogs.find(d => String(d.id && d.id.toString ? d.id.toString() : d.id) === String(dialogId));
    if (!dialog) { const e = new Error('Grupo/canal não encontrado na sua conta. Atualize a lista e escolha de novo.'); e.status = 404; throw e; }
    const knownSha = new Set([...colAll('bios'), ...colAll('boardviews')].map(x => x.sha256).filter(Boolean));
    const report = { dialog: dialog.title || dialog.name || '', at: new Date().toISOString(),
      bios: 0, boardviews: 0, skippedDuplicate: 0, skippedOther: 0, errors: 0, files: [] };
    let seen = 0;
    for await (const msg of client.iterMessages(dialog.entity, { limit: 2000 })) {
      if (seen >= maxFiles) break;
      const doc = msg && msg.media && msg.media.document;
      if (!doc) continue;
      let fileName = '';
      for (const attr of doc.attributes || []) if (attr.fileName) fileName = attr.fileName;
      const ext = path.extname(fileName).toLowerCase();
      if (!wanted.includes(ext)) { report.skippedOther++; continue; }
      const size = Number(doc.size && doc.size.toString ? doc.size.toString() : doc.size || 0);
      if (!size || size > 64 * 1024 * 1024) { report.skippedOther++; continue; }
      seen++;
      try {
        const buf = await client.downloadMedia(msg, {});
        if (!buf || !buf.length) { report.errors++; continue; }
        const sha = crypto.createHash('sha256').update(buf).digest('hex');
        if (knownSha.has(sha)) { report.skippedDuplicate++; continue; }
        knownSha.add(sha);
        const isBios = TG_BIOS_EXTS.includes(ext) && kind !== 'boardviews';
        const parsed = tgParseModel(fileName);
        const caption = String(msg.message || '').slice(0, 500);
        if (isBios) {
          const rec = colPut('bios', { brand: parsed.brand, model: parsed.model, motherboard: '', version: '', chip: '',
            fileName: biosSafeName(fileName, 0), sizeBytes: buf.length, sha256: sha,
            notes: ('Baixado do Telegram · ' + report.dialog + (caption ? ' · ' + caption : '')).slice(0, 800),
            sourceUrl: '', telegram: { dialogId: String(dialogId), messageId: msg.id, at: report.at },
            createdAt: report.at, updatedAt: report.at });
          fs.writeFileSync(path.join(BIOS_DIR, rec.id + ext), buf);
          report.bios++;
        } else {
          const rec = colPut('boardviews', { category: 'Notebook', brand: parsed.brand, model: parsed.model, motherboard: '', version: '',
            fileName: boardviewSafeName(fileName, 0), sizeBytes: buf.length, sha256: sha,
            notes: ('Baixado do Telegram · ' + report.dialog + (caption ? ' · ' + caption : '')).slice(0, 800),
            sourceUrl: '', telegram: { dialogId: String(dialogId), messageId: msg.id, at: report.at },
            createdAt: report.at, updatedAt: report.at });
          fs.writeFileSync(path.join(BOARDVIEW_DIR, rec.id + ext), buf);
          report.boardviews++;
        }
        report.files.push(fileName);
      } catch (e) { report.errors++; }
    }
    tgDownload = { running: false, last: report };
    return report;
  } catch (e) {
    tgDownload = { running: false, last: { error: e.message, at: new Date().toISOString() } };
    throw e;
  }
}

// ---------- HTTP ----------
function send(res, code, body, type) {
  const contentType = type || 'application/json; charset=utf-8';
  let buf = Buffer.isBuffer(body) ? body
    : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body), 'utf8');
  const headers = { 'Content-Type': contentType, 'Cache-Control': 'no-store' };
  // Gzip nas respostas grandes de texto (app.js, style.css, /api/all):
  // no celular a tela abre muito mais rápido.
  const accept = String((res.req && res.req.headers && res.req.headers['accept-encoding']) || '');
  if (buf.length > 8192 && /\bgzip\b/.test(accept) && /^(application\/json|text\/|application\/javascript)/.test(contentType)) {
    try { buf = zlib.gzipSync(buf, { level: 6 }); headers['Content-Encoding'] = 'gzip'; headers['Vary'] = 'Accept-Encoding'; } catch (e) {}
  }
  headers['Content-Length'] = buf.length;
  res.writeHead(code, headers);
  res.end(buf);
}
// Foto do modelo (BIOS/Boardviews) NÃO vai embutida no /api/all: com centenas
// de fotos em base64 a resposta passava de dezenas de MB e o celular ficava
// na tela vazia carregando. A tela recebe só hasModelPhoto e busca cada foto
// em /api/model-photo/<colecao>/<id> (com cache no aparelho).
function publicModelRecord(rec) {
  if (!rec || typeof rec !== 'object') return rec;
  const out = Object.assign({}, rec, { hasModelPhoto: !!(rec.modelPhoto || rec.hasModelPhoto || rec.modelPhotoHash) });
  delete out.modelPhoto;
  return out;
}
function readBody(req, limitBytes) {
  const limit = limitBytes || 30 * 1024 * 1024;
  return new Promise((resolve, reject) => {
    let size = 0; let tooBig = false; const chunks = [];
    req.on('data', ch => {
      size += ch.length;
      if (size > limit) { tooBig = true; chunks.length = 0; } // continua drenando, sem guardar
      else if (!tooBig) chunks.push(ch);
    });
    req.on('end', () => {
      if (tooBig) {
        const e = new Error('Dados muito grandes para esta operação (' + Math.round(size / 1048576) + ' MB; limite de ' + Math.round(limit / 1048576) + ' MB). Nada foi apagado.');
        e.status = 413; reject(e);
      } else resolve(Buffer.concat(chunks).toString('utf8'));
    });
    req.on('error', reject);
  });
}
function readRawBody(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', ch => { size += ch.length; if (size > (limit || 64 * 1024 * 1024)) { const e = new Error('Arquivo muito grande (máximo de 64 MB).'); e.status = 413; reject(e); req.destroy(); } else chunks.push(ch); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.apk': 'application/vnd.android.package-archive' };

const staticCache = new Map(); let staticCacheBytes = 0;
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    const p = url.pathname;
    if (p === '/catalogo' && req.method === 'GET') {
      const st = kvGet('settings') || {};
      const items = [...colAll('products').filter(x => x.active !== 0 && (x.stock || 0) > 0).map(x => ({ name: x.name, price: x.priceCents, desc: x.category || '' })),
        ...colAll('used_items').filter(x => x.status === 'disponivel').map(x => ({ name: x.name, price: x.priceCents, desc: x.description || '' }))];
      const cards = items.map(i => `<div class="card"><h3>${escHtml(i.name)}</h3><p>${escHtml(i.desc)}</p><b>R$ ${((i.price || 0) / 100).toFixed(2).replace('.', ',')}</b></div>`).join('') || '<p>Nenhum item disponível no momento.</p>';
      return send(res, 200, `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Catálogo — ${escHtml(st.companyName || DEFAULT_COMPANY_NAME)}</title><style>body{font-family:system-ui;margin:0;background:#eaf4ff;color:#0b2f63}main{max-width:900px;margin:auto;padding:24px}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:14px}.card{background:#fff;border-radius:16px;padding:16px;box-shadow:0 6px 20px rgba(0,0,0,.08)}@media(prefers-color-scheme:dark){body{background:#000;color:#fff}.card{background:#111}}</style><main><h1>🛍️ Catálogo — ${escHtml(st.companyName || DEFAULT_COMPANY_NAME)}</h1><div class="grid">${cards}</div><p>Criado por Rivaldo Landim · Pio-Bancada Celular v1.0.0</p></main></html>`, 'text/html; charset=utf-8');
    }
    const shortMatch = p.match(/^\/os\/([A-Za-z0-9]{8})\/?(\/suporte-programa|\/suporte-instalador)?$/);
    if (shortMatch && (req.method === 'GET' || req.method === 'HEAD')) {
      if (shortLinkThrottled(req)) return send(res, 429, 'Muitas tentativas. Aguarde alguns minutos e tente de novo.', 'text/plain; charset=utf-8');
      const order = orderByPortalShortCode(shortMatch[1]);
      if (!order) { shortLinkFailed(req); return portalNotFound(res); }
      // Portal DIRETO no link curto (sem redirect e sem splash do sistema):
      // o cliente abre /os/<codigo> e já vê a OS, com a URL curta na barra.
      // Os formulários do portal apontam para /portal/<token>, então tudo
      // (aprovar, assinar, avaliar, Pix, suporte) continua funcionando.
      if (!shortMatch[2]) {
        res.setHeader('Referrer-Policy', 'no-referrer');
        return send(res, 200, portalPage(order), 'text/html; charset=utf-8');
      }
      res.writeHead(302, { Location: '/portal/' + order.portalToken + shortMatch[2],
        'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
      return res.end();
    }
    const portalMatch = p.match(/^\/portal\/([A-Za-z0-9_-]+)(\/decidir|\/avaliar|\/assinar|\/pix-mp|\/link-mp|\/suporte|\/suporte-programa|\/suporte-instalador|\/suporte-cancelar|\/perguntar)?$/);
    if (portalMatch) {
      const order = orderByPortalToken(portalMatch[1]);
      if (!order) return portalNotFound(res);
      if (req.method === 'POST' && portalMatch[2] === '/decidir') {
        const raw = await readBody(req);
        const form = new URLSearchParams(raw);
        const decision = form.get('decision');
        const name = String(form.get('name') || '').trim().slice(0, 120);
        if (order.status !== 'aguardando_aprovacao')
          return send(res, 200, portalPage(order, 'Este orçamento não está mais aguardando aprovação. Veja o status atual abaixo.'), 'text/html; charset=utf-8');
        if (!['aprovado', 'recusado'].includes(decision) || !name)
          return send(res, 400, portalPage(order, 'Informe seu nome e toque em Aprovar ou Recusar.'), 'text/html; charset=utf-8');
        const updated = Object.assign({}, order, {
          status: decision === 'aprovado' ? 'em_reparo' : 'orcamento_recusado',
          approval: {decision, name, at: new Date().toISOString()}
        });
        colPut('orders', updated);
        logEvent(decision === 'aprovado' ? 'ok' : 'warn', 'os',
          decision === 'aprovado' ? 'Orçamento aprovado no portal' : 'Orçamento recusado no portal',
          'OS #' + order.id + (order.equipment ? ' · ' + order.equipment : '') + ' — decisão registrada pelo link do cliente.', name);
        return send(res, 200, portalPage(updated, decision === 'aprovado'
          ? '✅ Orçamento aprovado! Obrigado — o serviço já entrou na bancada.'
          : 'Orçamento recusado registrado. Fale com a loja pelo WhatsApp para combinar a retirada.'), 'text/html; charset=utf-8');
      }
      if (req.method === 'POST' && portalMatch[2] === '/avaliar') {
        const raw = await readBody(req);
        const form = new URLSearchParams(raw);
        const stars = Math.max(0, Math.min(5, parseInt(form.get('stars'), 10) || 0));
        if (order.status !== 'entregue')
          return send(res, 200, portalPage(order, 'A avaliação abre depois da entrega do equipamento. 🙂'), 'text/html; charset=utf-8');
        if (order.review && order.review.stars)
          return send(res, 200, portalPage(order, 'Você já avaliou esta ordem de serviço. Obrigado! ⭐'), 'text/html; charset=utf-8');
        if (!stars)
          return send(res, 400, portalPage(order, 'Toque nas estrelas para dar a nota. ⭐'), 'text/html; charset=utf-8');
        const showName = form.get('showName') === '1';
        const updated = Object.assign({}, order, {review: {
          stars,
          comment: String(form.get('comment') || '').trim().slice(0, 500),
          name: showName ? String(form.get('name') || '').trim().slice(0, 80) : '',
          showName,
          at: new Date().toISOString()
        }});
        colPut('orders', updated);
        logEvent('ok', 'os', 'Avaliação recebida no portal',
          'OS #' + order.id + ' · ' + stars + ' estrela(s)' + (showName && updated.review.name ? ' · ' + updated.review.name : ' · nome não autorizado') + '.', 'Portal do cliente');
        return send(res, 200, portalPage(updated, '⭐ Avaliação enviada! Muito obrigado pela confiança.'), 'text/html; charset=utf-8');
      }

      if (req.method === 'POST' && portalMatch[2] === '/assinar') {
        // Assinatura do cliente pelo link, no celular dele: desenho no quadro
        // da página do portal, salvo na OS (mesmo campo da assinatura da tela).
        const raw = await readBody(req);
        const form = new URLSearchParams(raw);
        const name = String(form.get('name') || '').trim().slice(0, 120);
        const signature = String(form.get('signature') || '');
        if (!name)
          return send(res, 400, portalPage(order, 'Informe seu nome para assinar.'), 'text/html; charset=utf-8');
        if (!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(signature) || signature.length > 900000)
          return send(res, 400, portalPage(order, 'Desenhe sua assinatura no quadro e toque em Assinar.'), 'text/html; charset=utf-8');
        const updated = Object.assign({}, order, {
          signature, signatureName: name, signedAt: new Date().toISOString(), signedVia: 'portal'
        });
        colPut('orders', updated);
        logEvent('ok', 'os', 'Assinatura do cliente pelo portal',
          'OS #' + order.id + (order.equipment ? ' · ' + order.equipment : '') + ' — cliente assinou pelo link no celular dele.', name);
        return send(res, 200, portalPage(updated, '✍️ Assinatura registrada! Obrigado.'), 'text/html; charset=utf-8');
      }
      if (req.method === 'POST' && portalMatch[2] === '/perguntar') {
        const raw = await readBody(req); const form = new URLSearchParams(raw);
        const q = String(form.get('question') || '').trim().slice(0, 500);
        if (!q) return send(res, 400, portalPage(order, 'Escreva sua pergunta.'), 'text/html; charset=utf-8');
        const st = kvGet('settings') || {};
        const total = (order.items || []).reduce((a, i) => a + i.qty * i.unitCents, 0) - (order.discountCents || 0);
        const info = ['Empresa: ' + (st.companyName || DEFAULT_COMPANY_NAME), 'OS: ' + order.id, 'Equipamento: ' + [order.equipment, order.brandModel].filter(Boolean).join(' '), 'Status: ' + (PORTAL_STATUS[order.status] || order.status), 'Previsão: ' + (order.dueDate || 'a combinar'), 'Valor total: R$ ' + (total / 100).toFixed(2).replace('.', ',')].join('\n');
        try {
          const ans = await callGemini('Você atende o cliente no portal da assistência técnica. Responda em português, curto e cordial, SOMENTE com as informações públicas da OS abaixo. Não invente prazo, valor ou diagnóstico. Se não souber, peça para falar no WhatsApp da loja.', info + '\n\nPergunta do cliente: ' + q, { maxTokens: 500 });
          return send(res, 200, portalPage(order, '🤖 ' + ans), 'text/html; charset=utf-8');
        } catch (e) {
          return send(res, 200, portalPage(order, '🤖 No momento não consegui responder. Status atual: ' + (PORTAL_STATUS[order.status] || order.status) + '. Fale com a loja pelo WhatsApp para mais detalhes.'), 'text/html; charset=utf-8');
        }
      }
      if (req.method === 'POST' && (portalMatch[2] === '/pix-mp' || portalMatch[2] === '/link-mp')) {
        if (!mpPublic().configured)
          return send(res, 200, portalPage(order, 'Pagamento automático ainda não configurado pela loja. Use o Pix acima ou fale no WhatsApp.'), 'text/html; charset=utf-8');
        const proto = String(req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim();
        const host = String(req.headers.host || '').replace(/[^A-Za-z0-9.:-]/g, '');
        const notificationUrl = host ? proto + '://' + host + '/api/mp/webhook' : '';
        try {
          // Reaproveita cobrança pendente do mesmo valor para não gerar várias.
          const { falta } = mpOrderAmount(order, 0);
          const kind = portalMatch[2] === '/pix-mp' ? 'pix' : 'link';
          const existing = (order.mpPayments || []).find(x => x.kind === kind && x.status !== 'approved' && x.amountCents === falta && falta > 0);
          if (!existing) {
            if (kind === 'pix') await mpCreatePix(order, 0, notificationUrl);
            else await mpCreateLink(order, 0, notificationUrl);
          }
          const fresh = colGet('orders', order.id) || order;
          return send(res, 200, portalPage(fresh, kind === 'pix'
            ? '◆ Pix gerado! Escaneie o QR Code do Mercado Pago abaixo — a baixa é automática quando cair.'
            : '💳 Link de pagamento criado! Toque no botão abaixo para pagar no cartão em até 12x.'), 'text/html; charset=utf-8');
        } catch (e) {
          return send(res, 200, portalPage(order, 'Não consegui gerar agora: ' + e.message), 'text/html; charset=utf-8');
        }
      }
      if (req.method === 'GET' && (portalMatch[2] === '/suporte-programa' || portalMatch[2] === '/suporte-instalador')) {
        // Programa Pio Suporte do cliente. O portátil baixado pelo portal
        // leva no fim do arquivo o endereço desta OS (overlay), para o
        // cliente não precisar colar link nenhum; o instalador é genérico.
        const isInstaller = portalMatch[2] === '/suporte-instalador';
        const file = path.join(PUBLIC_DIR, isInstaller ? 'Landim-Suporte-Instalador.exe' : 'Landim-Suporte.exe');
        if (!fs.existsSync(file))
          return send(res, 404, portalPage(order, 'O programa de suporte ainda não está disponível neste servidor. Fale com a loja pelo WhatsApp.'), 'text/html; charset=utf-8');
        let data = fs.readFileSync(file);
        if (!isInstaller) {
          const proto = String(req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim();
          const host = String(req.headers.host || '').replace(/[^A-Za-z0-9.:-]/g, '');
          const portalUrl = proto + '://' + host + '/portal/' + order.portalToken;
          data = Buffer.concat([data, Buffer.from('\nLANDIM_SUPORTE_CONFIG:' + JSON.stringify({ portalUrl }) + '\n', 'utf8')]);
        }
        res.writeHead(200, { 'Content-Type': 'application/vnd.microsoft.portable-executable',
          'Content-Disposition': 'attachment; filename="' + path.basename(file) + '"', 'Cache-Control': 'no-store' });
        return res.end(data);
      }
      if (req.method === 'POST' && portalMatch[2] === '/suporte') {
        const raw = await readBody(req);
        const form = new URLSearchParams(raw);
        const viaPrograma = form.get('via') === 'programa';
        const fail = msg => viaPrograma
          ? send(res, 400, { ok: false, error: msg })
          : send(res, 400, portalPage(order, msg), 'text/html; charset=utf-8');
        if (form.get('consent') !== '1')
          return fail('Para acionar o suporte, confirme a autorização de acesso na tela.');
        const rustdeskId = String(form.get('rustdeskId') || '').replace(/\D/g, '');
        if (rustdeskId.length < 6 || rustdeskId.length > 15)
          return fail('Confira o ID do RustDesk: são só números, como aparece na tela do programa.');
        const password = String(form.get('password') || '').trim().slice(0, 64);
        const now = new Date().toISOString();
        const entries = supportEntries(order).slice(-19);
        let entry = entries.find(e => e.status === 'aguardando');
        if (entry) {
          // Reenvio/atualização do mesmo pedido aguardando: atualiza o acesso.
          entry.rustdeskId = rustdeskId;
          entry.requestedAt = now;
          entry.name = String(form.get('name') || '').trim().slice(0, 120) || entry.name || '';
          entry.message = String(form.get('message') || '').trim().slice(0, 500) || entry.message || '';
          entry.via = viaPrograma ? 'programa' : 'portal';
          if (password) entry.passwordEnc = supportEncrypt(password);
        } else {
          entry = {
            id: Date.now().toString(36) + crypto.randomBytes(3).toString('hex'),
            requestedAt: now, status: 'aguardando', rustdeskId,
            name: String(form.get('name') || '').trim().slice(0, 120),
            message: String(form.get('message') || '').trim().slice(0, 500),
            via: viaPrograma ? 'programa' : 'portal',
            passwordEnc: password ? supportEncrypt(password) : '',
            attendedBy: '', attendedAt: '', closedBy: '', closedAt: ''
          };
          entries.push(entry);
        }
        const updated = Object.assign({}, order, { remoteSupport: entries, updatedAt: now });
        colPut('orders', updated);
        logEvent('warn', 'os', 'Suporte remoto acionado',
          'OS #' + order.id + (order.equipment ? ' · ' + order.equipment : '') +
          ' — cliente acionou o suporte remoto pelo ' + (viaPrograma ? 'programa Pio Suporte' : 'portal') +
          ' e está aguardando atendimento (ID/senha não registrados no log).', 'Portal do cliente');
        if (viaPrograma) return send(res, 200, { ok: true, supportId: entry.id, orderId: order.id });
        return send(res, 200, portalPage(updated,
          '🖥️ Suporte acionado! Mantenha o RustDesk aberto e clique em Aceitar quando a loja conectar. Para encerrar, feche o RustDesk.'), 'text/html; charset=utf-8');
      }
      if (req.method === 'POST' && portalMatch[2] === '/suporte-cancelar') {
        const raw = await readBody(req);
        const form = new URLSearchParams(raw);
        const supportId = String(form.get('supportId') || '');
        const entries = supportEntries(order).map(e => e.id === supportId && e.status !== 'encerrado'
          ? Object.assign({}, e, { status: 'encerrado', passwordEnc: '', closedBy: 'cliente', closedAt: new Date().toISOString() })
          : e);
        colPut('orders', Object.assign({}, order, { remoteSupport: entries, updatedAt: new Date().toISOString() }));
        logEvent('info', 'os', 'Suporte remoto cancelado pelo cliente',
          'OS #' + order.id + ' — pedido de suporte cancelado pelo cliente; senha temporária apagada.', 'Portal do cliente');
        return send(res, 200, { ok: true });
      }
      if (req.method === 'GET' && !portalMatch[2])
        return send(res, 200, portalPage(order), 'text/html; charset=utf-8');
      return portalNotFound(res);
    }
    if (!p.startsWith('/api/')) {
      let file = p === '/' ? 'index.html' : p.slice(1);
      if (file.includes('..')) return send(res, 400, 'x', 'text/plain');
      const full = path.join(PUBLIC_DIR, file);
      if (fs.existsSync(full) && fs.statSync(full).isFile()) {
        const stFile = fs.statSync(full);
        if (path.extname(full).toLowerCase() === '.apk' || stFile.size > 1024 * 1024) {
          res.writeHead(200, { 'Content-Type': MIME[path.extname(full)] || 'application/octet-stream',
            'Content-Length': stFile.size, 'Cache-Control': 'no-store',
            ...(path.extname(full).toLowerCase() === '.apk' ? { 'Content-Disposition': 'attachment; filename="' + path.basename(full) + '"' } : {}) });
          return fs.createReadStream(full).pipe(res);
        }
        // Cache pequeno com limite (4 MB) e conferência de mtime/tamanho.
        const hit = staticCache.get(full);
        if (hit && hit.mtimeMs === stFile.mtimeMs && hit.size === stFile.size)
          return send(res, 200, hit.buf, MIME[path.extname(full)] || 'application/octet-stream');
        const buf = fs.readFileSync(full);
        staticCacheBytes += buf.length - (hit ? hit.buf.length : 0);
        staticCache.set(full, { buf, mtimeMs: stFile.mtimeMs, size: stFile.size });
        while (staticCacheBytes > 4 * 1024 * 1024 && staticCache.size > 1) {
          const k = staticCache.keys().next().value; staticCacheBytes -= staticCache.get(k).buf.length; staticCache.delete(k);
        }
        return send(res, 200, buf, MIME[path.extname(full)] || 'application/octet-stream');
      }
      // Rota desconhecida NUNCA cai no splash do sistema (era o "portal
      // travou carregando": /os/<codigo> num servidor ainda sem a rota do
      // link curto servia o index.html, cujo app.js relativo virava HTML e
      // a tela ficava no "Carregando seus dados..." para sempre).
      if (p.startsWith('/os/') || p.startsWith('/portal/')) return portalNotFound(res);
      if (p !== '/') return send(res, 404, 'Página não encontrada.', 'text/plain; charset=utf-8');
      return send(res, 200, fs.readFileSync(path.join(PUBLIC_DIR, 'index.html')), MIME['.html']);
    }
    const isBiosUpload = (p === '/api/bios/file' || p === '/api/boardviews/file') && req.method === 'POST';
    // Troca local <-> nuvem: confere o token antes de ler o corpo (que pode
    // vir grande, com arquivos em base64) e aceita até 96 MB.
    if (p === '/api/cloud-sync/exchange' && req.method === 'POST' && !cloudTokenOk(req.headers['x-cloud-sync-token'])) {
      req.resume();
      logEvent('warn', 'sync', 'Token de sincronização recusado',
        'Uma tentativa de sincronização local ↔ nuvem foi recusada (token não confere). Nenhum dado foi alterado.');
      return send(res, 401, { error: 'Token de sincronização recusado.' });
    }
    const bodyLimit = p === '/api/cloud-sync/exchange' ? 96 * 1024 * 1024 : undefined;
    let body = {};
    if (req.method !== 'GET' && !isBiosUpload) {
      const rawBody = await readBody(req, bodyLimit);
      try { body = JSON.parse(rawBody || '{}'); }
      catch (e) { return send(res, 400, { error: 'Dados enviados não reconhecidos (JSON inválido).' }); }
    }
    const token = cookie(req, 'landim_session');
    const currentUser = sessionUser(token);
    const authed = !!currentUser;
    const adminOnly = () => isAdminUser(currentUser);
    const denyAdmin = () => send(res, 403, { error: 'Só o administrador pode mexer nisso. Peça para ele em Configurações.' });

    if (p === '/api/branding') { const bst = kvGet('settings') || {}; return send(res, 200, { companyName: bst.companyName || '', companyLogo: (typeof bst.companyLogo === 'string' && bst.companyLogo.startsWith('data:image/')) ? bst.companyLogo : '' }); }
    if (p === '/api/status') return send(res, 200, { setup: !!kvGet('adminHash'), authed, hasData: COLLECTIONS.some(c => { try { return colCount(c) > 0; } catch (e) { return false; } }), user: authed ? currentUser : null });
    if (p === '/api/alertas') {
      // Público, só contagens (sem nomes/valores): alimenta a notificação do aplicativo.
      const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
      const _orders = colAll('orders'), _finance = colAll('finance');
      const estoqueBaixo = colAll('products').filter(x => x.active !== 0 && (x.stock || 0) <= (x.minStock || 0)).length;
      const osAtrasadas = _orders.filter(x => !['entregue', 'cancelada', 'orcamento_recusado'].includes(x.status) && x.dueDate && x.dueDate < hoje).length;
      const vencidos = _finance.filter(x => !x.paidDate && x.dueDate && x.dueDate < hoje).length;
      const limitePreventiva = (() => { const [y, m, d] = hoje.split('-').map(Number); const dt = new Date(Date.UTC(y, m - 1, d + 15)); return dt.toISOString().slice(0, 10); })();
      const lembretes = colAll('reminders').filter(x => x.status === 'pendente' && x.dueDate && x.dueDate <= limitePreventiva).length;
      const aprovacoes = _orders.filter(x => x.status === 'aguardando_aprovacao' || x.status === 'orcamento_recusado').length;
      const visitasHoje = colAll('visits').filter(x => x.status === 'agendada' && x.date === hoje).length;
      const suporte = _orders.filter(x => supportWaiting(x)).length;
      const stAlert = kvGet('settings') || {};
      const paradaDias = Math.max(1, Math.min(90, parseInt(stAlert.staleOrderDays, 10) || 7));
      const limiteParada = (() => { const [y, m, d] = hoje.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d - paradaDias)).toISOString().slice(0, 10); })();
      const osParadas = _orders.filter(x => ['aberta','aguardando_aprovacao','em_reparo','aguardando_peca','pronta'].includes(x.status) && x.openedDate && x.openedDate <= limiteParada).length;
      const emprestimosVencidos = colAll('loans').filter(x => x.status !== 'devolvido' && x.dueDate && x.dueDate < hoje).length;
      return send(res, 200, { total: estoqueBaixo + osAtrasadas + vencidos + lembretes + aprovacoes + visitasHoje + suporte + osParadas + emprestimosVencidos,
        estoqueBaixo, osAtrasadas, vencidos, lembretes, aprovacoes, visitasHoje, suporte, osParadas, emprestimosVencidos, mpHoje: _finance.filter(x => x.mpPaymentId && x.paidDate === hoje).length });
    }
    if (p === '/api/mp/webhook' && (req.method === 'POST' || req.method === 'GET')) {
      // Webhook do Mercado Pago: nunca confia no corpo — busca o pagamento
      // na API com o token e só baixa se estiver aprovado lá.
      try {
        const type = String(body.type || url.searchParams.get('type') || url.searchParams.get('topic') || '');
        const paymentId = String((body.data && body.data.id) || url.searchParams.get('data.id') || url.searchParams.get('id') || '');
        if (mpPublic().configured && paymentId && (!type || type === 'payment')) {
          const payment = await mpFetch('/v1/payments/' + encodeURIComponent(paymentId));
          mpApplyApprovedPayment(payment);
        }
      } catch (e) { /* responde 200 mesmo assim para o MP não ficar reenviando */ }
      return send(res, 200, { ok: true });
    }
    if (p === '/api/setup' && req.method === 'POST') {
      if (kvGet('adminHash')) return send(res, 409, { error: 'Senha já criada. Faça login.' });
      if (!body.password || body.password.length < 6) return send(res, 400, { error: 'Senha com pelo menos 6 caracteres.' });
      kvSet('adminHash', hashPassword(body.password));
      try { if (!COLLECTIONS.some(c => colCount(c))) loadDemoData(); } catch (e) {}
      const t = newSession('admin');
      logEvent('ok', 'login', 'Primeiro acesso', 'Senha do administrador criada e primeiro login feito.', 'Administrador (@admin)');
      res.setHeader('Set-Cookie', `landim_session=${t}; HttpOnly; Path=/; Max-Age=${60 * 60 * 24 * 30}; SameSite=Lax`);
      return send(res, 200, { ok: true });
    }
    if (p === '/api/login' && req.method === 'POST') {
      const username = String(body.username || '').trim().toLowerCase();
      const pw = String(body.password || '');
      let userId = null;
      if (!username || username === 'admin' || username === 'administrador') {
        if (checkPassword(pw, kvGet('adminHash'))) userId = 'admin';
      } else {
        const u = usersAll().find(x => String(x.username || '').toLowerCase() === username);
        if (u && u.active !== false && checkPassword(pw, u.passwordHash)) userId = u.id;
      }
      if (!userId) {
        logEvent('warn', 'login', 'Login recusado',
          'Tentativa de login recusada para o usuário "' + (username || 'admin') + '" (senha não confere).');
        return send(res, 401, { error: 'Usuário ou senha incorretos.' });
      }
      const t = newSession(userId);
      logEvent('ok', 'login', 'Login feito', 'Entrou no sistema.', sessionUser(t));
      res.setHeader('Set-Cookie', `landim_session=${t}; HttpOnly; Path=/; Max-Age=${60 * 60 * 24 * 30}; SameSite=Lax`);
      return send(res, 200, { ok: true, user: sessionUser(t) });
    }
    if (p === '/api/cloud-sync/exchange' && req.method === 'POST') {
      if (!cloudTokenOk(req.headers['x-cloud-sync-token']))
        return send(res, 401, { error: 'Token de sincronização recusado.' });
      if (!body || body.kind !== 'cloud-sync') return send(res, 400, { error: 'Dados de sincronização não reconhecidos.' });
      const report = mergeSyncState(body);
      const result = { ok: true, at: new Date().toISOString(), trigger: 'recebida-do-local', received: report };
      kvSet('lastCloudSync', result);
      logEvent('ok', 'sync', 'Sincronização recebida do programa local',
        'Troca concluída: ' + report.created + ' registro(s) novo(s), ' + report.updated + ' atualizado(s), ' +
        report.deleted + ' excluído(s), ' + report.filesReceived + ' arquivo(s) recebido(s).');
      return send(res, 200, { ok: true, report, serverTime: new Date().toISOString(), state: collectSyncState(body.fileInventory, { includeFiles: body.includeFiles !== false, wantFiles: body.wantFiles }) });
    }
    if (!authed) return send(res, 401, { error: 'Faça login.' });
    if (p === '/api/logout') { logEvent('info', 'login', 'Logout', 'Saiu do sistema.', currentUser); dropSession(token); res.setHeader('Set-Cookie', 'landim_session=; HttpOnly; Path=/; Max-Age=0'); return send(res, 200, { ok: true }); }
    if (p === '/api/password' && req.method === 'POST') {
      if (!body.next || String(body.next).length < 6) return send(res, 400, { error: 'Nova senha com pelo menos 6 caracteres.' });
      if (isAdminUser(currentUser)) {
        if (!checkPassword(body.current || '', kvGet('adminHash'))) return send(res, 401, { error: 'Senha atual incorreta.' });
        kvSet('adminHash', hashPassword(body.next));
      } else {
        const list = usersAll();
        const u = list.find(x => String(x.id) === String(currentUser.id));
        if (!u || !checkPassword(body.current || '', u.passwordHash)) return send(res, 401, { error: 'Senha atual incorreta.' });
        u.passwordHash = hashPassword(body.next); u.updatedAt = new Date().toISOString();
        saveUsers(list);
      }
      logEvent('ok', 'sistema', 'Senha alterada', 'A própria senha foi alterada (valor não registrado).', currentUser);
      return send(res, 200, { ok: true });
    }
    // Usuários (só administrador cria/edita/exclui; senha nunca é devolvida)
    if (p === '/api/users' && req.method === 'GET') {
      if (!adminOnly()) return denyAdmin();
      return send(res, 200, { ok: true, users: usersAll().map(publicUser) });
    }
    if (p === '/api/users/save' && req.method === 'POST') {
      if (!adminOnly()) return denyAdmin();
      const list = usersAll();
      const id = body.id ? String(body.id) : '';
      const existing = id ? list.find(x => String(x.id) === id) : null;
      if (id && !existing) return send(res, 404, { error: 'Usuário não encontrado.' });
      const name = String(body.name || '').trim().slice(0, 80);
      const username = String(body.username || '').trim().toLowerCase().slice(0, 40);
      const role = ['admin','tecnico','atendimento','financeiro'].includes(body.role) ? body.role : 'tecnico';
      if (!name) return send(res, 400, { error: 'Informe o nome do usuário.' });
      if (!/^[a-z0-9._-]{3,40}$/.test(username)) return send(res, 400, { error: 'Login com 3 a 40 caracteres: letras minúsculas, números, ponto, hífen ou underline (sem espaços).' });
      if (username === 'admin' || username === 'administrador') return send(res, 400, { error: 'Esse login é do administrador. Escolha outro.' });
      if (list.some(x => String(x.username || '').toLowerCase() === username && String(x.id) !== id))
        return send(res, 400, { error: 'Já existe um usuário com esse login.' });
      const password = String(body.password || '');
      if (!existing && password.length < 6) return send(res, 400, { error: 'Senha do novo usuário com pelo menos 6 caracteres.' });
      if (password && password.length < 6) return send(res, 400, { error: 'Nova senha com pelo menos 6 caracteres (ou deixe em branco para manter).' });
      const now = new Date().toISOString();
      const rec = existing || { id: 'u' + crypto.randomBytes(6).toString('hex'), createdAt: now };
      rec.name = name; rec.username = username; rec.role = role;
      rec.permissions = cleanPermissions(body.permissions, role);
      rec.active = body.active !== false;
      rec.updatedAt = now;
      if (password) rec.passwordHash = hashPassword(password);
      if (!existing) list.push(rec);
      saveUsers(list);
      logEvent('ok', 'sistema', existing ? 'Usuário editado' : 'Usuário criado',
        'Usuário ' + rec.name + ' (@' + rec.username + ', ' + rec.role + ')' +
        (password ? ' com senha definida/alterada (valor não registrado)' : '') + '.', currentUser);
      return send(res, 200, { ok: true, user: publicUser(rec), users: list.map(publicUser) });
    }
    if (p === '/api/users/delete' && req.method === 'POST') {
      if (!adminOnly()) return denyAdmin();
      const list = usersAll();
      const id = String(body.id || '');
      if (!list.some(x => String(x.id) === id)) return send(res, 404, { error: 'Usuário não encontrado.' });
      const removedUser = list.find(x => String(x.id) === id);
      saveUsers(list.filter(x => String(x.id) !== id));
      logEvent('warn', 'sistema', 'Usuário excluído',
        'Usuário ' + (removedUser ? removedUser.name + ' (@' + removedUser.username + ')' : id) + ' excluído.', currentUser);
      return send(res, 200, { ok: true, users: usersAll().map(publicUser) });
    }
    // E-mail SMTP (configuração só do administrador; envio para quem está logado)
    if (p === '/api/email/config' && req.method === 'POST') {
      if (!adminOnly()) return denyAdmin();
      const cur = emailConfig();
      const host = String(body.host || '').trim().slice(0, 200);
      const port = Math.min(65535, Math.max(1, parseInt(body.port, 10) || 587));
      const from = String(body.from || '').trim().slice(0, 200);
      if (host && !/^[a-zA-Z0-9.-]+$/.test(host)) return send(res, 400, { error: 'Servidor SMTP inválido (ex.: smtp.gmail.com).' });
      if (from && !validEmail(from)) return send(res, 400, { error: 'E-mail remetente inválido.' });
      const next = { host, port, secure: !!body.secure,
        user: String(body.user || '').trim().slice(0, 200),
        password: cur.password, from,
        fromName: String(body.fromName || '').trim().slice(0, 100) };
      if (body.clearPassword) next.password = '';
      else if (typeof body.password === 'string' && body.password) next.password = body.password.slice(0, 300);
      kvSet('emailConfig', next);
      logEvent('ok', 'sistema', 'E-mail configurado',
        'Configuração de SMTP salva' + (next.host ? ' (' + next.host + ':' + next.port + ')' : '') + ' (senha não registrada).', currentUser);
      return send(res, 200, { ok: true, email: emailPublic() });
    }
    if (p === '/api/email/test' && req.method === 'POST') {
      if (!adminOnly()) return denyAdmin();
      const to = String(body.to || emailConfig().from || '').trim();
      try {
        await smtpSend({ to, subject: 'Teste de e-mail — ' + DEFAULT_COMPANY_NAME,
          body: 'Olá!\n\nEste é um e-mail de teste do sistema ' + DEFAULT_COMPANY_NAME + '. Se você recebeu, o envio por SMTP está funcionando.\n\nCriado por Rivaldo Landim' });
        logEvent('ok', 'sistema', 'E-mail de teste enviado', 'Teste de SMTP enviado para ' + to + '.', currentUser);
        return send(res, 200, { ok: true, email: emailPublic() });
      } catch (e) {
        logEvent('error', 'erro', 'E-mail de teste falhou', e.message, currentUser);
        return send(res, e.status || 502, { error: e.message });
      }
    }
    if (p === '/api/email/send' && req.method === 'POST') {
      try {
        await smtpSend({ to: String(body.to || '').trim(),
          subject: String(body.subject || '').slice(0, 300),
          body: String(body.body || '').slice(0, 20000) });
        logEvent('ok', 'sistema', 'E-mail enviado', 'E-mail enviado para ' + String(body.to || '').trim() + '.', currentUser);
        return send(res, 200, { ok: true });
      } catch (e) {
        logEvent('error', 'erro', 'Envio de e-mail falhou', e.message, currentUser);
        return send(res, e.status || 502, { error: e.message });
      }
    }
    if (p === '/api/qr.svg' && req.method === 'GET') {
      // QR Code gerado aqui dentro (sem serviço externo): baixar o APK, links etc.
      const text = String(url.searchParams.get('text') || '').slice(0, 600);
      if (!text) return send(res, 400, 'Faltou o texto do QR Code.', 'text/plain; charset=utf-8');
      const svg = portalQrSvg(text, 'QR Code para baixar o aplicativo Pio-Bancada');
      if (!svg) return send(res, 500, 'QR Code indisponível neste servidor.', 'text/plain; charset=utf-8');
      return send(res, 200, svg, 'image/svg+xml; charset=utf-8');
    }
    if (p === '/api/clima' && req.method === 'GET') {
      // Clima do topo com cache no servidor: guarda a última leitura boa
      // (Open-Meteo, gratuito, sem chave) e devolve ela mesmo se a API
      // falhar, para a temperatura não sumir virando "--°" no celular.
      const lat = parseFloat(url.searchParams.get('lat'));
      const lon = parseFloat(url.searchParams.get('lon'));
      if (!isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180)
        return send(res, 400, { ok: false, error: 'Cidade inválida.' });
      const key = lat.toFixed(3) + ',' + lon.toFixed(3);
      const cached = kvGet('climaCache');
      const hit = cached && cached.key === key && cached.data && isFinite(+cached.data.temp) ? cached : null;
      const fresh = hit && (Date.now() - (hit.at || 0) < 30 * 60 * 1000);
      if (fresh) return send(res, 200, { ok: true, cached: true, at: hit.at, data: hit.data });
      // Respiro após falha: não martela a API a cada abertura de tela.
      if (hit && hit.lastTry && (Date.now() - hit.lastTry < 5 * 60 * 1000))
        return send(res, 200, { ok: true, cached: true, stale: true, at: hit.at, data: hit.data });
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 9000);
        const r = await fetch('https://api.open-meteo.com/v1/forecast?latitude=' + encodeURIComponent(lat)
          + '&longitude=' + encodeURIComponent(lon)
          + '&current=temperature_2m,weather_code,is_day,wind_speed_10m,relative_humidity_2m'
          + '&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=1',
          { signal: ctrl.signal, headers: { 'User-Agent': 'Pio-Bancada/3.0 (clima)' } });
        clearTimeout(timer);
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const j = await r.json();
        const cur = j.current || {};
        if (!isFinite(+cur.temperature_2m)) throw new Error('temperatura inválida');
        const data = { temp: +cur.temperature_2m, code: cur.weather_code, isDay: cur.is_day,
          wind: cur.wind_speed_10m != null ? +cur.wind_speed_10m : null,
          humidity: cur.relative_humidity_2m != null ? +cur.relative_humidity_2m : null,
          min: j.daily && j.daily.temperature_2m_min ? j.daily.temperature_2m_min[0] : null,
          max: j.daily && j.daily.temperature_2m_max ? j.daily.temperature_2m_max[0] : null,
          precipProb: j.daily && j.daily.precipitation_probability_max ? j.daily.precipitation_probability_max[0] : null };
        const at = Date.now();
        kvSet('climaCache', { key, at, lastTry: at, data });
        return send(res, 200, { ok: true, cached: false, at, data });
      } catch (e) {
        if (hit) {
          kvSet('climaCache', Object.assign({}, hit, { lastTry: Date.now() }));
          return send(res, 200, { ok: true, cached: true, stale: true, at: hit.at, data: hit.data });
        }
        return send(res, 200, { ok: false, error: 'Clima indisponível no momento (sem internet?).' });
      }
    }
    if (p === '/api/noticias' && req.method === 'GET') {
      // Notícias de tecnologia por RSS público e gratuito (sem chave):
      // computadores, placas de vídeo/hardware e jogos. Cache de 30 min no
      // servidor; sem internet, devolve o último cache guardado.
      const cached = kvGet('noticiasCache');
      const fresh = cached && cached.at && (Date.now() - cached.at < 30 * 60 * 1000) && Array.isArray(cached.items) && cached.items.length;
      if (fresh && !url.searchParams.get('refresh'))
        return send(res, 200, { ok: true, cached: true, at: cached.at, items: cached.items });
      const FEEDS = [
        ['Adrenaline', 'https://www.adrenaline.com.br/feed/'],
        ['Hardware.com.br', 'https://www.hardware.com.br/feed/'],
        ['Canaltech', 'https://canaltech.com.br/rss/'],
        ['IGN Brasil', 'https://br.ign.com/feed.xml']
      ];
      const decode = t => String(t || '')
        .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(+n))
        .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
        .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
        .replace(/\s+/g, ' ').trim();
      const pick = (xml, tag) => {
        const m = xml.match(new RegExp('<' + tag + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + tag + '>', 'i'));
        return m ? decode(m[1]) : '';
      };
      const categoria = titulo => {
        const t = titulo.toLowerCase();
        if (/placa de v[ií]deo|gpu|geforce|radeon|rtx|gtx|rx \d|nvidia|amd/.test(t)) return 'gpu';
        if (/notebook|computador|mini pc|pc gamer|processador|cpu|intel|ryzen|placa-m[ãa]e|ssd|mem[óo]ria|monitor|teclado|mouse|overclock/.test(t)) return 'hardware';
        if (/\bjogos?\b|\bgames?\b|playstation|xbox|nintendo|steam|ps5|ps4|gta|fortnite|minecraft/.test(t)) return 'jogos';
        return 'tecnologia';
      };
      const items = [];
      await Promise.all(FEEDS.map(async ([fonte, feedUrl]) => {
        try {
          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), 9000);
          const r = await fetch(feedUrl, { signal: ctrl.signal, headers: { 'User-Agent': 'Pio-Bancada/3.0 (leitor RSS)' } });
          clearTimeout(timer);
          if (!r.ok) return;
          const xml = await r.text();
          const blocks = xml.split(/<item[\s>]/i).slice(1, 16);
          for (const block of blocks) {
            const title = pick(block, 'title');
            const link = pick(block, 'link');
            if (!title || !/^https?:\/\//.test(link)) continue;
            const dateRaw = pick(block, 'pubDate') || pick(block, 'dc:date');
            const at = dateRaw ? Date.parse(dateRaw) : NaN;
            items.push({ title: title.slice(0, 220), link: link.slice(0, 600), fonte,
              categoria: categoria(title), at: Number.isFinite(at) ? at : 0 });
          }
        } catch (e) { /* fonte fora do ar: as outras seguem */ }
      }));
      const seen = new Set();
      const list = items
        .sort((a, b) => b.at - a.at)
        .filter(i => { const k = i.title.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; })
        .slice(0, 14);
      if (list.length) {
        kvSet('noticiasCache', { at: Date.now(), items: list });
        return send(res, 200, { ok: true, cached: false, at: Date.now(), items: list });
      }
      if (cached && Array.isArray(cached.items) && cached.items.length)
        return send(res, 200, { ok: true, cached: true, stale: true, at: cached.at, items: cached.items });
      return send(res, 200, { ok: false, items: [], error: 'Notícias indisponíveis no momento (sem internet?).' });
    }
    const mpMatch = p.match(/^\/api\/model-photo\/(bios|boardviews)\/(\d+)$/);
    if (mpMatch && req.method === 'GET') {
      const rec = colGet(mpMatch[1], parseInt(mpMatch[2], 10));
      const file = rec && modelPhotoFile(mpMatch[1], rec.id);
      const m = !file && rec && String(rec.modelPhoto || '').match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
      if (!file && !m) return send(res, 404, { error: 'Sem foto do modelo neste registro.' });
      const buf = file ? fs.readFileSync(file) : Buffer.from(m[2], 'base64');
      const type = file ? (rec.modelPhotoType || 'image/jpeg') : m[1];
      const etag = '"' + (rec.modelPhotoHash || crypto.createHash('sha1').update(buf).digest('hex')) + '"';
      if (req.headers['if-none-match'] === etag) {
        res.writeHead(304, { ETag: etag, 'Cache-Control': 'private, max-age=604800' });
        return res.end();
      }
      res.writeHead(200, { 'Content-Type': type, 'Content-Length': buf.length, ETag: etag,
        'Cache-Control': 'private, max-age=604800' });
      return res.end(buf);
    }
    if (p === '/api/all') {
      const out = { settings: ensureWarrantyTerms(), lastBackup: kvGet('lastBackup'), ia: iaPublic(), mp: mpPublic(), telegram: telegramPublic(), cloudSync: cloudSyncPublic(), email: emailPublic(), demo: demoCounts(), currentUser, users: adminOnly() ? usersAll().map(publicUser) : [] };
      for (const c of COLLECTIONS) out[c] = c === 'orders' ? colAll(c).map(o => stripSupportSecrets(o)) : (c === 'bios' || c === 'boardviews') ? colAll(c).map(publicModelRecord) : colAll(c);
      return send(res, 200, out);
    }
    if (p === '/api/logs' && req.method === 'GET') {
      if (!adminOnly()) return denyAdmin();
      const all = Array.isArray(kvGet('systemLogs')) ? kvGet('systemLogs') : [];
      const limit = Math.min(1000, Math.max(1, parseInt(url.searchParams.get('limit'), 10) || 500));
      return send(res, 200, { ok: true, total: all.length, max: LOG_MAX, items: all.slice(-limit).reverse() });
    }
    if (p === '/api/logs/clear' && req.method === 'POST') {
      if (!adminOnly()) return denyAdmin();
      kvSet('systemLogs', []);
      logEvent('warn', 'sistema', 'Logs limpos', 'O histórico de logs foi apagado pelo administrador.', currentUser);
      return send(res, 200, { ok: true });
    }
    if (p === '/api/settings' && req.method === 'POST') { if (!adminOnly()) return denyAdmin(); const st = sanitizeSettings(body); kvSet('settings', st); kvSet('settingsUpdatedAt', new Date().toISOString()); markCloudDirty(); logEvent('info', 'sistema', 'Configurações salvas', 'Configurações do sistema atualizadas (aparência, emitente, temas etc.).', currentUser); return send(res, 200, { ok: true }); }
    if (p === '/api/cloud-sync/config' && req.method === 'POST') { if (!adminOnly()) return denyAdmin();
      const cur = cloudSyncConfig();
      const next = Object.assign({}, cur, {
        url: String(body.url || cur.url).trim().slice(0, 300) || CLOUD_SYNC_DEFAULT_URL,
        auto: !!body.auto, autoVersion: 2,
        intervalMin: Math.min(1440, Math.max(1, parseInt(body.intervalMin, 10) || cur.intervalMin)),
        fallbackUrl: typeof body.fallbackUrl === 'string' ? body.fallbackUrl.trim().slice(0, 300) : cur.fallbackUrl
      });
      try { next.url = normalizeCloudSyncUrl(next.url); } catch (e) { return send(res, 400, { error: 'Endereço da nuvem inválido (ex.: http://SEU-SERVIDOR).' }); }
      if (body.clearToken) next.token = '';
      else if (typeof body.token === 'string' && body.token.trim()) next.token = body.token.trim().slice(0, 300);
      kvSet('cloudSyncConfig', next);
      scheduleCloudSyncSoon(3000, 'configuracao');
      logEvent('info', 'sync', 'Sincronização local ↔ nuvem configurada',
        'Endereço/automática da sincronização com a nuvem salvos (token não registrado).', currentUser);
      return send(res, 200, { ok: true, cloudSync: cloudSyncPublic() });
    }
    if (p === '/api/cloud-sync/generate-token' && req.method === 'POST') { if (!adminOnly()) return denyAdmin();
      const token = crypto.randomBytes(32).toString('hex');
      const cur = cloudSyncConfig();
      kvSet('cloudSyncConfig', Object.assign({}, cur, { tokenHash: cloudTokenHash(token), token: '' }));
      logEvent('warn', 'sync', 'Token de sincronização gerado',
        'Um token novo de sincronização local ↔ nuvem foi gerado (valor não registrado; o anterior deixou de valer).', currentUser);
      return send(res, 200, { ok: true, token, cloudSync: cloudSyncPublic() });
    }
    if (p === '/api/cloud-sync/status' && req.method === 'GET') {
      return send(res, 200, { ok: true, cloudSync: cloudSyncPublic() });
    }
    if (p === '/api/cloud-sync/run' && req.method === 'POST') { if (!adminOnly()) return denyAdmin();
      try { return send(res, 200, await runCloudSync('manual')); }
      catch (e) { return send(res, e.status || 502, { error: e.message, cloudSync: cloudSyncPublic() }); }
    }
    if (p === '/api/ia/config' && req.method === 'POST') { if (!adminOnly()) return denyAdmin();
      const cur = iaConfig();
      const next = { apiKey: cur.apiKey || '', model: String(body.model || cur.model || IA_DEFAULT_MODEL).trim().slice(0, 80) || IA_DEFAULT_MODEL };
      if (body.clearKey) next.apiKey = '';
      else if (typeof body.apiKey === 'string' && body.apiKey.trim()) next.apiKey = body.apiKey.trim().slice(0, 200);
      kvSet('iaConfig', next);
      logEvent('info', 'sistema', 'IA configurada',
        'Configuração da IA salva (modelo ' + next.model + (body.clearKey ? ', chave removida' : (body.apiKey ? ', chave atualizada' : '')) + '; valor não registrado).', currentUser);
      return send(res, 200, { ok: true, ia: iaPublic() });
    }
    if (p === '/api/ia/test' && req.method === 'POST') { if (!adminOnly()) return denyAdmin();
      try {
        const text = await callGemini('Responda apenas: OK', 'Teste de conexão. Responda apenas: OK', { maxTokens: 16, timeoutMs: 10000 });
        return send(res, 200, { ok: true, model: iaPublic().model, reply: text.slice(0, 80) });
      } catch (e) { return send(res, e.status || 502, { error: e.message }); }
    }
    if (p === '/api/ia' && req.method === 'POST') {
      const task = String(body.task || 'corrigir');
      const text = String(body.text || '').trim();
      if (!IA_PROMPTS[task]) return send(res, 400, { error: 'Tarefa de IA desconhecida.' });
      if (!text) return send(res, 400, { error: 'Escreva o texto primeiro e depois toque no botão de IA.' });
      const limit = task === 'relatorio' ? 12000 : 6000;
      if (text.length > limit) return send(res, 400, { error: `Texto muito longo para a IA (máximo de ${limit.toLocaleString('pt-BR')} caracteres).` });
      const context = String(body.context || '').trim().slice(0, 300);
      try {
        const result = await callGemini(IA_PROMPTS[task], (context ? 'Contexto: ' + context + '\n\nTexto:\n' : '') + text,
          task === 'relatorio' ? { maxTokens: 4096, temperature: 0.2 } : { maxTokens: 1536 });
        return send(res, 200, { ok: true, result });
      } catch (e) { return send(res, e.status || 502, { error: e.message }); }
    }
    if (p === '/api/mp/config' && req.method === 'POST') { if (!adminOnly()) return denyAdmin();
      const cur = mpConfig();
      const next = { accessToken: cur.accessToken || '' };
      if (body.clearToken) next.accessToken = '';
      else if (typeof body.accessToken === 'string' && body.accessToken.trim()) next.accessToken = body.accessToken.trim().slice(0, 300);
      kvSet('mpConfig', next);
      logEvent('info', 'sistema', 'Mercado Pago configurado',
        body.clearToken ? 'Access Token removido; Pix volta a ser manual.' : 'Access Token salvo dentro do sistema (valor não registrado).', currentUser);
      return send(res, 200, { ok: true, mp: mpPublic() });
    }
    if (p === '/api/mp/test' && req.method === 'POST') { if (!adminOnly()) return denyAdmin();
      try {
        const me = await mpFetch('/users/me');
        return send(res, 200, { ok: true, nickname: me.nickname || '', email: me.email || '', site: me.site_id || '' });
      } catch (e) { return send(res, e.status || 502, { error: e.message }); }
    }
    if ((p === '/api/mp/pix' || p === '/api/mp/link' || p === '/api/mp/check') && req.method === 'POST') {
      if (!hasPermission(currentUser, 'ordens')) return send(res, 403, { error: 'Sem permissão para ordens de serviço.' });
      const order = colGet('orders', parseInt(body.orderId, 10));
      if (!order) return send(res, 404, { error: 'OS não encontrada.' });
      const proto = String(req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim();
      const host = String(req.headers.host || '').replace(/[^A-Za-z0-9.:-]/g, '');
      const notificationUrl = host && !/^(127\.|localhost)/.test(host) ? proto + '://' + host + '/api/mp/webhook' : '';
      try {
        if (p === '/api/mp/pix') return send(res, 200, { ok: true, payment: await mpCreatePix(order, body.amountCents, notificationUrl) });
        if (p === '/api/mp/link') return send(res, 200, { ok: true, payment: await mpCreateLink(order, body.amountCents, notificationUrl) });
        const results = await mpCheckOrder(order);
        const fresh = colGet('orders', order.id);
        return send(res, 200, { ok: true, results, approved: results.some(r => r.applied || r.duplicate),
          faltaCents: mpOrderAmount(fresh, 0).falta });
      } catch (e) { return send(res, e.status || 502, { error: e.message }); }
    }
    if (p === '/api/mp/fechamento' && req.method === 'GET') {
      if (!hasPermission(currentUser, 'financeiro') && !adminOnly()) return send(res, 403, { error: 'Sem permissão para o financeiro.' });
      try { return send(res, 200, { ok: true, fechamento: await mpFechamento(url.searchParams.get('date') || '') }); }
      catch (e) { return send(res, e.status || 502, { error: e.message }); }
    }
    if (p === '/api/ia/placa' && req.method === 'POST') {
      // IA lê foto da placa e sugere defeito (Gemini já configurado).
      // A foto não é guardada no servidor: só vai para a análise e volta o texto.
      const image = String(body.image || '');
      const mImg = image.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
      if (!mImg) return send(res, 400, { error: 'Envie uma foto da placa (JPG, PNG ou WebP).' });
      if (image.length > 6000000) return send(res, 400, { error: 'Foto muito grande. Tire outra foto ou reduza o tamanho.' });
      const context = String(body.context || '').trim().slice(0, 300);
      const prompt = 'Você é um técnico de eletrônica de bancada experiente em placas de notebook e PC. Analise a foto da placa enviada e responda em português brasileiro, de forma prática e honesta, exatamente nestas seções: ## O que vejo na foto (componentes/áreas visíveis e estado geral); ## Sinais de defeito (oxidação, componente queimado/estufado, trilha rompida, solda fria, líquido, faltando peça — só o que dá para ver); ## Defeitos prováveis (do mais para o menos provável, com o porquê); ## Testes sugeridos na bancada (medições e conferências seguras, na ordem); ## Cuidado (o que NÃO fazer). Se a foto estiver borrada, escura ou não der para concluir, diga isso claramente. Nunca afirme certeza: é uma sugestão para o técnico conferir com medição. Não invente modelo nem valores de componente que não dá para ler na foto.';
      try {
        const result = await callGemini(prompt,
          (context ? 'Contexto da OS: ' + context + '\n\n' : '') + 'Analise a foto da placa anexada.',
          { contents: [{ role: 'user', parts: [
              { text: (context ? 'Contexto da OS: ' + context + '\n\n' : '') + 'Analise a foto da placa anexada.' },
              { inlineData: { mimeType: 'image/' + mImg[1], data: mImg[2] } }
            ] }], maxTokens: 2048, temperature: 0.3 });
        logEvent('info', 'sistema', 'IA analisou foto de placa', 'Foto de placa analisada pela IA (foto não guardada no servidor).', currentUser);
        return send(res, 200, { ok: true, result });
      } catch (e) { return send(res, e.status || 502, { error: e.message }); }
    }

    if (p === '/api/ia/etiqueta' && req.method === 'POST') {
      // IA lê foto da etiqueta do equipamento e devolve campos estruturados
      // para a tela revisar antes de salvar. Foto não fica guardada.
      const image = String(body.image || '');
      const mImg = image.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
      if (!mImg) return send(res, 400, { error: 'Envie uma foto da etiqueta (JPG, PNG ou WebP).' });
      if (image.length > 8000000) return send(res, 400, { error: 'Foto muito grande. Tire outra foto ou reduza o tamanho.' });
      const prompt = 'Você lê etiquetas de equipamentos de informática (notebook, PC, impressora, monitor, celular, fonte, placa etc.) para uma assistência técnica brasileira. Transcreva SOMENTE o que está legível na foto da etiqueta — nunca invente nem complete código borrado. Diferencie: número de série (S/N, Serial, Service Tag, Express Service Code) de patrimônio/inventário (Patrimônio, Asset Tag, Inventário, código de barras interno da empresa) e de MAC/IMEI (esses vão em extra). Modelo é o código exato da etiqueta (ex.: NP300E5M-KFABR, Inspiron 15 3520), sem repetir a marca dentro dele. Em cpu coloque só o modelo do processador (ex.: Intel Core i5-1135G7, AMD Ryzen 5 5500U) e em memory só a quantidade/tipo da memória RAM (ex.: 8 GB DDR4, 16 GB) — eles imprimem na OS. Em specs junte, separados por " · ", só o que estiver na etiqueta: processador, memória RAM, armazenamento, tela, placa de vídeo, bateria, voltagem/amperagem da fonte, sistema operacional de fábrica. Em accessories só o que a etiqueta indicar que acompanha (ex.: fonte/carregador com voltagem). Em extra coloque outros dados úteis legíveis (MAC, IMEI, data de fabricação, país, código da placa-mãe, garantia). Se algo estiver ilegível ou cortado, deixe vazio e avise em warnings. Responda SOMENTE com JSON válido, sem comentários e sem cercas de código, exatamente neste formato: {"equipment":"tipo em português, ex.: Notebook","brand":"marca","model":"modelo exato","serial":"nº de série","assetTag":"patrimônio","cpu":"modelo do processador","memory":"quantidade de memória RAM","specs":"","accessories":"","extra":"","confidence":"alta|media|baixa","warnings":"avisos curtos ou vazio"}';
      try {
        const result = await callGemini(prompt, 'Leia a etiqueta do equipamento na foto anexada e devolva o JSON.',
          { contents: [{ role: 'user', parts: [
              { text: 'Leia a etiqueta do equipamento na foto anexada e devolva o JSON.' },
              { inlineData: { mimeType: 'image/' + mImg[1], data: mImg[2] } }
            ] }], maxTokens: 1024, temperature: 0.1 });
        let parsed = null;
        try { parsed = JSON.parse(String(result).replace(/```(?:json)?/gi, '').trim()); } catch (e) {}
        if (!parsed || typeof parsed !== 'object') {
          const mJson = String(result).match(/\{[\s\S]*\}/);
          if (mJson) { try { parsed = JSON.parse(mJson[0]); } catch (e) {} }
        }
        if (!parsed || typeof parsed !== 'object') return send(res, 502, { error: 'A IA não conseguiu ler a etiqueta. Tire uma foto mais perto, sem reflexo, e tente de novo.' });
        const clean = (v, max) => String(v == null ? '' : v).trim().slice(0, max);
        const fields = {
          equipment: clean(parsed.equipment, 60), brand: clean(parsed.brand, 60),
          model: clean(parsed.model, 120), serial: clean(parsed.serial, 80),
          assetTag: clean(parsed.assetTag, 80), cpu: clean(parsed.cpu, 120), memory: clean(parsed.memory, 60), specs: clean(parsed.specs, 500),
          accessories: clean(parsed.accessories, 200), extra: clean(parsed.extra, 500),
          confidence: ['alta', 'media', 'baixa'].includes(clean(parsed.confidence, 10).toLowerCase()) ? clean(parsed.confidence, 10).toLowerCase() : '',
          warnings: clean(parsed.warnings, 300)
        };
        logEvent('info', 'sistema', 'IA leu etiqueta de equipamento', 'Etiqueta lida pela IA (foto não guardada no servidor).', currentUser);
        return send(res, 200, { ok: true, fields });
      } catch (e) { return send(res, e.status || 502, { error: e.message }); }
    }
    if (p === '/api/ia/chat' && req.method === 'POST') {
      // Assistente de IA (chatbot): histórico vem da tela, a chave fica aqui.
      const raw = Array.isArray(body.messages) ? body.messages : [];
      const msgs = raw
        .filter(m => m && (m.role === 'user' || m.role === 'assistant') && String(m.text || '').trim())
        .map(m => ({ role: m.role, text: String(m.text).trim().slice(0, 4000) }))
        .slice(-20);
      if (!msgs.length || msgs[msgs.length - 1].role !== 'user')
        return send(res, 400, { error: 'Escreva sua mensagem para o assistente.' });
      // Limite total do histórico enviado (descarta as mensagens mais antigas).
      let total = msgs.reduce((s, m) => s + m.text.length, 0);
      while (msgs.length > 1 && total > 24000) total -= msgs.shift().text.length;
      const contents = msgs.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.text }] }));
      try {
        const result = await callGemini(iaChatSystemPrompt(), msgs[msgs.length - 1].text,
          { contents, maxTokens: 1024, temperature: 0.6 });
        return send(res, 200, { ok: true, result, model: iaPublic().model });
      } catch (e) { return send(res, e.status || 502, { error: e.message }); }
    }
    if (p === '/api/foto-modelo' && req.method === 'GET') {
      const q = String(url.searchParams.get('q') || '').trim().slice(0, 120);
      const equipment = String(url.searchParams.get('equipment') || '').trim().slice(0, 80);
      const brandModel = String(url.searchParams.get('brandModel') || '').trim().slice(0, 80);
      if ((q || [equipment, brandModel].filter(Boolean).join(' ')).length < 3) return send(res, 400, { error: 'Digite o equipamento/modelo primeiro (ex.: Notebook Dell Inspiron 15 3520).' });
      try { return send(res, 200, { ok: true, photos: await searchModelPhotos(q, equipment, brandModel) }); }
      catch (e) { return send(res, 502, { error: 'Não consegui buscar fotos agora. Confira a internet e tente de novo, ou envie uma foto manualmente.' }); }
    }
    if (p === '/api/foto-modelo/baixar' && req.method === 'POST') {
      try { return send(res, 200, { ok: true, imageUrl: await downloadModelPhoto(String(body.url || '')) }); }
      catch (e) { return send(res, e.status || 502, { error: e.message }); }
    }
    if (p === '/api/demo/load' && req.method === 'POST') { if (!adminOnly()) return denyAdmin(); writeBackup('antes-demonstracao'); const counts = loadDemoData(); logEvent('info', 'sistema', 'Demonstração carregada', 'Base de demonstração carregada.', currentUser); return send(res, 200, { ok: true, counts, demo: demoCounts() }); }
    if (p === '/api/demo/clear' && req.method === 'POST') { if (!adminOnly()) return denyAdmin(); writeBackup('antes-excluir-demonstracao'); const counts = clearDemoData(true); logEvent('warn', 'sistema', 'Demonstração excluída', 'Registros de demonstração excluídos; dados reais preservados.', currentUser); return send(res, 200, { ok: true, counts, demo: demoCounts() }); }
    if (p === '/api/financeiro/zerar' && req.method === 'POST') {
      if (!adminOnly()) return denyAdmin();
      if (String(body.confirm || '').trim().toUpperCase() !== 'ZERAR') return send(res, 400, { error: 'Confirmação inválida: digite ZERAR.' });
      const removed = colCount('finance');
      const backupFile = writeBackup('antes-zerar-financeiro', { user: currentUser });
      colClear('finance');
      logEvent('warn', 'sistema', 'Financeiro zerado',
        removed + ' lançamento(s) financeiro(s) apagado(s) pelo administrador; OS, clientes, estoque e vendas preservados. Backup prévio: ' + backupFile, currentUser);
      return send(res, 200, { ok: true, removed, backupFile });
    }
    if (p === '/api/backup' && req.method === 'POST') { if (!adminOnly()) return denyAdmin(); return send(res, 200, { ok: true, file: writeBackup('manual', { user: currentUser }) }); }
    if (p === '/api/backup/export') { if (!adminOnly()) return denyAdmin();
      logEvent('ok', 'backup', 'Backup baixado', 'Backup completo (JSON) baixado pelo administrador.', currentUser);
      res.setHeader('Content-Disposition', 'attachment; filename="backup-landim.json"');
      return send(res, 200, JSON.stringify(exportData({ full: url.searchParams.get('full') === '1' }), null, 1));
    }
    if (p === '/api/backup/list') { if (!adminOnly()) return denyAdmin();
      const files = fs.readdirSync(path.join(DATA_DIR, 'backups')).filter(f => f.endsWith('.json')).sort().reverse()
        .map(f => ({ file: f, size: fs.statSync(path.join(DATA_DIR, 'backups', f)).size }));
      return send(res, 200, { files, lastBackup: kvGet('lastBackup') });
    }
    if (p === '/api/backup/download') { if (!adminOnly()) return denyAdmin();
      const f = path.basename(url.searchParams.get('file') || '');
      const full = path.join(DATA_DIR, 'backups', f);
      if (!fs.existsSync(full)) return send(res, 404, { error: 'Backup não encontrado.' });
      res.setHeader('Content-Disposition', `attachment; filename="${f}"`);
      return send(res, 200, fs.readFileSync(full), 'application/json');
    }
    if (p === '/api/backup/restore' && req.method === 'POST') { if (!adminOnly()) return denyAdmin();
      const f = path.basename(body.file || '');
      const full = path.join(DATA_DIR, 'backups', f);
      if (!fs.existsSync(full)) return send(res, 404, { error: 'Backup não encontrado.' });
      writeBackup('antes-restauracao');
      const counts = importData(JSON.parse(fs.readFileSync(full, 'utf8')), true); markCloudDirty();
      logEvent('warn', 'backup', 'Backup restaurado', 'Backup restaurado do arquivo ' + f + ' (backup de segurança criado antes).', currentUser);
      return send(res, 200, { ok: true, counts });
    }
    if (p === '/api/import' && req.method === 'POST') { if (!adminOnly()) return denyAdmin();
      if (!body.data) return send(res, 400, { error: 'Arquivo inválido.' });
      writeBackup('antes-importacao');
      const counts = importData(body.data, body.replace !== false); markCloudDirty();
      logEvent('warn', 'backup', 'Dados importados', 'Importação de dados concluída (backup de segurança criado antes).', currentUser);
      return send(res, 200, { ok: true, counts });
    }
    if (p === '/api/bios/file' && req.method === 'POST') { if (!hasPermission(currentUser, 'bios')) return send(res, 403, { error: 'Sem permissão para o Banco de BIOS.' });
      const id = parseInt(url.searchParams.get('id'), 10);
      const rec = colGet('bios', id);
      if (!rec) return send(res, 404, { error: 'BIOS não encontrada. Salve o cadastro primeiro.' });
      let fileName = '';
      try { fileName = decodeURIComponent(req.headers['x-file-name'] || ''); } catch (e) { fileName = ''; }
      const ext = biosExt(fileName);
      if (!ext) return send(res, 400, { error: 'Envie um arquivo de BIOS .bin ou .rom (também aceito: .hex, .fd, .cap).' });
      const buf = await readRawBody(req, 64 * 1024 * 1024);
      if (!buf.length) return send(res, 400, { error: 'O arquivo enviado está vazio.' });
      const old = biosFileOnDisk(id); if (old) fs.unlinkSync(old);
      fs.writeFileSync(path.join(BIOS_DIR, id + ext), buf);
      const saved = colPut('bios', Object.assign({}, rec, {
        fileName: biosSafeName(fileName, id), sizeBytes: buf.length,
        sha256: crypto.createHash('sha256').update(buf).digest('hex'),
        updatedAt: new Date().toISOString()
      }));
      markCloudDirty();
      logEvent('ok', 'sistema', 'Arquivo de BIOS enviado',
        'BIOS #' + id + ' · ' + saved.fileName + ' (' + Math.round(buf.length / 1024) + ' KB) guardada no banco.', currentUser);
      return send(res, 200, { ok: true, bios: saved });
    }
    if (p === '/api/bios/file' && req.method === 'GET') {
      const id = parseInt(url.searchParams.get('id'), 10);
      const rec = colGet('bios', id);
      const f = rec && biosFileOnDisk(id);
      if (!f) return send(res, 404, { error: 'Arquivo desta BIOS não encontrado. Envie o arquivo de novo no cadastro.' });
      res.setHeader('Content-Disposition', `attachment; filename="${biosSafeName(rec.fileName, id)}"`);
      return send(res, 200, fs.readFileSync(f), 'application/octet-stream');
    }
    if (p === '/api/bios/path' && req.method === 'GET') {
      // Só na versão local (PC): caminho do arquivo para abrir no gravador CH341A.
      if (process.env.LOCAL_MODE !== '1') return send(res, 403, { error: 'Disponível só no programa local do PC.' });
      const id = parseInt(url.searchParams.get('id'), 10);
      const f = biosFileOnDisk(id);
      if (!f) return send(res, 404, { error: 'Arquivo desta BIOS não encontrado neste computador.' });
      return send(res, 200, { ok: true, path: f });
    }
    if (p === '/api/boardviews/file' && req.method === 'POST') { if (!hasPermission(currentUser, 'boardviews')) return send(res, 403, { error: 'Sem permissão para Boardviews.' });
      const id = parseInt(url.searchParams.get('id'), 10);
      const rec = colGet('boardviews', id);
      if (!rec) return send(res, 404, { error: 'Boardview não encontrado. Salve o cadastro primeiro.' });
      let fileName = '';
      try { fileName = decodeURIComponent(req.headers['x-file-name'] || ''); } catch (e) { fileName = ''; }
      const ext = boardviewExt(fileName);
      if (!ext) return send(res, 400, { error: 'Envie um arquivo de boardview .brd, .bv, .pdf, imagem ou .zip.' });
      const buf = await readRawBody(req, 64 * 1024 * 1024);
      if (!buf.length) return send(res, 400, { error: 'O arquivo enviado está vazio.' });
      const old = boardviewFileOnDisk(id); if (old) fs.unlinkSync(old);
      fs.writeFileSync(path.join(BOARDVIEW_DIR, id + ext), buf);
      const saved = colPut('boardviews', Object.assign({}, rec, {
        fileName: boardviewSafeName(fileName, id), sizeBytes: buf.length,
        sha256: crypto.createHash('sha256').update(buf).digest('hex'),
        updatedAt: new Date().toISOString()
      }));
      markCloudDirty();
      logEvent('ok', 'sistema', 'Arquivo de boardview enviado',
        'Boardview #' + id + ' · ' + saved.fileName + ' (' + Math.round(buf.length / 1024) + ' KB) guardado no banco.', currentUser);
      return send(res, 200, { ok: true, boardview: saved });
    }
    if (p === '/api/boardviews/file' && req.method === 'GET') {
      const id = parseInt(url.searchParams.get('id'), 10);
      const rec = colGet('boardviews', id);
      const f = rec && boardviewFileOnDisk(id);
      if (!f) return send(res, 404, { error: 'Arquivo deste boardview não encontrado. Envie o arquivo de novo no cadastro.' });
      res.setHeader('Content-Disposition', `attachment; filename="${boardviewSafeName(rec.fileName, id)}"`);
      return send(res, 200, fs.readFileSync(f), 'application/octet-stream');
    }
    if (p === '/api/telegram/status') return send(res, 200, { ok: true, telegram: telegramPublic() });
    if (p === '/api/telegram/config' && req.method === 'POST') { if (!adminOnly()) return denyAdmin();
      const cur = telegramConfig();
      if (body.clear) { await tgDisconnect(true); return send(res, 200, { ok: true, telegram: telegramPublic() }); }
      const apiId = String(body.apiId || cur.apiId || '').replace(/\D/g, '').slice(0, 12);
      const apiHash = (typeof body.apiHash === 'string' && body.apiHash.trim()) ? body.apiHash.trim().slice(0, 64) : (cur.apiHash || '');
      if (!apiId || !/^[a-fA-F0-9]{16,64}$/.test(apiHash)) return send(res, 400, { error: 'Confira o api_id (só números) e o api_hash (código comprido) copiados do my.telegram.org.' });
      if (String(cur.apiId || '') !== apiId || cur.apiHash !== apiHash) {
        // Credenciais novas: sessão antiga não vale mais.
        if (tgClient) { try { await tgClient.disconnect(); } catch (e) {} tgClient = null; }
        kvSet('telegramConfig', { apiId, apiHash });
        tgLogin = { state: 'idle', qrSvg: '', expiresAt: 0, error: '', needsPassword: false, passwordHint: '' };
      }
      return send(res, 200, { ok: true, telegram: telegramPublic() });
    }
    if (p === '/api/telegram/login/start' && req.method === 'POST') { if (!adminOnly()) return denyAdmin();
      try { return send(res, 200, { ok: true, telegram: await tgStartQrLogin() }); }
      catch (e) { return send(res, e.status || 502, { error: tgFriendlyError(e), telegram: telegramPublic() }); }
    }
    if (p === '/api/telegram/login/password' && req.method === 'POST') { if (!adminOnly()) return denyAdmin();
      if (!tgPasswordResolve) return send(res, 400, { error: 'O Telegram não está pedindo senha agora. Gere um novo QR Code.' });
      const resolve = tgPasswordResolve; tgPasswordResolve = null;
      tgLogin.needsPassword = false; tgLogin.state = 'waiting';
      resolve(String(body.password || ''));
      return send(res, 200, { ok: true, telegram: telegramPublic() });
    }
    if (p === '/api/telegram/login/cancel' && req.method === 'POST') { if (!adminOnly()) return denyAdmin(); return send(res, 200, { ok: true, telegram: await tgCancelLogin() }); }
    if (p === '/api/telegram/disconnect' && req.method === 'POST') { if (!adminOnly()) return denyAdmin(); const tg = await tgDisconnect(!!body.clearApi); logEvent('warn', 'sistema', 'Telegram desconectado', 'A conta do Telegram foi desconectada do sistema.', currentUser); return send(res, 200, { ok: true, telegram: tg }); }
    if (p === '/api/telegram/dialogs') { if (!hasPermission(currentUser, 'telegram')) return send(res, 403, { error: 'Sem permissão para o Telegram.' });
      try { return send(res, 200, { ok: true, dialogs: await tgDialogs() }); }
      catch (e) { return send(res, e.status || 502, { error: tgFriendlyError(e) }); }
    }
    if (p === '/api/telegram/messages') { if (!hasPermission(currentUser, 'telegram')) return send(res, 403, { error: 'Sem permissão para o Telegram.' });
      try { return send(res, 200, Object.assign({ ok: true }, await tgMessages(url.searchParams.get('dialogId'), url.searchParams.get('limit')))); }
      catch (e) { return send(res, e.status || 502, { error: tgFriendlyError(e) }); }
    }
    if (p === '/api/telegram/download-message' && req.method === 'POST') { if (!hasPermission(currentUser, 'telegram')) return send(res, 403, { error: 'Sem permissão para o Telegram.' });
      try { return send(res, 200, { ok: true, result: await tgDownloadMessage(body.dialogId, body.messageId) }); }
      catch (e) { return send(res, e.status || 502, { error: tgFriendlyError(e) }); }
    }
    if (p === '/api/telegram/download' && req.method === 'POST') { if (!hasPermission(currentUser, 'telegram')) return send(res, 403, { error: 'Sem permissão para o Telegram.' });
      if (!body.dialogId || !body.confirm) return send(res, 400, { error: 'Escolha o grupo/canal e confirme o download.' });
      try {
        const report = await tgDownloadFromDialog(body.dialogId, body.kind || 'auto', body.limit);
        logEvent('ok', 'sistema', 'Download do Telegram',
          'Download de ' + (body.kind || 'auto') + ' do Telegram concluído e organizado no banco.', currentUser);
        return send(res, 200, { ok: true, report });
      } catch (e) {
        logEvent('error', 'erro', 'Download do Telegram falhou', e.message, currentUser);
        return send(res, e.status || 502, { error: e.message });
      }
    }

    if (p === '/api/suporte/revelar' && req.method === 'POST') {
      if (!adminOnly()) return denyAdmin();
      const order = colGet('orders', parseInt(body.orderId, 10));
      const entry = order && supportEntries(order).find(e => e.id === String(body.supportId || ''));
      if (!entry) return send(res, 404, { error: 'Pedido de suporte não encontrado nesta OS.' });
      if (!entry.passwordEnc) return send(res, 200, { ok: true, password: '' });
      logEvent('warn', 'os', 'Senha de suporte revelada',
        'OS #' + order.id + ' — administrador revelou a senha temporária do suporte remoto (valor não registrado).', currentUser);
      return send(res, 200, { ok: true, password: supportDecrypt(entry.passwordEnc) });
    }
    if (p === '/api/suporte/status' && req.method === 'POST') {
      if (!hasPermission(currentUser, 'ordens')) return send(res, 403, { error: 'Sem permissão para ordens de serviço.' });
      const order = colGet('orders', parseInt(body.orderId, 10));
      if (!order) return send(res, 404, { error: 'OS não encontrada.' });
      const status = String(body.status || '');
      if (!['atendido', 'encerrado'].includes(status)) return send(res, 400, { error: 'Status de suporte inválido.' });
      let found = false;
      const entries = supportEntries(order).map(e => {
        if (e.id !== String(body.supportId || '')) return e;
        found = true;
        const next = Object.assign({}, e, { status });
        if (status === 'atendido' && !next.attendedAt) {
          next.attendedBy = logUserLabel(currentUser);
          next.attendedAt = new Date().toISOString();
        }
        if (status === 'encerrado') {
          if (!next.attendedAt) { next.attendedBy = logUserLabel(currentUser); next.attendedAt = new Date().toISOString(); }
          next.closedBy = logUserLabel(currentUser);
          next.closedAt = new Date().toISOString();
          next.passwordEnc = ''; // senha temporária some ao encerrar
        }
        return next;
      });
      if (!found) return send(res, 404, { error: 'Pedido de suporte não encontrado nesta OS.' });
      colPut('orders', Object.assign({}, order, { remoteSupport: entries, updatedAt: new Date().toISOString() }));
      logEvent(status === 'encerrado' ? 'ok' : 'info', 'os',
        status === 'encerrado' ? 'Suporte remoto encerrado' : 'Suporte remoto atendido',
        'OS #' + order.id + (status === 'encerrado' ? ' — atendimento encerrado e senha temporária apagada.' : ' — atendimento iniciado.'), currentUser);
      return send(res, 200, { ok: true });
    }
    if (p === '/api/portal/token' && req.method === 'POST') { if (!hasPermission(currentUser, 'ordens')) return send(res, 403, { error: 'Sem permissão para ordens de serviço.' });
      const order = colGet('orders', parseInt(body.orderId, 10));
      if (!order) return send(res, 404, { error: 'OS não encontrada.' });
      let changed = false;
      if (!order.portalToken || body.regenerate) {
        order.portalToken = crypto.randomBytes(24).toString('base64url');
        order.portalShortCode = newPortalShortCode(order.id);
        changed = true;
      } else if (ensurePortalShortCode(order)) changed = true;
      if (changed) colPut('orders', order);
      logEvent('info', 'os', 'Link do portal do cliente',
        'Link curto de acompanhamento da OS #' + order.id + (body.regenerate ? ' regenerado (o anterior deixou de valer)' : ' gerado/consultado') + ' (link não registrado).', currentUser);
      return send(res, 200, { ok: true, token: order.portalToken, shortCode: order.portalShortCode,
        path: '/os/' + order.portalShortCode, portalPath: '/portal/' + order.portalToken });
    }
    if (p === '/api/contracts/generate' && req.method === 'POST') {
      if (!hasPermission(currentUser, 'contratos')) return send(res, 403, { error: 'Sem permissão para contratos.' });
      const hoje = new Date().toISOString().slice(0, 10); let made = 0;
      for (const c of colAll('contracts').filter(x => x.active !== 0 && x.nextDate && x.nextDate <= hoje)) {
        colPut('finance', { kind: 'receita', scope: 'loja', description: 'Contrato: ' + (c.name || 'Manutenção mensal'), category: 'Contrato', amountCents: c.amountCents || 0, dueDate: c.nextDate, paidDate: '', paymentMethod: '', clientId: c.clientId || null, orderId: null, saleId: null, contractId: c.id, notes: 'Gerado automaticamente pelo contrato mensal.' });
        let oid = null;
        if (c.generateOrder) { const o = colPut('orders', { clientId: c.clientId || null, equipment: 'Contrato de manutenção', brandModel: c.name || '', problem: 'Manutenção mensal programada', status: 'aberta', priority: 'normal', openedDate: hoje, dueDate: c.nextDate, items: [], discountCents: 0, notes: 'Gerada pelo contrato mensal.' }); oid = o.id; }
        const d = new Date(c.nextDate + 'T12:00:00'); d.setMonth(d.getMonth() + 1);
        colPut('contracts', Object.assign({}, c, { nextDate: d.toISOString().slice(0, 10), lastGeneratedAt: new Date().toISOString(), lastOrderId: oid }));
        made++;
      }
      logEvent('ok', 'sistema', 'Contratos mensais gerados', made + ' cobrança(s)/OS de contrato gerada(s).', currentUser);
      return send(res, 200, { ok: true, made });
    }
    if (p === '/api/backup/auto' && req.method === 'POST') { if (!adminOnly()) return denyAdmin();
      const cfg = { enabled: !!body.enabled, time: /^\d{2}:\d{2}$/.test(body.time || '') ? body.time : '23:00' };
      kvSet('backupAutoConfig', cfg); return send(res, 200, { ok: true, backupAuto: cfg, lastBackup: kvGet('lastBackup') }); }
    if (p === '/api/backup/auto' && req.method === 'GET') { return send(res, 200, { ok: true, backupAuto: kvGet('backupAutoConfig') || { enabled: true, time: '23:00' }, lastBackup: kvGet('lastBackup') }); }
    const m = p.match(/^\/api\/col\/([a-z_]+)(?:\/(\d+))?$/);
    if (m && COLLECTIONS.includes(m[1])) {
      const COL_PERM = { clients: 'clientes', services: 'servicos', products: 'estoque', orders: 'ordens',
        sales: 'vendas', finance: 'financeiro', stock_moves: 'estoque', visits: 'agenda',
        reminders: 'lembretes', bios: 'bios', boardviews: 'boardviews', loans: 'emprestimos', used_items: 'feira', contracts: 'contratos', tasks: 'equipe', time_entries: 'equipe', chat_messages: 'equipe', coupons: 'vendas', returns: 'vendas', budgets: 'ordens' };
      if (!hasPermission(currentUser, COL_PERM[m[1]] || 'painel'))
        return send(res, 403, { error: 'Seu usuário não tem permissão para alterar esta área. Peça ao administrador em Configurações → Usuários.' });
      if (req.method === 'GET' && !m[2]) {
        const limit = Math.min(1000, Math.max(1, parseInt(url.searchParams.get('limit'), 10) || 200));
        const offset = Math.max(0, parseInt(url.searchParams.get('offset'), 10) || 0);
        let items = colPage(m[1], limit, offset);
        if (m[1] === 'orders') items = items.map(o => stripSupportSecrets(o));
        if (m[1] === 'bios' || m[1] === 'boardviews') items = items.map(publicModelRecord);
        return send(res, 200, { ok: true, total: colCount(m[1]), limit, offset, items });
      }
      if (req.method === 'POST' && !m[2]) {
        const currentRec = body && body.id ? colGet(m[1], parseInt(body.id, 10)) : null;
        const existed = !!currentRec;
        const prevTime = currentRec ? Date.parse(currentRec.updatedAt || '') : 0;
        const stamp = new Date(Math.max(Date.now(), (isNaN(prevTime) ? 0 : prevTime) + 1)).toISOString();
        let record = Object.assign({}, body, { updatedAt: stamp });
        if (currentRec && currentRec.syncUid) record.syncUid = currentRec.syncUid;
        else if (!existed) delete record.syncUid; // registro novo: UID único deste ambiente
        if (m[1] === 'orders') {
          // Suporte remoto é gerenciado pelo portal/servidor: a tela nunca
          // sobrescreve o histórico nem recebe a senha cifrada.
          const current = body && body.id ? colGet('orders', parseInt(body.id, 10)) : null;
          if (current && Array.isArray(current.remoteSupport)) record.remoteSupport = current.remoteSupport;
          else delete record.remoteSupport;
        }
        if (m[1] === 'bios' || m[1] === 'boardviews') {
          delete record.hasModelPhoto; // campo só de leitura da tela
          if (record.modelPhoto == null) {
            // A tela não recebe a foto embutida: editar o cadastro sem mexer
            // na foto preserva a que já está guardada no servidor.
            const current = body && body.id ? colGet(m[1], parseInt(body.id, 10)) : null;
            if (current && (current.modelPhoto || current.hasModelPhoto)) {
              record.hasModelPhoto = true; record.modelPhotoHash = current.modelPhotoHash;
              record.modelPhotoSize = current.modelPhotoSize; record.modelPhotoType = current.modelPhotoType;
              if (record.modelPhotoSource == null) record.modelPhotoSource = current.modelPhotoSource || '';
            }
            delete record.modelPhoto;
          } else if (record.modelPhoto) {
            // Foto do modelo: só imagem pequena embutida (busca confirmada ou envio manual).
            if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(record.modelPhoto) || record.modelPhoto.length > 700000)
              return send(res, 400, { error: 'Foto do modelo inválida ou muito grande. Envie uma foto menor.' });
          }
        }
        const saved = colPut(m[1], record);
        markCloudDirty();
        logEvent(existed ? 'info' : 'ok', m[1] === 'orders' ? 'os' : 'sistema',
          (m[1] === 'orders' ? (existed ? 'OS editada' : 'OS criada') : (LOG_COL_LABELS[m[1]] || m[1]) + (existed ? ' editado(a)' : ' criado(a)')),
          logDescribeRecord(m[1], saved) + (existed ? ' foi editado(a).' : ' foi criado(a).'), currentUser);
        return send(res, 200, m[1] === 'orders' ? stripSupportSecrets(saved) : (m[1] === 'bios' || m[1] === 'boardviews') ? publicModelRecord(saved) : saved);
      }
      if (req.method === 'DELETE' && m[2]) {
        const delId = parseInt(m[2], 10);
        const removed = colGet(m[1], delId);
        colDel(m[1], delId); addTombstone(m[1], delId, removed && removed.syncUid); markCloudDirty();
        if (m[1] === 'bios') { const f = biosFileOnDisk(delId); if (f) fs.unlinkSync(f); }
        if (m[1] === 'boardviews') { const f = boardviewFileOnDisk(delId); if (f) fs.unlinkSync(f); }
        if (m[1] === 'bios' || m[1] === 'boardviews') deleteModelPhoto(m[1], delId);
        logEvent('warn', m[1] === 'orders' ? 'os' : 'sistema',
          (m[1] === 'orders' ? 'OS excluída' : (LOG_COL_LABELS[m[1]] || m[1]) + ' excluído(a)'),
          logDescribeRecord(m[1], removed || { id: delId }) + ' foi excluído(a).', currentUser);
        return send(res, 200, { ok: true });
      }
    }
    return send(res, 404, { error: 'Não encontrado.' });
  } catch (e) {
    try {
      const where = req.method + ' ' + String(req.url || '').split('?')[0];
      logEvent((e && e.status && e.status < 500) ? 'warn' : 'error', 'erro', 'Erro no sistema',
        where + ': ' + String(e && e.message || e));
    } catch (e2) {}
    return send(res, (e && e.status) || 500, { error: String(e && e.message || e) });
  }
});
setInterval(() => { try {
  const cfg = kvGet('backupAutoConfig') || { enabled: true, time: '23:00' };
  if (!cfg.enabled) return;
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).reduce((a, x) => (a[x.type] = x.value, a), {});
  const today = `${parts.year}-${parts.month}-${parts.day}`;
  if (`${parts.hour}:${parts.minute}` === cfg.time && kvGet('backupAutoLastDate') !== today) { kvSet('backupAutoLastDate', today); writeBackup('automatico'); }
} catch (e) {} }, 30000);
server.listen(PORT, () => {
  console.log(`Pio-Bancada rodando na porta ${PORT} (dados em ${DATA_DIR}, banco ${db ? 'SQLite' : 'JSON'})`);
  logEvent('info', 'sistema', 'Sistema iniciado', 'Pio-Bancada iniciado na porta ' + PORT + '.');
});
