'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = c => 'R$ ' + ((c || 0) / 100).toLocaleString('pt-BR', {minimumFractionDigits: 2});
const cents = v => Math.round(parseFloat(String(v || '0').replace(/\./g, '').replace(',', '.')) * 100) || 0;
const fmtDate = d => d ? String(d).slice(0, 10).split('-').reverse().join('/') : '—';
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

// ---------- Edição Pio-Bancada Celular ----------
const EDITION = {"name": "Pio-Bancada Celular", "short": "Celular", "icon": "📱", "equip": "Celular", "fields": [["imei1", "IMEI 1", "text"], ["imei2", "IMEI 2", "text"], ["unlockCode", "Senha / padrão de desbloqueio (opcional, protegido)", "password"], ["accountLinked", "Conta Google/iCloud vinculada", "select:Não informado,Não,Sim — cliente sabe a senha,Sim — cliente não sabe a senha"], ["carrier", "Operadora", "text"], ["simCard", "Chip entregue", "select:Não informado,Sim,Não,Retirado pelo cliente"], ["memoryCard", "Cartão de memória", "select:Não informado,Sim,Não"], ["batteryHealth", "Saúde da bateria (%)", "text"], ["entryState", "Estado na entrada", "text"]], "checklist": ["Tela", "Touch", "Câmera traseira", "Câmera frontal", "Microfone", "Alto-falante", "Auricular", "Conector de carga", "Bateria", "Biometria", "Face ID", "Sensores", "Wi-Fi", "Rede móvel", "Botões", "Vibração"]};
function editionFieldValue(o,key){ return (o && o.editionData && o.editionData[key] != null) ? o.editionData[key] : (o ? o[key] : ''); }
function editionFieldsHtml(o){
  const rows = EDITION.fields.map(([key,label,type]) => {
    const v = editionFieldValue(o,key) || '';
    if (type.startsWith('select:')) {
      const opts = type.slice(7).split(',');
      return `<div><label>${esc(label)}</label><select id="f-ed-${key}">${opts.map(x=>`<option ${x===v?'selected':''}>${esc(x)}</option>`).join('')}</select></div>`;
    }
    const warn = key==='unlockCode' ? '<small class="muted">Opcional. Fica mascarado, não imprime e não vai ao portal. Nunca peça a senha da conta Google/iCloud.</small>' : '';
    return `<div><label>${esc(label)}</label><input id="f-ed-${key}" type="${type}" autocomplete="off" value="${esc(v)}">${warn}</div>`;
  }).join('');
  const chk = (o && o.editionChecklist) || {};
  const checks = EDITION.checklist.map(item => `<div><label>${esc(item)}</label><select id="f-chk-${esc(item)}">${['Não testado','OK','Defeito','Não se aplica'].map(x=>`<option ${x===(chk[item]||'Não testado')?'selected':''}>${x}</option>`).join('')}</select></div>`).join('');
  return `<h3>${EDITION.icon} Dados do aparelho — ${esc(EDITION.short)}</h3><div class="form-grid">${rows}</div><h3>✅ Checklist de entrada / saída</h3><div class="form-grid">${checks}</div>`;
}
function collectEditionData(){
  const data={}, checklist={};
  EDITION.fields.forEach(([key])=>{ const el=document.getElementById('f-ed-'+key); data[key]=el?el.value.trim():''; });
  EDITION.checklist.forEach(item=>{ const el=document.getElementById('f-chk-'+item); checklist[item]=el?el.value:'Não testado'; });
  return {data,checklist};
}
function editionSummaryHtml(o){
  const rows=EDITION.fields.filter(([k])=>k!=='unlockCode').map(([k,label])=>{const v=editionFieldValue(o,k);return v?`<span class="badge">${esc(label)}: <b>${esc(v)}</b></span>`:'';}).filter(Boolean).join(' ');
  const chk=o.editionChecklist||{};
  const checks=EDITION.checklist.map(i=>`<span class="badge">${chk[i]==='OK'?'✅':chk[i]==='Defeito'?'⚠️':'▫️'} ${esc(i)}: ${esc(chk[i]||'Não testado')}</span>`).join(' ');
  return `<section class="od-card od-sec"><div class="od-sec-head"><h3>${EDITION.icon} ${esc(EDITION.short)} — dados e checklist</h3></div><p class="rowflex" style="flex-wrap:wrap">${rows||'<span class="muted">Sem dados específicos preenchidos.</span>'}</p><p class="rowflex" style="flex-wrap:wrap">${checks}</p></section>`;
}
function editionPrintRows(o,thermal){
  const rows=EDITION.fields.filter(([k])=>k!=='unlockCode').map(([k,label])=>{const v=editionFieldValue(o,k); if(!v)return ''; return thermal?`<div class="pr-line-thermal">${esc(label)}: ${esc(v)}</div>`:printInfoRow(label,v);}).filter(Boolean).join('');
  const chk=o.editionChecklist||{};
  const bad=EDITION.checklist.filter(i=>chk[i]==='Defeito');
  const ok=EDITION.checklist.filter(i=>chk[i]==='OK');
  const line=[ok.length?'OK: '+ok.join(', '):'',bad.length?'Defeito: '+bad.join(', '):''].filter(Boolean).join(' · ');
  return rows + (line ? (thermal?`<div class="pr-line-thermal"><b>Checklist:</b> ${esc(line)}</div>`:printInfoRow('Checklist',line)) : '');
}

let DB = {settings: {}, clients: [], services: [], products: [], orders: [], sales: [], finance: [], stock_moves: [], visits: [], reminders: [], bios: [], boardviews: [], loans: [], used_items: [], contracts: [], tasks: [], time_entries: [], chat_messages: [], coupons: [], returns: [], budgets: [], lastBackup: null, mp: {configured: false, maskedToken: ''}, ia: {configured: false, model: 'gemini-3.5-flash-lite', maskedKey: ''}, demo: {present: false, total: 0, counts: {}}, telegram: {configuredApi: false, connected: false, login: {state: 'idle'}}, email: {configured: false}, currentUser: null, users: [], cloudSync: {url: 'http://SEU-SERVIDOR', configured: false, maskedToken: '', auto: false, intervalMin: 15, lastSync: null}};
let page = 'painel';
const APP_VERSION_DEFAULT = '1.0.0';
function appVersion() { const v = String((DB.settings && DB.settings.appVersion) || APP_VERSION_DEFAULT).trim(); return (!v || v === '2.1' || v === '3.0') ? APP_VERSION_DEFAULT : v; }
function versionBadge(cls) { return `<span class="app-version ${cls||''}" title="Versão do Pio-Bancada">Pio-Bancada v${esc(appVersion())}</span>`; }
// ---------- Marca da empresa (personalizável) ----------
// Padrão: logo do sistema (/logo.png) + DEFAULT_COMPANY_NAME. Em
// Configurações → Emitente a pessoa troca nome e logo (settings.companyName /
// settings.companyLogo); vale no login, painel, impressões e portal.
// Antes do login, /api/branding informa a marca; cache local p/ a abertura.
const DEFAULT_COMPANY_NAME = 'Pio-Bancada';
let BRAND = {name: '', logo: ''};
try { const c = JSON.parse(localStorage.getItem('pioBrand') || 'null'); if (c) BRAND = {name: c.name || '', logo: c.logo || ''}; } catch (e) {}
function brandName() { return (DB.settings && DB.settings.companyName) || BRAND.name || DEFAULT_COMPANY_NAME; }
function companyLogoOf() { const v = (DB.settings || {}).companyLogo || BRAND.logo; return typeof v === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(v) ? v : ''; }
function brandLogoSrc() { return companyLogoOf() || (location.protocol === 'file:' ? 'logo.png' : '/logo.png'); }
function cacheBrand() {
  BRAND = {name: (DB.settings && DB.settings.companyName) || BRAND.name || '', logo: companyLogoOf()};
  try { localStorage.setItem('pioBrand', JSON.stringify(BRAND)); } catch (e) {}
  document.title = brandName() + ' - Ordens de Serviço';
}
async function loadBrand() {
  try { const b = await api('/api/branding'); if (b) { BRAND = {name: b.companyName || '', logo: b.companyLogo || ''}; try { localStorage.setItem('pioBrand', JSON.stringify(BRAND)); } catch (e) {} document.title = brandName() + ' - Ordens de Serviço'; } } catch (e) {}
}
async function uploadCompanyLogo(input) {
  const f = input.files && input.files[0]; if (!f) return;
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(f.type)) { notifyUser('Escolha uma imagem JPG, PNG ou WebP.'); input.value = ''; return; }
  if (f.size > 10 * 1024 * 1024) { notifyUser('Essa imagem é muito grande (máximo 10 MB).'); input.value = ''; return; }
  const img = new Image();
  img.onload = async () => {
    URL.revokeObjectURL(img.src);
    const scale = Math.min(1, 512 / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.width * scale)); c.height = Math.max(1, Math.round(img.height * scale));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const s = Object.assign({}, DB.settings, {companyLogo: c.toDataURL('image/png')});
    await api('/api/settings', {method: 'POST', body: JSON.stringify(s)});
    await loadAll(); configTab = 'emitente'; notifyUser('Logo da empresa atualizada! 🏢 Já aparece no login, painel e impressões.'); render();
  };
  img.onerror = () => notifyUser('Não consegui abrir essa imagem. Tente outra.');
  img.src = URL.createObjectURL(f);
}
async function removeCompanyLogo() {
  const s = Object.assign({}, DB.settings, {companyLogo: ''});
  await api('/api/settings', {method: 'POST', body: JSON.stringify(s)});
  await loadAll(); configTab = 'emitente'; notifyUser('Logo removida — voltou à logo padrão do Pio-Bancada.'); render();
}

// ---------- Portal do cliente: cabeçalho editável (foto/logo + textos) ----------
// settings.portalLogo/portalTitle/portalSubtitle/portalFooter; sem foto própria
// do portal, usa a logo da empresa e depois a padrão. Sincroniza e vai no backup.
function portalLogoOf() { const v = (DB.settings || {}).portalLogo; return typeof v === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(v) ? v : ''; }
function portalImgSrc() { return portalLogoOf() || brandLogoSrc(); }
function portalTitleOf() { const s = DB.settings || {}; return (s.portalTitle && String(s.portalTitle).trim()) || brandName(); }
function portalSubtitleOf() { const s = DB.settings || {}; return (s.portalSubtitle && String(s.portalSubtitle).trim()) || 'Acompanhe sua ordem de serviço'; }
// Endereço público (links do portal/WhatsApp/etiqueta): configurável em
// Configurações → Emitente → Portal do cliente (settings.publicUrl).
// Padrão nesta cópia: o endereço atual do sistema — link com domínio
// fica clicável (azul) no WhatsApp; link só com IP fica cinza.
const DEFAULT_PUBLIC_URL = '';
function normalizePublicUrl(raw) {
  let text = String(raw || '').trim();
  if (!text) return '';
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) text = 'http://' + text;
  try { const u = new URL(text); return /^https?:$/.test(u.protocol) ? u.origin : ''; } catch (e) { return ''; }
}
function publicOrigin() {
  return normalizePublicUrl((DB.settings || {}).publicUrl) || DEFAULT_PUBLIC_URL
    || normalizePublicUrl((DB.cloudSync || {}).url && !/SEU-SERVIDOR/.test(DB.cloudSync.url) ? DB.cloudSync.url : '')
    || (/^https?:$/.test(location.protocol) ? location.origin : '');
}
async function uploadPortalLogo(input) {
  const f = input.files && input.files[0]; if (!f) return;
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(f.type)) { notifyUser('Escolha uma imagem JPG, PNG ou WebP.'); input.value = ''; return; }
  if (f.size > 10 * 1024 * 1024) { notifyUser('Essa imagem é muito grande (máximo 10 MB).'); input.value = ''; return; }
  const img = new Image();
  img.onload = async () => {
    URL.revokeObjectURL(img.src);
    const scale = Math.min(1, 512 / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.width * scale)); c.height = Math.max(1, Math.round(img.height * scale));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const s = Object.assign({}, DB.settings, {portalLogo: c.toDataURL('image/png')});
    await api('/api/settings', {method: 'POST', body: JSON.stringify(s)});
    await loadAll(); configTab = 'emitente'; notifyUser('Foto do portal atualizada! 🌐 Já aparece no cabeçalho do portal do cliente.'); render();
  };
  img.onerror = () => notifyUser('Não consegui abrir essa imagem. Tente outra.');
  img.src = URL.createObjectURL(f);
}
async function removePortalLogo() {
  const s = Object.assign({}, DB.settings, {portalLogo: ''});
  await api('/api/settings', {method: 'POST', body: JSON.stringify(s)});
  await loadAll(); configTab = 'emitente'; notifyUser('Foto do portal removida — voltou a usar a logo da empresa.'); render();
}
function portalPreviewLive() {
  const t = document.getElementById('portal-prev-title'), st = document.getElementById('portal-prev-subtitle');
  if (t) t.textContent = (val('portalTitle') || '').trim() || brandName();
  if (st) st.textContent = (val('portalSubtitle') || '').trim() || 'Acompanhe sua ordem de serviço';
}
async function savePortalHeader() {
  const s = Object.assign({}, DB.settings, {
    portalTitle: val('portalTitle').trim().slice(0, 80),
    portalSubtitle: val('portalSubtitle').trim().slice(0, 140),
    portalFooter: val('portalFooter').trim().slice(0, 200), publicUrl: normalizePublicUrl(val('publicUrl'))});
  await api('/api/settings', {method: 'POST', body: JSON.stringify(s)});
  await loadAll(); configTab = 'emitente'; notifyUser('Portal do cliente salvo! 🌐 O cabeçalho já aparece assim para o cliente.'); render();
}


// ---------- Caixas próprias do Pio-Bancada (sem caixa do navegador) ----------
// Avisos rápidos de sucesso viram toast; erros, instruções e confirmações
// abrem uma caixa bonita do sistema, com logo, ícone e animação suave.
let systemDialogQueue = Promise.resolve();
let activeSystemDialog = null;
let systemDialogSeq = 0;
function systemDialogKind(message, fallback) {
  const text = String(message ?? '');
  if (/não consegui|erro ao|falha ao|deu erro/i.test(text)) return 'error';
  if (/✅|salv[oa]s?!|copiad|conclu[ií]d|enviado|gerado|importado|exclu[ií]d|reposto|restaurad|agendado|baixado para|foto pronta|definido!/i.test(text)
      && !/⚠️|não consegui|erro/i.test(text)) return 'success';
  if (/⚠️|não tem|não está|não foi|não instala|precisa|informe|preencha|marque|adicione|escreva|dê um|falta|vazio|permissão|muito grande|sem registros|inválid|já estava/i.test(text)) return 'warning';
  return fallback || 'info';
}
function systemDialogTitle(kind) {
  return {success: 'Tudo certo!', error: 'Ops, algo deu errado', warning: 'Atenção',
    question: 'Confirmar', info: 'Pio-Bancada'}[kind] || 'Pio-Bancada';
}
function systemDialogIcon(kind) {
  const paths = {
    success: '<path d="M5 12.5 10 17.5 19 7"/>',
    error: '<path d="M7 7l10 10M17 7 7 17"/>',
    warning: '<path d="M12 7v6M12 16.8v.2"/>',
    question: '<path d="M9.5 9.2A2.7 2.7 0 1 1 12 12.5V14M12 17.2v.2"/>',
    info: '<path d="M12 11v6M12 7.2v.2"/>'
  };
  return `<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[kind] || paths.info}</svg>`;
}
function queueSystemDialog(create) {
  const result = systemDialogQueue.then(create, create);
  systemDialogQueue = result.then(() => undefined, () => undefined);
  return result;
}
function openSystemDialog(config) {
  return queueSystemDialog(() => new Promise(resolve => {
    const id = ++systemDialogSeq;
    const kind = config.kind || 'info';
    const titleId = 'system-dialog-title-' + id;
    const messageId = 'system-dialog-message-' + id;
    const previousFocus = document.activeElement;
    const overlay = document.createElement('div');
    overlay.className = 'system-dialog-bg';
    overlay.dataset.dialogId = String(id);
    const inputHtml = config.input ? `<div class="system-dialog-field">
        <label for="system-dialog-input-${id}">${esc(config.input.label || 'Digite aqui')}</label>
        <input id="system-dialog-input-${id}" type="text" value="${esc(config.input.value ?? '')}"
          ${config.input.readOnly ? 'readonly' : ''} ${config.input.inputMode ? `inputmode="${esc(config.input.inputMode)}"` : ''}
          autocomplete="off">
      </div>` : '';
    overlay.innerHTML = `<div class="system-dialog system-dialog-${kind}" role="alertdialog" aria-modal="true"
        aria-labelledby="${titleId}" aria-describedby="${messageId}">
      <div class="system-dialog-head">
        <img class="system-dialog-logo" src="${esc(brandLogoSrc())}" alt="${esc(brandName())}" width="54" height="54">
        <div class="system-dialog-brand"><b>Pio-Bancada</b><small>v${esc(appVersion())}</small></div>
        <span class="system-dialog-icon" aria-hidden="true">${systemDialogIcon(kind)}</span>
      </div>
      <h2 id="${titleId}">${esc(config.title || systemDialogTitle(kind))}</h2>
      <p class="system-dialog-message" id="${messageId}">${esc(String(config.message ?? '')).replace(/\n/g, '<br>')}</p>
      ${inputHtml}
      <div class="system-dialog-actions">
        ${config.buttons.map((button, index) => `<button type="button" class="btn system-dialog-btn ${esc(button.className || '')}" data-dialog-button="${index}">${esc(button.label)}</button>`).join('')}
      </div>
    </div>`;
    document.body.appendChild(overlay);
    document.body.classList.add('system-dialog-open');

    let done = false;
    const finish = (value, fromPop) => {
      if (done) return;
      done = true;
      if (config.trackHistory && !fromPop) {
        if (typeof pendingPush !== 'undefined' && pendingPush && pendingPush.dialogId === id) {
          pendingPush = null;
        } else if (history.state && history.state.dialogId === id) {
          suppressPopCount++;
          history.back();
        }
      }
      overlay.classList.add('closing');
      setTimeout(() => {
        overlay.remove();
        if (!document.querySelector('.system-dialog-bg')) document.body.classList.remove('system-dialog-open');
        if (activeSystemDialog && activeSystemDialog.id === id) activeSystemDialog = null;
        if (previousFocus && previousFocus.isConnected && previousFocus.focus) previousFocus.focus({preventScroll: true});
        resolve(value);
      }, 170);
    };
    activeSystemDialog = {id, close: finish, cancelValue: config.cancelValue, trackHistory: !!config.trackHistory};
    if (config.trackHistory) {
      pushNav({page, modal: modalOpen, ia: iaOpen, dialog: true, dialogId: id});
    }

    const input = overlay.querySelector('input');
    const buttons = [...overlay.querySelectorAll('[data-dialog-button]')];
    const choose = index => {
      const button = config.buttons[index];
      finish(config.input && button.useInput ? input.value : button.value, false);
    };
    buttons.forEach((button, index) => button.addEventListener('click', () => choose(index)));
    overlay.addEventListener('mousedown', event => {
      if (event.target === overlay) finish(config.cancelValue, false);
    });
    overlay.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        finish(config.cancelValue, false);
        return;
      }
      if (event.key === 'Enter' && !event.target.closest('button')) {
        event.preventDefault();
        const primary = config.buttons.findIndex(button => button.primary);
        choose(primary >= 0 ? primary : config.buttons.length - 1);
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = [...overlay.querySelectorAll('button, input')].filter(el => !el.disabled);
      if (!focusable.length) return;
      const first = focusable[0], last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault(); first.focus();
      }
    });
    requestAnimationFrame(() => {
      overlay.classList.add('open');
      if (input) {
        input.focus({preventScroll: true});
        input.select();
      } else {
        const focusIndex = config.buttons.findIndex(button => button.autofocus);
        const target = buttons[focusIndex >= 0 ? focusIndex : buttons.length - 1];
        if (target) target.focus({preventScroll: true});
      }
    });
  }));
}
function showSystemToast(message, kind) {
  let box = document.querySelector('.system-toasts');
  if (!box) {
    box = document.createElement('div');
    box.className = 'system-toasts';
    box.setAttribute('aria-live', 'polite');
    document.body.appendChild(box);
  }
  const toast = document.createElement('div');
  toast.className = 'system-toast system-toast-' + (kind || 'success');
  toast.setAttribute('role', 'status');
  toast.innerHTML = `<img src="${esc(brandLogoSrc())}" alt="" width="38" height="38">
    <span class="system-toast-icon" aria-hidden="true">${systemDialogIcon(kind || 'success')}</span>
    <span class="system-toast-text"><b>${esc(systemDialogTitle(kind || 'success'))}</b><small>${esc(String(message ?? ''))}</small></span>
    <button type="button" aria-label="Fechar aviso">×</button>`;
  box.appendChild(toast);
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    toast.classList.add('closing');
    setTimeout(() => toast.remove(), 220);
  };
  toast.querySelector('button').addEventListener('click', close);
  requestAnimationFrame(() => toast.classList.add('open'));
  setTimeout(close, String(message ?? '').length > 80 ? 5600 : 4200);
  return Promise.resolve(true);
}
function notifyUser(message) {
  const text = String(message ?? '');
  const kind = systemDialogKind(text, 'info');
  const quickSuccess = kind === 'success' && text.length <= 125 && !text.includes('\n\n');
  if (quickSuccess) return showSystemToast(text, kind);
  return openSystemDialog({
    kind,
    title: systemDialogTitle(kind),
    message: text,
    cancelValue: true,
    buttons: [{label: 'OK', value: true, primary: true, autofocus: true}]
  });
}
function askConfirm(message) {
  const text = String(message ?? '');
  const destructive = /excluir|apagar|remover|desconectar|substitu|começar do zero/i.test(text);
  let confirmLabel = 'Confirmar';
  if (/excluir|apagar/i.test(text)) confirmLabel = 'Excluir';
  else if (/remover/i.test(text)) confirmLabel = 'Remover';
  else if (/desconectar/i.test(text)) confirmLabel = 'Desconectar';
  else if (/importar/i.test(text)) confirmLabel = 'Importar';
  else if (/restaurar/i.test(text)) confirmLabel = 'Restaurar';
  else if (/carregar a base/i.test(text)) confirmLabel = 'Carregar';
  else if (/baixar/i.test(text)) confirmLabel = 'Baixar';
  return openSystemDialog({
    kind: destructive ? 'warning' : 'question',
    title: destructive ? 'Tem certeza?' : 'Confirmar',
    message: text,
    cancelValue: false,
    trackHistory: true,
    buttons: [
      {label: 'Cancelar', value: false, className: 'ghost', autofocus: destructive},
      {label: confirmLabel, value: true, primary: true, autofocus: !destructive,
        className: destructive ? 'danger system-dialog-danger' : ''}
    ]
  });
}
function askPrompt(message, defaultValue) {
  const text = String(message ?? '');
  const copyOnly = /copie o link/i.test(text);
  return openSystemDialog({
    kind: 'info',
    title: copyOnly ? 'Copiar link' : 'Pio-Bancada',
    message: text,
    cancelValue: null,
    trackHistory: true,
    input: {
      label: copyOnly ? 'Link (já selecionado para copiar)' : 'Digite aqui',
      value: defaultValue ?? '',
      readOnly: copyOnly,
      inputMode: /meses|quantos/i.test(text) ? 'numeric' : ''
    },
    buttons: copyOnly
      ? [{label: 'Fechar', value: null, primary: true, autofocus: true}]
      : [
          {label: 'Cancelar', value: null, className: 'ghost'},
          {label: /meses|preventiva/i.test(text) ? 'Agendar' : 'Confirmar', value: true, primary: true, useInput: true}
        ]
  });
}
// ---------- Baixar o aplicativo (Android APK + iOS) ----------
function apkUrl() {
  const u = String((DB.settings && DB.settings.apkUrl) || '').trim();
  return u || (location.origin + '/Pio-Bancada-Celular.apk');
}
function iosUrl() { return String((DB.settings && DB.settings.iosUrl) || '').trim(); }
function downloadAndroidApp() { window.open(apkUrl(), '_blank'); }
function openIosApp() {
  const u = iosUrl();
  if (u) { window.open(u, '_blank'); return; }
  notifyUser('No iPhone/iPad não instala APK. Faça assim:\n\n1. Abra este sistema no Safari\n2. Toque em Compartilhar (quadrado com seta para cima)\n3. Toque em "Adicionar à Tela de Início"\n4. Toque em "Adicionar"\n\nPronto: o Pio-Bancada vira um ícone na tela inicial, igual a um aplicativo. 🍎');
}
async function copyApkLink() {
  try { await navigator.clipboard.writeText(apkUrl()); notifyUser('Link do APK copiado! 📋\n' + apkUrl()); }
  catch (e) { await askPrompt('Copie o link do APK:', apkUrl()); }
}
function appDownloadCardHtml() {
  const apk = apkUrl(), ios = iosUrl();
  const qrTarget = String((DB.settings && DB.settings.apkUrl) || '').trim() || (DB.local ? '' : apk);
  const qrImg = qrTarget
    ? `<img class="app-qr" src="/api/qr.svg?text=${encodeURIComponent(qrTarget)}" width="190" height="190" alt="QR Code para baixar o aplicativo Android" onerror="this.onerror=null;this.src='https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(qrTarget)}'">`
    : `<p class="muted small">📷 O QR Code aparece aqui quando houver um link público do APK.<br>No programa local, cole abaixo o link do APK da sua nuvem (ex.: http://SEU-SERVIDOR/Pio-Bancada-Celular.apk) e salve — aí é só apontar a câmera do celular.</p>`;
  return `<div class="card" id="config-aplicativo"><h3>📱 Baixar o aplicativo Pio-Bancada Celular</h3>
    <p class="muted small">Leve a bancada no bolso: baixe o aplicativo no celular. Os links ficam guardados nas configurações e sincronizam entre a nuvem e o programa local.</p>
    <div class="app-download-grid">
      <section class="app-download-box">
        <h4>🤖 Android (APK)</h4>
        <p><button class="btn big" onclick="downloadAndroidApp()">📱 Baixar aplicativo Android (APK)</button></p>
        ${qrImg}
        <p class="muted small">Aponte a câmera do celular para o QR Code para baixar direto nele.</p>
        <p class="rowflex" style="flex-wrap:wrap;justify-content:center">
          <button class="btn ghost small" onclick="copyApkLink()">📋 Copiar link do APK</button></p>
        <p class="muted small">Ao instalar, o Android pode pedir permissão para instalar fora da Play Store — toque em <b>Permitir / Instalar mesmo assim</b>. É o aplicativo oficial do seu sistema.</p>
        ${field('apkUrl', 'Link do APK (deixe em branco para usar o APK deste sistema)', (DB.settings && DB.settings.apkUrl) || '', 'url', 'placeholder="http://SEU-SERVIDOR/Pio-Bancada-Celular.apk"')}
      </section>
      <section class="app-download-box">
        <h4>🍎 iPhone / iPad (iOS)</h4>
        <p class="muted small">O iPhone não instala APK, mas o Pio-Bancada vira aplicativo na tela inicial em 1 minuto:</p>
        <ol class="app-ios-steps">
          <li>Abra este sistema no <b>Safari</b> do iPhone/iPad</li>
          <li>Toque em <b>Compartilhar</b> (quadrado com seta para cima ⬆️)</li>
          <li>Toque em <b>Adicionar à Tela de Início</b></li>
          <li>Toque em <b>Adicionar</b> — pronto, o ícone aparece igual a um aplicativo 🎉</li>
        </ol>
        <p>${ios
          ? `<button class="btn big" onclick="openIosApp()">🍎 Abrir na App Store / TestFlight</button>`
          : `<button class="btn big ghost" onclick="openIosApp()">🍎 Adicionar à Tela de Início</button><br><span class="muted small">App Store/TestFlight: em breve — quando existir, cole o link abaixo.</span>`}</p>
        ${field('iosUrl', 'Link da App Store / TestFlight (quando existir)', ios, 'url', 'placeholder="https://apps.apple.com/..."')}
      </section>
    </div>
    <p class="rowflex" style="flex-wrap:wrap;margin-top:14px">
      <button class="btn big" onclick="saveAppLinks()">Salvar links do aplicativo</button></p>
    <p class="muted small">Dica: na nuvem, o APK já vem junto do sistema em <b>/Pio-Bancada-Celular.apk</b> — não precisa preencher nada. Só troque o link se publicar o APK em outro endereço.</p></div>`;
}
// Download no final do painel: Android offline + iOS, com tutorial passo a passo
function panelAppDownloadHtml() {
  const apk = apkUrl(), ios = iosUrl();
  const qrTarget = String((DB.settings && DB.settings.apkUrl) || '').trim() || (DB.local ? '' : apk);
  const qrImg = qrTarget
    ? `<img class="app-qr" src="/api/qr.svg?text=${encodeURIComponent(qrTarget)}" width="170" height="170" alt="QR Code para baixar o aplicativo Android offline" onerror="this.onerror=null;this.src='https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(qrTarget)}'">`
    : '';
  return `<div class="card" id="painel-baixar-app"><h3>📱 Baixar o aplicativo — funciona offline</h3>
    <p class="muted small">Leve a bancada no bolso: o aplicativo guarda tudo no celular e <b>funciona sem internet</b>. Quando a internet volta, ele sincroniza sozinho com a nuvem. ⚙️</p>
    <div class="app-download-grid">
      <section class="app-download-box">
        <h4>🤖 Android (APK offline)</h4>
        <p><button class="btn big" onclick="downloadAndroidApp()">📱 Baixar aplicativo Android (APK)</button></p>
        ${qrImg}
        ${qrImg ? '<p class="muted small">Ou aponte a câmera do celular para o QR Code.</p>' : ''}
        <p class="rowflex" style="flex-wrap:wrap;justify-content:center"><button class="btn ghost small" onclick="copyApkLink()">📋 Copiar link do APK</button></p>
        <p><b>Como instalar no Android, passo a passo:</b></p>
        <ol class="app-ios-steps">
          <li>Toque em <b>Baixar aplicativo Android (APK)</b> acima (ou leia o QR Code com a câmera)</li>
          <li>Quando baixar, toque no arquivo <b>Pio-Bancada-Celular.apk</b> nas notificações ou em Downloads</li>
          <li>Se o Android avisar, toque em <b>Configurações → Permitir desta fonte</b> e volte</li>
          <li>Toque em <b>Instalar</b> (se aparecer Play Protect, toque em <b>Instalar mesmo assim</b>)</li>
          <li>Abra o aplicativo, crie sua senha de administrador no aparelho</li>
          <li>Para trazer seus dados: na nuvem, <b>Configurações → Sincronização local ↔ nuvem → Gerar token</b>; no celular, cole endereço + token na mesma tela e toque em <b>Sincronizar agora</b> ✅</li>
        </ol>
        <p class="muted small">Depois disso é automático: salvou no celular, sobe para a nuvem; mudou na nuvem, desce para o celular — e sem internet ele continua trabalhando.</p>
      </section>
      <section class="app-download-box">
        <h4>🍎 iPhone / iPad (iOS)</h4>
        <p class="muted small">O iPhone não instala APK, mas o Pio-Bancada vira aplicativo na tela inicial em 1 minuto:</p>
        <p><b>Como instalar no iOS, passo a passo:</b></p>
        <ol class="app-ios-steps">
          <li>Abra este sistema no <b>Safari</b> do iPhone/iPad (precisa ser o Safari)</li>
          <li>Faça login normalmente</li>
          <li>Toque em <b>Compartilhar</b> (quadrado com seta para cima ⬆️, embaixo da tela)</li>
          <li>Role e toque em <b>Adicionar à Tela de Início</b></li>
          <li>Confira o nome e toque em <b>Adicionar</b></li>
          <li>Pronto: o ícone do Pio-Bancada aparece na tela inicial, igual a um aplicativo 🎉</li>
        </ol>
        <p>${ios
          ? `<button class="btn big" onclick="openIosApp()">🍎 Abrir na App Store / TestFlight</button>`
          : `<button class="btn big ghost" onclick="openIosApp()">🍎 Adicionar à Tela de Início</button>`}</p>
        <p class="muted small">No iOS ele abre direto no sistema da nuvem, então precisa de internet. O modo 100% offline é o aplicativo Android.</p>
      </section>
    </div></div>`;
}
async function saveAppLinks() {
  const apk = val('apkUrl'), ios = val('iosUrl');
  for (const [nome, u] of [['do APK', apk], ['do iOS', ios]]) {
    if (u && !/^https?:\/\/\S+$/.test(u)) return notifyUser('O link ' + nome + ' precisa começar com http:// ou https://');
  }
  const s = Object.assign({}, DB.settings, {apkUrl: apk, iosUrl: ios});
  await api('/api/settings', {method: 'POST', body: JSON.stringify(s)});
  await loadAll(); notifyUser('Links do aplicativo salvos! ✅📱'); render();
}


const THEMES = [
  ['Azul Pio', '#062a6b', '#0b6fd6', '#19c2e6'], ['Azul Degradê', '#03045e', '#0077b6', '#00b4d8'],
  ['Oceano', '#003049', '#007ea7', '#00afb9'], ['Verde Esmeralda', '#064e3b', '#059669', '#34d399'],
  ['Roxo Violeta', '#3b0764', '#7c3aed', '#c084fc'], ['Violeta Neon', '#2a0a4a', '#9333ea', '#e879f9'],
  ['Índigo Noturno', '#111133', '#3730a3', '#818cf8'], ['Pôr do Sol', '#7f1d1d', '#ea580c', '#fbbf24'],
  ['Laranja Energia', '#7c2d12', '#f97316', '#facc15'], ['Rosa Magenta', '#831843', '#db2777', '#f9a8d4'],
  ['Vermelho Rubi', '#450a0a', '#b91c1c', '#f87171'], ['Grafite Premium', '#111827', '#374151', '#9ca3af'],
  ['Preto & Ouro', '#000000', '#44403c', '#d4af37'], ['Aurora Boreal', '#022c22', '#0d9488', '#a3e635'],
  ['Coral Tropical', '#7f1d3a', '#fb7185', '#fda4af'], ['Claro Minimalista', '#64748b', '#94a3b8', '#cbd5e1'],
  ['Céu Tropical', '#0369a1', '#06b6d4', '#6ee7b7'], ['Menta Fresca', '#065f46', '#10b981', '#a7f3d0'],
  ['Lavanda Suave', '#5b21b6', '#a78bfa', '#fbcfe8'], ['Café Premium', '#292524', '#92400e', '#f59e0b'],
  ['Mar Profundo', '#020617', '#075985', '#22d3ee'], ['Fogo Neon', '#450a0a', '#dc2626', '#fb923c'],
  ['Limão Elétrico', '#365314', '#84cc16', '#fde047'], ['Azul Grafite', '#0f172a', '#334155', '#38bdf8'],
  ['Rosa Dourado', '#831843', '#e11d48', '#fbbf24'], ['Turquesa Real', '#134e4a', '#0d9488', '#5eead4']
];
const VISUAL_STYLES = [
  ['padrao','✨','Padrão','O visual limpo aprovado'],
  ['glass','🪟','Glass','Vidro fosco translúcido com desfoque'],
  ['neon','💡','Neon','Brilho e contornos luminosos'],
  ['minimalista','◻️','Minimalista','Limpo, plano e sem sombra'],
  ['premium','👑','Premium','Sofisticado, profundo e elegante'],
  ['colorido','🌈','Colorido','Cores vivas em cartões e botões'],
  ['clean-minimal','🤍','Clean Minimal','Branco, sombras suaves e cores pontuais'],
  ['soft-color','🍬','Soft Color','Pastel suave, cards coloridos e visual leve'],
  ['mono','⚫','Mono Clean','Preto e branco, limpo e sem colorido'],
  ['vibrante','🚀','Vibrante','Ícones em degradê e cards com cor']
];
const ICON_SETS = [
  ['colorido','🎨','Colorido','O atual: emoji em caixinha colorida'],
  ['linha','✏️','Linha fina','Traço fino e elegante, na cor de cada área'],
  ['solido','⬛','Sólido','Ícone cheio e forte na caixinha colorida'],
  ['emoji','😀','Emoji','Emoji grande, sem caixinha'],
  ['neon','💡','Neon','Brilho luminoso sobre fundo escuro'],
  ['glass','🪟','Glass','Vidro fosco translúcido'],
  ['minimalista','◻️','Minimalista','Só o traço limpo, sem caixinha'],
  ['hyperos','📱','HyperOS','Inspirado no HyperOS 3: quadrado arredondado, degradê suave e símbolo branco'],
  ['hyperos-glass','🫧','HyperOS Glass','HyperOS translúcido, vidro fosco com degradê colorido'],
  ['hyperos-noturno','🌌','HyperOS Noturno','HyperOS em degradê profundo, brilho suave no escuro']
];
// Degradês próprios por área, no espírito dos ícones do HyperOS 3 (desenho nosso, sem arquivos da Xiaomi)
const HYPER_GRADIENTS = {painel:['#ff9a3d','#ff5e3a'],ordens:['#38b6ff','#1668dc'],os:['#38b6ff','#1668dc'],agenda:['#a06bff','#6d28d9'],lembretes:['#ffc53d','#f97316'],clientes:['#ff6b9d','#db2777'],servicos:['#2dd4bf','#0d9488'],estoque:['#ffb03d','#ea580c'],bios:['#8b5cf6','#5b21b6'],boardviews:['#34d399','#059669'],telegram:['#38bdf8','#0284c7'],vendas:['#c084fc','#7c3aed'],financeiro:['#4ade80','#16a34a'],relatorios:['#fb7185','#e11d48'],emprestimos:['#2dd4bf','#0f766e'],feira:['#fbbf24','#d97706'],logs:['#64748b','#1e293b'],config:['#94a3b8','#475569'],mais:['#64748b','#334155'],check:['#4ade80','#16a34a'],chart:['#fb923c','#ea580c'],box:['#ffb03d','#ea580c'],backup:['#60a5fa','#2563eb'],up:['#38bdf8','#0369a1']};
function hyperVars(name, fallback) { const g = HYPER_GRADIENTS[name] || [fallback || '#38b6ff', fallback || '#1668dc']; return `--ic-c1:${g[0]};--ic-c2:${g[1]};--ic-color:${g[1]}`; }
const ICON_EMOJI = {painel:'🏠',ordens:'🧾',os:'🧾',agenda:'📅',lembretes:'🔔',clientes:'👥',servicos:'🛠️',estoque:'📦',bios:'💾',boardviews:'🧩',telegram:'✈️',vendas:'🛒',financeiro:'💰',relatorios:'📊',emprestimos:'🔁',feira:'🏷️',logs:'📜',config:'⚙️',mais:'☰',check:'✅',chart:'📈',box:'📦',backup:'💾',up:'⬆️'};
const HERO_STYLES = [
  ['notebook','💻','Notebook Glass','Notebook brilhante sobre vidro azul moderno'],
  ['glass','🪟','Glass chique','Vidro fosco moderno, brilho e profundidade'],
  ['neon','💡','Neon','Fundo escuro com brilho luminoso'],
  ['minimalista','◻️','Minimalista','Cartão claro, limpo e sem ilustração'],
  ['premium','👑','Premium','Preto e dourado, sofisticado'],
  ['sem','🎨','Só degradê','Tema em degradê, sem ilustração'],
  ['foto','🖼️','Foto própria','Sua foto de fundo no cartão principal']
];
function heroStyleOf() { const v = (DB.settings || {}).heroStyle; return HERO_STYLES.some(([id]) => id === v) ? v : 'notebook'; }
const HERO_INFO = [
  ['osAndamento','🧾 OS em andamento'], ['prontas','✅ Prontas p/ entrega'],
  ['saldo','💰 Saldo do mês'], ['receber','📈 A receber'],
  ['vendas','🛒 Vendas do mês'], ['estoque','📦 Valor em estoque'],
  ['clientes','👥 Clientes'], ['visitasHoje','📅 Visitas de hoje'],
  ['empresa','🏢 Nome da empresa'], ['endereco','📍 Endereço da loja'], ['pix','◆ Pix da loja com QR Code'],
  ['whatsapp','💬 Telefone / WhatsApp'], ['horario','🕐 Horário de atendimento'],
  ['slogan','✨ Slogan'], ['email','✉️ E-mail da loja'],
  ['personalizado','📝 Informação personalizada']
];
const HERO_BUTTONS = [
  ['novaOs','＋ Nova OS'], ['novaVenda','🛒 Nova venda'], ['financeiro','💰 Financeiro'],
  ['agenda','📅 Agenda'], ['clientes','👥 Clientes'], ['estoque','📦 Estoque'],
  ['ordens','🧾 Ordens de serviço'], ['lembretes','🔔 Lembretes']
];
function heroListOf(key, valid, fallback) {
  const raw = (DB.settings || {})[key];
  if (!Array.isArray(raw)) return [...fallback];
  return [...new Set(raw.filter(id => valid.includes(id)))];
}
function heroInfoOf() { return heroListOf('heroInfo', HERO_INFO.map(([id]) => id), ['osAndamento', 'prontas', 'saldo']); }
function heroButtonsOf() { return heroListOf('heroButtons', HERO_BUTTONS.map(([id]) => id), ['novaOs', 'novaVenda', 'financeiro']); }
function heroTextOf(key, fallback) {
  const v = (DB.settings || {})[key];
  return typeof v === 'string' && v.trim() ? v : fallback;
}
function heroAlignOf() { return (DB.settings || {}).heroAlign === 'centro' ? 'centro' : 'esquerda'; }
function heroHeightOf() { const v = (DB.settings || {}).heroHeight; return ['compacto','normal','alto'].includes(v) ? v : 'normal'; }
// Perfil do emitente (Configurações → Emitente): banner, Pix e impressão
// puxam daqui automaticamente, sem recadastrar em cada lugar.
function emitenteAddress(st) {
  st = st || DB.settings || {};
  const cityUf = [st.city, st.uf].filter(Boolean).join('/');
  return [st.address, cityUf, st.cep ? 'CEP ' + st.cep : ''].filter(Boolean).join(' · ');
}
function heroStoreInfoHtml() {
  const st = DB.settings || {};
  const info = heroInfoOf();
  const chips = [];
  if (info.includes('empresa') && (st.companyName || st.document))
    chips.push(`<span class="hero-chip hero-chip-static">🏢 ${esc((st.companyName || DEFAULT_COMPANY_NAME))}${st.document ? ' · ' + esc(st.document) : ''}</span>`);
  if (info.includes('slogan') && heroTextOf('heroSlogan', ''))
    chips.push(`<span class="hero-chip hero-chip-static">✨ ${esc(heroTextOf('heroSlogan', ''))}</span>`);
  if (info.includes('endereco') && emitenteAddress(st))
    chips.push(`<button type="button" class="hero-chip" onclick="window.open('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(this.dataset.address), '_blank')" data-address="${esc(emitenteAddress(st))}" title="Abrir o endereço no mapa">📍 ${esc(emitenteAddress(st))} <span aria-hidden="true">›</span></button>`);
  if (info.includes('whatsapp') && st.whatsapp)
    chips.push(`<button type="button" class="hero-chip" onclick="openHeroWhats()" title="Abrir o WhatsApp da loja">💬 ${esc(st.whatsapp)} <span aria-hidden="true">›</span></button>`);
  if (info.includes('horario') && heroTextOf('heroHours', ''))
    chips.push(`<span class="hero-chip hero-chip-static">🕐 ${esc(heroTextOf('heroHours', ''))}</span>`);
  if (info.includes('email') && st.email)
    chips.push(`<button type="button" class="hero-chip" onclick="window.location.href='mailto:' + encodeURIComponent('${esc(st.email)}')" title="Enviar e-mail para a loja">✉️ ${esc(st.email)} <span aria-hidden="true">›</span></button>`);
  if (info.includes('personalizado') && heroTextOf('heroCustomInfo', ''))
    chips.push(`<span class="hero-chip hero-chip-static">📝 ${esc(heroTextOf('heroCustomInfo', ''))}</span>`);
  return chips.length ? `<div class="hero-info hero-store-info">${chips.join('')}</div>` : '';
}
function openHeroWhats() {
  const digits = String((DB.settings || {}).whatsapp || '').replace(/\D/g, '');
  if (!digits) return;
  window.open('https://wa.me/' + (digits.length <= 11 ? '55' + digits : digits), '_blank');
}
function heroPixHtml() {
  const st = DB.settings || {};
  if (!heroInfoOf().includes('pix')) return '';
  if (!st.pixKey)
    return '<div class="hero-pix"><b>◆ Pix da loja</b><small>Cadastre a chave Pix em Configurações → Emitente para o QR Code aparecer aqui.</small></div>';
  const payload = pixPayload(st.pixKey, 0, st.companyName, st.city || 'São Paulo');
  const qr = '/api/qr.svg?text=' + encodeURIComponent(payload);
  const fallback = 'https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=' + encodeURIComponent(payload);
  return `<div class="hero-pix">
    <b>◆ Pix da loja</b>
    <img src="${qr}" width="132" height="132" alt="QR Code Pix da loja" onerror="this.onerror=null;this.src='${fallback}'">
    <small>${esc(st.pixKey)}</small>
    <button type="button" class="hero-pix-copy" onclick="copyHeroPix()">📋 Copiar chave Pix</button>
  </div>`;
}
async function copyHeroPix() {
  const key = (DB.settings || {}).pixKey || '';
  try { await navigator.clipboard.writeText(key); notifyUser('Chave Pix copiada! ◆'); }
  catch (e) { notifyUser('Chave Pix: ' + key); }
}
function heroPhotoOpacityOf() {
  const n = Number((DB.settings || {}).heroPhotoOpacity);
  return Number.isFinite(n) ? Math.min(100, Math.max(20, n)) : 100;
}
function heroPhotoOf() { const v = (DB.settings || {}).heroPhoto; return typeof v === 'string' && v.startsWith('data:image/') ? v : ''; }
const ACTION_STYLES = [
  ['padrao','⭕','Padrão','Redondinho em degradê, o atual'],
  ['glass','🪟','Glass','Vidro fosco translúcido colorido'],
  ['hyperos','📱','HyperOS','Quadrado arredondado em degradê, estilo HyperOS 3'],
  ['neon','💡','Neon','Fundo escuro com brilho luminoso'],
  ['linha','✏️','Linha fina','Contorno fino na cor de cada ação'],
  ['solido','⬛','Sólido','Cor cheia e forte, sem degradê'],
  ['minimalista','◻️','Minimalista','Só o símbolo colorido, sem fundo']
];
function actionStyleOf() { const v = (DB.settings || {}).actionStyle; return ACTION_STYLES.some(([id]) => id === v) ? v : 'padrao'; }
const CARD_STYLES = [
  ['padrao','✨','Padrão','O cartão limpo aprovado, sombra suave'],
  ['glass','🪟','Glass','Vidro fosco translúcido com desfoque'],
  ['hyperos','📱','HyperOS','Arredondado em degradê suave, estilo HyperOS 3'],
  ['neon','💡','Neon','Fundo escuro com brilho na cor de cada cartão'],
  ['minimalista','◻️','Minimalista','Plano, limpo e sem sombra'],
  ['premium','👑','Premium','Preto e dourado, sofisticado'],
  ['colorido','🌈','Colorido','Cada cartão inteiro na sua cor, em degradê']
];
const CARD_SIZES = [
  ['pequeno','🤏','Pequeno','Mais cartões na tela'],
  ['medio','🃏','Médio','O tamanho atual'],
  ['grande','🔎','Grande','Números bem grandes, fácil de ler']
];
// [id, nome, cor inicial, cor final] — as cores padrão de cada cartão do painel
const KPI_CARDS = [
  ['osAbertas','OS abertas','#0b6fd6','#19c2e6'],
  ['prontas','Prontas p/ entrega','#059669','#34d399'],
  ['saldo','Saldo do mês','#0d9488','#2dd4bf'],
  ['receber','A receber','#ea580c','#fbbf24'],
  ['vendas','Vendas do mês','#7c3aed','#c084fc'],
  ['estoque','Valor em estoque','#be185d','#fb7185'],
  // cartões extras da galeria: começam ocultos, ele coloca se quiser
  ['clientes','Clientes','#db2777','#f9a8d4','extra'],
  ['estoqueBaixo','Estoque baixo','#b45309','#f59e0b','extra'],
  ['aPagar','A pagar','#c81e1e','#f87171','extra'],
  ['visitasHoje','Visitas de hoje','#6d28d9','#a78bfa','extra'],
  ['noticias','Notícias de tecnologia','#0284c7','#38bdf8','extra'],
  ['clima','Clima','#0891b2','#67e8f9','extra']
];
const KPI_EXTRA = KPI_CARDS.filter(c => c[4] === 'extra').map(([id]) => id);
let cardsEditMode = false;
const PANEL_CARDS = [
  ['ia','✨ Análise da bancada com IA'],
  ['backup','💾 Backup automático'],
  ['osAndamento','🧾 OS em andamento'],
  ['fluxo','📊 Fluxo de caixa'],
  ['agenda','📅 Agenda'],
  ['apagar','💸 A pagar em breve']
];
function cardStyleOf() { const v = (DB.settings || {}).cardStyle; return CARD_STYLES.some(([id]) => id === v) ? v : 'padrao'; }
function cardSizeOf() { const v = (DB.settings || {}).cardSize; return CARD_SIZES.some(([id]) => id === v) ? v : 'medio'; }
function validHex(v) { return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : ''; }
function cardColorsOf(src) {
  const raw = (src || DB.settings || {}).cardColors || {};
  const out = {};
  for (const [id] of KPI_CARDS) { const c = validHex(raw[id]); if (c) out[id] = c; }
  return out;
}
function kpiOrderOf(src) {
  const raw = Array.isArray((src || DB.settings || {}).kpiOrder) ? (src || DB.settings || {}).kpiOrder : [];
  const valid = KPI_CARDS.map(([id]) => id);
  const order = [...new Set(raw.filter(id => valid.includes(id)))];
  for (const id of valid) if (!order.includes(id)) order.push(id);
  return order;
}
function hiddenOf(key, valid, src) {
  const raw = Array.isArray((src || DB.settings || {})[key]) ? (src || DB.settings || {})[key] : [];
  return [...new Set(raw.filter(id => valid.includes(id)))];
}
function kpiHiddenOf(src) {
  const st = src || DB.settings || {};
  const raw = st.kpiHidden;
  if (!Array.isArray(raw)) return [...KPI_EXTRA]; // extras começam fora do painel
  const hidden = hiddenOf('kpiHidden', KPI_CARDS.map(([id]) => id), src);
  // Quem já tinha cards salvos antes da galeria não vê os extras de repente:
  // eles só entram quando a pessoa adiciona (aí kpiGalleryV vira 2).
  if (st.kpiGalleryV !== 2) for (const id of KPI_EXTRA) if (!hidden.includes(id)) hidden.push(id);
  return hidden;
}
function kpiSizesOf(src) {
  const raw = (src || DB.settings || {}).kpiSizes || {};
  const out = {};
  for (const [id] of KPI_CARDS) {
    const v = raw[id]; if (!v || typeof v !== 'object') continue;
    const span = Math.min(3, Math.max(1, Math.round(Number(v.span) || 1)));
    const h = Math.round(Number(v.h) || 0);
    out[id] = {span, h: h ? Math.min(380, Math.max(110, h)) : 0};
  }
  return out;
}
function kpiSizeOf(id) { return kpiSizesOf()[id] || {span: id === 'noticias' ? 2 : 1, h: 0}; }
function panelHiddenOf(src) { return hiddenOf('panelHidden', PANEL_CARDS.map(([id]) => id), src); }
function panelHideAttr(id) { return panelHiddenOf().includes(id) ? ' style="display:none"' : ''; }
function kpiMeta(id) { return KPI_CARDS.find(([x]) => x === id) || KPI_CARDS[0]; }
function kpiColors(id) {
  const [, , c1, c2] = kpiMeta(id);
  const custom = cardColorsOf()[id];
  return custom ? [custom, ''] : [c1, c2];
}
function kpiGradient(id) {
  const [c1, c2] = kpiColors(id);
  return c2 ? `linear-gradient(135deg,${c1},${c2})` : `linear-gradient(135deg,${c1},color-mix(in srgb,${c1} 52%,#ffffff))`;
}
function kpiVars(id) {
  const [c1, c2] = kpiColors(id);
  return `--kpi-c1:${c1};--kpi-c2:${c2 || `color-mix(in srgb,${c1} 52%,#ffffff)`};--kpi-color:${c1}`;
}
function appearanceOf(s) {
  s = s || {};
  const num = (v, d, lo, hi) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
  return {
    visualStyle: VISUAL_STYLES.some(([id]) => id === s.visualStyle) ? s.visualStyle : 'padrao',
    iconSet: ICON_SETS.some(([id]) => id === s.iconSet) ? s.iconSet : 'colorido',
    heroStyle: HERO_STYLES.some(([id]) => id === s.heroStyle) ? s.heroStyle : 'notebook',
    actionStyle: ACTION_STYLES.some(([id]) => id === s.actionStyle) ? s.actionStyle : 'padrao',
    cardStyle: CARD_STYLES.some(([id]) => id === s.cardStyle) ? s.cardStyle : 'padrao',
    cardSize: CARD_SIZES.some(([id]) => id === s.cardSize) ? s.cardSize : 'medio',
    cardColors: cardColorsOf(s),
    kpiOrder: kpiOrderOf(s),
    kpiHidden: kpiHiddenOf(s),
    panelHidden: panelHiddenOf(s),
    kpiSizes: kpiSizesOf(s),
    cardRadius: num(s.cardRadius, 20, 4, 36),
    shadowLevel: num(s.shadowLevel, 35, 0, 100),
    glassOpacity: num(s.glassOpacity, 62, 25, 92),
    fontScale: num(s.fontScale, 100, 88, 118),
    density: s.density === 'compacto' ? 'compacto' : 'confortavel'
  };
}
function applyTheme() {
  const s = DB.settings || {};
  let t = THEMES.find(x => x[0] === s.themePreset) || THEMES[0];
  const c1 = s.themeCustom1 || t[1], c2 = s.themeCustom2 || t[2], c3 = s.themeCustom3 || t[3];
  const r = document.documentElement.style;
  r.setProperty('--p1', c1); r.setProperty('--p2', c2); r.setProperty('--p3', c3);
  const pref = COLOR_MODES.some(([id]) => id === s.colorMode) ? s.colorMode : 'sistema';
  const eff = pref === 'sistema' ? (systemPrefersDark() ? 'escuro' : 'claro') : pref;
  document.documentElement.dataset.colorMode = pref;
  document.documentElement.dataset.theme = eff === 'escuro' ? 'dark' : 'light';
  try { localStorage.setItem('landimColorMode', pref); } catch (e) {}
  document.documentElement.style.colorScheme = eff === 'escuro' ? 'dark' : 'light';
  const ap = appearanceOf(s);
  document.documentElement.dataset.style = ap.visualStyle;
  document.documentElement.dataset.icons = ap.iconSet;
  document.documentElement.dataset.hero = ap.heroStyle;
  document.documentElement.dataset.actions = ap.actionStyle;
  document.documentElement.dataset.cards = ap.cardStyle;
  document.documentElement.dataset.cardSize = ap.cardSize;
  document.documentElement.dataset.density = ap.density;
  const cardSizeVars = {pequeno: ['13px', '24px', '190px', '16px'], medio: ['18px', '32px', '230px', '20px'], grande: ['24px', '39px', '272px', '25px']}[ap.cardSize];
  r.setProperty('--kpi-pad', cardSizeVars[0]);
  r.setProperty('--kpi-value-size', cardSizeVars[1]);
  r.setProperty('--kpi-min', cardSizeVars[2]);
  r.setProperty('--card-pad', cardSizeVars[3]);
  r.setProperty('--radius', ap.cardRadius + 'px');
  r.setProperty('--shadow-alpha', String(ap.shadowLevel / 100 * 0.28));
  r.setProperty('--glass-alpha', String(ap.glassOpacity / 100));
  r.setProperty('--font-scale', String(ap.fontScale / 100));
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', eff === 'escuro' ? '#07111f' : c1);
}
const COLOR_MODES = [['claro','☀️','Claro'],['escuro','🌙','Escuro'],['sistema','🖥️','Seguir o Windows']];
function colorModePref() {
  const m = DB.settings && DB.settings.colorMode;
  return COLOR_MODES.some(([id]) => id === m) ? m : 'sistema';
}
function systemPrefersDark() {
  return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
}
function effectiveColorMode() {
  const pref = colorModePref();
  return pref === 'sistema' ? (systemPrefersDark() ? 'escuro' : 'claro') : pref;
}
function colorModeMeta(mode) { return COLOR_MODES.find(([id]) => id === mode) || COLOR_MODES[2]; }
function colorModeQuick(variant) {
  if (!isAdmin()) return '';
  const pref = colorModePref(), eff = effectiveColorMode();
  const [, ic, label] = colorModeMeta(pref);
  const next = pref === 'claro' ? 'escuro' : pref === 'escuro' ? 'sistema' : 'claro';
  const title = `Aparência: ${label}${pref === 'sistema' ? ' (' + (eff === 'escuro' ? 'escuro agora' : 'claro agora') + ')' : ''}. Toque para mudar para ${colorModeMeta(next)[2]}.`;
  return `<button type="button" class="color-mode-quick color-mode-${variant || 'desktop'}" data-variant="${variant || 'desktop'}" onclick="cycleColorMode()" title="${title}" aria-label="${title}"><span aria-hidden="true">${ic}</span>${variant === 'mobile' ? '' : `<b>${label}</b>`}</button>`;
}
function colorModeSegmentedHtml() {
  if (!isAdmin()) return '';
  const pref = colorModePref();
  return `<span class="color-mode-segmented" role="group" aria-label="Claro, escuro ou seguir o Windows">${COLOR_MODES.map(([id, ic, label]) =>
    `<button type="button" class="color-mode-seg-btn ${pref === id ? 'active' : ''}" data-mode="${id}" aria-pressed="${pref === id}" onclick="setColorMode('${id}')" title="${label}">${ic}<span class="cm-label">${id === 'sistema' ? 'Windows' : label}</span></button>`).join('')}</span>`;
}
function refreshColorModeButtons() {
  document.querySelectorAll('.color-mode-seg-btn').forEach(btn => {
    const active = btn.dataset.mode === colorModePref();
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
  document.querySelectorAll('.color-mode-quick').forEach(btn => {
    const tmp = document.createElement('div');
    tmp.innerHTML = colorModeQuick(btn.dataset.variant || 'desktop');
    if (tmp.firstElementChild) btn.replaceWith(tmp.firstElementChild);
  });
}
async function setColorMode(mode) {
  if (!COLOR_MODES.some(([id]) => id === mode)) mode = 'sistema';
  if (!isAdmin()) return notifyUser('Só o administrador pode mudar a aparência do sistema.');
  DB.settings = Object.assign({}, DB.settings, {colorMode: mode});
  applyTheme(); refreshColorModeButtons();
  try {
    await api('/api/settings', {method: 'POST', body: JSON.stringify(DB.settings)});
    await loadAll(); render();
    notifyUser(`Aparência salva: ${colorModeMeta(mode)[1]} ${colorModeMeta(mode)[2]}${mode === 'sistema' ? ' (' + (effectiveColorMode() === 'escuro' ? 'escuro agora' : 'claro agora') + ')' : ''} ✅`);
  } catch (e) { notifyUser('Não consegui salvar a aparência: ' + e.message); await loadAll().catch(() => {}); render(); }
}
function cycleColorMode() {
  const pref = colorModePref();
  setColorMode(pref === 'claro' ? 'escuro' : pref === 'escuro' ? 'sistema' : 'claro');
}
if (window.matchMedia) {
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  const onSystemColorChange = () => { if (colorModePref() === 'sistema') { applyTheme(); refreshColorModeButtons(); } };
  if (mq.addEventListener) mq.addEventListener('change', onSystemColorChange);
  else if (mq.addListener) mq.addListener(onSystemColorChange);
}

// ---------- Usuários e permissões ----------
const PERM_LABELS = {painel:'Painel', ordens:'Ordens de serviço', agenda:'Agenda de visitas', lembretes:'Lembretes preventivos', clientes:'Clientes', servicos:'Serviços', estoque:'Estoque', bios:'Banco de BIOS', boardviews:'Boardviews', telegram:'Telegram', vendas:'Vendas', financeiro:'Financeiro', relatorios:'Relatórios', emprestimos:'Peças emprestadas', feira:'Feira de usados', equipe:'Equipe', contratos:'Contratos', marketing:'Marketing'};
const ROLE_LABELS = {admin:'Administrador', tecnico:'Técnico', atendimento:'Atendimento', financeiro:'Financeiro'};
const ROLE_PRESETS_JS = {
  admin: Object.keys(PERM_LABELS),
  tecnico: ['painel','ordens','agenda','lembretes','clientes','servicos','estoque','bios','boardviews','emprestimos','feira','equipe'],
  atendimento: ['painel','ordens','agenda','lembretes','clientes','vendas','feira','marketing','equipe'],
  financeiro: ['painel','ordens','clientes','vendas','financeiro','relatorios','contratos']
};
function currentUser() { return DB.currentUser || {id:'admin', name:'Administrador', username:'admin', role:'admin', permissions:['*']}; }
function isAdmin() { return currentUser().role === 'admin'; }
function canAccess(pg) {
  if (pg === 'config' || pg === 'logs') return isAdmin();
  const u = currentUser();
  if (u.role === 'admin') return true;
  if (pg === 'gestao') return Array.isArray(u.permissions) && u.permissions.some(x => ['equipe','contratos','marketing','financeiro'].includes(x));
  return Array.isArray(u.permissions) && u.permissions.includes(pg);
}
function logoImg(size) {
  const px = size || 84;
  return `<img class="brand-logo" src="${esc(brandLogoSrc())}" alt="${esc(brandName())}" width="${px}" height="${px}">`;
}
function icon(name, size) {
  const paths = {
    painel:'<path d="M4 11 12 4l8 7"/><path d="M6 9.5V20h12V9.5"/><path d="M10 20v-5h4v5"/>',
    os:'<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4a3 3 0 0 1 6 0M9 11h6M9 15h4"/>',
    vendas:'<circle cx="9" cy="20" r="1.6"/><circle cx="17" cy="20" r="1.6"/><path d="M3 3h2l2.4 12.2a1.5 1.5 0 0 0 1.5 1.2h7.9a1.5 1.5 0 0 0 1.5-1.2L20 7H6"/>',
    financeiro:'<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10h18M7 15h4"/>',
    mais:'<path d="M4 7h16M4 12h16M4 17h16"/>',
    check:'<path d="M4 12.5 9.5 18 20 6.5"/>',
    chart:'<path d="M4 19V5M4 19h16M8 15l4-5 3 3 5-7"/>',
    box:'<path d="M12 3 21 8v8l-9 5-9-5V8z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
    backup:'<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5"/><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
    bell:'<path d="M18 9a6 6 0 1 0-12 0c0 6-2.5 7-2.5 7h17S18 15 18 9"/><path d="M10 20a2.2 2.2 0 0 0 4 0"/>',
    edit:'<path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17z"/><path d="m13.5 6.5 3 3"/>',
    trash:'<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>',
    up:'<circle cx="12" cy="12" r="9"/><path d="M12 16V8M8 12l4-4 4 4"/>',
    whatsapp:'<path d="M20.5 11.8a8.5 8.5 0 0 1-12.6 7.4L3 21l1.9-4.7A8.5 8.5 0 1 1 20.5 11.8z"/><path d="M8.8 7.6c.2-.5.5-.5.8-.5h.7c.2 0 .5 0 .6.5l.8 1.9c.1.2 0 .4-.1.6l-.6.7a6.8 6.8 0 0 0 3.2 3.2l.7-.6c.2-.1.4-.2.6-.1l1.9.8c.5.1.5.4.5.6v.7c0 .6-.5 1.1-1.1 1.2-4.9.4-9.4-4.1-9-9 .1-.6.6-1.1 1.2-1.1z" fill="currentColor" stroke="none"/>',
    mail:'<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m3.5 7 8.5 6 8.5-6"/>',
    money:'<circle cx="12" cy="12" r="9"/><path d="M12 6.5v11M15 8.8c-.6-.8-1.7-1.2-3-1.2-1.8 0-3 .9-3 2.1 0 3 6 1.7 6 4 0 1.3-1.3 2.2-3 2.2-1.4 0-2.6-.6-3.2-1.5"/>',
    eye:'<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    download:'<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
    print:'<path d="M7 8V4h10v4"/><rect x="4" y="8" width="16" height="8" rx="2"/><path d="M7 13h10v7H7z"/>',
    x:'<path d="M6 6l12 12M18 6L6 18"/>',
    calendar:'<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    pin:'<path d="M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11z"/><circle cx="12" cy="10" r="2.6"/>',
    globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.7 3.8 9S14.5 18.4 12 21c-2.5-2.6-3.8-5.7-3.8-9S9.5 5.6 12 3z"/>',
    plug:'<path d="M9 7V3M15 7V3M7 7h10v4a5 5 0 0 1-10 0zM12 16v5"/>',
    chip:'<rect x="7" y="7" width="10" height="10" rx="2"/><path d="M10 7V4M14 7V4M10 20v-3M14 20v-3M7 10H4M7 14H4M20 10h-3M20 14h-3"/>',
    puzzle:'<path d="M10 4a2 2 0 1 1 4 0h6v6a2 2 0 1 0 0 4v6h-6a2 2 0 1 0-4 0H4v-6a2 2 0 1 1 0-4V4z"/>',
    ordens:'<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4a3 3 0 0 1 6 0M9 11h6M9 15h4"/>',
    agenda:'<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M3 10h18M8 3v4M16 3v4M7.5 14h3M13.5 14h3M7.5 17.5h3"/>',
    lembretes:'<path d="M18 9a6 6 0 1 0-12 0c0 6-2.5 7-2.5 7h17S18 15 18 9"/><path d="M10 20a2.2 2.2 0 0 0 4 0"/>',
    clientes:'<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.6-3 2.8-4.5 5.5-4.5s4.9 1.5 5.5 4.5"/><circle cx="17" cy="9" r="2.6"/><path d="M16.2 14.6c2.2.3 3.8 1.7 4.3 4.4"/>',
    servicos:'<path d="M14.7 6.3a4.5 4.5 0 0 0-6 5.6L3 17.6V21h3.4l5.7-5.7a4.5 4.5 0 0 0 5.6-6l-3 3-2.4-.6-.6-2.4z"/>',
    estoque:'<path d="M12 3 21 8v8l-9 5-9-5V8z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
    bios:'<rect x="7" y="7" width="10" height="10" rx="2"/><path d="M10 7V4M14 7V4M10 20v-3M14 20v-3M7 10H4M7 14H4M20 10h-3M20 14h-3"/><rect x="10.2" y="10.2" width="3.6" height="3.6" rx="1"/>',
    boardviews:'<rect x="4" y="4" width="16" height="16" rx="2"/><circle cx="9" cy="9" r="1.6"/><circle cx="15" cy="15" r="1.6"/><path d="M9 10.6V15h4.4M15 13.4V9h-4.4"/>',
    telegram:'<path d="M21 3 10.5 13.5M21 3l-6.8 18-3.7-7.5L3 9.8z"/>',
    emprestimos:'<path d="M7 8h11l-3-3M17 16H6l3 3"/>',
    feira:'<path d="M4 4h7l9 9-7 7-9-9z"/><circle cx="8.5" cy="8.5" r="1.6"/>',
    relatorios:'<path d="M4 20h16"/><rect x="6" y="11" width="3.4" height="9" rx="1"/><rect x="11" y="7" width="3.4" height="13" rx="1"/><rect x="16" y="14" width="3.4" height="6" rx="1"/>',
    logs:'<path d="M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M9 8h6M9 12h6M9 16h4"/>',
    receipt:'<path d="M6 3h12v18l-2-1.5L14 21l-2-1.5L10 21l-2-1.5L6 21z"/><path d="M9 8h6M9 12h6"/>',
    tag:'<path d="M4 4h7l9 9-7 7-9-9z"/><circle cx="8.5" cy="8.5" r="1.6"/>',
    qr:'<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20v.01M17 17h3v3h-3z"/>',
    search:'<circle cx="11" cy="11" r="7"/><path d="m20 20-3.8-3.8"/>',
    config:'<path d="M4 7h8M18 7h2M4 12h2M12 12h8M4 17h10M20 17h0"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="12" r="2.2"/><circle cx="17" cy="17" r="2.2"/>'
  };
  return `<svg class="ic" viewBox="0 0 24 24" width="${size||22}" height="${size||22}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]||paths.painel}</svg>`;
}
async function api(path, opts) {
  const o = Object.assign({headers: {'Content-Type': 'application/json'}}, opts || {});
  let timer = null;
  if ((!o.method || o.method === 'GET') && window.AbortController && !o.signal) {
    const ctrl = new AbortController();
    o.signal = ctrl.signal;
    timer = setTimeout(() => ctrl.abort(), 30000);
  }
  let r;
  try { r = await fetch(path, o); }
  catch (e) {
    if (timer) clearTimeout(timer);
    throw new Error(e && e.name === 'AbortError'
      ? 'O servidor demorou demais para responder. Confira a internet e toque em tentar de novo.'
      : 'Não consegui falar com o servidor. Confira a internet e toque em tentar de novo.');
  }
  if (timer) clearTimeout(timer);
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || 'Erro ' + r.status);
  return data;
}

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
  if(typeof s!=='string' || s.length>4000 || s.startsWith('data:') || !mojibakeCount(s)) return s;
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
const MOJIBAKE_SKIP_KEYS=new Set(['photoUrl','imageUrl','equipmentImageUrl','photoBefore','photoAfter','signature','techSignature','portalToken','portalShortCode','modelPhoto']);
function fixMojibakeDeep(v,key){
  if(typeof v==='string') return MOJIBAKE_SKIP_KEYS.has(key)?v:fixMojibakeText(v);
  if(Array.isArray(v)){ for(let i=0;i<v.length;i++) v[i]=fixMojibakeDeep(v[i],key); return v; }
  if(v && typeof v==='object'){ for(const k of Object.keys(v)) v[k]=fixMojibakeDeep(v[k],k); return v; }
  return v;
}

function fixMojibakeDb(){ try{ DB=fixMojibakeDeep(DB); }catch(e){} }

async function loadAll() { DB = await api('/api/all'); fixMojibakeDb(); cacheBrand(); applyTheme(); }
function clientName(id) { const c = DB.clients.find(x => x.id === id); return c ? c.name : '—'; }
function orderTotal(o) { return (o.items || []).reduce((s, i) => s + i.qty * i.unitCents, 0) - (o.discountCents || 0); }
function orderPayments(o) { return DB.finance.filter(f => f.orderId === o.id && f.kind === 'receita').slice().sort((a, b) => a.id - b.id); }
function orderPaid(o) { return orderPayments(o).filter(f => f.paidDate || f.orderPayment).reduce((s, f) => s + f.amountCents, 0); }
const PAY_METHODS = ['Pix', 'Cartão de Crédito', 'Cartão de Débito', 'Dinheiro', 'Boleto', 'Transferência'];
function paymentLabel(f) {
  if (!f || !f.paymentMethod) return '';
  return f.paymentMethod + (f.installmentTotal > 1 ? ` ${f.installmentNumber}/${f.installmentTotal}` : '');
}
function addMonths(dateStr, n) {
  const [y, m, d] = String(dateStr || today()).split('-').map(Number);
  const dt = new Date(y, (m - 1) + n, 1);
  const last = new Date(dt.getFullYear(), dt.getMonth() + 1, 0).getDate();
  dt.setDate(Math.min(d || 1, last));
  return dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0');
}
function addDays(dateStr, n) {
  const [y, m, d] = String(dateStr || today()).split('-').map(Number);
  const dt = new Date(y, m - 1, d + n);
  return dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0');
}
// Aviso de preventiva: aparece no sininho/painel a partir de 15 dias antes
// do vencimento (e continua aparecendo se vencer), para dar tempo de chamar
// o cliente e agendar a próxima limpeza + troca de pasta térmica.
const PREVENTIVE_ALERT_DAYS = 15;
function preventiveDueState(r, hoje) {
  const ref = hoje || today();
  const days = r && r.dueDate ? daysBetween(ref, r.dueDate) : null;
  const upcoming = !!(r && r.status === 'pendente' && r.dueDate && r.dueDate <= addDays(ref, PREVENTIVE_ALERT_DAYS));
  let label = 'Agendado';
  if (days !== null && days < 0) label = `Vencido há ${Math.abs(days)} dia${Math.abs(days) === 1 ? '' : 's'}`;
  else if (days === 0) label = 'Vence hoje';
  else if (days === 1) label = 'Vence amanhã';
  else if (days !== null && days <= PREVENTIVE_ALERT_DAYS) label = `Faltam ${days} dias`;
  else if (days !== null) label = `Faltam ${days} dias`;
  return {days, upcoming, label};
}

// ---------- Anexos da bancada: preventiva, BIOS e boardview ----------
// Acesso direto nas abas de Serviços e na OS para anexar/marcar o que é do
// serviço/equipamento, sem precisar caçar em outra tela.
let attachReturnOrderId = null;
let attachReturnServiceId = null;
function splitBrandModel(text) {
  const parts = String(text || '').trim().split(/\s+/).filter(Boolean);
  return {brand: parts[0] || '', model: parts.slice(1).join(' ')};
}
function orderAttachPrefill(o) {
  if (!o) return {};
  const bm = splitBrandModel(o.brandModel || o.equipment || '');
  return {orderId: o.id || null, clientId: o.clientId || null,
    equipment: [o.equipment, o.brandModel].filter(Boolean).join(' '),
    brand: bm.brand, model: bm.model || o.equipment || '', motherboard: ''};
}
function attachPreventive(prefill) {
  attachReturnOrderId = prefill && prefill.orderId ? prefill.orderId : null;
  attachReturnServiceId = prefill && prefill.serviceId ? prefill.serviceId : null;
  reminderForm(0, prefill || {});
}
function attachBios(prefill) {
  attachReturnOrderId = prefill && prefill.orderId ? prefill.orderId : null;
  attachReturnServiceId = prefill && prefill.serviceId ? prefill.serviceId : null;
  biosForm(0, prefill || {});
}
function attachBoardview(prefill) {
  attachReturnOrderId = prefill && prefill.orderId ? prefill.orderId : null;
  attachReturnServiceId = prefill && prefill.serviceId ? prefill.serviceId : null;
  boardviewForm(0, prefill || {});
}
function attachForOrder(kind, orderId) {
  const o = (DB.orders || []).find(x => x.id === orderId);
  const prefill = orderAttachPrefill(o);
  if (kind === 'preventiva') return attachPreventive(prefill);
  if (kind === 'bios') return attachBios(prefill);
  return attachBoardview(prefill);
}
function attachForService(kind, serviceId) {
  const s = (DB.services || []).find(x => x.id === serviceId) || {};
  const prefill = {serviceId: serviceId || null, serviceName: s.name || '',
    notes: s.name ? 'Serviço relacionado: ' + s.name : ''};
  if (kind === 'preventiva') return attachPreventive(prefill);
  if (kind === 'bios') return attachBios(prefill);
  return attachBoardview(prefill);
}
function finishAttachReturn() {
  const orderId = attachReturnOrderId, serviceId = attachReturnServiceId;
  attachReturnOrderId = null; attachReturnServiceId = null;
  render();
  if (orderId && (DB.orders || []).some(o => o.id === orderId)) orderDetail(orderId);
  else if (serviceId && (DB.services || []).some(s => s.id === serviceId)) serviceForm(serviceId);
}
function relatedToOrder(rows, o) {
  const needle = normalizeText([o.brandModel, o.equipment].filter(Boolean).join(' '));
  const tokens = needle.split(/[^a-z0-9]+/).filter(t => t.length >= 3);
  return (rows || []).filter(b => b.orderId === o.id || (tokens.length && tokens.some(t =>
    normalizeText([b.brand, b.model, b.motherboard].filter(Boolean).join(' ')).includes(t))));
}
// Botão de ação da OS: só ícone monocromático pequeno; o nome fica no
// tooltip (title + data-tooltip) e no aria-label. Salvar/Fechar mantêm nome.
function odIconBtn(label, iconName, onclick, extra) {
  return `<button type="button" class="btn od-icon-btn${extra ? ' ' + extra : ''}" title="${label}" aria-label="${label}" data-tooltip="${label}" onclick="${onclick}">${icon(iconName, 20)}</button>`;
}
// Botões de texto da descrição da OS: pequenos, limpos e monocromáticos,
// com ícone SVG (sem emoji nem círculo colorido do decorador automático).
function odTextBtn(label, iconName, onclick, extra) {
  return `<button type="button" class="btn od-text-btn${extra ? ' ' + extra : ''}" title="${label}" aria-label="${label}" onclick="${onclick}">${icon(iconName, 16)}<span>${label}</span></button>`;
}
function orderAttachSectionHtml(o) {
  // Sem listagem de BIOS/boardviews aqui (pedido do Rivaldo): só os botões.
  // Os bancos continuam intactos; buscar/anexar segue pelos botões abaixo.
  return `<section class="od-card od-sec"><div class="od-sec-head"><h3>🧰 Anexos do serviço / equipamento</h3></div>
  <p class="muted small">Marque a preventiva ou anexe a BIOS/boardview desta placa/equipamento — fica ligado a esta OS, sem listar os bancos aqui.</p>
  <p class="od-actions od-icon-actions" style="margin-top:10px">
    ${odIconBtn('Marcar preventiva', 'bell', `attachForOrder('preventiva',${o.id})`)}
    ${odIconBtn('Anexar BIOS', 'chip', `attachForOrder('bios',${o.id})`)}
    ${odIconBtn('Anexar boardview', 'puzzle', `attachForOrder('boardview',${o.id})`)}
    ${odIconBtn('Buscar no Banco de BIOS', 'search', `closeModal();biosSearch='${esc(o.brandModel || o.equipment || '')}';go('bios')`)}
    ${odIconBtn('Buscar boardviews', 'boardviews', `closeModal();boardviewSearch='${esc(o.brandModel || o.equipment || '')}';go('boardviews')`)}
  </p></section>`;
}
function serviceAttachButtons(s) {
  return `<span class="rowflex" style="flex-wrap:wrap">
    <button class="btn small ghost" title="Marcar preventiva deste serviço" onclick="event.stopPropagation();attachForService('preventiva',${s.id})">🔔 Preventiva</button>
    <button class="btn small ghost" title="Anexar BIOS relacionada" onclick="event.stopPropagation();attachForService('bios',${s.id})">💾 BIOS</button>
    <button class="btn small ghost" title="Anexar boardview relacionado" onclick="event.stopPropagation();attachForService('boardview',${s.id})">🧩 Boardview</button>
  </span>`;
}
// Agenda visível na página inicial, junto com os cards: próximos compromissos
// (visitas + preventivas) para analisar e adicionar sem sair do painel.
function agendaHomeHtml() {
  const hoje = today();
  const visitas = (DB.visits || []).filter(v => v.status === 'agendada' && v.date >= hoje)
    .slice().sort((a, b) => String(a.date + ' ' + (a.time || '')).localeCompare(String(b.date + ' ' + (b.time || ''))));
  const preventivas = (DB.reminders || []).filter(r => r.status === 'pendente')
    .slice().sort((a, b) => String(a.dueDate || '').localeCompare(String(b.dueDate || '')));
  const items = [
    ...visitas.map(v => ({date: v.date, html: visitRow(v)})),
    ...preventivas.map(r => { const st = preventiveDueState(r, hoje); return {date: r.dueDate, html: `<div class="os-row">
      <span class="badge ${st.days < 0 ? 'bad' : st.upcoming ? 'warn' : ''}">🔔 ${esc(st.label)}</span>
      <span class="os-row-main"><b>Preventiva · ${esc(clientName(r.clientId))}</b>
      <small>Limpeza + troca de pasta térmica · ${esc(r.equipment || 'Equipamento')} · vence ${fmtDate(r.dueDate)}${r.orderId ? ' · OS #' + r.orderId : ''}</small></span>
      <span class="rowflex" style="flex-wrap:wrap">
        <button class="btn small btn-whats" onclick="whatsReminder(${r.id})">${icon('whatsapp',18)}<span>WhatsApp</span></button>
        <button class="btn small" onclick="googleCalendarReminder(${r.id})">${icon('calendar',18)}<span>Google Agenda</span></button>
        <button class="btn small ghost" onclick="downloadReminderIcs(${r.id})">${icon('download',18)}<span>.ics</span></button>
        <button class="btn small ghost btn-open" aria-label="Editar lembrete" title="Editar lembrete" onclick="reminderForm(${r.id})">${icon('edit',17)}<span>Editar</span></button>
      </span></div>`}; })
  ].sort((a, b) => String(a.date || '').localeCompare(String(b.date || ''))).slice(0, 6);
  // Calendário do mês atual com dias marcados
  const now = new Date(), y = now.getFullYear(), mo = now.getMonth();
  const marks = {};
  (DB.visits||[]).filter(v=>v.status==='agendada').forEach(v=>{(marks[v.date]=marks[v.date]||[]).push('visita');});
  (DB.reminders||[]).filter(r=>r.status==='pendente').forEach(r=>{(marks[r.dueDate]=marks[r.dueDate]||[]).push('preventiva');});
  const first = new Date(y, mo, 1), days = new Date(y, mo+1, 0).getDate();
  let cells = '';
  for (let i=0;i<first.getDay();i++) cells += '<span class="cal-day empty"></span>';
  for (let d=1; d<=days; d++) {
    const iso = y+'-'+String(mo+1).padStart(2,'0')+'-'+String(d).padStart(2,'0');
    const m = marks[iso]||[];
    cells += `<button type="button" class="cal-day ${iso===hoje?'today':''} ${m.length?'marked':''}" title="${fmtDate(iso)}${m.length?' · '+m.join(', '):''} — abrir agenda" onclick="go('agenda')">${d}${m.length?`<i class="cal-dots">${[...new Set(m)].map(t=>`<b class="cal-dot ${t}"></b>`).join('')}</i>`:''}</button>`;
  }
  const cal = `<div class="cal-box"><div class="cal-title">${now.toLocaleDateString('pt-BR',{month:'long',year:'numeric'})}</div>
    <div class="cal-week">${['D','S','T','Q','Q','S','S'].map(d=>`<span>${d}</span>`).join('')}</div>
    <div class="cal-grid">${cells}</div>
    <div class="cal-legend"><span><b class="cal-dot visita"></b> Visita</span><span><b class="cal-dot preventiva"></b> Preventiva</span></div></div>`;
  return `<div class="card agenda-home"><div class="rowflex" style="flex-wrap:wrap;justify-content:space-between">
    <span><h3 style="margin:0">📅 Agenda</h3>
    <span class="muted small">${visitas.length} visita(s) agendada(s) · ${preventivas.length} preventiva(s) pendente(s) — próximos compromissos aqui no painel.</span></span>
    <span class="rowflex" style="flex-wrap:wrap">
      <button class="btn small" onclick="visitForm()">＋ Nova visita</button>
      <button class="btn small" onclick="reminderForm()">＋ Preventiva</button>
      <button class="btn small ghost" onclick="go('agenda')">${icon('calendar',17)}<span>Ver agenda completa ›</span></button>
      <button class="btn small ghost" onclick="go('lembretes')">${icon('bell',17)}<span>Lembretes ›</span></button>
    </span></div>
    <div class="agenda-cols">${cal}<div class="agenda-list"><h4>Próximos compromissos</h4>
    ${items.length ? items.map(i => i.html).join('') : '<p class="muted">Nenhum compromisso próximo. Adicione uma visita ou uma preventiva pelos botões acima.</p>'}
    </div></div>
  </div>`;
}
function googleCalendarVisit(id) {
  const v = (DB.visits || []).find(x => x.id === id); if (!v) return;
  const day = String(v.date || today()).replace(/-/g, '');
  const [hh, mm] = String(v.time || '09:00').split(':');
  const start = day + 'T' + String(hh || '09').padStart(2, '0') + String(mm || '00').padStart(2, '0') + '00';
  const endHour = String(Math.min(23, (parseInt(hh, 10) || 9) + 1)).padStart(2, '0');
  const end = day + 'T' + endHour + String(mm || '00').padStart(2, '0') + '00';
  const empresa = brandName();
  const url = 'https://calendar.google.com/calendar/render?action=TEMPLATE'
    + '&text=' + encodeURIComponent('Visita · ' + clientName(v.clientId) + (v.orderId ? ' · OS #' + v.orderId : ''))
    + '&dates=' + start + '/' + end
    + '&ctz=' + encodeURIComponent('America/Sao_Paulo')
    + '&details=' + encodeURIComponent([v.notes || '', empresa].filter(Boolean).join('\n'))
    + (v.address ? '&location=' + encodeURIComponent(v.address) : '');
  window.open(url, '_blank');
}

const STATUS = {aberta: 'Aberta', aguardando_aprovacao: 'Aguardando aprovação', em_reparo: 'Em reparo', aguardando_peca: 'Aguardando peça', pronta: 'Pronta', entregue: 'Entregue', orcamento_recusado: 'Orçamento recusado', cancelada: 'Cancelada'};
const OPEN_STATUS = ['aberta', 'aguardando_aprovacao', 'em_reparo', 'aguardando_peca', 'pronta'];
function statusBadge(s, clickable) {
  const cls = s === 'entregue' ? 'ok' : (s === 'cancelada' || s === 'orcamento_recusado') ? 'bad' : (s === 'pronta' || s === 'aguardando_aprovacao') ? 'warn' : '';
  if (clickable) return `<button type="button" class="badge badge-btn ${cls}" title="Ver OS com status ${STATUS[s] || s}" onclick="event.stopPropagation();closeModal();goOrders('${s}')">${STATUS[s] || s}</button>`;
  return `<span class="badge ${cls}">${STATUS[s] || s}</span>`;
}

// Barra de status/progresso da OS (pedido do Rivaldo, 25/12): mostra em que
// etapa a ordem está, usando só os status reais do sistema, sem mudar regra
// nenhuma. Fluxo: Aberta → Aguardando aprovação → Em reparo (aguardando peça
// é espera dentro do reparo) → Pronta → Entregue. Cancelada/orçamento
// recusado aparecem à parte, em vermelho, sem progresso.
const OS_STAGES = ['Aberta', 'Aprovação', 'Reparo', 'Pronta', 'Entregue'];
const OS_STAGE_OF = {aberta: 1, aguardando_aprovacao: 2, em_reparo: 3, aguardando_peca: 3, pronta: 4, entregue: 5};
function osStatusBar(status, detailed) {
  const label = STATUS[status] || status || '';
  if (status === 'cancelada' || status === 'orcamento_recusado')
    return `<div class="os-statusbar os-statusbar-bad" role="img" aria-label="Status da OS: ${esc(label)}"><span class="os-statusbar-track"><i style="width:100%"></i></span><small>${esc(label)}</small></div>`;
  const stage = OS_STAGE_OF[status] || 1;
  const pct = Math.round(stage / OS_STAGES.length * 100);
  const wait = status === 'aguardando_peca' || status === 'aguardando_aprovacao';
  const cls = 'os-statusbar' + (status === 'entregue' ? ' os-statusbar-ok' : wait ? ' os-statusbar-wait' : '');
  if (!detailed)
    return `<div class="${cls}" role="img" aria-label="Status da OS: ${esc(label)}, etapa ${stage} de ${OS_STAGES.length}"><span class="os-statusbar-track"><i style="width:${pct}%"></i></span><small>Etapa ${stage}/${OS_STAGES.length} · ${esc(label)}</small></div>`;
  return `<div class="${cls} os-statusbar-detail" role="img" aria-label="Status da OS: ${esc(label)}, etapa ${stage} de ${OS_STAGES.length}">
    <span class="os-statusbar-track"><i style="width:${pct}%"></i></span>
    <span class="os-statusbar-steps">${OS_STAGES.map((s, i) => `<span class="${i + 1 < stage ? 'done' : i + 1 === stage ? 'now' : ''}"><i></i>${s}</span>`).join('')}</span>
    ${status === 'aguardando_peca' ? '<small>⏳ Aguardando peça para continuar o reparo</small>' : ''}
  </div>`;
}
function enlargePhoto(src, title) {
  if (!src) return;
  modal(`<h2>${esc(title || 'Foto')}</h2><p class="center"><img class="photo-large" src="${esc(src)}" alt="${esc(title || 'Foto')}"></p>
  <p class="rowflex"><button class="btn ghost" onclick="closeModal()">Fechar</button></p>`);
}
function focusQty(id) { const e = document.getElementById(id); if (e) { e.focus(); e.select(); } }
function goConfigIa() { configTab = 'ia'; go('config'); }
function copyVar(v) { if (navigator.clipboard) navigator.clipboard.writeText(v); notifyUser('Variável ' + v + ' copiada — cole no texto da mensagem.'); }

// ---------- Notificações (sininho de pendências) ----------
function notificationGroups() {
  const hoje = today();
  const estoque = (DB.products || [])
    .filter(p => p.active !== 0 && (p.stock || 0) <= (p.minStock || 0))
    .slice()
    .sort((a, b) => (a.stock || 0) - (b.stock || 0) || String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR'))
    .map(p => ({
      type: 'estoque', id: p.id, icon: '📦',
      title: p.name || 'Produto sem nome',
      detail: (p.stock || 0) <= 0
        ? `Estoque zerado · mínimo ${p.minStock || 0}`
        : `Estoque baixo · ${p.stock} em estoque · mínimo ${p.minStock || 0}`,
      meta: `${p.stock || 0} un.`
    }));
  const ordens = (DB.orders || [])
    .filter(o => !['entregue', 'cancelada', 'orcamento_recusado'].includes(o.status) && o.dueDate && o.dueDate < hoje)
    .slice()
    .sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)) || a.id - b.id)
    .map(o => ({
      type: 'ordens', id: o.id, icon: '🔧',
      title: `OS #${o.id} · ${clientName(o.clientId)}`,
      detail: `${[o.equipment, o.brandModel].filter(Boolean).join(' ') || 'Equipamento'} · ${STATUS[o.status] || o.status}`,
      meta: `Atrasada · ${fmtDate(o.dueDate)}`
    }));
  const financeiro = (DB.finance || [])
    .filter(f => !f.paidDate && f.dueDate && f.dueDate < hoje)
    .slice()
    .sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)) || a.id - b.id)
    .map(f => ({
      type: 'financeiro', id: f.id, icon: f.kind === 'despesa' ? '💸' : '💰',
      title: f.description || (f.kind === 'despesa' ? 'Conta a pagar' : 'Conta a receber'),
      detail: `${f.kind === 'despesa' ? 'A pagar vencida' : 'A receber vencida'}${f.category ? ' · ' + f.category : ''}${f.clientId ? ' · ' + clientName(f.clientId) : ''}`,
      meta: `${money(f.amountCents)} · ${fmtDate(f.dueDate)}`
    }));
  const aprovacoes = (DB.orders || [])
    .filter(o => o.status === 'aguardando_aprovacao' || o.status === 'orcamento_recusado' ||
      (o.approval && o.approval.decision === 'aprovado' && daysBetween(String(o.approval.at).slice(0, 10), hoje) <= 7))
    .slice().sort((a, b) => b.id - a.id)
    .map(o => ({
      type: 'ordens', id: o.id,
      icon: o.status === 'aguardando_aprovacao' ? '⏳' : o.status === 'orcamento_recusado' ? '✕' : '✅',
      title: `OS #${o.id} · ${clientName(o.clientId)}`,
      detail: o.status === 'aguardando_aprovacao' ? 'Orçamento aguardando aprovação do cliente'
        : o.status === 'orcamento_recusado' ? `Orçamento recusado${o.approval && o.approval.name ? ' por ' + o.approval.name : ''}`
        : `Orçamento aprovado${o.approval && o.approval.name ? ' por ' + o.approval.name : ''} — em reparo`,
      meta: STATUS[o.status] || o.status
    }));
  const lembretes = (DB.reminders || [])
    .filter(r => preventiveDueState(r, hoje).upcoming)
    .slice().sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)))
    .map(r => {
      const st = preventiveDueState(r, hoje);
      return {
        type: 'lembretes', id: r.id, icon: '🔔',
        title: `Manutenção preventiva · ${clientName(r.clientId)}`,
        detail: `Está chegando a hora de outra preventiva (limpeza + pasta térmica) · ${r.equipment || 'Equipamento'}${r.orderId ? ' · OS #' + r.orderId : ''}`,
        meta: `${st.label} · ${fmtDate(r.dueDate)}`
      };
    });
  const visitas = (DB.visits || [])
    .filter(v => v.status === 'agendada' && v.date === hoje)
    .slice().sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')))
    .map(v => ({
      type: 'agenda', id: v.id, icon: '📍',
      title: `Visita hoje${v.time ? ' às ' + v.time : ''} · ${clientName(v.clientId)}`,
      detail: v.address || v.notes || 'Visita agendada',
      meta: v.time || 'hoje'
    }));
  const suporte = (DB.orders || [])
    .filter(o => (o.remoteSupport || []).some(e => e.status === 'aguardando'))
    .slice().sort((x, y) => y.id - x.id)
    .map(o => {
      const e = o.remoteSupport.find(x => x.status === 'aguardando');
      return {
        type: 'ordens', id: o.id, icon: '🖥️',
        title: `Suporte remoto aguardando · OS #${o.id} · ${clientName(o.clientId)}`,
        detail: `Cliente acionou o suporte${e && e.requestedAt ? ' em ' + new Date(e.requestedAt).toLocaleString('pt-BR') : ''} — abra a OS para conectar no RustDesk`,
        meta: 'aguardando'
      };
    });
  const pixCaiu = (DB.finance || [])
    .filter(f => f.mpPaymentId && f.paidDate && daysBetween(f.paidDate, hoje) <= 1)
    .slice().sort((a, b) => b.id - a.id)
    .map(f => ({
      type: 'ordens', id: f.orderId || 0, icon: '💰',
      title: `Pix caiu! ${money(f.amountCents)}${f.orderId ? ' · OS #' + f.orderId : ''}`,
      detail: `${f.description || 'Pagamento Mercado Pago'} · baixa automática feita`,
      meta: fmtDate(f.paidDate)
    }));
  const paradas = staleOrders().map(({o, days}) => ({
    type: 'ordens', id: o.id, icon: '⏳',
    title: `OS #${o.id} parada há ${days} dias · ${clientName(o.clientId)}`,
    detail: `${[o.equipment, o.brandModel].filter(Boolean).join(' ') || 'Equipamento'} · ${STATUS[o.status] || o.status}`,
    meta: `${days} dias`
  }));
  const emprestimos = (DB.loans || [])
    .filter(l => l.status !== 'devolvido' && l.dueDate && l.dueDate < hoje)
    .map(l => ({
      type: 'emprestimos', id: l.id, icon: '🔁',
      title: `Peça emprestada vencida: ${l.item || 'peça'}`,
      detail: `Com ${l.who || '—'} · saiu em ${fmtDate(l.loanDate)} · devolver até ${fmtDate(l.dueDate)}`,
      meta: 'vencida'
    }));
  return [
    {key: 'suporte', title: '🖥️ Suporte remoto aguardando', items: suporte},
    {key: 'pixcaiu', title: '💰 Pix caiu (Mercado Pago)', items: pixCaiu},
    {key: 'paradas', title: '⏳ OS paradas', items: paradas},
    {key: 'emprestimos', title: '🔁 Peças emprestadas vencidas', items: emprestimos},
    {key: 'aprovacoes', title: 'Aprovações de orçamento', items: aprovacoes},
    {key: 'lembretes', title: 'Lembretes de manutenção preventiva', items: lembretes},
    {key: 'visitas', title: 'Visitas de hoje', items: visitas},
    {key: 'estoque', title: 'Estoque baixo ou zerado', items: estoque},
    {key: 'ordens', title: 'OS atrasadas', items: ordens},
    {key: 'financeiro', title: 'Contas vencidas', items: financeiro}
  ];
}
function notificationCount() {
  return notificationGroups().reduce((total, group) => total + group.items.length, 0);
}
function notificationBell(extraClass) {
  const count = notificationCount();
  const label = count ? `Notificações: ${count} pendência${count === 1 ? '' : 's'}` : 'Notificações: nenhuma pendência';
  return `<button type="button" class="notify-btn ${extraClass || ''}" onclick="openNotifications()" aria-label="${label}" title="${label}">
    ${icon('bell', 24)}${count ? `<span class="notify-badge">${count > 99 ? '99+' : count}</span>` : ''}
  </button>`;
}

// ---------- Relógio 24h + previsão do tempo (barra superior) ----------
// Perto do sininho, na página inicial e nas demais telas. Clima gratuito do
// Open-Meteo (sem chave), com cache de 30 min; sem internet, o relógio segue
// normal e o clima fica discreto/indisponível, sem quebrar a tela. A cidade
// fica salva nas configurações (padrão: Minduri/MG).
const WEATHER_DEFAULT = {name: 'São Paulo', admin: 'São Paulo', country: 'Brasil', lat: -23.5505, lon: -46.6333};
const WEATHER_CACHE_MS = 30 * 60 * 1000;
const WEATHER_RETRY_MS = 5 * 60 * 1000; // falhou? espera 5 min, sem martelar a API
let weatherState = {key: '', at: 0, data: null, loading: false, error: false, nextTry: 0, stale: false};
function weatherValid(d) { return !!(d && isFinite(+d.temp)); }
function weatherAlert(d) {
  if (!weatherValid(d)) return '';
  const code = +d.code;
  if (code >= 95) return '⚠️ alerta: trovoada';
  if (code === 65 || code === 82) return '⚠️ alerta: chuva forte';
  if (+d.temp >= 35 || (d.max != null && +d.max >= 37)) return '⚠️ alerta: calor forte';
  if (d.wind != null && +d.wind >= 50) return '⚠️ alerta: vento forte';
  if (code === 45 || code === 48) return '⚠️ alerta: névoa';
  return '';
}
function hydrateWeatherCache(key) {
  // Última temperatura conhecida, guardada no aparelho: aparece na hora,
  // mesmo sem internet, em vez de ficar "--°" a cada redesenho da tela.
  try {
    const cached = JSON.parse(localStorage.getItem('landimWeatherCache') || 'null');
    if (cached && cached.key === key && weatherValid(cached.data)) {
      if (!weatherValid(weatherState.data) || weatherState.key !== key || (cached.at || 0) > weatherState.at)
        weatherState = {key, at: cached.at || 0, data: cached.data, loading: weatherState.loading,
          error: false, nextTry: weatherState.nextTry || 0,
          stale: Date.now() - (cached.at || 0) >= WEATHER_CACHE_MS};
      return true;
    }
  } catch (e) {}
  return false;
}
function weatherCity() {
  const st = DB.settings || {};
  if (st.weatherCity && isFinite(+st.weatherLat) && isFinite(+st.weatherLon))
    return {name: st.weatherCity, admin: st.weatherAdmin || '', country: st.weatherCountry || '', lat: +st.weatherLat, lon: +st.weatherLon};
  return Object.assign({}, WEATHER_DEFAULT);
}
function weatherCondition(code, isDay) {
  const map = {
    0: ['☀️', 'Céu limpo'], 1: ['🌤️', 'Predomínio de sol'], 2: ['⛅', 'Parcialmente nublado'],
    3: ['☁️', 'Nublado'], 45: ['🌫️', 'Névoa'], 48: ['🌫️', 'Névoa'],
    51: ['🌦️', 'Garoa leve'], 53: ['🌦️', 'Garoa'], 55: ['🌦️', 'Garoa forte'],
    56: ['🌦️', 'Garoa gelada'], 57: ['🌦️', 'Garoa gelada'],
    61: ['🌧️', 'Chuva leve'], 63: ['🌧️', 'Chuva'], 65: ['🌧️', 'Chuva forte'],
    66: ['🌧️', 'Chuva gelada'], 67: ['🌧️', 'Chuva gelada'],
    71: ['🌨️', 'Neve leve'], 73: ['🌨️', 'Neve'], 75: ['❄️', 'Neve forte'], 77: ['🌨️', 'Neve'],
    80: ['🌦️', 'Pancadas leves'], 81: ['🌧️', 'Pancadas de chuva'], 82: ['⛈️', 'Pancadas fortes'],
    85: ['🌨️', 'Pancadas de neve'], 86: ['🌨️', 'Pancadas de neve'],
    95: ['⛈️', 'Trovoada'], 96: ['⛈️', 'Trovoada com granizo'], 99: ['⛈️', 'Trovoada com granizo']
  };
  const found = map[code] || ['🌡️', 'Tempo'];
  if (!isDay && (code === 0 || code === 1)) return ['🌙', found[1]];
  return found;
}
function clockWeather(extraClass) {
  const city = weatherCity();
  const key = city.lat.toFixed(3) + ',' + city.lon.toFixed(3);
  if (!weatherValid(weatherState.data) || weatherState.key !== key) hydrateWeatherCache(key);
  const d = weatherState.key === key && weatherValid(weatherState.data) ? weatherState.data : null;
  return `<div class="clock-weather ${extraClass || ''}" title="Relógio e previsão do tempo">
    <span class="cw-clock"><b data-clock>--:--:--</b><small data-clock-date></small></span>
    <span class="cw-divider" aria-hidden="true"></span>
    <button type="button" class="cw-weather" onclick="openWeatherCity()" title="Previsão do tempo em ${esc(city.name)} — toque para trocar a cidade">
      <span class="cw-icon" data-weather-icon>${d ? esc(d.icon || '🌡️') : '🌡️'}</span>
      <span class="cw-main"><b><span data-weather-temp>${d ? Math.round(d.temp) + '°C' : '--°'}</span> <span class="cw-city">${esc(city.name)}</span></b>
      <small><span class="cw-cond" data-weather-cond>${d ? esc(d.cond || 'Tempo') : 'buscando o tempo…'}</span><span class="cw-minmax" data-weather-minmax>${d && d.min != null && d.max != null ? ` · ${Math.round(d.min)}°/${Math.round(d.max)}°` : ''}</span><span class="cw-alert" data-weather-alert>${d ? esc(weatherAlert(d)) : ''}</span></small></span>
    </button>
  </div>`;
}
function tickClock() {
  if (document.hidden) return;
  const now = new Date();
  const time = now.toLocaleTimeString('pt-BR', {hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false});
  const date = now.toLocaleDateString('pt-BR', {weekday: 'short', day: '2-digit', month: 'short'}).replace(/\./g, '');
  document.querySelectorAll('[data-clock]').forEach(el => { el.textContent = time; });
  document.querySelectorAll('[data-clock-date]').forEach(el => { el.textContent = date; });
  if (now.getSeconds() === 0) ensureWeather(false);
}
if (!window.__landimClockTimer) window.__landimClockTimer = setInterval(tickClock, 1000);
function paintWeather() {
  const d = weatherValid(weatherState.data) ? weatherState.data : null;
  document.querySelectorAll('[data-weather-icon]').forEach(el => { el.textContent = d ? d.icon : '🌡️'; });
  document.querySelectorAll('[data-weather-temp]').forEach(el => { el.textContent = d ? Math.round(d.temp) + '°C' : '--°'; });
  document.querySelectorAll('[data-weather-cond]').forEach(el => {
    el.textContent = d ? d.cond : (weatherState.error ? 'clima indisponível' : 'buscando o tempo…');
  });
  document.querySelectorAll('[data-weather-minmax]').forEach(el => {
    el.textContent = d && d.min != null && d.max != null ? ` · ${Math.round(d.min)}°/${Math.round(d.max)}°` : '';
  });
  document.querySelectorAll('[data-weather-alert]').forEach(el => {
    const alert = d ? weatherAlert(d) : '';
    el.textContent = alert ? ' · ' + alert : '';
  });
}
async function fetchJsonTimeout(url, ms) {
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), ms || 8000) : null;
  try {
    const r = await fetch(url, ctrl ? {signal: ctrl.signal} : {});
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  } finally { if (timer) clearTimeout(timer); }
}
async function ensureWeather(force) {
  const city = weatherCity();
  const key = city.lat.toFixed(3) + ',' + city.lon.toFixed(3);
  if (!weatherValid(weatherState.data) || weatherState.key !== key) hydrateWeatherCache(key);
  paintWeather(); // mostra já a última temperatura conhecida, sem piscar "--°"
  const fresh = weatherState.key === key && weatherValid(weatherState.data) && (Date.now() - weatherState.at < WEATHER_CACHE_MS);
  if (weatherState.loading) return;
  if (!force && fresh) return;
  if (!force && Date.now() < (weatherState.nextTry || 0)) return; // respiro após falha
  weatherState.loading = true;
  try {
    let data = null, at = Date.now(), stale = false;
    try {
      // Primeiro o servidor: ele guarda a última leitura (vale no celular,
      // no PC e mesmo se o aparelho limpar o cache do navegador).
      const j = await fetchJsonTimeout('/api/clima?lat=' + encodeURIComponent(city.lat) + '&lon=' + encodeURIComponent(city.lon), 9000);
      if (j && j.ok && weatherValid(j.data)) { data = j.data; at = j.at || at; stale = !!j.stale; }
      else throw new Error('clima do servidor indisponível');
    } catch (e1) {
      // Servidor antigo/sem rota: busca direto no Open-Meteo, como antes.
      const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + encodeURIComponent(city.lat)
        + '&longitude=' + encodeURIComponent(city.lon)
        + '&current=temperature_2m,weather_code,is_day,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1';
      const j = await fetchJsonTimeout(url, 8000);
      const cur = j.current || {};
      if (!isFinite(+cur.temperature_2m)) throw new Error('temperatura inválida');
      data = {temp: +cur.temperature_2m, code: cur.weather_code, isDay: cur.is_day,
        wind: cur.wind_speed_10m != null ? +cur.wind_speed_10m : null,
        min: j.daily && j.daily.temperature_2m_min ? j.daily.temperature_2m_min[0] : null,
        max: j.daily && j.daily.temperature_2m_max ? j.daily.temperature_2m_max[0] : null};
    }
    const [icon, cond] = weatherCondition(data.code, data.isDay);
    data = Object.assign({}, data, {icon: data.icon || icon, cond: data.cond || cond});
    // Leitura velha vinda do cache do servidor não apaga uma mais nova daqui.
    if (!(stale && weatherValid(weatherState.data) && weatherState.key === key && weatherState.at > at)) {
      weatherState = {key, at, data, loading: false, error: false, nextTry: 0, stale};
      try { localStorage.setItem('landimWeatherCache', JSON.stringify({key, at, data})); } catch (e) {}
    } else {
      weatherState.loading = false; weatherState.stale = true;
      weatherState.nextTry = Date.now() + WEATHER_RETRY_MS;
    }
  } catch (e) {
    // Sem internet/API fora: mantém a última temperatura conhecida na tela
    // e só tenta de novo depois do respiro, sem martelar a API.
    weatherState.loading = false;
    weatherState.nextTry = Date.now() + WEATHER_RETRY_MS;
    if (weatherState.key === key && weatherValid(weatherState.data)) {
      weatherState.error = false; weatherState.stale = true;
    } else {
      weatherState.error = true;
      if (weatherState.key !== key) weatherState.data = null;
      weatherState.key = key;
    }
  }
  paintWeather();
}
function openWeatherCity() {
  const city = weatherCity();
  const d = weatherState.data;
  modal(`<div class="notify-head">
      <div><h2>🌤️ Relógio e previsão do tempo</h2>
      <p class="muted">Agora em <b>${esc(city.name)}${city.admin ? ' · ' + esc(city.admin) : ''}</b>${d ? `: ${d.icon} <b>${Math.round(d.temp)}°C</b> · ${esc(d.cond)}${d.min != null && d.max != null ? ` · mínima ${Math.round(d.min)}° / máxima ${Math.round(d.max)}°` : ''}${weatherAlert(d) ? ` · <b>${esc(weatherAlert(d))}</b>` : ''}${weatherState.stale ? ' · <small>(última leitura guardada)</small>' : ''}` : ' — clima indisponível no momento (sem internet?)'}.</p></div>
      <button type="button" class="icon-btn" onclick="closeModal()" aria-label="Fechar">✕</button>
    </div>
    <label for="weather-city-search">Trocar a cidade</label>
    <div class="rowflex" style="flex-wrap:wrap">
      <input id="weather-city-search" type="text" placeholder="Ex.: São Paulo, Campinas, Belo Horizonte…" value="${esc(city.name)}"
        onkeydown="if(event.key==='Enter'){event.preventDefault();searchWeatherCity();}" style="flex:1;min-width:200px">
      <button type="button" class="btn" onclick="searchWeatherCity()">🔎 Buscar cidade</button>
    </div>
    <div id="weather-city-results"><p class="muted small">A cidade escolhida fica salva nas configurações e vale na nuvem e no programa local sincronizado. Fonte gratuita: Open-Meteo.</p></div>`);
  setTimeout(() => { const el = document.getElementById('weather-city-search'); if (el) el.focus(); }, 60);
}
async function searchWeatherCity() {
  const input = document.getElementById('weather-city-search');
  const box = document.getElementById('weather-city-results');
  const q = input ? input.value.trim() : '';
  if (!q || !box) return;
  box.innerHTML = '<p class="muted">Buscando cidades…</p>';
  try {
    const j = await fetchJsonTimeout('https://geocoding-api.open-meteo.com/v1/search?name=' + encodeURIComponent(q) + '&count=8&language=pt&format=json', 8000);
    const results = (j.results || []).map(r => ({name: r.name, admin: r.admin1 || '', country: r.country || '', lat: r.latitude, lon: r.longitude}));
    window.__weatherResults = results;
    box.innerHTML = results.length ? `<div class="notify-list" style="margin-top:12px">${results.map((r, i) => `
      <button type="button" class="notify-item" onclick="pickWeatherCity(${i})">
        <span class="notify-item-icon">📍</span>
        <span class="notify-item-main"><b>${esc(r.name)}</b><small>${esc([r.admin, r.country].filter(Boolean).join(' · '))}</small></span>
        <span class="notify-arrow">›</span>
      </button>`).join('')}</div>`
      : '<p class="muted">Nenhuma cidade encontrada com esse nome. Confira a escrita e tente de novo.</p>';
  } catch (e) {
    box.innerHTML = '<p class="muted">Não consegui buscar agora (sem internet?). O relógio continua normal e a cidade atual fica mantida.</p>';
  }
}
async function pickWeatherCity(index) {
  const r = (window.__weatherResults || [])[index];
  if (!r) return;
  try {
    const settings = Object.assign({}, DB.settings, {
      weatherCity: r.name, weatherAdmin: r.admin, weatherCountry: r.country,
      weatherLat: r.lat, weatherLon: r.lon});
    await api('/api/settings', {method: 'POST', body: JSON.stringify(settings)});
    DB.settings = settings;
    weatherState = {key: '', at: 0, data: null, loading: false, error: false, nextTry: 0, stale: false};
    closeModal();
    render();
    ensureWeather(true);
  } catch (e) { notifyUser(e.message); }
}

function openNotification(type, id) {
  closeModal();
  if (type === 'lembretes') return go('lembretes');
  if (type === 'agenda') return go('agenda');
  go(type);
  if (type === 'estoque' && id) productForm(id);
  else if (type === 'ordens' && id) orderDetail(id);
  else if (type === 'financeiro' && id) financeForm(id);
}
function openNotifications() {
  const groups = notificationGroups();
  const count = groups.reduce((total, group) => total + group.items.length, 0);
  modal(`<div class="notify-head">
      <div><h2>🔔 Notificações</h2><p class="muted">${count ? `${count} pendência${count === 1 ? '' : 's'} para conferir` : 'Nenhuma pendência no momento'}</p></div>
      <button type="button" class="icon-btn" onclick="closeModal()" aria-label="Fechar notificações">✕</button>
    </div>
    ${count ? groups.filter(group => group.items.length).map(group => `
      <section class="notify-group">
        <h3>${group.title} <span>${group.items.length}</span></h3>
        <div class="notify-list">${group.items.map(item => `
          <button type="button" class="notify-item" onclick="openNotification('${item.type}',${item.id})">
            <span class="notify-item-icon">${item.icon}</span>
            <span class="notify-item-main"><b>${esc(item.title)}</b><small>${esc(item.detail)}</small></span>
            <span class="notify-item-meta">${esc(item.meta)}</span>
            <span class="notify-arrow">›</span>
          </button>`).join('')}
        </div>
      </section>`).join('')
    : `<div class="notify-empty"><span>✅</span><b>Tudo em ordem</b><p class="muted">Nenhuma aprovação pendente, preventiva chegando, visita hoje, estoque baixo, OS atrasada ou conta vencida.</p></div>`}`);
}

// ---------- Mensagens pré-programadas (WhatsApp e e-mail) ----------
const MSG_SITUATIONS = [['aberta', 'OS aberta'], ['em_reparo', 'Em reparo'], ['pronta', 'Pronta para entrega'], ['entregue', 'Entregue']];
const DEFAULT_MSG_TEMPLATES = {
  whatsapp: {
    aberta: 'Olá, {cliente}! Aqui é da {empresa}. Recebemos seu equipamento ({equipamento}) e abrimos a ordem de serviço #{os}. Assim que tivermos novidades, avisamos por aqui. Obrigado pela confiança!',
    em_reparo: 'Olá, {cliente}! Aqui é da {empresa}. Sua ordem de serviço #{os} ({equipamento}) está em reparo. Total previsto: {total}. Qualquer dúvida, é só chamar. Obrigado!',
    pronta: 'Olá, {cliente}! Aqui é da {empresa}. Boa notícia: seu equipamento ({equipamento}) da ordem de serviço #{os} está pronto para entrega. Total: {total}. Pode passar para retirar quando quiser. Obrigado!',
    entregue: 'Olá, {cliente}! Aqui é da {empresa}. Obrigado por retirar seu equipamento ({equipamento}) da ordem de serviço #{os}. Total: {total}. Qualquer problema, estamos à disposição. Até logo!'
  },
  emailSubject: {
    aberta: '{empresa} — Ordem de serviço #{os} aberta',
    em_reparo: '{empresa} — Ordem de serviço #{os} em reparo',
    pronta: '{empresa} — Seu equipamento está pronto (OS #{os})',
    entregue: '{empresa} — Obrigado! OS #{os} entregue'
  },
  emailBody: {
    aberta: 'Olá, {cliente}!\n\nAqui é da {empresa}. Recebemos seu equipamento ({equipamento}) e abrimos a ordem de serviço #{os}.\nStatus atual: {status}.\n\nAssim que tivermos novidades, avisamos você.\n\nObrigado pela confiança!\n{empresa}',
    em_reparo: 'Olá, {cliente}!\n\nAqui é da {empresa}. Sua ordem de serviço #{os} ({equipamento}) está em reparo.\nStatus atual: {status}.\nTotal previsto: {total}.\n\nQualquer dúvida, responda este e-mail ou chame no WhatsApp.\n\nObrigado!\n{empresa}',
    pronta: 'Olá, {cliente}!\n\nAqui é da {empresa}. Boa notícia: seu equipamento ({equipamento}) da ordem de serviço #{os} está pronto para entrega.\nTotal: {total}.\n\nPode passar para retirar quando quiser.\n\nObrigado!\n{empresa}',
    entregue: 'Olá, {cliente}!\n\nAqui é da {empresa}. Obrigado por retirar seu equipamento ({equipamento}) da ordem de serviço #{os}.\nTotal: {total}.\n\nQualquer problema, estamos à disposição.\n\nAté logo!\n{empresa}'
  }
};
function msgTemplates() {
  const saved = (DB.settings && DB.settings.msgTemplates) || {};
  const out = {};
  for (const kind of ['whatsapp', 'emailSubject', 'emailBody']) {
    out[kind] = {};
    for (const [sit] of MSG_SITUATIONS)
      out[kind][sit] = (saved[kind] && typeof saved[kind][sit] === 'string' && saved[kind][sit].trim()) ? saved[kind][sit] : DEFAULT_MSG_TEMPLATES[kind][sit];
  }
  return out;
}

// ---------- Termos de garantia (biblioteca importada do MAP-OS) ----------
function warrantyTerms() {
  const list = DB.settings && Array.isArray(DB.settings.warrantyTerms) ? DB.settings.warrantyTerms : [];
  return list.filter(t => t && t.title);
}
function defaultWarrantyTerm() { return warrantyTerms().find(t => t.isDefault) || null; }
function orderWarrantyTerms(o) {
  const ids = o && Array.isArray(o.warrantyTermIds) ? o.warrantyTermIds : [];
  const sel = ids.map(id => warrantyTerms().find(t => String(t.id) === String(id))).filter(Boolean);
  if (sel.length) return sel;
  const d = defaultWarrantyTerm();
  return d ? [d] : [];
}
function termsPrintHtml(o, thermal) {
  const terms = orderWarrantyTerms(o);
  const s = DB.settings || {};
  // Só apresentação: o texto dos termos vai na íntegra, com respiro e os
  // títulos numerados em negrito para leitura fácil.
  const formatTermText = text => esc(text || '').replace(/\n{2,}/g, '\n').split('\n').map(line => {
    const t = line.trim();
    if (/^\d+\.\s+[A-ZÁÉÍÓÚÂÊÔÃÕÇ][A-ZÁÉÍÓÚÂÊÔÃÕÇ /-]{3,}$/.test(t)) return `<span class="pr-term-heading">${line}</span>`;
    return line;
  }).join('\n').replace(/<\/span>\n/g, '</span>');
  if (!terms.length) {
    if (s.terms) return thermal ? `<div class="pr-label-thermal">TERMOS DE GARANTIA</div><div class="pr-terms-thermal"><span style="white-space:pre-wrap">${formatTermText(s.terms)}</span></div>`
      : `<section class="pr-terms"><div class="pr-section-head"><h3>Termos de garantia</h3></div><div class="pr-terms-body"><p style="white-space:pre-wrap">${formatTermText(s.terms)}</p></div></section>`;
    return thermal ? '' : `<p class="pr-warranty-note">Garantia de ${s.warrantyDays ?? 90} dias.</p>`;
  }
  if (thermal) return '<div class="pr-label-thermal">TERMOS DE GARANTIA</div><div class="pr-terms-thermal">' + terms.map(t =>
    `<b>${esc(t.title)}</b><br><span style="white-space:pre-wrap">${formatTermText(t.text || '')}</span>`).join('<hr class="pr-dash">') + '</div>';
  return '<section class="pr-terms"><div class="pr-section-head"><h3>Termos de garantia</h3></div><div class="pr-terms-body">' + terms.map(t =>
    `<h4>${esc(t.title)}</h4><p style="white-space:pre-wrap">${formatTermText(t.text || '')}</p>`).join('') + '</div></section>';
}
let draftTermIds = [];
function drawDraftTerms() {
  const box = $('#draft-terms-selected'); if (!box) return;
  const sel = draftTermIds.map(id => warrantyTerms().find(t => String(t.id) === String(id))).filter(Boolean);
  box.innerHTML = sel.length
    ? sel.map(t => `<span class="badge term-chip" title="${esc(t.title)}">📜 ${esc(t.title)} <button type="button" class="term-chip-x" title="Remover termo" onclick="removeDraftTerm('${esc(t.id)}')">✕</button></span>`).join(' ')
    : '<span class="muted small">Nenhum termo selecionado — na impressão entra o termo padrão, se houver.</span>';
  document.querySelectorAll('.draft-term-check').forEach(c => { c.checked = draftTermIds.map(String).includes(String(c.value)); });
  const main = $('#f-terms-toggle'); if (main) main.checked = draftTermIds.length > 0 || ($('#terms-panel') && $('#terms-panel').style.display !== 'none');
}
function toggleTermsPanel(cb) {
  const panel = $('#terms-panel'); if (!panel) return;
  panel.style.display = cb.checked ? '' : 'none';
  drawDraftTerms();
}
function toggleDraftTerm(id, checked) {
  id = String(id);
  draftTermIds = checked ? [...new Set([...draftTermIds.map(String), id])] : draftTermIds.map(String).filter(x => x !== id);
  drawDraftTerms();
}
function removeDraftTerm(id) { toggleDraftTerm(id, false); }
function termsSectionHtml() {
  const terms = warrantyTerms();
  return `<h3>📜 Termos de garantia</h3>
  <label class="sync-toggle"><input type="checkbox" id="f-terms-toggle" onchange="toggleTermsPanel(this)"> <span>Anexar termos de garantia a esta OS</span></label>
  <div id="terms-panel" style="display:none">
    ${terms.length ? terms.map(t => `<label class="sync-toggle term-option"><input type="checkbox" class="draft-term-check" value="${esc(t.id)}" onchange="toggleDraftTerm(this.value,this.checked)"> <span><b>${esc(t.title)}</b>${t.isDefault ? ' <span class="badge">padrão</span>' : ''}<br><small class="muted">${esc(String(t.text || '').slice(0, 140))}…</small></span></label>`).join('')
      : '<p class="muted small">Nenhum termo na biblioteca. Cadastre em Configurações → Termos de garantia.</p>'}
  </div>
  <p id="draft-terms-selected" style="margin:6px 0"></p>`;
}
async function saveWarrantyTerms(list, msg) {
  const settings = Object.assign({}, DB.settings, {warrantyTerms: list, warrantyTermsImported: true});
  await api('/api/settings', {method: 'POST', body: JSON.stringify(settings)});
  DB.settings = settings;
  if (msg) notifyUser(msg);
}
function termForm(id) {
  const t = id ? warrantyTerms().find(x => String(x.id) === String(id)) : {};
  modal(`<h2>${id ? 'Editar termo de garantia' : 'Novo termo de garantia'}</h2>
  ${field('termTitle', 'Título do termo', t.title || '')}
  <label>Texto do termo</label><textarea id="f-termText" rows="12">${esc(t.text || '')}</textarea>
  <label class="sync-toggle"><input type="checkbox" id="f-termDefault" ${t.isDefault ? 'checked' : ''}> <span>Termo padrão (imprime quando nenhum é selecionado na OS)</span></label>
  <p class="rowflex" style="flex-wrap:wrap;margin-top:16px">
    <button class="btn big" onclick="saveTerm('${esc(id || '')}')">Salvar termo</button>
    <button class="btn ghost" onclick="closeModal();go('config')">Cancelar</button></p>`);
}
async function saveTerm(id) {
  const title = val('termTitle'), text = val('termText');
  if (!title) return notifyUser('Dê um título ao termo.');
  if (!text) return notifyUser('Escreva o texto do termo.');
  const isDefault = document.getElementById('f-termDefault').checked;
  let list = warrantyTerms().map(t => Object.assign({}, t));
  if (isDefault) list.forEach(t => t.isDefault = false);
  if (id) list = list.map(t => String(t.id) === String(id) ? Object.assign({}, t, {title, text, isDefault}) : t);
  else list.push({id: 'termo-' + Date.now(), title, text, isDefault});
  await saveWarrantyTerms(list, 'Termo de garantia salvo! ✅');
  closeModal(); configTab = 'empresa'; render(); scrollToId('config-termos');
}
async function deleteTerm(id) {
  const t = warrantyTerms().find(x => String(x.id) === String(id)); if (!t) return;
  if (!await askConfirm('Excluir o termo "' + t.title + '" da biblioteca? OS que já usam ele passam a imprimir o termo padrão.')) return;
  await saveWarrantyTerms(warrantyTerms().filter(x => String(x.id) !== String(id)), 'Termo excluído.');
  configTab = 'empresa'; render(); scrollToId('config-termos');
}
async function setDefaultTerm(id) {
  const list = warrantyTerms().map(t => Object.assign({}, t, {isDefault: String(t.id) === String(id)}));
  await saveWarrantyTerms(list, 'Termo padrão definido! ✅');
  configTab = 'empresa'; render(); scrollToId('config-termos');
}
function selectTermsForOrder(id) {
  const o = DB.orders.find(x => x.id === id); if (!o) return;
  draftTermIds = (Array.isArray(o.warrantyTermIds) ? o.warrantyTermIds : []).map(String);
  modal(`<h2>📜 Termos de garantia da OS #${o.id}</h2>
  <label class="sync-toggle"><input type="checkbox" id="f-terms-toggle" checked onchange="toggleTermsPanel(this)"> <span>Anexar termos de garantia a esta OS</span></label>
  <div id="terms-panel">
    ${warrantyTerms().length ? warrantyTerms().map(t => `<label class="sync-toggle term-option"><input type="checkbox" class="draft-term-check" value="${esc(t.id)}" onchange="toggleDraftTerm(this.value,this.checked)"> <span><b>${esc(t.title)}</b>${t.isDefault ? ' <span class="badge">padrão</span>' : ''}<br><small class="muted">${esc(String(t.text || '').slice(0, 140))}…</small></span></label>`).join('')
      : '<p class="muted small">Nenhum termo na biblioteca. Cadastre em Configurações → Termos de garantia.</p>'}
  </div>
  <p id="draft-terms-selected" style="margin:6px 0"></p>
  <p class="rowflex" style="flex-wrap:wrap;margin-top:16px">
    <button class="btn big" onclick="saveOrderTerms(${o.id})">Salvar termos da OS</button>
    <button class="btn ghost" onclick="orderDetail(${o.id})">Voltar</button></p>`);
  drawDraftTerms();
}
async function saveOrderTerms(id) {
  const o = DB.orders.find(x => x.id === id); if (!o) return;
  await api('/api/col/orders', {method: 'POST', body: JSON.stringify(Object.assign({}, o, {warrantyTermIds: draftTermIds}))});
  await loadAll(); render(); orderDetail(id);
}
async function removeOrderTerm(id, termId) {
  const o = DB.orders.find(x => x.id === id); if (!o) return;
  const ids = (Array.isArray(o.warrantyTermIds) ? o.warrantyTermIds : []).map(String).filter(x => x !== String(termId));
  await api('/api/col/orders', {method: 'POST', body: JSON.stringify(Object.assign({}, o, {warrantyTermIds: ids}))});
  await loadAll(); render(); orderDetail(id);
}

function msgSituation(status) {
  if (status === 'pronta') return 'pronta';
  if (status === 'entregue') return 'entregue';
  if (status === 'em_reparo' || status === 'aguardando_peca' || status === 'aguardando_aprovacao') return 'em_reparo';
  return 'aberta';
}
function fillTemplate(text, o, c) {
  const s = DB.settings || {};
  const vars = {
    cliente: (c && c.name) || '',
    os: o ? String(o.id) : '',
    equipamento: o ? [o.equipment, o.brandModel].filter(Boolean).join(' ') : '',
    status: o ? (STATUS[o.status] || o.status || '') : '',
    total: o ? money(orderTotal(o)) : '',
    empresa: (s.companyName || DEFAULT_COMPANY_NAME)
  };
  return String(text || '').replace(/\{(cliente|os|equipamento|status|total|empresa)\}/g, (m, k) => vars[k]);
}
function whatsLink(phone, text) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  const cc = String((DB.settings && DB.settings.whatsappCountryCode) || '55').replace(/\D/g, '') || '55';
  const full = digits.length >= 12 ? digits : cc + digits;
  const mode = (DB.settings && DB.settings.whatsappOpenMode) || 'auto';
  if (mode === 'web') return 'https://web.whatsapp.com/send?phone=' + full + '&text=' + encodeURIComponent(text);
  return 'https://wa.me/' + full + '?text=' + encodeURIComponent(text);
}
async function sendEmailSmart(to, subject, body) {
  // Com SMTP configurado, envia direto pelo sistema; sem SMTP (ou se falhar),
  // abre o programa de e-mail do aparelho com a mensagem pronta (mailto).
  if (DB.email && DB.email.configured) {
    try {
      await api('/api/email/send', {method: 'POST', body: JSON.stringify({to, subject, body})});
      notifyUser('E-mail enviado para ' + to + '! ✉️✅');
      return;
    } catch (e) {
      if (!await askConfirm('Não consegui enviar pelo servidor (' + e.message + ').\n\nQuer abrir seu programa de e-mail com a mensagem pronta?')) return;
    }
  }
  window.location.href = 'mailto:' + encodeURIComponent(String(to).trim()) + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
}
function whatsOrder(id) {
  const o = DB.orders.find(x => x.id === id); if (!o) return;
  const c = DB.clients.find(x => x.id === o.clientId);
  if (!c || !String(c.phone || '').replace(/\D/g, '')) return notifyUser('Este cliente não tem telefone/WhatsApp cadastrado.');
  const text = fillTemplate(msgTemplates().whatsapp[msgSituation(o.status)], o, c);
  window.open(whatsLink(c.phone, text), '_blank');
}
function emailOrder(id) {
  const o = DB.orders.find(x => x.id === id); if (!o) return;
  const c = DB.clients.find(x => x.id === o.clientId);
  if (!c || !String(c.email || '').trim()) return notifyUser('Este cliente não tem e-mail cadastrado. Cadastre o e-mail dele para enviar a mensagem.');
  const t = msgTemplates(); const sit = msgSituation(o.status);
  const subject = fillTemplate(t.emailSubject[sit], o, c);
  const body = fillTemplate(t.emailBody[sit], o, c);
  sendEmailSmart(c.email, subject, body);
}
function whatsClient(id) {
  const c = DB.clients.find(x => x.id === id); if (!c) return;
  if (!String(c.phone || '').replace(/\D/g, '')) return notifyUser('Este cliente não tem telefone/WhatsApp cadastrado.');
  const open = DB.orders.filter(o => o.clientId === id && !['entregue', 'cancelada'].includes(o.status)).sort((a, b) => b.id - a.id)[0];
  const text = open
    ? fillTemplate(msgTemplates().whatsapp[msgSituation(open.status)], open, c)
    : `Olá, ${c.name}! Aqui é da ${brandName()}. Como posso ajudar?`;
  window.open(whatsLink(c.phone, text), '_blank');
}
function emailClient(id) {
  const c = DB.clients.find(x => x.id === id); if (!c) return;
  if (!String(c.email || '').trim()) return notifyUser('Este cliente não tem e-mail cadastrado.');
  const open = DB.orders.filter(o => o.clientId === id && !['entregue', 'cancelada'].includes(o.status)).sort((a, b) => b.id - a.id)[0];
  if (open) return emailOrder(open.id);
  const empresa = brandName();
  sendEmailSmart(c.email, empresa + ' — Olá, ' + c.name + '!',
    `Olá, ${c.name}!\n\nAqui é da ${empresa}. Como posso ajudar?\n\nObrigado!\n${empresa}`);
}

function daysBetween(a, b) { return Math.round((new Date(b) - new Date(a)) / 86400000); }

// Ícones desenhados (SVG) que parecem o produto/serviço de verdade.
function itemIconType(name) {
  const n = String(name || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (/sem troca de pasta/.test(n)) return /servidor/.test(n) ? 'servidor' : 'limpeza';
  const map = [
    [/pasta termica/, 'pasta'],
    [/placa de video|gpu/, 'gpu'],
    [/base cooler/, 'basecooler'],
    [/carcaca/, 'carcaca'],
    [/conector rj45|rj45/, 'rj45'],
    [/capacitor/, 'capacitor'],
    [/bios/, 'bios'],
    [/servidor/, 'servidor'],
    [/maquina virtual|\bvms?\b|virtualiza/, 'vm'],
    [/reset de senha|senha/, 'senha'],
    [/visita tecnica/, 'visita'],
    [/clonagem/, 'clonagem'],
    [/recupera.*(dado|arquivo)|backup|salvamento/, 'backup'],
    [/otimiza|correcao de erros|teste de estabilidade/, 'otimiza'],
    [/atualiza|driver/, 'atualiza'],
    [/format|instala.*(sistema|windows)|sistema operacional|ativacao.*(windows|office)|windows|office/, 'sistema'],
    [/remota|remoto/, 'remoto'],
    [/analise|diagnostico|orcamento|avaliacao/, 'analise'],
    [/limpeza/, 'limpeza'],
    [/monitor/, 'monitor'],
    [/tela|display|lcd/, 'tela'],
    [/teclado/, 'teclado'],
    [/mouse|touchpad/, 'mouse'],
    [/memoria|\bram\b|ddr/, 'memoria'],
    [/\bssd\b/, 'ssd'],
    [/\bhd\b|disco|pendrive/, 'hd'],
    [/fonte/, 'fonte'],
    [/carregador/, 'carregador'],
    [/bateria/, 'bateria'],
    [/cooler|ventoinha|\bfan\b/, 'cooler'],
    [/processador|\bcpu\b/, 'cpu'],
    [/gabinete/, 'gabinete'],
    [/impressora|cupom fiscal/, 'impressora'],
    [/roteador|repetidor/, 'roteador'],
    [/switch/, 'switch'],
    [/rede|wi-?fi|internet|\bip\b|cabeamento|cabo/, 'rede'],
    [/virus|malware|antivirus/, 'virus'],
    [/placa|solda|circuito/, 'placa'],
    [/notebook|laptop/, 'notebook'],
    [/celular|smartphone/, 'celular'],
    [/programas|configura|instala/, 'programa'],
    [/manutencao|reparo|conserto|troca/, 'ferramenta']
  ];
  const hit = map.find(([re]) => re.test(n));
  return hit ? hit[1] : 'caixa';
}
function itemSvg(type) {
  const P = {
    pasta: '<path d="M30 6l12 12-4 4-12-12z" fill="#fbbf24"/><path d="M26 10L10 26l-3 11 11-3 16-16z"/><path d="M14 30l4 4M20 24l4 4"/><circle cx="10" cy="40" r="3" fill="#fbbf24"/>',
    limpeza: '<path d="M8 18h22a6 6 0 1 0-6-6M6 27h28a6 6 0 1 1-6 6M10 36h14"/><path d="M38 10l2 4 4 2-4 2-2 4-2-4-4-2 4-2z" fill="#fde68a"/>',
    sistema: '<rect x="7" y="7" width="15" height="15" rx="2" fill="#38bdf8"/><rect x="26" y="7" width="15" height="15" rx="2" fill="#7dd3fc"/><rect x="7" y="26" width="15" height="15" rx="2" fill="#7dd3fc"/><rect x="26" y="26" width="15" height="15" rx="2" fill="#38bdf8"/>',
    monitor: '<rect x="5" y="8" width="38" height="26" rx="3"/><path d="M10 28l10-12 7 8 5-5 6 9" stroke="#fbbf24"/><path d="M24 34v6M15 43h18"/>',
    tela: '<rect x="7" y="6" width="34" height="28" rx="3"/><path d="M12 29l9-13 7 8 4-4 4 9" stroke="#fbbf24"/><path d="M5 40h38l-3 5H8z"/>',
    teclado: '<rect x="4" y="13" width="40" height="22" rx="3"/><path d="M9 19h3M16 19h3M23 19h3M30 19h3M37 19h2M9 25h3M16 25h3M23 25h3M30 25h3M37 25h2M14 31h20"/>',
    mouse: '<rect x="15" y="5" width="18" height="38" rx="9"/><path d="M24 12v8" stroke="#fbbf24"/>',
    memoria: '<rect x="5" y="15" width="38" height="16" rx="2"/><path d="M10 20h6v6h-6zM20 20h6v6h-6zM30 20h6v6h-6z" fill="#fbbf24"/><path d="M9 31v6M15 31v6M21 31v6M27 31v6M33 31v6M39 31v6"/>',
    ssd: '<rect x="8" y="8" width="32" height="32" rx="4"/><rect x="15" y="15" width="18" height="12" rx="2" fill="#fbbf24"/><path d="M16 34h16"/>',
    hd: '<rect x="7" y="10" width="34" height="28" rx="4"/><circle cx="21" cy="24" r="8"/><circle cx="21" cy="24" r="2" fill="#fbbf24"/><path d="M34 15l-7 7"/>',
    fonte: '<rect x="8" y="9" width="32" height="30" rx="3"/><circle cx="24" cy="24" r="8"/><path d="M24 16v8l6 4" stroke="#fbbf24"/><path d="M13 14h.1M35 14h.1"/>',
    carregador: '<rect x="14" y="18" width="20" height="20" rx="4"/><path d="M19 18v-7M29 18v-7M24 38v5" stroke="#fbbf24"/>',
    bateria: '<rect x="5" y="15" width="34" height="18" rx="3"/><path d="M43 20v8"/><rect x="9" y="19" width="20" height="10" fill="#4ade80" stroke="none"/>',
    cooler: '<circle cx="24" cy="24" r="17"/><circle cx="24" cy="24" r="4" fill="#fbbf24"/><path d="M24 20c-1-6 3-10 8-11 1 6-3 10-8 11zM28 24c6-1 10 3 11 8-6 1-10-3-11-8zM24 28c1 6-3 10-8 11-1-6 3-10 8-11zM20 24c-6 1-10-3-11-8 6-1 10 3 11 8z"/>',
    basecooler: '<rect x="6" y="10" width="36" height="24" rx="3"/><circle cx="24" cy="22" r="8"/><circle cx="24" cy="22" r="2.5" fill="#fbbf24"/><path d="M10 40h28M14 34l-3 6M34 34l3 6"/>',
    cpu: '<rect x="14" y="14" width="20" height="20" rx="2"/><rect x="20" y="20" width="8" height="8" fill="#fbbf24"/><path d="M18 14V7M24 14V7M30 14V7M18 41v-7M24 41v-7M30 41v-7M14 18H7M14 24H7M14 30H7M41 18h-7M41 24h-7M41 30h-7"/>',
    gabinete: '<rect x="14" y="5" width="20" height="38" rx="3"/><circle cx="24" cy="14" r="4" stroke="#4ade80"/><path d="M19 24h10M19 30h10M19 36h6"/>',
    carcaca: '<path d="M9 8h30v24H9z"/><path d="M5 38h38l-4 6H9z"/><path d="M15 15h18M15 21h18M15 27h10" stroke="#fbbf24"/>',
    notebook: '<rect x="9" y="8" width="30" height="22" rx="2"/><path d="M5 37h38l-4 6H9z"/><path d="M15 25l7-9 5 6 3-3 4 6" stroke="#fbbf24"/>',
    celular: '<rect x="15" y="4" width="18" height="40" rx="4"/><path d="M21 39h6" stroke="#fbbf24"/>',
    gpu: '<rect x="5" y="14" width="34" height="20" rx="3"/><circle cx="19" cy="24" r="7"/><circle cx="19" cy="24" r="2" fill="#fbbf24"/><path d="M39 18h5v12h-5M10 34v6M17 34v6M24 34v6"/>',
    placa: '<rect x="6" y="8" width="36" height="32" rx="3"/><rect x="12" y="14" width="12" height="12" fill="#4ade80"/><circle cx="33" cy="18" r="4"/><circle cx="33" cy="31" r="3" fill="#fbbf24"/><path d="M12 34h12M18 26v8"/>',
    bios: '<rect x="13" y="13" width="22" height="22" rx="2"/><path d="M19 24h10M24 19v10" stroke="#fbbf24"/><path d="M17 13V7M24 13V7M31 13V7M17 41v-6M24 41v-6M31 41v-6M13 17H7M13 24H7M13 31H7M41 17h-6M41 24h-6M41 31h-6"/>',
    capacitor: '<rect x="17" y="8" width="14" height="26" rx="4"/><path d="M17 15h14" stroke="#fbbf24"/><path d="M20 34v8M28 34v8"/>',
    impressora: '<path d="M14 17V6h20v11"/><rect x="7" y="17" width="34" height="16" rx="3"/><rect x="14" y="28" width="20" height="14" fill="#fff"/><path d="M18 34h12M18 38h8" stroke="#334155"/><circle cx="35" cy="23" r="2" fill="#4ade80"/>',
    roteador: '<rect x="6" y="28" width="36" height="12" rx="3"/><path d="M13 28L8 10M35 28l5-18"/><circle cx="14" cy="34" r="2" fill="#4ade80"/><circle cx="21" cy="34" r="2" fill="#fbbf24"/><path d="M17 18a10 10 0 0 1 14 0M20 23a6 6 0 0 1 8 0" stroke="#7dd3fc"/>',
    switch: '<rect x="5" y="16" width="38" height="18" rx="3"/><path d="M11 25h6v5h-6zM21 25h6v5h-6zM31 25h6v5h-6z"/><circle cx="12" cy="21" r="1.6" fill="#4ade80"/><circle cx="22" cy="21" r="1.6" fill="#4ade80"/><circle cx="32" cy="21" r="1.6" fill="#fbbf24"/>',
    rede: '<circle cx="24" cy="34" r="3" fill="#4ade80"/><path d="M14 26a14 14 0 0 1 20 0M9 19a21 21 0 0 1 30 0" stroke="#7dd3fc"/><path d="M24 37v6"/>',
    rj45: '<path d="M15 6h18v14H15z"/><path d="M19 6v8M24 6v8M29 6v8" stroke="#fbbf24"/><path d="M18 20h12l3 8H15z"/><path d="M24 28v7a7 7 0 0 1-7 7"/>',
    virus: '<path d="M24 5l15 6v12c0 10-6 17-15 20C15 40 9 33 9 23V11z"/><path d="M17 24l5 5 9-11" stroke="#4ade80"/>',
    backup: '<ellipse cx="24" cy="11" rx="15" ry="6"/><path d="M9 11v24c0 3 7 6 15 6s15-3 15-6V11"/><path d="M9 23c0 3 7 6 15 6s15-3 15-6" stroke="#7dd3fc"/>',
    clonagem: '<rect x="6" y="10" width="24" height="24" rx="3"/><rect x="18" y="16" width="24" height="24" rx="3" fill="rgba(255,255,255,.18)"/><path d="M24 28h10M30 23l5 5-5 5" stroke="#fbbf24"/>',
    servidor: '<rect x="8" y="7" width="32" height="15" rx="3"/><rect x="8" y="26" width="32" height="15" rx="3"/><circle cx="15" cy="14" r="2" fill="#4ade80"/><circle cx="15" cy="33" r="2" fill="#4ade80"/><path d="M22 14h12M22 33h12"/>',
    vm: '<rect x="6" y="8" width="20" height="16" rx="3"/><rect x="22" y="24" width="20" height="16" rx="3" fill="rgba(255,255,255,.18)"/><path d="M11 16h10M27 32h10" stroke="#fbbf24"/>',
    senha: '<circle cx="17" cy="17" r="9"/><path d="M23 23L40 40M34 34l6-6M29 29l5-5" stroke="#fbbf24"/>',
    visita: '<path d="M12 42V20l12-11 12 11v22"/><path d="M19 42V29h10v13"/><circle cx="24" cy="21" r="2" fill="#fbbf24"/>',
    remoto: '<rect x="6" y="9" width="36" height="25" rx="3"/><path d="M24 34v6M15 43h18"/><path d="M17 17a10 10 0 0 1 14 0M20 22a6 6 0 0 1 8 0" stroke="#7dd3fc"/><circle cx="24" cy="27" r="2" fill="#4ade80"/>',
    otimiza: '<path d="M8 36a18 18 0 1 1 32 0"/><path d="M24 34L34 18" stroke="#fbbf24"/><circle cx="24" cy="34" r="3" fill="#4ade80"/>',
    atualiza: '<path d="M38 24a14 14 0 1 1-4-10"/><path d="M38 6v9h-9" stroke="#4ade80"/>',
    analise: '<circle cx="21" cy="21" r="12"/><path d="M30 30L42 42"/><path d="M15 24l4-5 4 4 5-7" stroke="#fbbf24"/>',
    programa: '<rect x="7" y="8" width="34" height="32" rx="3"/><path d="M7 16h34"/><circle cx="12" cy="12" r="1.6" fill="#f87171"/><circle cx="18" cy="12" r="1.6" fill="#fbbf24"/><path d="M15 25l6 5-6 5M25 36h9" stroke="#7dd3fc"/>',
    ferramenta: '<path d="M31 7a10 10 0 0 0-9 14L8 35a5 5 0 0 0 7 7l14-14a10 10 0 0 0 14-9l-8 8-7-2-2-7z"/>',
    caixa: '<path d="M7 16l17-8 17 8v18L24 42 7 34z"/><path d="M7 16l17 8 17-8M24 24v18" stroke="#fbbf24"/>'
  };
  return `<svg class="item-svg" viewBox="0 0 48 48" width="34" height="34" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[type] || P.caixa}</svg>`;
}
function productIcon(p) {
  if (p.imageUrl) return `<img class="thumb" src="${esc(p.imageUrl)}" alt="">`;
  return `<span class="thumb" title="${esc(p.name || '')}">${itemSvg(itemIconType((p.name || '') + ' ' + (p.category || '')))}</span>`;
}
function clientInitials(name) {
  const parts = String(name || '?').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}
function clientAvatar(c, size) {
  const px = size || 44;
  if (c && c.photoUrl) return `<img class="avatar" src="${esc(c.photoUrl)}" alt="" width="${px}" height="${px}" style="width:${px}px;height:${px}px;flex:0 0 ${px}px">`;
  const palette = [['#062a6b','#19c2e6'],['#064e3b','#34d399'],['#7c2d12','#facc15'],['#831843','#f9a8d4'],['#3b0764','#c084fc'],['#7f1d1d','#fbbf24'],['#003049','#00afb9'],['#111827','#9ca3af']];
  const name = (c && c.name) || '?';
  let h = 0; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const [a, b] = palette[h % palette.length];
  return `<span class="avatar" style="width:${px}px;height:${px}px;flex:0 0 ${px}px;font-size:${Math.round(px * 0.38)}px;background:linear-gradient(135deg,${a},${b})">${esc(clientInitials(name))}</span>`;
}

function serviceEmoji(sv) {
  const em = {pasta:'💉',limpeza:'🧹',sistema:'💿',monitor:'🖥️',tela:'📱',teclado:'⌨️',mouse:'🖱️',memoria:'🧠',ssd:'💽',hd:'💾',fonte:'🔌',carregador:'🔌',bateria:'🔋',cooler:'🌀',basecooler:'🌀',cpu:'⚙️',gabinete:'🗄️',carcaca:'💻',notebook:'💻',celular:'📱',gpu:'🎮',placa:'🧩',bios:'🧩',capacitor:'🔋',impressora:'🖨️',roteador:'📡',switch:'🔀',rede:'📡',rj45:'🔌',virus:'🛡️',backup:'💾',clonagem:'💽',servidor:'🖥️',vm:'☁️',senha:'🔑',visita:'🏠',remoto:'🖥️',otimiza:'🚀',atualiza:'🔄',analise:'🔍',programa:'⚙️',ferramenta:'🔧',caixa:'🛠️'};
  return em[itemIconType(sv && sv.name)] || '🛠️';
}
function serviceIcon(sv) {
  if (sv && sv.imageUrl) return `<img class="thumb" src="${esc(sv.imageUrl)}" alt="">`;
  return `<span class="thumb" title="${esc((sv && sv.name) || '')}">${itemSvg(itemIconType(sv && sv.name))}</span>`;
}
let draftClientPhoto = null, draftServicePhoto = null;
function readPhotoTo(input, kind) {
  const f = input.files[0]; if (!f) return;
  const img = new Image();
  img.onload = () => {
    const size = kind === 'client' ? 256 : 400;
    const c = document.createElement('canvas');
    if (kind === 'client') { // recorte quadrado no centro, para a bolinha
      const side = Math.min(img.width, img.height);
      c.width = c.height = Math.min(size, side);
      c.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, c.width, c.height);
    } else {
      const scale = Math.min(1, size / img.width);
      c.width = img.width * scale; c.height = img.height * scale;
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    }
    const url = c.toDataURL('image/jpeg', 0.82);
    if (kind === 'client') { draftClientPhoto = url; const e = $('#client-photo-preview'); if (e) e.innerHTML = clientAvatar({name: val('name'), photoUrl: url}, 64); }
    else { draftServicePhoto = url; const e = $('#service-photo-preview'); if (e) e.innerHTML = serviceIcon({imageUrl: url}); }
  };
  img.src = URL.createObjectURL(f);
}
function removeClientPhoto() { draftClientPhoto = null; const e = $('#client-photo-preview'); if (e) e.innerHTML = clientAvatar({name: val('name')}, 64); }
function removeServicePhoto() { draftServicePhoto = null; const e = $('#service-photo-preview'); if (e) e.innerHTML = serviceIcon({name: val('name'), description: val('description')}); }

// ---------- Telas de acesso ----------
function splashHtml(msg, isError) {
  const circuits = '<svg class="splash-circuits" viewBox="0 0 1000 700" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path d="M-20 120h210l55 55h150M-20 560h240l60-60h170M1020 105H800l-55 55H590M1020 585H770l-60-60H535M90 720V520l70-70M910 720V505l-70-70M120-20v150l65 65M880-20v140l-65 65"/><circle cx="415" cy="175" r="6"/><circle cx="450" cy="500" r="6"/><circle cx="590" cy="160" r="6"/><circle cx="535" cy="525" r="6"/><circle cx="160" cy="450" r="6"/><circle cx="840" cy="435" r="6"/><circle cx="185" cy="195" r="6"/><circle cx="815" cy="185" r="6"/></svg>';
  const robot = '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.5v3"/><circle cx="12" cy="2.5" r="1.1" fill="currentColor" stroke="none"/><rect x="4" y="6" width="16" height="12" rx="3.5"/><circle cx="9" cy="11.5" r="1.15" fill="currentColor" stroke="none"/><circle cx="15" cy="11.5" r="1.15" fill="currentColor" stroke="none"/><path d="M9.5 15.2c.7.6 1.6.9 2.5.9s1.8-.3 2.5-.9"/><path d="M2.8 11v3M21.2 11v3"/></svg>';
  return `<div class="boot-loading splash${isError ? ' is-error' : ''}" role="status" aria-live="polite">${circuits}<div class="splash-main"><div class="splash-logo-ring"><span class="pio-gears" aria-hidden="true"><svg class="pio-gear g1" viewBox="0 0 100 100"><path fill="currentColor" d="M42 6h16l3 12 11-6 11 11-6 11 12 3v16l-12 3 6 11-11 11-11-6-3 12H42l-3-12-11 6-11-11 6-11-12-3V37l12-3-6-11 11-11 11 6z"/><circle cx="50" cy="50" r="14" fill="#fff"/></svg><svg class="pio-gear g2" viewBox="0 0 100 100"><path fill="currentColor" d="M42 6h16l3 12 11-6 11 11-6 11 12 3v16l-12 3 6 11-11 11-11-6-3 12H42l-3-12-11 6-11-11 6-11-12-3V37l12-3-6-11 11-11 11 6z"/><circle cx="50" cy="50" r="14" fill="#fff"/></svg><svg class="pio-gear g3" viewBox="0 0 100 100"><path fill="currentColor" d="M42 6h16l3 12 11-6 11 11-6 11 12 3v16l-12 3 6 11-11 11-11-6-3 12H42l-3-12-11 6-11-11 6-11-12-3V37l12-3-6-11 11-11 11 6z"/><circle cx="50" cy="50" r="14" fill="#fff"/></svg></span><img class="splash-logo" src="${esc(brandLogoSrc())}" alt="${esc(brandName())}" width="126" height="126"><span class="splash-robot" aria-hidden="true">${robot}</span></div><h1 class="splash-title">${esc(brandName())}</h1><p class="splash-slogan">Sua bancada, na palma da mão</p><div class="splash-progress" aria-hidden="true"><i></i></div><span class="splash-status">${esc(msg || 'Carregando seus dados...')}</span><button type="button" class="splash-retry" onclick="location.reload()">🔄 Tentar de novo</button></div><div class="splash-foot">Criado por Rivaldo Landim</div></div>`;
}
function bootLoadingHtml(msg) { return splashHtml(msg || 'Carregando seus dados...', false); }
function bootErrorHtml(msg) { return splashHtml(msg || 'Não consegui abrir o sistema. Algo falhou ao carregar.', true); }
async function boot() {
  window.__landimBooted = true;
  try { applyTheme(); } catch (e) {}
  const appEl = $('#app');
  if (appEl && !appEl.innerHTML.trim()) appEl.innerHTML = bootLoadingHtml();
  try {
    await loadBrand();
    const st = await api('/api/status');
    if (!st.setup) return authScreen(true, !!st.hasData);
    if (!st.authed) return authScreen(false);
    if (appEl) appEl.innerHTML = bootLoadingHtml('Carregando seus dados...');
    await loadAll(); initNav(); render();
  } catch (e) {
    if (appEl) appEl.innerHTML = bootErrorHtml(e && e.message);
  }
}
function bioBridge() { return (window.LandimAndroid && LandimAndroid.bioAvailable) ? LandimAndroid : null; }
function bioState() { const b = bioBridge(); if (!b) return 'none'; try { if (b.bioAvailable() !== '1') return 'unavailable'; return b.bioEnabled() === '1' ? 'enabled' : 'available'; } catch (e) { return 'none'; } }
function bioLogin() { const b = bioBridge(); if (b) b.bioLogin(); }
function bioToggle() {
  const b = bioBridge(); if (!b) return;
  if (bioState() === 'enabled') { b.bioDisable(); notifyUser('Acesso por digital desativado neste aparelho.'); render(); }
  else b.bioEnable();
}
function authScreen(setup, hasData) {
  const robot = '<svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.5v3"/><circle cx="12" cy="2.5" r="1.1" fill="currentColor" stroke="none"/><rect x="4" y="6" width="16" height="12" rx="3.5"/><circle cx="9" cy="11.5" r="1.15" fill="currentColor" stroke="none"/><circle cx="15" cy="11.5" r="1.15" fill="currentColor" stroke="none"/><path d="M9.5 15.2c.7.6 1.6.9 2.5.9s1.8-.3 2.5-.9"/><path d="M2.8 11v3M21.2 11v3"/></svg>';
  const bio = setup ? 'none' : bioState();
  $('#app').innerHTML = `<div class="login-wrap login2">
    <div class="login2-top" aria-hidden="true"><div class="login2-art"></div><div class="login2-logo"><span class="pio-gears" aria-hidden="true"><svg class="pio-gear g1" viewBox="0 0 100 100"><path fill="currentColor" d="M42 6h16l3 12 11-6 11 11-6 11 12 3v16l-12 3 6 11-11 11-11-6-3 12H42l-3-12-11 6-11-11 6-11-12-3V37l12-3-6-11 11-11 11 6z"/><circle cx="50" cy="50" r="14" fill="#fff"/></svg><svg class="pio-gear g2" viewBox="0 0 100 100"><path fill="currentColor" d="M42 6h16l3 12 11-6 11 11-6 11 12 3v16l-12 3 6 11-11 11-11-6-3 12H42l-3-12-11 6-11-11 6-11-12-3V37l12-3-6-11 11-11 11 6z"/><circle cx="50" cy="50" r="14" fill="#fff"/></svg><svg class="pio-gear g3" viewBox="0 0 100 100"><path fill="currentColor" d="M42 6h16l3 12 11-6 11 11-6 11 12 3v16l-12 3 6 11-11 11-11-6-3 12H42l-3-12-11 6-11-11 6-11-12-3V37l12-3-6-11 11-11 11 6z"/><circle cx="50" cy="50" r="14" fill="#fff"/></svg></span>${logoImg(104)}</div></div>
    <div class="login-box login2-box">
    <span class="login2-robot" aria-hidden="true">${robot}</span>
    <h1>${esc(brandName())}</h1><p class="muted">Seu banco de trabalho, na palma da mão.</p><p class="center">${versionBadge('version-login')}</p>
    <p>${setup ? (hasData ? 'Seus dados foram encontrados neste computador. Crie a senha do administrador para protegê-los — nada foi apagado.' : 'Primeiro acesso: crie a senha do administrador.') : 'Entre com seu usuário e senha.'}</p>
    ${setup ? '' : '<label>Usuário</label><div class="login2-field"><span aria-hidden="true">👤</span><input id="login-user" type="text" autocomplete="username" placeholder="Digite seu usuário"></div>'}
    <label>Senha</label><div class="login2-field"><span aria-hidden="true">🔒</span><input id="pw" type="password" autocomplete="${setup ? 'new-password' : 'current-password'}" placeholder="Digite sua senha"><button type="button" class="login2-eye" aria-label="Mostrar senha" onclick="const i=document.getElementById('pw');i.type=i.type==='password'?'text':'password'">👁️</button></div>
    ${setup ? '<label>Repita a senha</label><div class="login2-field"><span aria-hidden="true">🔒</span><input id="pw2" type="password" autocomplete="new-password" placeholder="Repita a senha"></div>' : ''}
    <p id="auth-err" style="color:var(--danger)"></p>
    <button class="btn big login2-enter" onclick="doAuth(${setup})">${setup ? 'Criar senha e entrar' : 'Entrar'} <span aria-hidden="true">→</span></button>
    ${bio === 'enabled' ? '<button type="button" class="btn big login2-bio" onclick="bioLogin()">👆 Entrar com a digital</button>' : ''}
    ${bio === 'available' ? '<p class="small muted">👆 Dica: entre com a senha uma vez e ative o acesso por digital em Configurações → Sobre.</p>' : ''}
    <p class="small muted">Criado por Rivaldo Landim</p></div></div>`;
  if (window.innerWidth > 820) { const f = $('#login-user') || $('#pw'); if (f) f.focus(); }
  document.onkeydown = e => { if (e.key === 'Enter') doAuth(setup); };
}
async function doAuth(setup) {
  try {
    const pw = $('#pw').value;
    if (setup && pw !== $('#pw2').value) throw new Error('As senhas não conferem.');
    await api(setup ? '/api/setup' : '/api/login', {method: 'POST', body: JSON.stringify(setup ? {password: pw} : {username: ($('#login-user') || {}).value || '', password: pw})});
    document.onkeydown = null;
    await loadAll(); initNav(); render();
  } catch (e) { $('#auth-err').textContent = e.message; }
}
async function logout() { await api('/api/logout', {method: 'POST', body: '{}'}); location.reload(); }

// ---------- Layout ----------
const NAV = [['painel','🏠','Painel','#f97316'],['ordens','🧾','Ordens de serviço','#0b6fd6'],['agenda','📅','Agenda de visitas','#7c3aed'],['lembretes','🔔','Lembretes preventivos','#f59e0b'],['clientes','👥','Clientes','#db2777'],['servicos','🛠️','Serviços','#0d9488'],['estoque','📦','Estoque','#ea580c'],['vendas','🛒','Vendas','#7c3aed'],['feira','🏷️','Feira de usados','#d97706'],['emprestimos','🔁','Peças emprestadas','#0f766e'],['financeiro','💰','Financeiro','#16a34a'],['gestao','✨','Gestão','#9333ea'],['relatorios','📊','Relatórios','#e11d48'],['logs','📜','Logs','#334155'],['config','⚙️','Configurações','#475569']];
function iconSetOf() { const v = (DB.settings || {}).iconSet; return ICON_SETS.some(([id]) => id === v) ? v : 'colorido'; }
function navIconHtml(set, pg, emoji, color) {
  if (set === 'emoji') return `<span class="nav-ic ic-emoji" aria-hidden="true">${emoji}</span>`;
  if (set === 'colorido') return `<span class="nav-ic" style="background:linear-gradient(135deg,${color},${color}bb)" aria-hidden="true">${emoji}</span>`;
  if (set.startsWith('hyperos')) return `<span class="nav-ic ic-${set}" style="${hyperVars(pg, color)}" aria-hidden="true">${icon(pg, 20)}</span>`;
  return `<span class="nav-ic ic-${set}" style="--ic-color:${color}" aria-hidden="true">${icon(pg, 20)}</span>`;
}
function kpiIconHtml(ic, gradient) {
  const set = iconSetOf();
  if (set === 'emoji') return `<span class="kpi-ic ic-emoji" aria-hidden="true">${ICON_EMOJI[ic] || '📌'}</span>`;
  const hex = (String(gradient).match(/#[0-9a-f]{6}/i) || ['#0b6fd6'])[0];
  if (set.startsWith('hyperos')) return `<span class="kpi-ic ic-${set}" style="${hyperVars(ic, hex)}" aria-hidden="true">${icon(ic, 22)}</span>`;
  if (set === 'colorido' || set === 'solido') return `<span class="kpi-ic ic-${set}" style="background:${gradient};--ic-color:${hex}" aria-hidden="true">${icon(ic, 22)}</span>`;
  return `<span class="kpi-ic ic-${set}" style="--ic-color:${hex}" aria-hidden="true">${icon(ic, 22)}</span>`;
}
function bottomIconHtml(name) {
  const set = iconSetOf();
  if (set === 'emoji') return `<span class="ic-emoji" aria-hidden="true">${ICON_EMOJI[name] || '•'}</span>`;
  if (set.startsWith('hyperos')) return `<span class="bn-hyper ic-${set}" style="${hyperVars(name)}" aria-hidden="true">${icon(name, 17)}</span>`;
  return icon(name);
}
function iconSetPreviewHtml(set) {
  const sample = ['painel', 'ordens', 'clientes', 'estoque', 'financeiro', 'config'];
  return `<span class="iconset-preview">${sample.map(pg => { const n = NAV.find(([x]) => x === pg); return navIconHtml(set, pg, n[1], n[3]); }).join('')}</span>`;
}
function navBtn([pg,ic,label,color]){return `<button class="${page===pg?'active':''}" onclick="go('${pg}')">${navIconHtml(iconSetOf(), pg, ic, color)}<span>${label}</span></button>`;}
// ---------- Navegação com histórico (gesto/botão voltar) ----------
// Cada tela e cada janela aberta vira uma entrada no histórico do navegador,
// então o gesto de voltar no celular fecha a janela aberta primeiro, depois
// volta uma tela por vez, e só sai do sistema na tela inicial (painel).
let navStack = ['painel'];
let modalOpen = false;
let iaOpen = false;
let suppressPopCount = 0;
let pendingPush = null;
function navHash(entry) { return '#' + entry.page + (entry.modal ? '/janela' : '') + (entry.ia ? '/ia' : '') + (entry.chat ? '/assistente' : '') + (entry.dialog ? '/aviso' : ''); }
function pushNav(entry) {
  const state = Object.assign({landim: 1}, entry);
  if (suppressPopCount > 0) { pendingPush = state; return; } // espera o voltar programático terminar
  try { history.pushState(state, '', navHash(state)); } catch (e) {}
}
function consumeNavEntry() {
  // Fechamento programático (botão Fechar/salvar): consome a entrada da janela
  // sem disparar o tratamento de "voltar" do usuário.
  if (history.state && history.state.landim && (history.state.modal || history.state.ia || history.state.chat)) {
    suppressPopCount++;
    history.back();
  }
}
function initNav() {
  const fromHash = String(location.hash || '').replace('#', '').split('/')[0];
  const valid = ['painel','ordens','agenda','lembretes','clientes','servicos','estoque','vendas','feira','emprestimos','financeiro','gestao','relatorios','logs','config'];
  page = valid.includes(fromHash) ? fromHash : 'painel';
  if (!canAccess(page)) page = 'painel';
  navStack = [page];
  modalOpen = false; iaOpen = false; suppressPopCount = 0; pendingPush = null;
  try { history.replaceState({landim: 1, page}, '', '#' + page); } catch (e) {}
}
window.addEventListener('popstate', () => {
  if (suppressPopCount > 0) {
    suppressPopCount--;
    if (suppressPopCount === 0 && pendingPush) { const st = pendingPush; pendingPush = null; try { history.pushState(st, '', navHash(st)); } catch (e) {} }
    return;
  }
  if (activeSystemDialog && activeSystemDialog.trackHistory) {
    const dialog = activeSystemDialog;
    dialog.close(dialog.cancelValue, true);
    return;
  }
  if (typeof chatOpen !== 'undefined' && chatOpen) { chatOpen = false; paintAssistantChat(); return; }
  if (iaOpen) { iaOpen = false; $('#ia-modal').innerHTML = ''; if (typeof iaTarget !== 'undefined') iaTarget = null; return; }
  if (modalOpen) {
    if (typeof clientFromOrder !== 'undefined' && clientFromOrder) { cancelClientForm(); return; }
    if (typeof hasUnsavedOrderChanges === 'function' && hasUnsavedOrderChanges()) {
      pushNav({page, modal: true}); // mantém a janela aberta até confirmar
      confirmDiscardUnsaved().then(ok => { if (ok) { editingOrderText = null; orderFormGuard = null; forceCloseModal = true; closeModal(); } });
      return;
    }
    modalOpen = false; $('#modal').innerHTML = ''; return;
  }
  if (navStack.length > 1) {
    navStack.pop();
    page = navStack[navStack.length - 1];
    render(); window.scrollTo(0, 0);
  }
});
// Chamado pelo aplicativo Android: true = o voltar foi tratado aqui dentro.
window.__landimBack = function () {
  if (activeSystemDialog) {
    if (activeSystemDialog.trackHistory) history.back();
    else activeSystemDialog.close(activeSystemDialog.cancelValue, false);
    return true;
  }
  const more = $('#more-menu');
  if (!iaOpen && !modalOpen && !(typeof chatOpen !== 'undefined' && chatOpen) && more && more.classList.contains('open')) { more.classList.remove('open'); return true; }
  if ((typeof chatOpen !== 'undefined' && chatOpen) || iaOpen || modalOpen || navStack.length > 1) { history.back(); return true; }
  return false;
};
function go(p) {
  if (p !== 'painel') cardsEditMode = false;
  if (!canAccess(p)) { if (p !== 'painel') notifyUser('Seu usuário não tem permissão para esta área. Peça ao administrador em Configurações → Usuários.'); p = 'painel'; }
  if (modalOpen) closeModal();
  if (p === page) { render(); window.scrollTo(0, 0); return; }
  page = p;
  navStack.push(p);
  pushNav({page: p});
  render(); window.scrollTo(0, 0);
}
function goOrders(filter) { orderFilter = filter || ''; orderClientFilter = 0; go('ordens'); }
function goFinance(filter) { financeFilter = filter || ''; finMonthKey = ''; go('financeiro'); }
function goSales(filter) { saleFilter = filter || ''; saleTab = 'historico'; go('vendas'); }
function goConfigBackup() { configTab = 'backup'; go('config'); }
function goConfigTab(tab) { configTab = tab; if (page === 'config') render(); else go('config'); window.scrollTo(0, 0); }
// Atalhos da área de trabalho: abrem Configurações → Temas já na seção certa.
function goConfigSection(sectionId) {
  configTab = 'temas';
  if (THEME_SECTION_CATEGORY[sectionId]) themeCategory = THEME_SECTION_CATEGORY[sectionId];
  if (page === 'config') render(); else go('config');
  setTimeout(() => {
    const el = document.getElementById(sectionId);
    if (!el) return;
    el.scrollIntoView({behavior: 'smooth', block: 'start'});
    el.classList.remove('config-flash'); void el.offsetWidth; el.classList.add('config-flash');
  }, 90);
}
function goIaReports() {
  go('relatorios');
  setTimeout(() => { const el = document.getElementById('ia-report-card'); if (el) el.scrollIntoView({behavior: 'smooth', block: 'start'}); }, 80);
}
function scrollToId(id) { const el = document.getElementById(id); if (el) el.scrollIntoView({behavior: 'smooth', block: 'start'}); }
function toggleMore() { const m = $('#more-menu'); if (m) m.classList.toggle('open'); }
const BOTTOM_NAV = [['painel', 'painel', 'Painel'], ['ordens', 'os', 'OS'], ['vendas', 'vendas', 'Vendas'], ['financeiro', 'financeiro', 'Financeiro']];
const MORE_NAV = [['agenda', 'Agenda de visitas'], ['lembretes', 'Lembretes preventivos'], ['clientes', 'Clientes'], ['servicos', 'Serviços'], ['estoque', 'Estoque'], ['feira', 'Feira de usados'], ['emprestimos', 'Peças emprestadas'], ['gestao', 'Gestão'], ['relatorios', 'Relatórios'], ['logs', 'Logs'], ['config', 'Configurações']];
// ---------- Foto de perfil do Rivaldo ----------
// Guardada nas configurações (settings.profilePhoto, data URL pequena):
// persiste no servidor/local, vai no backup e sincroniza. Sem foto
// personalizada, usa rivaldo.jpg (na cópia pública sem o arquivo,
// cai para as iniciais).
function profilePhotoOf() {
  const v = (DB.settings || {}).profilePhoto;
  return typeof v === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(v) ? v : '';
}
function profileAvatarImg(name, cls) {
  const src = profilePhotoOf() || 'rivaldo.jpg';
  return `<img class="${cls || ''}" src="${esc(src)}" alt="Foto de perfil de ${esc(name)}" onerror="this.outerHTML='<b>${esc((name || 'R')[0] || 'R')}</b>'">`;
}
let draftProfilePhoto = null;
function profilePhotoForm() {
  if (!isAdmin()) return notifyUser('Só o administrador pode mudar a foto de perfil.');
  draftProfilePhoto = null;
  const nome = c4Nome();
  const atual = profilePhotoOf();
  modal(`<h2>📸 Mudar foto de perfil</h2>
  <div class="profile-photo-edit">
    <span class="profile-photo-preview" id="profile-photo-preview">${profileAvatarImg(nome)}</span>
    <div>
      <label>Tirar foto ou escolher da galeria</label>
      <input id="profile-photo-file" type="file" accept="image/jpeg,image/png,image/webp" onchange="readProfilePhoto(this)">
      <div class="small muted">JPG, PNG ou WebP. A foto é recortada em círculo e reduzida aqui mesmo, para não pesar. Ela aparece no topo, no cartão do usuário e fica salva no sistema.</div>
    </div>
  </div>
  <p class="rowflex" style="margin-top:16px;flex-wrap:wrap">
    <button class="btn big" id="profile-photo-save" onclick="saveProfilePhoto()" disabled>Salvar foto</button>
    ${atual ? '<button class="btn ghost" onclick="removeProfilePhoto()">Remover e voltar à foto padrão</button>' : ''}
    <button class="btn ghost" onclick="closeModal()">Cancelar</button>
  </p>`);
}
function readProfilePhoto(input) {
  const f = input.files && input.files[0]; if (!f) return;
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(f.type)) { notifyUser('Escolha uma imagem JPG, PNG ou WebP.'); input.value = ''; return; }
  if (f.size > 10 * 1024 * 1024) { notifyUser('Essa imagem é muito grande (máximo 10 MB).'); input.value = ''; return; }
  const img = new Image();
  img.onload = () => {
    URL.revokeObjectURL(img.src);
    const side = Math.min(img.width, img.height);
    const size = Math.min(512, side);
    const c = document.createElement('canvas'); c.width = c.height = size;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, size, size);
    ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
    draftProfilePhoto = c.toDataURL('image/jpeg', 0.85);
    const prev = $('#profile-photo-preview');
    if (prev) prev.innerHTML = `<img src="${draftProfilePhoto}" alt="Prévia da nova foto de perfil">`;
    const btn = $('#profile-photo-save'); if (btn) btn.disabled = false;
  };
  img.onerror = () => notifyUser('Não consegui abrir essa imagem. Tente outra.');
  img.src = URL.createObjectURL(f);
}
async function saveProfilePhoto() {
  if (!draftProfilePhoto) return notifyUser('Escolha uma imagem primeiro.');
  const s = Object.assign({}, DB.settings, {profilePhoto: draftProfilePhoto});
  await api('/api/settings', {method: 'POST', body: JSON.stringify(s)});
  draftProfilePhoto = null;
  closeModal();
  await loadAll(); notifyUser('Foto de perfil atualizada! 📸'); render();
}
async function removeProfilePhoto() {
  const s = Object.assign({}, DB.settings, {profilePhoto: ''});
  await api('/api/settings', {method: 'POST', body: JSON.stringify(s)});
  draftProfilePhoto = null;
  closeModal();
  await loadAll(); notifyUser('Foto removida — voltou à foto padrão.'); render();
}
function profilePhotoCardHtml() {
  if (!isAdmin()) return '';
  const nome = c4Nome();
  return `<div class="card"><h3>📸 Foto de perfil</h3>
    <div class="profile-photo-edit">
      <span class="profile-photo-preview">${profileAvatarImg(nome)}</span>
      <div><p class="muted small" style="margin:0 0 10px">Essa é a foto que aparece no topo (“Olá, ${esc(nome)}”) e no cartão do usuário. Toque nela no painel ou no botão abaixo para trocar.</p>
      <button class="btn" onclick="profilePhotoForm()">Mudar foto de perfil</button></div>
    </div></div>`;
}
// Cartão do usuário no rodapé do menu lateral: Glass moderno e organizado,
// com avatar de iniciais, identificação, crédito/versão e ações claras.
function userInitials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '👤';
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}
function sideUserCard() {
  const u = currentUser();
  const name = u.name || u.username;
  return `<div class="side-foot user-card">
        <div class="user-card-head">
          <button type="button" class="user-avatar user-avatar-btn" onclick="profilePhotoForm()" title="Mudar foto de perfil" aria-label="Mudar foto de perfil">${profileAvatarImg(name)}<i class="user-online" title="Sessão ativa"></i></button>
          <span class="user-id"><b title="${esc(name)}">${esc(name)}</b><small>${esc(ROLE_LABELS[u.role] || u.role)} · @${esc(u.username)}</small></span>
        </div>
        <div class="user-meta"><span>Criado por Rivaldo Landim</span>${versionBadge('version-foot')}</div>
        <div class="user-actions">
          ${isAdmin() ? `<div class="user-appearance"><span>🎨 Aparência</span>${colorModeQuick('side')}</div>` : ''}
          <button type="button" class="user-action" onclick="downloadAndroidApp()" title="Baixar o aplicativo Android (APK)"><span class="user-action-ic" aria-hidden="true">📱</span><span>Baixar aplicativo</span><span class="user-action-arrow" aria-hidden="true">›</span></button>
          <div class="user-actions-row">
            <button type="button" class="user-action" onclick="myPasswordForm()"><span class="user-action-ic" aria-hidden="true">🔐</span><span>Minha senha</span></button>
            <button type="button" class="user-action user-action-exit" onclick="logout()"><span class="user-action-ic" aria-hidden="true">🚪</span><span>Sair</span></button>
          </div>
        </div>
      </div>`;
}
function moreUserCard() {
  const u = currentUser();
  const name = u.name || u.username;
  return `<div class="more-user-card">
      <button type="button" class="user-avatar user-avatar-btn" onclick="profilePhotoForm()" title="Mudar foto de perfil" aria-label="Mudar foto de perfil">${profileAvatarImg(name)}<i class="user-online" title="Sessão ativa"></i></button>
      <span class="user-id"><b title="${esc(name)}">${esc(name)}</b><small>${esc(ROLE_LABELS[u.role] || u.role)} · @${esc(u.username)}</small></span>
      ${versionBadge('version-foot')}
    </div>`;
}
let __debounceTimers={};
function debounceRender(key,fn){ clearTimeout(__debounceTimers[key]); __debounceTimers[key]=setTimeout(()=>{ fn(); const e=document.getElementById(key); if(e){ e.focus(); try{e.setSelectionRange(e.value.length,e.value.length);}catch(_){} } },220); }
function render() {
  const titles = {painel: 'Painel da bancada', ordens: 'Ordens de serviço', agenda: 'Agenda de visitas', lembretes: 'Lembretes preventivos', clientes: 'Clientes', servicos: 'Serviços', estoque: 'Estoque', vendas: 'Vendas', financeiro: 'Financeiro', gestao: 'Gestão', feira: 'Feira de usados', emprestimos: 'Peças emprestadas', relatorios: 'Relatórios', logs: 'Logs do sistema', config: 'Configurações'};
  const inMore = MORE_NAV.some(([p]) => p === page);
  $('#app').innerHTML = `<div class="layout page-${page}">
    <aside class="sidebar"><button type="button" class="logo logo-btn" onclick="go('painel')" title="Ir para o painel">${logoImg()}<b>${esc(brandName())}</b><small>Ordens de Serviço</small>${versionBadge('version-side')}</button>
      <nav class="nav">${NAV.filter(([p]) => canAccess(p)).map(navBtn).join('')}</nav>
      ${sideUserCard()}
    </aside>
    <header class="m-top"><button type="button" class="m-top-brand" onclick="go('painel')" title="Ir para o painel">${logoImg(40)}<span class="m-top-name"><b>${esc(brandName())}</b><small>Criado por Rivaldo Landim</small>${versionBadge('version-mobile')}</span></button>${clockWeather('mobile-clock')}${colorModeQuick('mobile')}${notificationBell('mobile-bell')}<button class="m-os" onclick="orderForm()">＋ OS</button></header>
    <main class="main"><div class="topbar ${page === 'painel' ? 'topbar-painel' : ''}"><button type="button" class="title-btn" onclick="go('painel')" title="Ir para o painel"><h1>${titles[page]}</h1></button>
      <div class="topbar-actions">${colorModeQuick('desktop')}${clockWeather('desktop-clock')}${notificationBell('desktop-bell')}<button class="btn ghost bench-top-btn" onclick="benchMode()" title="Tela grande só com as OS em andamento">🔧 Modo bancada</button>${['ordens','financeiro','vendas','servicos'].includes(page) ? '' : '<button class="btn big" onclick="orderForm()">＋ Nova ordem de serviço</button>'}</div></div>
      <div id="page"></div>
      <p class="m-credit">Criado por Rivaldo Landim<br>${versionBadge('version-foot-light')}</p></main>
    <div id="more-menu" class="more-menu">
      ${moreUserCard()}
      ${MORE_NAV.filter(([p]) => canAccess(p)).map(([p, l]) => { const n = NAV.find(([x]) => x === p) || [p, '📌', l, '#475569']; return `<button class="${page === p ? 'active' : ''}" onclick="go('${p}')">${navIconHtml(iconSetOf(), p, n[1], n[3])}<span>${l}</span></button>`; }).join('')}
      ${isAdmin() ? `<button onclick="cycleColorMode()">${colorModeMeta(colorModePref())[1]} Aparência: ${colorModeMeta(colorModePref())[2]} (tocar para mudar)</button>` : ''}
      <button onclick="downloadAndroidApp()">📱 Baixar aplicativo (Android)</button>
      <button onclick="openIosApp()">🍎 Aplicativo no iPhone (iOS)</button>
      <button onclick="profilePhotoForm()">📸 Mudar foto de perfil</button>
      <button onclick="myPasswordForm()">🔐 Minha senha (${esc(currentUser().username)})</button>
      <button onclick="logout()">🚪 Sair</button>
      <p>Criado por Rivaldo Landim<br>${versionBadge('version-foot')}</p>
    </div>
    <nav class="bottom-nav">
      ${BOTTOM_NAV.filter(([p]) => canAccess(p)).map(([p, i, l]) => `<button class="${page === p ? 'active' : ''}" onclick="go('${p}')"><span class="bn-ic">${bottomIconHtml(i)}${p === 'ordens' && DB.orders.some(o => OPEN_STATUS.includes(o.status)) ? `<em>${DB.orders.filter(o => OPEN_STATUS.includes(o.status)).length}</em>` : ''}</span>${l}</button>`).join('')}
      <button class="${inMore ? 'active' : ''}" onclick="toggleMore()"><span class="bn-ic">${bottomIconHtml('mais')}</span>Mais</button>
    </nav></div>`;
  try { tickClock(); } catch (e) {}
  try { ensureWeather(false); } catch (e) {}
  try { ensureAssistantChat(); } catch (e) {}
  try {
    ({painel: viewPainel, ordens: viewOrdens, agenda: viewAgenda, lembretes: viewLembretes, clientes: viewClientes, servicos: viewServicos, estoque: viewEstoque, vendas: viewVendas, feira: viewFeira, emprestimos: viewEmprestimos, financeiro: viewFinanceiro, gestao: viewGestao, relatorios: viewRelatorios, logs: viewLogs, config: viewConfig})[page]();
  } catch (e) {
    const pg = $('#page');
    if (pg) pg.innerHTML = `<div class="card" style="text-align:center;padding:28px">
      <div style="font-size:38px" aria-hidden="true">🤖</div>
      <h3>Ops, esta tela não abriu</h3>
      <p class="muted">O resto do sistema continua funcionando. Toque em tentar de novo ou volte ao painel.</p>
      <p class="rowflex" style="justify-content:center;flex-wrap:wrap">
        <button type="button" class="btn big" onclick="render()">🔄 Tentar de novo</button>
        <button type="button" class="btn ghost" onclick="go('painel')">🏠 Ir para o painel</button></p></div>`;
  }
}
function modal(html) {
  if (!modalOpen) { modalOpen = true; pushNav({page, modal: true}); }
  $('#modal').innerHTML = `<div class="modal-bg" onclick="if(event.target===this)closeModal()"><div class="modal-box">${html}</div></div>`;
}
async function closeModal() {
  if (clientFromOrder) return cancelClientForm(); // fechar o cadastro volta para a OS, sem perder o preenchido
  if (!modalOpen && !$('#modal').innerHTML) return;
  if (!forceCloseModal && typeof hasUnsavedOrderChanges === 'function' && hasUnsavedOrderChanges()) {
    if (!await confirmDiscardUnsaved()) return;
    editingOrderText = null; orderFormGuard = null;
  }
  forceCloseModal = false;
  modalOpen = false;
  $('#modal').innerHTML = '';
  consumeNavEntry();
}
function field(id, label, value, type, extra) {
  return `<div><label>${label}</label><input id="f-${id}" type="${type || 'text'}" value="${esc(value ?? '')}" ${extra || ''}></div>`;
}
function val(id) { const e = $('#f-' + id); return e ? e.value.trim() : ''; }

// ---------- Comparativos e rótulos de gráficos ----------
function monthKeyOffset(offset) {
  const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + offset);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
}
function monthLabel(key) {
  const [y, m] = String(key).split('-').map(Number);
  const label = new Date(y, (m || 1) - 1, 1).toLocaleDateString('pt-BR', {month: 'short', year: '2-digit'}).replace('.', '');
  return label;
}
function moneyShort(c) {
  const v = (c || 0) / 100;
  if (Math.abs(v) >= 1000) return 'R$ ' + (v / 1000).toLocaleString('pt-BR', {minimumFractionDigits: 1, maximumFractionDigits: 1}) + ' mil';
  return money(c);
}
function deltaBadge(current, previous, lowerBetter) {
  if (!previous) return current ? '<span class="delta neutral">sem base no mês anterior</span>' : '<span class="delta neutral">igual ao mês anterior</span>';
  const pct = (current - previous) / Math.abs(previous) * 100;
  if (Math.abs(pct) < 0.5) return '<span class="delta neutral">▬ 0% vs mês anterior</span>';
  const up = pct > 0;
  const good = lowerBetter ? !up : up;
  return `<span class="delta ${good ? 'good' : 'bad'}">${up ? '▲' : '▼'} ${Math.abs(pct).toLocaleString('pt-BR', {maximumFractionDigits: 0})}% vs mês anterior</span>`;
}
function financeMonth(key) {
  const paid = DB.finance.filter(f => (f.paidDate || '').startsWith(key));
  const entradas = paid.filter(f => f.kind === 'receita').reduce((s, f) => s + f.amountCents, 0);
  const saidas = paid.filter(f => f.kind === 'despesa').reduce((s, f) => s + f.amountCents, 0);
  return {entradas, saidas, saldo: entradas - saidas};
}

// ---------- Painel ----------
function viewPainel() {
  const abertas = DB.orders.filter(o => ['aberta', 'aguardando_aprovacao', 'em_reparo', 'aguardando_peca'].includes(o.status));
  const andamento = DB.orders.filter(o => OPEN_STATUS.includes(o.status));
  const late = abertas.filter(o => o.dueDate && o.dueDate < today());
  const prontas = DB.orders.filter(o => o.status === 'pronta');
  const month = monthKeyOffset(0);
  const paidMonth = DB.finance.filter(f => (f.paidDate || '').startsWith(month));
  const entrou = paidMonth.filter(f => f.kind === 'receita').reduce((s, f) => s + f.amountCents, 0);
  const saiu = paidMonth.filter(f => f.kind === 'despesa').reduce((s, f) => s + f.amountCents, 0);
  const receber = DB.finance.filter(f => f.kind === 'receita' && !f.paidDate);
  const receberTotal = receber.reduce((s, f) => s + f.amountCents, 0);
  const receberVencidos = receber.filter(f => f.dueDate && f.dueDate < today()).length;
  const vendasMes = DB.sales.filter(v => (v.date || '').startsWith(month));
  const vendasTotal = vendasMes.reduce((s, v) => s + (v.totalCents || 0), 0);
  const prevMonth = monthKeyOffset(-1);
  const saldoAnterior = financeMonth(prevMonth).saldo;
  const vendasAnterior = DB.sales.filter(v => (v.date || '').startsWith(prevMonth)).reduce((s, v) => s + (v.totalCents || 0), 0);
  const osAbertasAnterior = DB.orders.filter(o => (o.openedDate || '').startsWith(prevMonth)).length;
  const osAbertasMes = DB.orders.filter(o => (o.openedDate || '').startsWith(month)).length;
  const produtosAtivos = DB.products.filter(p => p.active !== 0);
  const estoqueValor = produtosAtivos.reduce((s, p) => s + (p.stock || 0) * (p.priceCents || 0), 0);
  const dateLong = new Date().toLocaleDateString('pt-BR', {weekday: 'long', day: 'numeric', month: 'long'});
  const kpi = (id, label, value, sub, ic, action, hint) => {
    const size = kpiSizeOf(id);
    const style = `${kpiVars(id)}${size.h ? `;min-height:${size.h}px` : ''}`;
    const inner = `<span class="kpi-top"><span class="kpi-label">${label}</span>${kpiIconHtml(ic, kpiGradient(id))}</span>
      <span class="kpi-value">${value}</span><span class="kpi-sub">${sub}</span>
      <span class="kpi-open">${hint} ›</span>`;
    if (!cardsEditMode)
      return `<div class="kpi-card clickable" role="button" tabindex="0" data-kpi="${id}" data-span="${size.span}" style="${style}" onclick="if(!suppressCardClick()){${action}}" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();if(!suppressCardClick()){${action}}}" title="${hint}" aria-label="${label}: ${hint}">${inner}</div>`;
    const custom = cardColorsOf()[id];
    return `<div class="kpi-card kpi-editing" data-kpi="${id}" data-span="${size.span}" style="${style}" onpointerdown="startCardDrag(event,'${id}')" title="Arraste para mudar de lugar">
      <span class="card-edit-tools">
        <span class="card-drag-handle" title="Arraste para mudar de lugar" aria-hidden="true">⠿</span>
        <button type="button" class="card-edit-step" onclick="event.stopPropagation();resizeCardStep('${id}',-1)" title="Diminuir este card" aria-label="Diminuir ${esc(kpiMeta(id)[1])}">−</button>
        <button type="button" class="card-edit-step" onclick="event.stopPropagation();resizeCardStep('${id}',1)" title="Aumentar este card" aria-label="Aumentar ${esc(kpiMeta(id)[1])}">＋</button>
        <label class="card-edit-color" title="Cor deste cartão">🎨<input type="color" value="${custom || kpiMeta(id)[2]}" onchange="setCardColor('${id}',this.value)" aria-label="Cor do cartão ${esc(kpiMeta(id)[1])}"></label>
        <button type="button" class="card-edit-remove" onclick="toggleKpiCard('${id}',false)" title="Remover este cartão do painel" aria-label="Remover ${esc(kpiMeta(id)[1])}">✕</button>
      </span>
      ${inner}
      <span class="card-resize" onpointerdown="startCardResize(event,'${id}')" title="Arraste para esticar (largura e altura)" aria-hidden="true">⤡</span>
    </div>`;
  };
  const kpiCustom = (id, label, innerHtml) => {
    const size = kpiSizeOf(id);
    const style = `${kpiVars(id)}${size.h ? `;min-height:${size.h}px` : ''}`;
    const inner = `<span class="kpi-top"><span class="kpi-label">${label}</span></span>${innerHtml}`;
    if (!cardsEditMode)
      return `<div class="kpi-card kpi-custom" data-kpi="${id}" data-span="${size.span}" style="${style}">${inner}</div>`;
    const custom = cardColorsOf()[id];
    return `<div class="kpi-card kpi-custom kpi-editing" data-kpi="${id}" data-span="${size.span}" style="${style}" onpointerdown="startCardDrag(event,'${id}')" title="Arraste para mudar de lugar">
      <span class="card-edit-tools">
        <span class="card-drag-handle" title="Arraste para mudar de lugar" aria-hidden="true">⠿</span>
        <button type="button" class="card-edit-step" onclick="event.stopPropagation();resizeCardStep('${id}',-1)" title="Diminuir este card" aria-label="Diminuir ${esc(kpiMeta(id)[1])}">−</button>
        <button type="button" class="card-edit-step" onclick="event.stopPropagation();resizeCardStep('${id}',1)" title="Aumentar este card" aria-label="Aumentar ${esc(kpiMeta(id)[1])}">＋</button>
        <label class="card-edit-color" title="Cor deste cartão">🎨<input type="color" value="${custom || kpiMeta(id)[2]}" onchange="setCardColor('${id}',this.value)" aria-label="Cor do cartão ${esc(kpiMeta(id)[1])}"></label>
        <button type="button" class="card-edit-remove" onclick="toggleKpiCard('${id}',false)" title="Remover este cartão do painel" aria-label="Remover ${esc(kpiMeta(id)[1])}">✕</button>
      </span>
      ${inner}
      <span class="card-resize" onpointerdown="startCardResize(event,'${id}')" title="Arraste para esticar (largura e altura)" aria-hidden="true">⤡</span>
    </div>`;
  };
  // Fluxo de caixa: últimos 6 meses (valores baixados)
  const months = [];
  for (let i = 5; i >= 0; i--) {
    const key = monthKeyOffset(-i);
    const f = financeMonth(key);
    months.push({key, label: monthLabel(key), current: i === 0, entradas: f.entradas, saidas: f.saidas, saldo: f.saldo});
  }
  const maxFlow = Math.max(1, ...months.flatMap(m => [m.entradas, m.saidas]));
  const aPagar = DB.finance.filter(f => f.kind === 'despesa' && !f.paidDate)
    .sort((a, b) => (a.dueDate || '9999') < (b.dueDate || '9999') ? -1 : 1).slice(0, 5);
  const aPagarTotal = DB.finance.filter(f => f.kind === 'despesa' && !f.paidDate).reduce((s2, f) => s2 + f.amountCents, 0);
  const estoqueBaixo = produtosAtivos.filter(p => (p.stock || 0) <= (p.minStock || 0));
  const visitasHoje = (DB.visits || []).filter(v => v.status === 'agendada' && v.date === today());
  const heroInfoValues = {
    osAndamento: ['🧾', andamento.length + ' OS em andamento', "goOrders('abertas')"],
    prontas: ['✅', prontas.length + ' pronta(s) p/ entrega', "goOrders('pronta')"],
    saldo: ['💰', 'Saldo do mês ' + money(entrou - saiu), "goFinance('mes')"],
    receber: ['📈', 'A receber ' + money(receberTotal), "goFinance('receber')"],
    vendas: ['🛒', 'Vendas do mês ' + money(vendasTotal), "goSales('mes')"],
    estoque: ['📦', 'Estoque ' + money(estoqueValor), "go('estoque')"],
    clientes: ['👥', DB.clients.length + ' cliente(s)', "go('clientes')"],
    visitasHoje: ['📅', visitasHoje.length + ' visita(s) hoje', "go('agenda')"]
  };
  const heroButtonActions = {
    novaOs: ['＋ Nova OS', 'orderForm()', 'white'],
    novaVenda: [icon('vendas', 19) + ' Nova venda', 'saleForm()', 'ghosty'],
    financeiro: [icon('financeiro', 19) + ' Lançar no financeiro', 'financeForm()', 'ghosty'],
    agenda: [icon('agenda', 19) + ' Agenda', "go('agenda')", 'ghosty'],
    clientes: [icon('clientes', 19) + ' Clientes', "go('clientes')", 'ghosty'],
    estoque: [icon('estoque', 19) + ' Estoque', "go('estoque')", 'ghosty'],
    ordens: [icon('os', 19) + ' Ordens de serviço', "go('ordens')", 'ghosty'],
    lembretes: [icon('lembretes', 19) + ' Lembretes', "go('lembretes')", 'ghosty']
  };
  $('#page').innerHTML = `
  ${c4TopHtml()}
  ${isAdmin() ? `<nav class="panel-custom-bar" aria-label="Personalizar a área de trabalho">
    <span class="panel-custom-label">🎨 Personalizar</span>
    ${colorModeSegmentedHtml()}
    <span class="panel-custom-btns">
      ${cardsEditMode
        ? '<button type="button" class="panel-custom-btn is-active" onclick="finishEditCards()" title="Concluir a edição dos cards" aria-label="Concluir cards">✅<span class="pcb-label"> Concluir cards</span></button>'
        : '<button type="button" class="panel-custom-btn" onclick="startEditCards()" title="Arraste, redimensione, mude as cores e escolha os cards do painel" aria-label="Editar cards">🃏<span class="pcb-label"> Editar cards</span></button>'}
      <button type="button" class="panel-custom-btn" onclick="goConfigSection('config-temas')" title="Temas em degradê e estilo visual (claro/escuro fica aqui no painel)" aria-label="Temas">🎨<span class="pcb-label"> Temas</span></button>
      <button type="button" class="panel-custom-btn" onclick="goConfigSection('config-icones')" title="Conjuntos de ícones do menu e dos cartões" aria-label="Ícones">🧩<span class="pcb-label"> Ícones</span></button>
    </span>
  </nav>` : ''}
  ${c4RestHtml()}
  ${isAdmin() ? (cardsEditMode ? `<div class="cards-edit-bar" role="toolbar" aria-label="Editar cards">
      <b>🃏 Editando cards</b>
      <span>Arraste um card para mudar de lugar · puxe o canto ⤡ para esticar · 🎨 muda a cor · ✕ remove. Funciona com mouse e toque.</span>
      <span class="cards-edit-bar-btns">
        <button type="button" class="btn ghost small" onclick="resetCardsLayout()">↩️ Voltar ao padrão</button>
        <button type="button" class="btn small" onclick="finishEditCards()">✅ Concluir</button>
      </span>
    </div>` : '') : ''}
  ${DB.demo && DB.demo.present ? `<div class="card" style="border:2px dashed var(--p2)"><h3>🧪 Você está vendo a base de demonstração</h3><p class="muted">Clientes, OS, estoque e financeiro abaixo são <b>fictícios</b>, só para conhecer o sistema. Quando quiser começar de verdade, exclua a demonstração — suas configurações e dados reais são preservados.</p><p class="rowflex" style="flex-wrap:wrap"><button class="btn danger" onclick="clearDemo()">🗑️ Excluir demonstração e começar do zero</button><button class="btn ghost" onclick="goConfigBackup()">Ver em Configurações → Backup</button></p></div>` : ''}
  ${(() => {
    const kpis = {
      osAbertas: kpi('osAbertas', 'OS ABERTAS', abertas.length, `${late.length} atrasada(s) · ${osAbertasMes} aberta(s) no mês<br>${deltaBadge(osAbertasMes, osAbertasAnterior)}`, 'os', "goOrders('abertas')", 'Ver OS abertas'),
      prontas: kpi('prontas', 'PRONTAS P/ ENTREGA', prontas.length, 'aguardando o cliente', 'check', "goOrders('pronta')", 'Ver OS prontas'),
      saldo: kpi('saldo', 'SALDO DO MÊS', money(entrou - saiu), `entrou ${money(entrou)} · saiu ${money(saiu)}<br>${deltaBadge(entrou - saiu, saldoAnterior)}`, 'financeiro', "goFinance('mes')", 'Ver financeiro do mês'),
      receber: kpi('receber', 'A RECEBER', money(receberTotal), `${receberVencidos} vencido(s)`, 'chart', "goFinance('receber')", 'Ver a receber'),
      vendas: kpi('vendas', 'VENDAS DO MÊS', money(vendasTotal), `${vendasMes.length} venda(s)<br>${deltaBadge(vendasTotal, vendasAnterior)}`, 'vendas', "goSales('mes')", 'Ver vendas do mês'),
      estoque: kpi('estoque', 'VALOR EM ESTOQUE', money(estoqueValor), `${produtosAtivos.length} produto(s)`, 'box', "go('estoque')", 'Ver estoque'),
      clientes: kpi('clientes', 'CLIENTES', DB.clients.length, 'cadastrados na bancada', 'clientes', "go('clientes')", 'Ver clientes'),
      estoqueBaixo: kpi('estoqueBaixo', 'ESTOQUE BAIXO', estoqueBaixo.length, 'produto(s) no mínimo ou zerado(s)', 'box', "go('estoque')", 'Ver estoque'),
      aPagar: kpi('aPagar', 'A PAGAR', money(aPagarTotal), `${aPagar.length} conta(s) em aberto`, 'chart', "goFinance('pagar')", 'Ver a pagar'),
      visitasHoje: kpi('visitasHoje', 'VISITAS DE HOJE', visitasHoje.length, 'agendada(s) para hoje', 'agenda', "go('agenda')", 'Ver agenda'),
      noticias: kpiCustom('noticias', '📰 NOTÍCIAS DE TECNOLOGIA', `
        <span class="news-filters">
          ${[['todas','Todas'],['hardware','💻 Hardware'],['gpu','🎮 Placas de vídeo'],['jogos','🕹️ Jogos']].map(([f, label]) =>
            `<button type="button" class="news-filter ${noticiasFiltro === f ? 'sel' : ''}" onclick="filterNoticias('${f}')">${label}</button>`).join('')}
          <button type="button" class="news-filter" onclick="loadNoticias(true)" title="Buscar notícias novas">↻ Atualizar</button>
        </span>
        <span class="news-list" id="noticias-list"><span class="muted small">Buscando notícias de computadores, placas de vídeo e jogos…</span></span>
        <span class="kpi-sub">Fontes públicas: Adrenaline · Hardware.com.br · Canaltech · IGN Brasil</span>`),
      clima: kpiCustom('clima', '🌤️ CLIMA', `
        <span class="clima-card-main"><span class="clima-card-icon" data-weather-icon>🌡️</span>
        <span><span class="kpi-value" data-weather-temp>--°</span>
        <span class="kpi-sub"><b>${esc(weatherCity().name)}</b> · <span data-weather-cond>buscando o tempo…</span><span data-weather-minmax></span><span data-weather-alert></span></span></span></span>
        <button type="button" class="btn small ghost" onclick="openWeatherCity()">🌤️ Trocar a cidade</button>`)
    };
    const visible = kpiOrderOf().filter(id => !kpiHiddenOf().includes(id));
    const grid = visible.length
      ? `<div class="kpi-grid${cardsEditMode ? ' kpi-grid-editing' : ''}">${visible.map(id => kpis[id]).join('')}</div>`
      : '<div class="card"><p class="muted">Todos os cartões do painel estão ocultos. Para mostrar de novo: <button type="button" class="btn small ghost" onclick="startEditCards()">🃏 Editar cards no painel</button></p></div>';
    if (visible.includes('noticias')) setTimeout(() => loadNoticias(false), 30);
    if (visible.includes('clima')) setTimeout(() => ensureWeather(false), 30);
    if (!cardsEditMode) return grid;
    const hiddenKpis = kpiOrderOf().filter(id => kpiHiddenOf().includes(id));
    const gallery = `<div class="card cards-gallery">
      <h3>➕ Galeria de cards</h3>
      <p class="muted small">Cards que você pode colocar no painel. Toque em <b>Adicionar</b> para colocar, e no <b>✕</b> de um card para tirar.</p>
      ${hiddenKpis.length ? `<div class="kpi-preview-grid">${hiddenKpis.map(id => `<span class="cards-gallery-item">
        <span class="kpi-card kpi-mini" style="${kpiVars(id)}"><span class="kpi-label">${esc(kpiMeta(id)[1])}</span><span class="kpi-value">＋</span></span>
        <button type="button" class="btn small" onclick="toggleKpiCard('${id}',true)">＋ Adicionar ${esc(kpiMeta(id)[1])}</button>
      </span>`).join('')}</div>` : '<p class="muted">Todos os cards já estão no painel. 🎉</p>'}
      <h4>Outros cards do painel</h4>
      <div class="cards-gallery-panel">${PANEL_CARDS.map(([id, label]) => { const shown = !panelHiddenOf().includes(id); return `<span class="cards-gallery-chip">${label}
        <button type="button" class="btn small ${shown ? 'ghost' : ''}" onclick="togglePanelCard('${id}',${shown ? 'false' : 'true'})">${shown ? '✕ Remover' : '＋ Adicionar'}</button></span>`; }).join('')}</div>
    </div>`;
    return grid + gallery;
  })()}
  <button class="ia-home-card clickable"${panelHideAttr('ia')} onclick="goIaReports()" title="Abrir a análise de relatórios com IA">
    <span class="ia-home-ic">✨</span>
    <span class="ia-home-text"><b>Análise da bancada com IA</b><small>${DB.settings && DB.settings.iaReportAnalysis && DB.settings.iaReportAnalysis.text
      ? 'Última análise em ' + new Date(DB.settings.iaReportAnalysis.at).toLocaleDateString('pt-BR') + ' · toque para ver ou refazer'
      : 'A IA lê os gráficos e relatórios e aponta o que está bom, o que preocupa e o que fazer'}</small></span>
    <span class="ia-home-arrow">›</span>
  </button>
  <button class="backup-card clickable"${panelHideAttr('backup')} onclick="goConfigBackup()" title="Abrir configurações de backup">
    <span class="backup-ic">${icon('backup', 26)}</span>
    <span class="backup-text"><b>Backup automático</b><small>Ligado · todo dia às 23:00${DB.lastBackup ? ' · último em ' + fmtDate(DB.lastBackup.at) : ' · primeiro esta noite'}</small></span>
    <span class="backup-arrow">›</span>
  </button>
  <div class="panel-cols${panelHiddenOf().includes('osAndamento') !== panelHiddenOf().includes('fluxo') ? ' panel-cols-single' : ''}"${panelHiddenOf().includes('osAndamento') && panelHiddenOf().includes('fluxo') ? ' style="display:none"' : ''}><div class="card os-home"${panelHideAttr('osAndamento')}><div class="flow-head"><span><h3>OS em andamento</h3><small class="muted">Equipamentos em bancada</small></span><button type="button" class="btn small ghost" onclick="goOrders('abertas')">Ver todas ›</button></div>${andamento.length ? andamento.slice(0,6).map(o => `
    <div class="os-row clickable" title="Abrir OS #${o.id}" onclick="orderDetail(${o.id})">
      ${o.equipmentImageUrl||o.photoBefore ? `<button type="button" class="os-thumb-btn" title="Ampliar foto do equipamento" onclick="event.stopPropagation();enlargePhoto('${esc(o.equipmentImageUrl||o.photoBefore)}','Equipamento da OS #${o.id}')"><img class="os-thumb" src="${esc(o.equipmentImageUrl||o.photoBefore)}" alt=""></button>` : `<span class="os-thumb os-thumb-ic">${/notebook|laptop/i.test((o.equipment||'')+(o.brandModel||''))?'💻':/impressora/i.test(o.equipment||'')?'🖨️':'🖥️'}</span>`}
      <span class="os-row-main"><b>OS #${o.id} · ${esc(o.equipment||'Equipamento')} ${esc(o.brandModel||'')}</b><small>${esc(clientName(o.clientId))} · Aberta em ${fmtDate(o.openedDate)}</small></span>
      ${o.dueDate && o.dueDate < today() ? `<span class="badge bad">Atrasada</span>` : statusBadge(o.status, true)}
      <span class="muted small">${o.dueDate?fmtDate(o.dueDate):''} ›</span>
      ${osStatusBar(o.status)}
    </div>`).join('') : '<p class="muted">Nenhuma OS em andamento.</p>'}</div>
  <div class="card flow-card"${panelHideAttr('fluxo')}>
    <div class="flow-head"><span><h3>📊 Fluxo de caixa</h3><small class="muted">Últimos 6 meses · Entradas x Saídas</small></span><button type="button" class="btn small ghost" onclick="goFinance('mes')">Ver financeiro ›</button>
      <button type="button" class="flow-legend clickable-text" onclick="goFinance('mes')" title="Ver financeiro"><i class="dot in"></i>Entradas <i class="dot out"></i>Saídas</button></div>
    <div class="flow-axis">Escala: topo do gráfico = ${money(maxFlow)}</div>
    <div class="flow-chart">${months.map(m => `<button type="button" class="flow-col clickable ${m.current ? 'current' : ''}" onclick="goFinance('mes')" title="${esc(m.label)} · entradas ${money(m.entradas)} · saídas ${money(m.saidas)} — ver financeiro">
      <div class="flow-values"><span class="in">↑ ${moneyShort(m.entradas)}</span><span class="out">↓ ${moneyShort(m.saidas)}</span></div>
      <div class="flow-bars">
        <div class="flow-bar in" style="height:${Math.max(2, m.entradas / maxFlow * 100)}%" title="${esc(m.label)} · Entradas ${money(m.entradas)}"></div>
        <div class="flow-bar out" style="height:${Math.max(2, m.saidas / maxFlow * 100)}%" title="${esc(m.label)} · Saídas ${money(m.saidas)}"></div>
      </div><span class="flow-label">${esc(m.label)}${m.current ? '<em>mês atual</em>' : ''}</span>
      <small class="flow-balance ${m.saldo < 0 ? 'neg' : ''}">saldo ${moneyShort(m.saldo)}</small></button>`).join('')}</div>
    <p class="flow-note">Valores já recebidos/pagos, últimos 6 meses · ↑ entradas · ↓ saídas</p>
  </div></div>
  ${supportCardHtml()}
  ${reviewsCardHtml()}
  ${panelHiddenOf().includes('agenda') ? '' : agendaHomeHtml()}
  <h3 class="section-title"${panelHideAttr('apagar')}>A pagar em breve</h3>
  ${aPagar.length ? aPagar.map(f => `<div class="pay-row clickable"${panelHideAttr('apagar')} title="Abrir lançamento" onclick="financeForm(${f.id})">
      <span class="pay-ic">${icon('up', 24)}</span>
      <button type="button" class="pay-main clickable-text" onclick="financeForm(${f.id})" title="Abrir lançamento"><b>${esc(f.description)}</b>
        <small>${esc(f.category || '')}${f.clientId ? ' · ' + esc(clientName(f.clientId)) : ''}</small>
        <small class="${f.dueDate && f.dueDate < today() ? 'late' : 'muted'}">${f.dueDate && f.dueDate < today() ? 'Vencido em' : 'Vence em'} ${fmtDate(f.dueDate)}</small></button>
      <span class="pay-amount">−${money(f.amountCents)}</span>
      <span class="pay-actions">
        <button class="btn pay-btn" onclick="event.stopPropagation();payFinance(${f.id})">✓ Baixar</button>
        <button class="icon-btn" title="Editar" onclick="event.stopPropagation();financeForm(${f.id})">${icon('edit', 19)}</button>
        <button class="icon-btn danger-ic" title="Excluir" onclick="event.stopPropagation();delCol('finance',${f.id})">${icon('trash', 19)}</button>
      </span>
    </div>`).join('') : `<div class="card"${panelHideAttr('apagar')}><p class="muted">Nada a pagar em aberto. Graças a Deus! 🙏</p></div>`}
  ${staleOrdersPanelHtml()}
  ${panelAppDownloadHtml()}
  ${isAdmin() ? panelSyncMiniHtml() : ''}`;
}
function orderTable(list) {
  if (!list.length) return '<p class="muted">Nenhuma ordem aqui.</p>';
  return `<div style="overflow:auto"><table><tr><th>OS</th><th>Cliente</th><th>Equipamento</th><th>Status</th><th>Abertura</th><th>Prazo</th><th>Total</th><th></th></tr>
  ${list.map(o => `<tr class="clickable-row" title="Abrir OS #${o.id}" onclick="orderDetail(${o.id})"><td><b>#${o.id}</b></td><td><button type="button" class="clickable-text" title="Abrir histórico do cliente" onclick="event.stopPropagation();clientHistory(${o.clientId})">${esc(clientName(o.clientId))}</button></td><td><div class="rowflex">${o.equipmentImageUrl ? `<button type="button" class="thumb-btn" title="Ampliar foto do equipamento" onclick="event.stopPropagation();enlargePhoto('${esc(o.equipmentImageUrl)}','Equipamento da OS #${o.id}')"><img class="thumb" src="${esc(o.equipmentImageUrl)}" alt=""></button>` : ''}<span>${esc(o.equipment || '')} ${esc(o.brandModel || '')}</span></div></td><td>${statusBadge(o.status, true)}${osStatusBar(o.status)}</td><td>${fmtDate(o.openedDate)}</td><td>${fmtDate(o.dueDate)}${o.dueDate && o.dueDate < today() && !['entregue','cancelada'].includes(o.status) ? ' <button type="button" class="badge badge-btn bad" title="Ver OS abertas" onclick="event.stopPropagation();goOrders(\'abertas\')">atrasada</button>' : ''}</td><td>${money(orderTotal(o))}</td>
  <td><div class="action-row"><button type="button" class="btn small ghost btn-open" aria-label="Abrir OS #${o.id}" title="Abrir OS" onclick="event.stopPropagation();orderDetail(${o.id})">${icon('eye',18)}<span>Abrir</span></button><button type="button" class="btn icon-btn btn-whats" aria-label="Enviar WhatsApp" title="Enviar WhatsApp" onclick="event.stopPropagation();whatsOrder(${o.id})">${icon('whatsapp',21)}</button><button type="button" class="btn icon-btn btn-email" aria-label="Enviar e-mail" title="Enviar e-mail" onclick="event.stopPropagation();emailOrder(${o.id})">${icon('mail',21)}</button>${orderTotal(o) - orderPaid(o) > 0 ? `<button type="button" class="btn icon-btn btn-money" aria-label="Baixar / receber" title="Baixar / receber" onclick="event.stopPropagation();receiveOrder(${o.id})">${icon('money',21)}</button>` : ''}</div></td></tr>`).join('')}</table></div>`;
}


// ---------- Inteligência Artificial (Google Gemini) ----------
let iaTarget = null; // {fieldId, context, kind, original}
function iaButton(fieldId, context, kind) {
  return `<button type="button" class="ia-pill" title="Corrigir ou melhorar com inteligência artificial" onclick="openIa('${fieldId}','${context}','${kind || 'os'}',this)"><span class="ia-pill-spark">✨</span> IA</button>`;
}
// Acha o campo certo a partir do botão tocado: primeiro o campo logo depois do
// rótulo (valor atual do DOM, digitado e ainda não salvo), depois qualquer
// elemento com o id que tenha texto — nunca o valor salvo/renderizado.
function findIaField(fieldId, btn) {
  if (btn) {
    const wrap = btn.closest('.ia-field');
    if (wrap) {
      const inWrap = wrap.querySelector('textarea, input');
      if (inWrap) return inWrap;
    }
    const row = btn.closest('.ia-label-row');
    let el = row ? row.nextElementSibling : null;
    while (el && !/^(TEXTAREA|INPUT)$/.test(el.tagName)) el = el.nextElementSibling;
    if (el) return el;
    const scope = btn.closest('.modal-box') || document;
    const scoped = scope.querySelector('#' + CSS.escape(fieldId));
    if (scoped) return scoped;
  }
  const all = document.querySelectorAll('#' + CSS.escape(fieldId));
  for (const el of all) if (el.value && el.value.trim()) return el;
  return all[0] || null;
}
function iaLabel(fieldId, label, kind) {
  return `<div class="ia-label-row"><label>${label}</label>${iaButton(fieldId, label, kind)}</div>`;
}
// Campo de texto com IA já pronta: caixa maior e as três opções embaixo,
// tocou já chama a IA com o texto atual (mesmo sem salvar).
function iaActions(fieldId, label, kind) {
  const acts = kind === 'mensagem'
    ? [['mensagem', '✏️', 'Corrigir'], ['mensagem_melhorar', '✨', 'Melhorar'], ['mensagem_gerar', '📝', 'Gerar']]
    : [['corrigir', '✏️', 'Corrigir'], ['melhorar', '✨', 'Melhorar'], ['gerar', '📝', 'Gerar']];
  return `<div class="ia-actions" role="group" aria-label="Inteligência Artificial — ${label}">
    <span class="ia-actions-label">✨ IA:</span>
    ${acts.map(([task, ic, txt], i) => `<button type="button" class="ia-action-btn${i === 0 ? ' primary' : ''}" title="${txt} com inteligência artificial" onclick="openIa('${fieldId}','${label}','${kind || 'os'}',this,'${task}')"><span aria-hidden="true">${ic}</span> ${txt}</button>`).join('')}
  </div>`;
}
function iaField(fieldId, label, value, rows, kind) {
  return `<div class="ia-field">${iaLabel(fieldId, label, kind)}<textarea class="ia-textarea" id="${fieldId}" rows="${rows || 5}">${esc(value || '')}</textarea>${iaActions(fieldId, label, kind)}</div>`;
}
function iaInputField(fieldId, label, value, kind) {
  return `<div class="ia-field">${iaLabel(fieldId, label, kind)}<input id="${fieldId}" value="${esc(value || '')}">${iaActions(fieldId, label, kind)}</div>`;
}
function iaLoadingHtml(msg) {
  return `<div class="ia-loading-box" role="status"><span class="ia-spinner" aria-hidden="true"></span>
    <span><b>${esc(msg)}</b><small>Modelo rápido · <span class="ia-elapsed" data-start="${Date.now()}">0s</span> — respostas repetidas vêm do cache, na hora.</small></span>
    <span class="ia-dots" aria-hidden="true"><i></i><i></i><i></i></span></div>`;
}
setInterval(() => document.querySelectorAll('.ia-elapsed').forEach(el => {
  el.textContent = Math.max(0, Math.round((Date.now() - (+el.dataset.start || Date.now())) / 1000)) + 's';
}), 500);
function iaModal(html) {
  if (!iaOpen) { iaOpen = true; pushNav({page, modal: modalOpen, ia: true}); }
  $('#ia-modal').innerHTML = html;
}
function closeIa() {
  if (!iaOpen && !$('#ia-modal').innerHTML) { iaTarget = null; return; }
  iaOpen = false; $('#ia-modal').innerHTML = ''; iaTarget = null;
  consumeNavEntry();
}
function openIa(fieldId, context, kind, btn, autoTask) {
  // Encerra a digitação/composição do teclado (voz/autocorreção) para o texto
  // já escrito entrar no valor do campo antes de ler.
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  const field = findIaField(fieldId, btn);
  const text = field ? field.value.trim() : '';
  iaTarget = {fieldId, context, kind, original: text, fieldEl: field};
  const configured = DB.ia && DB.ia.configured;
  const options = kind === 'mensagem'
    ? [['mensagem', '✏️', 'Corrigir mensagem', 'Ortografia, clareza e tom cordial, mantendo as variáveis {cliente}, {os}…'],
       ['mensagem_melhorar', '✨', 'Melhorar mensagem', 'Reescreve de forma cordial e profissional, mantendo as variáveis'],
       ['mensagem_gerar', '📝', 'Gerar a partir das anotações', 'Transforma anotações curtas em mensagem completa, mantendo as variáveis']]
    : [['corrigir', '✏️', 'Corrigir', 'Ortografia e clareza, mantendo o mesmo sentido'],
       ['melhorar', '✨', 'Melhorar', 'Reescreve de forma profissional e organizada'],
       ['gerar', '📝', 'Gerar a partir das anotações', 'Transforma anotações curtas em texto completo da OS']];
  iaModal(`<div class="modal-bg ia-bg" onclick="if(event.target===this)closeIa()"><div class="modal-box ia-box">
    <div class="ia-head"><span class="ia-head-ic">✨</span>
      <span class="ia-head-text"><h2>Inteligência Artificial</h2>
      <p>${esc(context)} — confira o resultado antes de aceitar. Nada é trocado sem a sua confirmação.</p></span>
      <button type="button" class="ia-close" title="Fechar" onclick="closeIa()">✕</button></div>
    ${configured ? '' : `<div class="ia-warn">⚠️ A IA ainda não está configurada. Cole a chave da API do Google Gemini em <button type="button" class="clickable-text" onclick="goConfigIa()"><b>Configurações → Inteligência Artificial ›</b></button> e toque em Salvar. Depois volte aqui.</div>`}
    ${text ? '' : '<div class="ia-warn">✍️ O campo ainda está vazio — escreva o texto ou suas anotações aqui embaixo e toque numa opção. Sem problema!</div>'}
    <div class="ia-before"><span class="ia-before-label">Texto atual (pode ajustar aqui)</span>
      <textarea class="ia-textarea" id="ia-input-text" rows="6" placeholder="Escreva o texto ou suas anotações aqui…">${esc(text)}</textarea></div>
    <div class="ia-options">${options.map(([task, ic, label, desc]) => `
      <button type="button" class="ia-option" ${configured ? '' : 'disabled'} onclick="runIa('${task}')">
        <span class="ia-option-ic">${ic}</span>
        <span class="ia-option-text"><b>${label}</b><small>${desc}</small></span>
        <span class="ia-option-arrow">›</span></button>`).join('')}
    </div>
    <div id="ia-result"></div>
    <p class="rowflex" style="margin-top:14px"><button type="button" class="btn ghost" onclick="closeIa()">Fechar</button></p>
  </div></div>`);
  if (autoTask && text && configured) runIa(autoTask);
  else if (!text) { const t = document.getElementById('ia-input-text'); if (t) t.focus(); }
}
async function runIa(task) {
  if (!iaTarget) return;
  const field = iaTarget.fieldEl || findIaField(iaTarget.fieldId);
  const input = document.getElementById('ia-input-text');
  const text = ((input && input.value) || (field && field.value) || iaTarget.original || '').trim();
  if (!text) {
    const box0 = $('#ia-result');
    if (box0) box0.innerHTML = '<div class="ia-warn">✍️ Escreva o texto ou suas anotações na caixa acima primeiro, depois toque numa opção.</div>';
    if (input) input.focus();
    return;
  }
  iaTarget.original = text;
  const box = $('#ia-result');
  document.querySelectorAll('.ia-option').forEach(b => { b.disabled = true; });
  box.innerHTML = iaLoadingHtml('A IA está trabalhando no seu texto…');
  try {
    const r = await api('/api/ia', {method: 'POST', body: JSON.stringify({task, text, context: iaTarget.context})});
    box.innerHTML = `<div class="ia-compare">
      <div class="ia-compare-col before"><span class="ia-compare-label">Antes</span><p>${esc(text)}</p></div>
      <div class="ia-compare-arrow" aria-hidden="true">➜</div>
      <div class="ia-compare-col after"><span class="ia-compare-label">✨ Depois (pode ajustar)</span>
        <textarea id="ia-result-text" rows="6">${esc(r.result)}</textarea></div>
    </div>
    <p class="rowflex" style="flex-wrap:wrap;margin-top:12px">
      <button type="button" class="btn big ia-accept" onclick="acceptIa()">✅ Aceitar e colocar no campo</button>
      <button type="button" class="btn ghost" onclick="closeIa()">Descartar</button></p>`;
  } catch (e) {
    box.innerHTML = `<div class="ia-warn">⚠️ ${esc(e.message)} <button type="button" class="clickable-text" onclick="runIa('${task}')"><b>Tentar de novo</b></button></div>`;
    document.querySelectorAll('.ia-option').forEach(b => { b.disabled = false; });
  }
}
function acceptIa() {
  if (!iaTarget) return;
  const field = iaTarget.fieldEl || findIaField(iaTarget.fieldId);
  const result = $('#ia-result-text');
  if (field && result) { field.value = result.value; field.dispatchEvent(new Event('input', {bubbles: true})); }
  closeIa();
}

// ---------- Assistente de IA (chatbot) ----------
// Janela de conversa em Glass, com botão flutuante em todas as telas.
// A chave do Gemini fica só no servidor: a tela manda o histórico da conversa
// para /api/ia/chat e recebe a resposta. A conversa fica só na memória desta
// sessão (não é salva no sistema nem no backup).
let chatOpen = false;
let chatBusy = false;
let chatMessages = []; // {role:'user'|'assistant'|'error', text}
const CHAT_SUGGESTIONS = [
  'Como está minha bancada hoje?',
  'Notebook não liga: por onde começo o diagnóstico?',
  'Como crio uma ordem de serviço?',
  'Monte uma mensagem avisando que o equipamento ficou pronto'
];
function ensureAssistantChat() {
  if (document.getElementById('assistant-chat-root')) { paintAssistantChat(); return; }
  const root = document.createElement('div');
  root.id = 'assistant-chat-root';
  document.body.appendChild(root);
  paintAssistantChat();
}
function chatConfigured() { return !!(DB.ia && DB.ia.configured); }
function chatMd(text) {
  // Markdown leve e seguro: escapa tudo primeiro, depois negrito, código,
  // títulos e listas. Nada de HTML vindo da IA entra na tela.
  const lines = esc(String(text || '')).split('\n');
  let html = '', list = null;
  const inline = s => s
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/`([^`]+)`/g, '<code>$1</code>');
  const closeList = () => { if (list) { html += list === 'ul' ? '</ul>' : '</ol>'; list = null; } };
  for (const raw of lines) {
    const line = raw.trim();
    const ul = line.match(/^[-•]\s+(.*)/);
    const ol = line.match(/^\d+[.)]\s+(.*)/);
    const h = line.match(/^#{1,3}\s+(.*)/);
    if (ul) { if (list !== 'ul') { closeList(); html += '<ul>'; list = 'ul'; } html += `<li>${inline(ul[1])}</li>`; }
    else if (ol) { if (list !== 'ol') { closeList(); html += '<ol>'; list = 'ol'; } html += `<li>${inline(ol[1])}</li>`; }
    else if (h) { closeList(); html += `<h4>${inline(h[1])}</h4>`; }
    else if (!line) closeList();
    else { closeList(); html += `<p>${inline(line)}</p>`; }
  }
  closeList();
  return html;
}
function chatMessagesHtml() {
  if (!chatMessages.length) {
    return `<div class="chat-welcome">
      <span class="chat-welcome-ic" aria-hidden="true">🤖</span>
      <b>Olá! Sou o Assistente de IA do Pio-Bancada.</b>
      <p>Posso ajudar a usar o sistema, no diagnóstico de equipamentos e a montar mensagens para os clientes. Pergunte do seu jeito:</p>
      <div class="chat-chips">${CHAT_SUGGESTIONS.map((s, i) => `<button type="button" class="chat-chip" onclick="chatSuggest(${i})">${esc(s)}</button>`).join('')}</div>
    </div>`;
  }
  return chatMessages.map((m, i) => {
    if (m.role === 'user')
      return `<div class="chat-row chat-row-user"><div class="chat-bubble chat-bubble-user">${esc(m.text).replace(/\n/g, '<br>')}</div></div>`;
    if (m.role === 'error')
      return `<div class="chat-row"><img class="chat-avatar" src="${esc(brandLogoSrc())}" alt="" width="30" height="30">
        <div class="chat-bubble chat-bubble-error">⚠️ ${esc(m.text)}
        <button type="button" class="clickable-text" onclick="chatRetry()"><b>Tentar de novo</b></button></div></div>`;
    return `<div class="chat-row"><img class="chat-avatar" src="${esc(brandLogoSrc())}" alt="" width="30" height="30">
      <div class="chat-bubble chat-bubble-ai"><div class="chat-md">${chatMd(m.text)}</div>
      <button type="button" class="chat-copy" title="Copiar resposta" aria-label="Copiar resposta" onclick="chatCopy(${i})">⧉ Copiar</button></div></div>`;
  }).join('') + (chatBusy ? `<div class="chat-row"><img class="chat-avatar" src="${esc(brandLogoSrc())}" alt="" width="30" height="30">
      <div class="chat-bubble chat-bubble-ai chat-typing" role="status" aria-label="Assistente digitando"><i></i><i></i><i></i></div></div>` : '');
}
function paintAssistantChat() {
  const root = document.getElementById('assistant-chat-root');
  if (!root) return;
  const draft = (document.getElementById('chat-input') || {}).value || '';
  root.innerHTML = `
    <button type="button" class="chat-fab${chatOpen ? ' chat-fab-open' : ''}" onclick="toggleAssistantChat()"
      title="${chatOpen ? 'Fechar o Assistente de IA' : 'Abrir o Assistente de IA'}"
      aria-label="${chatOpen ? 'Fechar o Assistente de IA' : 'Abrir o Assistente de IA'}" aria-expanded="${chatOpen}">
      <span class="chat-fab-ic" aria-hidden="true">${chatOpen ? '✕' : '<svg viewBox="0 0 24 24" width="27" height="27" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.5v3"/><circle cx="12" cy="2.5" r="1.1" fill="currentColor" stroke="none"/><rect x="4" y="6" width="16" height="12" rx="3.5"/><circle cx="9" cy="11.5" r="1.15" fill="currentColor" stroke="none"/><circle cx="15" cy="11.5" r="1.15" fill="currentColor" stroke="none"/><path d="M9.5 15.2c.7.6 1.6.9 2.5.9s1.8-.3 2.5-.9"/><path d="M2.8 11v3M21.2 11v3"/></svg>'}</span>
    </button>
    ${chatOpen ? `<section class="chat-panel" role="dialog" aria-label="Assistente de IA do Pio-Bancada">
      <header class="chat-head">
        <span class="chat-head-avatar"><img src="${esc(brandLogoSrc())}" alt="" width="42" height="42"><i class="chat-online" title="Pronto para conversar"></i></span>
        <span class="chat-head-text"><b>Assistente de IA</b><small>Pio-Bancada · ${chatConfigured() ? 'Google Gemini' : 'IA não configurada'}</small></span>
        <button type="button" class="chat-head-btn" title="Nova conversa" aria-label="Nova conversa" onclick="chatNew()">＋</button>
        <button type="button" class="chat-head-btn" title="Fechar" aria-label="Fechar o Assistente de IA" onclick="toggleAssistantChat()">✕</button>
      </header>
      ${chatConfigured() ? '' : `<div class="chat-warn">⚠️ A IA ainda não está configurada. Cole a chave da API do Google Gemini em
        <button type="button" class="clickable-text" onclick="chatGoConfig()"><b>Configurações → IA ›</b></button> e toque em Salvar. Depois volte aqui para conversar.</div>`}
      <div class="chat-msgs" id="chat-msgs" aria-live="polite">${chatMessagesHtml()}</div>
      <footer class="chat-foot">
        <textarea id="chat-input" rows="1" maxlength="4000" placeholder="Pergunte sobre o sistema ou a bancada…"
          aria-label="Sua mensagem para o Assistente de IA" ${chatBusy ? 'disabled' : ''}
          onkeydown="chatKey(event)" oninput="chatGrow(this)">${esc(draft)}</textarea>
        <button type="button" class="chat-send" title="Enviar" aria-label="Enviar mensagem"
          ${chatBusy || !chatConfigured() ? 'disabled' : ''} onclick="chatSend()">➤</button>
      </footer>
      <p class="chat-note">A IA pode errar — confira antes de aplicar. Ela vê só um resumo da bancada, sem dados de clientes.</p>
    </section>` : ''}`;
  const msgs = document.getElementById('chat-msgs');
  if (msgs) msgs.scrollTop = msgs.scrollHeight;
  const input = document.getElementById('chat-input');
  if (input && draft) chatGrow(input);
}
function toggleAssistantChat() {
  if (chatOpen) {
    chatOpen = false;
    paintAssistantChat();
    consumeNavEntry();
    return;
  }
  chatOpen = true;
  pushNav({page, modal: modalOpen, ia: iaOpen, chat: true});
  paintAssistantChat();
  const input = document.getElementById('chat-input');
  if (input && window.innerWidth > 820) input.focus();
}
function chatGoConfig() {
  chatOpen = false;
  paintAssistantChat();
  consumeNavEntry();
  goConfigIa();
}
function chatNew() {
  if (chatBusy) return;
  chatMessages = [];
  paintAssistantChat();
  const input = document.getElementById('chat-input');
  if (input) input.focus();
}
function chatGrow(el) {
  el.style.height = 'auto';
  el.style.height = Math.min(120, el.scrollHeight) + 'px';
}
function chatKey(event) {
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault();
    chatSend();
  } else if (event.key === 'Escape') {
    event.preventDefault();
    toggleAssistantChat();
  }
}
function chatSuggest(i) {
  const input = document.getElementById('chat-input');
  if (input) input.value = CHAT_SUGGESTIONS[i] || '';
  chatSend();
}
function chatCopy(i) {
  const m = chatMessages[i];
  if (m && navigator.clipboard) navigator.clipboard.writeText(m.text);
  notifyUser('Resposta copiada. ✅');
}
function chatRetry() {
  chatMessages = chatMessages.filter(m => m.role !== 'error');
  runAssistantChat();
}
function chatSend() {
  const input = document.getElementById('chat-input');
  const text = input ? input.value.trim() : '';
  if (!text || chatBusy) return;
  if (input) input.value = '';
  chatMessages.push({role: 'user', text});
  runAssistantChat();
}
async function runAssistantChat() {
  if (chatBusy) return;
  chatBusy = true;
  paintAssistantChat();
  try {
    const history = chatMessages
      .filter(m => m.role === 'user' || m.role === 'assistant')
      .slice(-20)
      .map(m => ({role: m.role, text: m.text}));
    const r = await api('/api/ia/chat', {method: 'POST', body: JSON.stringify({messages: history})});
    chatMessages.push({role: 'assistant', text: r.result});
  } catch (e) {
    chatMessages.push({role: 'error', text: e.message});
  } finally {
    chatBusy = false;
    paintAssistantChat();
    const input = document.getElementById('chat-input');
    if (input && chatOpen && window.innerWidth > 820) input.focus();
  }
}

// ---------- Foto do equipamento/modelo ----------
let draftEquipmentPhoto = null;
let draftPhotoBefore = null, draftPhotoAfter = null;
function baPreview(kind) {
  const src = kind === 'before' ? draftPhotoBefore : draftPhotoAfter;
  return src ? `<img class="equipment-photo" src="${esc(src)}" alt="Foto ${kind === 'before' ? 'antes' : 'depois'}">`
    : `<span class="equipment-photo equipment-photo-empty">${kind === 'before' ? '📷' : '✨'}</span>`;
}
function refreshBa(kind) {
  const e = document.getElementById('ba-' + kind + '-preview');
  if (e) e.innerHTML = baPreview(kind);
}
function uploadBaPhoto(input, kind) {
  const f = input.files[0]; if (!f) return;
  const img = new Image();
  img.onload = () => {
    const scale = Math.min(1, 900 / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const url = c.toDataURL('image/jpeg', 0.8);
    if (kind === 'before') draftPhotoBefore = url; else draftPhotoAfter = url;
    refreshBa(kind);
  };
  img.src = URL.createObjectURL(f);
}
function removeBaPhoto(kind) {
  if (kind === 'before') draftPhotoBefore = null; else draftPhotoAfter = null;
  refreshBa(kind);
}
function baFieldHtml(kind, label) {
  return `<div class="ba-field">
    <button type="button" class="thumb-btn" id="ba-${kind}-preview" title="Enviar foto ${label.toLowerCase()}" onclick="document.getElementById('ba-${kind}-file').click()">${baPreview(kind)}</button>
    <span class="equipment-photo-actions">
      <b>${label}</b>
      <label class="btn small ghost equipment-upload">📷 Câmera / galeria<input id="ba-${kind}-file" type="file" accept="image/*" capture="environment" hidden onchange="uploadBaPhoto(this,'${kind}')"></label>
      <button type="button" class="btn small ghost" onclick="removeBaPhoto('${kind}')">Remover</button>
    </span></div>`;
}
function equipmentPhotoPreview() {
  return draftEquipmentPhoto
    ? `<img class="equipment-photo" src="${esc(draftEquipmentPhoto)}" alt="Foto do equipamento">`
    : '<span class="equipment-photo equipment-photo-empty">📱</span>';
}
function refreshEquipmentPhoto() {
  const e = $('#equipment-photo-preview');
  if (e) e.innerHTML = equipmentPhotoPreview();
}
function uploadEquipmentPhotoFromSearch(input) {
  uploadEquipmentPhoto(input);
  closeIa();
}
async function searchEquipmentPhoto() {
  const equipment = val('equipment').trim();
  const brandModel = val('brandModel').trim();
  const q = [equipment, brandModel].filter(Boolean).join(' ').trim();
  iaModal(`<div class="modal-bg ia-bg" onclick="if(event.target===this)closeIa()"><div class="modal-box ia-box">
    <h2>📷 Foto do modelo</h2>
    <p class="muted small">Buscando na internet fotos de: <b>${esc(q || '(digite o equipamento/modelo primeiro)')}</b>. Mostro as fotos mais parecidas primeiro. <b>Confira o título e toque só na foto do modelo certo</b> para deixar cadastrada nesta OS — nada é salvo sozinho.</p>
    <div id="photo-results"><p class="ia-loading">🔎 Procurando fotos…</p></div>
    <p class="rowflex" style="margin-top:14px;flex-wrap:wrap">
      <label class="btn ghost equipment-upload">📷 Câmera / galeria<input type="file" accept="image/*" hidden onchange="uploadEquipmentPhotoFromSearch(this)"></label>
      <button type="button" class="btn ghost" onclick="closeIa()">Fechar</button></p>
  </div></div>`);
  if (q.length < 3) { $('#photo-results').innerHTML = '<div class="ia-warn">Digite o equipamento e o modelo primeiro (ex.: Notebook Dell Inspiron 15 3520), ou envie uma foto manualmente pelo botão abaixo.</div>'; return; }
  try {
    const params = new URLSearchParams({q, equipment, brandModel});
    const r = await api('/api/foto-modelo?' + params.toString());
    if (!r.photos.length) {
      $('#photo-results').innerHTML = `<div class="ia-warn"><b>Não achei fotos de ${esc(q)} nas fontes públicas agora.</b><br>
        Confira a marca/modelo digitados, tente de novo daqui a pouco ou toque em <b>Enviar foto manualmente</b> abaixo.</div>`;
      return;
    }
    window._photoCandidates = r.photos;
    $('#photo-results').innerHTML = `<div class="photo-grid">${r.photos.map((ph, i) => `
      <button type="button" class="photo-candidate" title="${esc(ph.title)} (${esc(ph.source)})" onclick="pickEquipmentPhoto(${i})">
        <img src="${esc(ph.thumb)}" alt="${esc(ph.title)}" loading="lazy" decoding="async" onerror="this.closest('.photo-candidate').style.display='none'">
        <span class="photo-candidate-title">${esc(ph.title)}</span>
        <small>${esc(ph.source)}</small></button>`).join('')}</div>
      <p class="muted small">Confira o título de cada foto antes de tocar. Se nenhuma for o modelo certo, envie uma foto manualmente pelo botão abaixo.</p>`;
  } catch (e) {
    $('#photo-results').innerHTML = `<div class="ia-warn">⚠️ ${esc(e.message)} Você também pode enviar uma foto manualmente pelo botão abaixo.</div>`;
  }
}
async function pickEquipmentPhoto(i) {
  const ph = (window._photoCandidates || [])[i]; if (!ph) return;
  $('#photo-results').innerHTML = '<p class="ia-loading">📷 Guardando a foto na OS…</p>';
  try {
    const r = await api('/api/foto-modelo/baixar', {method: 'POST', body: JSON.stringify({url: ph.url})});
    draftEquipmentPhoto = r.imageUrl;
    refreshEquipmentPhoto();
    closeIa();
  } catch (e) {
    $('#photo-results').innerHTML = `<div class="ia-warn">⚠️ ${esc(e.message)}</div>
      <p><button type="button" class="btn ghost" onclick="searchEquipmentPhoto()">Voltar para as fotos</button></p>`;
  }
}
function uploadEquipmentPhoto(input) {
  const f = input.files[0]; if (!f) return;
  const img = new Image();
  img.onload = () => {
    const scale = Math.min(1, 700 / img.width);
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    draftEquipmentPhoto = c.toDataURL('image/jpeg', 0.82);
    refreshEquipmentPhoto();
  };
  img.src = URL.createObjectURL(f);
}
function removeEquipmentPhoto() { draftEquipmentPhoto = null; refreshEquipmentPhoto(); }

// ---------- Foto do modelo (BIOS e Boardviews) ----------
function modelPhotoRecord(col, id){ return (DB[col] || []).find(x => x.id === id) || null; }
function hasModelPhoto(b){ return !!(b && (b.modelPhoto || b.hasModelPhoto)); }
function modelPhotoSrc(col, b){
  if (!b) return '';
  if (b.modelPhoto) return b.modelPhoto;
  return b.hasModelPhoto ? '/api/model-photo/' + col + '/' + b.id + '?v=' + encodeURIComponent(b.updatedAt || '') : '';
}
function modelPhotoTitle(col, b){ return [b.brand, b.model].filter(Boolean).join(' ') || b.motherboard || (col === 'bios' ? 'BIOS #' + b.id : 'Boardview #' + b.id); }
// Selo tipográfico da marca (fallback quando não há foto do modelo):
// nome da marca nas cores dela, sem baixar logo de fonte duvidosa.
function brandSealStyle(brand){
  const n = String(brand || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  const map = [
    [/dell|alienware/, ['#e8f2fc', '#0672cb', 'circle']],
    [/\bhp\b|hewlett/, ['#e8f2fc', '#0096d6', 'italic']],
    [/lenovo|thinkpad/, ['#fdecec', '#e2231a', 'bold']],
    [/acer/, ['#e9f7ee', '#83b81a', 'bold']],
    [/asus|rog\b/, ['#e9eef7', '#00539b', 'wide']],
    [/samsung|galaxy/, ['#e8ecfb', '#1428a0', 'wide']],
    [/apple|macbook|imac/, ['#f0f0f2', '#1d1d1f', 'bold']],
    [/msi/, ['#fdecec', '#e60012', 'italic']],
    [/gigabyte|aorus/, ['#eef0fb', '#3b2f8f', 'bold']],
    [/positivo/, ['#e9f7ee', '#00a859', 'bold']],
    [/multilaser/, ['#fff4e5', '#f26522', 'bold']],
    [/sony|vaio/, ['#ececf1', '#111111', 'wide']],
    [/toshiba|dynabook/, ['#fdecec', '#c8102e', 'bold']],
    [/\blg\b/, ['#fdeef2', '#a50034', 'circle']],
    [/microsoft|surface/, ['#e8f2fc', '#0067b8', 'bold']],
    [/huawei/, ['#fdecec', '#cf0a2c', 'bold']],
    [/xiaomi|redmi/, ['#fff1e6', '#ff6900', 'bold']],
    [/razer/, ['#e9f7ee', '#00a651', 'wide']],
    [/philco/, ['#e8f2fc', '#004b8d', 'bold']],
    [/cce|itautec/, ['#eef2f7', '#334155', 'bold']],
    [/asrock/, ['#e8f2fc', '#0057a8', 'italic']],
    [/evga|zotac|pny/, ['#ececf1', '#111827', 'wide']],
    [/sapphire/, ['#e8f2fc', '#0072bc', 'bold']],
    [/xfx|galax|colorful|palit|gainward|inno3d/, ['#fdecec', '#b91c1c', 'bold']],
    [/biostar|ecs|foxconn/, ['#e9f7ee', '#15803d', 'bold']],
    [/intel/, ['#e8f2fc', '#0068b5', 'bold']],
    [/amd|radeon/, ['#ececf1', '#ed1c24', 'wide']],
    [/nvidia|geforce/, ['#eef7e6', '#76b900', 'bold']],
  ];
  const hit = map.find(([re]) => re.test(n));
  if (hit) return {bg: hit[1][0], fg: hit[1][1], kind: hit[1][2]};
  const palette = [['#e8f2fc','#075fc4'],['#e9f7ee','#166534'],['#fff4e5','#c2410c'],['#f3e8fd','#7c3aed'],['#fdeef2','#be185d'],['#e6f7f5','#0f766e']];
  let h = 0; for (const ch of n || '?') h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const [bg, fg] = palette[h % palette.length];
  return {bg, fg, kind: 'bold'};
}
function brandSealHtml(col, b){
  const brand = String(b.brand || '').trim() || 'Sem marca';
  const st = brandSealStyle(brand);
  const icon = col === 'boardviews' && /v[ií]deo/i.test(b.category || '') ? '🎮' : col === 'boardviews' && /placa-m/i.test(b.category || '') ? '🖥️' : '💻';
  const model = [b.model, b.motherboard].filter(Boolean).join(' · ');
  return `<span class="bv-brand-seal" style="background:${st.bg};color:${st.fg}">
    <span class="bv-brand-seal-ic" aria-hidden="true">${icon}</span>
    <span class="bv-brand-seal-name ${st.kind}">${esc(brand)}</span>
    ${model ? `<span class="bv-brand-seal-model">${esc(model)}</span>` : ''}
  </span>`;
}
function modelPhotoHtml(col, b){
  const title = modelPhotoTitle(col, b);
  if (hasModelPhoto(b)) { const src = modelPhotoSrc(col, b);
    if (!src) return `<span class="bv-photo bv-photo-empty" title="Foto de ${esc(title)} ainda baixando na sincronização">${brandSealHtml(col, b)}<span class="bv-photo-cta">📷 Foto baixando na sincronização…</span></span>`;
    return `<button type="button" class="bv-photo" title="Ampliar foto de ${esc(title)}" onclick="enlargePhoto('${esc(src)}','${esc(title).replace(/'/g, "\\'")}')"><img src="${esc(src)}" alt="Foto de ${esc(title)}" loading="lazy" decoding="async" onerror="this.style.display='none'"><span class="bv-photo-tag">📷 ${esc(title)}</span></button>`; }
  return `<button type="button" class="bv-photo bv-photo-empty" title="Buscar foto de ${esc(title)}" onclick="searchModelPhoto('${col}',${b.id})">${brandSealHtml(col, b)}<span class="bv-photo-cta">📷 Buscar foto do modelo</span></button>`;
}
function modelPhotoFormHtml(col, b){
  if (!b || !b.id) return '<p class="small muted">📷 Salve o cadastro primeiro; depois toque em <b>Buscar foto</b> no card para colocar a foto do modelo.</p>';
  return `<label>Foto do modelo</label><div class="bv-photo-form">${modelPhotoHtml(col, b)}
    <span class="equipment-photo-actions">
      <button type="button" class="btn small" onclick="searchModelPhoto('${col}',${b.id})">📷 ${hasModelPhoto(b) ? 'Trocar foto (buscar)' : 'Buscar foto'}</button>
      <label class="btn small ghost equipment-upload">📷 Câmera / galeria<input type="file" accept="image/*" hidden onchange="uploadModelPhoto(this,'${col}',${b.id})"></label>
      ${hasModelPhoto(b) ? `<button type="button" class="btn small ghost" onclick="removeModelPhoto('${col}',${b.id})">Remover foto</button>` : ''}
    </span></div>`;
}
async function saveModelPhoto(col, id, photo, source){
  const rec = modelPhotoRecord(col, id); if (!rec) throw new Error('Registro não encontrado.');
  await api('/api/col/' + col, {method: 'POST', body: JSON.stringify(Object.assign({}, rec, {modelPhoto: photo || '', modelPhotoSource: source || ''}))});
  await loadAll(); render();
}
async function removeModelPhoto(col, id){
  try { await saveModelPhoto(col, id, '', ''); closeIa(); notifyUser('Foto do modelo removida.'); }
  catch (e) { notifyUser(e.message); }
}
function uploadModelPhoto(input, col, id){
  const f = input.files && input.files[0]; if (!f) return;
  const img = new Image();
  img.onload = async () => {
    try {
      const scale = Math.min(1, 700 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * scale)); c.height = Math.max(1, Math.round(img.height * scale));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      await saveModelPhoto(col, id, c.toDataURL('image/jpeg', 0.82), 'manual');
      closeIa(); notifyUser('Foto do modelo salva ✅');
    } catch (e) { notifyUser(e.message); }
  };
  img.onerror = () => notifyUser('Não consegui ler essa imagem. Tente outra foto (JPG/PNG).');
  img.src = URL.createObjectURL(f);
  input.value = '';
}
function modelPhotoQuery(col, b){
  const brandModel = [b.brand, b.model].filter(Boolean).join(' ').trim();
  let equipment = 'Notebook';
  if (col === 'boardviews' && /video/i.test(b.category || '')) equipment = 'Placa de vídeo';
  else if (col === 'boardviews' && /placa-m/i.test(b.category || '')) equipment = 'Desktop';
  else if (/desktop|gabinete|all in one|aio/i.test(b.model || '')) equipment = 'Desktop';
  return {equipment, brandModel: brandModel || b.motherboard || ''};
}
let modelPhotoBulk = null;
async function searchModelPhoto(col, id, bulk){
  const b = modelPhotoRecord(col, id); if (!b) return notifyUser('Registro não encontrado.');
  const title = modelPhotoTitle(col, b);
  const {equipment, brandModel} = modelPhotoQuery(col, b);
  const q = [equipment, brandModel].filter(Boolean).join(' ').trim();
  const bulkHead = bulk && modelPhotoBulk ? `<p class="muted small">Revisão em lote: <b>${modelPhotoBulk.done + 1} de ${modelPhotoBulk.total}</b> · ${modelPhotoBulk.saved} foto(s) salva(s). Nada é gravado sem você tocar numa foto.</p>` : '';
  iaModal(`<div class="modal-bg ia-bg" onclick="if(event.target===this)closeIa()"><div class="modal-box ia-box">
    <h2>📷 Foto de ${esc(title)}</h2>${bulkHead}
    <p class="muted small">Buscando fotos de: <b>${esc(q)}</b>${b.motherboard ? ' · placa ' + esc(b.motherboard) : ''}. Mostro as fotos mais parecidas primeiro. <b>Confira o título e toque só na foto do modelo certo</b> — modelo parecido pode confundir e nada é salvo sozinho.</p>
    ${hasModelPhoto(b) ? `<p class="center"><img class="equipment-photo-detail" src="${esc(modelPhotoSrc(col, b))}" alt="Foto atual de ${esc(title)}"></p><p class="muted small center">Foto atual${b.modelPhotoSource ? ' · fonte: ' + esc(b.modelPhotoSource) : ''}</p>` : ''}
    <div id="photo-results"><p class="ia-loading">🔎 Procurando fotos…</p></div>
    <p class="rowflex" style="margin-top:14px;flex-wrap:wrap">
      <label class="btn ghost equipment-upload">📷 Câmera / galeria<input type="file" accept="image/*" hidden onchange="uploadModelPhoto(this,'${col}',${id})"></label>
      ${hasModelPhoto(b) ? `<button type="button" class="btn ghost" onclick="removeModelPhoto('${col}',${id})">Remover foto atual</button>` : ''}
      ${bulk ? `<button type="button" class="btn ghost" onclick="nextBulkModelPhoto(false)">⏭️ Pular este</button><button type="button" class="btn ghost" onclick="stopBulkModelPhoto()">Parar revisão</button>` : '<button type="button" class="btn ghost" onclick="closeIa()">Fechar</button>'}
    </p></div></div>`);
  if (brandModel.length < 3) { $('#photo-results').innerHTML = '<div class="ia-warn">Este registro está sem marca/modelo para buscar. Edite o cadastro informando marca e modelo, ou envie uma foto manualmente abaixo.</div>'; return; }
  try {
    const params = new URLSearchParams({q, equipment, brandModel});
    const r = await api('/api/foto-modelo?' + params.toString());
    if (!r.photos.length) {
      $('#photo-results').innerHTML = `<div class="ia-warn"><b>Não achei fotos de ${esc(title)} nas fontes públicas agora.</b><br>Sem foto, o card fica com o selo da marca. Envie uma foto manualmente abaixo${bulk ? ', pule este' : ''} ou tente de novo daqui a pouco.</div>`;
      return;
    }
    window._modelPhotoCandidates = r.photos;
    $('#photo-results').innerHTML = `<div class="photo-grid">${r.photos.map((ph, i) => `
      <button type="button" class="photo-candidate" title="${esc(ph.title)} (${esc(ph.source)})" onclick="pickModelPhoto('${col}',${id},${i},${bulk ? 'true' : 'false'})">
        <img src="${esc(ph.thumb)}" alt="${esc(ph.title)}" loading="lazy" decoding="async" onerror="this.closest('.photo-candidate').style.display='none'">
        <span class="photo-candidate-title">${esc(ph.title)}</span><small>${esc(ph.source)}</small></button>`).join('')}</div>
      <p class="muted small">Confira o título de cada foto. Se nenhuma for o modelo certo, envie manualmente ou feche sem salvar.</p>`;
  } catch (e) {
    $('#photo-results').innerHTML = `<div class="ia-warn">⚠️ ${esc(e.message)} Você também pode enviar uma foto manualmente abaixo.</div>`;
  }
}
async function pickModelPhoto(col, id, i, bulk){
  const ph = (window._modelPhotoCandidates || [])[i]; if (!ph) return;
  const box = $('#photo-results'); if (box) box.innerHTML = '<p class="ia-loading">📷 Guardando a foto confirmada…</p>';
  try {
    const r = await api('/api/foto-modelo/baixar', {method: 'POST', body: JSON.stringify({url: ph.url})});
    await saveModelPhoto(col, id, r.imageUrl, ph.source || 'busca');
    if (bulk && modelPhotoBulk) { modelPhotoBulk.saved++; nextBulkModelPhoto(true); }
    else { closeIa(); notifyUser('Foto do modelo salva ✅'); }
  } catch (e) {
    if (box) box.innerHTML = `<div class="ia-warn">⚠️ ${esc(e.message)}</div><p><button type="button" class="btn ghost" onclick="searchModelPhoto('${col}',${id},${bulk ? 'true' : 'false'})">Voltar para as fotos</button></p>`;
  }
}
function searchMissingModelPhotos(col){
  const missing = (DB[col] || []).filter(b => !hasModelPhoto(b) && [b.brand, b.model].filter(Boolean).join(' ').trim().length >= 3);
  if (!missing.length) return notifyUser('Todos os registros com marca/modelo já têm foto ✅');
  modelPhotoBulk = {col, queue: missing.map(b => b.id), total: missing.length, done: 0, saved: 0};
  searchModelPhoto(col, modelPhotoBulk.queue[0], true);
}
function nextBulkModelPhoto(savedOne){
  if (!modelPhotoBulk) return closeIa();
  modelPhotoBulk.queue.shift(); modelPhotoBulk.done++;
  if (!modelPhotoBulk.queue.length) {
    const s = modelPhotoBulk.saved, t = modelPhotoBulk.total; modelPhotoBulk = null; closeIa(); render();
    return notifyUser('Revisão de fotos terminada: ' + s + ' foto(s) salva(s) de ' + t + ' registro(s) sem foto.');
  }
  searchModelPhoto(modelPhotoBulk.col, modelPhotoBulk.queue[0], true);
}
function stopBulkModelPhoto(){
  const s = modelPhotoBulk ? modelPhotoBulk.saved : 0; modelPhotoBulk = null; closeIa(); render();
  notifyUser('Revisão parada. ' + s + ' foto(s) já salva(s) nesta rodada.');
}
function missingModelPhotosBtn(col){
  const n = (DB[col] || []).filter(b => !hasModelPhoto(b) && [b.brand, b.model].filter(Boolean).join(' ').trim().length >= 3).length;
  const withPhoto = (DB[col] || []).filter(b => hasModelPhoto(b)).length;
  return `<div class="bv-photo-bar"><span>📷 <b>${withPhoto}</b> com foto do modelo · <b>${n}</b> sem foto</span>${n ? `<button type="button" class="bv-btn" onclick="searchMissingModelPhotos('${col}')">📷 Buscar fotos faltantes (${n})</button>` : ''}</div>`;
}


// ---------- Ordens de serviço ----------
let orderFilter = '';
let orderClientFilter = 0;
let orderSearch = '';
function clientOrders(id) { orderClientFilter = id; orderFilter = ''; go('ordens'); }
function orderSearchInput(el) {
  orderSearch = el.value;
  const pos = el.selectionStart;
  render();
  const input = document.getElementById('order-search');
  if (input) { input.focus(); try { input.setSelectionRange(pos, pos); } catch (e) {} }
}
function viewOrdens() {
  const base = DB.orders.filter(o => !orderClientFilter || o.clientId === orderClientFilter);
  const q = orderSearch.trim().toLowerCase();
  const matchesSearch = o => !q || ('#' + o.id + ' ' + o.id + ' ' + clientName(o.clientId) + ' ' + (o.equipment || '') + ' ' + (o.brandModel || '') + ' ' + (o.serialNumber || '')).toLowerCase().includes(q);
  const list = base.filter(o => matchesSearch(o) && (!orderFilter
    || (orderFilter === 'abertas' ? ['aberta', 'aguardando_aprovacao', 'em_reparo', 'aguardando_peca'].includes(o.status) : o.status === orderFilter))
  ).slice().sort((a, b) => b.id - a.id);
  const countOf = f => base.filter(o => !f ? true : f === 'abertas'
    ? ['aberta', 'aguardando_aprovacao', 'em_reparo', 'aguardando_peca'].includes(o.status)
    : o.status === f).length;
  const ativas = base.filter(o => OPEN_STATUS.includes(o.status)).length;
  const pill = (value, label) => `<button type="button" class="os-pill ${orderFilter === value ? 'active' : ''}" onclick="orderFilter='${value}';render()">${label} <span class="os-pill-count">${countOf(value)}</span></button>`;
  const equipIcon = o => /notebook|laptop/i.test((o.equipment || '') + (o.brandModel || '')) ? '💻'
    : /impressora/i.test(o.equipment || '') ? '🖨️'
    : /celular|iphone|smartphone/i.test((o.equipment || '') + (o.brandModel || '')) ? '📱' : '🖥️';
  const prazoHtml = o => {
    if (o.status === 'pronta') return '<span class="os-card-prazo ok">✅ Pronta p/ retirada</span>';
    if (!o.dueDate) return '<span class="os-card-prazo muted">Sem prazo</span>';
    const late = o.dueDate < today() && !['entregue', 'cancelada'].includes(o.status);
    return `<span class="os-card-prazo ${late ? 'late' : ''}">${late ? '⏰ Atrasada · prazo ' : '📅 Prazo '}${fmtDate(o.dueDate)}</span>`;
  };
  $('#page').innerHTML = `<div class="os-wrap">
  <div class="fin-head"><span class="muted">Gerencie e acompanhe suas OS</span>
    <button type="button" class="fin-month" onclick="orderFilter='abertas';render()" title="Ver OS abertas / em andamento">🧾 ${ativas} ativa(s)</button></div>
  <div class="os-search"><span aria-hidden="true">🔍</span>
    <input id="order-search" type="search" placeholder="Buscar por OS, cliente ou equipamento..." value="${esc(orderSearch)}" oninput="orderSearchInput(this)" aria-label="Buscar por OS, cliente ou equipamento">
    ${orderSearch ? '<button type="button" class="os-search-clear" onclick="orderSearch=\'\';render()" title="Limpar busca" aria-label="Limpar busca">✕</button>' : ''}</div>
  <button type="button" class="fin-new" onclick="orderForm()"><span class="fin-new-plus">＋</span> Nova ordem de serviço</button>
  <div class="fin-pills" aria-label="Filtrar por status">
    ${pill('', 'Todas')}${pill('abertas', 'Abertas / em andamento')}
    ${Object.entries(STATUS).map(([k, v]) => pill(k, v)).join('')}
    ${orderClientFilter ? `<button type="button" class="os-pill active" onclick="orderClientFilter=0;render()">Cliente: ${esc(clientName(orderClientFilter))} ✕</button>` : ''}
  </div>
  <p class="muted small" style="margin:2px 2px 10px">${list.length} ordem(ns) neste filtro${orderSearch ? ' para “' + esc(orderSearch) + '”' : ''}</p>
  <div class="os-cards">${list.map(o => `<article class="os-card clickable" title="Abrir OS #${o.id}" onclick="orderDetail(${o.id})">
    <div class="os-card-head"><b>OS #${o.id}</b><span class="os-card-opened">📅 Aberta em ${fmtDate(o.openedDate)}</span>${statusBadge(o.status, true)}</div>
    <div class="os-card-body">
      ${o.equipmentImageUrl || o.photoBefore
        ? `<button type="button" class="os-card-photo" title="Ampliar foto do equipamento" onclick="event.stopPropagation();enlargePhoto('${esc(o.equipmentImageUrl || o.photoBefore)}','Equipamento da OS #${o.id}')"><img src="${esc(o.equipmentImageUrl || o.photoBefore)}" alt=""></button>`
        : `<span class="os-card-photo os-card-icon">${equipIcon(o)}</span>`}
      <div class="os-card-main">
        <button type="button" class="os-card-client clickable-text" title="Abrir histórico do cliente" onclick="event.stopPropagation();clientHistory(${o.clientId})">👤 ${esc(clientName(o.clientId))}</button>
        <span class="os-card-equip">${equipIcon(o)} ${esc(o.equipment || 'Equipamento')} ${esc(o.brandModel || '')}</span>
        ${o.problem ? `<small class="muted os-card-problem">${esc(String(o.problem).slice(0, 90))}${String(o.problem).length > 90 ? '…' : ''}</small>` : ''}
        ${osStatusBar(o.status, true)}
      </div>
    </div>
    <div class="os-card-foot">
      <b class="os-card-total">🏷️ ${money(orderTotal(o))}</b>
      ${prazoHtml(o)}
      <span class="os-card-actions">
        <button type="button" class="btn small ghost btn-open" aria-label="Abrir OS #${o.id}" title="Abrir OS" onclick="event.stopPropagation();orderDetail(${o.id})">${icon('eye', 17)}<span>Abrir</span></button>
        <button type="button" class="btn icon-btn btn-whats" aria-label="Enviar WhatsApp" title="Enviar WhatsApp" onclick="event.stopPropagation();whatsOrder(${o.id})">${icon('whatsapp', 20)}</button>
        <button type="button" class="btn icon-btn btn-email" aria-label="Enviar e-mail" title="Enviar e-mail" onclick="event.stopPropagation();emailOrder(${o.id})">${icon('mail', 20)}</button>
        ${orderTotal(o) - orderPaid(o) > 0 ? `<button type="button" class="btn icon-btn btn-money" aria-label="Baixar / receber" title="Baixar / receber" onclick="event.stopPropagation();receiveOrder(${o.id})">${icon('money', 20)}</button>` : ''}
      </span>
    </div>
  </article>`).join('') || '<div class="card"><p class="muted" style="margin:0">Nenhuma ordem aqui.</p></div>'}</div>
  </div>`;
}
let draftItems = [];
let orderDraftSnapshot = null;
let clientFromOrder = false;
function newClientFromOrder() {
  const values = {};
  document.querySelectorAll('#modal input, #modal select, #modal textarea').forEach(e => { if (e.id) values[e.id] = e.value; });
  orderDraftSnapshot = {html: $('#modal').innerHTML, values, items: JSON.parse(JSON.stringify(draftItems))};
  clientFromOrder = true;
  clientForm();
}
function restoreOrderForm(selectedClientId) {
  if (!orderDraftSnapshot) return closeModal();
  const snap = orderDraftSnapshot;
  orderDraftSnapshot = null;
  $('#modal').innerHTML = snap.html;
  draftItems = snap.items;
  Object.entries(snap.values).forEach(([id, value]) => { const e = document.getElementById(id); if (e) e.value = value; });
  const sel = $('#f-clientId');
  if (sel) {
    sel.innerHTML = DB.clients.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('');
    sel.value = String(selectedClientId || snap.values['f-clientId'] || (DB.clients[0] && DB.clients[0].id) || '');
  }
  drawDraft(); drawDraftTerms();
}
function cancelClientForm() {
  if (!clientFromOrder) return closeModal();
  clientFromOrder = false;
  restoreOrderForm();
}
async function orderForm(id) {
  if (typeof editingOrderText !== 'undefined' && editingOrderText && hasUnsavedOrderChanges() && !await confirmDiscardUnsaved()) return;
  editingOrderText = null;
  const o = id ? DB.orders.find(x => x.id === id) : {status: 'aberta', priority: 'normal', openedDate: today(), items: [], equipment: 'Celular'};
  draftItems = JSON.parse(JSON.stringify(o.items || []));
  draftTermIds = (Array.isArray(o.warrantyTermIds) ? o.warrantyTermIds : (id ? [] : (defaultWarrantyTerm() ? [defaultWarrantyTerm().id] : []))).map(String);
  draftEquipmentPhoto = o.equipmentImageUrl || null;
  draftPhotoBefore = o.photoBefore || null;
  draftPhotoAfter = o.photoAfter || null;
  modal(`<h2>${id ? 'Editar OS #' + id : 'Nova ordem de serviço'}</h2>
  <div class="form-grid">
    <div><label>Cliente</label><div class="rowflex"><select id="f-clientId" style="flex:1;min-width:0">${DB.clients.map(c => `<option value="${c.id}" ${c.id === o.clientId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select><button type="button" class="btn small ghost" style="white-space:nowrap" onclick="newClientFromOrder()">＋ Novo cliente</button></div></div>
    <div><label>Status</label><select id="f-status">${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${k === o.status ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
    ${field('equipment', 'Equipamento', o.equipment)}${field('brandModel', 'Marca / modelo', o.brandModel)}
    <div class="equipment-photo-row"><span class="equipment-photo-actions">
      <label class="btn small equipment-upload">📷 Foto da etiqueta (IA)<input type="file" accept="image/*" hidden onchange="etiquetaPhotoPick(this)"></label>
      <small class="muted" id="etiqueta-status">Tire foto da etiqueta: a IA lê tipo, marca, modelo, série, patrimônio e especificações e preenche os campos para você conferir.</small>
    </span></div>
    <div class="equipment-photo-row"><button type="button" class="thumb-btn" id="equipment-photo-preview" title="Buscar foto do modelo" onclick="searchEquipmentPhoto()">${equipmentPhotoPreview()}</button>
      <span class="equipment-photo-actions">
        <button type="button" class="btn small" onclick="searchEquipmentPhoto()">📷 Buscar foto do modelo</button>
        <label class="btn small ghost equipment-upload">📷 Câmera / galeria<input type="file" accept="image/*" hidden onchange="uploadEquipmentPhoto(this)"></label>
        <button type="button" class="btn small ghost" onclick="removeEquipmentPhoto()">Remover foto</button>
        <small class="muted">A fotinha fica cadastrada na OS e aparece no detalhe e na folha A4.</small>
      </span></div>
    ${field('serial', 'Nº de série', o.serial)}${field('assetTag', 'Patrimônio', o.assetTag)}
    ${editionFieldsHtml(o)}
    ${field('specs', 'Observações do aparelho / especificações', o.specs)}${field('accessories', 'Acessórios', o.accessories)}
    <div><label>Prioridade</label><select id="f-priority">${['baixa', 'normal', 'alta', 'urgente'].map(p => `<option ${p === o.priority ? 'selected' : ''}>${p}</option>`).join('')}</select></div>
    ${field('openedDate', 'Abertura', o.openedDate, 'date')}${field('dueDate', 'Prazo', o.dueDate, 'date')}
    ${field('deliveredDate', 'Entrega', o.deliveredDate, 'date')}
    ${field('discount', 'Desconto (R$)', ((o.discountCents || 0) / 100).toFixed(2).replace('.', ','))}
  </div>
  ${iaField('f-problem', 'Defeito relatado', o.problem, 5)}
  ${iaField('f-diagnosis', 'Diagnóstico / laudo', o.diagnosis, 5)}
  ${iaField('f-solution', 'Serviço realizado / solução', o.solution, 5)}
  ${iaField('f-notes', 'Observações internas (não imprimem)', o.notes, 4)}
  <h3>📷 Fotos antes / depois</h3>
  <div class="ba-grid">${baFieldHtml('before', 'Antes')}${baFieldHtml('after', 'Depois')}</div>
  <label class="sync-toggle"><input type="checkbox" id="f-photosPublic" ${o.photosPublic ? 'checked' : ''}> <span>Mostrar as fotos antes/depois no portal do cliente</span></label>
  ${termsSectionHtml()}
  <h3>🔔 Manutenção preventiva</h3><p class="muted small">Marque um lembrete preventivo ligado a esta OS, se fizer sentido para este aparelho.</p><p class="rowflex" style="flex-wrap:wrap"><button type="button" class="btn small" onclick="${id ? `attachForOrder('preventiva',${id})` : `attachPreventive({clientId:+val('clientId'),equipment:[val('equipment'),val('brandModel')].filter(Boolean).join(' ')})`}">🔔 Marcar preventiva</button></p>
  <h3>Serviços e peças</h3><div id="draft-items"></div>
  <div class="rowflex" style="flex-wrap:wrap;margin-top:10px">
    <select id="add-service" style="flex:1;min-width:200px"><option value="">＋ Adicionar serviço…</option>${DB.services.filter(s => s.active !== 0).map(s => `<option value="${s.id}">${serviceEmoji(s)} ${esc(s.name)} — ${money(s.priceCents)}</option>`).join('')}</select>
    <button class="btn small" onclick="addDraft('servico')">Adicionar</button>
    <select id="add-product" style="flex:1;min-width:200px"><option value="">＋ Adicionar peça…</option>${DB.products.filter(p => p.active !== 0).map(p => `<option value="${p.id}">${esc(p.name)} — ${money(p.priceCents)} (estoque ${p.stock})</option>`).join('')}</select>
    <button class="btn small" onclick="addDraft('produto')">Adicionar</button>
  </div>
  <div class="save-bar"><span class="save-bar-hint">Confira tudo e salve antes de sair.</span><span class="rowflex"><button class="btn ghost" onclick="closeModal()">Cancelar</button><button class="btn big" onclick="saveOrder(${id || 0})">💾 Salvar OS</button></span></div>`);
  drawDraft(); drawDraftTerms();
  orderFormGuard = {snapshot: orderFormSnapshot()};
}
function drawDraft() {
  $('#draft-items').innerHTML = draftItems.length ? `<table><tr><th>Item</th><th>Qtd</th><th>Valor</th><th></th></tr>
    ${draftItems.map((i, ix) => `<tr class="clickable-row" title="Editar quantidade" onclick="focusQty('draft-qty-${ix}')"><td><div class="rowflex">${i.kind === 'produto' ? productIcon(DB.products.find(x => x.id === i.refId) || i) : serviceIcon(DB.services.find(x => x.id === i.refId) || i)}<span>${esc(i.name)}</span></div></td>
    <td><input id="draft-qty-${ix}" type="number" min="1" value="${i.qty}" style="width:70px" onclick="event.stopPropagation()" onchange="draftItems[${ix}].qty=Math.max(1,+this.value);drawDraft()"></td>
    <td>${money(i.qty * i.unitCents)}</td><td><button class="btn icon-btn icon-btn-sm danger" aria-label="Remover item" title="Remover item" onclick="event.stopPropagation();draftItems.splice(${ix},1);drawDraft()">${icon('x',18)}</button></td></tr>`).join('')}
    <tr><td colspan="2"><b>Total dos itens</b></td><td><b>${money(draftItems.reduce((s, i) => s + i.qty * i.unitCents, 0))}</b></td><td></td></tr></table>`
    : '<p class="muted">Nenhum item ainda.</p>';
}
function addDraft(kind) {
  const sel = kind === 'servico' ? $('#add-service') : $('#add-product');
  const ref = (kind === 'servico' ? DB.services : DB.products).find(x => x.id === +sel.value);
  if (!ref) return;
  draftItems.push({kind, refId: ref.id, name: ref.name, qty: 1, unitCents: ref.priceCents});
  drawDraft();
}
async function saveOrder(id) {
  const old = id ? DB.orders.find(x => x.id === id) : null;
  const edition = collectEditionData();
  const o = Object.assign({}, old || {}, edition.data, { editionData: edition.data, editionChecklist: edition.checklist,
    id: id || undefined, clientId: +val('clientId'), status: val('status'), equipment: val('equipment'),
    brandModel: val('brandModel'), serial: val('serial'), assetTag: val('assetTag'), cpu: val('cpu'), memory: val('memory'), specs: val('specs'), accessories: val('accessories'), priority: val('priority'),
    openedDate: val('openedDate'), dueDate: val('dueDate'), deliveredDate: val('deliveredDate'),
    discountCents: cents(val('discount')), problem: val('problem'), diagnosis: val('diagnosis'),
    solution: val('solution'), notes: val('notes'), equipmentImageUrl: draftEquipmentPhoto || '', photoBefore: draftPhotoBefore || '', photoAfter: draftPhotoAfter || '', photosPublic: !!(document.getElementById('f-photosPublic') || {}).checked, warrantyTermIds: draftTermIds, items: draftItems
  });
  if (o.status === 'entregue' && !o.deliveredDate) o.deliveredDate = today();
  const saved = await api('/api/col/orders', {method: 'POST', body: JSON.stringify(o)});
  orderFormGuard = null;
  closeModal(); await loadAll();
  if (!old) { // cobrança no financeiro para OS nova com valor
    const total = orderTotal(saved);
    if (total > 0) await api('/api/col/finance', {method: 'POST', body: JSON.stringify({kind: 'receita', category: 'Ordem de serviço', description: 'OS #' + saved.id + ' - ' + clientName(saved.clientId), amountCents: total, dueDate: saved.dueDate || today(), paidDate: '', paymentMethod: '', clientId: saved.clientId, orderId: saved.id, saleId: null, notes: ''})});
    await loadAll();
  }
  if (saved.status === 'entregue' && isPreventiveOrder(saved)) {
    try { await scheduleReminderForOrder(saved); await loadAll(); } catch (e) { /* lembrete não bloqueia a entrega */ }
  }
  render();
  const faltaSaved = Math.max(0, orderTotal(saved) - orderPaid(saved));
  if (saved.status === 'entregue' && (!old || old.status !== 'entregue') && faltaSaved > 0) receiveOrder(saved.id, {deliver: true});
  else orderDetail(saved.id);
}

// ---------- Recebimento / baixa da OS (Pix, cartão, dinheiro…) ----------
let receiveState = null;
function receiveOrder(id, opts) {
  const o = DB.orders.find(x => x.id === id); if (!o) return;
  opts = opts || {};
  const total = orderTotal(o), paid = orderPaid(o), falta = Math.max(0, total - paid);
  receiveState = {orderId: id, method: 'Pix', deliver: !!opts.deliver};
  const faltaTxt = falta > 0 ? money(falta) : 'nada — OS já paga ✅';
  modal(`<h2>💰 Receber OS #${o.id}</h2>
  <p><b>${esc(clientName(o.clientId))}</b> · ${esc(o.equipment || '')} ${esc(o.brandModel || '')}</p>
  <table>
    <tr><td>Total da OS</td><td><b>${money(total)}</b></td></tr>
    <tr><td>Já recebido</td><td>${money(paid)}</td></tr>
    <tr><td><b>Falta</b></td><td><b>${faltaTxt}</b></td></tr>
  </table>
  ${falta > 0 ? `
  <label style="margin-top:14px">Forma de pagamento</label>
  <div class="pay-methods" id="pay-methods">
    ${PAY_METHODS.map(m => `<button type="button" class="pay-method ${m === 'Pix' ? 'active' : ''}" data-method="${m}" onclick="setReceiveMethod('${m}')">${{Pix: '◆ Pix', 'Cartão de Crédito': '💳 Crédito', 'Cartão de Débito': '💳 Débito', Dinheiro: '💵 Dinheiro', Boleto: '🧾 Boleto', 'Transferência': '🏦 Transferência'}[m]}</button>`).join('')}
  </div>
  <div class="form-grid" style="margin-top:12px">
    <div><label id="receive-amount-label">Valor recebido (R$)</label>
      <input id="f-receiveAmount" inputmode="decimal" value="${(falta / 100).toFixed(2).replace('.', ',')}" oninput="updateReceive()">
      <small class="muted">Pode ser parcial — o restante continua a receber.</small></div>
    <div id="receive-installments" style="display:none"><label>Parcelas no cartão</label>
      <select id="f-receiveInstallments" onchange="updateReceive()">${Array.from({length: 12}, (_, i) => `<option value="${i + 1}">${i + 1}x</option>`).join('')}</select>
      <small class="muted" id="receive-installment-info"></small></div>
    <div><label id="receive-date-label">Data do recebimento</label>
      <input id="f-receiveDate" type="date" value="${today()}"></div>
  </div>
  <div id="receive-pix"></div>
  <p class="muted small" id="receive-summary"></p>` : ''}
  ${o.status !== 'entregue' ? `<label class="sync-toggle"><input type="checkbox" id="f-receiveDeliver" ${opts.deliver ? 'checked' : ''}> Marcar a OS como <b>entregue</b> ao confirmar</label>` : ''}
  <p class="rowflex" style="flex-wrap:wrap;margin-top:16px">
    ${falta > 0 ? `<button class="btn big" id="receive-confirm" onclick="confirmReceive()">✅ Confirmar recebimento</button>` : (o.status !== 'entregue' ? `<button class="btn big" onclick="confirmReceive()">✅ Confirmar entrega</button>` : '')}
    <button class="btn ghost" onclick="orderDetail(${o.id})">Voltar</button></p>`);
  if (falta > 0) updateReceive();
}
function setReceiveMethod(m) {
  if (!receiveState) return;
  receiveState.method = m;
  document.querySelectorAll('#pay-methods .pay-method').forEach(b => b.classList.toggle('active', b.dataset.method === m));
  updateReceive();
}
function updateReceive() {
  if (!receiveState) return;
  const o = DB.orders.find(x => x.id === receiveState.orderId); if (!o) return;
  const falta = Math.max(0, orderTotal(o) - orderPaid(o));
  const amount = Math.min(cents(val('receiveAmount')), falta);
  const method = receiveState.method;
  const inst = method === 'Cartão de Crédito' ? Math.max(1, Math.min(12, +val('receiveInstallments') || 1)) : 1;
  const instBox = $('#receive-installments'); if (instBox) instBox.style.display = method === 'Cartão de Crédito' ? '' : 'none';
  const info = $('#receive-installment-info');
  if (info && method === 'Cartão de Crédito') {
    const base = Math.floor(amount / inst), resto = amount - base * inst;
    info.textContent = inst > 1
      ? `${inst}x de ${money(base + (resto ? 1 : 0))}${resto ? ' (1ª parcela; demais ' + money(base) + ')' : ''} — parcelas a receber da operadora, vencendo todo mês.`
      : 'À vista no crédito — a receber da operadora em ~30 dias.';
  }
  const amountLabel = $('#receive-amount-label');
  if (amountLabel) amountLabel.textContent = method === 'Cartão de Crédito' ? 'Valor no cartão (R$)' : method === 'Boleto' ? 'Valor do boleto (R$)' : 'Valor recebido (R$)';
  const dateLabel = $('#receive-date-label');
  if (dateLabel) dateLabel.textContent = method === 'Boleto' ? 'Vencimento do boleto' : method === 'Cartão de Crédito' ? 'Data da venda no cartão' : 'Data do recebimento';
  const pixBox = $('#receive-pix');
  if (pixBox) {
    const s = DB.settings || {};
    if (method === 'Pix' && s.pixKey && amount > 0) {
      const payload = pixPayload(s.pixKey, amount, s.companyName, s.city || 'São Paulo');
      const qr = 'https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=' + encodeURIComponent(payload);
      pixBox.innerHTML = `<div class="receive-pix center">
        <b>◆ Pix de ${money(amount)}</b><br>
        <img src="${qr}" width="220" height="220" alt="QR Code Pix"><br>
        <span class="small">Chave: ${esc(s.pixKey)}</span>
        <textarea id="receive-pix-code" rows="3" readonly>${esc(payload)}</textarea>
        <button type="button" class="btn small" onclick="copyPixCode()">📋 Copiar código Pix</button>
        <p class="muted small">Mostre o QR Code para o cliente pagar na hora. Depois de cair, confirme o recebimento abaixo.</p></div>`;
    } else if (method === 'Pix') {
      pixBox.innerHTML = '<div class="ia-warn">⚠️ Nenhuma chave Pix cadastrada. Cadastre em Configurações para mostrar o QR Code aqui.</div>';
    } else pixBox.innerHTML = '';
  }
  const summary = $('#receive-summary');
  if (summary) {
    const restante = falta - amount;
    summary.textContent = amount <= 0 ? 'Informe um valor maior que zero.'
      : restante > 0 ? `Recebimento parcial: restam ${money(restante)} a receber depois deste lançamento.`
      : 'Com este valor a OS fica totalmente paga. ✅';
  }
}
function copyPixCode() {
  const e = $('#receive-pix-code'); if (!e) return;
  e.select();
  if (navigator.clipboard) navigator.clipboard.writeText(e.value);
  else document.execCommand('copy');
  notifyUser('Código Pix copiado! 📋');
}
async function confirmReceive() {
  if (!receiveState) return;
  const o = DB.orders.find(x => x.id === receiveState.orderId); if (!o) return;
  const total = orderTotal(o), falta = Math.max(0, total - orderPaid(o));
  const deliver = ($('#f-receiveDeliver') || {}).checked;
  const btn = $('#receive-confirm'); if (btn) btn.disabled = true;
  try {
    if (falta > 0) {
      const amount = cents(val('receiveAmount'));
      const method = receiveState.method;
      const date = val('receiveDate') || today();
      const inst = method === 'Cartão de Crédito' ? Math.max(1, Math.min(12, +val('receiveInstallments') || 1)) : 1;
      if (!(amount > 0)) throw new Error('Informe o valor recebido.');
      if (amount > falta) throw new Error('O valor é maior que o que falta (' + money(falta) + ').');
      const desc = 'OS #' + o.id + ' — ' + clientName(o.clientId);
      const base = {kind: 'receita', category: 'Ordem de serviço', clientId: o.clientId, orderId: o.id, saleId: null};
      // Lançamento aberto já existente da OS: complementar/reduzir, sem duplicar.
      const open = orderPayments(o).find(f => !f.paidDate && !f.orderPayment && !f.installmentNumber);
      const post = body => api('/api/col/finance', {method: 'POST', body: JSON.stringify(body)});
      const reduceOpen = async () => {
        if (!open) {
          if (amount < falta) await post(Object.assign({}, base, {description: desc, amountCents: falta - amount, dueDate: o.dueDate || date, paidDate: '', paymentMethod: '', notes: 'Restante da OS #' + o.id}));
          return;
        }
        if (open.amountCents <= amount) await api('/api/col/finance/' + open.id, {method: 'DELETE'});
        else await post(Object.assign({}, open, {amountCents: open.amountCents - amount, description: desc, notes: 'Restante da OS #' + o.id}));
      };
      if (method === 'Cartão de Crédito') {
        // Parcelas a receber da operadora; para o cliente a OS está paga.
        const per = Math.floor(amount / inst), resto = amount - per * inst;
        for (let i = 0; i < inst; i++) {
          await post(Object.assign({}, base, {
            description: desc + (inst > 1 ? ` (parcela ${i + 1}/${inst})` : ''),
            amountCents: per + (i === 0 ? resto : 0), dueDate: addMonths(date, i + 1), paidDate: '',
            paymentMethod: method, orderPayment: true, installmentNumber: i + 1, installmentTotal: inst,
            notes: 'Cartão de crédito ' + inst + 'x — a receber da operadora'}));
        }
        await reduceOpen();
      } else if (method === 'Boleto') {
        await post(Object.assign({}, base, {description: desc, amountCents: amount, dueDate: date, paidDate: '', paymentMethod: method, notes: 'Boleto da OS #' + o.id + ' — baixar quando cair'}));
        await reduceOpen();
      } else if (open && amount >= open.amountCents) {
        // Reaproveita o lançamento aberto existente, baixando ele.
        await post(Object.assign({}, open, {description: desc, amountCents: amount, dueDate: open.dueDate || date, paidDate: date, paymentMethod: method, notes: open.notes || ''}));
        if (amount < falta) await post(Object.assign({}, base, {description: desc, amountCents: falta - amount, dueDate: o.dueDate || date, paidDate: '', paymentMethod: '', notes: 'Restante da OS #' + o.id}));
      } else {
        await post(Object.assign({}, base, {description: desc, amountCents: amount, dueDate: date, paidDate: date, paymentMethod: method, notes: ''}));
        await reduceOpen();
      }
    }
    if (deliver && o.status !== 'entregue') {
      const delivered = Object.assign({}, o, {status: 'entregue', deliveredDate: o.deliveredDate || today()});
      await api('/api/col/orders', {method: 'POST', body: JSON.stringify(delivered)});
      if (isPreventiveOrder(delivered)) {
        try { await scheduleReminderForOrder(delivered); } catch (e) { /* lembrete não bloqueia a entrega */ }
      }
    }
    receiveState = null;
    await loadAll(); render(); orderDetail(o.id);
  } catch (e) {
    if (btn) btn.disabled = false;
    notifyUser(e.message);
  }
}


// ---------- Editar/apagar textos da OS direto no detalhe ----------
// Defeito, diagnóstico, solução e observações: botões visíveis em cada
// texto, edição na própria tela e salvar sem abrir o formulário inteiro.
const ORDER_TEXT_FIELDS = {problem: 'Defeito relatado', diagnosis: 'Diagnóstico', solution: 'Solução', notes: 'Observações internas'};
let editingOrderText = null; // {id, field}

// ---------- Aviso de alterações não salvas (OS) ----------
// Vale para o formulário da OS e para a edição de texto no detalhe:
// sair/fechar/voltar com mudança pede confirmação antes de descartar.
let orderFormGuard = null; // {id, snapshot}
let forceCloseModal = false;
function orderFormSnapshot() {
  const values = {};
  document.querySelectorAll('#modal input, #modal select, #modal textarea').forEach(e => {
    if (!e.id || e.type === 'file') return;
    values[e.id] = (e.type === 'checkbox' || e.type === 'radio') ? !!e.checked : e.value;
  });
  return JSON.stringify({values, items: draftItems, terms: draftTermIds,
    equipPhoto: draftEquipmentPhoto || '', before: draftPhotoBefore || '', after: draftPhotoAfter || ''});
}
function hasUnsavedOrderChanges() {
  if (editingOrderText) {
    const el = document.getElementById('od-text-' + editingOrderText.field);
    if (el && el.value !== editingOrderText.original) return true;
  }
  if (orderFormGuard && document.getElementById('f-problem')) {
    try { return orderFormSnapshot() !== orderFormGuard.snapshot; } catch (e) { return false; }
  }
  return false;
}
async function confirmDiscardUnsaved() {
  if (!hasUnsavedOrderChanges()) return true;
  return askConfirm('Você tem alterações não salvas nesta OS. Sair sem salvar e perder as alterações?');
}
window.addEventListener('beforeunload', e => {
  if (hasUnsavedOrderChanges()) { e.preventDefault(); e.returnValue = ''; }
});

function orderTextHtml(o, field, label) {
  const value = String(o[field] || '');
  const editing = editingOrderText && editingOrderText.id === o.id && editingOrderText.field === field;
  if (editing) return `<div class="od-note od-note-editing">
    <div class="od-note-head"><small>${esc(label)}</small></div>
    <textarea id="od-text-${field}" rows="6" aria-label="${esc(label)}" oninput="orderTextDirtyHint()">${esc(value)}</textarea>
    <p class="od-unsaved" id="od-unsaved-hint" hidden>⚠️ Alterações não salvas — toque em <b>Salvar texto</b> antes de sair.</p>
    <div class="od-note-actions">
      ${odTextBtn('Salvar', 'check', `saveOrderText(${o.id},'${field}')`, 'od-text-save-btn')}
      ${value ? odTextBtn('Apagar', 'trash', `clearOrderText(${o.id},'${field}')`) : ''}
      ${odTextBtn('Cancelar', 'x', `cancelOrderText(${o.id})`)}
    </div></div>`;
  return `<div class="od-note">
    <div class="od-note-head"><small>${esc(label)}</small>
      <span class="od-note-actions">
        ${odTextBtn(value ? 'Editar' : 'Adicionar', 'edit', `editOrderText(${o.id},'${field}')`)}
        ${value ? odTextBtn('Apagar', 'trash', `clearOrderText(${o.id},'${field}')`) : ''}
      </span></div>
    ${value ? `<p>${esc(value)}</p>` : '<p class="muted small">Sem texto.</p>'}
  </div>`;
}
async function editOrderText(id, field) {
  if (!ORDER_TEXT_FIELDS[field]) return;
  if (editingOrderText && (editingOrderText.id !== id || editingOrderText.field !== field) && !await confirmDiscardUnsaved()) return;
  const cur = DB.orders.find(x => x.id === id); editingOrderText = {id, field, original: String((cur && cur[field]) || '')};
  orderDetail(id);
  const el = document.getElementById('od-text-' + field);
  if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); el.scrollIntoView({block: 'center', behavior: 'smooth'}); }
}
function orderTextDirtyHint() { const h = document.getElementById('od-unsaved-hint'); if (h) h.hidden = !hasUnsavedOrderChanges(); const b = document.getElementById('od-save-end'); if (b) b.hidden = !editingOrderText; }
async function cancelOrderText(id) { if (!await confirmDiscardUnsaved()) return; editingOrderText = null; orderDetail(id); }
async function saveOrderText(id, field) {
  const o = DB.orders.find(x => x.id === id); if (!o || !ORDER_TEXT_FIELDS[field]) return;
  const el = document.getElementById('od-text-' + field);
  const value = el ? el.value.trim() : '';
  try {
    await api('/api/col/orders', {method: 'POST', body: JSON.stringify(Object.assign({}, o, {[field]: value}))});
    editingOrderText = null;
    await loadAll(); render(); orderDetail(id);
    notifyUser(value ? ORDER_TEXT_FIELDS[field] + ' salvo! ✅' : ORDER_TEXT_FIELDS[field] + ' apagado. 🗑️');
  } catch (e) { notifyUser('Não consegui salvar o texto: ' + e.message); }
}
async function clearOrderText(id, field) {
  const o = DB.orders.find(x => x.id === id); if (!o || !ORDER_TEXT_FIELDS[field]) return;
  if (!await askConfirm('Apagar o texto de "' + ORDER_TEXT_FIELDS[field] + '" da OS #' + id + '?')) return;
  try {
    await api('/api/col/orders', {method: 'POST', body: JSON.stringify(Object.assign({}, o, {[field]: ''}))});
    editingOrderText = null;
    await loadAll(); render(); orderDetail(id);
    notifyUser(ORDER_TEXT_FIELDS[field] + ' apagado. 🗑️');
  } catch (e) { notifyUser('Não consegui apagar o texto: ' + e.message); }
}

function orderDetail(id) {
  const o = DB.orders.find(x => x.id === id); if (!o) return;
  const total = orderTotal(o), paid = orderPaid(o), falta = Math.max(0, total - paid);
  const cli = DB.clients.find(x => x.id === o.clientId) || {name: clientName(o.clientId)};
  const equipName = [o.equipment, o.brandModel].filter(Boolean).join(' — ') || 'Equipamento';
  const stage = OS_STAGE_OF[o.status] || 0;
  const dateCell = (label, value, iconTxt) => `<div class="od-date"><span class="od-date-ic" aria-hidden="true">${iconTxt}</span><span><small>${label}</small><b>${value}</b></span></div>`;
  modal(`<div class="od">
  <section class="od-card od-head">
    <div class="od-head-top"><span class="od-eyebrow">Ordem de serviço</span>${statusBadge(o.status, true)}</div>
    <h2 class="od-title">OS #${o.id}</h2>
    <p class="od-head-sub">${esc(equipName)} · ${esc(cli.name)}</p>
  </section>
  <button type="button" class="od-card od-client" title="Abrir histórico do cliente" onclick="clientHistory(${o.clientId})">
    ${clientAvatar(cli, 54)}
    <span class="od-client-main"><small>Cliente</small><b>${esc(cli.name)}</b>${cli.phone ? `<span class="od-client-phone">📞 ${esc(cli.phone)}</span>` : ''}</span>
    <span class="od-chevron" aria-hidden="true">›</span>
  </button>
  <section class="od-card od-equip">
    <div class="od-equip-top">
      ${o.equipmentImageUrl ? `<button type="button" class="od-equip-photo" title="Ampliar foto" onclick="enlargePhoto('${esc(o.equipmentImageUrl)}','Equipamento da OS #${o.id}')"><img src="${esc(o.equipmentImageUrl)}" alt="Foto do equipamento"></button>` : '<span class="od-equip-photo od-equip-noimg" aria-hidden="true">📱</span>'}
      <span class="od-equip-main"><small>Equipamento</small><b>${esc(equipName)}</b>
      ${o.serial ? `<span class="od-equip-sub">Nº de série: ${esc(o.serial)}</span>` : ''}
      ${o.accessories ? `<span class="od-equip-sub">Acessórios: ${esc(o.accessories)}</span>` : ''}</span>
    </div>
    <div class="od-dates">
      ${dateCell('Abertura', fmtDate(o.openedDate), '📅')}
      ${dateCell('Prazo', fmtDate(o.dueDate) + (o.dueDate && o.dueDate < today() && !['entregue','cancelada','orcamento_recusado'].includes(o.status) ? ' ⚠️' : ''), '⏰')}
      ${dateCell('Entrega', fmtDate(o.deliveredDate), '📦')}
      ${dateCell('Prioridade', esc(o.priority || 'normal'), '🚩')}
    </div>
  </section>
  <section class="od-card od-progress">
    <div class="od-sec-head"><h3>🔧 Progresso da ordem</h3>${stage ? `<span class="od-stage-count">${stage} de ${OS_STAGES.length} etapas</span>` : ''}</div>
    ${osStatusBar(o.status, true)}
  </section>
  <section class="od-card od-notes">
    <div class="od-sec-head"><h3>📝 Descrição da OS</h3></div>
    ${orderTextHtml(o, 'problem', 'Defeito relatado')}
    ${orderTextHtml(o, 'diagnosis', 'Diagnóstico')}
    ${orderTextHtml(o, 'solution', 'Solução')}
    ${orderTextHtml(o, 'notes', 'Observações internas (não imprimem)')}
  </section>
  ${editionSummaryHtml(o)}
  ${beforeAfterHtml(o)}
  <section class="od-card od-items">
    <div class="od-sec-head"><h3>🧾 Itens e valores</h3></div>
    <table class="od-table"><tr><th>Item</th><th class="od-num">Qtd</th><th class="od-num">Valor</th></tr>
    ${(o.items || []).map(i => `<tr class="clickable-row" title="Editar OS" onclick="orderForm(${o.id})"><td>${esc(i.name)}</td><td class="od-num">${i.qty}</td><td class="od-num">${money(i.qty * i.unitCents)}</td></tr>`).join('') || '<tr><td colspan="3" class="muted">Nenhum item lançado.</td></tr>'}
    ${o.discountCents ? `<tr><td>Desconto</td><td></td><td class="od-num">− ${money(o.discountCents)}</td></tr>` : ''}</table>
    <div class="od-totals">
      <div class="od-total-main"><small>Valores · Total</small><b>${money(total)}</b><span>Recebido ${money(paid)}</span></div>
      <div class="od-total-due ${falta > 0 ? 'due' : 'paid'}"><small>${falta > 0 ? 'Falta' : 'Situação'}</small><b>${falta > 0 ? money(falta) : 'Pago ✅'}</b><span>${falta > 0 ? 'a receber' : 'nada em aberto'}</span></div>
    </div>
  </section>
  <div class="od-cols">
  <section class="od-card od-sec">
    <div class="od-sec-head"><h3>📜 Termos de garantia</h3></div>
    <p class="od-terms-line">${(Array.isArray(o.warrantyTermIds) && o.warrantyTermIds.length)
      ? o.warrantyTermIds.map(tid => { const t = warrantyTerms().find(x => String(x.id) === String(tid)); return t ? `<span class="badge term-chip">📜 ${esc(t.title)} <button type="button" class="term-chip-x" title="Remover termo da OS" onclick="removeOrderTerm(${o.id},'${esc(t.id)}')">✕</button></span>` : ''; }).join(' ')
      : `<span class="muted">Nenhum selecionado${defaultWarrantyTerm() ? ' — imprime o padrão: <b>' + esc(defaultWarrantyTerm().title) + '</b>' : ''}.</span>`}</p>
    <div class="od-actions"><button class="btn small ghost" onclick="selectTermsForOrder(${o.id})">Selecionar termos</button></div>
  </section>
  ${orderPayments(o).length ? `<section class="od-card od-sec">
    <div class="od-sec-head"><h3>💳 Pagamentos</h3></div>
    <table class="od-table"><tr><th>Forma</th><th class="od-num">Valor</th><th>Situação</th></tr>
    ${orderPayments(o).map(f => `<tr class="clickable-row" title="Abrir no financeiro" onclick="closeModal();goFinance('');financeForm(${f.id})"><td>${esc(paymentLabel(f) || '—')}</td><td class="od-num">${money(f.amountCents)}</td><td>${f.paidDate ? 'baixado ' + fmtDate(f.paidDate) : (f.orderPayment ? 'a receber da operadora · vence ' + fmtDate(f.dueDate) : 'aberto · vence ' + fmtDate(f.dueDate))}</td></tr>`).join('')}</table>
  </section>` : ''}
  ${portalSectionHtml(o)}
  
  ${signatureSectionHtml(o)}
  ${benchToolsSectionHtml(o)}
  ${mpSectionHtml(o)}
  <section class="od-card od-sec">
    <div class="od-sec-head"><h3>💻 Equipamento</h3></div>
    ${(o.serial || o.assetTag || o.cpu || o.memory || o.specs) ? `<p class="muted small" style="margin:0 0 8px">${[o.serial ? 'Série: <b>' + esc(o.serial) + '</b>' : '', o.assetTag ? 'Patrimônio: <b>' + esc(o.assetTag) + '</b>' : '', cpuMemoryOf(o).cpu ? 'Processador: <b>' + esc(cpuMemoryOf(o).cpu) + '</b>' : '', cpuMemoryOf(o).memory ? 'Memória: <b>' + esc(cpuMemoryOf(o).memory) + '</b>' : '', o.specs ? 'Configuração: ' + esc(o.specs) : ''].filter(Boolean).join(' · ')}</p>` : ''}
    <div class="od-actions"><button type="button" class="btn small ghost" onclick="equipmentHistory(${o.id})">💻 Ficha do equipamento (${equipmentOrders(o).length} vez(es) na bancada)</button>
    ${warrantyUntil(o) ? `<span class="badge ${warrantyUntil(o) >= today() ? 'ok' : 'warn'} od-warranty">🛡️ Garantia até ${fmtDate(warrantyUntil(o))}</span>` : ''}</div>
  </section>
  ${o.review && o.review.stars ? `<section class="od-card od-sec">
    <div class="od-sec-head"><h3>⭐ Avaliação do cliente</h3></div>
    <p>${starsHtml(o.review.stars)} ${o.review.comment ? '“' + esc(o.review.comment) + '”' : ''}<br><span class="muted small">${o.review.showName && o.review.name ? esc(o.review.name) : 'Cliente (nome não autorizado)'}${o.review.at ? ' · ' + fmtDate(String(o.review.at).slice(0, 10)) : ''}</span></p>
    <div class="od-actions"><button type="button" class="btn small ghost" onclick="copyReview(${o.id})">📋 Copiar avaliação</button>
    <button type="button" class="btn small btn-whats" onclick="shareReviewWhats(${o.id})">${icon('whatsapp',16)}<span>Compartilhar no WhatsApp</span></button></div>
  </section>`
  : o.status === 'entregue' ? `<section class="od-card od-sec"><div class="od-sec-head"><h3>⭐ Avaliação do cliente</h3></div><p class="muted small">Ainda sem avaliação. Mande o link do portal (acima) para o cliente avaliar com estrelas.</p></section>` : ''}
  <section class="od-card od-sec">
    <div class="od-sec-head"><h3>🔔 Manutenção preventiva</h3></div>
    ${(() => { const r = (DB.reminders || []).find(x => x.orderId === o.id && x.status === 'pendente');
      const detected = isPreventiveOrder(o);
      return `<p class="muted small">${detected ? '🧹 Preventiva detectada nesta OS (limpeza/pasta térmica). ' : ''}${r
        ? 'Feita em <b>' + fmtDate(reminderServiceDate(r)) + '</b> · próxima preventiva em <b>' + fmtDate(r.dueDate) + '</b> (' + esc(preventiveDueState(r).label.toLowerCase()) + ').'
        : 'Nenhum lembrete pendente para esta OS. Ao entregar uma OS de limpeza/pasta térmica, o aviso nasce sozinho para ' + preventiveMonthsDefault() + ' meses depois.'}</p>
      <div class="od-actions">
        ${r ? `<button class="btn small btn-whats" onclick="whatsReminder(${r.id})">${icon('whatsapp',18)}<span>Avisar no WhatsApp</span></button>
        <button class="btn small" onclick="googleCalendarReminder(${r.id})">${icon('calendar',18)}<span>Adicionar ao Google Agenda</span></button>
        <button class="btn small ghost" onclick="downloadReminderIcs(${r.id})">${icon('download',18)}<span>Baixar .ics</span></button>` : ''}
        <button class="btn small ghost" onclick="scheduleReminderPrompt(${o.id})">🔔 ${r ? 'Reagendar lembrete' : 'Agendar lembrete'}</button>
        <button class="btn small ghost" onclick="closeModal();go('lembretes')">Ver lembretes</button>
      </div>`; })()}
  </section>
  
  </div>
  <section class="od-card od-sec od-actions-card">
    <div class="od-sec-head"><h3>⚡ Ações</h3></div>
    <div class="od-actions od-actions-main od-icon-actions">
      ${o.status !== 'entregue' && falta > 0 ? odIconBtn('Entregar e receber', 'check', `receiveOrder(${o.id},{deliver:true})`, 'od-icon-primary') : ''}
      ${odIconBtn('WhatsApp', 'whatsapp', `whatsOrder(${o.id})`)}
      ${odIconBtn('Imprimir A4', 'print', `printOrder(${o.id},'a4')`)}
      ${odIconBtn('Cupom 80mm', 'receipt', `printOrder(${o.id},'termica')`)}
      ${o.status === 'entregue' ? odIconBtn('Comprovante de retirada A4', 'receipt', `printOrder(${o.id},'a4',true)`) + odIconBtn('Retirada 80mm', 'receipt', `printOrder(${o.id},'termica',true)`) : ''}
      ${odIconBtn('Etiqueta QR 80mm', 'tag', `printLabel(${o.id},'termica')`)}
      ${odIconBtn('Etiqueta QR A4', 'qr', `printLabel(${o.id},'a4')`)}
      ${odIconBtn('E-mail', 'mail', `emailOrder(${o.id})`)}
      ${falta > 0 ? odIconBtn('Baixar / Receber', 'money', `receiveOrder(${o.id})`) : ''}
      ${odIconBtn('Editar', 'edit', `orderForm(${o.id})`)}
      <button type="button" class="btn ghost od-close-btn" onclick="closeModal()">Fechar</button>
    </div>
    ${editingOrderText && editingOrderText.id === o.id ? `<div class="od-save-end" id="od-save-end"><span>⚠️ Você está editando um texto da OS.</span>${odTextBtn('Salvar texto', 'check', `saveOrderText(${o.id},'${editingOrderText.field}')`, 'od-text-save-btn')}</div>` : ''}
  </section>
  </div>`);
}


// ---------- Portal do cliente, aprovação, assinatura, etiqueta ----------
// Link público por OS com token aleatório: o cliente acompanha sem login e
// pode aprovar/recusar o orçamento. Nada interno é exposto no portal.
// Link que vai para o cliente (WhatsApp, copiar, etiqueta): o CURTO
// /os/<codigo>, que o servidor encaminha para o portal. O token longo
// continua existindo por tras e links antigos seguem funcionando.
function portalUrl(o) {
  if (!o) return '';
  if (o.portalShortCode) return publicOrigin() + '/os/' + o.portalShortCode;
  return o.portalToken ? publicOrigin() + '/portal/' + o.portalToken : '';
}
async function ensurePortalToken(id, regenerate) {
  const r = await api('/api/portal/token', {method: 'POST', body: JSON.stringify({orderId: id, regenerate: !!regenerate})});
  const o = DB.orders.find(x => x.id === id);
  if (o) { o.portalToken = r.token; if (r.shortCode) o.portalShortCode = r.shortCode; }
  return publicOrigin() + r.path;
}
async function copyPortalLink(id) {
  const url = await ensurePortalToken(id);
  if (navigator.clipboard) await navigator.clipboard.writeText(url).catch(() => {});
  notifyUser('Link do portal copiado! 🔗\n' + url);
  orderDetail(id);
}
async function openPortal(id) {
  const url = await ensurePortalToken(id);
  window.open(url, '_blank');
  orderDetail(id);
}
async function regeneratePortalLink(id) {
  if (!await askConfirm('Gerar um link novo? O link antigo para de funcionar na hora.')) return;
  await ensurePortalToken(id, true);
  await loadAll(); render(); orderDetail(id);
  notifyUser('Link novo gerado — o antigo não funciona mais. 🔗');
}
async function whatsPortal(id, approval) {
  const o = DB.orders.find(x => x.id === id); if (!o) return;
  const c = DB.clients.find(x => x.id === o.clientId);
  if (!c || !String(c.phone || '').replace(/\D/g, '')) return notifyUser('Este cliente não tem telefone/WhatsApp cadastrado.');
  const url = await ensurePortalToken(id);
  const empresa = brandName();
  const equip = [o.equipment, o.brandModel].filter(Boolean).join(' ');
  const text = approval
    ? `Olá, ${c.name}! Aqui é da ${empresa}. O orçamento da sua ordem de serviço #${o.id} (${equip}) ficou em ${money(orderTotal(o))}. Você pode conferir os itens e aprovar ou recusar por este link: ${url}\nQualquer dúvida, é só chamar. Obrigado!`
    : `Olá, ${c.name}! Aqui é da ${empresa}. Você pode acompanhar sua ordem de serviço #${o.id} (${equip}) por este link: ${url}\nStatus atual: ${STATUS[o.status] || o.status}. Qualquer dúvida, é só chamar. Obrigado!`;
  window.open(whatsLink(c.phone, text), '_blank');
  orderDetail(id);
}
async function requestApproval(id) {
  const o = DB.orders.find(x => x.id === id); if (!o) return;
  if (!await askConfirm('Marcar a OS #' + id + ' como "Aguardando aprovação" e enviar o link de aprovação no WhatsApp do cliente?')) return;
  await api('/api/col/orders', {method: 'POST', body: JSON.stringify(Object.assign({}, o, {status: 'aguardando_aprovacao', approval: null}))});
  await loadAll(); render();
  await whatsPortal(id, true);
}

// ---------- Suporte remoto (RustDesk) ----------
// Cliente aciona no portal/programa Pio Suporte; pedido fica registrado
// na OS. Senha temporária (opcional) só o administrador revela, e some ao
// encerrar. Conectar abre o RustDesk já no ID; o cliente aceita na tela dele.
function supportEntriesOf(o) { return o && Array.isArray(o.remoteSupport) ? o.remoteSupport : []; }
function supportWaitingOrders() {
  return (DB.orders || []).filter(o => supportEntriesOf(o).some(e => e.status === 'aguardando' || e.status === 'atendido'));
}
function supportCardHtml() {
  const list = supportWaitingOrders();
  if (!list.length) return '';
  return `<div class="card support-home"><h3 style="margin-top:0">🖥️ Suporte remoto aguardando (${list.length})</h3>
  ${list.map(o => { const e = supportEntriesOf(o).find(x => x.status === 'aguardando' || x.status === 'atendido');
    return `<div class="os-row clickable" title="Abrir OS #${o.id}" onclick="orderDetail(${o.id})">
      <span class="os-thumb os-thumb-ic">🖥️</span>
      <span class="os-row-main"><b>OS #${o.id} · ${esc(clientName(o.clientId))}</b>
      <small>${e.status === 'aguardando' ? '⏳ Aguardando atendimento' : '🔧 Em atendimento'} · acionado em ${new Date(e.requestedAt).toLocaleString('pt-BR')}${e.message ? ' · ' + esc(e.message) : ''}</small></span>
      <span class="badge ${e.status === 'aguardando' ? 'warn' : 'ok'}">${e.status === 'aguardando' ? 'aguardando' : 'atendido'}</span>
      <span class="muted small">›</span></div>`; }).join('')}
  </div>`;
}
function remoteSupportSectionHtml(o) {
  const entries = supportEntriesOf(o).slice().reverse();
  const url = portalUrl(o);
  const progUrl = url ? url + '/suporte-programa' : '';
  const statusLabel = {aguardando: '⏳ Aguardando', atendido: '🔧 Atendido', encerrado: '✅ Encerrado'};
  return `<section class="od-card od-sec"><div class="od-sec-head"><h3>🖥️ Suporte remoto (RustDesk)</h3></div>
  ${entries.length ? entries.map(e => `<div class="support-entry">
    <p style="margin:0"><b>${statusLabel[e.status] || esc(e.status)}</b> · acionado em ${new Date(e.requestedAt).toLocaleString('pt-BR')}
    ${e.via === 'programa' ? 'pelo programa Pio Suporte' : 'pelo portal'}${e.name ? ' por <b>' + esc(e.name) + '</b>' : ''}</p>
    ${e.message ? `<p class="muted small" style="margin:4px 0">“${esc(e.message)}”</p>` : ''}
    <p class="rowflex" style="flex-wrap:wrap;align-items:center">
      <span>ID RustDesk: <b class="support-id">${esc(e.rustdeskId || '—')}</b></span>
      ${e.rustdeskId ? `<button type="button" class="btn small ghost" onclick="copySupportText('${esc(e.rustdeskId)}','ID do RustDesk copiado!')">📋 Copiar ID</button>
      ${e.status !== 'encerrado' ? `<button type="button" class="btn small" onclick="openRustdesk('${esc(e.rustdeskId)}')">🖥️ Conectar no RustDesk</button>` : ''}` : ''}
      ${e.hasPassword && e.status !== 'encerrado' ? (isAdmin()
        ? `<button type="button" class="btn small ghost" onclick="revealSupportPassword(${o.id},'${esc(e.id)}',this)">🔑 Mostrar senha temporária</button><span class="support-pass" id="support-pass-${esc(e.id)}"></span>`
        : '<span class="muted small">🔑 Senha temporária guardada (só o administrador vê)</span>') : ''}
      ${e.status === 'aguardando' ? `<button type="button" class="btn small" onclick="supportStatus(${o.id},'${esc(e.id)}','atendido')">🔧 Marcar atendido</button>` : ''}
      ${e.status !== 'encerrado' ? `<button type="button" class="btn small ghost" onclick="supportStatus(${o.id},'${esc(e.id)}','encerrado')">✅ Encerrar e apagar senha</button>` : ''}
    </p>
    ${e.attendedAt ? `<p class="muted small" style="margin:0">Atendido por ${esc(e.attendedBy || '—')} em ${new Date(e.attendedAt).toLocaleString('pt-BR')}${e.closedAt ? ' · encerrado por ' + esc(e.closedBy || '—') + ' em ' + new Date(e.closedAt).toLocaleString('pt-BR') + ' · senha apagada' : ''}</p>` : ''}
  </div>`).join('') : '<p class="muted small">Nenhum suporte remoto acionado nesta OS ainda. O cliente aciona pelo portal ou pelo programa Pio Suporte, e o pedido aparece aqui e no painel.</p>'}
  <p class="od-actions">
    ${progUrl ? `<button type="button" class="btn small" onclick="copySupportText('${esc(progUrl)}','Link do programa Pio Suporte copiado!')">📋 Copiar link do programa p/ cliente</button>
    <button type="button" class="btn small btn-whats" onclick="whatsSupportProgram(${o.id})">${icon('whatsapp',16)}<span>Enviar programa no WhatsApp</span></button>` : '<span class="muted small">Gere o link do portal (acima) para enviar o programa de suporte ao cliente.</span>'}
    ${progUrl ? `<img class="app-qr od-qr" src="/api/qr.svg?text=${encodeURIComponent(progUrl)}" width="110" height="110" alt="QR Code do programa Pio Suporte desta OS" title="QR do programa de suporte desta OS">` : ''}
  </p></section>`;
}
async function copySupportText(text, msg) {
  if (navigator.clipboard) await navigator.clipboard.writeText(text).catch(() => {});
  notifyUser(msg + '\n' + text);
}
function openRustdesk(id) {
  const clean = String(id || '').replace(/\D/g, '');
  if (!clean) return notifyUser('ID do RustDesk inválido.');
  location.href = 'rustdesk://connect/' + clean;
  notifyUser('Abrindo o RustDesk no ID ' + clean + '… O cliente precisa clicar em Aceitar na tela dele. 🖥️');
}
async function revealSupportPassword(orderId, supportId, btn) {
  try {
    const r = await api('/api/suporte/revelar', {method: 'POST', body: JSON.stringify({orderId, supportId})});
    const el = document.getElementById('support-pass-' + supportId);
    if (el) el.innerHTML = r.password
      ? `Senha: <b class="support-id">${esc(r.password)}</b> <button type="button" class="btn small ghost" onclick="copySupportText('${esc(r.password)}','Senha temporária copiada!')">📋 Copiar senha</button>`
      : '<span class="muted small">Sem senha guardada — o cliente só aceita o acesso no RustDesk.</span>';
    if (btn) btn.style.display = 'none';
  } catch (e) { notifyUser(e.message); }
}
async function supportStatus(orderId, supportId, status) {
  if (status === 'encerrado' && !await askConfirm('Encerrar este suporte? A senha temporária guardada será apagada.')) return;
  try {
    await api('/api/suporte/status', {method: 'POST', body: JSON.stringify({orderId, supportId, status})});
    await loadAll(); render(); orderDetail(orderId);
    notifyUser(status === 'encerrado' ? 'Suporte encerrado e senha apagada. ✅' : 'Suporte marcado como atendido. 🔧');
  } catch (e) { notifyUser(e.message); }
}
async function whatsSupportProgram(id) {
  const o = DB.orders.find(x => x.id === id); if (!o) return;
  const c = DB.clients.find(x => x.id === o.clientId);
  if (!c || !String(c.phone || '').replace(/\D/g, '')) return notifyUser('Este cliente não tem telefone/WhatsApp cadastrado.');
  const url = await ensurePortalToken(id);
  const empresa = brandName();
  const text = `Olá, ${c.name}! Aqui é da ${empresa}. Para eu te ajudar no seu computador, baixe e abra o programa Pio Suporte por este link: ${url}/suporte-programa\nEle prepara tudo sozinho e envia o pedido para mim. Quando eu conectar, é só clicar em Aceitar na tela. Obrigado!`;
  window.open(whatsLink(c.phone, text), '_blank');
  orderDetail(id);
}
function portalSectionHtml(o) {
  const url = portalUrl(o);
  return `<section class="od-card od-sec"><div class="od-sec-head"><h3>🌐 Portal do cliente</h3></div>
  ${o.approval ? `<p>${o.approval.decision === 'aprovado' ? '✅ <b>Orçamento aprovado</b>' : '✕ <b>Orçamento recusado</b>'} em ${new Date(o.approval.at).toLocaleString('pt-BR')}${o.approval.name ? ' por <b>' + esc(o.approval.name) + '</b>' : ''}.</p>` : ''}
  ${url ? `<div class="rowflex"><input readonly value="${esc(url)}" onclick="this.select()" style="flex:1;min-width:0" aria-label="Link do portal do cliente">
    <button class="btn small" onclick="copyPortalLink(${o.id})">📋 Copiar link</button></div>`
    : '<p class="muted small">Gere um link para o cliente acompanhar esta OS pelo celular, sem login.</p>'}
  <p class="od-actions" style="margin-top:10px">
    ${url ? `<button class="btn small ghost" onclick="openPortal(${o.id})">👀 Abrir portal</button>` : `<button class="btn small" onclick="copyPortalLink(${o.id})">🔗 Gerar link do portal</button>`}
    <button class="btn small btn-whats" onclick="whatsPortal(${o.id},false)">${icon('whatsapp',18)}<span>Enviar acompanhamento</span></button>
    ${o.status === 'aguardando_aprovacao'
      ? `<button class="btn small btn-whats" onclick="whatsPortal(${o.id},true)">✅ Enviar link de aprovação</button>`
      : `<button class="btn small" onclick="requestApproval(${o.id})">✅ Pedir aprovação do orçamento</button>`}
    ${url ? `<button class="btn small ghost" onclick="regeneratePortalLink(${o.id})">Trocar link</button>` : ''}
  </p></section>`;
}
function beforeAfterHtml(o) {
  if (!o.photoBefore && !o.photoAfter) return '';
  const fig = (src, label) => `<figure class="ba-fig od-ba-fig">${src ? `<button type="button" class="thumb-btn" title="Ampliar foto ${label.toLowerCase()}" onclick="enlargePhoto('${esc(src)}','Foto ${label.toLowerCase()} da OS #${o.id}')"><img src="${esc(src)}" alt="Foto ${label.toLowerCase()}"></button>` : '<span class="od-ba-empty">Sem foto</span>'}<figcaption class="od-ba-tag ${label === 'Depois' ? 'after' : ''}">${label}</figcaption></figure>`;
  return `<section class="od-card od-sec od-ba"><div class="od-sec-head"><h3>📷 Antes / depois</h3></div><div class="ba-grid od-ba-grid">${fig(o.photoBefore, 'Antes')}${fig(o.photoAfter, 'Depois')}</div>
  <p class="muted small">${o.photosPublic ? 'Visíveis também no portal do cliente.' : 'Só internas — não aparecem no portal do cliente.'}</p></section>`;
}
// Assinatura do técnico: a padrão fica nas configurações
// (settings.techSignature) e vale para todas as OS; numa OS específica ele
// pode assinar de novo (orders.techSignature), que tem prioridade. Persiste
// no servidor/local, entra no backup e sincroniza como as demais settings.
function techSignatureDefault() {
  const v = (DB.settings || {}).techSignature;
  return typeof v === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(v) ? v : '';
}
function techSignatureOf(o) {
  if (o && typeof o.techSignature === 'string' && o.techSignature) return o.techSignature;
  return techSignatureDefault();
}
function techName() {
  const s = DB.settings || {};
  return s.techSignatureName || s.ownerName || '';
}
function signatureSectionHtml(o) {
  const techOwn = !!(o.techSignature);
  const tech = techSignatureOf(o);
  const field = (label, img, alt, meta, empty, actions) => `<div class="od-sign-field">
    <small>${label}</small>
    ${img ? `<img class="signature-img od-sign-img" src="${esc(img)}" alt="${alt}">` : `<div class="od-sign-empty">${empty}</div>`}
    ${meta ? `<span class="muted small">${meta}</span>` : ''}
    <div class="od-actions">${actions}</div>
  </div>`;
  return `<section class="od-card od-sec od-signs-card"><div class="od-sec-head"><h3>✍️ Assinaturas</h3></div>
  <div class="od-signs">
  ${field('Técnico', tech, 'Assinatura do técnico',
    tech ? esc(techOwn ? (o.techSignatureName || techName()) : techName()) + (techOwn && o.techSignedAt ? ' · assinado nesta OS em ' + new Date(o.techSignedAt).toLocaleString('pt-BR') : ' · sua assinatura padrão, aplicada automaticamente') : '',
    'Ainda sem sua assinatura. Assine uma vez e ela vale para todas as OS.',
    `<button class="btn small" onclick="signaturePad(${o.id},'tecnico')">✍️ ${techOwn ? 'Assinar de novo nesta OS' : tech ? 'Assinar só nesta OS' : 'Assinar a OS'}</button>
     ${techOwn ? `<button class="btn small ghost" onclick="saveTechSignatureAsDefault(${o.id})">⭐ Guardar como minha assinatura padrão</button>
     <button class="btn small ghost" onclick="clearSignature(${o.id},'tecnico')">Remover desta OS</button>` : ''}
     <button class="btn small ghost" onclick="signaturePad(0,'padrao')">${techSignatureDefault() ? 'Refazer assinatura padrão' : 'Definir assinatura padrão'}</button>`)}
  ${field('Cliente', o.signature, 'Assinatura do cliente',
    o.signature ? esc(o.signatureName || clientName(o.clientId)) + (o.signedAt ? ' · assinado em ' + new Date(o.signedAt).toLocaleString('pt-BR') : '') : '',
    'Ainda sem assinatura. Na entrega, o cliente assina na tela com o dedo.',
    `<button class="btn small" onclick="signaturePad(${o.id},'cliente')">✍️ ${o.signature ? 'Assinar de novo' : 'Coletar assinatura'}</button>
     ${o.signature ? `<button class="btn small ghost" onclick="clearSignature(${o.id},'cliente')">Apagar assinatura</button>` : ''}`)}
  </div></section>`;
}
function techSignatureCardHtml() {
  if (!isAdmin()) return '';
  const img = techSignatureDefault();
  return `<div class="card"><h3>✍️ Minha assinatura (técnico)</h3>
    ${img ? `<p><img class="signature-img" src="${esc(img)}" alt="Minha assinatura padrão"><br>
      <span class="muted small">${esc(techName())} · assinatura padrão aplicada automaticamente em todas as OS e impressões.</span></p>`
      : '<p class="muted small">Assine uma vez aqui e sua assinatura passa a sair automaticamente em todas as OS (tela, A4, cupom 80mm e comprovante de retirada). Numa OS específica, dá para assinar de novo se quiser.</p>'}
    <p class="rowflex" style="flex-wrap:wrap">
      <button class="btn" onclick="signaturePad(0,'padrao')">✍️ ${img ? 'Refazer minha assinatura' : 'Assinar agora'}</button>
      ${img ? '<button class="btn ghost" onclick="clearTechSignatureDefault()">Remover assinatura padrão</button>' : ''}
    </p></div>`;
}
async function clearTechSignatureDefault() {
  if (!await askConfirm('Remover sua assinatura padrão? As OS voltam a sair sem a assinatura do técnico (as assinadas numa OS específica continuam).')) return;
  const s = Object.assign({}, DB.settings, {techSignature: '', techSignatureName: '', techSignedAt: ''});
  await api('/api/settings', {method: 'POST', body: JSON.stringify(s)});
  await loadAll(); notifyUser('Assinatura padrão removida.'); render();
}
async function saveTechSignatureAsDefault(id) {
  const o = DB.orders.find(x => x.id === id); if (!o || !o.techSignature) return;
  const s = Object.assign({}, DB.settings, {techSignature: o.techSignature,
    techSignatureName: o.techSignatureName || techName(), techSignedAt: o.techSignedAt || new Date().toISOString()});
  await api('/api/settings', {method: 'POST', body: JSON.stringify(s)});
  await loadAll(); render(); orderDetail(id);
  notifyUser('Guardada como sua assinatura padrão! ⭐ Vale para todas as OS.');
}
let sigPadState = null;
function signaturePad(id, who) {
  who = who || 'cliente';
  const o = id ? DB.orders.find(x => x.id === id) : null;
  if (who !== 'padrao' && !o) return;
  const title = who === 'padrao' ? '✍️ Minha assinatura (técnico)'
    : who === 'tecnico' ? `✍️ Assinatura do técnico — OS #${o.id}`
    : `✍️ Assinatura do cliente — OS #${o.id}`;
  const hint = who === 'padrao'
    ? 'Assine no quadro abaixo com o dedo (ou o mouse). Esta vira sua <b>assinatura padrão</b>: sai automaticamente em todas as OS, no A4, no cupom 80mm e no comprovante de retirada.'
    : who === 'tecnico'
    ? `Assine no quadro abaixo com o dedo (ou o mouse). Esta assinatura vale <b>só para a OS #${o.id}</b> e sai no A4, no cupom 80mm e no comprovante de retirada.`
    : `Peça para <b>${esc(clientName(o.clientId))}</b> assinar no quadro abaixo com o dedo (ou o mouse). A assinatura fica salva na OS e sai no recibo A4 e no cupom.`;
  const nameValue = who === 'cliente' ? (o.signatureName || clientName(o.clientId)) : techName();
  modal(`<h2>${title}</h2>
  <p class="muted small">${hint}</p>
  <canvas id="sig-canvas" class="sig-canvas" width="900" height="340"></canvas>
  ${field('signatureName', 'Nome de quem assinou', nameValue)}
  <p class="rowflex" style="flex-wrap:wrap;margin-top:14px">
    <button class="btn big" onclick="saveSignature(${id || 0},'${who}')">✅ Salvar assinatura</button>
    <button class="btn ghost" onclick="clearSigCanvas()">Limpar quadro</button>
    <button class="btn ghost" onclick="${o ? `orderDetail(${o.id})` : 'closeModal()'}">Voltar</button></p>`);
  const canvas = document.getElementById('sig-canvas');
  const ctx = canvas.getContext('2d');
  ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#111827';
  sigPadState = {drawing: false, dirty: false, last: null};
  const pos = e => {
    const r = canvas.getBoundingClientRect();
    const t = e.touches && e.touches[0] ? e.touches[0] : e;
    return {x: (t.clientX - r.left) * canvas.width / r.width, y: (t.clientY - r.top) * canvas.height / r.height};
  };
  const start = e => { e.preventDefault(); sigPadState.drawing = true; sigPadState.last = pos(e); };
  const move = e => {
    if (!sigPadState.drawing) return;
    e.preventDefault();
    const p = pos(e);
    ctx.beginPath(); ctx.moveTo(sigPadState.last.x, sigPadState.last.y); ctx.lineTo(p.x, p.y); ctx.stroke();
    sigPadState.last = p; sigPadState.dirty = true;
  };
  const end = () => { sigPadState.drawing = false; };
  canvas.addEventListener('mousedown', start); canvas.addEventListener('mousemove', move);
  canvas.addEventListener('mouseup', end); canvas.addEventListener('mouseleave', end);
  canvas.addEventListener('touchstart', start, {passive: false});
  canvas.addEventListener('touchmove', move, {passive: false});
  canvas.addEventListener('touchend', end);
}
function clearSigCanvas() {
  const canvas = document.getElementById('sig-canvas');
  if (canvas) canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
  if (sigPadState) sigPadState.dirty = false;
}
async function saveSignature(id, who) {
  who = who || 'cliente';
  const o = id ? DB.orders.find(x => x.id === id) : null;
  if (who !== 'padrao' && !o) return;
  const canvas = document.getElementById('sig-canvas');
  if (!canvas || !sigPadState || !sigPadState.dirty)
    return notifyUser(who === 'cliente' ? 'O quadro está vazio — peça para o cliente assinar primeiro.' : 'O quadro está vazio — assine primeiro.');
  const signature = canvas.toDataURL('image/png');
  const name = val('signatureName');
  const now = new Date().toISOString();
  if (who === 'padrao') {
    const st = Object.assign({}, DB.settings, {techSignature: signature, techSignatureName: name || techName(), techSignedAt: now});
    await api('/api/settings', {method: 'POST', body: JSON.stringify(st)});
    sigPadState = null; closeModal();
    await loadAll(); render();
    return notifyUser('Sua assinatura padrão foi salva! ✍️⭐ Já vale para todas as OS.');
  }
  const patch = who === 'tecnico'
    ? {techSignature: signature, techSignatureName: name || techName(), techSignedAt: now}
    : {signature, signatureName: name || clientName(o.clientId), signedAt: now};
  await api('/api/col/orders', {method: 'POST', body: JSON.stringify(Object.assign({}, o, patch))});
  sigPadState = null;
  await loadAll(); render(); orderDetail(id);
  notifyUser(who === 'tecnico' ? 'Sua assinatura foi salva nesta OS! ✍️✅' : 'Assinatura salva na OS! ✍️✅');
}
async function clearSignature(id, who) {
  who = who || 'cliente';
  const o = DB.orders.find(x => x.id === id); if (!o) return;
  const msg = who === 'tecnico'
    ? 'Remover sua assinatura desta OS?' + (techSignatureDefault() ? ' A assinatura padrão volta a valer nela.' : '')
    : 'Apagar a assinatura salva nesta OS?';
  if (!await askConfirm(msg)) return;
  const patch = who === 'tecnico'
    ? {techSignature: '', techSignatureName: '', techSignedAt: ''}
    : {signature: '', signatureName: '', signedAt: ''};
  await api('/api/col/orders', {method: 'POST', body: JSON.stringify(Object.assign({}, o, patch))});
  await loadAll(); render(); orderDetail(id);
}
async function printLabel(id, format) {
  const o = DB.orders.find(x => x.id === id); if (!o) return;
  const url = await ensurePortalToken(id);
  await loadAll();
  const fresh = DB.orders.find(x => x.id === id) || o;
  const qr = 'https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=' + encodeURIComponent(url);
  const equip = [fresh.equipment, fresh.brandModel].filter(Boolean).join(' ');
  if (format === 'a4') {
    doPrint(`<div class="sheet label-a4"><div class="label-box">${companyHead(false, true)}
      <h2>OS #${fresh.id}</h2><p><b>${esc(clientName(fresh.clientId))}</b><br>${esc(equip)}</p>
      <img src="${qr}" width="180" height="180" alt="QR Code da OS #${fresh.id}">
      <p class="small">Escaneie para acompanhar a OS<br>${esc(url)}</p></div></div>`);
  } else {
    doPrint(`<div class="thermal label-thermal"><div class="center">${logoImg(56)}
      <br><b>${esc(brandName())}</b>
      <br><b style="font-size:20px">OS #${fresh.id}</b>
      <br>${esc(clientName(fresh.clientId))}
      <br>${esc(equip)}
      <br><img src="${qr}" width="170" height="170" alt="QR Code da OS #${fresh.id}">
      <br>Escaneie para acompanhar
      <br><span style="font-size:9px;word-break:break-all">${esc(url)}</span></div></div>`);
  }
}

// ---------- Lembretes de manutenção preventiva ----------
// Fluxo do Rivaldo: fez limpeza/troca de pasta térmica (numa OS entregue ou
// lançamento manual) -> o sistema marca o dia e agenda o aviso para 3 meses
// depois (prazo configurável). Perto do vencimento, sininho/painel avisam
// que está chegando a hora de outra preventiva, com WhatsApp para o cliente
// e opção de colocar na agenda do Google (link pré-preenchido ou .ics).
function preventiveMonthsDefault() {
  const m = parseInt(DB.settings && DB.settings.preventiveMonths, 10);
  return m > 0 ? m : 3;
}
function normalizeText(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}
function preventiveServiceNames(o) {
  const names = (o.items || []).map(i => {
    const svc = i.refId ? (DB.services || []).find(x => x.id === i.refId) : null;
    return svc && svc.preventive ? (i.name || svc.name) : i.name;
  }).filter(Boolean);
  return names.filter((name, ix) => {
    const item = (o.items || [])[ix];
    const svc = item && item.refId ? (DB.services || []).find(x => x.id === item.refId) : null;
    if (svc && svc.preventive) return true;
    const n = normalizeText(name);
    return /limpeza|pasta termica|manutencao preventiva|\bpreventiva\b/.test(n);
  });
}
function isPreventiveOrder(o) {
  if (!o) return false;
  if (preventiveServiceNames(o).length) return true;
  // Sem item preventivo lançado, aceita a descrição do serviço realizado.
  const text = normalizeText([o.solution, o.diagnosis].filter(Boolean).join(' '));
  return /limpeza (interna|completa|preventiva)|troca de pasta termica|manutencao preventiva/.test(text);
}
function reminderServiceDate(r) {
  if (!r) return '';
  if (r.serviceDate) return r.serviceDate;
  const o = r.orderId ? (DB.orders || []).find(x => x.id === r.orderId) : null;
  if (o && o.deliveredDate) return o.deliveredDate;
  return r.dueDate ? addMonths(r.dueDate, -(parseInt(r.months, 10) || preventiveMonthsDefault())) : '';
}
async function scheduleReminderForOrder(o, months) {
  const m = Math.max(1, parseInt(months, 10) || preventiveMonthsDefault());
  const base = o.deliveredDate || today();
  const existing = (DB.reminders || []).find(r => r.orderId === o.id && r.status === 'pendente');
  const services = preventiveServiceNames(o);
  const reminder = {
    id: existing ? existing.id : undefined,
    clientId: o.clientId, orderId: o.id, kind: 'preventiva',
    equipment: [o.equipment, o.brandModel].filter(Boolean).join(' '),
    serviceDate: base, dueDate: addMonths(base, m), months: m, status: 'pendente',
    serviceName: services.join(', ') || (existing && existing.serviceName) || 'Limpeza + troca de pasta térmica',
    createdAt: existing ? existing.createdAt : new Date().toISOString(), sentAt: '',
    notes: existing ? (existing.notes || '') : ''
  };
  const saved = await api('/api/col/reminders', {method: 'POST', body: JSON.stringify(reminder)});
  return saved;
}
async function scheduleReminderPrompt(id) {
  const o = DB.orders.find(x => x.id === id); if (!o) return;
  const answer = await askPrompt('Agendar aviso da próxima manutenção preventiva (limpeza + pasta térmica) para daqui a quantos meses?', String(preventiveMonthsDefault()));
  if (answer === null) return;
  const months = parseInt(answer, 10);
  if (!months || months < 1) return notifyUser('Informe um número de meses válido (ex.: 3).');
  const saved = await scheduleReminderForOrder(o, months);
  await loadAll(); render(); orderDetail(id);
  notifyUser(`Aviso agendado: preventiva feita em ${fmtDate(reminderServiceDate(saved))}, próxima em ${fmtDate(saved.dueDate)} (${months} meses). 🔔`);
}
function reminderWhatsText(r) {
  const empresa = brandName();
  const feita = reminderServiceDate(r);
  return `Olá, ${clientName(r.clientId)}! Aqui é da ${empresa}. ${feita ? 'No dia ' + fmtDate(feita) + ' fizemos a manutenção preventiva' : 'Já faz um tempo desde a manutenção preventiva'} no seu equipamento (${r.equipment || 'equipamento'}${r.orderId ? ', OS #' + r.orderId : ''}) e está chegando a hora de fazer outra: limpeza, troca de pasta térmica e revisão geral, para ele continuar rápido e sem esquentar. Quer agendar um horário? Obrigado!`;
}
async function whatsReminder(id) {
  const r = (DB.reminders || []).find(x => x.id === id); if (!r) return;
  const c = DB.clients.find(x => x.id === r.clientId);
  if (!c || !String(c.phone || '').replace(/\D/g, '')) return notifyUser('Este cliente não tem telefone/WhatsApp cadastrado.');
  window.open(whatsLink(c.phone, reminderWhatsText(r)), '_blank');
  await api('/api/col/reminders', {method: 'POST', body: JSON.stringify(Object.assign({}, r, {status: 'enviado', sentAt: new Date().toISOString()}))});
  await loadAll(); render();
}
// Agenda do Google: link com evento pré-preenchido (ele só confere e salva).
// Horário padrão 9h-10h no fuso de São Paulo; dá para mudar lá na agenda.
function reminderEventData(r) {
  const empresa = brandName();
  const feita = reminderServiceDate(r);
  const title = `Manutenção preventiva · ${clientName(r.clientId)}${r.equipment ? ' · ' + r.equipment : ''}`;
  const details = [
    `Está chegando a hora de outra manutenção preventiva (limpeza + troca de pasta térmica).`,
    `Cliente: ${clientName(r.clientId)}`,
    r.equipment ? `Equipamento: ${r.equipment}` : '',
    r.orderId ? `OS de origem: #${r.orderId}` : '',
    feita ? `Preventiva anterior feita em: ${fmtDate(feita)}` : '',
    r.serviceName ? `Serviço anterior: ${r.serviceName}` : '',
    r.notes ? `Observações: ${r.notes}` : '',
    empresa
  ].filter(Boolean).join('\n');
  const day = String(r.dueDate || today()).replace(/-/g, '');
  return {title, details, start: day + 'T090000', end: day + 'T100000'};
}
function googleCalendarReminder(id) {
  const r = (DB.reminders || []).find(x => x.id === id); if (!r) return;
  const ev = reminderEventData(r);
  const url = 'https://calendar.google.com/calendar/render?action=TEMPLATE'
    + '&text=' + encodeURIComponent(ev.title)
    + '&dates=' + ev.start + '/' + ev.end
    + '&ctz=' + encodeURIComponent('America/Sao_Paulo')
    + '&details=' + encodeURIComponent(ev.details);
  window.open(url, '_blank');
}
function icsEscape(s) {
  return String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}
function downloadReminderIcs(id) {
  const r = (DB.reminders || []).find(x => x.id === id); if (!r) return;
  const ev = reminderEventData(r);
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const ics = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Pio-Bancada//Preventiva//PT-BR',
    'BEGIN:VEVENT',
    'UID:preventiva-' + r.id + '-' + String(r.dueDate || today()).replace(/-/g, '') + '@pio-bancada',
    'DTSTAMP:' + stamp,
    'DTSTART;TZID=America/Sao_Paulo:' + ev.start,
    'DTEND;TZID=America/Sao_Paulo:' + ev.end,
    'SUMMARY:' + icsEscape(ev.title),
    'DESCRIPTION:' + icsEscape(ev.details),
    'BEGIN:VALARM', 'TRIGGER:-P1D', 'ACTION:DISPLAY',
    'DESCRIPTION:' + icsEscape('Amanhã: ' + ev.title),
    'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''
  ].join('\r\n');
  const blob = new Blob([ics], {type: 'text/calendar;charset=utf-8'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'preventiva-' + clientName(r.clientId).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-') + '-' + (r.dueDate || today()) + '.ics';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
async function setReminderStatus(id, status) {
  const r = (DB.reminders || []).find(x => x.id === id); if (!r) return;
  await api('/api/col/reminders', {method: 'POST', body: JSON.stringify(Object.assign({}, r, {status}))});
  await loadAll(); render();
}
function reminderDueChanged() {
  const serviceDate = val('serviceDate') || today();
  const months = Math.max(1, parseInt(val('months'), 10) || preventiveMonthsDefault());
  const due = document.getElementById('f-dueDate');
  if (due) due.value = addMonths(serviceDate, months);
  const hint = document.getElementById('reminder-due-hint');
  if (hint) hint.textContent = `Preventiva feita em ${fmtDate(serviceDate)} → próximo aviso em ${fmtDate(addMonths(serviceDate, months))} (${months} meses).`;
}
function reminderForm(id, prefill) {
  const r = id ? (DB.reminders || []).find(x => x.id === id) : Object.assign({}, prefill || {});
  const serviceDate = reminderServiceDate(r) || today();
  const months = parseInt(r.months, 10) || preventiveMonthsDefault();
  modal(`<h2>${id ? 'Editar aviso de preventiva' : 'Novo aviso de preventiva'}</h2>
  <p class="muted small">Marque o dia em que a limpeza/troca de pasta térmica foi feita. O sistema agenda o aviso da próxima preventiva para <b>${preventiveMonthsDefault()} meses</b> depois (prazo configurável abaixo e em Configurações).</p>
  <div class="form-grid">
    <div><label>Cliente</label><select id="f-clientId">${DB.clients.map(c => `<option value="${c.id}" ${c.id === r.clientId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>
    ${field('equipment', 'Equipamento', r.equipment)}
    ${field('serviceDate', 'Preventiva feita em', serviceDate, 'date', 'onchange="reminderDueChanged()"')}
    ${field('months', 'Avisar de novo em (meses)', months, 'number', 'min="1" onchange="reminderDueChanged()"')}
    ${field('dueDate', 'Data do aviso da próxima preventiva', r.dueDate || addMonths(serviceDate, months), 'date')}
    <div><label>Situação</label><select id="f-status">${[['pendente', 'Pendente'], ['enviado', 'Mensagem enviada'], ['concluido', 'Concluído']].map(([v, l]) => `<option value="${v}" ${v === (r.status || 'pendente') ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
  </div>
  <p class="muted small" id="reminder-due-hint">Preventiva feita em ${fmtDate(serviceDate)} → próximo aviso em ${fmtDate(r.dueDate || addMonths(serviceDate, months))} (${months} meses).</p>
  <label>Observações</label><textarea id="f-notes" rows="2">${esc(r.notes || '')}</textarea>
  <p class="rowflex" style="flex-wrap:wrap;margin-top:16px">
    <button class="btn big" onclick="saveReminder(${id || 0})">Salvar aviso</button>
    ${id ? `<button class="btn" onclick="googleCalendarReminder(${id})">${icon('calendar',18)}<span>Adicionar ao Google Agenda</span></button>
    <button class="btn ghost" onclick="downloadReminderIcs(${id})">${icon('download',18)}<span>Baixar .ics</span></button>
    <button class="btn danger" onclick="delCol('reminders',${id})">Excluir</button>` : ''}
    <button class="btn ghost" onclick="closeModal()">Cancelar</button></p>`);
}
async function saveReminder(id) {
  const old = id ? (DB.reminders || []).find(x => x.id === id) : {};
  const serviceDate = val('serviceDate') || today();
  const months = Math.max(1, parseInt(val('months'), 10) || preventiveMonthsDefault());
  await api('/api/col/reminders', {method: 'POST', body: JSON.stringify(Object.assign({}, old, {
    id: id || undefined, clientId: +val('clientId'), equipment: val('equipment'), kind: 'preventiva',
    serviceDate, months, dueDate: val('dueDate') || addMonths(serviceDate, months),
    status: val('status'), notes: val('notes'),
    serviceName: old.serviceName || 'Limpeza + troca de pasta térmica',
    orderId: old.orderId || null,
    createdAt: old.createdAt || new Date().toISOString()}))});
  closeModal(); await loadAll(); finishAttachReturn();
}
function viewLembretes() {
  const hoje = today();
  const list = (DB.reminders || []).slice().sort((a, b) =>
    (a.status === 'pendente' ? 0 : 1) - (b.status === 'pendente' ? 0 : 1) ||
    String(a.dueDate || '').localeCompare(String(b.dueDate || '')));
  const proximos = list.filter(r => preventiveDueState(r, hoje).upcoming);
  $('#page').innerHTML = `<div class="card"><div class="rowflex" style="flex-wrap:wrap;justify-content:space-between">
    <span><b>${proximos.length} preventiva(s) chegando a hora</b> <span class="muted small">(vencendo nos próximos ${PREVENTIVE_ALERT_DAYS} dias ou já vencida)</span><br>
    <span class="muted small">Ao entregar uma OS de <b>limpeza/troca de pasta térmica</b>, o sistema marca o dia e agenda o aviso sozinho para <b>${preventiveMonthsDefault()} meses</b> depois. Também dá para lançar manualmente. Prazo configurável em Configurações.</span></span>
    <button class="btn" onclick="reminderForm()">＋ Lançar preventiva</button></div></div>
  <div class="card">${list.length ? `<div style="overflow:auto"><table><tr><th>Cliente</th><th>Equipamento</th><th>Feita em</th><th>Próxima preventiva</th><th>Situação</th><th></th></tr>
    ${list.map(r => { const st = preventiveDueState(r, hoje); return `<tr class="clickable-row" title="Editar aviso" onclick="reminderForm(${r.id})">
      <td><b>${esc(clientName(r.clientId))}</b>${r.orderId ? '<br><span class="small muted">OS #' + r.orderId + '</span>' : ''}</td>
      <td>${esc(r.equipment || '—')}${r.serviceName ? '<br><span class="small muted">' + esc(r.serviceName) + '</span>' : ''}</td>
      <td>${fmtDate(reminderServiceDate(r))}</td>
      <td>${fmtDate(r.dueDate)}<br>${r.status === 'pendente' ? `<span class="badge ${st.days < 0 ? 'bad' : st.upcoming ? 'warn' : ''}">${esc(st.label)}</span>` : ''}</td>
      <td>${r.status === 'pendente' ? '<span class="badge warn">pendente</span>' : r.status === 'enviado' ? '<span class="badge ok">mensagem enviada</span>' : '<span class="badge">concluído</span>'}</td>
      <td><div class="rowflex" style="flex-wrap:wrap">
        <button class="btn small btn-whats" onclick="event.stopPropagation();whatsReminder(${r.id})">${icon('whatsapp',18)}<span>WhatsApp</span></button>
        <button class="btn small" onclick="event.stopPropagation();googleCalendarReminder(${r.id})">${icon('calendar',18)}<span>Google Agenda</span></button>
        <button class="btn small ghost" onclick="event.stopPropagation();downloadReminderIcs(${r.id})">${icon('download',18)}<span>.ics</span></button>
        ${r.orderId ? `<button class="btn small ghost" onclick="event.stopPropagation();orderDetail(${r.orderId})">Ver OS</button>` : ''}
        ${r.status === 'pendente' ? `<button class="btn small ghost" onclick="event.stopPropagation();setReminderStatus(${r.id},'concluido')">✓ Concluir</button>` : ''}
        <button class="btn small ghost btn-open" aria-label="Editar lembrete" title="Editar lembrete" onclick="event.stopPropagation();reminderForm(${r.id})">${icon('edit',17)}<span>Editar</span></button>
      </div></td></tr>`; }).join('')}</table></div>`
    : '<p class="muted">Nenhum aviso ainda. Eles nascem sozinhos quando uma OS de limpeza/pasta térmica é entregue, ou lance um pelo botão acima.</p>'}</div>`;
}

// ---------- Agenda de visitas ----------
function visitRouteLink(v) {
  const c = DB.clients.find(x => x.id === v.clientId) || {};
  const dest = v.address || c.address || '';
  return dest ? 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(dest) : '';
}
function visitForm(id) {
  const v = id ? (DB.visits || []).find(x => x.id === id) : {date: today(), time: '', status: 'agendada'};
  modal(`<h2>${id ? 'Editar visita' : 'Nova visita'}</h2>
  <div class="form-grid">
    <div><label>Cliente</label><select id="f-clientId" onchange="visitClientChanged()">${DB.clients.map(c => `<option value="${c.id}" ${c.id === v.clientId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>
    ${field('date', 'Data', v.date, 'date')}${field('time', 'Hora', v.time, 'time')}
    ${field('address', 'Endereço da visita', v.address)}
    <div><label>OS vinculada (opcional)</label><select id="f-orderId"><option value="">Nenhuma</option>
      ${DB.orders.slice().sort((a, b) => b.id - a.id).map(o => `<option value="${o.id}" ${o.id === v.orderId ? 'selected' : ''}>OS #${o.id} · ${esc(clientName(o.clientId))} · ${esc(o.equipment || '')}</option>`).join('')}</select></div>
    <div><label>Situação</label><select id="f-status">${[['agendada', 'Agendada'], ['concluida', 'Concluída'], ['cancelada', 'Cancelada']].map(([val2, l]) => `<option value="${val2}" ${val2 === v.status ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
  </div>
  <label>Observações</label><textarea id="f-notes" rows="3">${esc(v.notes || '')}</textarea>
  <p class="rowflex" style="flex-wrap:wrap;margin-top:16px">
    <button class="btn big" onclick="saveVisit(${id || 0})">Salvar visita</button>
    ${id ? `<button class="btn danger" onclick="delCol('visits',${id})">Excluir</button>` : ''}
    <button class="btn ghost" onclick="closeModal()">Cancelar</button></p>`);
  if (!id) visitClientChanged();
}
function visitClientChanged() {
  const c = DB.clients.find(x => x.id === +val('clientId'));
  const addr = document.getElementById('f-address');
  if (c && addr && !addr.value.trim() && c.address) addr.value = c.address;
}
async function saveVisit(id) {
  if (!val('date')) return notifyUser('Informe a data da visita.');
  const old = id ? (DB.visits || []).find(x => x.id === id) : {};
  await api('/api/col/visits', {method: 'POST', body: JSON.stringify(Object.assign({}, old, {
    id: id || undefined, clientId: +val('clientId'), date: val('date'), time: val('time'),
    address: val('address'), orderId: +val('orderId') || null, status: val('status'), notes: val('notes')}))});
  closeModal(); await loadAll(); render();
}
async function setVisitStatus(id, status) {
  const v = (DB.visits || []).find(x => x.id === id); if (!v) return;
  await api('/api/col/visits', {method: 'POST', body: JSON.stringify(Object.assign({}, v, {status}))});
  await loadAll(); render();
}
function whatsVisit(id) {
  const v = (DB.visits || []).find(x => x.id === id); if (!v) return;
  const c = DB.clients.find(x => x.id === v.clientId);
  if (!c || !String(c.phone || '').replace(/\D/g, '')) return notifyUser('Este cliente não tem telefone/WhatsApp cadastrado.');
  const empresa = brandName();
  const text = `Olá, ${c.name}! Aqui é da ${empresa}. Confirmando nossa visita ${v.date === today() ? 'hoje' : 'no dia ' + fmtDate(v.date)}${v.time ? ' às ' + v.time : ''}${v.address ? ' em ' + v.address : ''}. Qualquer imprevisto, é só chamar. Obrigado!`;
  window.open(whatsLink(c.phone, text), '_blank');
}
function visitRow(v) {
  const route = visitRouteLink(v);
  return `<div class="os-row clickable" title="Editar visita" onclick="visitForm(${v.id})">
    <span class="badge ${v.status === 'concluida' ? 'ok' : v.status === 'cancelada' ? 'bad' : 'warn'}">${v.status === 'concluida' ? 'Concluída' : v.status === 'cancelada' ? 'Cancelada' : 'Agendada'}</span>
    <span class="os-row-main"><b>${fmtDate(v.date)}${v.time ? ' às ' + esc(v.time) : ''} · ${esc(clientName(v.clientId))}</b>
    <small>${esc(v.address || 'Sem endereço')}${v.orderId ? ' · OS #' + v.orderId : ''}${v.notes ? ' · ' + esc(v.notes) : ''}</small></span>
    <span class="rowflex" style="flex-wrap:wrap">
      ${route ? `<a class="btn small" style="text-decoration:none" href="${route}" target="_blank" rel="noopener" onclick="event.stopPropagation()">${icon('pin',18)}<span>Rota</span></a>` : ''}
      <button class="btn small btn-whats" onclick="event.stopPropagation();whatsVisit(${v.id})">${icon('whatsapp',18)}<span>WhatsApp</span></button>
      <button class="btn small ghost" onclick="event.stopPropagation();googleCalendarVisit(${v.id})">${icon('calendar',18)}<span>Google Agenda</span></button>
      ${v.status === 'agendada' ? `<button class="btn small" onclick="event.stopPropagation();setVisitStatus(${v.id},'concluida')">✓ Concluir</button>` : ''}
      <button class="btn small ghost btn-open" aria-label="Editar visita" title="Editar visita" onclick="event.stopPropagation();visitForm(${v.id})">${icon('edit',17)}<span>Editar</span></button>
    </span></div>`;
}
function viewAgenda() {
  const hoje = today();
  const sorted = (DB.visits || []).slice().sort((a, b) =>
    String(a.date + ' ' + (a.time || '')).localeCompare(String(b.date + ' ' + (b.time || ''))));
  const deHoje = sorted.filter(v => v.date === hoje && v.status === 'agendada');
  const proximas = sorted.filter(v => v.date > hoje && v.status === 'agendada');
  const outras = sorted.filter(v => !(v.status === 'agendada' && v.date >= hoje)).reverse();
  $('#page').innerHTML = `<div class="card"><div class="rowflex" style="flex-wrap:wrap;justify-content:space-between">
    <span><b>${deHoje.length} visita(s) hoje</b> · ${proximas.length} próxima(s)</span>
    <button class="btn" onclick="visitForm()">＋ Nova visita</button></div></div>
  <div class="card"><h3>📍 Visitas de hoje (${fmtDate(hoje)})</h3>
    ${deHoje.length ? deHoje.map(visitRow).join('') : '<p class="muted">Nenhuma visita agendada para hoje.</p>'}</div>
  <div class="card"><h3>📅 Próximas visitas</h3>
    ${proximas.length ? proximas.map(visitRow).join('') : '<p class="muted">Nenhuma visita futura agendada.</p>'}</div>
  ${outras.length ? `<div class="card"><h3>Histórico</h3>${outras.slice(0, 30).map(visitRow).join('')}</div>` : ''}`;
}

// ---------- Telegram (grupo de BIOS/boardview) ----------
// Login oficial do Telegram por QR Code, dentro do programa (nuvem e local).
// A sessão fica só no servidor/PC dele; aqui só aparece o QR e o status.
let tgDialogsCache = null;
let tgSearch = '';
let tgOpenDialog = null;
const TG_ICON = '<span style="display:inline-flex;width:44px;height:44px;border-radius:50%;background:linear-gradient(135deg,#37aee2,#1e96c8);align-items:center;justify-content:center;vertical-align:middle;margin-right:10px"><svg width="24" height="24" viewBox="0 0 24 24" fill="#fff"><path d="M21.9 4.4 18.8 19c-.2 1-.8 1.3-1.7.8l-4.6-3.4-2.2 2.1c-.3.3-.5.5-1 .5l.4-4.7L18 6.6c.4-.3-.1-.5-.6-.2L6.9 13 2.4 11.6c-1-.3-1-1 .2-1.4l17.6-6.8c.8-.3 1.5.2 1.7 1z"/></svg></span>';
let tgPollTimer = null;
function tgState() { return DB.telegram || {configuredApi: false, connected: false, login: {state: 'idle'}}; }
function viewTelegram() {
  const t = tgState();
  const login = t.login || {};
  const user = t.user || {};
  const userLabel = [user.firstName, user.lastName].filter(Boolean).join(' ') || (user.username ? '@' + user.username : '');
  $('#page').innerHTML = `
  <div class="card">
    <div class="rowflex" style="flex-wrap:wrap;justify-content:space-between">
      <span>${TG_ICON}<b>Telegram — suas conversas, BIOS e boardviews</b><br>
      <span class="muted small">Conecte sua conta do Telegram aqui dentro do programa, pelo QR Code oficial. Depois você acessa todas as suas conversas — grupos, canais e contatos — abre a conversa e o sistema baixa os arquivos de BIOS/boardview direto para os bancos, organizados pelo nome do arquivo/modelo. <b>Nada é baixado sem você escolher o grupo e confirmar.</b></span></span>
      <span class="badge ${t.connected ? '' : 'warn'}">${t.connected ? '✅ Conectado' + (userLabel ? ' · ' + esc(userLabel) : '') : '⚠️ Desconectado'}</span>
    </div>
    <p class="muted small">🔒 Sua sessão do Telegram fica guardada <b>só neste ${DB.local ? 'computador' : 'servidor'}</b> — não vai para o backup, não aparece na tela e ninguém precisa da sua senha ou código no chat. O QR Code é desenhado aqui dentro do sistema.</p>
  </div>
  <div class="card" id="tg-login-card"><h3>🔐 Conectar pelo QR Code</h3>
    ${t.connected ? `<p>✅ <b>Telegram conectado</b>${userLabel ? ' como <b>' + esc(userLabel) + '</b>' : ''}${user.username ? ' (@' + esc(user.username) + ')' : ''}.</p>
      <p class="rowflex" style="flex-wrap:wrap"><button class="btn" onclick="loadTelegramDialogs()">📋 Ver todas as minhas conversas</button>
      <button class="btn ghost" onclick="disconnectTelegram(false)">Desconectar</button>
      </p>`
    : login.state === 'waiting' && login.qrSvg ? `<div class="center">
        <p><b>Aponte a câmera do Telegram para este QR Code:</b></p>
        <div style="display:inline-block;background:#fff;padding:10px;border-radius:12px">${login.qrSvg}</div>
        <p class="muted small">No celular: Telegram → Configurações → Dispositivos → <b>Conectar dispositivo</b> e aponte para o QR.<br>
        O código renova sozinho a cada 30 segundos. Não compartilhe este QR com ninguém.</p>
        <p><button class="btn ghost" onclick="cancelTelegramLogin()">Cancelar</button></p></div>`
    : login.state === 'password' || login.needsPassword ? `<p>🔐 Sua conta tem <b>verificação em duas etapas</b>. Digite essa senha aqui dentro do programa (nunca no chat):</p>
        ${login.passwordHint ? '<p class="muted small">Dica da senha: ' + esc(login.passwordHint) + '</p>' : ''}
        <div class="form-grid"><div><label>Senha de verificação em duas etapas</label>
        <input id="f-tgPassword" type="password" autocomplete="off" placeholder="Sua senha do Telegram"></div></div>
        <p class="rowflex"><button class="btn big" onclick="sendTelegramPassword()">Confirmar senha</button>
        <button class="btn ghost" onclick="cancelTelegramLogin()">Cancelar</button></p>`
    : `<p>Toque no botão e escaneie o QR Code com o Telegram do celular — igual conectar o Telegram Web. <b>Sem cadastro, só QR Code.</b></p>
       ${login.error ? '<div class="ia-warn">⚠️ ' + esc(login.error) + '</div>' : ''}
       <p><button class="btn big" onclick="startTelegramLogin()">✈️ Conectar Telegram (QR Code)</button></p>`}
    <div id="tg-login-result"></div>
  </div>
  <div class="card" id="tg-groups-card"><h3>💬 Minhas conversas do Telegram</h3>
    <div id="tg-groups">${tgDialogsCache ? telegramDialogsHtml() : '<p class="muted">Depois de conectado, toque em <b>Ver todas as minhas conversas</b>, busque e abra a conversa para ver mensagens e arquivos. Os arquivos entram no Banco de BIOS e no Banco de Boardviews, sem duplicar os que já existem.</p>'}</div>
    ${t.download && t.download.last ? '<p class="muted small">Último download: ' + esc(JSON.stringify(t.download.last).slice(0, 300)) + '</p>' : ''}
  </div>`;
  clearInterval(tgPollTimer);
  if (!t.connected && (login.state === 'waiting' || login.state === 'password')) {
    tgPollTimer = setInterval(pollTelegramStatus, 3000);
  }
}
function telegramDialogsHtml() {
  if (!tgDialogsCache || !tgDialogsCache.length) return '<p class="muted">Nenhuma conversa encontrada nesta conta.</p>';
  const q = tgSearch.toLowerCase();
  const list = tgDialogsCache.filter(d => !q || (d.title + ' ' + (d.username || '') + ' ' + d.type).toLowerCase().includes(q));
  return `<p><input id="f-tgSearch" placeholder="🔎 Buscar conversa, grupo, canal ou contato…" value="${esc(tgSearch)}" oninput="tgSearch=this.value;render();const i=document.getElementById('f-tgSearch');i.focus();i.setSelectionRange(i.value.length,i.value.length)"></p>
  <p class="muted small">${list.length} conversa(s). Toque em <b>Abrir</b> para ver mensagens e arquivos, ou baixe BIOS/boardviews da conversa inteira.</p>
  <div style="overflow:auto"><table><tr><th>Conversa</th><th>Tipo</th><th></th></tr>
  ${list.map(d => `<tr><td><b>${esc(d.title)}</b>${d.unread ? ' <span class="badge warn">' + d.unread + '</span>' : ''}${d.username ? '<br><span class="small muted">@' + esc(d.username) + '</span>' : ''}${d.lastMessage ? '<br><span class="small muted">' + esc(d.lastMessage) + '</span>' : ''}</td>
    <td>${d.type === 'canal' ? '📢 Canal' : d.type === 'grupo' ? '👥 Grupo' : '👤 Contato'}</td>
    <td><div class="rowflex" style="flex-wrap:wrap">
      <button class="btn small" onclick="openTelegramDialog('${esc(d.id)}','${esc(d.title)}')">💬 Abrir</button>
      <button class="btn small ghost" onclick="downloadTelegramDialog('${esc(d.id)}','bios','${esc(d.title)}')">💾 BIOS</button>
      <button class="btn small ghost" onclick="downloadTelegramDialog('${esc(d.id)}','boardviews','${esc(d.title)}')">🧩 Boardviews</button>
    </div></td></tr>`).join('')}</table></div>
  <div id="tg-download-result"></div>
  ${tgOpenDialog ? telegramMessagesHtml() : ''}`;
}
function telegramMessagesHtml() {
  const o = tgOpenDialog;
  return `<div class="card" id="tg-messages-card"><h3>💬 ${esc(o.title)}</h3>
  ${o.loading ? '<p class="muted">Carregando mensagens…</p>' : (o.messages || []).map(m => `<div style="padding:8px 0;border-bottom:1px solid #e5e7eb">
    <div class="small muted">${m.date ? new Date(m.date).toLocaleString('pt-BR') : ''}${m.out ? ' · você' : ''}</div>
    ${m.text ? '<div>' + esc(m.text) + '</div>' : ''}
    ${m.file ? `<div class="rowflex" style="flex-wrap:wrap;margin-top:4px"><span>📎 <b>${esc(m.file.fileName)}</b> <span class="muted small">${(m.file.sizeBytes/1024/1024).toLocaleString('pt-BR',{maximumFractionDigits:2})} MB</span></span>
      ${m.file.kind ? `<button class="btn small" onclick="downloadTelegramMessage('${esc(o.id)}',${m.id})">${m.file.kind === 'bios' ? '💾 Baixar para Banco de BIOS' : '🧩 Baixar para Boardviews'}</button>` : ''}</div>` : ''}
  </div>`).join('') || '<p class="muted">Sem mensagens.</p>'}
  </div>`;
}
async function openTelegramDialog(dialogId, title) {
  tgOpenDialog = { id: dialogId, title, loading: true, messages: [] };
  render(); scrollToId('tg-messages-card');
  try {
    const r = await api('/api/telegram/messages?dialogId=' + encodeURIComponent(dialogId) + '&limit=100');
    tgOpenDialog = { id: dialogId, title: r.dialog.title || title, loading: false, messages: r.messages || [] };
  } catch (e) { tgOpenDialog = { id: dialogId, title, loading: false, messages: [] }; notifyUser(e.message); }
  render(); scrollToId('tg-messages-card');
}
async function downloadTelegramMessage(dialogId, messageId) {
  try {
    const r = await api('/api/telegram/download-message', {method: 'POST', body: JSON.stringify({dialogId, messageId})});
    await loadAll(); render();
    notifyUser(r.result.duplicate ? 'Esse arquivo já estava no banco (repetido, pulado).' : '✅ Baixado para o ' + (r.result.kind === 'bios' ? 'Banco de BIOS' : 'Banco de Boardviews') + ': ' + r.result.fileName);
  } catch (e) { notifyUser(e.message); }
}
async function refreshTelegram() {
  const r = await api('/api/telegram/status');
  DB.telegram = r.telegram;
  if (page === 'telegram') render();
}
async function pollTelegramStatus() {
  if (page !== 'telegram') { clearInterval(tgPollTimer); return; }
  try {
    const before = JSON.stringify((DB.telegram || {}).login || {}) + String(!!(DB.telegram || {}).connected);
    const r = await api('/api/telegram/status');
    DB.telegram = r.telegram;
    const after = JSON.stringify(r.telegram.login || {}) + String(!!r.telegram.connected);
    if (before !== after) render();
  } catch (e) {}
}
async function startTelegramLogin() {
  try {
    const r = await api('/api/telegram/login/start', {method: 'POST', body: '{}'});
    DB.telegram = r.telegram;
    render();
    // O QR chega em seguida: busca o status algumas vezes até aparecer.
    for (let i = 0; i < 10 && page === 'telegram' && !DB.telegram.connected && !(DB.telegram.login || {}).qrSvg && !(DB.telegram.login || {}).needsPassword; i++) {
      await new Promise(res => setTimeout(res, 1500));
      await refreshTelegram();
    }
  } catch (e) { notifyUser(e.message); refreshTelegram().catch(() => {}); }
}
async function sendTelegramPassword() {
  try {
    const r = await api('/api/telegram/login/password', {method: 'POST', body: JSON.stringify({password: val('tgPassword')})});
    DB.telegram = r.telegram;
    render();
  } catch (e) { notifyUser(e.message); }
}
async function cancelTelegramLogin() {
  try { const r = await api('/api/telegram/login/cancel', {method: 'POST', body: '{}'}); DB.telegram = r.telegram; render(); }
  catch (e) { notifyUser(e.message); }
}
async function disconnectTelegram(clearApi) {
  if (!await askConfirm('Desconectar o Telegram deste programa?')) return;
  try {
    const r = await api('/api/telegram/disconnect', {method: 'POST', body: JSON.stringify({clearApi: !!clearApi})});
    DB.telegram = r.telegram;
    tgDialogsCache = null;
    render();
  } catch (e) { notifyUser(e.message); }
}
async function loadTelegramDialogs() {
  const box = $('#tg-groups');
  if (box) box.innerHTML = '<p class="muted">Carregando seus grupos e canais…</p>';
  try {
    const r = await api('/api/telegram/dialogs');
    tgDialogsCache = r.dialogs || [];
    render();
    scrollToId('tg-groups-card');
  } catch (e) { if (box) box.innerHTML = '<div class="ia-warn">⚠️ ' + esc(e.message) + '</div>'; }
}
async function downloadTelegramDialog(dialogId, kind, title) {
  const label = kind === 'bios' ? 'as BIOS' : kind === 'boardviews' ? 'os boardviews' : 'BIOS e boardviews';
  if (!await askConfirm('Baixar ' + label + ' do grupo/canal "' + title + '" para os bancos do sistema?\n\nArquivos repetidos são pulados. Pode demorar conforme a quantidade.')) return;
  const box = $('#tg-download-result');
  if (box) box.innerHTML = '<p class="muted">⬇️ Baixando do Telegram… não feche esta tela.</p>';
  try {
    const r = await api('/api/telegram/download', {method: 'POST', body: JSON.stringify({dialogId, kind, limit: 100, confirm: true})});
    const rep = r.report || {};
    await loadAll();
    render();
    notifyUser('Download concluído de "' + (rep.dialog || title) + '":\n💾 ' + (rep.bios || 0) + ' BIOS nova(s)\n🧩 ' + (rep.boardviews || 0) + ' boardview(s) novo(s)\n⏭️ ' + (rep.skippedDuplicate || 0) + ' repetido(s) pulado(s)\n⚠️ ' + (rep.errors || 0) + ' erro(s)');
  } catch (e) { if (box) box.innerHTML = '<div class="ia-warn">⚠️ ' + esc(e.message) + '</div>'; else notifyUser(e.message); }
}

// ---------- Banco de BIOS + gravador CH341A ----------
let biosSearch = '';
function shortFileName(name){ const s=String(name||''); return s.length>44 ? s.slice(0,41)+'…' : s; }
function biosSize(b) {
  if (b.sizeBytes) return (b.sizeBytes / 1024 / 1024).toLocaleString('pt-BR', {maximumFractionDigits: 2}) + ' MB (' + b.sizeBytes.toLocaleString('pt-BR') + ' bytes)';
  return b.sizeLabel || '—';
}
function biosTitle(b) {
  return [b.brand, b.model].filter(Boolean).join(' ') || b.motherboard || ('BIOS #' + b.id);
}
async function openProgrammer(id) {
  // Programa local do PC: abre o AsProgrammer (CH341A) e a pasta com o arquivo
  // selecionado — o AsProgrammer não recebe arquivo por linha de comando, então
  // no programa é Arquivo > Abrir e escolher o .bin/.rom já selecionado.
  if (!window.landimOpenProgrammer) return notifyUser('O gravador CH341A abre no programa local do PC (Windows). Aqui na web, baixe o arquivo e grave no computador com o CH341A plugado.');
  try {
    let filePath = '';
    if (id) { const r = await api('/api/bios/path?id=' + id); filePath = r.path || ''; }
    window.landimOpenProgrammer(filePath);
    notifyUser('Abrindo o gravador CH341A (AsProgrammer)…\n\n1. Confira o jumper do CH341A em 1-2 (programação) e a tensão do chip (a maioria das BIOS é 3,3V — confira antes!).\n2. No AsProgrammer: Hardware > CH341a, detecte/selecione o chip.\n3. Arquivo > Abrir e escolha o arquivo da BIOS (a pasta abriu com ele selecionado).\n4. Antes de gravar, leia e salve o backup do chip original.\n5. Gravar: desproteger > apagar > programar > verificar.');
  } catch (e) { notifyUser(e.message); }
}
function openCh341Driver() {
  if (!window.landimOpenDriver) return notifyUser('O instalador do driver abre no programa local do PC (Windows).');
  window.landimOpenDriver();
  notifyUser('Abrindo o instalador do driver CH341A (WCH)…\n\nClique em INSTALL e aguarde a confirmação. Se o Windows pedir permissão, aceite. Depois plugue o CH341A e abra o gravador.');
}
let biosBrand = '';
function setBiosBrand(b){ biosBrand = b; biosLimit=60; render(); }
function clearBiosFilters(){ biosSearch=''; biosBrand=''; biosLimit=60; render(); }
let biosLimit=60;
function viewBios() {
  const all = DB.bios || [];
  const brandOf = b => String(b.brand || '').trim() || 'Sem marca';
  const counts = {};
  all.forEach(b => { counts[brandOf(b)] = (counts[brandOf(b)] || 0) + 1; });
  const brands = Object.keys(counts).sort((a,b) => counts[b]-counts[a] || a.localeCompare(b,'pt-BR'));
  const q = biosSearch.trim().toLowerCase();
  const list = all.filter(b => (!biosBrand || brandOf(b) === biosBrand) && (!q || [b.brand, b.model, b.motherboard, b.version, b.chip, b.fileName, b.notes, b.sourceUrl]
    .some(v => String(v || '').toLowerCase().includes(q))))
    .slice().sort((a, b) => biosTitle(a).localeCompare(biosTitle(b), 'pt-BR'));
  const local = !!DB.local;
  const comArquivo = all.filter(b => b.fileName).length;
  $('#page').innerHTML = `
  <section class="bv-hero bv-hero-bios">
    <div class="bv-hero-main">
      <span class="bv-hero-kicker">💾 TOTAL DE ARQUIVOS</span>
      <div class="bv-hero-num"><b>${all.length}</b><span>BIOS guardada(s)</span></div>
      <p>Prontas para baixar e regravar com o CH341A, sem caçar na internet de novo.</p>
      <div class="bv-hero-chips">
        <button type="button" onclick="clearBiosFilters()" title="Mostrar todas">✓ ${comArquivo} com arquivo</button>
        <button type="button" onclick="clearBiosFilters()" title="Mostrar todas as marcas">${brands.length} marca(s)</button>
      </div>
    </div>
    <div class="bv-hero-chip" aria-hidden="true"><span>BIOS</span><small>SPI FLASH</small></div>
  </section>
  <div class="bv-search"><span aria-hidden="true">🔎</span><input id="bios-search" type="search" placeholder="Buscar por marca, modelo, placa-mãe, chip (ex.: 25Q64)…" value="${esc(biosSearch)}" oninput="biosSearch=this.value;biosLimit=60;debounceRender('bios-search',render)">${biosSearch ? '<button type="button" class="bv-clear" onclick="biosSearch=\'\';render()" aria-label="Limpar busca">✕</button>' : ''}</div>
  <div class="bv-pills" role="tablist" aria-label="Filtrar por marca">
    <button type="button" class="bv-pill ${!biosBrand ? 'active' : ''}" onclick="setBiosBrand('')">▦ Todas <em>${all.length}</em></button>
    ${brands.map(br => `<button type="button" class="bv-pill ${biosBrand === br ? 'active' : ''}" onclick="setBiosBrand('${esc(br).replace(/'/g, "\\'")}')">${esc(br)} <em>${counts[br]}</em></button>`).join('')}
  </div>
  <div class="bv-actions">
    <button type="button" class="bv-action" onclick="biosForm()"><span class="bv-action-ic blue">＋</span><b>Nova BIOS</b><small>Adicionar arquivo</small></button>
    <button type="button" class="bv-action" onclick="importBiosCatalogUrl()"><span class="bv-action-ic green">📥</span><b>Importar catálogo</b><small>Catálogo oficial</small></button>
    <button type="button" class="bv-action" onclick="openProgrammer(0)"><span class="bv-action-ic dark">🔌</span><b>Abrir gravador</b><small>CH341A</small></button>
  </div>
  ${local ? '<button type="button" class="bv-driver" onclick="openCh341Driver()">Instalar driver CH341A</button>' : ''}
  ${missingModelPhotosBtn('bios')}
  <div class="bv-alert" role="note"><span aria-hidden="true">⚠️</span><p><b>Aviso de segurança:</b> confira o modelo exato e a revisão da placa, o jumper do CH341A em <b>1-2</b> e a <b>tensão do chip</b> antes de gravar. Sempre leia e salve o <b>backup do chip original</b> primeiro.${local ? ' O botão do gravador abre o AsProgrammer e a pasta do arquivo.' : ' A gravação é feita no PC; aqui você baixa o arquivo.'}</p></div>
  <div class="bv-list-head"><h2>${biosBrand || q ? 'BIOS encontradas' : 'BIOS do banco'}</h2><span>${list.length} neste filtro${biosBrand || q ? ' · <button type="button" class="bv-link" onclick="clearBiosFilters()">✕ Limpar filtro</button>' : ''}</span></div>${list.length>biosLimit?`<p style="text-align:center"><button type="button" class="btn big" onclick="biosLimit+=120;render()">Mostrar mais (${Math.min(biosLimit,list.length)} de ${list.length})</button></p>`:''}
  ${list.length ? `<div class="bv-grid">${list.slice(0,biosLimit).map(b => `<article class="bv-card bv-card-compact">
      <div class="bv-card-main">
        <div class="bv-thumb">${modelPhotoHtml('bios', b)}</div>
        <div class="bv-card-info">
          <div class="bv-card-top"><span class="bv-brand">${esc(brandOf(b))}</span>${b.version ? `<span class="bv-ver">v${esc(String(b.version).replace(/^v/i,''))}</span>` : ''}<button type="button" class="bv-icon-btn danger" title="Excluir BIOS" aria-label="Excluir BIOS" onclick="delCol('bios',${b.id})">🗑️</button></div>
          <h3>${esc(biosTitle(b))}</h3>
          <p class="bv-meta">${b.motherboard ? 'Placa-mãe: <b>' + esc(b.motherboard) + '</b><br>' : ''}${b.chip ? 'Chip: <b>' + esc(b.chip) + '</b><br>' : ''}${b.fileName ? '<span class="badge ok">✓ com arquivo</span><br>📄 ' + esc(shortFileName(b.fileName)) + ' · <span>' + esc(biosSize(b)) + '</span>' : '<span class="badge warn">sem arquivo</span>'}${b.orderId ? '<br>OS #' + b.orderId : ''}</p>
        </div>
      </div>
      <div class="bv-card-btns">
        ${b.fileName ? `<a class="bv-btn primary" href="/api/bios/file?id=${b.id}">${icon('download',18)}<span>Baixar</span></a>
        <button type="button" class="bv-btn" onclick="openProgrammer(${b.id})">${icon('plug',18)}<span>Gravar</span></button>` : ''}
        <button type="button" class="bv-btn" onclick="searchModelPhoto('bios',${b.id})">📷 ${hasModelPhoto(b) ? 'Trocar foto' : 'Buscar foto'}</button>
        <button type="button" class="bv-btn" onclick="biosForm(${b.id})">Detalhes ›</button>
        ${b.sourceUrl ? `<a class="bv-btn" target="_blank" rel="noopener" href="${esc(b.sourceUrl)}">${icon('globe',18)}<span>Fonte oficial</span></a>` : ''}
        ${b.orderId ? `<button type="button" class="bv-btn" onclick="orderDetail(${b.orderId})">Ver OS</button>` : ''}
        <button type="button" class="bv-btn" onclick="biosForm(${b.id})">${icon('edit',17)}<span>Editar</span></button>
      </div>
    </article>`).join('')}</div>`
    : `<div class="bv-empty"><p>${all.length ? 'Nenhuma BIOS neste filtro. Limpe a busca ou escolha outra marca.' : 'Nenhuma BIOS ainda. Toque em <b>＋ Nova BIOS</b>, cadastre marca/modelo/placa e envie o arquivo .bin/.rom.'}</p>${all.length ? '<button type="button" class="bv-btn primary" onclick="clearBiosFilters()">Ver todas</button>' : '<button type="button" class="bv-btn primary" onclick="biosForm()">＋ Nova BIOS</button>'}</div>`}`;
}
function biosForm(id, prefill) {
  const b = id ? (DB.bios || []).find(x => x.id === id) : Object.assign({}, prefill || {});
  modal(`<h2>${id ? 'Editar BIOS' : 'Nova BIOS no banco'}</h2>
  <div class="form-grid">
    ${field('brand', 'Marca', b.brand, 'text', 'placeholder="Ex.: Dell, Lenovo, Acer, Positivo"')}
    ${field('model', 'Modelo do notebook/PC', b.model, 'text', 'placeholder="Ex.: Inspiron 15 3520"')}
    ${field('motherboard', 'Placa-mãe', b.motherboard, 'text', 'placeholder="Ex.: LA-K034P, DA0P5BMB6D0"')}
    ${field('version', 'Versão da BIOS', b.version, 'text', 'placeholder="Ex.: 1.14.0"')}
    ${field('chip', 'Chip', b.chip, 'text', 'placeholder="Ex.: 25Q64, W25Q128, MX25L6406"')}
    ${field('sizeLabel', 'Tamanho (se souber)', b.sizeLabel, 'text', 'placeholder="Ex.: 8 MB / 16 MB"')}
    ${field('sourceUrl', 'Link oficial da BIOS (fabricante)', b.sourceUrl, 'text', 'placeholder="https://…"')}
    <div><label>OS vinculada (opcional)</label><select id="f-orderId"><option value="">Nenhuma</option>
      ${DB.orders.slice().sort((a, b2) => b2.id - a.id).map(o => `<option value="${o.id}" ${o.id === b.orderId ? 'selected' : ''}>OS #${o.id} · ${esc(clientName(o.clientId))} · ${esc(o.equipment || '')} ${esc(o.brandModel || '')}</option>`).join('')}</select></div>
  </div>
  ${modelPhotoFormHtml('bios', b)}
  <label>Arquivo da BIOS (.bin / .rom)</label>
  <input id="bios-file" type="file" accept=".bin,.rom,.hex,.fd,.cap">
  <div class="small muted">${b.fileName ? 'Arquivo atual: <b>' + esc(b.fileName) + '</b> (' + esc(biosSize(b)) + '). Escolher outro substitui.' : 'Envie o arquivo lido do chip com o CH341A ou baixado do fabricante (máximo de 64 MB).'}</div>
  <label>Observações</label><textarea id="f-notes" rows="3" placeholder="Ex.: BIOS limpa (ME limpo), testada e ligando; tensão 3,3V; posição do chip perto do conector…">${esc(b.notes || '')}</textarea>
  <p class="rowflex" style="flex-wrap:wrap;margin-top:16px">
    <button class="btn big" onclick="saveBios(${id || 0})">Salvar BIOS</button>
    ${id && b.fileName ? `<button class="btn" onclick="openProgrammer(${id})">${icon('plug',18)}<span>Gravar no CH341A</span></button>` : ''}
    ${id ? `<button class="btn danger" onclick="delCol('bios',${id})">Excluir</button>` : ''}
    <button class="btn ghost" onclick="closeModal()">Cancelar</button></p>`);
}
async function importBiosCatalogUrl(){ try{ const r=await fetch('/catalogo-bios-oficial.json'); const data=await r.json(); await importBiosRows(data.bios||[]); }catch(e){ notifyUser('Não consegui carregar o catálogo: '+e.message); } }
async function importBiosRows(rows){
    const key = b => [b.brand, b.model, b.motherboard, b.version, b.sourceUrl].join('|').toLowerCase();
    const existing = new Set((DB.bios || []).map(key));
    let added = 0, skipped = 0;
    for (const r of rows) {
      const rec = {brand: r.brand || '', model: r.model || '', motherboard: r.motherboard || '', version: r.version || '', chip: r.chip || '', sizeLabel: r.sizeLabel || '', sourceUrl: r.sourceUrl || '', notes: r.notes || '', orderId: null, createdAt: new Date().toISOString()};
      if (existing.has(key(rec))) { skipped++; continue; }
      await api('/api/col/bios', {method: 'POST', body: JSON.stringify(rec)});
      existing.add(key(rec)); added++;
    }
    await loadAll(); render();
    notifyUser('Catálogo oficial importado: ' + added + ' BIOS adicionada(s), ' + skipped + ' já existia(m). Toque em Fonte oficial para baixar do fabricante.');
}
async function importBiosCatalog(input) {
  const file = input && input.files && input.files[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    const rows = Array.isArray(data) ? data : (data.bios || data.catalogo || []);
    if (!rows.length) return notifyUser('Arquivo sem registros de BIOS.');
    const key = b => [b.brand, b.model, b.motherboard, b.version, b.sourceUrl].join('|').toLowerCase();
    const existing = new Set((DB.bios || []).map(key));
    let added = 0, skipped = 0;
    for (const r of rows) {
      const rec = {brand: r.brand || '', model: r.model || '', motherboard: r.motherboard || '', version: r.version || '', chip: r.chip || '', sizeLabel: r.sizeLabel || '', sourceUrl: r.sourceUrl || '', notes: r.notes || '', orderId: null, createdAt: new Date().toISOString()};
      if (!rec.brand && !rec.model && !rec.motherboard) { skipped++; continue; }
      if (existing.has(key(rec))) { skipped++; continue; }
      await api('/api/col/bios', {method: 'POST', body: JSON.stringify(rec)});
      existing.add(key(rec)); added++;
    }
    await loadAll(); render();
    notifyUser('Catálogo importado: ' + added + ' BIOS adicionada(s), ' + skipped + ' já existia(m)/ignorada(s). Suas BIOS com arquivo foram mantidas.');
  } catch (e) { notifyUser('Não consegui importar o catálogo: ' + e.message); }
  input.value = '';
}

async function saveBios(id) {
  if (!val('brand') && !val('model') && !val('motherboard')) return notifyUser('Informe pelo menos marca, modelo ou placa-mãe.');
  const old = id ? (DB.bios || []).find(x => x.id === id) : {};
  const saved = await api('/api/col/bios', {method: 'POST', body: JSON.stringify(Object.assign({}, old, {
    id: id || undefined, brand: val('brand'), model: val('model'), motherboard: val('motherboard'),
    version: val('version'), chip: val('chip'), sizeLabel: val('sizeLabel'), sourceUrl: val('sourceUrl'),
    orderId: +val('orderId') || null, notes: val('notes'),
    createdAt: old.createdAt || new Date().toISOString()}))});
  const input = document.getElementById('bios-file');
  const file = input && input.files && input.files[0];
  if (file) {
    if (file.size > 64 * 1024 * 1024) return notifyUser('Arquivo muito grande (máximo de 64 MB). O cadastro foi salvo sem o arquivo.');
    const r = await fetch('/api/bios/file?id=' + saved.id, {method: 'POST',
      headers: {'Content-Type': 'application/octet-stream', 'X-File-Name': encodeURIComponent(file.name)}, body: file});
    const data = await r.json().catch(() => ({}));
    if (!r.ok) return notifyUser((data.error || 'Não consegui enviar o arquivo.') + ' O cadastro foi salvo; tente enviar o arquivo de novo editando a BIOS.');
  }
  closeModal(); await loadAll(); finishAttachReturn();
}


// ---------- Banco de Boardviews ----------
let boardviewSearch = '';
let boardviewCategory = '';
function boardviewTitle(b){ return [b.brand,b.model].filter(Boolean).join(' ') || b.motherboard || ('Boardview #' + b.id); }
let boardviewBrand = '';
function setBoardviewBrand(b){ boardviewBrand=b; boardviewLimit=60; render(); }
function clearBoardviewFilters(){ boardviewSearch=''; boardviewCategory=''; boardviewBrand=''; boardviewLimit=60; render(); }
let boardviewLimit=60;
function viewBoardviews(){
  const all=DB.boardviews||[];
  const brandOf=b=>String(b.brand||'').trim()||'Sem marca';
  const counts={}; all.forEach(b=>{counts[brandOf(b)]=(counts[brandOf(b)]||0)+1;});
  const brands=Object.keys(counts).sort((a,b)=>counts[b]-counts[a]||a.localeCompare(b,'pt-BR'));
  const cats=['Notebook','Placa-mãe PC','Placa de vídeo'];
  const catCounts={}; all.forEach(b=>{const c=b.category||'Notebook';catCounts[c]=(catCounts[c]||0)+1;});
  const q=boardviewSearch.trim().toLowerCase();
  const list=all.filter(b=>(!boardviewBrand||brandOf(b)===boardviewBrand)&&(!boardviewCategory||(b.category||'Notebook')===boardviewCategory)&&(!q||[b.brand,b.model,b.motherboard,b.version,b.fileName,b.notes,b.sourceUrl,b.category].some(v=>String(v||'').toLowerCase().includes(q))))
    .slice().sort((a,b)=>boardviewTitle(a).localeCompare(boardviewTitle(b),'pt-BR'));
  const comArquivo=all.filter(b=>b.fileName).length;
  $('#page').innerHTML=`
  <section class="bv-hero bv-hero-board">
    <div class="bv-hero-main">
      <span class="bv-hero-kicker">🧩 TOTAL DE ARQUIVOS</span>
      <div class="bv-hero-num"><b>${all.length}</b><span>boardview(s) guardado(s)</span></div>
      <p>Boardviews e esquemas por marca, modelo e código da placa, para analisar sem caçar na internet de novo.</p>
      <div class="bv-hero-chips">
        <button type="button" onclick="clearBoardviewFilters()" title="Mostrar todos">✓ ${comArquivo} com arquivo</button>
        <button type="button" onclick="clearBoardviewFilters()" title="Mostrar todas as marcas">${brands.length} marca(s)</button>
      </div>
    </div>
    <div class="bv-hero-chip board" aria-hidden="true"><span>BOARD</span><small>VIEW</small></div>
  </section>
  <div class="bv-search"><span aria-hidden="true">🔎</span><input id="bv-search" type="search" placeholder="Buscar por marca, modelo, código da placa (ex.: LA-K034P)…" value="${esc(boardviewSearch)}" oninput="boardviewSearch=this.value;boardviewLimit=60;debounceRender('bv-search',render)">${boardviewSearch?'<button type="button" class="bv-clear" onclick="boardviewSearch=\'\';render()" aria-label="Limpar busca">✕</button>':''}</div>
  <div class="bv-pills" aria-label="Filtrar por tipo">
    <button type="button" class="bv-pill ${!boardviewCategory?'active':''}" onclick="boardviewCategory='';render()">▦ Todos os tipos <em>${all.length}</em></button>
    ${cats.map(c=>`<button type="button" class="bv-pill ${boardviewCategory===c?'active':''}" onclick="boardviewCategory='${c}';render()">${c} <em>${catCounts[c]||0}</em></button>`).join('')}
  </div>
  <div class="bv-pills" aria-label="Filtrar por marca">
    <button type="button" class="bv-pill ${!boardviewBrand?'active':''}" onclick="setBoardviewBrand('')">Todas as marcas <em>${all.length}</em></button>
    ${brands.map(br=>`<button type="button" class="bv-pill ${boardviewBrand===br?'active':''}" onclick="setBoardviewBrand('${esc(br).replace(/'/g,"\\'")}')">${esc(br)} <em>${counts[br]}</em></button>`).join('')}
  </div>
  <div class="bv-actions two">
    <button type="button" class="bv-action" onclick="boardviewForm()"><span class="bv-action-ic blue">＋</span><b>Novo boardview</b><small>Adicionar arquivo</small></button>
    <button type="button" class="bv-action" onclick="importBoardviewCatalogUrl()"><span class="bv-action-ic green">📥</span><b>Importar catálogo</b><small>Catálogo de boardviews</small></button>
  </div>
  ${missingModelPhotosBtn('boardviews')}
  <div class="bv-alert" role="note"><span aria-hidden="true">⚠️</span><p><b>Confira a placa:</b> código e revisão impressos nela antes de confiar nas medidas. <b>Abrir boardview</b> lê aqui dentro (.brd/.bv/.bvr/.bdv/.cad/PDF/imagem/ZIP); arquivos criptografados mostram o que dá e oferecem o programa externo.</p></div>
  <div class="bv-list-head"><h2>${boardviewBrand||boardviewCategory||q?'Boardviews encontrados':'Boardviews do banco'}</h2><span>${list.length} neste filtro${boardviewBrand||boardviewCategory||q?' · <button type="button" class="bv-link" onclick="clearBoardviewFilters()">✕ Limpar filtro</button>':''}</span></div>${list.length>boardviewLimit?`<p style="text-align:center"><button type="button" class="btn big" onclick="boardviewLimit+=120;render()">Mostrar mais (${Math.min(boardviewLimit,list.length)} de ${list.length})</button></p>`:''}
  ${list.length?`<div class="bv-grid">${list.slice(0,boardviewLimit).map(b=>`<article class="bv-card bv-card-compact">
      <div class="bv-card-main">
        <div class="bv-thumb">${modelPhotoHtml('boardviews', b)}</div>
        <div class="bv-card-info">
          <div class="bv-card-top"><span class="bv-brand">${esc(brandOf(b))}</span><span class="bv-ver">${esc(b.category||'Notebook')}</span><button type="button" class="bv-icon-btn danger" title="Excluir boardview" aria-label="Excluir boardview" onclick="delCol('boardviews',${b.id})">🗑️</button></div>
          <h3>${esc(boardviewTitle(b))}</h3>
          <p class="bv-meta">${b.motherboard?'Placa: <b>'+esc(b.motherboard)+'</b><br>':''}${b.version?'Revisão: <b>'+esc(b.version)+'</b><br>':''}${b.fileName?'<span class="badge ok">✓ com arquivo</span><br>📄 '+esc(shortFileName(b.fileName))+' · <span>'+esc(biosSize(b))+'</span>':'<span class="badge warn">sem arquivo</span>'}${b.orderId?'<br>OS #'+b.orderId:''}</p>
        </div>
      </div>
      <div class="bv-card-btns">
        ${b.fileName?`<button type="button" class="bv-btn primary" onclick="openBoardviewViewer(${b.id})">${icon('eye',18)}<span>Abrir boardview</span></button>
        <a class="bv-btn" href="/api/boardviews/file?id=${b.id}">${icon('download',18)}<span>Baixar</span></a>`:''}
        <button type="button" class="bv-btn" onclick="searchModelPhoto('boardviews',${b.id})">📷 ${hasModelPhoto(b)?'Trocar foto':'Buscar foto'}</button>
        <button type="button" class="bv-btn" onclick="boardviewForm(${b.id})">Detalhes ›</button>
        ${b.sourceUrl?`<a class="bv-btn" target="_blank" rel="noopener" href="${esc(b.sourceUrl)}">${icon('globe',18)}<span>Fonte</span></a>`:''}
        ${b.orderId?`<button type="button" class="bv-btn" onclick="orderDetail(${b.orderId})">Ver OS</button>`:''}
        <button type="button" class="bv-btn" onclick="boardviewForm(${b.id})">${icon('edit',17)}<span>Editar</span></button>
      </div>
    </article>`).join('')}</div>`
    :`<div class="bv-empty"><p>${all.length?'Nenhum boardview neste filtro. Limpe a busca ou escolha outra marca/tipo.':'Nenhum boardview ainda. Toque em <b>＋ Novo boardview</b> ou importe o catálogo.'}</p>${all.length?'<button type="button" class="bv-btn primary" onclick="clearBoardviewFilters()">Ver todos</button>':'<button type="button" class="bv-btn primary" onclick="boardviewForm()">＋ Novo boardview</button>'}</div>`}`;
}
function boardviewForm(id, prefill){
  const b=id?(DB.boardviews||[]).find(x=>x.id===id):Object.assign({}, prefill || {});
  modal(`<h2>${id?'Editar boardview':'Novo boardview no banco'}</h2>
  <div class="form-grid">
    ${field('brand','Marca',b.brand,'text','placeholder="Ex.: Dell, Lenovo, Acer, Positivo"')}
    ${field('model','Modelo do notebook/PC',b.model,'text','placeholder="Ex.: Inspiron 15 3520"')}
    ${field('motherboard','Código da placa-mãe',b.motherboard,'text','placeholder="Ex.: LA-K034P, DA0P5BMB6D0"')}
    ${field('version','Revisão',b.version,'text','placeholder="Ex.: Rev 1.0"')}
    <div><label>Categoria</label><select id="f-category">${['Notebook','Placa-mãe PC','Placa de vídeo'].map(c=>`<option ${c===(b.category||'Notebook')?'selected':''}>${c}</option>`).join('')}</select></div>
    ${field('sourceUrl','Link da fonte (oficial/pública)',b.sourceUrl,'text','placeholder="https://…"')}
    <div><label>OS vinculada (opcional)</label><select id="f-orderId"><option value="">Nenhuma</option>
      ${DB.orders.slice().sort((a,b2)=>b2.id-a.id).map(o=>`<option value="${o.id}" ${o.id===b.orderId?'selected':''}>OS #${o.id} · ${esc(clientName(o.clientId))} · ${esc(o.equipment||'')} ${esc(o.brandModel||'')}</option>`).join('')}</select></div>
  </div>
  ${modelPhotoFormHtml('boardviews', b)}
  <label>Arquivo do boardview (.brd / .bv / .bvr / .bdv / .fz / .cad / .tvw / PDF / imagem / .zip)</label>
  <input id="bv-file" type="file" accept=".brd,.bv,.bvr,.bdv,.fz,.cad,.tvw,.asc,.pdf,.png,.jpg,.jpeg,.zip">
  <div class="small muted">${b.fileName?'Arquivo atual: <b>'+esc(b.fileName)+'</b> ('+esc(biosSize(b))+'). Escolher outro substitui.':'Envie o boardview/esquema que você já tem (máximo de 64 MB).'}</div>
  <label>Observações</label><textarea id="f-notes" rows="3" placeholder="Ex.: boardview + esquema, testado nesta placa; conferir revisão…">${esc(b.notes||'')}</textarea>
  <p class="rowflex" style="flex-wrap:wrap;margin-top:16px">
    <button class="btn big" onclick="saveBoardview(${id||0})">Salvar boardview</button>
    ${id?`<button class="btn danger" onclick="delCol('boardviews',${id})">Excluir</button>`:''}
    <button class="btn ghost" onclick="closeModal()">Cancelar</button></p>`);
}
async function saveBoardview(id){
  if(!val('brand')&&!val('model')&&!val('motherboard')) return notifyUser('Informe pelo menos marca, modelo ou código da placa.');
  const old=id?(DB.boardviews||[]).find(x=>x.id===id):{};
  const saved=await api('/api/col/boardviews',{method:'POST',body:JSON.stringify(Object.assign({},old,{
    id:id||undefined,brand:val('brand'),model:val('model'),motherboard:val('motherboard'),version:val('version'),
    sourceUrl:val('sourceUrl'),category:val('category')||'Notebook',orderId:+val('orderId')||null,notes:val('notes'),
    createdAt:old.createdAt||new Date().toISOString()}))});
  const input=document.getElementById('bv-file');
  const file=input&&input.files&&input.files[0];
  if(file){
    if(file.size>64*1024*1024) return notifyUser('Arquivo muito grande (máximo de 64 MB). O cadastro foi salvo sem o arquivo.');
    const r=await fetch('/api/boardviews/file?id='+saved.id,{method:'POST',headers:{'Content-Type':'application/octet-stream','X-File-Name':encodeURIComponent(file.name)},body:file});
    const data=await r.json().catch(()=>({}));
    if(!r.ok) return notifyUser((data.error||'Não consegui enviar o arquivo.')+' O cadastro foi salvo; tente de novo editando.');
  }
  closeModal(); await loadAll(); finishAttachReturn();
}
async function importBoardviewCatalogUrl(){ try{ const r=await fetch('/catalogo-boardviews.json'); const data=await r.json(); const rows=data.boardviews||[];
    const key=b=>[b.brand,b.model,b.motherboard,b.version,b.sourceUrl].join('|').toLowerCase();
    const existing=new Set((DB.boardviews||[]).map(key)); let added=0,skipped=0;
    for(const r of rows){ const rec={brand:r.brand||'',model:r.model||'',motherboard:r.motherboard||'',version:r.version||'',category:r.category||'Notebook',sourceUrl:r.sourceUrl||'',notes:r.notes||'',orderId:null,createdAt:new Date().toISOString()};
      if(existing.has(key(rec))){skipped++;continue;} await api('/api/col/boardviews',{method:'POST',body:JSON.stringify(rec)}); existing.add(key(rec)); added++; }
    await loadAll(); render(); notifyUser('Catálogo importado: '+added+' boardview(s) adicionado(s), '+skipped+' já existia(m).');
  }catch(e){ notifyUser('Não consegui carregar o catálogo: '+e.message); } }
async function importBoardviewCatalog(input){
  const file=input&&input.files&&input.files[0];
  if(!file) return;
  try{
    const data=JSON.parse(await file.text());
    const rows=Array.isArray(data)?data:(data.boardviews||data.catalogo||[]);
    if(!rows.length) return notifyUser('Arquivo sem registros de boardview.');
    const key=b=>[b.brand,b.model,b.motherboard,b.version,b.sourceUrl].join('|').toLowerCase();
    const existing=new Set((DB.boardviews||[]).map(key));
    let added=0,skipped=0;
    for(const r of rows){
      const rec={brand:r.brand||'',model:r.model||'',motherboard:r.motherboard||'',version:r.version||'',category:r.category||'Notebook',sourceUrl:r.sourceUrl||'',notes:r.notes||'',orderId:null,createdAt:new Date().toISOString()};
      if(!rec.brand&&!rec.model&&!rec.motherboard){skipped++;continue;}
      if(existing.has(key(rec))){skipped++;continue;}
      await api('/api/col/boardviews',{method:'POST',body:JSON.stringify(rec)});
      existing.add(key(rec));added++;
    }
    await loadAll();render();
    notifyUser('Catálogo importado: '+added+' boardview(s) adicionado(s), '+skipped+' já existia(m)/ignorado(s).');
  }catch(e){notifyUser('Não consegui importar o catálogo: '+e.message);}
  input.value='';
}

// ---------- Lista de compras do estoque ----------
function shoppingList() {
  return (DB.products || [])
    .filter(p => p.active !== 0 && (p.stock || 0) <= (p.minStock || 0))
    .slice().sort((a, b) => (a.stock || 0) - (b.stock || 0) || String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR'))
    .map(p => ({product: p, suggested: Math.max(1, (p.minStock || 1) * 2 - (p.stock || 0))}));
}
function shoppingSelected() {
  const rows = [];
  document.querySelectorAll('.shop-check').forEach(cb => {
    if (!cb.checked) return;
    const qtyInput = document.getElementById('shop-qty-' + cb.value);
    const qty = Math.max(1, parseInt(qtyInput && qtyInput.value, 10) || 1);
    const p = DB.products.find(x => x.id === +cb.value);
    if (p) rows.push({product: p, qty});
  });
  return rows;
}
function shoppingText() {
  const rows = shoppingSelected();
  const empresa = brandName();
  const lines = rows.map(({product: p, qty}) =>
    `• ${p.name} — comprar ${qty} un. (estoque atual ${p.stock || 0}, mínimo ${p.minStock || 0}${p.costCents ? ', custo aprox. ' + money(p.costCents * qty) : ''})`);
  const total = rows.reduce((s, {product: p, qty}) => s + (p.costCents || 0) * qty, 0);
  return `🛒 Lista de compras — ${empresa} (${fmtDate(today())})\n\n${lines.join('\n')}${total ? '\n\nCusto aproximado total: ' + money(total) : ''}`;
}
async function copyShoppingList() {
  if (!shoppingSelected().length) return notifyUser('Marque pelo menos um item da lista.');
  if (navigator.clipboard) await navigator.clipboard.writeText(shoppingText()).catch(() => {});
  notifyUser('Lista de compras copiada! 🛒');
}
function whatsShoppingList() {
  if (!shoppingSelected().length) return notifyUser('Marque pelo menos um item da lista.');
  window.open('https://api.whatsapp.com/send?text=' + encodeURIComponent(shoppingText()), '_blank');
}
async function markShoppingBought() {
  const rows = shoppingSelected();
  if (!rows.length) return notifyUser('Marque pelo menos um item comprado.');
  if (!await askConfirm('Marcar como comprado e repor o estoque de ' + rows.length + ' item(ns)?')) return;
  for (const {product: p, qty} of rows) {
    const fresh = DB.products.find(x => x.id === p.id) || p;
    await api('/api/col/products', {method: 'POST', body: JSON.stringify(Object.assign({}, fresh, {stock: (fresh.stock || 0) + qty}))});
    await api('/api/col/stock_moves', {method: 'POST', body: JSON.stringify({
      productName: fresh.name, qty, reason: 'Compra (lista de compras)', date: today()})});
  }
  await loadAll(); render();
  notifyUser('Estoque reposto! 📦✅');
}
function shoppingCardHtml() {
  const list = shoppingList();
  if (!list.length) return `<div class="card"><h3>🛒 Lista de compras</h3>
    <p class="muted">Nenhum produto abaixo do estoque mínimo. Nada para comprar agora. ✅</p></div>`;
  return `<div class="card"><h3>🛒 Lista de compras automática</h3>
  <p class="muted small">Itens no estoque mínimo ou abaixo. A quantidade sugerida repõe até o dobro do mínimo — ajuste se quiser, copie ou envie no WhatsApp, e ao comprar marque para repor o estoque.</p>
  <div style="overflow:auto"><table><tr><th></th><th>Produto</th><th>Estoque</th><th>Mínimo</th><th>Comprar</th><th>Custo aprox.</th></tr>
  ${list.map(({product: p, suggested}) => `<tr>
    <td><input type="checkbox" class="shop-check" value="${p.id}" checked aria-label="Incluir ${esc(p.name)} na lista"></td>
    <td><button type="button" class="rowflex clickable-text" onclick="productForm(${p.id})" title="Abrir produto">${productIcon(p)}<span><b>${esc(p.name)}</b></span></button></td>
    <td>${p.stock || 0}</td><td>${p.minStock || 0}</td>
    <td><input id="shop-qty-${p.id}" type="number" min="1" value="${suggested}" style="width:80px" aria-label="Quantidade para comprar de ${esc(p.name)}"></td>
    <td>${p.costCents ? money(p.costCents * suggested) : '—'}</td></tr>`).join('')}
  </table></div>
  <p class="rowflex" style="flex-wrap:wrap;margin-top:14px">
    <button class="btn" onclick="copyShoppingList()">📋 Copiar lista</button>
    <button class="btn btn-whats" onclick="whatsShoppingList()">${icon('whatsapp',18)}<span>Enviar no WhatsApp</span></button>
    <button class="btn big" onclick="markShoppingBought()">✅ Marcar comprado e repor</button>
  </p></div>`;
}


// ---------- Ficha do equipamento, avaliações, modo bancada e grade rápida (25/12) ----------
function equipKeyOf(o) {
  const norm = v => String(v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
  if (o && norm(o.serial)) return 'serie:' + norm(o.serial);
  return 'equip:' + norm(o && o.equipment) + '|' + norm(o && o.brandModel);
}
function equipmentOrders(o) {
  if (!o) return [];
  const key = equipKeyOf(o);
  return DB.orders.filter(x => x.clientId === o.clientId && equipKeyOf(x) === key)
    .slice().sort((a, b) => String(b.openedDate || '').localeCompare(String(a.openedDate || '')) || b.id - a.id);
}
function warrantyUntil(o) {
  if (!o || o.status !== 'entregue' || !o.deliveredDate) return '';
  const days = (DB.settings && DB.settings.warrantyDays) ?? 90;
  return addDays(o.deliveredDate, Number(days) || 90);
}
function equipmentHistory(orderId) {
  const o = DB.orders.find(x => x.id === orderId); if (!o) return;
  const list = equipmentOrders(o);
  const nome = [o.equipment, o.brandModel].filter(Boolean).join(' ') || 'Equipamento';
  const garantias = list.map(x => ({os: x, ate: warrantyUntil(x)})).filter(g => g.ate)
    .sort((a, b) => b.ate.localeCompare(a.ate));
  const vigente = garantias.find(g => g.ate >= today());
  modal(`<h2>💻 Ficha do equipamento</h2>
  <p><b>${esc(nome)}</b>${o.serial ? ' · Série ' + esc(o.serial) : ''}<br>
  <span class="muted">Cliente: ${esc(clientName(o.clientId))} · ${list.length} vez(es) na bancada</span></p>
  <p>${vigente
    ? `<span class="badge ok">🛡️ Garantia vigente até ${fmtDate(vigente.ate)} (OS #${vigente.os.id})</span>`
    : garantias.length
      ? `<span class="badge warn">🛡️ Última garantia venceu em ${fmtDate(garantias[0].ate)} (OS #${garantias[0].os.id})</span>`
      : '<span class="badge">🛡️ Sem garantia registrada ainda (nasce na entrega)</span>'}</p>
  <h3>Serviços já feitos neste aparelho</h3>
  <div class="hist-list">${list.map(x => `
    <button type="button" class="hist-os" title="Abrir OS #${x.id}" onclick="orderDetail(${x.id})">
      <span class="hist-os-top"><b>OS #${x.id}</b> ${statusBadge(x.status)}<span class="hist-os-total">${money(orderTotal(x))}</span></span>
      ${x.problem ? `<span class="hist-os-problem">Defeito: ${esc(x.problem)}</span>` : ''}
      ${(x.items || []).length ? `<span class="hist-os-equip">🛠️ ${(x.items || []).map(i => esc(i.name)).join(' · ')}</span>` : ''}
      ${x.solution ? `<span class="hist-os-problem">Solução: ${esc(x.solution)}</span>` : ''}
      ${osStatusBar(x.status)}
      <span class="hist-os-meta">Abertura ${fmtDate(x.openedDate)}${x.deliveredDate ? ' · Entrega ' + fmtDate(x.deliveredDate) : ''}${warrantyUntil(x) ? ' · Garantia até ' + fmtDate(warrantyUntil(x)) : ''}</span>
    </button>`).join('')}</div>
  <p class="rowflex" style="margin-top:14px"><button type="button" class="btn ghost" onclick="clientHistory(${o.clientId})">👤 Histórico do cliente</button>
  <button type="button" class="btn ghost" onclick="closeModal()">Fechar</button></p>`);
}
function starsHtml(n) {
  const v = Math.max(0, Math.min(5, Math.round(Number(n) || 0)));
  return `<span class="stars" aria-label="${v} de 5 estrelas">${'★'.repeat(v)}<span class="stars-off">${'★'.repeat(5 - v)}</span></span>`;
}
function allReviews() {
  return DB.orders.filter(o => o.review && o.review.stars)
    .slice().sort((a, b) => String(b.review.at || '').localeCompare(String(a.review.at || '')));
}
function reviewShareText(o) {
  const r = o.review || {};
  const empresa = brandName();
  return `${'★'.repeat(r.stars)}${'☆'.repeat(5 - r.stars)} "${r.comment || 'Serviço excelente, recomendo!'}"
${r.showName && r.name ? '— ' + r.name + '\n' : ''}Avaliação de cliente da ${empresa} 💙`;
}
async function copyReview(id) {
  const o = DB.orders.find(x => x.id === id); if (!o || !o.review) return;
  const text = reviewShareText(o);
  if (navigator.clipboard) await navigator.clipboard.writeText(text).catch(() => {});
  notifyUser('Avaliação copiada! ⭐ Cole no WhatsApp ou no Instagram.\n\n' + text);
}
function shareReviewWhats(id) {
  const o = DB.orders.find(x => x.id === id); if (!o || !o.review) return;
  window.open('https://wa.me/?text=' + encodeURIComponent(reviewShareText(o)), '_blank');
}
function goReviews() {
  if (page !== 'painel') { go('painel'); setTimeout(goReviews, 120); return; }
  const el = document.getElementById('reviews-card');
  if (el) el.scrollIntoView({behavior: 'smooth', block: 'start'});
}
function reviewsCardHtml() {
  const list = allReviews();
  const media = list.length ? list.reduce((s, o) => s + o.review.stars, 0) / list.length : 0;
  return `<div class="card reviews-card" id="reviews-card"><div class="flow-head"><span><h3>⭐ Avaliações dos clientes</h3>
    <small class="muted">${list.length ? list.length + ' avaliação(ões) · média ' + media.toFixed(1).replace('.', ',') + ' de 5' : 'Nenhuma ainda — o cliente avalia pelo link da OS entregue'}</small></span>
    ${list.length ? starsHtml(Math.round(media)) : ''}</div>
  ${list.length ? `<div class="hist-list">${list.slice(0, 5).map(o => `
    <div class="hist-os review-row">
      <span class="hist-os-top">${starsHtml(o.review.stars)}<b>${o.review.showName && o.review.name ? esc(o.review.name) : 'Cliente'}</b>
      <span class="hist-os-meta">OS #${o.id} · ${o.review.at ? fmtDate(String(o.review.at).slice(0, 10)) : ''}</span></span>
      ${o.review.comment ? `<span class="hist-os-problem">“${esc(o.review.comment)}”</span>` : ''}
      <span class="rowflex" style="flex-wrap:wrap">
        <button type="button" class="btn small ghost" onclick="copyReview(${o.id})">📋 Copiar p/ Instagram</button>
        <button type="button" class="btn small btn-whats" onclick="shareReviewWhats(${o.id})">${icon('whatsapp',16)}<span>Compartilhar</span></button>
        <button type="button" class="btn small ghost" onclick="orderDetail(${o.id})">Ver OS</button>
      </span>
    </div>`).join('')}</div>` : '<p class="muted">Quando entregar uma OS, mande o link do portal para o cliente — lá ele avalia com estrelas e comentário, e a avaliação aparece aqui. 🙂</p>'}
  </div>`;
}
// Tela inicial Conceito 4 (aprovado pelo Rivaldo, 25/12): saudação,
// resumo do dia em degradê azul e atalhos redondos coloridos.
function c4Nome() {
  const nomeRaw = (DB.currentUser && (DB.currentUser.name || DB.currentUser.username)) || 'Rivaldo';
  return /admin/i.test(nomeRaw) ? 'Rivaldo' : nomeRaw.split(' ')[0];
}
// Barra superior Exemplo A "limpo e leve" (aprovado 25/12): foto + saudacao,
// relogio/clima, sininho com selo real e + OS em destaque.
function c4TopHtml() {
  const nome = c4Nome();
  const dateLong = new Date().toLocaleDateString('pt-BR', {weekday: 'long', day: 'numeric', month: 'long'});
  return `<section class="c4-top" aria-label="Barra superior">
    <div class="c4-greet">
      <div class="c4-greet-main"><button type="button" class="c4-avatar c4-avatar-btn" onclick="profilePhotoForm()" title="Mudar foto de perfil" aria-label="Mudar foto de perfil">${profileAvatarImg(nome)}<i class="c4-online" title="Sessão ativa" aria-hidden="true"></i></button><div class="c4-greet-text"><h2>Olá, ${esc(nome)} 👋</h2><p>📅 ${esc(dateLong)}</p></div></div>
      <button type="button" class="c4-today" onclick="goOrders('abertas')">Hoje ›</button>
    </div>
    <div class="c4-top-actions">
      ${clockWeather('c4-clock')}
      ${notificationBell('c4-bell')}
      <button type="button" class="c4-os-btn" onclick="orderForm()" title="Nova ordem de serviço">＋ OS</button>
    </div>
  </section>`;
}
function c4RestHtml() {
  const hoje = today();
  const osHoje = DB.orders.filter(o => o.openedDate === hoje || (OPEN_STATUS.includes(o.status) && o.dueDate === hoje)).length;
  const prontas = DB.orders.filter(o => o.status === 'pronta').length;
  const receber = DB.finance.filter(f => f.kind === 'receita' && !f.paidDate);
  const receberTotal = receber.reduce((s, f) => s + (f.amountCents || 0), 0);
  const shortcuts = [
    ['s-os', '＋', 'Nova OS', 'orderForm()'],
    ['s-clientes', '👥', 'Clientes', "go('clientes')"],
    ['s-estoque', '📦', 'Estoque', "go('estoque')"],
    ['s-agenda', '📅', 'Agenda', "go('agenda')"],
    ['s-financeiro', '💲', 'Financeiro', "go('financeiro')"]
  ];
  return `<section class="c4-home">
    <div class="c4-summary">
      <div class="c4-summary-head"><b>📊 Resumo do dia</b>
        <button type="button" onclick="go('relatorios')">Ver relatório ›</button></div>
      <div class="c4-summary-nums">
        <button type="button" onclick="goOrders('abertas')"><span class="c4-num-ic">🧾</span><b>${String(osHoje).padStart(2, '0')}</b><small>OS hoje</small></button>
        <button type="button" onclick="goOrders('pronta')"><span class="c4-num-ic c4-ok">✓</span><b>${String(prontas).padStart(2, '0')}</b><small>Prontas<br>para entrega</small></button>
        <button type="button" onclick="goFinance('receber')"><span class="c4-num-ic c4-money">R$</span><b class="c4-money-val">${money(receberTotal)}</b><small>A receber${receber.length ? '<br>em ' + receber.length + ' lançamento(s)' : ''}</small></button>
      </div>
    </div>
    <nav class="c4-shortcuts" aria-label="Atalhos rápidos">
      ${shortcuts.map(([cls, ic, label, act]) => `<button type="button" class="c4-shortcut" onclick="${act}"><span class="c4-shortcut-ic ${cls}" aria-hidden="true">${ic}</span><span>${label}</span></button>`).join('')}
    </nav>
    <div class="c4-extra">
      <button type="button" onclick="goReviews()">⭐ Avaliações</button>
      <button type="button" onclick="benchMode()">🔧 Modo bancada</button>
      <button type="button" onclick="go('vendas')">🛒 Vendas</button>
    </div>
  </section>`;
}
// Modo bancada: tela grande e limpa com as OS em andamento, para deixar
// aberta no PC enquanto trabalha. Atualiza sozinha a cada minuto.
let benchTimer = null;
function benchMode() {
  closeModal();
  let el = document.getElementById('bench-mode');
  if (!el) { el = document.createElement('div'); el.id = 'bench-mode'; document.body.appendChild(el); }
  el.className = 'bench-mode';
  renderBench();
  clearInterval(benchTimer);
  benchTimer = setInterval(async () => {
    if (!document.getElementById('bench-mode')) return clearInterval(benchTimer);
    try { await loadAll(); renderBench(); } catch (e) {}
  }, 60000);
}
function exitBench() {
  clearInterval(benchTimer); benchTimer = null;
  const el = document.getElementById('bench-mode'); if (el) el.remove();
  go('painel');
}
async function benchSetStatus(id, sel) {
  const o = DB.orders.find(x => x.id === id); if (!o) return;
  const status = sel.value;
  const previous = o.status;
  const note = document.getElementById('bench-save-' + id);
  const setNote = (txt, cls) => { const n = document.getElementById('bench-save-' + id); if (n) { n.textContent = txt; n.className = 'bench-save-note ' + (cls || ''); } };
  sel.disabled = true;
  if (note) { note.textContent = 'Salvando…'; note.className = 'bench-save-note saving'; }
  try {
    const upd = Object.assign({}, o, {status});
    if (status === 'entregue' && !upd.deliveredDate) upd.deliveredDate = today();
    await api('/api/col/orders', {method: 'POST', body: JSON.stringify(upd)});
    await loadAll(); renderBench();
    setNote('Salvo ✓', 'saved');
    notifyUser('OS #' + id + ' salva: ' + (STATUS[status] || status) + ' ✓');
  } catch (e) {
    sel.disabled = false;
    sel.value = previous;
    setNote('Não salvou: ' + (e.message || 'erro de conexão') + '. Tente de novo.', 'error');
    notifyUser('Não consegui salvar a OS #' + id + ': ' + (e.message || 'erro de conexão'));
  }
}
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && document.getElementById('bench-mode') && !modalOpen) exitBench();
});
function renderBench() {
  const el = document.getElementById('bench-mode'); if (!el) return;
  const hoje = today();
  const list = DB.orders.filter(o => OPEN_STATUS.includes(o.status))
    .slice().sort((a, b) => String(a.dueDate || '9999').localeCompare(String(b.dueDate || '9999')) || a.id - b.id);
  const prontas = list.filter(o => o.status === 'pronta').length;
  const atrasadas = list.filter(o => o.dueDate && o.dueDate < hoje).length;
  const hora = new Date().toLocaleTimeString('pt-BR', {hour: '2-digit', minute: '2-digit'});
  el.innerHTML = `
  <div class="bench-head">
    <div><h1>🔧 Modo bancada</h1><p>${list.length} OS em andamento · ${prontas} pronta(s) p/ entrega${atrasadas ? ' · ⚠️ ' + atrasadas + ' atrasada(s)' : ''} · atualizado às ${hora}</p></div>
    <div class="bench-head-btns">
      <button type="button" class="btn big" onclick="orderForm()">＋ Nova OS</button>
      <button type="button" class="btn big ghost bench-exit" onclick="exitBench()">✕ Sair do modo bancada</button>
    </div>
  </div>
  ${list.length ? `<div class="bench-grid">${list.map(o => `
    <div class="bench-card ${o.dueDate && o.dueDate < hoje ? 'bench-late' : ''} ${o.status === 'pronta' ? 'bench-ready' : ''}">
      <button type="button" class="bench-card-main" title="Abrir OS #${o.id}" onclick="orderDetail(${o.id})">
        <span class="bench-os">OS #${o.id}</span>
        <span class="bench-equip">${esc([o.equipment, o.brandModel].filter(Boolean).join(' ') || 'Equipamento')}</span>
        <span class="bench-client">👤 ${esc(clientName(o.clientId))}</span>
        ${o.problem ? `<span class="bench-problem">${esc(o.problem)}</span>` : ''}
        ${osStatusBar(o.status)}
        <span class="bench-meta">Prazo ${fmtDate(o.dueDate)}${o.dueDate && o.dueDate < hoje ? ' · ⚠️ ATRASADA' : o.dueDate === hoje ? ' · vence hoje' : ''} · ${money(orderTotal(o))}</span>
      </button>
      <label class="bench-status-label">Status
        <select onchange="benchSetStatus(${o.id}, this)" aria-label="Mudar status da OS #${o.id}">
          ${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${k === o.status ? 'selected' : ''}>${v}</option>`).join('')}
        </select></label>
      <span class="bench-save-note" id="bench-save-${o.id}" role="status" aria-live="polite"></span>
    </div>`).join('')}</div>`
  : '<div class="bench-empty">🎉 Nenhuma OS em andamento. Bancada limpa!</div>'}
  <p class="bench-foot">Atualiza sozinho a cada minuto · toque num cartão para abrir a OS · Criado por Rivaldo Landim</p>
  <button type="button" class="bench-exit-float" onclick="exitBench()" aria-label="Sair do modo bancada">✕ Sair do modo bancada</button>`;
}

// ---------- Clientes (com busca por CNPJ) ----------
let clientSearch = '';
function viewClientes() {
  const list = DB.clients.filter(c => (c.name + c.document + c.phone).toLowerCase().includes(clientSearch.toLowerCase()));
  $('#page').innerHTML = `<div class="card"><div class="rowflex"><input placeholder="🔎 Buscar cliente…" value="${esc(clientSearch)}" oninput="clientSearch=this.value;viewClientes();this.focus()">
    <button class="btn" onclick="clientForm()">＋ Novo cliente</button></div></div>
  <div class="card"><div style="overflow:auto"><table><tr><th>Nome</th><th>Documento</th><th>Telefone</th><th>OS</th><th></th></tr>
  ${list.map(c => `<tr class="clickable-row" title="Abrir histórico do cliente" onclick="clientHistory(${c.id})"><td><button type="button" class="rowflex clickable-text" onclick="event.stopPropagation();clientHistory(${c.id})" title="Abrir histórico do cliente">${clientAvatar(c)}<span><b>${esc(c.name)}</b><br><span class="small muted">${esc(c.email || '')}</span></span></button></td><td>${esc(c.document || '')}</td><td><button type="button" class="clickable-text" title="Chamar no WhatsApp" onclick="event.stopPropagation();whatsClient(${c.id})">${esc(c.phone || '—')}</button></td>
    <td><button type="button" class="badge badge-btn" title="Ver histórico deste cliente" onclick="event.stopPropagation();clientHistory(${c.id})">${DB.orders.filter(o => o.clientId === c.id).length} OS</button></td>
    <td><div class="action-row"><button type="button" class="btn icon-btn btn-whats" aria-label="Enviar WhatsApp" title="Enviar WhatsApp" onclick="event.stopPropagation();whatsClient(${c.id})">${icon('whatsapp',21)}</button><button type="button" class="btn icon-btn btn-email" aria-label="Enviar e-mail" title="Enviar e-mail" onclick="event.stopPropagation();emailClient(${c.id})">${icon('mail',21)}</button><button type="button" class="btn small ghost btn-open" aria-label="Histórico do cliente" title="Histórico do cliente" onclick="event.stopPropagation();clientHistory(${c.id})">👤<span>Histórico</span></button><button type="button" class="btn small ghost btn-open" aria-label="Editar cliente" title="Editar cliente" onclick="event.stopPropagation();clientForm(${c.id})">${icon('edit',17)}<span>Editar</span></button></div></td></tr>`).join('')}</table></div></div>`;
}

// ---------- Histórico do cliente (pedido do Rivaldo, 25/12) ----------
// Ao abrir um cliente, mostra tudo que ele já trouxe: aparelhos/OS com a
// barra de etapas, total gasto, pago, em aberto, última visita, tempo de
// cliente e se está sem pendências. Só dados reais já existentes.
function clientHistory(id) {
  const c = DB.clients.find(x => x.id === id); if (!c) return;
  closeModal();
  page = 'clientes'; render();
  const orders = DB.orders.filter(o => o.clientId === id).slice()
    .sort((a, b) => String(b.openedDate || '').localeCompare(String(a.openedDate || '')) || b.id - a.id);
  const sales = (DB.sales || []).filter(s => s.clientId === id).slice()
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || b.id - a.id);
  const valid = orders.filter(o => !['cancelada', 'orcamento_recusado'].includes(o.status));
  const saleIds = new Set(sales.map(s => s.id));
  const saleFinance = (DB.finance || []).filter(f => f.kind === 'receita' && saleIds.has(f.saleId));
  const totalOs = valid.reduce((s, o) => s + Math.max(0, orderTotal(o)), 0);
  const totalVendas = sales.reduce((s, x) => s + (x.totalCents || 0), 0);
  const pagoOs = valid.reduce((s, o) => s + Math.min(orderPaid(o), Math.max(0, orderTotal(o))), 0);
  const pagoVendas = saleFinance.length
    ? saleFinance.filter(f => f.paidDate || f.orderPayment).reduce((s, f) => s + (f.amountCents || 0), 0)
    : totalVendas;
  const abertoOs = valid.reduce((s, o) => s + Math.max(0, orderTotal(o) - orderPaid(o)), 0);
  const abertoVendas = saleFinance.filter(f => !f.paidDate && !f.orderPayment).reduce((s, f) => s + (f.amountCents || 0), 0);
  const total = totalOs + totalVendas, pago = pagoOs + pagoVendas, aberto = abertoOs + abertoVendas;
  const datas = [
    ...orders.map(o => o.openedDate), ...orders.map(o => o.deliveredDate),
    ...sales.map(s => s.date),
    ...(DB.visits || []).filter(v => v.clientId === id).map(v => v.date)
  ].filter(Boolean).map(d => String(d).slice(0, 10)).sort();
  const primeira = datas[0] || '', ultima = datas[datas.length - 1] || '';
  const tempo = (() => {
    if (!primeira) return 'sem movimento ainda';
    const dias = Math.max(0, daysBetween(primeira, today()));
    if (dias === 0) return 'desde hoje';
    if (dias < 30) return 'há ' + dias + (dias === 1 ? ' dia' : ' dias');
    const meses = Math.floor(dias / 30);
    if (meses < 12) return 'há ' + meses + (meses === 1 ? ' mês' : ' meses');
    const anos = Math.floor(meses / 12), resto = meses % 12;
    return 'há ' + anos + (anos === 1 ? ' ano' : ' anos') + (resto ? ' e ' + resto + (resto === 1 ? ' mês' : ' meses') : '');
  })();
  const equipamentos = [...new Set(orders.map(o => [o.equipment, o.brandModel].filter(Boolean).join(' ').trim()).filter(Boolean))];
  const emAndamento = orders.filter(o => OPEN_STATUS.includes(o.status)).length;
  const situacao = aberto > 0
    ? `<span class="badge warn">⚠️ Tem ${money(aberto)} em aberto</span>`
    : (valid.length || sales.length)
      ? '<span class="badge ok">✅ Sem pendências — paga certinho</span>'
      : '<span class="badge">🆕 Cliente sem movimento ainda</span>';
  const stat = (label, value, sub, cls) => `<div class="hist-stat ${cls || ''}"><small>${label}</small><b>${value}</b><span>${sub}</span></div>`;
  $('#page').innerHTML = `
  <div class="card hist-head">
    <div class="rowflex" style="align-items:flex-start;flex-wrap:wrap">
      ${clientAvatar(c, 64)}
      <div style="flex:1;min-width:200px">
        <h2 style="margin:0">👤 ${esc(c.name)}</h2>
        <div class="muted small">${[c.document, c.phone, c.email].filter(Boolean).map(esc).join(' · ') || 'Sem contato cadastrado'}</div>
        ${c.address ? `<div class="muted small">📍 ${esc(c.address)}</div>` : ''}
        <p style="margin:8px 0 0">${situacao}</p>
      </div>
      <div class="action-row">
        <button type="button" class="btn icon-btn btn-whats" aria-label="Enviar WhatsApp" title="Enviar WhatsApp" onclick="whatsClient(${c.id})">${icon('whatsapp',21)}</button>
        <button type="button" class="btn icon-btn btn-email" aria-label="Enviar e-mail" title="Enviar e-mail" onclick="emailClient(${c.id})">${icon('mail',21)}</button>
        <button type="button" class="btn small ghost" onclick="clientForm(${c.id})">${icon('edit',17)}<span>Editar</span></button>
        <button type="button" class="btn small ghost" onclick="go('clientes')">← Clientes</button>
      </div>
    </div>
    ${c.notes ? `<p class="muted small" style="margin:10px 0 0">📝 ${esc(c.notes)}</p>` : ''}
  </div>
  <div class="hist-stats">
    ${stat('🧾 Ordens de serviço', orders.length, emAndamento ? emAndamento + ' em andamento' : 'nenhuma em andamento')}
    ${stat('💰 Total gasto', money(total), sales.length ? 'OS ' + money(totalOs) + ' · vendas ' + money(totalVendas) : 'em ordens de serviço')}
    ${stat('✅ Já pago', money(pago), aberto > 0 ? 'falta ' + money(aberto) : 'tudo quitado', 'hist-ok')}
    ${stat('⏳ Em aberto', money(aberto), aberto > 0 ? 'aguardando pagamento' : 'nada pendente', aberto > 0 ? 'hist-warn' : '')}
    ${stat('🕐 Última visita', ultima ? fmtDate(ultima) : '—', primeira ? 'cliente ' + tempo : 'nenhuma OS ainda')}
    ${stat('📅 Cliente desde', primeira ? fmtDate(primeira) : '—', tempo)}
  </div>
  ${equipamentos.length ? `<div class="card"><h3 style="margin-top:0">💻 Aparelhos que já trouxe</h3><p class="muted small" style="margin:0 0 8px">Toque num aparelho para ver a ficha dele (serviços e garantia).</p><p style="margin:0">${equipamentos.map(e => { const ref = orders.find(o => [o.equipment, o.brandModel].filter(Boolean).join(' ').trim() === e); return `<button type="button" class="badge badge-btn hist-chip" title="Ficha do equipamento" onclick="equipmentHistory(${ref ? ref.id : 0})">💻 ${esc(e)}</button>`; }).join(' ')}</p></div>` : ''}
  <div class="card">
    <h3 style="margin-top:0">🧾 Histórico de ordens de serviço</h3>
    ${orders.length ? `<div class="hist-list">${orders.map(o => {
      const t = orderTotal(o), p = orderPaid(o), falta = Math.max(0, t - p);
      return `<button type="button" class="hist-os" title="Abrir OS #${o.id}" onclick="orderDetail(${o.id})">
        <span class="hist-os-top"><b>OS #${o.id}</b> ${statusBadge(o.status)}<span class="hist-os-total">${money(t)}</span></span>
        <span class="hist-os-equip">💻 ${esc([o.equipment, o.brandModel].filter(Boolean).join(' ') || 'Equipamento não informado')}</span>
        ${o.problem ? `<span class="hist-os-problem">${esc(o.problem)}</span>` : ''}
        ${osStatusBar(o.status)}
        <span class="hist-os-meta">Abertura ${fmtDate(o.openedDate)}${o.deliveredDate ? ' · Entrega ' + fmtDate(o.deliveredDate) : ''} · Pago ${money(p)}${o.review && o.review.stars ? ' · ' + '★'.repeat(o.review.stars) : ''}${falta > 0 && !['cancelada', 'orcamento_recusado'].includes(o.status) ? ' · <b class="hist-falta">Falta ' + money(falta) + '</b>' : ''}</span>
      </button>`;
    }).join('')}</div>`
    : '<p class="muted">Este cliente ainda não tem nenhuma ordem de serviço. Quando abrir a primeira OS dele, o histórico aparece aqui. 🙂</p>'}
  </div>
  ${sales.length ? `<div class="card"><h3 style="margin-top:0">🛒 Compras</h3><div class="hist-list">${sales.map(s => `
    <button type="button" class="hist-os" title="Abrir venda #${s.id}" onclick="saleDetail(${s.id})">
      <span class="hist-os-top"><b>Venda #${s.id}</b><span class="hist-os-total">${money(s.totalCents)}</span></span>
      <span class="hist-os-problem">${(s.items || []).map(i => esc(i.name) + ' ×' + i.qty).join(', ')}</span>
      <span class="hist-os-meta">${fmtDate(s.date)}${s.paymentMethod ? ' · ' + esc(s.paymentMethod) : ''}</span>
    </button>`).join('')}</div></div>` : ''}`;
  window.scrollTo(0, 0);
}

function clientForm(id) {
  const c = id ? DB.clients.find(x => x.id === id) : {};
  draftClientPhoto = c.photoUrl || null;
  modal(`<h2>${id ? 'Editar cliente' : 'Novo cliente'}</h2>
  <div class="rowflex"><button type="button" class="thumb-btn" id="client-photo-preview" title="Trocar foto de perfil" onclick="document.getElementById('client-photo-file').click()">${clientAvatar(c, 64)}</button><div><label>Foto de perfil (câmera ou galeria)</label>
    <input id="client-photo-file" type="file" accept="image/*" onchange="readPhotoTo(this,'client')">
    <div class="small muted">Sem foto, aparece a bolinha com as iniciais do nome.</div>
    ${c.photoUrl ? '<button type="button" class="btn small ghost" onclick="removeClientPhoto()">Remover foto</button>' : ''}</div></div>
  <div class="form-grid">
    <div><label>CPF / CNPJ</label><div class="rowflex"><input id="f-document" value="${esc(c.document || '')}" placeholder="Digite o CPF ou CNPJ" inputmode="numeric" oninput="formatDocumentInput(this)">
    <button class="btn small" id="doc-lookup-btn" onclick="lookupDocument()">Buscar</button></div>
    <div id="cnpj-info" class="small muted">CNPJ: busca automática dos dados da empresa. CPF: confere os dígitos (a Receita não libera nome por CPF em consulta pública).</div>
    <div id="cadastro-ia-area" style="margin-top:6px"></div></div>
    ${field('name', 'Nome / razão social', c.name)}${field('phone', 'Telefone / WhatsApp', c.phone)}
    ${field('email', 'E-mail', c.email)}${field('address', 'Endereço', c.address)}${field('birthday', 'Aniversário (MM-DD)', c.birthday)}
  </div><label>Observações</label><textarea id="f-notes" rows="2">${esc(c.notes || '')}</textarea>
  <p class="rowflex" style="margin-top:16px"><button class="btn big" onclick="saveClient(${id || 0})">Salvar</button>
  ${id ? `<button class="btn danger" onclick="delCol('clients',${id})">Excluir</button>` : ''}
  <button class="btn ghost" onclick="cancelClientForm()">${clientFromOrder ? 'Voltar para a OS' : 'Cancelar'}</button></p>`);
}
let lastCnpjRaw = null;
function onlyDigits(v) { return String(v || '').replace(/\D/g, ''); }
function formatCpf(d) { return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4'); }
function formatCnpj(d) { return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5'); }
function formatDocumentInput(input) {
  const d = onlyDigits(input.value).slice(0, 14);
  input.value = d.length <= 11
    ? d.replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2')
    : formatCnpj(d.padEnd(14, ' ')).trim();
  const btn = $('#doc-lookup-btn');
  if (btn) btn.textContent = d.length > 11 ? 'Buscar CNPJ' : (d.length === 11 ? 'Buscar CPF' : 'Buscar');
}
function validCpf(d) {
  if (!/^\d{11}$/.test(d) || /^(\d)\1{10}$/.test(d)) return false;
  for (const len of [9, 10]) {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(d[i]) * (len + 1 - i);
    const check = (sum * 10) % 11 % 10;
    if (check !== Number(d[len])) return false;
  }
  return true;
}
function validCnpj(d) {
  if (!/^\d{14}$/.test(d) || /^(\d)\1{13}$/.test(d)) return false;
  for (const len of [12, 13]) {
    let sum = 0, weight = len - 7;
    for (let i = 0; i < len; i++) { sum += Number(d[i]) * weight--; if (weight < 2) weight = 9; }
    const check = sum % 11 < 2 ? 0 : 11 - (sum % 11);
    if (check !== Number(d[len])) return false;
  }
  return true;
}
function formatPhoneBR(v) {
  const d = onlyDigits(v).replace(/^55(?=\d{10,11}$)/, '');
  if (d.length === 11) return `(${d.slice(0,2)}) ${d.slice(2,7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0,2)}) ${d.slice(2,6)}-${d.slice(6)}`;
  return v || '';
}
function formatCep(v) { const d = onlyDigits(v); return d.length === 8 ? d.slice(0,5) + '-' + d.slice(5) : (v || ''); }
function titleCaseBR(v) {
  const keep = new Set(['LTDA','ME','EIRELI','EPP','S/A','SA','MEI','TI','MG','SP','RJ']);
  return String(v || '').toLowerCase().replace(/(^|[\s\-\/])(\p{L})/gu, (m, p, l) => p + l.toUpperCase())
    .split(' ').map(w => keep.has(w.toUpperCase()) ? w.toUpperCase() : w).join(' ');
}
function showCadastroIaButton() {
  const area = $('#cadastro-ia-area');
  if (area) area.innerHTML = '<button type="button" class="btn small ia-btn" onclick="openIaCadastro()">✨ IA organizar cadastro</button> <span class="small muted">limpa e padroniza nome, endereço e telefone — você confirma antes</span>';
}
async function lookupDocument() {
  const digits = onlyDigits(val('document'));
  const info = $('#cnpj-info');
  if (digits.length === 11) return lookupCpf(digits);
  if (digits.length === 14) return lookupCnpj(digits);
  info.textContent = 'Digite um CPF com 11 dígitos ou um CNPJ com 14 dígitos para buscar.';
}
function lookupCpf(digits) {
  const info = $('#cnpj-info');
  $('#f-document').value = formatCpf(digits);
  if (!validCpf(digits)) { info.innerHTML = '❌ <b>CPF inválido</b> — os dígitos verificadores não conferem. Confira o número digitado.'; return; }
  info.innerHTML = '✅ <b>CPF válido</b> (dígitos conferem). A Receita Federal não libera consulta pública gratuita do nome pelo CPF (é dado pessoal protegido pela LGPD; a consulta oficial é só do próprio titular no gov.br, ou paga via Serpro). Digite o nome do cliente — a IA pode padronizar o cadastro depois.';
  showCadastroIaButton();
}
async function lookupCnpj(digitsArg) {
  const digits = digitsArg || onlyDigits(val('document'));
  const info = $('#cnpj-info');
  if (digits.length !== 14) { info.textContent = 'CNPJ precisa ter 14 dígitos.'; return; }
  if (!validCnpj(digits)) { info.innerHTML = '❌ <b>CNPJ inválido</b> — os dígitos verificadores não conferem. Confira o número digitado.'; return; }
  $('#f-document').value = formatCnpj(digits);
  info.textContent = '🔎 Buscando os dados da empresa…';
  const fill = (id, value) => { if (value && !val(id)) $('#f-' + id).value = value; };
  try {
    let d = null;
    try { const r = await fetch('https://brasilapi.com.br/api/cnpj/v1/' + digits); if (r.ok) d = await r.json(); } catch (e) {}
    if (d) {
      lastCnpjRaw = {razao_social:d.razao_social,nome_fantasia:d.nome_fantasia,descricao_situacao_cadastral:d.descricao_situacao_cadastral,cnae_fiscal_descricao:d.cnae_fiscal_descricao,logradouro:d.logradouro,numero:d.numero,complemento:d.complemento,bairro:d.bairro,municipio:d.municipio,uf:d.uf,cep:d.cep,ddd_telefone_1:d.ddd_telefone_1,email:d.email};
      fill('name', titleCaseBR(d.nome_fantasia || d.razao_social || ''));
      fill('address', [titleCaseBR(d.logradouro), d.numero, titleCaseBR(d.complemento), titleCaseBR(d.bairro), (d.municipio ? titleCaseBR(d.municipio) + '/' + d.uf : ''), formatCep(d.cep)].filter(Boolean).join(', '));
      fill('phone', formatPhoneBR(d.ddd_telefone_1 || d.ddd_telefone_2 || ''));
      fill('email', String(d.email || '').toLowerCase());
      info.innerHTML = `✅ Encontrado: <b>${esc(titleCaseBR(d.razao_social || ''))}</b>${d.nome_fantasia ? ' (' + esc(titleCaseBR(d.nome_fantasia)) + ')' : ''} · Situação: ${esc(d.descricao_situacao_cadastral || '—')} · ${esc(d.cnae_fiscal_descricao || '')}. Campos já preenchidos não foram trocados. Confira antes de salvar.`;
      showCadastroIaButton();
      return;
    }
    const r2 = await fetch('https://publica.cnpj.ws/cnpj/' + digits);
    if (!r2.ok) throw new Error('não encontrado');
    const d2 = await r2.json(); const e = d2.estabelecimento || {};
    lastCnpjRaw = {razao_social:d2.razao_social,nome_fantasia:e.nome_fantasia,logradouro:e.logradouro,numero:e.numero,complemento:e.complemento,bairro:e.bairro,cidade:e.cidade&&e.cidade.nome,uf:e.estado&&e.estado.sigla,cep:e.cep,email:e.email};
    fill('name', titleCaseBR(e.nome_fantasia || d2.razao_social || ''));
    fill('address', [titleCaseBR(e.logradouro), e.numero, titleCaseBR(e.complemento), titleCaseBR(e.bairro), ((e.cidade && e.cidade.nome) ? titleCaseBR(e.cidade.nome) + '/' + (e.estado && e.estado.sigla) : ''), formatCep(e.cep)].filter(Boolean).join(', '));
    fill('phone', formatPhoneBR((e.ddd1 || '') + (e.telefone1 || '')));
    fill('email', String(e.email || '').toLowerCase());
    info.innerHTML = `✅ Encontrado: <b>${esc(titleCaseBR(d2.razao_social || ''))}</b>. Confira antes de salvar.`;
    showCadastroIaButton();
  } catch (e) { info.textContent = 'Não consegui buscar agora — pode cadastrar manualmente normalmente.'; }
}
async function openIaCadastro() {
  const configured = DB.ia && DB.ia.configured;
  const payload = {
    documento: val('document'),
    campos_digitados: { name: val('name'), address: val('address'), phone: val('phone'), email: val('email'), notes: val('notes') },
    dados_receita: lastCnpjRaw || undefined
  };
  iaModal(`<div class="modal-bg ia-bg" onclick="if(event.target===this)closeIa()"><div class="modal-box ia-box">
    <h2>✨ IA organizar cadastro</h2>
    <p class="muted small">A IA limpa e padroniza nome, endereço, telefone e e-mail e sugere uma observação (ramo/situação). Confira a proposta — nada é trocado sem você aceitar.</p>
    ${configured ? '<div id="ia-cadastro-result"><p class="ia-loading">✨ A IA está organizando o cadastro…</p></div>'
      : `<div class="ia-warn">⚠️ A IA ainda não está configurada. Cole a chave da API do Google Gemini em <button type="button" class="clickable-text" onclick="goConfigIa()"><b>Configurações → Inteligência Artificial ›</b></button> e toque em Salvar. Depois volte aqui.</div><div id="ia-cadastro-result"></div>`}
    <p class="rowflex" style="margin-top:14px"><button type="button" class="btn ghost" onclick="closeIa()">Fechar</button></p>
  </div></div>`);
  if (!configured) return;
  try {
    const r = await api('/api/ia', {method: 'POST', body: JSON.stringify({task: 'cadastro', text: JSON.stringify(payload), context: 'Cadastro de cliente'})});
    let prop = null;
    try { prop = JSON.parse(String(r.result).replace(/```json|```/g, '').trim()); } catch (e) {}
    if (!prop) throw new Error('A IA devolveu um formato inesperado. Tente novamente.');
    window._iaCadastroProp = prop;
    const row = (id, label, value) => `<label>${label}</label><input id="ia-cad-${id}" value="${esc(value || '')}">`;
    $('#ia-cadastro-result').innerHTML = `
      ${row('name', 'Nome / razão social', prop.name)}
      ${row('address', 'Endereço', prop.address)}
      <div class="form-grid">${row('phone', 'Telefone / WhatsApp', prop.phone)}${row('email', 'E-mail', prop.email)}</div>
      <label>Observação sugerida</label><textarea id="ia-cad-notes" rows="2">${esc(prop.notes || '')}</textarea>
      <p class="muted small">Pode ajustar qualquer campo aqui. Ao aceitar, a observação é acrescentada às observações atuais (não apaga o que já tem).</p>
      <p class="rowflex" style="flex-wrap:wrap;margin-top:10px">
        <button type="button" class="btn big" onclick="acceptIaCadastro()">✅ Aceitar e preencher cadastro</button>
        <button type="button" class="btn ghost" onclick="closeIa()">Descartar</button></p>`;
  } catch (e) {
    $('#ia-cadastro-result').innerHTML = `<div class="ia-warn">⚠️ ${esc(e.message)}</div>`;
  }
}
function acceptIaCadastro() {
  const get = id => { const e = document.getElementById('ia-cad-' + id); return e ? e.value.trim() : ''; };
  for (const id of ['name', 'address', 'phone', 'email']) {
    const v = get(id); const f = document.getElementById('f-' + id);
    if (v && f) f.value = v;
  }
  const note = get('notes'); const notesField = document.getElementById('f-notes');
  if (note && notesField && !notesField.value.includes(note)) {
    notesField.value = notesField.value ? notesField.value + '\n' + note : note;
  }
  closeIa();
  const info = $('#cnpj-info');
  if (info) info.innerHTML = '✅ Cadastro organizado pela IA. Confira os campos e toque em <b>Salvar</b>.';
}
async function saveClient(id) {
  if (!val('name')) return notifyUser('Informe o nome do cliente.');
  const saved = await api('/api/col/clients', {method: 'POST', body: JSON.stringify({id: id || undefined, name: val('name'), document: val('document'), phone: val('phone'), email: val('email'), address: val('address'), birthday: val('birthday'), notes: val('notes'), photoUrl: draftClientPhoto})});
  if (clientFromOrder) {
    clientFromOrder = false;
    await loadAll();
    restoreOrderForm(saved && saved.id);
    return;
  }
  closeModal(); await loadAll(); render();
}
async function delCol(col, id) {
  if (!await askConfirm('Excluir este registro?')) return;
  await api(`/api/col/${col}/${id}`, {method: 'DELETE'});
  closeModal(); await loadAll(); render();
}

// ---------- Serviços ----------
let serviceSearch = '';
let serviceOnlyPreventive = false;
function clearServiceFilters() { serviceSearch = ''; serviceOnlyPreventive = false; render(); }
function serviceTileClass(s) {
  const t = itemIconType(s && s.name);
  if (s && s.preventive) return 'svc-tile-green';
  if (t === 'bios' || t === 'placa' || t === 'cpu') return 'svc-tile-purple';
  if (t === 'limpeza' || t === 'pasta' || t === 'cooler' || t === 'basecooler') return 'svc-tile-green';
  if (t === 'tela' || t === 'monitor' || t === 'notebook' || t === 'celular' || t === 'carcaca') return 'svc-tile-sky';
  if (t === 'ssd' || t === 'hd' || t === 'memoria' || t === 'backup' || t === 'clonagem') return 'svc-tile-pink';
  if (t === 'fonte' || t === 'carregador' || t === 'bateria' || t === 'capacitor' || t === 'rj45') return 'svc-tile-orange';
  if (t === 'virus' || t === 'senha') return 'svc-tile-blue';
  return 'svc-tile-blue';
}
function viewServicos() {
  const all = DB.services || [];
  const preventivas = all.filter(s => s.preventive).length;
  const q = serviceSearch.trim().toLowerCase();
  const list = all.filter(s => (!serviceOnlyPreventive || s.preventive) &&
    (!q || [s.name, s.description].some(v => String(v || '').toLowerCase().includes(q))))
    .slice().sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR'));
  $('#page').innerHTML = `
  <section class="svc-hero">
    <div class="svc-hero-main">
      <span class="svc-hero-kicker">🛠️ TOTAL DE SERVIÇOS</span>
      <div class="svc-hero-num"><b>${all.length}</b><span>ativos na bancada</span></div>
      <p>Gerencie os serviços da sua bancada técnica: preventiva, BIOS e boardview direto daqui.</p>
      <div class="svc-hero-chips">
        <button type="button" onclick="serviceOnlyPreventive=true;render()" title="Mostrar só as preventivas">🔔 ${preventivas} preventiva(s)</button>
        <button type="button" onclick="go('bios')" title="Abrir o Banco de BIOS">💾 ${(DB.bios || []).length} BIOS</button>
        <button type="button" onclick="go('boardviews')" title="Abrir os Boardviews">🧩 ${(DB.boardviews || []).length} boardview(s)</button>
      </div>
    </div>
    <div class="svc-hero-side">
      <button type="button" class="svc-hero-new" onclick="serviceForm()">＋ Novo serviço</button>
      <span class="svc-hero-robot" aria-hidden="true">🤖</span>
    </div>
  </section>
  <div class="svc-search"><span aria-hidden="true">🔎</span><input id="service-search" type="search" placeholder="Buscar serviço, ex.: limpeza, BIOS, formatação…" value="${esc(serviceSearch)}" oninput="serviceSearch=this.value;debounceRender('service-search',render)">${serviceSearch ? '<button type="button" class="svc-clear" onclick="serviceSearch=\'\';render()" aria-label="Limpar busca">✕</button>' : ''}</div>
  <div class="svc-shortcuts">
    <button type="button" class="svc-shortcut ${serviceOnlyPreventive ? 'active' : ''}" onclick="serviceOnlyPreventive=!serviceOnlyPreventive;render()" title="Mostrar só serviços de preventiva"><span class="svc-shortcut-ic green">🌀</span><b>Preventiva</b><small>${serviceOnlyPreventive ? 'mostrando só elas ✕' : 'limpeza completa'}</small></button>
    <button type="button" class="svc-shortcut" onclick="go('bios')" title="Abrir o Banco de BIOS"><span class="svc-shortcut-ic purple">💾</span><b>BIOS</b><small>gravação e update</small></button>
    <button type="button" class="svc-shortcut" onclick="go('boardviews')" title="Abrir os Boardviews"><span class="svc-shortcut-ic teal">🧩</span><b>Boardview</b><small>análise na placa</small></button>
    <button type="button" class="svc-shortcut" onclick="go('agenda')" title="Abrir a Agenda"><span class="svc-shortcut-ic blue">📅</span><b>Agenda</b><small>agendar serviço</small></button>
  </div>
  <div class="svc-actions">
    <button type="button" class="svc-action" onclick="attachPreventive({})"><span class="svc-action-ic green">🔔</span><b>Lançar preventiva</b><small>aviso em ${preventiveMonthsDefault()} meses</small></button>
    <button type="button" class="svc-action" onclick="attachBios({})"><span class="svc-action-ic purple">💾</span><b>Anexar BIOS</b><small>do equipamento/placa</small></button>
    <button type="button" class="svc-action" onclick="attachBoardview({})"><span class="svc-action-ic teal">🧩</span><b>Anexar boardview</b><small>do equipamento/placa</small></button>
  </div>
  <div class="svc-list-head"><h2>Meus serviços <span>(${list.length})</span></h2>${q || serviceOnlyPreventive ? '<button type="button" class="svc-link" onclick="clearServiceFilters()">✕ Limpar filtro</button>' : '<button type="button" class="svc-link" onclick="serviceForm()">＋ Novo serviço ›</button>'}</div>
  ${list.length ? `<div class="svc-grid">${list.map(s => `<article class="svc-card" title="Abrir serviço" onclick="serviceForm(${s.id})">
      <div class="svc-card-main">
        <span class="svc-ic ${serviceTileClass(s)}">${serviceIcon(s)}</span>
        <span class="svc-card-text"><b>${esc(s.name)}</b>
          ${s.description ? `<small>${esc(s.description)}</small>` : ''}
          <span class="svc-tags">${s.preventive ? `<em class="svc-tag green">✓ Preventiva · avisa em ${preventiveMonthsDefault()} meses</em>` : ''}</span>
        </span>
        <span class="svc-price">${money(s.priceCents)}</span>
      </div>
      <div class="svc-card-btns">
        ${serviceAttachButtons(s)}
        <span class="svc-card-edit">
          <button type="button" class="btn small ghost btn-open" aria-label="Editar serviço" title="Editar serviço" onclick="event.stopPropagation();serviceForm(${s.id})">${icon('edit',17)}<span>Editar</span></button>
          <button type="button" class="btn small ghost svc-del" aria-label="Excluir serviço" title="Excluir serviço" onclick="event.stopPropagation();delCol('services',${s.id})">🗑️</button>
        </span>
      </div>
    </article>`).join('')}</div>`
    : `<div class="svc-empty"><p>${all.length ? 'Nenhum serviço neste filtro. Limpe a busca ou mostre todos.' : 'Nenhum serviço ainda. Toque em <b>＋ Novo serviço</b> para cadastrar o primeiro, com preço e descrição.'}</p>${all.length ? '<button type="button" class="btn" onclick="clearServiceFilters()">Ver todos</button>' : '<button type="button" class="btn" onclick="serviceForm()">＋ Novo serviço</button>'}</div>`}`;
}
function serviceForm(id) {
  const s = id ? DB.services.find(x => x.id === id) : {};
  draftServicePhoto = s.imageUrl || null;
  modal(`<h2>${id ? 'Editar serviço' : 'Novo serviço'}</h2>
  <div class="rowflex"><button type="button" class="thumb-btn" id="service-photo-preview" title="Trocar foto do serviço" onclick="document.getElementById('service-photo-file').click()">${serviceIcon(s)}</button><div><label>Foto do serviço</label>
    <input id="service-photo-file" type="file" accept="image/*" onchange="readPhotoTo(this,'service')">
    <div class="small muted">Sem foto, aparece o desenho automático pelo tipo de serviço (formatação, limpeza, tela…).</div>
    ${s.imageUrl ? '<button type="button" class="btn small ghost" onclick="removeServicePhoto()">Remover foto</button>' : ''}</div></div>
  <div class="form-grid">
  ${field('name', 'Nome', s.name)}${field('price', 'Preço (R$)', ((s.priceCents || 0) / 100).toFixed(2).replace('.', ','))}
  </div><label>Descrição</label><textarea id="f-description" rows="2">${esc(s.description || '')}</textarea>
  <label class="sync-toggle"><input type="checkbox" id="f-preventive" ${s.preventive ? 'checked' : ''}> <span>🧹 Serviço de <b>manutenção preventiva</b> (limpeza/pasta térmica) — ao entregar a OS, avisa a próxima em ${preventiveMonthsDefault()} meses</span></label>
  <h3>🧰 Anexar relacionado a este serviço</h3>
  <p class="rowflex" style="flex-wrap:wrap">
    <button type="button" class="btn small" onclick="attachForService('preventiva',${id || 0})">🔔 Marcar preventiva</button>
    <button type="button" class="btn small" onclick="attachForService('bios',${id || 0})">💾 Anexar BIOS</button>
    <button type="button" class="btn small" onclick="attachForService('boardview',${id || 0})">🧩 Anexar boardview</button>
  </p>
  <p class="rowflex" style="margin-top:16px"><button class="btn big" onclick="saveService(${id || 0})">Salvar</button>
  ${id ? `<button class="btn danger" onclick="delCol('services',${id})">Excluir</button>` : ''}
  <button class="btn ghost" onclick="closeModal()">Cancelar</button></p>`);
}
async function saveService(id) {
  const old = id ? (DB.services.find(x => x.id === id) || {}) : {};
  await api('/api/col/services', {method: 'POST', body: JSON.stringify(Object.assign({}, old, {id: id || undefined, name: val('name'), description: val('description'), priceCents: cents(val('price')), active: 1, imageUrl: draftServicePhoto, preventive: !!(document.getElementById('f-preventive') || {}).checked}))});
  closeModal(); await loadAll(); render();
}

// ---------- Estoque ----------
let productLowFilter = false;
function viewEstoque() {
  const totalUnits = DB.products.reduce((s, p) => s + (p.stock || 0), 0);
  $('#page').innerHTML = shoppingCardHtml() + `<div class="card"><div class="rowflex" style="justify-content:space-between">
    <button type="button" class="clickable-text" title="Mostrar só estoque baixo / mostrar todos" onclick="productLowFilter=!productLowFilter;render()"><b>${DB.products.length} produtos</b> · ${totalUnits} unidades em estoque · ${productLowFilter ? 'mostrando estoque baixo ✕' : 'ver estoque baixo ›'}</button>
    <button class="btn" onclick="productForm()">＋ Novo produto</button></div></div>
  <div class="card"><div style="overflow:auto"><table><tr><th>Produto</th><th>Estoque</th><th>Custo</th><th>Preço</th><th>Margem</th><th></th></tr>
  ${DB.products.filter(p => !productLowFilter || (p.stock || 0) <= (p.minStock || 0)).map(p => `<tr class="clickable-row" title="Abrir produto" onclick="productForm(${p.id})"><td><button type="button" class="rowflex clickable-text" onclick="event.stopPropagation();productForm(${p.id})" title="Abrir produto">${productIcon(p)}<span><b>${esc(p.name)}</b><br><span class="small muted">${esc(p.category || '')} ${esc(p.sku || '')}</span></span></button></td>
    <td>${p.stock} ${p.stock <= (p.minStock || 0) ? '<button type="button" class="badge badge-btn warn" title="Repor estoque" onclick="event.stopPropagation();productForm(' + p.id + ')">baixo</button>' : ''}</td>
    <td>${money(p.costCents)}</td><td>${money(p.priceCents)}</td><td>${money(p.priceCents - p.costCents)}</td>
    <td><button class="btn small ghost btn-open" aria-label="Editar produto" title="Editar produto" onclick="event.stopPropagation();productForm(${p.id})">${icon('edit',17)}<span>Editar</span></button></td></tr>`).join('')}</table></div></div>`;
}
let draftPhoto = null;
function productForm(id) {
  const p = id ? DB.products.find(x => x.id === id) : {};
  draftPhoto = p.imageUrl || null;
  modal(`<h2>${id ? 'Editar produto' : 'Novo produto'}</h2>
  <div class="rowflex"><button type="button" class="thumb-btn" title="Trocar foto do produto" onclick="document.getElementById('product-photo-file').click()">${productIcon(p)}</button><div><label>Foto do produto</label>
    <input id="product-photo-file" type="file" accept="image/*" onchange="readPhoto(this)">
    <div class="small muted">Sem foto, aparece o desenho automático pelo nome (monitor, teclado…).</div></div></div>
  <div class="form-grid">
  ${field('name', 'Nome', p.name)}${field('category', 'Categoria', p.category)}${field('sku', 'Código / SKU', p.sku)}
  ${field('stock', 'Estoque', p.stock ?? 0, 'number')}${field('minStock', 'Estoque mínimo', p.minStock ?? 0, 'number')}
  ${field('cost', 'Custo (R$)', ((p.costCents || 0) / 100).toFixed(2).replace('.', ','))}
  ${field('price', 'Preço de venda (R$)', ((p.priceCents || 0) / 100).toFixed(2).replace('.', ','))}
  </div>
  <p class="rowflex" style="margin-top:16px"><button class="btn big" onclick="saveProduct(${id || 0})">Salvar</button>
  ${id ? `<button class="btn danger" onclick="delCol('products',${id})">Excluir</button>` : ''}
  <button class="btn ghost" onclick="closeModal()">Cancelar</button></p>`);
}
function readPhoto(input) {
  const f = input.files[0]; if (!f) return;
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas'); const scale = Math.min(1, 400 / img.width);
    c.width = img.width * scale; c.height = img.height * scale;
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    draftPhoto = c.toDataURL('image/jpeg', 0.82);
    notifyUser('Foto pronta — toque em Salvar.');
  };
  img.src = URL.createObjectURL(f);
}
async function saveProduct(id) {
  const old = id ? DB.products.find(x => x.id === id) : null;
  const p = {id: id || undefined, name: val('name'), category: val('category'), sku: val('sku'),
    stock: +val('stock') || 0, minStock: +val('minStock') || 0, costCents: cents(val('cost')),
    priceCents: cents(val('price')), active: 1, imageUrl: draftPhoto};
  await api('/api/col/products', {method: 'POST', body: JSON.stringify(p)});
  if (!old || old.stock !== p.stock)
    await api('/api/col/stock_moves', {method: 'POST', body: JSON.stringify({productName: p.name, qty: p.stock - (old ? old.stock : 0), reason: old ? 'Ajuste manual' : 'Estoque inicial', date: today()})});
  closeModal(); await loadAll(); render();
}

// ---------- Vendas (ponto de venda) ----------
let saleItems = [];
let saleFilter = '';
let saleTab = 'pdv';
let saleSearch = '';
let saleCategory = '';
let saleClientId = '';
let salePayMethod = 'Pix';
let saleHideValues = false;
let saleSaving = false;
const SALE_PAY_ICONS = {'Pix': '◆', 'Cartão de Crédito': '💳', 'Cartão de Débito': '💳', 'Dinheiro': '💵', 'Boleto': '🧾', 'Transferência': '🏦'};
function saleCartQty(productId) {
  const i = saleItems.find(x => x.refId === productId);
  return i ? i.qty : 0;
}
function saleCartTotal() { return saleItems.reduce((s, i) => s + i.qty * i.unitCents, 0); }
function saleCartCount() { return saleItems.reduce((s, i) => s + i.qty, 0); }
function viewVendas() {
  const hoje = today();
  const ontemD = new Date(); ontemD.setDate(ontemD.getDate() - 1);
  const ontem = ontemD.getFullYear() + '-' + String(ontemD.getMonth() + 1).padStart(2, '0') + '-' + String(ontemD.getDate()).padStart(2, '0');
  const doDia = DB.sales.filter(s => s.date === hoje);
  const totalDia = doDia.reduce((s, v) => s + (v.totalCents || 0), 0);
  const totalOntem = DB.sales.filter(s => s.date === ontem).reduce((s, v) => s + (v.totalCents || 0), 0);
  const itensDia = doDia.reduce((s, v) => s + (v.items || []).reduce((a, i) => a + (i.qty || 0), 0), 0);
  const ticket = doDia.length ? Math.round(totalDia / doDia.length) : 0;
  const dataChip = new Date().toLocaleDateString('pt-BR', {day: 'numeric', month: 'short'}).replace('.', '');
  const delta = !totalOntem
    ? (totalDia ? '<span class="delta good">primeiras vendas do dia 🎉</span>' : '<span class="delta neutral">nenhuma venda hoje ainda</span>')
    : `<span class="delta ${totalDia >= totalOntem ? 'good' : 'bad'}">${totalDia >= totalOntem ? '▲' : '▼'} ${Math.abs((totalDia - totalOntem) / totalOntem * 100).toLocaleString('pt-BR', {maximumFractionDigits: 0})}% vs ontem</span>`;
  $('#page').innerHTML = `<div class="pdv-wrap">
    <div class="pdv-head">
      <p class="muted">Selecione os produtos e finalize a venda</p>
      <button type="button" class="pdv-date" title="Ver as vendas de hoje" onclick="saleTab='historico';saleFilter='hoje';render()">📅 Hoje, ${esc(dataChip)} ›</button>
    </div>
    <section class="pdv-day" aria-label="Vendas do dia">
      <div class="pdv-day-main">
        <div class="pdv-day-top"><span>👁 VENDAS DO DIA</span>
          <button type="button" class="pdv-eye" title="${saleHideValues ? 'Mostrar valores' : 'Esconder valores'}" aria-label="${saleHideValues ? 'Mostrar valores' : 'Esconder valores'}" onclick="saleHideValues=!saleHideValues;render()">${saleHideValues ? '🙈' : '👁️'}</button></div>
        <button type="button" class="pdv-day-value" title="Ver as vendas de hoje" onclick="saleTab='historico';saleFilter='hoje';render()">${saleHideValues ? 'R$ ••••' : money(totalDia)}</button>
        <div class="pdv-day-delta">${delta}<span>${doDia.length} venda(s) hoje</span></div>
      </div>
      <div class="pdv-day-stats">
        <button type="button" title="Ver as vendas de hoje" onclick="saleTab='historico';saleFilter='hoje';render()"><b>${doDia.length}</b><small>🛒 Vendas</small></button>
        <button type="button" title="Ver as vendas de hoje" onclick="saleTab='historico';saleFilter='hoje';render()"><b>${itensDia}</b><small>🧾 Itens</small></button>
        <button type="button" title="Ver as vendas de hoje" onclick="saleTab='historico';saleFilter='hoje';render()"><b>${saleHideValues ? 'R$ ••••' : money(ticket)}</b><small>💳 Ticket médio</small></button>
      </div>
    </section>
    <div class="pdv-tabs" role="tablist">
      <button type="button" class="${saleTab === 'pdv' ? 'active' : ''}" onclick="saleTab='pdv';render()">🛒 Nova venda${saleCartCount() ? ` <span class="pdv-tab-count">${saleCartCount()}</span>` : ''}</button>
      <button type="button" class="${saleTab === 'historico' ? 'active' : ''}" onclick="saleTab='historico';render()">🧾 Histórico de vendas</button>
    </div>
    ${saleTab === 'historico' ? saleHistoryHtml() : salePdvHtml()}
  </div>`;
}
function salePdvHtml() {
  const cats = [...new Set(DB.products.filter(p => p.active !== 0 && (p.category || '').trim()).map(p => p.category.trim()))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  if (saleCategory && !cats.includes(saleCategory)) saleCategory = '';
  return `
    <div class="pdv-search"><span aria-hidden="true">🔎</span>
      <input id="pdv-search" type="search" placeholder="Buscar produto por nome, código ou categoria…" value="${esc(saleSearch)}" autocomplete="off"
        oninput="saleSearch=this.value;drawPdvGrid();drawPdvSearchClear()">
      <button type="button" id="pdv-search-clear" class="pdv-search-clear" title="Limpar busca" aria-label="Limpar busca" style="display:${saleSearch ? '' : 'none'}"
        onclick="saleSearch='';document.getElementById('pdv-search').value='';drawPdvGrid();drawPdvSearchClear();document.getElementById('pdv-search').focus()">✕</button>
    </div>
    ${cats.length ? `<div class="pdv-pills" id="pdv-pills">
      <button type="button" class="pdv-pill ${!saleCategory ? 'active' : ''}" onclick="setSaleCategory('')">▦ Todos</button>
      ${cats.map(c => `<button type="button" class="pdv-pill ${saleCategory === c ? 'active' : ''}" onclick="setSaleCategory(this.dataset.cat)" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}
    </div>` : ''}
    <div class="pdv-grid" id="pdv-grid">${pdvGridHtml()}</div>
    <section class="pdv-cart" id="pdv-cart">${pdvCartHtml()}</section>`;
}
function drawPdvSearchClear() {
  const b = document.getElementById('pdv-search-clear');
  if (b) b.style.display = saleSearch ? '' : 'none';
}
function setSaleCategory(cat) {
  saleCategory = cat || '';
  document.querySelectorAll('#pdv-pills .pdv-pill').forEach(b => {
    b.classList.toggle('active', (b.dataset.cat || '') === saleCategory);
  });
  drawPdvGrid();
}
function pdvProducts() {
  const q = normalizeText(saleSearch).trim();
  return DB.products.filter(p => p.active !== 0)
    .filter(p => !saleCategory || (p.category || '').trim() === saleCategory)
    .filter(p => !q || normalizeText([p.name, p.category, p.sku].filter(Boolean).join(' ')).includes(q))
    .sort((a, b) => ((b.stock || 0) > 0) - ((a.stock || 0) > 0) || String(a.name).localeCompare(String(b.name), 'pt-BR'));
}
function pdvGridHtml() {
  const products = pdvProducts();
  if (!DB.products.some(p => p.active !== 0))
    return `<div class="pdv-empty">📦 Nenhum produto cadastrado ainda.<br><button type="button" class="btn" onclick="go('estoque')">Ir para o Estoque</button></div>`;
  if (!products.length)
    return `<div class="pdv-empty">🔎 Nenhum produto encontrado${saleSearch ? ' para “' + esc(saleSearch) + '”' : ''}.<br>
      <button type="button" class="btn ghost" onclick="saleSearch='';saleCategory='';render()">Ver todos os produtos</button></div>`;
  return products.map(p => {
    const stock = p.stock || 0;
    const inCart = saleCartQty(p.id);
    const out = stock <= 0;
    const full = !out && inCart >= stock;
    const badge = out ? '<span class="pdv-stock out">Sem estoque</span>'
      : stock <= (p.minStock || 0) ? `<span class="pdv-stock low">Estoque: ${stock} un ⚠️</span>`
      : `<span class="pdv-stock ok">Estoque: ${stock} un</span>`;
    return `<article class="pdv-card ${out ? 'is-out' : ''}">
      <div class="pdv-card-photo">${badge}${productIcon(p)}
        <button type="button" class="pdv-add" ${out || full ? 'disabled' : ''} aria-label="Adicionar ${esc(p.name)} ao carrinho"
          title="${out ? 'Produto sem estoque' : full ? 'Já está todo o estoque no carrinho' : 'Adicionar ao carrinho'}" onclick="addSaleItem(${p.id})">＋</button>
      </div>
      <b class="pdv-card-name">${esc(p.name)}</b>
      <small class="muted">${esc([p.category, p.sku ? 'Cód: ' + p.sku : ''].filter(Boolean).join(' · ') || ' ')}</small>
      <div class="pdv-card-foot"><b class="pdv-price">${money(p.priceCents)}</b>
      ${inCart ? `<span class="pdv-incart">🛒 ${inCart} no carrinho</span>` : ''}</div>
    </article>`;
  }).join('');
}
function drawPdvGrid() {
  const g = document.getElementById('pdv-grid');
  if (g) g.innerHTML = pdvGridHtml();
}
function pdvCartHtml() {
  const total = saleCartTotal();
  const count = saleCartCount();
  return `
    <div class="pdv-cart-head">
      <h3>🛒 Seu carrinho ${count ? `<span class="pdv-tab-count">${count} ${count === 1 ? 'item' : 'itens'}</span>` : ''}</h3>
      ${saleItems.length ? '<button type="button" class="pdv-clear" onclick="clearSaleCart()">🗑️ Limpar</button>' : ''}
    </div>
    ${saleItems.length ? `<div class="pdv-cart-items">${saleItems.map((i, ix) => {
      const p = DB.products.find(x => x.id === i.refId);
      const maxed = p && i.qty >= (p.stock || 0);
      return `<div class="pdv-cart-item">
        ${productIcon(p || i)}
        <div class="pdv-cart-item-main"><b>${esc(i.name)}</b><small class="muted">${money(i.unitCents)} un${maxed ? ' · todo o estoque' : ''}</small></div>
        <div class="pdv-stepper">
          <button type="button" aria-label="Diminuir quantidade de ${esc(i.name)}" title="${i.qty === 1 ? 'Remover do carrinho' : 'Diminuir'}" onclick="saleQty(${ix},-1)">−</button>
          <b>${i.qty}</b>
          <button type="button" aria-label="Aumentar quantidade de ${esc(i.name)}" title="${maxed ? 'Sem mais estoque' : 'Aumentar'}" ${maxed ? 'disabled' : ''} onclick="saleQty(${ix},1)">＋</button>
        </div>
        <b class="pdv-cart-line">${money(i.qty * i.unitCents)}</b>
        <button type="button" class="pdv-remove" aria-label="Remover ${esc(i.name)} do carrinho" title="Remover item" onclick="removeSaleItem(${ix})">✕</button>
      </div>`;
    }).join('')}</div>` : '<p class="muted pdv-cart-empty">Carrinho vazio — toque no <b>＋</b> de um produto para adicionar.</p>'}
    <div class="pdv-client">
      <label for="pdv-client">Cliente</label>
      <select id="pdv-client" onchange="saleClientId=this.value">
        <option value="">Consumidor</option>
        ${DB.clients.map(c => `<option value="${c.id}" ${String(saleClientId) === String(c.id) ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
      </select>
    </div>
    <div class="pdv-total-row"><span>Subtotal</span><b>${money(total)}</b></div>
    <div class="pdv-total-row grand"><span>TOTAL</span><b>${money(total)}</b></div>
    <p class="pdv-pay-label">Forma de pagamento</p>
    <div class="pdv-pays">${PAY_METHODS.map(m => `
      <button type="button" class="pdv-pay ${salePayMethod === m ? 'active' : ''}" aria-pressed="${salePayMethod === m}" onclick="setSalePay(this.dataset.m)" data-m="${esc(m)}">${SALE_PAY_ICONS[m] || '💳'} ${esc(m)}</button>`).join('')}
    </div>
    <button type="button" class="pdv-finish" ${!saleItems.length || saleSaving ? 'disabled' : ''} onclick="saveSale()">
      🛒 ${saleSaving ? 'Finalizando…' : 'Finalizar venda'} <span aria-hidden="true">→</span></button>`;
}
function drawPdvCart() {
  const c = document.getElementById('pdv-cart');
  if (c) c.innerHTML = pdvCartHtml();
}
function setSalePay(method) {
  salePayMethod = method;
  document.querySelectorAll('.pdv-pay').forEach(b => {
    const on = b.dataset.m === method;
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', String(on));
  });
}
function addSaleItem(productId) {
  const p = DB.products.find(x => x.id === productId);
  if (!p) return;
  if ((p.stock || 0) <= 0) return notifyUser('“' + p.name + '” está sem estoque.');
  const existing = saleItems.find(x => x.refId === p.id);
  if (existing && existing.qty >= (p.stock || 0)) return notifyUser('Todo o estoque de “' + p.name + '” já está no carrinho.');
  if (existing) existing.qty++;
  else saleItems.push({kind: 'produto', refId: p.id, name: p.name, qty: 1, unitCents: p.priceCents});
  drawPdvCart(); drawPdvGrid();
}
function saleQty(ix, delta) {
  const i = saleItems[ix]; if (!i) return;
  const p = DB.products.find(x => x.id === i.refId);
  const next = i.qty + delta;
  if (next < 1) { saleItems.splice(ix, 1); }
  else if (p && next > (p.stock || 0)) { notifyUser('Só há ' + (p.stock || 0) + ' un de “' + i.name + '” em estoque.'); return; }
  else i.qty = next;
  drawPdvCart(); drawPdvGrid();
}
function removeSaleItem(ix) {
  saleItems.splice(ix, 1);
  drawPdvCart(); drawPdvGrid();
}
function clearSaleCart() {
  saleItems = [];
  drawPdvCart(); drawPdvGrid();
}
function saleForm() {
  saleTab = 'pdv';
  if (page === 'vendas') render(); else go('vendas');
  setTimeout(() => { const s = document.getElementById('pdv-search'); if (s) s.focus(); }, 80);
}
function saleHistoryHtml() {
  const month = monthKeyOffset(0);
  const sales = DB.sales.filter(s => saleFilter === 'mes' ? (s.date || '').startsWith(month)
    : saleFilter === 'hoje' ? s.date === today() : true);
  const total = sales.reduce((s, v) => s + (v.totalCents || 0), 0);
  return `
    <div class="pdv-pills">
      <button type="button" class="pdv-pill ${!saleFilter ? 'active' : ''}" onclick="saleFilter='';render()">Todas as vendas</button>
      <button type="button" class="pdv-pill ${saleFilter === 'hoje' ? 'active' : ''}" onclick="saleFilter='hoje';render()">Hoje</button>
      <button type="button" class="pdv-pill ${saleFilter === 'mes' ? 'active' : ''}" onclick="saleFilter='mes';render()">Vendas do mês</button>
    </div>
    <p class="muted small">${sales.length} venda(s)${saleFilter === 'mes' ? ' neste mês' : saleFilter === 'hoje' ? ' hoje' : ''} · total ${money(total)}</p>
    <div class="pdv-history">
    ${sales.slice().sort((a, b) => b.id - a.id).map(s => `
      <article class="pdv-sale-card">
        <div class="pdv-sale-head"><b>Venda #${s.id}</b><span class="muted small">${fmtDate(s.date)}</span>
          <b class="pdv-sale-total">${money(s.totalCents)}</b></div>
        <div class="pdv-sale-meta">${s.clientId
          ? `<button type="button" class="clickable-text" title="Abrir histórico do cliente" onclick="clientHistory(${s.clientId})">👤 ${esc(clientName(s.clientId))}</button>`
          : '<span>👤 Consumidor</span>'}<span class="muted">· ${esc(s.paymentMethod || '')}</span></div>
        <p class="pdv-sale-items">${(s.items || []).map(i => esc(i.name) + ' ×' + i.qty).join(', ')}</p>
        <div class="pdv-sale-actions">
          <button type="button" class="btn small" onclick="saleDetail(${s.id})">👁️ Abrir</button>
          <button type="button" class="btn small ghost" onclick="printSale(${s.id},'termica')">${icon('print', 18)}<span>Cupom</span></button>
          <button type="button" class="btn small ghost" onclick="printSale(${s.id},'a4')">A4</button>
        </div>
      </article>`).join('') || `<div class="pdv-empty">${saleFilter === 'mes' ? 'Nenhuma venda neste mês.' : saleFilter === 'hoje' ? 'Nenhuma venda hoje ainda. Bora vender! 🛒' : 'Nenhuma venda ainda.'}<br>
        <button type="button" class="btn" onclick="saleTab='pdv';render()">＋ Nova venda</button></div>`}
    </div>`;
}
function saleDetail(id) {
  const s = DB.sales.find(x => x.id === id); if (!s) return;
  modal(`<h2>Venda #${s.id}</h2>
  <p>${fmtDate(s.date)} · ${s.clientId ? `<button type="button" class="clickable-text" onclick="clientHistory(${s.clientId})"><b>${esc(clientName(s.clientId))}</b></button>` : '<b>Consumidor</b>'} · ${esc(s.paymentMethod || '')}</p>
  <table><tr><th>Item</th><th>Qtd</th><th>Valor</th></tr>
  ${(s.items || []).map(i => `<tr><td><div class="rowflex">${productIcon(DB.products.find(x => x.id === i.refId) || i)}<span>${esc(i.name)}</span></div></td><td>${i.qty}</td><td>${money(i.qty * i.unitCents)}</td></tr>`).join('')}
  <tr><td><b>Total</b></td><td></td><td><b>${money(s.totalCents)}</b></td></tr></table>
  <p class="rowflex" style="flex-wrap:wrap;margin-top:16px">
    <button class="btn" onclick="printSale(${s.id},'termica')">🧾 Cupom 80mm</button>
    <button class="btn" onclick="printSale(${s.id},'a4')">🖨️ Imprimir A4</button>
    <button class="btn ghost" onclick="closeModal()">Fechar</button></p>`);
}
async function saveSale() {
  if (saleSaving) return;
  if (!saleItems.length) return notifyUser('Adicione pelo menos um produto.');
  for (const i of saleItems) {
    const p = DB.products.find(x => x.id === i.refId);
    if (p && i.qty > (p.stock || 0)) return notifyUser('Estoque insuficiente de “' + i.name + '”: há ' + (p.stock || 0) + ' un.');
  }
  saleSaving = true; drawPdvCart();
  try {
    const total = saleCartTotal();
    const clientId = +saleClientId || null;
    const items = saleItems.map(i => ({...i}));
    const sale = await api('/api/col/sales', {method: 'POST', body: JSON.stringify({date: today(), clientId, items, totalCents: total, paymentMethod: salePayMethod})});
    for (const i of items) {
      const p = DB.products.find(x => x.id === i.refId);
      if (p) { p.stock = Math.max(0, p.stock - i.qty); await api('/api/col/products', {method: 'POST', body: JSON.stringify(p)});
        await api('/api/col/stock_moves', {method: 'POST', body: JSON.stringify({productName: p.name, qty: -i.qty, reason: 'Venda #' + sale.id, date: today()})}); }
    }
    await api('/api/col/finance', {method: 'POST', body: JSON.stringify({kind: 'receita', category: 'Venda', description: 'Venda #' + sale.id, amountCents: total, dueDate: today(), paidDate: today(), paymentMethod: salePayMethod, clientId, orderId: null, saleId: sale.id, notes: ''})});
    saleItems = []; saleClientId = ''; salePayMethod = 'Pix';
    await loadAll(); render();
    modal(`<div class="pdv-success"><div class="pdv-success-ic">✅</div>
      <h2>Venda #${sale.id} finalizada!</h2>
      <p class="pdv-success-total">${money(total)}</p>
      <p class="muted">Estoque baixado e lançamento criado no Financeiro.</p>
      <p class="rowflex" style="flex-wrap:wrap;justify-content:center;margin-top:16px">
        <button class="btn" onclick="printSale(${sale.id},'termica')">🧾 Cupom 80mm</button>
        <button class="btn ghost" onclick="printSale(${sale.id},'a4')">🖨️ A4</button>
        <button class="btn big" onclick="closeModal();saleForm()">＋ Nova venda</button></p></div>`);
  } catch (e) {
    notifyUser('Não consegui finalizar a venda. Confira a conexão e tente de novo — o carrinho foi mantido.');
  } finally {
    saleSaving = false; drawPdvCart();
  }
}

// ---------- Financeiro ----------
let financeFilter = '';
let finMonthKey = '';
let finHideValues = false;
function finSelectedMonth() { return /^\d{4}-\d{2}$/.test(finMonthKey) ? finMonthKey : monthKeyOffset(0); }
function finMonthShift(key, delta) {
  const [y, m] = String(key).split('-').map(Number);
  const d = new Date(y, (m || 1) - 1 + delta, 1);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
}
function finMonthLong(key) {
  const [y, m] = String(key).split('-').map(Number);
  return new Date(y, (m || 1) - 1, 1).toLocaleDateString('pt-BR', {month: 'long', year: 'numeric'});
}
function scrollFinanceList() {
  setTimeout(() => { const el = document.getElementById('fin-list-anchor'); if (el) el.scrollIntoView({behavior: 'smooth', block: 'start'}); }, 60);
}
function setFinanceFilter(filter, scroll) {
  financeFilter = filter || '';
  render();
  if (scroll !== false) scrollFinanceList();
}
function selectFinanceMonth(key, filter) {
  finMonthKey = key;
  financeFilter = filter === undefined ? 'mes' : filter;
  closeModal();
  render();
  scrollFinanceList();
}
function shiftFinanceMonth(delta) { selectFinanceMonth(finMonthShift(finSelectedMonth(), delta), 'mes'); }
function financeMonthPicker() {
  const keys = new Set();
  for (let i = 0; i < 12; i++) keys.add(monthKeyOffset(-i));
  DB.finance.forEach(f => ['paidDate', 'dueDate'].forEach(k => {
    if (/^\d{4}-\d{2}/.test(f[k] || '')) keys.add(String(f[k]).slice(0, 7));
  }));
  const sorted = [...keys].sort().reverse().slice(0, 24);
  modal(`<h2>📅 Escolher o mês</h2>
  <p class="muted small">Toque num mês para ver o saldo, as entradas, as saídas e os lançamentos baixados dele.</p>
  <div class="fin-month-list">${sorted.map(k => { const fm = financeMonth(k); const sel = k === finSelectedMonth();
    return `<button type="button" class="fin-month-option ${sel ? 'active' : ''}" onclick="selectFinanceMonth('${k}','mes')" aria-pressed="${sel}">
      <span><b>${esc(finMonthLong(k))}</b><small>Entradas ${finMoney(fm.entradas)} · Saídas ${finMoney(fm.saidas)}</small></span>
      <b class="${fm.saldo >= 0 ? 'in' : 'out'}">${finMoney(fm.saldo)}</b>${sel ? '<span aria-hidden="true">✓</span>' : ''}</button>`; }).join('')}</div>
  <p class="rowflex" style="margin-top:14px"><button type="button" class="btn ghost" onclick="closeModal()">Cancelar</button></p>`);
}
try { finHideValues = localStorage.getItem('finHideValues') === '1'; } catch (e) {}
function toggleFinValues() {
  finHideValues = !finHideValues;
  try { localStorage.setItem('finHideValues', finHideValues ? '1' : '0'); } catch (e) {}
  render();
  showSystemToast(finHideValues ? 'Valores escondidos 🙈 Toque no olho para mostrar.' : 'Valores visíveis 👁️', 'success');
}
function finMoney(c) { return finHideValues ? 'R$ ••••••' : money(c); }
function viewFinanceiro() {
  const open = DB.finance.filter(f => !f.paidDate);
  const recList = open.filter(f => f.kind === 'receita');
  const pagList = open.filter(f => f.kind === 'despesa');
  const rec = recList.reduce((s, f) => s + f.amountCents, 0);
  const pag = pagList.reduce((s, f) => s + f.amountCents, 0);
  const month = finSelectedMonth();
  const prevKey = finMonthShift(month, -1);
  const cur = financeMonth(month);
  const prev = financeMonth(prevKey);
  const monthName = finMonthLong(month);
  const monthShort = monthLabel(month);
  const [selY, selM] = month.split('-').map(Number);
  const monthOnly = new Date(selY, selM - 1, 1).toLocaleDateString('pt-BR', {month: 'long'});
  const lastDay = new Date(selY, selM, 0).getDate();
  const isCurrentMonth = month === monthKeyOffset(0);
  const recVencList = recList.filter(f => f.dueDate && f.dueDate < today());
  const pagVencList = pagList.filter(f => f.dueDate && f.dueDate < today());
  const matches = f => !financeFilter
    || (financeFilter === 'mes' && (f.paidDate || '').startsWith(month))
    || (financeFilter === 'entradas' && f.kind === 'receita' && (f.paidDate || '').startsWith(month))
    || (financeFilter === 'saidas' && f.kind === 'despesa' && (f.paidDate || '').startsWith(month))
    || (financeFilter === 'receber' && f.kind === 'receita' && !f.paidDate)
    || (financeFilter === 'pagar' && f.kind === 'despesa' && !f.paidDate)
    || (financeFilter === 'receber-vencidos' && f.kind === 'receita' && !f.paidDate && f.dueDate && f.dueDate < today())
    || (financeFilter === 'pagar-vencidos' && f.kind === 'despesa' && !f.paidDate && f.dueDate && f.dueDate < today())
    || (financeFilter === 'vencidos' && !f.paidDate && f.dueDate && f.dueDate < today())
    || (financeFilter.startsWith('method:') && (f.paymentMethod || '') === financeFilter.slice(7));
  const filterLabels = {'': 'todos', mes: 'baixados de ' + monthShort, entradas: 'entradas de ' + monthShort,
    saidas: 'saídas de ' + monthShort, receber: 'a receber', pagar: 'a pagar', vencidos: 'vencidos',
    'receber-vencidos': 'a receber vencidos', 'pagar-vencidos': 'a pagar vencidos'};
  const filterLabel = filterLabels[financeFilter] || (financeFilter.startsWith('method:') ? financeFilter.slice(7) : financeFilter);
  const list = DB.finance.filter(matches).slice().sort((a, b) => (a.dueDate || '') < (b.dueDate || '') ? -1 : 1);
  const pill = (value, label) => `<button type="button" class="fin-pill ${financeFilter === value ? 'active' : ''}" aria-pressed="${financeFilter === value}" onclick="setFinanceFilter('${value}')">${label}</button>`;
  const months = [];
  for (let i = 5; i >= 0; i--) {
    const key = monthKeyOffset(-i);
    months.push(Object.assign({key, label: monthLabel(key), current: i === 0}, financeMonth(key)));
  }
  const maxFlow = Math.max(1, ...months.map(m => Math.max(m.entradas, m.saidas)));
  const statusOf = f => f.paidDate
    ? {label: f.kind === 'receita' ? '✓ Recebido' : '✓ Pago', cls: 'ok', filter: 'mes'}
    : (f.dueDate && f.dueDate < today()
      ? {label: '⏰ Vencido', cls: 'bad', filter: 'vencidos'}
      : {label: f.kind === 'receita' ? '◷ A receber' : '◷ A pagar', cls: 'warn', filter: f.kind === 'receita' ? 'receber' : 'pagar'});
  const iconOf = f => /pix/i.test(f.paymentMethod || '') ? '◆'
    : /cart/i.test(f.paymentMethod || '') ? '💳'
    : /boleto/i.test(f.paymentMethod || '') ? '🧾'
    : /dinheiro/i.test(f.paymentMethod || '') ? '💵'
    : (f.kind === 'receita' ? '↓' : '↑');
  $('#page').innerHTML = `<div class="fin-wrap">
  <div class="fin-head"><span class="muted">Acompanhe suas entradas e saídas</span>
    <span class="fin-month-nav">
      <button type="button" class="fin-month-arrow" onclick="shiftFinanceMonth(-1)" title="Mês anterior" aria-label="Mês anterior">‹</button>
      <button type="button" class="fin-month" onclick="financeMonthPicker()" title="Escolher o mês" aria-label="Escolher o mês">📅 ${esc(monthName)} ▾</button>
      <button type="button" class="fin-month-arrow" onclick="shiftFinanceMonth(1)" title="Próximo mês" aria-label="Próximo mês" ${isCurrentMonth ? 'disabled' : ''}>›</button>
    </span></div>
  <section class="fin-balance">
    <div class="fin-balance-top"><button type="button" class="fin-balance-label" onclick="toggleFinValues()" title="${finHideValues ? 'Mostrar valores' : 'Esconder valores'}">${finHideValues ? '🙈' : '👁'} Saldo de ${esc(monthOnly)}</button>
      <button type="button" class="fin-eye" onclick="toggleFinValues()" title="${finHideValues ? 'Mostrar valores' : 'Esconder valores'}" aria-label="${finHideValues ? 'Mostrar valores' : 'Esconder valores'}" aria-pressed="${finHideValues}">${finHideValues ? '🙈' : '👁️'}</button></div>
    <button type="button" class="fin-balance-value" onclick="setFinanceFilter('mes')" title="Ver lançamentos baixados de ${esc(monthName)}">${finMoney(cur.saldo)}</button>
    <div class="fin-balance-delta"><button type="button" class="fin-delta-btn" onclick="selectFinanceMonth('${prevKey}','mes')" title="Ver ${esc(finMonthLong(prevKey))}">${deltaBadge(cur.saldo, prev.saldo)}</button><span class="fin-balance-period">01 a ${lastDay} de ${esc(monthOnly)}</span></div>
    <div class="fin-balance-io">
      <button type="button" class="${financeFilter === 'entradas' ? 'active' : ''}" aria-pressed="${financeFilter === 'entradas'}" onclick="setFinanceFilter('entradas')" title="Ver só as entradas de ${esc(monthName)}"><span class="fin-io-ic in">↓</span><span>Entradas<b>${finMoney(cur.entradas)}</b></span></button>
      <button type="button" class="${financeFilter === 'saidas' ? 'active' : ''}" aria-pressed="${financeFilter === 'saidas'}" onclick="setFinanceFilter('saidas')" title="Ver só as saídas de ${esc(monthName)}"><span class="fin-io-ic out">↑</span><span>Saídas<b>${finMoney(cur.saidas)}</b></span></button>
    </div>
  </section>
  <div class="fin-duo">
    <div class="fin-mini in ${financeFilter === 'receber' || financeFilter === 'receber-vencidos' ? 'active' : ''}">
      <button type="button" class="fin-mini-main" aria-pressed="${financeFilter === 'receber'}" onclick="setFinanceFilter('receber')" title="Ver contas a receber">
        <span class="fin-mini-top"><span class="fin-io-ic in">↓</span> A receber</span>
        <span class="fin-mini-value in">${finMoney(rec)}</span>
        <span class="fin-mini-sub">● ${recList.length} lançamento(s) →</span></button>
      ${recVencList.length ? `<button type="button" class="fin-mini-late" aria-pressed="${financeFilter === 'receber-vencidos'}" onclick="setFinanceFilter('receber-vencidos')" title="Ver só os vencidos a receber">⚠️ ${recVencList.length} vencido(s) · ${finMoney(recVencList.reduce((s, f) => s + f.amountCents, 0))} — ver →</button>` : ''}
    </div>
    <div class="fin-mini out ${financeFilter === 'pagar' || financeFilter === 'pagar-vencidos' ? 'active' : ''}">
      <button type="button" class="fin-mini-main" aria-pressed="${financeFilter === 'pagar'}" onclick="setFinanceFilter('pagar')" title="Ver contas a pagar">
        <span class="fin-mini-top"><span class="fin-io-ic out">↑</span> A pagar</span>
        <span class="fin-mini-value out">${finMoney(pag)}</span>
        <span class="fin-mini-sub">● ${pagList.length} lançamento(s) →</span></button>
      ${pagVencList.length ? `<button type="button" class="fin-mini-late" aria-pressed="${financeFilter === 'pagar-vencidos'}" onclick="setFinanceFilter('pagar-vencidos')" title="Ver só os vencidos a pagar">⚠️ ${pagVencList.length} vencido(s) · ${finMoney(pagVencList.reduce((s, f) => s + f.amountCents, 0))} — ver →</button>` : ''}
    </div>
  </div>
  <section class="card fin-flow">
    <div class="fin-flow-head"><h3>Fluxo dos últimos meses</h3><button type="button" class="fin-flow-link" onclick="setFinanceFilter('mes')" title="Ver baixados de ${esc(monthName)}">Ver ${esc(monthShort)} ›</button></div>
    <div class="fin-legend"><button type="button" class="fin-legend-btn ${financeFilter === 'entradas' ? 'active' : ''}" aria-pressed="${financeFilter === 'entradas'}" onclick="setFinanceFilter('entradas')" title="Ver só as entradas de ${esc(monthName)}"><i class="dot in"></i>Entradas</button><button type="button" class="fin-legend-btn ${financeFilter === 'saidas' ? 'active' : ''}" aria-pressed="${financeFilter === 'saidas'}" onclick="setFinanceFilter('saidas')" title="Ver só as saídas de ${esc(monthName)}"><i class="dot out"></i>Saídas</button></div>
    <div class="fin-chart">${months.map(m => `<button type="button" class="fin-col ${m.current ? 'current' : ''} ${m.key === month ? 'selected' : ''}" aria-pressed="${m.key === month}" aria-label="Ver ${esc(finMonthLong(m.key))}: entradas ${finMoney(m.entradas)}, saídas ${finMoney(m.saidas)}, saldo ${finMoney(m.saldo)}" title="${esc(finMonthLong(m.key))} · entradas ${finMoney(m.entradas)} · saídas ${finMoney(m.saidas)} · saldo ${finMoney(m.saldo)} — toque para abrir este mês" onclick="selectFinanceMonth('${m.key}','mes')">
      <span class="fin-bars"><span class="fin-bar in" style="height:${Math.max(3, m.entradas / maxFlow * 100)}%"></span><span class="fin-bar out" style="height:${Math.max(3, m.saidas / maxFlow * 100)}%"></span></span>
      <span class="fin-col-label">${esc(m.label.split(' ')[0])}</span></button>`).join('')}</div>
    <p class="muted small" style="margin:8px 0 0">Valores já recebidos/pagos · toque num mês para abrir o saldo e os lançamentos dele.</p>
  </section>
  <button type="button" class="fin-new" onclick="financeForm()"><span class="fin-new-plus">＋</span> Novo lançamento</button>
  <div class="fin-pills" role="tablist" aria-label="Filtrar lançamentos">
    ${pill('', '▦ Todos')}${pill('mes', 'Baixados · ' + esc(monthShort))}${pill('entradas', '↓ Entradas')}${pill('saidas', '↑ Saídas')}${pill('receber', '● A receber')}${pill('pagar', '● A pagar')}${pill('vencidos', '⏰ Vencidos')}
    ${PAY_METHODS.map(m => pill('method:' + m, m)).join('')}
  </div>
  <div class="fin-list-head" id="fin-list-anchor"><p class="muted small">${list.length} lançamento(s) · ${esc(filterLabel)}</p>
    ${financeFilter ? '<button type="button" class="fin-clear" onclick="setFinanceFilter(\'\', false)" title="Limpar o filtro e ver todos">✕ Limpar filtro</button>' : ''}</div>
  <div class="fin-list">${list.map(f => { const st = statusOf(f); return `<article class="fin-item clickable" title="Abrir lançamento" onclick="financeForm(${f.id})">
    <span class="fin-item-ic ${f.kind === 'receita' ? 'in' : 'out'}">${iconOf(f)}</span>
    <span class="fin-item-main"><b>${esc(f.description)}</b>
      <small>${esc(f.category || (f.kind === 'receita' ? 'Receita' : 'Despesa'))}${f.clientId ? ' · ' + esc(clientName(f.clientId)) : ''}${f.paymentMethod ? ' · ' + esc(paymentLabel(f)) : ''}</small>
      <small class="${!f.paidDate && f.dueDate && f.dueDate < today() ? 'late' : 'muted'}">${f.paidDate ? '📅 Baixado em ' + fmtDate(f.paidDate) : (f.dueDate && f.dueDate < today() ? '⏰ Venceu em ' + fmtDate(f.dueDate) : '📅 Vence em ' + fmtDate(f.dueDate))}</small></span>
    <span class="fin-item-right"><b class="${f.kind === 'receita' ? 'in' : 'out'}">${f.kind === 'receita' ? '+ ' : '− '}${finMoney(f.amountCents)}</b>
      <button type="button" class="badge badge-btn ${st.cls}" title="Filtrar: ${esc(st.label)}" onclick="event.stopPropagation();setFinanceFilter('${st.filter}')">${st.label}</button>
    </span>
    <span class="fin-item-actions">${!f.paidDate ? `<button type="button" class="btn small btn-money" title="Baixar / receber" onclick="event.stopPropagation();payFinance(${f.id})">${icon('money', 16)}<span>Baixar</span></button>` : ''}
      <button type="button" class="btn small ghost" title="Editar lançamento" onclick="event.stopPropagation();financeForm(${f.id})">${icon('edit', 15)}<span>Editar</span></button></span>
  </article>`; }).join('') || `<div class="card fin-empty"><p class="muted" style="margin:0 0 12px">Nenhum lançamento em “${esc(filterLabel)}”.</p><p class="rowflex" style="flex-wrap:wrap;margin:0"><button type="button" class="btn big" onclick="financeForm()">＋ Novo lançamento</button>${financeFilter ? '<button type="button" class="btn ghost" onclick="setFinanceFilter(\'\', false)">Ver todos</button>' : ''}</p></div>`}</div>
  ${isAdmin() ? `<section class="card fin-zero">
    <h3>🧹 Zerar financeiro</h3>
    <p class="muted small">Apaga <b>somente os lançamentos financeiros</b> (a receber, a pagar e baixados) para começar do zero.
    OS, clientes, estoque, vendas, configurações e usuários são <b>preservados</b>.
    Antes de apagar, o sistema gera e baixa um <b>backup automático completo</b> e pede a confirmação digitando <b>ZERAR</b>.</p>
    <button type="button" class="btn danger" onclick="zerarFinanceiro()">🧹 Zerar financeiro…</button>
  </section>` : ''}
  </div>`;
}
function zerarFinanceiro() {
  if (!isAdmin()) return notifyUser('Só o administrador pode zerar o financeiro.');
  const total = DB.finance.length;
  const abertos = DB.finance.filter(f => !f.paidDate).length;
  const baixados = total - abertos;
  modal(`<h2>🧹 Zerar financeiro</h2>
  <p>Você vai apagar <b>todos os ${total} lançamento(s) financeiro(s)</b> (${abertos} em aberto · ${baixados} baixado(s)): a receber, a pagar e baixados.</p>
  <p>✅ <b>Preservados:</b> ordens de serviço, clientes, estoque, vendas, configurações e usuários.<br>
  💾 Antes de apagar, o sistema gera um <b>backup automático completo</b> (fica em Configurações → Backup) e <b>baixa o arquivo</b> para você guardar.<br>
  📜 A ação fica registrada nos Logs.</p>
  <p class="muted small">Para confirmar, digite <b>ZERAR</b> abaixo. Quem confirma e executa é você, logado como administrador.</p>
  <div><label>Digite ZERAR para confirmar</label>
  <input id="f-zerar-confirm" type="text" autocomplete="off" autocapitalize="characters" placeholder="ZERAR"
    oninput="document.getElementById('zerar-run-btn').disabled = this.value.trim().toUpperCase() !== 'ZERAR'"></div>
  <p class="rowflex" style="margin-top:16px;flex-wrap:wrap">
    <button type="button" class="btn danger big" id="zerar-run-btn" disabled onclick="executarZerarFinanceiro()">Zerar financeiro agora</button>
    <button type="button" class="btn ghost" onclick="closeModal()">Cancelar</button></p>`);
  setTimeout(() => { const e = document.getElementById('f-zerar-confirm'); if (e) e.focus(); }, 50);
}
async function executarZerarFinanceiro() {
  const input = document.getElementById('f-zerar-confirm');
  const btn = document.getElementById('zerar-run-btn');
  if (!input || input.value.trim().toUpperCase() !== 'ZERAR') return notifyUser('Digite ZERAR para confirmar.');
  if (btn) { btn.disabled = true; btn.textContent = 'Gerando backup e zerando…'; }
  try {
    const r = await api('/api/financeiro/zerar', {method: 'POST', body: JSON.stringify({confirm: 'ZERAR'})});
    closeModal();
    if (r.backupFile) {
      const a = document.createElement('a');
      a.href = '/api/backup/download?file=' + encodeURIComponent(r.backupFile);
      a.download = r.backupFile;
      document.body.appendChild(a); a.click(); a.remove();
    }
    financeFilter = '';
    await loadAll(); render();
    notifyUser('Financeiro zerado! 🧹✅\n\n' + r.removed + ' lançamento(s) apagado(s). OS, clientes, estoque e vendas preservados.\nBackup de segurança: ' + r.backupFile + ' (baixado agora e guardado em Configurações → Backup).');
  } catch (e) {
    if (btn) { btn.disabled = false; btn.textContent = 'Zerar financeiro agora'; }
    notifyUser('Não consegui zerar: ' + (e && e.message ? e.message : 'erro desconhecido') + '\nNada foi apagado sem o backup.');
  }
}
function financeForm(id) {
  const f = id ? DB.finance.find(x => x.id === id) : {kind: 'receita', dueDate: today()};
  modal(`<h2>${id ? 'Editar lançamento' : 'Novo lançamento'}</h2><div class="form-grid">
    <div><label>Tipo</label><select id="f-kind"><option value="receita" ${f.kind === 'receita' ? 'selected' : ''}>Receita</option><option value="despesa" ${f.kind === 'despesa' ? 'selected' : ''}>Despesa</option></select></div>
    ${field('description', 'Descrição', f.description)}${field('category', 'Categoria', f.category)}
    ${field('amount', 'Valor (R$)', ((f.amountCents || 0) / 100).toFixed(2).replace('.', ','))}
    ${field('dueDate', 'Vencimento', f.dueDate, 'date')}${field('paidDate', 'Data da baixa (vazio = aberto)', f.paidDate, 'date')}
    <div><label>Forma de pagamento</label><select id="f-paymentMethod">${[...new Set([...PAY_METHODS, f.paymentMethod].filter(Boolean))].map(m => `<option ${m === f.paymentMethod ? 'selected' : ''}>${m}</option>`).join('')}</select></div>
  </div>
  <p class="rowflex" style="margin-top:16px"><button class="btn big" onclick="saveFinance(${id || 0})">Salvar</button>
  ${id ? `<button class="btn danger" onclick="delCol('finance',${id})">Excluir</button>` : ''}
  <button class="btn ghost" onclick="closeModal()">Cancelar</button></p>`);
}
async function saveFinance(id) {
  const old = id ? DB.finance.find(x => x.id === id) : {};
  await api('/api/col/finance', {method: 'POST', body: JSON.stringify(Object.assign({}, old, {
    id: id || undefined, kind: val('kind'), description: val('description'), category: val('category'),
    amountCents: cents(val('amount')), dueDate: val('dueDate'), paidDate: val('paidDate'), paymentMethod: val('paymentMethod')}))});
  closeModal(); await loadAll(); render();
  showSystemToast('Lançamento salvo ✅', 'success');
}
async function payFinance(id) {
  const f = DB.finance.find(x => x.id === id); if (!f) return;
  if (f.kind === 'receita' && f.orderId && !f.installmentNumber) return receiveOrder(f.orderId);
  f.paidDate = today();
  await api('/api/col/finance', {method: 'POST', body: JSON.stringify(f)});
  await loadAll(); render();
  showSystemToast((f.kind === 'receita' ? 'Recebido' : 'Pago') + ' e baixado ✅ ' + finMoney(f.amountCents), 'success');
}

// ---------- Relatórios ----------
let reportMonths = 0;
function reportPeriodLabel() {
  return {0: 'todo o histórico', 1: 'últimos 30 dias', 3: 'últimos 3 meses', 6: 'últimos 6 meses'}[reportMonths] || 'período selecionado';
}
function reportCutoff() {
  return reportMonths ? new Date(Date.now() - reportMonths * 30 * 86400000).toISOString().slice(0, 10) : '0000-01-01';
}
function orderServiceDays(o) {
  // Só mede com data de entrega de verdade: usar o prazo como entrega distorcia a média.
  if (!o.openedDate || !o.deliveredDate) return null;
  return Math.max(0, daysBetween(o.openedDate, o.deliveredDate));
}
function medianOf(values) {
  if (!values.length) return 0;
  const sorted = values.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}
function avgOf(values) { return values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0; }
function fmtDays(v) { return v.toLocaleString('pt-BR', {minimumFractionDigits: 1, maximumFractionDigits: 1}) + ' dias'; }

// Resumo só com números agregados para a IA: nenhum nome de cliente sai daqui.
// Definições explícitas para a IA não misturar prazo com entrega nem mês parcial com mês fechado.
function reportSummaryText() {
  const cutoff = reportCutoff();
  const hoje = today();
  const diaDoMes = Number(hoje.slice(8, 10));
  const statusCount = {};
  DB.orders.forEach(o => { statusCount[o.status] = (statusCount[o.status] || 0) + 1; });
  const abertas = DB.orders.filter(o => OPEN_STATUS.includes(o.status));
  const atrasadas = abertas.filter(o => o.dueDate && o.dueDate < hoje);
  const prontas = DB.orders.filter(o => o.status === 'pronta');
  const abertasNoPeriodo = DB.orders.filter(o => (o.openedDate || '') >= cutoff);
  // Entregues no período = data de ENTREGA dentro do período (não abertura, não prazo).
  const done = DB.orders.filter(o => o.status === 'entregue' && o.deliveredDate && o.deliveredDate >= cutoff);
  const entreguesSemData = DB.orders.filter(o => o.status === 'entregue' && !o.deliveredDate).length;
  const times = done.map(orderServiceDays).filter(v => v !== null);
  const ranges = [['mesmo dia', t => t === 0], ['1 a 2 dias', t => t >= 1 && t <= 2], ['3 a 5 dias', t => t >= 3 && t <= 5], ['mais de 5 dias', t => t > 5]]
    .map(([label, fn]) => `${label}: ${times.filter(fn).length} OS`).join('; ');
  const last6 = [];
  for (let i = 5; i >= 0; i--) {
    const key = monthKeyOffset(-i);
    const opened = DB.orders.filter(o => (o.openedDate || '').startsWith(key)).length;
    const delivered = DB.orders.filter(o => o.status === 'entregue' && (o.deliveredDate || '').startsWith(key)).length;
    const f = financeMonth(key);
    last6.push(`${monthLabel(key)}${i === 0 ? ` (mês atual, PARCIAL até o dia ${diaDoMes})` : ''}: ${opened} OS abertas, ${delivered} entregues, entradas ${money(f.entradas)}, saídas ${money(f.saidas)}, saldo ${money(f.saldo)}`);
  }
  const cur = financeMonth(monthKeyOffset(0));
  const prev = financeMonth(monthKeyOffset(-1));
  const receberVencido = DB.finance.filter(f => f.kind === 'receita' && !f.paidDate && f.dueDate && f.dueDate < hoje);
  const pagarVencido = DB.finance.filter(f => f.kind === 'despesa' && !f.paidDate && f.dueDate && f.dueDate < hoje);
  const receberAberto = DB.finance.filter(f => f.kind === 'receita' && !f.paidDate);
  const pagarAberto = DB.finance.filter(f => f.kind === 'despesa' && !f.paidDate);
  const soma = list => money(list.reduce((s, f) => s + (f.amountCents || 0), 0));
  const vendasMes = DB.sales.filter(v => (v.date || '').startsWith(monthKeyOffset(0)));
  const vendasPrev = DB.sales.filter(v => (v.date || '').startsWith(monthKeyOffset(-1)));
  const produtos = DB.products.filter(p => p.active !== 0);
  const estoqueBaixo = produtos.filter(p => (p.stock || 0) <= (p.minStock || 0));
  const estoqueZerado = produtos.filter(p => (p.stock || 0) <= 0);
  const valorEstoque = produtos.reduce((s, p) => s + (p.stock || 0) * (p.priceCents || 0), 0);
  const serviceMap = {};
  abertasNoPeriodo.forEach(o => (o.items || []).forEach(item => {
    if (item.kind && item.kind !== 'servico') return;
    const name = String(item.name || 'Serviço sem nome').trim();
    if (!serviceMap[name]) serviceMap[name] = {qty: 0, revenue: 0};
    serviceMap[name].qty += item.qty || 1;
    serviceMap[name].revenue += (item.qty || 1) * (item.unitCents || 0);
  }));
  const topServices = Object.entries(serviceMap).sort((a, b) => b[1].qty - a[1].qty || b[1].revenue - a[1].revenue).slice(0, 5);
  const ticketValues = done.map(orderTotal).filter(v => v > 0);
  const agingDays = abertas.map(o => Math.max(0, daysBetween(o.openedDate || hoje, hoje)));
  const linhas = [
    `RELATÓRIO — ${brandName().toUpperCase()}`,
    `Gerado em ${fmtDate(hoje)}. Período escolhido nos gráficos: ${reportPeriodLabel()}.`,
    `ATENÇÃO: o mês atual ainda não fechou (estamos no dia ${diaDoMes}); valores do mês atual são parciais e NÃO são comparáveis diretamente com o mês anterior fechado.`,
    `Definições: "entregue" usa a data de entrega; financeiro conta só valores já baixados (caixa); estoque é a foto de hoje.`,
    '',
    '1) SITUAÇÃO DE HOJE (foto atual, independente do período)',
    `- OS em aberto agora: ${abertas.length} (${Object.keys(STATUS).filter(s => OPEN_STATUS.includes(s)).map(s => `${STATUS[s]}: ${statusCount[s] || 0}`).join('; ')}).`,
    `- Dessas, atrasadas pelo prazo: ${atrasadas.length}. Prontas aguardando o cliente retirar: ${prontas.length}.`,
    `- OS abertas há 7 dias ou mais: ${agingDays.filter(d => d >= 7).length}. A mais antiga está aberta há ${agingDays.length ? Math.max(...agingDays) : 0} dias.`,
    `- Total histórico cadastrado: ${DB.orders.length} OS (${statusCount.entregue || 0} entregues, ${statusCount.cancelada || 0} canceladas).`,
    '',
    `2) DESEMPENHO NO PERÍODO (${reportPeriodLabel()})`,
    `- OS abertas no período: ${abertasNoPeriodo.length}. OS entregues no período: ${done.length}.`,
    times.length
      ? `- Tempo de atendimento das entregues com data: média ${fmtDays(avgOf(times))}, mediana ${fmtDays(medianOf(times))}, menor ${Math.min(...times)} dia(s), maior ${Math.max(...times)} dia(s), base de ${times.length} OS. Faixas: ${ranges}.`
      : '- Tempo de atendimento: sem OS entregue com data de entrega no período, não dá para medir.',
    ticketValues.length
      ? `- Valor das OS entregues no período: total ${money(ticketValues.reduce((a, b) => a + b, 0))}, ticket médio ${money(Math.round(avgOf(ticketValues)))} (base: ${ticketValues.length} OS com valor maior que zero).`
      : '- Valor das OS entregues no período: sem OS entregue com valor no período.',
    entreguesSemData ? `- Qualidade dos dados: ${entreguesSemData} OS entregue(s) sem data de entrega ficam fora das médias de tempo.` : '- Qualidade dos dados: todas as OS entregues têm data de entrega.',
    '',
    '3) ÚLTIMOS 6 MESES (OS por abertura/entrega e caixa já baixado)',
    ...last6.map(line => '- ' + line),
    '',
    '4) FINANCEIRO (caixa já baixado)',
    `- Mês atual PARCIAL até o dia ${diaDoMes}: entradas ${money(cur.entradas)}, saídas ${money(cur.saidas)}, saldo ${money(cur.saldo)}.`,
    `- Mês anterior FECHADO: entradas ${money(prev.entradas)}, saídas ${money(prev.saidas)}, saldo ${money(prev.saldo)}.`,
    `- A receber em aberto: ${receberAberto.length} lançamento(s), ${soma(receberAberto)}; já vencidos: ${receberVencido.length}, ${soma(receberVencido)}.`,
    `- A pagar em aberto: ${pagarAberto.length} lançamento(s), ${soma(pagarAberto)}; já vencidos: ${pagarVencido.length}, ${soma(pagarVencido)}.`,
    `- Vendas de produtos: mês atual parcial ${vendasMes.length} venda(s), ${money(vendasMes.reduce((s, v) => s + (v.totalCents || 0), 0))}; mês anterior fechado ${vendasPrev.length} venda(s), ${money(vendasPrev.reduce((s, v) => s + (v.totalCents || 0), 0))}.`,
    '',
    '5) ESTOQUE E SERVIÇOS',
    `- Produtos ativos: ${produtos.length}. Em estoque baixo ou zerado: ${estoqueBaixo.length} (sendo ${estoqueZerado.length} zerado(s)). Valor em estoque a preço de venda: ${money(valorEstoque)}.`,
    `- Serviços mais feitos nas OS abertas no período: ${topServices.length ? topServices.map(([name, v]) => `${name} (${v.qty}x, ${money(v.revenue)})`).join('; ') : 'nenhum serviço registrado no período'}.`
  ];
  return linhas.join('\n');
}
function iaInline(line) {
  return esc(line)
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>')
    .replace(/`([^`]+)`/g, '<code>$1</code>');
}
function iaSectionMeta(title) {
  const t = title.toLowerCase();
  if (/resumo/.test(t)) return ['📌', 'resumo'];
  if (/bom|positivo|destaque/.test(t)) return ['✅', 'bom'];
  if (/aten|preocup|risco|alerta/.test(t)) return ['⚠️', 'atencao'];
  if (/tend|gr[áa]fico|evolu/.test(t)) return ['📈', 'tendencia'];
  if (/a[çc][õo]es|pr[óo]ximos|recomenda/.test(t)) return ['🎯', 'acoes'];
  return ['✨', 'geral'];
}
function formatIaText(text) {
  const clean = String(text || '')
    .replace(/```[a-z]*\n?/gi, '')
    .replace(/\r/g, '')
    .trim();
  if (!clean) return '<p class="muted">A IA não devolveu texto.</p>';
  // Quebra em seções pelos títulos ## (ou **Título** / 1) Título em linha própria)
  const sections = [];
  let current = {title: '', lines: []};
  const push = () => { if (current.title || current.lines.some(l => l.trim())) sections.push(current); };
  clean.split('\n').forEach(raw => {
    const line = raw.trim();
    const head = line.match(/^#{1,4}\s+(.+)$/)
      || line.match(/^\*\*([^*]{3,60})\*\*:?$/)
      || line.match(/^\d+[.)]\s+([A-ZÀ-Ú][^:.]{2,55}):?$/);
    if (head && !/^[-•*]\s/.test(line)) {
      push();
      current = {title: head[1].replace(/\*\*/g, '').trim(), lines: []};
    } else if (!/^[-=_]{3,}$/.test(line)) {
      current.lines.push(raw);
    }
  });
  push();
  const renderLines = lines => {
    let html = '', list = null;
    const closeList = () => { if (list) { html += `</${list}>`; list = null; } };
    lines.forEach(raw => {
      const line = raw.trim();
      if (!line) { closeList(); return; }
      const bullet = line.match(/^[-•*]\s+(.+)$/);
      const numbered = line.match(/^\d+[.)]\s+(.+)$/);
      if (bullet || numbered) {
        const kind = numbered ? 'ol' : 'ul';
        if (list !== kind) { closeList(); html += `<${kind} class="ia-list">`; list = kind; }
        html += `<li>${iaInline((bullet || numbered)[1])}</li>`;
      } else {
        closeList();
        html += `<p>${iaInline(line)}</p>`;
      }
    });
    closeList();
    return html;
  };
  return sections.map(sec => {
    if (!sec.title) return `<div class="ia-section geral">${renderLines(sec.lines)}</div>`;
    const [ic, cls] = iaSectionMeta(sec.title);
    return `<section class="ia-section ${cls}">
      <h4><span class="ia-section-ic">${ic}</span>${esc(sec.title)}</h4>
      ${renderLines(sec.lines)}</section>`;
  }).join('');
}
function iaReportCard() {
  const saved = DB.settings && DB.settings.iaReportAnalysis;
  const configured = DB.ia && DB.ia.configured;
  const when = saved && saved.at ? new Date(saved.at).toLocaleString('pt-BR', {day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'}) : '';
  return `<div class="card ia-report-card" id="ia-report-card">
    <div class="ia-report-head">
      <span class="ia-report-ic">✨</span>
      <div class="ia-report-title"><h3>Análise dos relatórios com IA</h3>
      <p>A IA lê só os números agregados (OS, tempos, financeiro, estoque e serviços mais feitos) — nenhum nome de cliente é enviado — e aponta o que está bom, o que precisa de atenção e as próximas ações.</p></div>
      <button type="button" class="btn ia-btn ia-report-btn" id="ia-report-run" onclick="runReportIa()">${saved && saved.text ? '✨ Refazer análise' : '✨ Analisar com IA'}</button>
    </div>
    ${configured ? '' : `<div class="ia-warn">⚠️ A IA ainda não está configurada. Cole a chave da API do Google Gemini em <button type="button" class="clickable-text" onclick="goConfigIa()"><b>Configurações → Inteligência Artificial ›</b></button> e toque em Salvar. Depois volte aqui e toque em <b>Analisar com IA</b>.</div>`}
    <div id="ia-report-result">${saved && saved.text ? `
      <div class="ia-report-meta"><span>🕐 Última análise · ${esc(when)}${saved.period ? ' · ' + esc(saved.period) : ''}</span><span class="ia-report-saved">guardada para reabrir sem gastar a API</span></div>
      <div class="ia-report-text">${formatIaText(saved.text)}</div>
      <p class="rowflex" style="flex-wrap:wrap;margin-top:12px">
        <button type="button" class="btn ghost" onclick="copyReportIa()">📋 Copiar análise</button>
        <button type="button" class="btn ghost" onclick="runReportIa()">↻ Refazer</button>
      </p>` : `<div class="ia-report-empty"><span>📊</span><p><b>Nenhuma análise feita ainda.</b><br>Toque em <b>Analisar com IA</b> para ela monitorar os gráficos e relatórios com você.</p></div>`}
    </div>
  </div>`;
}
async function runReportIa() {
  const box = $('#ia-report-result');
  const btn = $('#ia-report-run');
  if (!(DB.ia && DB.ia.configured)) {
    if (box) box.innerHTML = `<div class="ia-warn">⚠️ A IA ainda não está configurada. Cole a chave da API do Google Gemini em <button type="button" class="clickable-text" onclick="goConfigIa()"><b>Configurações → Inteligência Artificial ›</b></button> e toque em Salvar. Depois volte aqui.</div>`;
    return;
  }
  if (btn) { btn.disabled = true; btn.innerHTML = '<span class="ia-spinner small" aria-hidden="true"></span> Analisando…'; }
  if (box) box.innerHTML = iaLoadingHtml('A IA está lendo os gráficos e relatórios…')
    + '<div class="ia-skeleton" aria-hidden="true"><i></i><i></i><i></i><i></i></div>';
  try {
    const r = await api('/api/ia', {method: 'POST', body: JSON.stringify({task: 'relatorio', text: reportSummaryText(), context: 'Relatórios e gráficos de ' + brandName() + ' — ' + reportPeriodLabel()})});
    const analysis = {text: r.result, at: new Date().toISOString(), period: reportPeriodLabel()};
    const settings = Object.assign({}, DB.settings, {iaReportAnalysis: analysis});
    await api('/api/settings', {method: 'POST', body: JSON.stringify(settings)});
    DB.settings = settings;
    render();
  } catch (e) {
    if (box) box.innerHTML = `<div class="ia-warn">⚠️ ${esc(e.message)} <button type="button" class="clickable-text" onclick="runReportIa()"><b>Tentar de novo</b></button></div>`;
    if (btn) { btn.disabled = false; btn.textContent = '✨ Analisar com IA'; }
  }
}
async function copyReportIa() {
  const saved = DB.settings && DB.settings.iaReportAnalysis;
  if (!saved || !saved.text) return;
  try {
    await navigator.clipboard.writeText(saved.text);
    notifyUser('Análise copiada! 📋');
  } catch (e) {
    const area = document.createElement('textarea');
    area.value = saved.text; document.body.appendChild(area); area.select();
    document.execCommand('copy'); area.remove();
    notifyUser('Análise copiada! 📋');
  }
}
function barRow(label, value, max, valueLabel, extraClass, barStyle, action) {
  const pctWidth = max > 0 ? Math.max(2, value / max * 100) : 0;
  const tag = action ? 'button' : 'div';
  return `<${tag} ${action ? `type="button" onclick="${action}" title="Abrir"` : ''} class="bar-row ${extraClass || ''} ${action ? 'clickable' : ''}"><span class="bar-label">${label}</span>
    <span class="bar-track"><span class="bar" style="width:${pctWidth}%${barStyle ? ';' + barStyle : ''}"></span></span>
    <b class="bar-value">${valueLabel}</b></${tag}>`;
}
function viewRelatorios() {
  const cutoff = reportCutoff();
  const done = DB.orders.filter(o => o.status === 'entregue' && o.deliveredDate && o.deliveredDate >= cutoff);
  const withTime = done.map(o => ({o, days: orderServiceDays(o)})).filter(x => x.days !== null);
  const times = withTime.map(x => x.days).sort((a, b) => a - b);
  const avg = avgOf(times);
  const median = medianOf(times);
  const ranges = [['Mesmo dia', t => t === 0], ['1–2 dias', t => t >= 1 && t <= 2], ['3–5 dias', t => t >= 3 && t <= 5], ['Mais de 5 dias', t => t > 5]]
    .map(([l, fn]) => [l, times.filter(fn).length]);
  const maxR = Math.max(1, ...ranges.map(x => x[1]));
  const byMonth = {};
  withTime.forEach(({o, days}) => { const m = o.openedDate.slice(0, 7); (byMonth[m] ||= []).push(days); });
  const monthEntries = Object.entries(byMonth).sort().slice(-12);
  const maxMonthAvg = Math.max(1, ...monthEntries.map(([, arr]) => avgOf(arr)));
  const aging = DB.orders.filter(o => OPEN_STATUS.includes(o.status))
    .map(o => ({o, days: daysBetween(o.openedDate || today(), today())})).sort((a, b) => b.days - a.days);
  const maxAging = Math.max(1, ...aging.map(a => a.days));
  const ticketValues = done.map(orderTotal).filter(v => v > 0);
  const ticketAvg = Math.round(avgOf(ticketValues));
  // Comparativo mês atual x mês anterior (pela data de entrega)
  const deliveredIn = key => DB.orders.filter(o => o.status === 'entregue' && (o.deliveredDate || '').startsWith(key));
  const curDone = deliveredIn(monthKeyOffset(0));
  const prevDone = deliveredIn(monthKeyOffset(-1));
  const curTimes = curDone.map(orderServiceDays).filter(v => v !== null);
  const prevTimes = prevDone.map(orderServiceDays).filter(v => v !== null);
  const curTicket = Math.round(avgOf(curDone.map(orderTotal).filter(v => v > 0)));
  const prevTicket = Math.round(avgOf(prevDone.map(orderTotal).filter(v => v > 0)));
  $('#page').innerHTML = `<div class="card"><div class="rowflex">
    ${[[0, 'Tudo'], [1, 'Mês atual'], [3, '3 meses'], [6, '6 meses']].map(([m, l]) =>
      `<button class="btn small ${reportMonths === m ? '' : 'ghost'}" onclick="reportMonths=${m};render()">${l}</button>`).join('')}
    <span class="muted small">Período dos gráficos: ${reportPeriodLabel()}</span></div></div>
  ${iaReportCard()}
  <div class="grid">
    <button type="button" class="card clickable summary-card" onclick="scrollToId('report-ranges')" title="Ver faixas de tempo"><span class="muted">Tempo médio</span><span class="kpi">${fmtDays(avg)}</span>
      <span class="small muted">Mês atual: ${curTimes.length ? fmtDays(avgOf(curTimes)) : 'sem entregas'}<br>${curTimes.length && prevTimes.length ? deltaBadge(avgOf(curTimes), avgOf(prevTimes), true) : '<span class="delta neutral">sem base de comparação</span>'}</span><span class="kpi-open">Ver faixas de tempo ›</span></button>
    <button type="button" class="card clickable summary-card" onclick="scrollToId('report-by-os')" title="Ver tempo por OS"><span class="muted">Mediana</span><span class="kpi">${fmtDays(median)}</span>
      <span class="small muted">Metade das OS fica pronta até esse tempo</span><span class="kpi-open">Ver tempo por OS ›</span></button>
    <button type="button" class="card clickable summary-card" onclick="scrollToId('report-by-os')" title="Ver tempo por OS"><span class="muted">Menor / maior</span><span class="kpi" style="font-size:24px">${times.length ? times[0] + ' / ' + times[times.length - 1] + ' dias' : '—'}</span>
      <span class="small muted">${times.length} OS com tempo medido</span><span class="kpi-open">Ver tempo por OS ›</span></button>
    <button type="button" class="card clickable summary-card" onclick="goOrders('entregue')" title="Ver OS entregues"><span class="muted">OS concluídas</span><span class="kpi">${done.length}</span>
      <span class="small muted">${done.length - withTime.length} sem data de fechamento (fora da média)<br>Entregues no mês: ${curDone.length} · ${deltaBadge(curDone.length, prevDone.length)}</span><span class="kpi-open">Ver OS entregues ›</span></button>
    <button type="button" class="card clickable summary-card" onclick="goFinance('mes')" title="Ver financeiro do mês"><span class="muted">Ticket médio</span><span class="kpi" style="font-size:26px">${money(ticketAvg)}</span>
      <span class="small muted">Mês atual: ${money(curTicket)}<br>${curTicket && prevTicket ? deltaBadge(curTicket, prevTicket) : '<span class="delta neutral">sem base de comparação</span>'}</span><span class="kpi-open">Ver financeiro do mês ›</span></button>
  </div>
  <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr))">
    <div class="card" id="report-ranges"><h3>Faixas de tempo</h3>
      <p class="chart-note">Quantidade de OS entregues por faixa · escala: maior faixa = ${maxR} OS</p>
      ${ranges.map(([l, n]) => barRow(l, n, maxR, `${n} OS${times.length ? ' · ' + Math.round(n / times.length * 100) + '%' : ''}`, '', '', "goOrders('entregue')")).join('')}</div>
    <div class="card"><h3>Tempo médio por mês</h3>
      <p class="chart-note">Dias da abertura até a entrega · escala: maior média = ${fmtDays(maxMonthAvg)}</p>
      ${monthEntries.map(([m, arr]) => barRow(
        esc(monthLabel(m)) + (m === monthKeyOffset(0) ? ' <em class="current-tag">atual</em>' : ''),
        avgOf(arr), maxMonthAvg, `${fmtDays(avgOf(arr))} · ${arr.length} OS`, m === monthKeyOffset(0) ? 'current' : '', '', "goOrders('entregue')")).join('') || '<p class="muted">Sem dados.</p>'}</div>
  </div>
  <div class="card" id="report-by-os"><h3>Tempo por OS entregue</h3>
    <p class="chart-note">Barras em dias · tempo médio do período: ${fmtDays(avg)} · maior tempo: ${times.length ? times[times.length - 1] : 0} dias</p>
    ${withTime.slice().sort((a, b) => b.days - a.days).map(({o, days}) =>
      barRow(`OS #${o.id} · ${esc(clientName(o.clientId))}`, days, Math.max(1, ...times), `${days} dia${days === 1 ? '' : 's'}`, '', '', `orderDetail(${o.id})`)).join('') || '<p class="muted">Sem OS entregues no período.</p>'}</div>
  <div class="card"><h3>⏳ OS abertas há mais tempo</h3>
    <p class="chart-note">Dias desde a abertura · atenção a partir de 7 dias</p>
    ${aging.map(({o, days}) =>
      barRow(`OS #${o.id} · ${esc(clientName(o.clientId))}`, days, maxAging,
        `${days} dias${days >= 7 ? ' <span class="badge bad">atenção</span>' : ''}`, '', 'background:linear-gradient(90deg,#ea580c,#fbbf24)', `orderDetail(${o.id})`)).join('') || '<p class="muted">Nenhuma OS aberta.</p>'}</div>
  ${defectRankingHtml()}`;
}



// ---------- Logs do sistema (só administrador) ----------
let logsData = null;
let logsLoading = false;
let logsFilter = { category: 'todos', level: 'todos', q: '' };
const LOG_CATS = [['todos', '📜', 'Todos'], ['login', '🔐', 'Logins'], ['os', '🧾', 'Ordens de serviço'],
  ['sync', '🔄', 'Sincronizações'], ['backup', '💾', 'Backups'], ['sistema', '⚙️', 'Sistema'], ['erro', '⛔', 'Erros']];
const LOG_LEVELS = { ok: ['✅', 'Sucesso'], info: ['ℹ️', 'Informação'], warn: ['⚠️', 'Atenção'], error: ['⛔', 'Erro'] };
function logCatMeta(cat) { return LOG_CATS.find(([id]) => id === cat) || ['sistema', '⚙️', cat || 'Sistema']; }
function logWhen(at) {
  const d = new Date(at);
  if (isNaN(d)) return '—';
  return d.toLocaleDateString('pt-BR') + ' às ' +
    d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}
function filteredLogs() {
  const items = (logsData && logsData.items) || [];
  const q = logsFilter.q.trim().toLowerCase();
  return items.filter(l =>
    (logsFilter.category === 'todos' || l.category === logsFilter.category) &&
    (logsFilter.level === 'todos' || l.level === logsFilter.level) &&
    (!q || (l.action + ' ' + l.message + ' ' + l.user + ' ' + (l.detail || '')).toLowerCase().includes(q)));
}
async function loadLogs() {
  if (logsLoading) return;
  logsLoading = true;
  try { logsData = await api('/api/logs?limit=500'); }
  catch (e) { logsData = { ok: false, total: 0, items: [], error: e.message }; }
  logsLoading = false;
  if (page === 'logs') paintLogs();
}
function setLogCategory(cat) { logsFilter.category = cat; paintLogs(); }
function setLogLevel(level) { logsFilter.level = level; paintLogs(); }
function setLogSearch(q) { logsFilter.q = q; paintLogs(); }
function downloadLogs() {
  const items = filteredLogs();
  if (!items.length) return notifyUser('Não há logs para baixar com esse filtro.');
  const text = items.map(l => '[' + logWhen(l.at) + '] [' + (LOG_LEVELS[l.level] || ['', l.level])[1] + '] [' +
    logCatMeta(l.category)[2] + '] ' + l.action + ' — ' + l.message + ' (usuário: ' + l.user + ')' +
    (l.detail ? '\n    ' + l.detail : '')).join('\n');
  const blob = new Blob(['Logs do Pio-Bancada — baixado em ' + logWhen(new Date().toISOString()) + '\n\n' + text + '\n'],
    { type: 'text/plain;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'logs-pio-bancada.txt';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
async function clearLogs() {
  if (!await askConfirm('Apagar todo o histórico de logs?\\n\\nIsso não apaga clientes, OS nem backups — só o registro de acontecimentos.')) return;
  try {
    await api('/api/logs/clear', { method: 'POST', body: '{}' });
    logsData = null;
    await loadLogs();
    notifyUser('Logs limpos! ✅');
  } catch (e) { notifyUser('Não consegui limpar os logs: ' + e.message); }
}
function paintLogs() {
  const box = $('#logs-body');
  if (!box) return;
  if (!logsData) { box.innerHTML = '<div class="card"><p class="muted">Carregando logs…</p></div>'; return; }
  if (logsData.error) {
    box.innerHTML = '<div class="card"><h3>⛔ Não consegui carregar os logs</h3><p class="muted">' +
      esc(logsData.error) + '</p><button class="btn" onclick="loadLogs()">↻ Tentar de novo</button></div>';
    return;
  }
  const items = logsData.items || [];
  const shown = filteredLogs();
  const count = cat => items.filter(l => l.category === cat).length;
  const errors = items.filter(l => l.level === 'error').length;
  const stat = (ic, label, n, cat) =>
    '<button type="button" class="card clickable summary-card logs-stat" onclick="setLogCategory(\'' + cat + '\')" title="Filtrar: ' + label + '">' +
    '<span class="muted">' + ic + ' ' + label + '</span><span class="kpi">' + n + '</span>' +
    '<span class="kpi-open">Ver ›</span></button>';
  box.innerHTML =
    '<div class="grid logs-stats">' +
      stat('📜', 'Registros', items.length, 'todos') +
      stat('🔐', 'Logins', count('login'), 'login') +
      stat('🧾', 'Ordens de serviço', count('os'), 'os') +
      stat('🔄', 'Sincronizações', count('sync'), 'sync') +
      stat('💾', 'Backups', count('backup'), 'backup') +
      stat('⛔', 'Erros', errors, 'erro') +
    '</div>' +
    '<div class="card logs-card"><div class="logs-head"><h3>📜 Acontecimentos recentes</h3>' +
      '<span class="muted small">Mostrando ' + shown.length + ' de ' + items.length +
      ' registro(s) · guarda os últimos ' + (logsData.max || 1000) + ' · senhas, chaves e tokens nunca são registrados</span></div>' +
    (shown.length
      ? '<div class="logs-list">' + shown.map(l => {
          const meta = logCatMeta(l.category);
          const level = LOG_LEVELS[l.level] || ['ℹ️', l.level];
          return '<article class="log-row log-level-' + esc(l.level) + '">' +
            '<span class="log-ic" aria-hidden="true">' + meta[1] + '</span>' +
            '<div class="log-main"><div class="log-title"><b>' + esc(l.action || meta[2]) + '</b>' +
            '<span class="badge log-badge-' + esc(l.level) + '">' + level[0] + ' ' + level[1] + '</span>' +
            '<span class="badge">' + esc(meta[2]) + '</span></div>' +
            '<p>' + esc(l.message) + '</p>' +
            (l.detail ? '<p class="muted small">' + esc(l.detail) + '</p>' : '') +
            '<small class="muted">🕐 ' + esc(logWhen(l.at)) + ' · 👤 ' + esc(l.user || 'sistema') + '</small>' +
            '</div></article>';
        }).join('') + '</div>'
      : '<div class="notify-empty"><span>📭</span><b>Nenhum log aqui</b><p>' +
        (items.length ? 'Nada com esse filtro/busca. Limpe o filtro para ver tudo.'
                      : 'Ainda não aconteceu nada registrado. Logins, OS, sincronizações, backups e erros vão aparecer aqui.') +
        '</p></div>') +
    '</div>';
  document.querySelectorAll('[data-log-cat]').forEach(btn =>
    btn.classList.toggle('sel', btn.dataset.logCat === logsFilter.category));
}
function viewLogs() {
  $('#page').innerHTML =
    '<div class="card logs-filters"><div class="rowflex" style="flex-wrap:wrap;gap:10px">' +
      '<div class="news-filters" role="group" aria-label="Filtrar logs por tipo">' +
      LOG_CATS.map(([id, ic, label]) =>
        '<button type="button" class="news-filter' + (logsFilter.category === id ? ' sel' : '') +
        '" data-log-cat="' + id + '" onclick="setLogCategory(\'' + id + '\')">' + ic + ' ' + label + '</button>').join('') +
      '</div></div>' +
      '<div class="form-grid logs-filter-grid">' +
        '<div><label>Buscar nos logs</label><input id="logs-q" type="search" placeholder="Ex.: OS #12, login, backup, erro…" value="' +
          esc(logsFilter.q) + '" oninput="setLogSearch(this.value)"></div>' +
        '<div><label>Nível</label><select id="logs-level" onchange="setLogLevel(this.value)">' +
          [['todos', 'Todos os níveis'], ['ok', '✅ Sucesso'], ['info', 'ℹ️ Informação'], ['warn', '⚠️ Atenção'], ['error', '⛔ Erro']]
            .map(([v, l]) => '<option value="' + v + '"' + (logsFilter.level === v ? ' selected' : '') + '>' + l + '</option>').join('') +
        '</select></div>' +
      '</div>' +
      '<p class="rowflex" style="flex-wrap:wrap;margin-bottom:0">' +
        '<button class="btn" onclick="loadLogs()">↻ Atualizar</button>' +
        '<button class="btn ghost" onclick="downloadLogs()">⬇️ Baixar logs (.txt)</button>' +
        '<button class="btn danger" onclick="clearLogs()">🗑️ Limpar logs</button>' +
      '</p></div>' +
    '<div id="logs-body"><div class="card"><p class="muted">Carregando logs…</p></div></div>';
  loadLogs();
}

// ---------- Configurações, temas, backup ----------
// ---------- Configurações por abas ----------
let configTab = 'emitente';
// Menu de Temas simples e limpo: só Banner, Ícones e Temas.
// Cards se editam no painel; os demais ajustes salvos continuam valendo.
let themeCategory = 'banner';
const THEME_CATEGORIES = [
  ['banner', '🖼️', 'Banner', 'Cartão principal da tela inicial'],
  ['icones', '🧩', 'Ícones', 'Menu, barra inferior e cartões'],
  ['principal', '🎨', 'Temas', 'Degradê e estilo visual']
];
const THEME_SECTION_CATEGORY = {
  'config-banner': 'banner', 'config-icones': 'icones',
  'config-temas': 'principal', 'config-estilo': 'principal'
};
function themeTreeNavHtml() {
  return `<nav class="card theme-tree" aria-label="Personalizar aparência">
    <h3>🎨 Personalizar</h3>
    <p class="muted small">Só o essencial, sem bagunça.</p>
    <div class="theme-tree-list">${THEME_CATEGORIES.map(([id, ic, label, desc]) => `
      <div class="theme-tree-item ${themeCategory === id ? 'open' : ''}">
        <button type="button" class="theme-cat-btn ${themeCategory === id ? 'active' : ''}" data-theme-cat-btn="${id}" aria-pressed="${themeCategory === id}" onclick="setThemeCategory('${id}')">
          <span class="theme-cat-ic">${ic}</span>
          <span class="theme-cat-text"><b>${label}</b><small>${desc}</small></span>
          <span class="theme-cat-chevron" aria-hidden="true">›</span>
        </button>
      </div>`).join('')}
    </div>
    <p class="muted small theme-tree-note">🃏 Os cards você arrasta, estica e colore direto no painel, em <b>Editar cards</b>.</p>
  </nav>`;
}
function setThemeCategory(id, sectionId) {
  if (!THEME_CATEGORIES.some(([x]) => x === id)) id = 'principal';
  themeCategory = id;
  document.querySelectorAll('.theme-cat-panel').forEach(panel => { panel.hidden = panel.dataset.themeCat !== id; });
  document.querySelectorAll('[data-theme-cat-btn]').forEach(btn => {
    const active = btn.dataset.themeCatBtn === id;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
    const item = btn.closest('.theme-tree-item');
    if (item) item.classList.toggle('open', active);
  });
  if (sectionId) {
    setTimeout(() => {
      const el = document.getElementById(sectionId);
      if (!el) return;
      el.scrollIntoView({behavior: 'smooth', block: 'start'});
      el.classList.remove('config-flash'); void el.offsetWidth; el.classList.add('config-flash');
    }, 60);
  } else if (window.innerWidth <= 900) {
    const content = document.querySelector('.theme-tree-content');
    if (content) setTimeout(() => content.scrollIntoView({behavior: 'smooth', block: 'start'}), 60);
  }
}
function goThemeSection(sectionId) {
  setThemeCategory(THEME_SECTION_CATEGORY[sectionId] || 'principal', sectionId);
}
const CONFIG_TABS = [
  ['emitente', '🏢 Emitente'], ['empresa', '⚙️ Empresa'], ['temas', '🎨 Temas'], ['usuarios', '👥 Usuários'],
  ['email', '✉️ E-mail'], ['whatsapp', '💬 WhatsApp'], ['pagamentos', '◆ Pagamentos'], ['ia', '✨ IA'],
  ['backup', '💾 Backup'], ['sincronizacao', '🔄 Sincronização'], ['telegram', '✈️ Telegram'], ['sobre', 'ℹ️ Sobre']
];
function configTabsHtml() {
  return `<div class="card config-head"><div class="center"><button type="button" class="logo-btn" onclick="go('painel')" title="Ir para o painel">${logoImg(96)}</button></div>
  <p class="center" style="margin:6px 0 2px">${versionBadge('version-config')}</p><p class="center muted small" style="margin:4px 0 12px">Tudo de configuração fica aqui, organizado por abas.</p>
  <nav class="config-tabs" aria-label="Abas de configurações">
    ${CONFIG_TABS.map(([id, label]) => `<button type="button" class="config-tab ${configTab === id ? 'active' : ''}" onclick="goConfigTab('${id}')">${label}</button>`).join('')}
  </nav></div>`;
}
function configPanel(id, html) {
  return `<section class="config-panel" data-config-tab="${id}" ${configTab === id ? '' : 'hidden'}>${html}</section>`;
}
function usersCardHtml() {
  const users = DB.users || [];
  const rows = users.map(u => `<tr>
    <td><b>${esc(u.name)}</b><br><span class="small muted">@${esc(u.username)}</span></td>
    <td><span class="badge">${esc(ROLE_LABELS[u.role] || u.role)}</span>${u.active ? '' : ' <span class="badge bad">desativado</span>'}
      <br><span class="small muted">${u.role === 'admin' ? 'Acesso total' : (u.permissions || []).map(x => PERM_LABELS[x] || x).join(', ')}</span></td>
    <td><div class="rowflex" style="flex-wrap:wrap;justify-content:flex-end">
      <button class="btn small" onclick="editUser('${esc(u.id)}')">${icon('edit',17)}<span>Editar</span></button>
      <button class="btn small danger" onclick="deleteUser('${esc(u.id)}')">${icon('trash',17)}<span>Excluir</span></button></div></td></tr>`).join('');
  return `<div class="card" id="config-usuarios"><h3>👥 Usuários do sistema</h3>
    <p class="muted small">Crie logins para quem trabalha com você, com permissões por área. O <b>administrador</b> (login <b>admin</b> ou em branco) continua com acesso total.
    As senhas ficam guardadas só como código embaralhado (hash) — nunca aparecem na tela, não vão para o backup nem sincronizam entre nuvem e PC.</p>
    <table><tr><th>Usuário</th><th>Papel e permissões</th><th></th></tr>
    <tr><td><b>Administrador</b><br><span class="small muted">@admin</span></td>
      <td><span class="badge">Administrador</span><br><span class="small muted">Acesso total, incluindo Configurações</span></td>
      <td><div class="rowflex" style="justify-content:flex-end"><button class="btn small ghost" onclick="myPasswordForm()">Trocar senha</button></div></td></tr>
    ${rows}</table>
    ${users.length ? '' : '<p class="muted">Nenhum usuário criado ainda. Crie o primeiro abaixo.</p>'}
    <h4 id="user-form-title">＋ Novo usuário</h4>
    <input type="hidden" id="f-userId" value="">
    <div class="form-grid">
      ${field('userName', 'Nome', '')}
      ${field('userUsername', 'Login (sem espaços)', '')}
      <div><label>Senha</label><input id="f-userPassword" type="password" autocomplete="new-password" placeholder="Mínimo 6 caracteres"></div>
      <div><label>Papel</label><select id="f-userRole" onchange="applyRolePreset(this.value)">
        <option value="tecnico">Técnico</option>
        <option value="atendimento">Atendimento</option>
        <option value="financeiro">Financeiro</option>
        <option value="admin">Administrador (acesso total)</option>
      </select></div>
    </div>
    <label>Permissões (áreas que este usuário pode abrir e alterar)</label>
    <div class="perm-grid">
      ${Object.entries(PERM_LABELS).map(([id, label]) => `<label class="sync-toggle perm-item"><input type="checkbox" class="user-perm" value="${id}" ${ROLE_PRESETS_JS.tecnico.includes(id) ? 'checked' : ''}> <span>${label}</span></label>`).join('')}
    </div>
    <label class="sync-toggle"><input type="checkbox" id="f-userActive" checked> <span>Usuário ativo (desmarque para bloquear o login sem excluir)</span></label>
    <p class="rowflex" style="flex-wrap:wrap;margin-top:14px">
      <button class="btn big" onclick="saveUser()">Salvar usuário</button>
      <button class="btn ghost" onclick="clearUserForm()">Limpar / novo</button></p>
    <p class="muted small">Para entrar, a pessoa digita o login e a senha dela na tela inicial. Quem não é administrador não vê Configurações nem mexe em backup, sincronização, IA, Telegram e usuários.</p></div>`;
}
function applyRolePreset(role) {
  const perms = ROLE_PRESETS_JS[role] || [];
  document.querySelectorAll('.user-perm').forEach(c => { c.checked = perms.includes(c.value); });
}
function clearUserForm() {
  const set = (id, v) => { const e = document.getElementById(id); if (e) e.value = v; };
  set('f-userId', ''); set('f-userName', ''); set('f-userUsername', ''); set('f-userPassword', '');
  set('f-userRole', 'tecnico'); applyRolePreset('tecnico');
  const a = document.getElementById('f-userActive'); if (a) a.checked = true;
  const t = document.getElementById('user-form-title'); if (t) t.textContent = '＋ Novo usuário';
}
function editUser(id) {
  const u = (DB.users || []).find(x => String(x.id) === String(id)); if (!u) return;
  configTab = 'usuarios'; if (page !== 'config') { go('config'); }
  setTimeout(() => {
    const set = (fid, v) => { const e = document.getElementById(fid); if (e) e.value = v; };
    set('f-userId', u.id); set('f-userName', u.name || ''); set('f-userUsername', u.username || '');
    set('f-userPassword', ''); set('f-userRole', u.role || 'tecnico');
    document.querySelectorAll('.user-perm').forEach(c => { c.checked = u.role === 'admin' || (u.permissions || []).includes(c.value); });
    const a = document.getElementById('f-userActive'); if (a) a.checked = u.active !== false;
    const t = document.getElementById('user-form-title'); if (t) t.textContent = '✏️ Editar usuário @' + u.username + ' (senha em branco = manter)';
    scrollToId('config-usuarios');
  }, 60);
}
async function saveUser() {
  try {
    const permissions = [...document.querySelectorAll('.user-perm')].filter(c => c.checked).map(c => c.value);
    const r = await api('/api/users/save', {method: 'POST', body: JSON.stringify({
      id: val('userId'), name: val('userName'), username: val('userUsername'),
      password: document.getElementById('f-userPassword').value,
      role: document.getElementById('f-userRole').value, permissions,
      active: document.getElementById('f-userActive').checked})});
    DB.users = r.users;
    notifyUser('Usuário salvo! ✅ Login: ' + r.user.username);
    render();
  } catch (e) { notifyUser(e.message); }
}
async function deleteUser(id) {
  const u = (DB.users || []).find(x => String(x.id) === String(id)); if (!u) return;
  if (!await askConfirm('Excluir o usuário ' + u.name + ' (@' + u.username + ')? Ele não consegue mais entrar no sistema.')) return;
  try {
    const r = await api('/api/users/delete', {method: 'POST', body: JSON.stringify({id})});
    DB.users = r.users; notifyUser('Usuário excluído.'); render();
  } catch (e) { notifyUser(e.message); }
}
function myPasswordForm() {
  modal(`<h2>🔐 Trocar minha senha</h2>
  <p class="muted small">Usuário: <b>${esc(currentUser().name || '')}</b> (@${esc(currentUser().username)})</p>
  <div><label>Senha atual</label><input id="f-myPwCur" type="password" autocomplete="current-password"></div>
  <div><label>Nova senha</label><input id="f-myPwNew" type="password" autocomplete="new-password" placeholder="Mínimo 6 caracteres"></div>
  <p class="rowflex" style="flex-wrap:wrap;margin-top:16px">
    <button class="btn big" onclick="saveMyPassword()">Trocar senha</button>
    <button class="btn ghost" onclick="closeModal()">Cancelar</button></p>`);
}
async function saveMyPassword() {
  try {
    await api('/api/password', {method: 'POST', body: JSON.stringify({current: val('myPwCur'), next: val('myPwNew')})});
    closeModal(); notifyUser('Senha trocada! ✅');
  } catch (e) { notifyUser(e.message); }
}
function emailCardHtml() {
  const e = DB.email || {};
  const s = DB.settings || {};
  return `<div class="card" id="config-email"><h3>✉️ E-mail — envio pelo sistema (SMTP)</h3>
    <p class="muted small">Configure o servidor de envio para o botão <b>E-mail</b> da OS/cliente enviar direto pelo sistema.
    Sem SMTP, o botão abre seu programa de e-mail com a mensagem pronta. A senha fica guardada <b>só neste servidor/computador</b>, mascarada na tela, fora do backup e da sincronização.</p>
    <p>${e.configured ? `✅ E-mail configurado · <b>${esc(e.from)}</b> via <b>${esc(e.host)}:${esc(e.port)}</b>` : '⚠️ E-mail ainda não configurado: preencha abaixo e toque em Salvar.'}</p>
    <div class="form-grid">
      ${field('emailHost', 'Servidor SMTP (ex.: smtp.gmail.com)', e.host || '')}
      ${field('emailPort', 'Porta (587 STARTTLS · 465 SSL)', e.port || 587, 'number')}
      ${field('emailUser', 'Usuário SMTP', e.user || '')}
      <div><label>Senha SMTP / senha de aplicativo</label><input id="f-emailPassword" type="password" autocomplete="off" placeholder="${e.maskedPassword ? 'Deixe em branco para manter a atual' : 'Cole a senha aqui'}"></div>
      ${field('emailFrom', 'E-mail remetente', e.from || s.email || '')}
      ${field('emailFromName', 'Nome do remetente', e.fromName || (s.companyName || DEFAULT_COMPANY_NAME))}
    </div>
    <label class="sync-toggle"><input type="checkbox" id="f-emailSecure" ${e.secure ? 'checked' : ''}> <span>SSL direto (marque para porta 465; desmarcado usa STARTTLS na 587)</span></label>
    <p class="muted small">Gmail/Google Workspace: servidor <b>smtp.gmail.com</b>, porta <b>587</b>, usuário é seu e-mail e a senha é uma <b>senha de aplicativo</b> gerada na conta Google (não a senha normal). Corrija o e-mail da empresa na aba <b>Empresa</b> se ele estiver errado nos impressos.</p>
    <div class="form-grid">${field('emailTestTo', 'Enviar teste para', e.from || s.email || '')}</div>
    <p class="rowflex" style="flex-wrap:wrap">
      <button class="btn big" onclick="saveEmailConfig()">Salvar e-mail</button>
      <button class="btn" onclick="testEmailConfig()">✉️ Enviar e-mail de teste</button>
      ${e.maskedPassword ? '<button class="btn ghost" onclick="clearEmailPassword()">Remover senha</button>' : ''}
    </p>
    <div id="email-config-result"></div></div>`;
}
async function saveEmailConfig(clearPassword) {
  try {
    const r = await api('/api/email/config', {method: 'POST', body: JSON.stringify({
      host: val('emailHost'), port: +val('emailPort') || 587,
      secure: document.getElementById('f-emailSecure').checked,
      user: val('emailUser'), password: document.getElementById('f-emailPassword').value,
      from: val('emailFrom'), fromName: val('emailFromName'), clearPassword: !!clearPassword})});
    DB.email = r.email;
    notifyUser('E-mail salvo! ✅'); render();
  } catch (e) { notifyUser(e.message); }
}
async function clearEmailPassword() {
  if (!await askConfirm('Remover a senha SMTP guardada? O envio direto para até salvar outra senha.')) return;
  saveEmailConfig(true);
}
async function testEmailConfig() {
  const box = $('#email-config-result');
  if (box) box.innerHTML = '<p class="ia-loading">✉️ Salvando e enviando e-mail de teste…</p>';
  try {
    const cfg = await api('/api/email/config', {method: 'POST', body: JSON.stringify({
      host: val('emailHost'), port: +val('emailPort') || 587,
      secure: document.getElementById('f-emailSecure').checked,
      user: val('emailUser'), password: document.getElementById('f-emailPassword').value,
      from: val('emailFrom'), fromName: val('emailFromName')})});
    DB.email = cfg.email;
    await api('/api/email/test', {method: 'POST', body: JSON.stringify({to: val('emailTestTo')})});
    if (box) box.innerHTML = '<div class="ia-ok">✅ E-mail de teste enviado! Confira a caixa de entrada (e o spam, por garantia).</div>';
    notifyUser('E-mail de teste enviado! ✉️✅');
  } catch (e) {
    if (box) box.innerHTML = `<div class="ia-warn">⚠️ ${esc(e.message)}</div>`;
  }
}
function whatsCardHtml() {
  const s = DB.settings || {};
  return `<div class="card" id="config-whatsapp"><h3>💬 WhatsApp — conexão e número da loja</h3>
    <p class="muted small">O sistema abre o WhatsApp com a mensagem pronta para você conferir e enviar — no celular abre o aplicativo, no computador o WhatsApp Web.
    Confira o número da loja: é ele que aparece nos impressos e no portal do cliente.</p>
    <div class="form-grid">
      ${field('whatsNumber', 'WhatsApp da loja', s.whatsapp || '')}
      ${field('whatsCountry', 'Código do país (Brasil = 55)', s.whatsappCountryCode || '55')}
      <div><label>Abrir WhatsApp como</label><select id="f-whatsOpenMode">
        <option value="auto" ${!s.whatsappOpenMode || s.whatsappOpenMode === 'auto' ? 'selected' : ''}>Automático (app no celular, Web no PC)</option>
        <option value="web" ${s.whatsappOpenMode === 'web' ? 'selected' : ''}>Sempre WhatsApp Web</option>
      </select></div>
    </div>
    <p class="rowflex" style="flex-wrap:wrap">
      <button class="btn big" onclick="saveWhatsConfig()">Salvar WhatsApp</button>
      <button class="btn ghost" onclick="testWhats()">💬 Testar abrindo conversa</button>
    </p>
    <p class="muted small">Telefone do cliente sem código do país ganha o código acima automaticamente. Número incompleto no cadastro faz o WhatsApp não abrir — complete o telefone do cliente.</p></div>`;
}
async function saveWhatsConfig() {
  const settings = Object.assign({}, DB.settings, {
    whatsapp: val('whatsNumber'),
    whatsappCountryCode: val('whatsCountry').replace(/\D/g, '') || '55',
    whatsappOpenMode: document.getElementById('f-whatsOpenMode').value});
  await api('/api/settings', {method: 'POST', body: JSON.stringify(settings)});
  await loadAll(); configTab = 'whatsapp'; notifyUser('WhatsApp salvo! ✅'); render();
}
function testWhats() {
  const number = val('whatsNumber');
  if (!number.replace(/\D/g, '')) return notifyUser('Preencha o WhatsApp da loja primeiro.');
  const cc = val('whatsCountry').replace(/\D/g, '') || '55';
  const digits = number.replace(/\D/g, '');
  const full = digits.length >= 12 ? digits : cc + digits;
  const mode = document.getElementById('f-whatsOpenMode').value;
  const text = encodeURIComponent('Olá! Teste do WhatsApp de ' + brandName() + '. ✅');
  window.open(mode === 'web' ? 'https://web.whatsapp.com/send?phone=' + full + '&text=' + text : 'https://wa.me/' + full + '?text=' + text, '_blank');
}
function telegramConfigCardHtml() {
  const t = tgState();
  const user = t.user || {};
  const label = [user.firstName, user.lastName].filter(Boolean).join(' ') || (user.username ? '@' + user.username : '');
  return `<div class="card" id="config-telegram"><h3>✈️ Telegram</h3>
    <p>${t.connected ? `✅ <b>Conectado</b>${label ? ' como <b>' + esc(label) + '</b>' : ''}. Suas conversas, grupos e canais ficam na tela do Telegram, com download de BIOS/boardviews para os bancos.`
      : '⚠️ <b>Desconectado.</b> Conecte só escaneando o QR Code oficial, dentro do programa — sem cadastro.'}</p>
    <p class="muted small">A sessão fica guardada só neste ${DB.local ? 'computador' : 'servidor'}: não vai para backup, não sincroniza e não aparece na tela.</p>
    <p class="rowflex" style="flex-wrap:wrap">
      <button class="btn big" onclick="go('telegram')">${t.connected ? '💬 Abrir minhas conversas' : '✈️ Conectar pelo QR Code'}</button>
      ${t.connected ? '<button class="btn ghost" onclick="disconnectTelegram(false)">Desconectar</button>' : ''}
    </p></div>`;
}

function viewConfig() {
  const s = DB.settings || {};
  if (!CONFIG_TABS.some(([id]) => id === configTab)) configTab = 'emitente';
  $('#page').innerHTML = `
  ${configTabsHtml()}
  ${configPanel('emitente', `  <div class="card" id="config-emitente"><div class="center"><button type="button" class="logo-btn" onclick="go('painel')" title="Ir para o painel">${logoImg(130)}</button></div><h3>🏢 Emitente</h3>
  <div class="profile-photo-edit" style="margin:10px 0 16px">
    <span class="profile-photo-preview">${logoImg(96)}</span>
    <div><b>Logo da empresa</b>
      <p class="muted small" style="margin:6px 0 10px">Sem logo própria, o sistema usa a logo padrão do <b>Pio-Bancada</b>. Envie a sua (JPG, PNG ou WebP) e ela aparece na <b>tela de login</b>, no <b>painel</b>, nas <b>impressões</b> e no <b>portal do cliente</b>. O nome da empresa abaixo troca junto.</p>
      <p class="rowflex" style="flex-wrap:wrap"><label class="btn ghost equipment-upload">📷 Câmera / galeria (logo)<input type="file" accept="image/jpeg,image/png,image/webp" hidden onchange="uploadCompanyLogo(this)"></label>${companyLogoOf() ? '<button type="button" class="btn ghost" onclick="removeCompanyLogo()">Remover e voltar à padrão</button>' : ''}</p>
    </div>
  </div>
  <h4>🌐 Portal do cliente</h4>
  <p class="muted small" style="margin:6px 0 10px">É o cabeçalho que o cliente vê ao abrir o link da OS. Escolha a <b>foto/logo do portal</b> e os textos — sem foto própria aqui, usa a logo da empresa acima.</p>
  <div style="border-radius:18px;overflow:hidden;margin:0 0 12px;background:linear-gradient(120deg,${esc(s.themeCustom1 || '#062a6b')},${esc(s.themeCustom2 || '#0b6fd6')} 55%,${esc(s.themeCustom3 || '#19c2e6')});color:#fff;padding:22px 16px 18px;text-align:center">
    <img src="${esc(portalImgSrc())}" alt="" style="width:88px;height:88px;border-radius:50%;object-fit:cover;background:#222;box-shadow:0 4px 14px rgba(0,0,0,.25)">
    <div id="portal-prev-title" style="font-size:23px;font-weight:800;margin:10px 0 2px">${esc(portalTitleOf())}</div>
    <div id="portal-prev-subtitle" style="opacity:.94">${esc(portalSubtitleOf())}</div>
  </div>
  <p class="rowflex" style="flex-wrap:wrap"><label class="btn ghost equipment-upload">📷 Câmera / galeria (foto do portal)<input type="file" accept="image/jpeg,image/png,image/webp" hidden onchange="uploadPortalLogo(this)"></label>${portalLogoOf() ? '<button type="button" class="btn ghost" onclick="removePortalLogo()">Remover foto do portal</button>' : ''}</p>
  <div class="form-grid">
    <div><label>Título do portal</label><input id="f-portalTitle" maxlength="80" value="${esc(s.portalTitle || '')}" placeholder="${esc(brandName())} (padrão)" oninput="portalPreviewLive()"></div>
    <div><label>Subtítulo do portal</label><input id="f-portalSubtitle" maxlength="140" value="${esc(s.portalSubtitle || '')}" placeholder="Acompanhe sua ordem de serviço (padrão)" oninput="portalPreviewLive()"></div>
    <div><label>Endereço público dos links (portal/WhatsApp)</label><input id="f-publicUrl" maxlength="200" value="${esc(s.publicUrl || '')}" placeholder="${DEFAULT_PUBLIC_URL ? esc(DEFAULT_PUBLIC_URL) + ' (padrão)' : 'http://SEU-DOMINIO (ex.: https://minhaloja.exemplo.com)'}"><small class="muted">É o endereço que vai no link enviado ao cliente. Com domínio, o link fica <b>clicável (azul)</b> no WhatsApp; só com IP, fica cinza. Deixe em branco para usar o padrão.</small></div>
    <div><label>Texto do rodapé do portal (opcional)</label><input id="f-portalFooter" maxlength="200" value="${esc(s.portalFooter || '')}" placeholder="Ex.: Obrigado pela confiança!"></div>
  </div>
  <p><button type="button" class="btn big" onclick="savePortalHeader()">Salvar portal do cliente</button></p>
  <p class="muted small">Cadastro do emitente. O <b>banner/card principal</b>, o <b>Pix com QR Code</b>, as <b>impressões</b> e as mensagens puxam daqui automaticamente — cadastra uma vez só, sem repetir nas opções do card.</p>
  <div class="form-grid">
    ${field('companyName', 'Nome da empresa / informática', s.companyName || '', 'text', 'placeholder="' + DEFAULT_COMPANY_NAME + ' (padrão)"')}
    ${field('ownerName', 'Responsável', s.ownerName)}
    ${field('document', 'CPF / CNPJ', s.document)}
    ${field('address', 'Endereço (rua e número)', s.address)}
    ${field('city', 'Cidade', s.city)}${field('uf', 'UF', s.uf)}${field('cep', 'CEP', s.cep)}
    ${field('whatsapp', 'WhatsApp', s.whatsapp)}${field('phone', 'Telefone', s.phone)}
    ${field('email', 'E-mail', s.email)}
    ${field('pixKey', 'Chave Pix', s.pixKey)}
    ${field('heroHours', 'Horário de atendimento', s.heroHours)}
    ${field('heroSlogan', 'Slogan', s.heroSlogan)}
    ${field('heroCustomInfo', 'Informação personalizada (banner)', s.heroCustomInfo)}
  </div>
  <p><button class="btn big" onclick="saveEmitente()">Salvar emitente</button></p>
  <h4>Como aparece no banner</h4>
  <div class="hero-info">${[
    '🏢 ' + esc((s.companyName || DEFAULT_COMPANY_NAME)),
    emitenteAddress(s) ? '📍 ' + esc(emitenteAddress(s)) : '',
    s.whatsapp ? '💬 ' + esc(s.whatsapp) : '',
    s.pixKey ? '◆ Pix ' + esc(s.pixKey) : '',
    s.email ? '✉️ ' + esc(s.email) : '',
    s.heroHours ? '🕐 ' + esc(s.heroHours) : '',
    s.heroSlogan ? '✨ ' + esc(s.heroSlogan) : ''
  ].filter(Boolean).map(t => `<span class="hero-chip hero-chip-static emitente-preview-chip">${t}</span>`).join('')}</div>
  <p class="muted small">Em <b>Temas → Banner</b> você só liga/desliga o que aparece; os dados vêm deste cadastro.</p></div>`)}
  ${configPanel('empresa', `  <div class="card"><h3>⚙️ Empresa</h3>
  <p class="muted small">Nome, endereço, Pix e contatos ficam na aba <b>🏢 Emitente</b>. Aqui ficam os padrões de garantia e preventiva.</p><div class="form-grid">
    ${field('warrantyDays', 'Garantia (dias)', s.warrantyDays ?? 90, 'number')}
    ${field('preventiveMonths', 'Aviso da próxima preventiva (meses após a limpeza/pasta térmica)', s.preventiveMonths ?? 3, 'number')}
  </div>
  <p><button class="btn big" onclick="saveSettings()">Salvar configurações</button></p></div>
  <div class="card" id="config-termos"><h3>📜 Termos de garantia</h3>
    <p class="muted small">Biblioteca de termos (importada do MAP-OS). Na OS, aperte o checkbox <b>Anexar termos de garantia</b> e selecione um ou mais para imprimir na folha A4 e no cupom 80mm. O termo <b>padrão</b> imprime quando nenhum é selecionado.</p>
    ${warrantyTerms().length ? `<table><tr><th>Termo</th><th></th></tr>
    ${warrantyTerms().map(t => `<tr><td><b>${esc(t.title)}</b> ${t.isDefault ? '<span class="badge">padrão</span>' : ''}<br><span class="small muted">${esc(String(t.text || '').slice(0, 160))}…</span></td>
      <td><div class="rowflex" style="flex-wrap:wrap;justify-content:flex-end">
      ${t.isDefault ? '' : `<button class="btn small ghost" onclick="setDefaultTerm('${esc(t.id)}')">Marcar padrão</button>`}
      <button class="btn small" onclick="termForm('${esc(t.id)}')">${icon('edit',17)}<span>Editar</span></button>
      <button class="btn small danger" onclick="deleteTerm('${esc(t.id)}')">${icon('trash',17)}<span>Excluir</span></button></div></td></tr>`).join('')}</table>`
    : '<p class="muted">Nenhum termo na biblioteca ainda.</p>'}
    <p style="margin-top:14px"><button class="btn" onclick="termForm()">＋ Novo termo</button></p></div>`)}
  ${configPanel('temas', `<div class="theme-tree-layout">${themeTreeNavHtml()}<div class="theme-tree-content">
  <section class="theme-cat-panel" data-theme-cat="principal" ${themeCategory === 'principal' ? '' : 'hidden'}>
  <div class="card" id="config-temas"><h3>🎨 Aparência — temas em degradê</h3>
    <div class="theme-grid">${THEMES.map(([name, a, b, c]) =>
      `<button type="button" class="theme-card ${s.themePreset === name && !s.themeCustom1 ? 'sel' : ''}" style="background:linear-gradient(135deg,${a},${b},${c})" title="Usar tema ${name}" onclick="pickTheme('${name}')">${name}</button>`).join('')}</div>
    <h4>Tema personalizado</h4><div class="form-grid">
      <div><label>Cor inicial</label><input type="color" id="f-themeCustom1" value="${s.themeCustom1 || '#062a6b'}" oninput="previewCustomTheme()"></div>
      <div><label>Cor do meio</label><input type="color" id="f-themeCustom2" value="${s.themeCustom2 || '#0b6fd6'}" oninput="previewCustomTheme()"></div>
      <div><label>Cor final</label><input type="color" id="f-themeCustom3" value="${s.themeCustom3 || '#19c2e6'}" oninput="previewCustomTheme()"></div>
    </div><p class="muted small">Pré-visualização ao vivo: mexa nas cores e veja na hora. Toque em aplicar para salvar.</p><p><button class="btn" onclick="saveCustomTheme()">Aplicar tema personalizado</button></p></div>
  <div class="card" id="config-estilo"><h3>🪟 Estilo visual</h3>
    <p class="muted small">Combine com qualquer tema em degradê e com claro, escuro ou seguir o Windows. A pré-visualização é imediata ao tocar.</p>
    <div class="style-grid">${VISUAL_STYLES.map(([id, ic, label, desc]) => `<button type="button" class="style-card style-preview-${id} ${appearanceOf(s).visualStyle === id ? 'sel' : ''}" onclick="pickVisualStyle('${id}')" aria-pressed="${appearanceOf(s).visualStyle === id}"><span>${ic}</span><b>${label}</b><small>${desc}</small>${appearanceOf(s).visualStyle === id ? '<em>✓ selecionado</em>' : ''}</button>`).join('')}</div>
  </div></section>
  <section class="theme-cat-panel" data-theme-cat="icones" ${themeCategory === 'icones' ? '' : 'hidden'}>
  <div class="card" id="config-icones"><h3>🧩 Ícones do menu e dos cartões</h3>
    <p class="muted small">Escolha o conjunto de ícones do menu lateral, da barra inferior do celular, do menu “Mais” e dos cartões do painel. Toque para aplicar na hora: fica salvo nas configurações e sincroniza entre a nuvem e o programa local.</p>
    <div class="style-grid">${ICON_SETS.map(([id, ic, label, desc]) => `<button type="button" class="style-card iconset-card ${iconSetOf() === id ? 'sel' : ''}" onclick="pickIconSet('${id}')" aria-pressed="${iconSetOf() === id}">${iconSetPreviewHtml(id)}<b>${ic} ${label}</b><small>${desc}</small>${iconSetOf() === id ? '<em>✓ selecionado</em>' : ''}</button>`).join('')}</div></div>
  </section>
  <section class="theme-cat-panel" data-theme-cat="banner" ${themeCategory === 'banner' ? '' : 'hidden'}>
  <div class="card" id="config-banner"><h3>🖼️ Cartão principal do painel</h3>
    <p class="muted small">Mude o cartão “Sua bancada” da tela inicial. Toque para aplicar na hora: fica salvo nas configurações e sincroniza entre a nuvem e o programa local.</p>
    <div class="style-grid">${HERO_STYLES.map(([id, ic, label, desc]) => `<button type="button" class="style-card ${heroStyleOf() === id ? 'sel' : ''}" onclick="pickHeroStyle('${id}')" aria-pressed="${heroStyleOf() === id}"><span class="hero-preview hero-prev-${id}" ${id === 'foto' && heroPhotoOf() ? `style="background-image:linear-gradient(100deg,rgba(3,36,92,.82),rgba(3,36,92,.25)),url(${heroPhotoOf()})"` : ''}><i>Sua bancada</i>${id === 'notebook' ? '<em>💻</em>' : ''}</span><b>${ic} ${label}</b><small>${desc}</small>${heroStyleOf() === id ? '<em>✓ selecionado</em>' : ''}</button>`).join('')}</div>
    <p class="rowflex" style="flex-wrap:wrap;margin-top:12px"><label class="btn ghost equipment-upload">📷 Câmera / galeria (foto própria)<input type="file" accept="image/*" hidden onchange="uploadHeroPhoto(this)"></label>${heroPhotoOf() ? '<button type="button" class="btn ghost" onclick="removeHeroPhoto()">Remover foto</button>' : ''}</p>
    <p class="muted small">A foto é reduzida automaticamente e fica salva nas configurações (sincroniza e vai no backup).</p>
    <h4>Personalizar o banner</h4>
    <div class="form-grid">
      <div><label>Título do banner</label><textarea id="f-heroTitle" rows="2" placeholder="Sua bancada,&#10;Rivaldo">${esc(heroTextOf('heroTitle', 'Sua bancada,\nRivaldo'))}</textarea></div>
      <div><label>Subtítulo do banner</label><textarea id="f-heroSubtitle" rows="2" placeholder="${esc(DEFAULT_COMPANY_NAME)} · ordens de serviço, estoque e financeiro num só lugar.">${esc(heroTextOf('heroSubtitle', DEFAULT_COMPANY_NAME + ' · ordens de serviço, estoque e financeiro num só lugar.'))}</textarea></div>
      <div><label>Alinhamento</label><select id="f-heroAlign"><option value="esquerda" ${heroAlignOf() === 'esquerda' ? 'selected' : ''}>À esquerda</option><option value="centro" ${heroAlignOf() === 'centro' ? 'selected' : ''}>Centralizado</option></select></div>
      <div><label>Altura do banner</label><select id="f-heroHeight"><option value="compacto" ${heroHeightOf() === 'compacto' ? 'selected' : ''}>Compacto</option><option value="normal" ${heroHeightOf() === 'normal' ? 'selected' : ''}>Normal</option><option value="alto" ${heroHeightOf() === 'alto' ? 'selected' : ''}>Alto</option></select></div>
      <div><label>Força da foto de fundo: <b id="v-heroPhotoOpacity">${heroPhotoOpacityOf()}%</b></label><input type="range" id="f-heroPhotoOpacity" min="20" max="100" step="5" value="${heroPhotoOpacityOf()}" oninput="document.getElementById('v-heroPhotoOpacity').textContent=this.value+'%'"><small class="muted">Vale na opção Foto própria: menor = foto mais suave atrás do vidro.</small></div>
    </div>
    <p class="muted small">🏢 Nome, 📍 endereço, ◆ Pix, 💬 WhatsApp, ✉️ e-mail, 🕐 horário e ✨ slogan vêm automaticamente do cadastro do <b>Emitente</b> — sem recadastrar aqui (atual: <b>${esc((s.companyName || DEFAULT_COMPANY_NAME))}</b> · ${esc(emitenteAddress(s) || 'endereço não cadastrado')} · Pix: <b>${esc(s.pixKey || 'não cadastrado')}</b>). Ligue/desligue cada informação abaixo.</p>
    <p><button type="button" class="btn ghost" onclick="goConfigTab('emitente')">🏢 Editar cadastro do emitente</button></p>
    <h4>Informações no banner</h4>
    <div class="form-grid">${HERO_INFO.map(([id, label]) => `<label class="card-config-show"><input type="checkbox" id="f-heroInfo-${id}" ${heroInfoOf().includes(id) ? 'checked' : ''}> ${label}</label>`).join('')}</div>
    <h4>Botões no banner</h4>
    <div class="form-grid">${HERO_BUTTONS.map(([id, label]) => `<label class="card-config-show"><input type="checkbox" id="f-heroBtn-${id}" ${heroButtonsOf().includes(id) ? 'checked' : ''}> ${label}</label>`).join('')}</div>
    <p class="rowflex" style="flex-wrap:wrap"><button class="btn" onclick="saveHeroCustom()">Salvar banner personalizado</button><button class="btn ghost" onclick="resetHeroCustom()">Voltar banner ao padrão</button></p></div>
  </section>
  </div></div>`)}
  ${configPanel('usuarios', usersCardHtml() + `  <div class="card"><h3>🔐 Trocar senha</h3><div class="form-grid">
    <div><label>Senha atual</label><input id="f-pwcur" type="password"></div>
    <div><label>Nova senha</label><input id="f-pwnew" type="password"></div></div>
    <p><button class="btn" onclick="changePassword()">Trocar senha</button></p></div>`)}
  ${configPanel('email', emailCardHtml() + `  <div class="card" id="config-email-mensagens"><h3>✉️ Mensagens de e-mail pré-programadas</h3>
    <p class="muted small">Modelos usados no botão <b>E-mail</b> da OS e do cliente. Com o SMTP configurado acima, o e-mail é enviado direto pelo sistema; sem SMTP, abre seu programa de e-mail com a mensagem pronta.</p>
    <p class="muted small">Variáveis que são trocadas automaticamente (toque para copiar): ${['{cliente}','{os}','{equipamento}','{status}','{total}','{empresa}'].map(v => `<button type="button" class="badge badge-btn" title="Copiar ${v}" onclick="copyVar('${v}')">${v}</button>`).join(' ')}</p>
    ${MSG_SITUATIONS.map(([sit, label]) => `
    <h4>${label}</h4>
    ${iaInputField('f-msg-email-subject-' + sit, 'Assunto do e-mail', msgTemplates().emailSubject[sit], 'mensagem')}
    ${iaField('f-msg-email-body-' + sit, 'Texto do e-mail', msgTemplates().emailBody[sit], 7, 'mensagem')}`).join('')}
    <p class="rowflex" style="flex-wrap:wrap;margin-top:14px">
      <button class="btn big" onclick="saveMsgTemplatesPart('email')">Salvar mensagens de e-mail</button>
      <button class="btn ghost" onclick="restoreMsgTemplatesPart('email')">Restaurar padrão</button></p></div>`)}
  ${configPanel('whatsapp', whatsCardHtml() + `  <div class="card" id="config-whats-mensagens"><h3>💬 Mensagens de WhatsApp pré-programadas</h3>
    <p class="muted small">Modelos usados no botão <b>WhatsApp</b> da OS e do cliente, conforme a situação da ordem de serviço.
    Nada é enviado sozinho: o botão abre o WhatsApp (Web no computador, aplicativo no celular) com a mensagem pronta para você conferir e enviar.</p>
    <p class="muted small">Variáveis que são trocadas automaticamente (toque para copiar): ${['{cliente}','{os}','{equipamento}','{status}','{total}','{empresa}'].map(v => `<button type="button" class="badge badge-btn" title="Copiar ${v}" onclick="copyVar('${v}')">${v}</button>`).join(' ')}</p>
    ${MSG_SITUATIONS.map(([sit, label]) => `
    <h4>${label}</h4>
    ${iaField('f-msg-wa-' + sit, 'Mensagem de WhatsApp', msgTemplates().whatsapp[sit], 5, 'mensagem')}`).join('')}
    <p class="rowflex" style="flex-wrap:wrap;margin-top:14px">
      <button class="btn big" onclick="saveMsgTemplatesPart('whatsapp')">Salvar mensagens de WhatsApp</button>
      <button class="btn ghost" onclick="restoreMsgTemplatesPart('whatsapp')">Restaurar padrão</button></p></div>`)}
  ${configPanel('pagamentos', mpConfigCardHtml())}
  ${configPanel('ia', `  <div class="card" id="config-ia"><h3>✨ Inteligência Artificial — Google Gemini</h3>
    <p class="muted small">Com a chave da API do Google, os botões <b>✨ IA</b> corrigem e melhoram textos da OS (defeito, diagnóstico, solução, observações) e das mensagens de WhatsApp/e-mail, e geram texto a partir das suas anotações.
    A chave fica guardada <b>só no servidor</b>: ela não aparece na tela (só os 4 últimos caracteres) e <b>não vai no backup exportado</b>.</p>
    <p>${DB.ia && DB.ia.configured ? `✅ IA configurada · chave <b>${esc(DB.ia.maskedKey)}</b> · modelo <b>${esc(DB.ia.model)}</b>` : '⚠️ IA ainda não configurada: cole a chave abaixo e toque em Salvar.'}</p>
    <div class="form-grid">
      <div><label>Chave da API do Google Gemini</label><input id="f-iaKey" type="password" autocomplete="off" placeholder="${DB.ia && DB.ia.configured ? 'Deixe em branco para manter a atual' : 'Cole a chave aqui (AIza…)'}"></div>
      ${field('iaModel', 'Modelo', (DB.ia && DB.ia.model) || 'gemini-3.5-flash-lite')}
    </div>
    <p class="muted small">Para pegar a chave: entre em <b>aistudio.google.com</b> com sua conta Google → <b>Get API key</b> → criar chave. Cole aqui e salve. Nunca mande a chave por mensagem para ninguém.</p>
    <p class="rowflex" style="flex-wrap:wrap">
      <button class="btn big" onclick="saveIaConfig()">Salvar IA</button>
      <button class="btn ghost" onclick="testIa()">Testar conexão</button>
      ${DB.ia && DB.ia.configured ? '<button class="btn ghost" onclick="clearIaKey()">Remover chave</button>' : ''}
    </p>
    <div id="ia-config-result"></div></div>`)}
  ${configPanel('backup', `  <div class="card" id="config-backup"><h3>💾 Backup</h3>
    <p class="muted">Automático toda noite às <b>23h</b> no servidor, guardando os 30 últimos.
    Último backup: ${DB.lastBackup ? fmtDate(DB.lastBackup.at) + ' (' + esc(DB.lastBackup.kind) + ')' : 'nenhum ainda'}.</p>
    <p class="rowflex" style="flex-wrap:wrap">
      <button class="btn" onclick="backupNow()">Fazer backup agora</button>
      <a class="btn ghost" style="text-decoration:none" href="/api/backup/export">⬇ Baixar backup leve (JSON)</a> <a class="btn ghost" style="text-decoration:none" href="/api/backup/export?full=1">⬇ Backup completo (com arquivos/fotos)</a>
      <button class="btn ghost" onclick="backupList()">Ver histórico / restaurar</button></p>
    <div id="backup-list"></div>
    <h4>🧪 Base de demonstração</h4>
    <p class="muted small">${DB.demo && DB.demo.present ? `A demonstração está carregada (${DB.demo.total} registro(s) fictício(s) marcados). Excluir apaga <b>só</b> os dados de demonstração e preserva configurações, usuários e dados reais.` : 'Carregue clientes, OS, serviços, estoque e financeiro fictícios para conhecer o sistema. Depois exclua tudo com um botão e comece do zero.'}</p>
    <p class="rowflex" style="flex-wrap:wrap">
      <button class="btn ghost" onclick="loadDemo()">🧪 Carregar demonstração</button>
      <button class="btn danger" onclick="clearDemo()">🗑️ Excluir demonstração e começar do zero</button>
    </p>
    <h4>🧹 Zerar financeiro</h4>
    <p class="muted small">Apaga <b>somente os lançamentos financeiros</b> (a receber, a pagar e baixados), preservando OS, clientes, estoque, vendas, configurações e usuários. Antes, gera e baixa um backup automático completo e pede a confirmação digitando <b>ZERAR</b>.</p>
    <p class="rowflex" style="flex-wrap:wrap"><button class="btn danger" onclick="zerarFinanceiro()">🧹 Zerar financeiro…</button></p>
    <h4>Importar dados</h4>
    <p class="muted small">Aceita o backup exportado do sistema atual (espaço Muse) e o arquivo de importação do MAP-OS. Antes de importar, o sistema guarda uma cópia de segurança do estado atual.</p>
    <p class="muted small"><b>1.</b> Escolha o arquivo de backup (ex.: backup-landim.json). <b>2.</b> Toque no botão abaixo para importar/restaurar.</p>
    <input id="import-file" type="file" accept=".json,application/json" onchange="importFileChosen(this)">
    <p class="rowflex" style="flex-wrap:wrap;margin-top:12px">
      <button type="button" class="btn big" id="import-run-btn" onclick="runImportFile()" disabled>📥 Importar / Restaurar este backup</button>
    </p>
    <p class="muted small" id="import-file-hint">Escolha primeiro o arquivo de backup acima — o botão acende quando o arquivo estiver escolhido.</p>
    <div id="import-result"></div>
  </div>`)}
  ${configPanel('sincronizacao', `  <div class="card" id="config-cloud-sync"><h3>☁️ Sincronização local ↔ nuvem</h3>
    <p class="muted small">Tudo que você modificar <b>num</b> aparece no <b>outro</b>: clientes, serviços, estoque, OS, vendas, financeiro, agenda, lembretes, BIOS e boardviews e as configurações da empresa.
    Se o mesmo registro for mexido nos dois lados, vale a <b>modificação mais recente</b>; exclusões também são levadas.
    Senhas, chave da IA e Telegram <b>nunca</b> sincronizam. Antes de sincronizar, uma cópia de segurança é guardada.</p>
    ${DB.local ? `
    <p>${(DB.cloudSync || {}).hasToken ? `✅ Token da nuvem configurado <b>${esc(DB.cloudSync.maskedToken)}</b>` : '⚠️ Falta o token: na nuvem, abra Configurações → Sincronização local ↔ nuvem, gere o token e cole aqui.'}</p>
    <div class="form-grid">
      <div><label>Endereço da nuvem</label><input id="f-cloudUrl" value="${esc((DB.cloudSync || {}).url || 'http://SEU-SERVIDOR')}" placeholder="http://SEU-SERVIDOR"><small class="muted">Se o domínio não resolver neste aparelho, a sincronização tenta o endereço de reserva automática — o link do portal continua no domínio.</small></div>
      <div><label>Token gerado na nuvem</label><input id="f-cloudToken" type="password" autocomplete="off" placeholder="${(DB.cloudSync || {}).hasToken ? 'Deixe em branco para manter o atual' : 'Cole o token aqui'}"></div>
      <div><label>Sincronização automática</label>
        <label class="sync-toggle"><input id="f-cloudAuto" type="checkbox" ${(DB.cloudSync || {}).auto ? 'checked' : ''}> <span>Ligada: ao abrir, ao salvar e de tempos em tempos (vice-versa)</span></label></div>
      <div><label>De quanto em quanto tempo</label><select id="f-cloudInterval">
        ${[1, 2, 5, 15, 30, 60].map(m => `<option value="${m}" ${((DB.cloudSync || {}).intervalMin || 2) === m ? 'selected' : ''}>a cada ${m} minuto${m > 1 ? 's' : ''}</option>`).join('')}
      </select></div>
    </div>
    <p class="muted small">O token fica guardado <b>só neste computador</b>: não aparece na tela (só os 4 últimos caracteres) e <b>não vai no backup exportado</b>. O endereço pode ser colado com ou sem <b>http://</b>. Arquivos de BIOS/boardview acima de 6 MB ficam de fora da sincronização e são avisados no resultado.</p>
    <p class="rowflex" style="flex-wrap:wrap">
      <button class="btn big" onclick="saveCloudSyncConfig()">Salvar sincronização</button>
      <button class="btn" id="cloud-sync-now-btn" onclick="cloudSyncNow()">☁️ Sincronizar agora</button>
      ${(DB.cloudSync || {}).hasToken ? '<button class="btn ghost" onclick="clearCloudToken()">Remover token</button>' : ''}
    </p>` : `
    <p>${(DB.cloudSync || {}).hasServerToken ? '✅ Token já gerado nesta nuvem. Para trocar, gere outro abaixo (o anterior para de valer na hora).' : '⚠️ Nenhum token gerado ainda nesta nuvem.'}</p>
    <p class="muted small"><b>1.</b> Toque em gerar o token. <b>2.</b> Copie e cole no programa local do PC, em Configurações → Sincronização local ↔ nuvem. <b>3.</b> Lá, toque em <b>Sincronizar agora</b> ou ligue a automática. O token aparece <b>uma única vez</b> — na nuvem fica guardado só o código de conferência dele.</p>
    <p class="rowflex" style="flex-wrap:wrap"><button class="btn big" onclick="generateCloudToken()">🔑 Gerar token para o programa local</button></p>
    <div id="cloud-token-box"></div>`}
    <div id="cloud-sync-result"><p>${cloudSyncStatusText()}</p><p>${cloudSyncResultText((DB.cloudSync || {}).lastSync)}</p></div></div>`)}
  ${configPanel('telegram', telegramConfigCardHtml())}
  ${configPanel('sobre', `  <div class="card"><div class="center">${logoImg(110)}<h3>Pio-Bancada</h3><p>${versionBadge('version-about')}</p>
    <p class="muted">Ordens de serviço para assistência técnica — ${esc(brandName())}.<br>Criado por Rivaldo Landim.</p></div>
    <div class="form-grid">
      ${field('appVersion', 'Versão do aplicativo/programa', appVersion())}
    </div>
    <p class="muted small">A versão aparece bem destacada em cima, debaixo da logo/nome, no menu, na tela de login e aqui. Ao salvar, ela fica guardada nas configurações e sincroniza entre a nuvem e o programa local.</p>
    <p><button class="btn big" onclick="saveAppVersion()">Salvar versão</button></p></div>
  ${profilePhotoCardHtml()}
  ${techSignatureCardHtml()}
  ${bioCardHtml()}
  ${appDownloadCardHtml()}`)}
  <p class="center muted small">${esc(brandName())} · Criado por Rivaldo Landim · Pio-Bancada v${esc(appVersion())}</p>`;
}
function bioCardHtml() {
  const st = bioState();
  if (st === 'none') return `<div class="card"><h3>👆 Acesso por digital</h3><p class="muted small">No aplicativo Android (APK), depois de entrar com a senha uma vez, dá para ativar o desbloqueio pela digital do celular aqui. No navegador, a digital (passkey) exige endereço HTTPS com domínio — no endereço atual por IP ela não funciona ainda.</p></div>`;
  if (st === 'unavailable') return `<div class="card"><h3>👆 Acesso por digital</h3><p class="muted small">Este aparelho não tem digital cadastrada ou não suporta biometria. Cadastre sua digital nas configurações do Android e volte aqui.</p></div>`;
  return `<div class="card"><h3>👆 Acesso por digital</h3><p class="muted small">${st === 'enabled' ? 'Ativado neste aparelho: na tela de entrada, toque em “Entrar com a digital”. Sua senha não fica guardada — só a sessão, cifrada e liberada pela sua digital.' : 'Ative para entrar com a digital neste aparelho, sem digitar a senha toda vez. Sua senha não fica guardada — só a sessão, cifrada e liberada pela sua digital.'}</p><p><button class="btn big" onclick="bioToggle()">${st === 'enabled' ? 'Desativar digital neste aparelho' : 'Ativar acesso por digital'}</button></p></div>`;
}
async function saveSettings(msg) {
  const s = Object.assign({}, DB.settings, {
    companyName: val('companyName'), ownerName: val('ownerName'), whatsapp: val('whatsapp'), phone: val('phone'),
    email: val('email'), address: val('address'), city: val('city'), uf: val('uf'), cep: val('cep'),
    document: val('document'), pixKey: val('pixKey'),
    heroHours: val('heroHours'), heroSlogan: val('heroSlogan'), heroCustomInfo: val('heroCustomInfo'),
    portalTitle: val('portalTitle').trim().slice(0, 80), portalSubtitle: val('portalSubtitle').trim().slice(0, 140), portalFooter: val('portalFooter').trim().slice(0, 200), publicUrl: normalizePublicUrl(val('publicUrl')),
    warrantyDays: +val('warrantyDays') || 90, preventiveMonths: Math.max(1, +val('preventiveMonths') || 3), preventiveThreeMonthsApplied: true});
  await api('/api/settings', {method: 'POST', body: JSON.stringify(s)});
  await loadAll(); notifyUser(msg || 'Configurações salvas! ✅'); render();
}
async function saveEmitente() {
  await saveSettings('Emitente salvo! 🏢 O banner já puxa daqui automaticamente.');
}
async function saveAppVersion() {
  const v = val('appVersion').trim().replace(/^v/i, '');
  if (!v) return notifyUser('Escreva a versão, por exemplo 2.1');
  const s = Object.assign({}, DB.settings, {appVersion: v});
  await api('/api/settings', {method: 'POST', body: JSON.stringify(s)});
  await loadAll(); notifyUser('Versão salva! ✅ Pio-Bancada v' + v); render();
}
async function saveMsgTemplates() {
  const templates = {whatsapp: {}, emailSubject: {}, emailBody: {}};
  for (const [sit] of MSG_SITUATIONS) {
    templates.whatsapp[sit] = val('msg-wa-' + sit);
    templates.emailSubject[sit] = val('msg-email-subject-' + sit);
    templates.emailBody[sit] = val('msg-email-body-' + sit);
  }
  const s = Object.assign({}, DB.settings, {msgTemplates: templates});
  await api('/api/settings', {method: 'POST', body: JSON.stringify(s)});
  await loadAll(); notifyUser('Mensagens salvas! ✅'); render();
}
async function saveMsgTemplatesPart(part) {
  const templates = JSON.parse(JSON.stringify(msgTemplates()));
  for (const [sit] of MSG_SITUATIONS) {
    if (part === 'whatsapp') templates.whatsapp[sit] = val('msg-wa-' + sit);
    else { templates.emailSubject[sit] = val('msg-email-subject-' + sit); templates.emailBody[sit] = val('msg-email-body-' + sit); }
  }
  const settings = Object.assign({}, DB.settings, {msgTemplates: templates});
  await api('/api/settings', {method: 'POST', body: JSON.stringify(settings)});
  await loadAll(); configTab = part === 'whatsapp' ? 'whatsapp' : 'email';
  notifyUser(part === 'whatsapp' ? 'Mensagens de WhatsApp salvas! ✅' : 'Mensagens de e-mail salvas! ✅'); render();
}
async function restoreMsgTemplatesPart(part) {
  if (!await askConfirm(part === 'whatsapp' ? 'Voltar as mensagens de WhatsApp para os textos padrão?' : 'Voltar as mensagens de e-mail para os textos padrão?')) return;
  const templates = JSON.parse(JSON.stringify(msgTemplates()));
  const def = JSON.parse(JSON.stringify(DEFAULT_MSG_TEMPLATES));
  if (part === 'whatsapp') templates.whatsapp = def.whatsapp;
  else { templates.emailSubject = def.emailSubject; templates.emailBody = def.emailBody; }
  const settings = Object.assign({}, DB.settings, {msgTemplates: templates});
  await api('/api/settings', {method: 'POST', body: JSON.stringify(settings)});
  await loadAll(); configTab = part === 'whatsapp' ? 'whatsapp' : 'email';
  notifyUser('Mensagens restauradas para o padrão. ✅'); render();
}
async function restoreMsgTemplates() {
  if (!await askConfirm('Voltar as mensagens de WhatsApp e e-mail para os textos padrão?')) return;
  const s = Object.assign({}, DB.settings, {msgTemplates: JSON.parse(JSON.stringify(DEFAULT_MSG_TEMPLATES))});
  await api('/api/settings', {method: 'POST', body: JSON.stringify(s)});
  await loadAll(); notifyUser('Mensagens restauradas para o padrão. ✅'); render();
}
async function saveIaConfig() {
  try {
    const r = await api('/api/ia/config', {method: 'POST', body: JSON.stringify({apiKey: val('iaKey'), model: val('iaModel')})});
    DB.ia = r.ia;
    notifyUser('Inteligência Artificial salva! ✅'); render();
  } catch (e) { notifyUser(e.message); }
}
async function testIa() {
  const box = $('#ia-config-result');
  box.innerHTML = '<p class="ia-loading">✨ Testando a conexão com o Google…</p>';
  try {
    const r = await api('/api/ia/test', {method: 'POST', body: '{}'});
    box.innerHTML = `<div class="ia-ok">✅ Conexão funcionando! Modelo <b>${esc(r.model)}</b> respondeu: ${esc(r.reply)}</div>`;
  } catch (e) {
    box.innerHTML = `<div class="ia-warn">⚠️ ${esc(e.message)}</div>`;
  }
}
async function clearIaKey() {
  if (!await askConfirm('Remover a chave da IA do servidor? Os botões ✨ IA param de funcionar até colar outra chave.')) return;
  const r = await api('/api/ia/config', {method: 'POST', body: JSON.stringify({clearKey: true, model: val('iaModel')})});
  DB.ia = r.ia; render();
}
function panelSyncShortText() {
  const cs = DB.cloudSync || {};
  if (cs.running) return 'Sincronizando…';
  if (DB.local && !cs.hasToken) return 'Configurar sincronização';
  if (DB.local && cs.dirty) return 'Sincronização pendente';
  const r = cs.lastSync;
  if (r && !r.ok) return 'Erro na sincronização';
  if (r && r.at) {
    const d = new Date(r.at);
    const hora = isNaN(d) ? '' : d.toLocaleTimeString('pt-BR', {hour: '2-digit', minute: '2-digit'});
    return 'Sincronizado' + (hora ? ' · ' + hora : '');
  }
  return 'Sincronizar';
}
function panelSyncMiniHtml() {
  const cs = DB.cloudSync || {};
  const title = DB.local
    ? (cs.hasToken ? 'Sincronizar agora: o que mudou neste computador sobe para a nuvem e o que mudou na nuvem desce para cá'
                   : 'Falta colar o token gerado na nuvem — toque para configurar a sincronização PC ↔ nuvem')
    : 'Atualizar o estado da sincronização (a troca é iniciada pelo programa do computador, automática)';
  return `<div class="panel-sync-mini-wrap">
    <button type="button" class="panel-sync-mini${cs.running ? ' is-running' : ''}" id="panel-sync-btn"
      ${cs.running ? 'disabled' : ''} onclick="panelSyncNow()" title="${title}"
      aria-label="${title}">
      <span class="panel-sync-mini-ic" aria-hidden="true">🔄</span>
      <span id="panel-sync-label">${panelSyncShortText()}</span>
    </button>
  </div>`;
}
async function panelSyncNow() {
  const cs = DB.cloudSync || {};
  if (DB.local && !cs.hasToken) { goConfigSection('config-cloud-sync'); return; }
  const btn = document.getElementById('panel-sync-btn');
  const label = document.getElementById('panel-sync-label');
  if (btn) { btn.disabled = true; btn.classList.add('is-running'); }
  if (label) label.textContent = 'Sincronizando…';
  try {
    if (DB.local) {
      const r = await api('/api/cloud-sync/run', {method: 'POST', body: '{}'});
      await loadAll(); render();
      notifyUser('Sincronização concluída! ✅ ' + cloudSyncResultText(r));
    } else {
      const r = await api('/api/cloud-sync/status');
      DB.cloudSync = Object.assign({}, DB.cloudSync, r.cloudSync);
      await loadAll(); render();
      notifyUser('Estado atualizado! ☁️ ' + cloudSyncResultText((DB.cloudSync || {}).lastSync));
    }
  } catch (e) {
    await loadAll().catch(() => {}); render();
    notifyUser('⚠️ ' + e.message);
  }
}
function cloudSyncStatusText() {
  const cs = DB.cloudSync || {};
  if (cs.running) return '☁️ Sincronizando com a nuvem agora…';
  if (DB.local && cs.hasToken && cs.dirty) return '🕐 Alterações aguardando sincronização — sobem sozinhas em segundos (automática ' + (cs.auto ? 'ligada' : 'desligada') + ').';
  if (DB.local && cs.hasToken) return '✅ Tudo sincronizado com a nuvem (automática ' + (cs.auto ? 'ligada: ao abrir, ao salvar e a cada ' + (cs.intervalMin || 2) + ' min' : 'desligada') + ').';
  return '';
}
function cloudSyncResultText(r) {
  if (!r) return 'Nenhuma sincronização local ↔ nuvem ainda.';
  const when = fmtDate(r.at);
  if (!r.ok) return `⚠️ Última tentativa em ${when} falhou: ${esc(r.error || 'erro desconhecido')}`;
  const rec = r.received || {};
  const skipped = r.pendingFiles || (r.skippedFiles || []).length;
  return `✅ Última sincronização em ${when}: ${rec.created || 0} novo(s), ${rec.updated || 0} atualizado(s), ${rec.deleted || 0} excluído(s), ${rec.filesReceived || 0} arquivo(s)/foto(s) recebido(s).` +
    (skipped ? ` 🕐 ${skipped} arquivo(s) ainda pendente(s) — continuam sozinhos nas próximas sincronizações.` : '');
}
async function saveCloudSyncConfig() {
  try {
    const r = await api('/api/cloud-sync/config', {method: 'POST', body: JSON.stringify({
      url: val('cloudUrl'), token: val('cloudToken'),
      auto: document.getElementById('f-cloudAuto').checked,
      intervalMin: +document.getElementById('f-cloudInterval').value || 15})});
    DB.cloudSync = r.cloudSync;
    notifyUser('Sincronização com a nuvem salva! ✅'); render();
  } catch (e) { notifyUser(e.message); }
}
async function clearCloudToken() {
  if (!await askConfirm('Remover o token da nuvem deste computador? A sincronização para até colar o token de novo.')) return;
  const r = await api('/api/cloud-sync/config', {method: 'POST', body: JSON.stringify({
    url: val('cloudUrl'), clearToken: true,
    auto: document.getElementById('f-cloudAuto').checked,
    intervalMin: +document.getElementById('f-cloudInterval').value || 15})});
  DB.cloudSync = r.cloudSync; render();
}
async function generateCloudToken() {
  if ((DB.cloudSync || {}).hasServerToken && !await askConfirm('Gerar um token novo? O token anterior para de valer e o programa local vai precisar do novo.')) return;
  try {
    const r = await api('/api/cloud-sync/generate-token', {method: 'POST', body: '{}'});
    DB.cloudSync = r.cloudSync;
    const box = $('#cloud-token-box');
    if (box) box.innerHTML = `<div class="ia-ok"><p><b>Token gerado — copie agora, ele não aparece de novo:</b></p>
      <p><input id="cloud-token-value" readonly value="${esc(r.token)}" style="width:100%" onclick="this.select()"></p>
      <p class="rowflex"><button class="btn" onclick="copyCloudToken()">📋 Copiar token</button></p>
      <p class="muted small">Cole no programa local do PC em Configurações → Sincronização local ↔ nuvem e toque em Sincronizar agora.</p></div>`;
    const res = $('#cloud-sync-result');
    if (res) res.innerHTML = `<p>${cloudSyncResultText(DB.cloudSync.lastSync)}</p>`;
  } catch (e) { notifyUser(e.message); }
}
async function copyCloudToken() {
  const input = document.getElementById('cloud-token-value');
  if (!input) return;
  input.select();
  try { await navigator.clipboard.writeText(input.value); notifyUser('Token copiado! 📋 Cole no programa local.'); }
  catch (e) { document.execCommand && document.execCommand('copy'); notifyUser('Token selecionado — aperte Ctrl+C para copiar.'); }
}
async function cloudSyncNow() {
  const box = $('#cloud-sync-result'); const btn = document.getElementById('cloud-sync-now-btn');
  if (btn) { btn.disabled = true; btn.textContent = '☁️ Sincronizando…'; }
  if (box) box.innerHTML = '<p class="ia-loading">☁️ Trocando os dados com a nuvem…</p>';
  try {
    const cfg = await api('/api/cloud-sync/config', {method: 'POST', body: JSON.stringify({
      url: val('cloudUrl'), token: val('cloudToken'),
      auto: document.getElementById('f-cloudAuto').checked,
      intervalMin: +document.getElementById('f-cloudInterval').value || 15})});
    DB.cloudSync = cfg.cloudSync;
    const r = await api('/api/cloud-sync/run', {method: 'POST', body: '{}'});
    await loadAll(); render();
    const box2 = $('#cloud-sync-result');
    if (box2) box2.innerHTML = `<div class="ia-ok">${cloudSyncResultText(r)}</div>`;
    notifyUser('Sincronização com a nuvem concluída! ✅');
  } catch (e) {
    await loadAll().catch(() => {}); render();
    const box2 = $('#cloud-sync-result');
    if (box2) box2.innerHTML = `<div class="ia-warn">⚠️ ${esc(e.message)}</div>`;
  }
}
async function pickTheme(name) {
  const s = Object.assign({}, DB.settings, {themePreset: name, themeCustom1: '', themeCustom2: '', themeCustom3: ''});
  await api('/api/settings', {method: 'POST', body: JSON.stringify(s)});
  await loadAll(); render();
}
function previewCustomTheme() {
  const r = document.documentElement.style;
  r.setProperty('--p1', val('themeCustom1')); r.setProperty('--p2', val('themeCustom2')); r.setProperty('--p3', val('themeCustom3'));
}
function appearanceFromForm() {
  return appearanceOf(Object.assign({}, DB.settings, {cardRadius: val('cardRadius'), shadowLevel: val('shadowLevel'), glassOpacity: val('glassOpacity'), fontScale: val('fontScale'), density: val('density')}));
}
function previewAppearance() {
  const ap = appearanceFromForm();
  DB.settings = Object.assign({}, DB.settings, ap);
  applyTheme();
  const set = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };
  set('v-cardRadius', ap.cardRadius + 'px'); set('v-shadowLevel', ap.shadowLevel + '%');
  set('v-glassOpacity', ap.glassOpacity + '%'); set('v-fontScale', ap.fontScale + '%');
}
async function saveAppearance() {
  const s = Object.assign({}, DB.settings, appearanceFromForm());
  await api('/api/settings', {method: 'POST', body: JSON.stringify(s)});
  await loadAll(); render(); notifyUser('Personalização salva! 🎨');
}
async function pickVisualStyle(id) {
  if (!VISUAL_STYLES.some(([x]) => x === id)) id = 'padrao';
  const s = Object.assign({}, DB.settings, {visualStyle: id});
  DB.settings = s; applyTheme();
  await api('/api/settings', {method: 'POST', body: JSON.stringify(s)});
  await loadAll(); render();
}
async function pickIconSet(id) {
  if (!ICON_SETS.some(([x]) => x === id)) id = 'colorido';
  const s = Object.assign({}, DB.settings, {iconSet: id});
  DB.settings = s; applyTheme();
  await api('/api/settings', {method: 'POST', body: JSON.stringify(s)});
  await loadAll(); render();
  notifyUser('Ícones: ' + ICON_SETS.find(([x]) => x === id)[2] + ' ✅');
}
async function pickHeroStyle(id) {
  if (!HERO_STYLES.some(([x]) => x === id)) id = 'notebook';
  if (id === 'foto' && !heroPhotoOf()) { notifyUser('Envie uma foto própria primeiro 🖼️'); return; }
  const s = Object.assign({}, DB.settings, {heroStyle: id});
  DB.settings = s; applyTheme();
  await api('/api/settings', {method: 'POST', body: JSON.stringify(s)});
  await loadAll(); render();
  notifyUser('Cartão principal: ' + HERO_STYLES.find(([x]) => x === id)[2] + ' ✅');
}
function uploadHeroPhoto(input) {
  const f = input.files[0]; if (!f) return;
  const img = new Image();
  img.onload = async () => {
    const c = document.createElement('canvas'); const scale = Math.min(1, 1400 / img.width);
    c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const url = c.toDataURL('image/jpeg', 0.82);
    const s = Object.assign({}, DB.settings, {heroStyle: 'foto', heroPhoto: url});
    DB.settings = s; applyTheme();
    await api('/api/settings', {method: 'POST', body: JSON.stringify(s)});
    await loadAll(); render(); notifyUser('Foto do cartão principal salva! 🖼️');
  };
  img.src = URL.createObjectURL(f);
}
async function removeHeroPhoto() {
  const s = Object.assign({}, DB.settings, {heroStyle: 'notebook', heroPhoto: ''});
  DB.settings = s; applyTheme();
  await api('/api/settings', {method: 'POST', body: JSON.stringify(s)});
  await loadAll(); render(); notifyUser('Foto removida — voltou o notebook azul 💻');
}
async function pickActionStyle(id) {
  if (!ACTION_STYLES.some(([x]) => x === id)) id = 'padrao';
  const s = Object.assign({}, DB.settings, {actionStyle: id});
  DB.settings = s; applyTheme();
  await api('/api/settings', {method: 'POST', body: JSON.stringify(s)});
  await loadAll(); render();
  notifyUser('Botões de ação: ' + ACTION_STYLES.find(([x]) => x === id)[2] + ' ✅');
}
async function saveCardsPatch(patch, msg) {
  const s = Object.assign({}, DB.settings, patch, {kpiGalleryV: 2});
  DB.settings = s; applyTheme();
  await api('/api/settings', {method: 'POST', body: JSON.stringify(s)});
  await loadAll(); render();
  if (msg) notifyUser(msg);
}
async function pickCardStyle(id) {
  if (!CARD_STYLES.some(([x]) => x === id)) id = 'padrao';
  await saveCardsPatch({cardStyle: id}, 'Cartões: ' + CARD_STYLES.find(([x]) => x === id)[2] + ' ✅');
}
async function pickCardSize(id) {
  if (!CARD_SIZES.some(([x]) => x === id)) id = 'medio';
  await saveCardsPatch({cardSize: id}, 'Tamanho dos cartões: ' + CARD_SIZES.find(([x]) => x === id)[2] + ' ✅');
}
function previewCardsFine() {
  const radius = Number(val('cardsRadius')) || 20;
  const shadow = Number(val('cardsShadow')) || 0;
  DB.settings = Object.assign({}, DB.settings, {cardRadius: radius, shadowLevel: shadow});
  applyTheme();
  const set = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };
  set('v-cardsRadius', radius + 'px'); set('v-cardsShadow', shadow + '%');
  set('v-cardRadius', radius + 'px'); set('v-shadowLevel', shadow + '%');
  const r2 = document.getElementById('f-cardRadius'); if (r2) r2.value = radius;
  const s2 = document.getElementById('f-shadowLevel'); if (s2) s2.value = shadow;
}
async function saveCardsFine() {
  await saveCardsPatch({cardRadius: Number(val('cardsRadius')) || 20, shadowLevel: Number(val('cardsShadow')) || 0}, 'Cartões salvos! 🃏');
}
async function resetCards() {
  await saveCardsPatch({cardStyle: 'padrao', cardSize: 'medio', cardColors: {}, kpiOrder: KPI_CARDS.map(([id]) => id), kpiHidden: [...KPI_EXTRA], panelHidden: [], kpiSizes: {}, cardRadius: 20, shadowLevel: 35}, 'Cartões voltaram ao padrão ✅');
}
function previewCardColor(id, color) {
  if (!validHex(color)) return;
  const vars = `--kpi-c1:${color};--kpi-c2:color-mix(in srgb,${color} 52%,#ffffff);--kpi-color:${color}`;
  document.querySelectorAll(`[data-kpi-preview="${id}"]`).forEach(el => { el.setAttribute('style', vars + (kpiHiddenOf().includes(id) ? ';opacity:.35' : '')); });
}
async function setCardColor(id, color) {
  if (!KPI_CARDS.some(([x]) => x === id) || !validHex(color)) return;
  const colors = Object.assign({}, cardColorsOf(), {[id]: validHex(color)});
  await saveCardsPatch({cardColors: colors}, 'Cor do cartão ' + kpiMeta(id)[1] + ' salva! 🎨');
}
async function resetCardColor(id) {
  const colors = Object.assign({}, cardColorsOf());
  delete colors[id];
  await saveCardsPatch({cardColors: colors}, 'Cartão ' + kpiMeta(id)[1] + ' voltou à cor padrão ✅');
}
async function toggleKpiCard(id, shown) {
  const hidden = shown ? kpiHiddenOf().filter(x => x !== id) : [...new Set([...kpiHiddenOf(), id])];
  await saveCardsPatch({kpiHidden: hidden}, (shown ? 'Mostrando' : 'Ocultando') + ' o cartão ' + kpiMeta(id)[1] + ' ✅');
}
async function moveKpiCard(id, dir) {
  const order = kpiOrderOf();
  const i = order.indexOf(id), j = i + dir;
  if (i < 0 || j < 0 || j >= order.length) return;
  [order[i], order[j]] = [order[j], order[i]];
  await saveCardsPatch({kpiOrder: order}, 'Ordem dos cartões salva! 🃏');
}
async function togglePanelCard(id, shown) {
  const hidden = shown ? panelHiddenOf().filter(x => x !== id) : [...new Set([...panelHiddenOf(), id])];
  const label = (PANEL_CARDS.find(([x]) => x === id) || ['', id])[1];
  await saveCardsPatch({panelHidden: hidden}, (shown ? 'Mostrando ' : 'Ocultando ') + label + ' ✅');
}
let noticiasItems = [];
let noticiasFiltro = 'todas';
let noticiasLoading = false;
function noticiaQuando(at) {
  if (!at) return '';
  const min = Math.max(1, Math.round((Date.now() - at) / 60000));
  if (min < 60) return 'há ' + min + ' min';
  const h = Math.round(min / 60);
  if (h < 24) return 'há ' + h + 'h';
  return new Date(at).toLocaleDateString('pt-BR', {day: '2-digit', month: 'short'});
}
function paintNoticias() {
  const box = document.getElementById('noticias-list');
  if (!box) return;
  const icons = {gpu: '🎮', jogos: '🕹️', hardware: '💻', tecnologia: '📰'};
  const list = noticiasItems.filter(i => noticiasFiltro === 'todas' || i.categoria === noticiasFiltro).slice(0, 6);
  box.innerHTML = list.length ? list.map(i => {
    const idx = noticiasItems.indexOf(i);
    return `<button type="button" class="news-item" onclick="openNoticia(${idx})" title="Ler a matéria em ${esc(i.fonte)}">
      <span class="news-ic">${icons[i.categoria] || '📰'}</span>
      <span class="news-main"><b>${esc(i.title)}</b><small>${esc(i.fonte)}${i.at ? ' · ' + noticiaQuando(i.at) : ''} · ler a matéria ›</small></span>
    </button>`;
  }).join('') : '<span class="muted small">Nenhuma notícia nesta categoria agora. Toque em ↻ Atualizar.</span>';
}
function filterNoticias(f) {
  noticiasFiltro = f;
  document.querySelectorAll('.news-filter').forEach(b => b.classList.toggle('sel', b.getAttribute('onclick') === `filterNoticias('${f}')`));
  paintNoticias();
}
function openNoticia(idx) {
  const i = noticiasItems[idx];
  if (i && /^https?:\/\//.test(i.link)) window.open(i.link, '_blank');
}
async function loadNoticias(force) {
  const box = document.getElementById('noticias-list');
  if (!box || noticiasLoading) return;
  if (!force && noticiasItems.length) { paintNoticias(); return; }
  if (!force) {
    try {
      const cached = JSON.parse(localStorage.getItem('pioNoticiasCache') || 'null');
      if (cached && Array.isArray(cached.items) && cached.items.length && Date.now() - cached.at < 30 * 60 * 1000) {
        noticiasItems = cached.items; paintNoticias(); return;
      }
    } catch (e) {}
  }
  noticiasLoading = true;
  if (force) box.innerHTML = '<span class="muted small">Buscando notícias novas…</span>';
  try {
    const r = await api('/api/noticias' + (force ? '?refresh=1' : ''));
    if (r && Array.isArray(r.items) && r.items.length) {
      noticiasItems = r.items;
      try { localStorage.setItem('pioNoticiasCache', JSON.stringify({at: Date.now(), items: r.items})); } catch (e) {}
      paintNoticias();
    } else if (!noticiasItems.length) {
      box.innerHTML = '<span class="muted small">Notícias indisponíveis no momento (sem internet?). Toque em ↻ Atualizar para tentar de novo.</span>';
    }
  } catch (e) {
    if (!noticiasItems.length)
      box.innerHTML = '<span class="muted small">Notícias indisponíveis no momento (sem internet?). Toque em ↻ Atualizar para tentar de novo.</span>';
  } finally { noticiasLoading = false; }
}
function startEditCards() {
  if (!isAdmin()) return notifyUser('Só o administrador pode editar os cards.');
  cardsEditMode = true; render();
  notifyUser('🃏 Modo editar cards: arraste, use − e ＋ ou estique pelo canto ⤡, mude a cor no 🎨 e use a galeria abaixo.');
}
function finishEditCards() {
  cardsEditMode = false; render();
  notifyUser('Layout dos cards salvo! ✅');
}
async function resetCardsLayout() {
  if (!await askConfirm('Voltar o layout dos cards ao padrão?\n\nOrdem, tamanhos e cards visíveis voltam ao original. Estilo e cores escolhidos são mantidos.')) return;
  await saveCardsPatch({kpiOrder: KPI_CARDS.map(([id]) => id), kpiHidden: [...KPI_EXTRA], panelHidden: [], kpiSizes: {}}, 'Layout dos cards voltou ao padrão ✅');
}
let cardDragState = null;
let cardClickSuppressUntil = 0;
function suppressCardClick() { return Date.now() < cardClickSuppressUntil; }
async function resizeCardStep(id, dir) {
  if (!isAdmin()) return;
  const size = kpiSizeOf(id);
  let span = size.span, h = size.h || 0;
  if (dir > 0) { if (span < 3) span += 1; else h = Math.min(380, (h || 170) + 40); }
  else if (h > 150) h = Math.max(110, h - 40);
  else if (span > 1) span -= 1;
  else if (h) h = 0;
  else return notifyUser('Este card já está no menor tamanho 🙂');
  const sizes = Object.assign({}, kpiSizesOf(), {[id]: {span, h}});
  await saveCardsPatch({kpiSizes: sizes}, dir > 0 ? 'Card aumentado 🃏' : 'Card diminuído 🃏');
}
function startCardDrag(ev, id, free) {
  if ((!cardsEditMode && !free) || ev.button > 0) return;
  if (!free && ev.target.closest('button, input, label, .card-resize')) return;
  if (free) { ev.preventDefault(); ev.stopPropagation(); }
  const el = ev.currentTarget.closest('.kpi-card') || ev.currentTarget;
  cardDragState = {id, el, x0: ev.clientX, y0: ev.clientY, active: false};
  el.setPointerCapture && ev.pointerId != null && el.setPointerCapture(ev.pointerId);
  const move = e => {
    if (!cardDragState) return;
    if (!cardDragState.active && Math.hypot(e.clientX - cardDragState.x0, e.clientY - cardDragState.y0) < 9) return;
    cardDragState.active = true;
    el.classList.add('card-dragging');
    const grid = el.parentElement;
    const siblings = [...grid.querySelectorAll('.kpi-card[data-kpi]')].filter(x => x !== el);
    let target = null, after = false;
    for (const sib of siblings) {
      const r = sib.getBoundingClientRect();
      if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) {
        target = sib; after = e.clientX > r.left + r.width / 2; break;
      }
    }
    if (target) grid.insertBefore(el, after ? target.nextSibling : target);
  };
  const up = async () => {
    document.removeEventListener('pointermove', move);
    document.removeEventListener('pointerup', up);
    document.removeEventListener('pointercancel', up);
    const st = cardDragState; cardDragState = null;
    if (!st || !st.active) return;
    cardClickSuppressUntil = Date.now() + 400;
    el.classList.remove('card-dragging');
    const domIds = [...el.parentElement.querySelectorAll('.kpi-card[data-kpi]')].map(x => x.dataset.kpi);
    const order = [...domIds, ...kpiOrderOf().filter(x => !domIds.includes(x))];
    await saveCardsPatch({kpiOrder: order}, '');
  };
  document.addEventListener('pointermove', move);
  document.addEventListener('pointerup', up);
  document.addEventListener('pointercancel', up);
}
let cardResizeState = null;
function startCardResize(ev, id, free) {
  if (!cardsEditMode && !free) return;
  ev.preventDefault(); ev.stopPropagation();
  const el = ev.target.closest('.kpi-card');
  const rect = el.getBoundingClientRect();
  const size = kpiSizeOf(id);
  cardResizeState = {id, el, x0: ev.clientX, y0: ev.clientY, w0: rect.width, h0: size.h || rect.height, span0: size.span};
  el.classList.add('card-resizing');
  const move = e => {
    if (!cardResizeState) return;
    const unit = Math.max(120, cardResizeState.w0 / cardResizeState.span0);
    const span = Math.min(3, Math.max(1, Math.round((cardResizeState.w0 + (e.clientX - cardResizeState.x0)) / unit)));
    const h = Math.min(380, Math.max(110, Math.round(cardResizeState.h0 + (e.clientY - cardResizeState.y0))));
    cardResizeState.span = span; cardResizeState.h = h;
    el.dataset.span = span; el.style.minHeight = h + 'px';
  };
  const up = async () => {
    document.removeEventListener('pointermove', move);
    document.removeEventListener('pointerup', up);
    document.removeEventListener('pointercancel', up);
    const st = cardResizeState; cardResizeState = null;
    if (!st) return;
    cardClickSuppressUntil = Date.now() + 400;
    el.classList.remove('card-resizing');
    const sizes = Object.assign({}, kpiSizesOf(), {[st.id]: {span: st.span || st.span0, h: st.h || Math.round(st.h0)}});
    await saveCardsPatch({kpiSizes: sizes}, '');
  };
  document.addEventListener('pointermove', move);
  document.addEventListener('pointerup', up);
  document.addEventListener('pointercancel', up);
}
async function saveHeroCustom() {
  const checked = (prefix, list) => list.map(([id]) => id).filter(id => { const el = document.getElementById(prefix + id); return el && el.checked; });
  await saveCardsPatch({
    heroTitle: val('heroTitle'), heroSubtitle: val('heroSubtitle'),
    heroAlign: val('heroAlign') === 'centro' ? 'centro' : 'esquerda',
    heroHeight: ['compacto','normal','alto'].includes(val('heroHeight')) ? val('heroHeight') : 'normal',
    heroPhotoOpacity: Math.min(100, Math.max(20, Number(val('heroPhotoOpacity')) || 100)),
    heroInfo: checked('f-heroInfo-', HERO_INFO),
    heroButtons: checked('f-heroBtn-', HERO_BUTTONS)
  }, 'Banner personalizado salvo! 🖼️');
}
async function resetHeroCustom() {
  await saveCardsPatch({heroTitle: '', heroSubtitle: '', heroAlign: 'esquerda', heroHeight: 'normal',
    heroPhotoOpacity: 100, heroInfo: ['osAndamento','prontas','saldo'], heroButtons: ['novaOs','novaVenda','financeiro']},
    'Banner voltou ao padrão ✅');
}
async function resetAppearance() {
  const s = Object.assign({}, DB.settings, {visualStyle: 'padrao', iconSet: 'colorido', heroStyle: 'notebook', actionStyle: 'padrao', cardStyle: 'padrao', cardSize: 'medio', cardColors: {}, kpiOrder: KPI_CARDS.map(([id]) => id), kpiHidden: [...KPI_EXTRA], panelHidden: [], kpiSizes: {}, cardRadius: 20, shadowLevel: 35, glassOpacity: 62, fontScale: 100, density: 'confortavel'});
  await api('/api/settings', {method: 'POST', body: JSON.stringify(s)});
  await loadAll(); render(); notifyUser('Aparência voltou ao padrão ✅');
}
async function saveCustomTheme() {
  const s = Object.assign({}, DB.settings, {themeCustom1: val('themeCustom1'), themeCustom2: val('themeCustom2'), themeCustom3: val('themeCustom3')});
  await api('/api/settings', {method: 'POST', body: JSON.stringify(s)});
  await loadAll(); render();
}

async function loadDemo() {
  if (!await askConfirm('Carregar a base de demonstração?\n\nEntram clientes, OS, serviços, estoque e financeiro fictícios, marcados como demonstração. Seus dados reais não são apagados.')) return;
  const r = await api('/api/demo/load', {method: 'POST', body: '{}'});
  await loadAll(); notifyUser('Demonstração carregada! 🧪\n\nPara apagar depois: Configurações → Backup → Excluir demonstração e começar do zero.'); render();
}
async function clearDemo() {
  if (!await askConfirm('Excluir a demonstração e começar do zero?\n\nApaga SÓ os registros fictícios marcados como demonstração. Configurações, usuários, senhas e dados reais são preservados. Uma cópia de segurança é guardada antes.')) return;
  if (!await askConfirm('Tem certeza? A base de demonstração será excluída agora.')) return;
  const r = await api('/api/demo/clear', {method: 'POST', body: '{}'});
  await loadAll(); notifyUser('Demonstração excluída! ✅\n\nAgora é começar do zero com seus dados reais.'); go('painel');
}
async function backupNow() {
  const r = await api('/api/backup', {method: 'POST', body: '{}'});
  await loadAll(); notifyUser('Backup criado: ' + r.file + ' ✅'); render();
}
async function backupList() {
  const r = await api('/api/backup/list');
  $('#backup-list').innerHTML = r.files.length ? `<table><tr><th>Arquivo</th><th>Tamanho</th><th></th></tr>
    ${r.files.map(f => `<tr class="clickable-row" title="Baixar este backup" onclick="window.location.href='/api/backup/download?file=${encodeURIComponent(f.file)}'"><td><a class="clickable-text" style="text-decoration:none" href="/api/backup/download?file=${encodeURIComponent(f.file)}" onclick="event.stopPropagation()">${esc(f.file)}</a></td><td>${(f.size / 1024).toFixed(1)} KB</td>
    <td><a class="btn small ghost" style="text-decoration:none" href="/api/backup/download?file=${encodeURIComponent(f.file)}" onclick="event.stopPropagation()">Baixar</a>
    <button class="btn small" onclick="event.stopPropagation();restoreBackup('${esc(f.file)}')">Restaurar</button></td></tr>`).join('')}</table>`
    : '<p class="muted">Nenhum backup guardado ainda.</p>';
}
async function restoreBackup(file) {
  if (!await askConfirm('Restaurar este backup? Os dados atuais serão substituídos (uma cópia de segurança é guardada antes).')) return;
  const r = await api('/api/backup/restore', {method: 'POST', body: JSON.stringify({file})});
  await loadAll(); notifyUser('Backup restaurado! ' + JSON.stringify(r.counts)); render();
}
const IMPORT_COUNT_LABELS = {clients: 'clientes', services: 'serviços', products: 'produtos', orders: 'ordens de serviço', sales: 'vendas', finance: 'lançamentos financeiros', stock_moves: 'movimentações de estoque', visits: 'visitas', reminders: 'lembretes', bios: 'BIOS', boardviews: 'boardviews'};
function importCountsText(counts) {
  const parts = Object.keys(IMPORT_COUNT_LABELS)
    .filter(k => counts && counts[k] != null)
    .map(k => `${counts[k]} ${IMPORT_COUNT_LABELS[k]}`);
  return parts.length ? parts.join(' · ') : 'nenhum registro no arquivo';
}
function importFileChosen(input) {
  const btn = document.getElementById('import-run-btn');
  const hint = document.getElementById('import-file-hint');
  const result = document.getElementById('import-result');
  const f = input && input.files && input.files[0];
  if (result) result.innerHTML = '';
  if (btn) btn.disabled = !f;
  if (hint) hint.innerHTML = f
    ? `Arquivo escolhido: <b>${esc(f.name)}</b> (${(f.size / 1024).toFixed(1)} KB). Agora toque em <b>📥 Importar / Restaurar este backup</b>.`
    : 'Escolha primeiro o arquivo de backup acima — o botão acende quando o arquivo estiver escolhido.';
}
async function runImportFile() {
  const input = document.getElementById('import-file');
  const btn = document.getElementById('import-run-btn');
  const hint = document.getElementById('import-file-hint');
  const result = document.getElementById('import-result');
  const f = input && input.files && input.files[0];
  if (!f) {
    if (hint) hint.textContent = 'Escolha primeiro o arquivo de backup acima — o botão acende quando o arquivo estiver escolhido.';
    if (input) input.focus();
    return;
  }
  let data;
  try {
    data = JSON.parse(await f.text());
  } catch (e) {
    if (result) result.innerHTML = `<div class="ia-warn">⚠️ Arquivo inválido: não consegui ler o JSON (${esc(e.message)}). Confira se escolheu o backup-landim.json certo.</div>`;
    return;
  }
  const known = Object.keys(IMPORT_COUNT_LABELS);
  if (!data || typeof data !== 'object' || Array.isArray(data) || (!known.some(k => Array.isArray(data[k])) && !data.settings)) {
    if (result) result.innerHTML = '<div class="ia-warn">⚠️ Este arquivo não parece um backup do Pio-Bancada (não achei clientes, OS, estoque nem configurações nele).</div>';
    return;
  }
  if (!await askConfirm(`Importar / restaurar o backup "${f.name}"?\n\nOs dados atuais serão substituídos pelos do arquivo. Antes, o sistema guarda uma cópia de segurança do estado atual.`)) return;
  if (btn) { btn.disabled = true; btn.textContent = '📥 Importando…'; }
  if (result) result.innerHTML = '<p class="ia-loading">📥 Importando o backup e recarregando os dados…</p>';
  try {
    const r = await api('/api/import', {method: 'POST', body: JSON.stringify({data, replace: true})});
    await loadAll(); render();
    const summary = importCountsText(r.counts);
    const result2 = document.getElementById('import-result');
    if (result2) result2.innerHTML = `<div class="ia-ok">✅ Importação concluída! Entraram: <b>${esc(summary)}</b>. Os dados já foram recarregados.</div>`;
    const backupCard = document.getElementById('config-backup');
    if (backupCard) backupCard.scrollIntoView({behavior: 'smooth', block: 'start'});
    notifyUser('Importação concluída! ✅\n\nEntraram: ' + summary + '.');
  } catch (e) {
    if (btn) { btn.disabled = false; btn.textContent = '📥 Importar / Restaurar este backup'; }
    if (result) result.innerHTML = `<div class="ia-warn">⚠️ Não consegui importar: ${esc(e.message)}</div>`;
  }
}
// Compatibilidade: telas/atalhos antigos que chamavam importFile só escolhem o arquivo;
// a importação de verdade acontece no botão "Importar / Restaurar este backup".
function importFile(input) { importFileChosen(input); }
async function changePassword() {
  try {
    await api('/api/password', {method: 'POST', body: JSON.stringify({current: val('pwcur'), next: val('pwnew')})});
    notifyUser('Senha trocada! ✅');
  } catch (e) { notifyUser(e.message); }
}

// ---------- Impressão A4 e térmica 80mm com Pix ----------
// Layout profissional Landim: cabeçalho com OS em destaque, blocos de
// cliente/equipamento, itens em tabela limpa, totais alinhados, Pix com QR
// e termos legíveis. Só apresentação: dados/valores/texto jurídico intactos.

// Processador e memória da OS: campos próprios; se vazios, extrai das
// especificações da etiqueta (OS antigas) para imprimir mesmo assim.
function cpuMemoryOf(o) {
  let cpu = String((o && o.cpu) || '').trim();
  let memory = String((o && o.memory) || '').trim();
  const specs = String((o && o.specs) || '');
  if ((!cpu || !memory) && specs) {
    const parts = specs.split(/[·;|]/).map(x => x.trim()).filter(Boolean);
    if (!cpu) {
      const p = parts.find(x => /\b(intel|amd|core\s*i[3579]|ryzen|celeron|pentium|athlon|apple\s*m\d|processador|cpu)\b/i.test(x));
      if (p) cpu = p.replace(/^(processador|cpu)\s*:\s*/i, '');
    }
    if (!memory) {
      const p = parts.find(x => /\b(ram|mem[óo]ria|ddr\d?)\b/i.test(x) && /\d+\s*(gb|mb)/i.test(x));
      if (p) memory = p.replace(/^(mem[óo]ria(\s*ram)?|ram)\s*:\s*/i, '');
    }
  }
  return {cpu, memory};
}
function pixPayload(key, amountCents, name, city) {
  const f = (id, v) => id + String(v.length).padStart(2, '0') + v;
  const merchant = f('00', 'BR.GOV.BCB.PIX') + f('01', key);
  let payload = f('00', '01') + f('26', merchant) + f('52', '0000') + f('53', '986');
  if (amountCents > 0) payload += f('54', (amountCents / 100).toFixed(2));
  payload += f('58', 'BR') + f('59', (name || DEFAULT_COMPANY_NAME).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().slice(0, 25))
    + f('60', (city || 'MINDURI').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().slice(0, 15))
    + f('62', f('05', '***')) + '6304';
  let crc = 0xFFFF;
  for (const ch of payload) {
    crc ^= ch.charCodeAt(0) << 8;
    for (let i = 0; i < 8; i++) crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) : (crc << 1);
    crc &= 0xFFFF;
  }
  return payload + crc.toString(16).toUpperCase().padStart(4, '0');
}
function pixBlock(amountCents, thermal) {
  const s = DB.settings || {};
  if (!s.pixKey || amountCents <= 0) return '';
  const payload = pixPayload(s.pixKey, amountCents, s.companyName, s.city || 'São Paulo');
  const qr = 'https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=8&data=' + encodeURIComponent(payload);
  if (thermal) return `<div class="pr-pix-thermal">
    <div class="pr-pix-title">PAGUE COM PIX</div>
    <div class="pr-pix-amount">${money(amountCents)}</div>
    <img src="${qr}" width="150" height="150" alt="QR Code Pix">
    <div class="pr-pix-hint">Abra o app do banco e aponte a câmera para o QR Code.</div>
    <div>Chave: <b>${esc(s.pixKey)}</b></div>
    <div class="pr-pix-code-label">Pix copia e cola:</div>
    <div class="pr-pix-code">${payload}</div></div>`;
  return `<div class="pr-pix">
    <div class="pr-pix-qr"><img src="${qr}" width="128" height="128" alt="QR Code Pix"></div>
    <div class="pr-pix-info">
      <div class="pr-pix-title">Pague com Pix</div>
      <div class="pr-pix-amount">${money(amountCents)}</div>
      <div class="pr-pix-key">Chave Pix: <b>${esc(s.pixKey)}</b></div>
      <div class="pr-pix-steps"><b>1</b> Abra o app do seu banco &nbsp;·&nbsp; <b>2</b> Aponte a câmera para o QR Code &nbsp;·&nbsp; <b>3</b> Confira nome e valor antes de confirmar</div>
      <div class="pr-pix-code">${payload}</div>
    </div></div>`;
}
// Endereço do emitente sem repetir cidade/UF/CEP que já estejam no campo
// endereço (ex.: "rua exemplo 123, Cidade, Cidade/UF, 00000-000").
function printAddressLines(s) {
  s = s || DB.settings || {};
  const norm = v => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const city = String(s.city || '').trim(), uf = String(s.uf || '').trim(), cep = String(s.cep || '').trim();
  const drop = new Set([norm(city), norm(city + '/' + uf), norm(city + ' ' + uf), norm(uf), norm(cep), norm('CEP ' + cep)].filter(Boolean));
  const parts = String(s.address || '').split(',').map(p => p.trim()).filter(p => p && !drop.has(norm(p)));
  const line1 = parts.join(', ');
  const line2 = [city && uf ? city + '/' + uf : (city || uf), cep ? 'CEP ' + cep : ''].filter(Boolean).join(' · ');
  return [line1, line2].filter(Boolean);
}
// Faixa institucional azul (A4). Com plain=true volta o cabeçalho simples,
// usado na etiqueta de equipamento (caixa estreita).
function companyHead(thermal, plain) {
  const s = DB.settings || {};
  const addr = printAddressLines(s);
  if (thermal) return `<div class="center pr-head-thermal">${logoImg(56)}
    <div class="pr-company-thermal">${esc((s.companyName || DEFAULT_COMPANY_NAME))}</div>
    ${addr.map(l => `<div>${esc(l)}</div>`).join('')}
    ${s.whatsapp ? `<div class="pr-thermal-wa">WhatsApp ${esc(s.whatsapp)}</div>` : ''}
    ${s.email ? `<div>${esc(s.email)}</div>` : ''}</div>`;
  if (plain) return `<div class="pr-head">
    ${logoImg(74)}
    <div class="pr-company">
      <div class="pr-company-name">${esc((s.companyName || DEFAULT_COMPANY_NAME))}</div>
      ${addr.map(l => `<div class="pr-company-line">${esc(l)}</div>`).join('')}
      ${s.whatsapp ? `<div class="pr-company-line">WhatsApp ${esc(s.whatsapp)}</div>` : ''}
      ${s.email ? `<div class="pr-company-line">${esc(s.email)}</div>` : ''}
    </div></div>`;
  const slogan = heroTextOf('heroSlogan', '');
  const hours = heroTextOf('heroHours', '');
  return `<header class="pr-band">
    <div class="pr-band-brand">${logoImg(72)}
      <div>
        <div class="pr-band-name">${esc((s.companyName || DEFAULT_COMPANY_NAME))}</div>
        ${slogan ? `<div class="pr-band-slogan">${esc(slogan)}</div>` : ''}
        ${s.document ? `<div class="pr-band-slogan">${esc(s.document)}</div>` : ''}
      </div>
    </div>
    <div class="pr-band-contact">
      ${addr.map(l => `<div>${esc(l)}</div>`).join('')}
      ${s.whatsapp ? `<div class="pr-band-wa">WhatsApp <b>${esc(s.whatsapp)}</b></div>` : ''}
      ${s.email ? `<div>${esc(s.email)}</div>` : ''}
      ${hours ? `<div>${esc(hours)}</div>` : ''}
    </div>
  </header>`;
}
function doPrint(html) {
  $('#print-area').innerHTML = html;
  setTimeout(() => window.print(), 350);
}
function printItemsGroups(o) {
  const items = o.items || [];
  const servicos = items.filter(i => i.kind !== 'produto');
  const pecas = items.filter(i => i.kind === 'produto');
  if (servicos.length && pecas.length)
    return [{title: 'Serviços', items: servicos}, {title: 'Peças', items: pecas}];
  return [{title: '', items}];
}
function printStatusClass(status) {
  return 'pr-status-' + String(status || 'aberta').replace(/[^a-z_]/g, '');
}
// Linha do tempo do atendimento na impressão: mesmos status reais do sistema.
function printTimeline(o) {
  const label = STATUS[o.status] || o.status || '';
  if (o.status === 'cancelada' || o.status === 'orcamento_recusado')
    return `<div class="pr-timeline pr-timeline-bad">Esta ordem está ${esc(String(label).toLowerCase())}.</div>`;
  const stage = OS_STAGE_OF[o.status] || 1;
  const fill = Math.round((stage - 1) / (OS_STAGES.length - 1) * 100);
  return `<div class="pr-timeline" role="img" aria-label="Etapa ${stage} de ${OS_STAGES.length}: ${esc(label)}">
    <div class="pr-tl-track"><div class="pr-tl-fill" style="width:${fill}%"></div></div>
    <div class="pr-tl-steps">${OS_STAGES.map((name, i) =>
      `<div class="pr-tl-step ${i + 1 < stage ? 'done' : i + 1 === stage ? 'now' : ''}"><i>${i + 1 < stage ? '✓' : ''}</i>${name}</div>`).join('')}</div>
    ${o.status === 'aguardando_peca' ? '<div class="pr-tl-note">Aguardando peça para continuar o reparo</div>' : ''}
    ${o.status === 'aguardando_aprovacao' ? '<div class="pr-tl-note">Aguardando sua aprovação do orçamento</div>' : ''}
  </div>`;
}
function printProgressThermal(o) {
  if (o.status === 'cancelada' || o.status === 'orcamento_recusado') return '';
  const stage = OS_STAGE_OF[o.status] || 1;
  const pct = Math.round(stage / OS_STAGES.length * 100);
  return `<div class="pr-progress-thermal">
    <div class="pr-progress-track"><div class="pr-progress-fill" style="width:${pct}%"></div></div>
    <div class="pr-progress-label">Etapa ${stage}/${OS_STAGES.length} · ${esc(OS_STAGES[stage - 1])}</div>
  </div>`;
}
const PRINT_ICONS = {
  cliente: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="3.6"/><path d="M5 20c1.4-3.4 4-5 7-5s5.6 1.6 7 5"/></svg>',
  equipamento: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="4.5" width="14" height="10" rx="1.6"/><path d="M3 19.5h18l-1.6-3H4.6z"/></svg>'
};
function printInfoRow(label, value) {
  return value ? `<div class="pr-info-row"><span>${label}</span><b>${esc(value)}</b></div>` : '';
}
function printFooter(o) {
  const s = DB.settings || {};
  const contact = [s.whatsapp ? 'WhatsApp ' + s.whatsapp : '', s.email || ''].filter(Boolean).join(' · ');
  return `<footer class="pr-footer">
    <div><b>${esc((s.companyName || DEFAULT_COMPANY_NAME))}</b>${contact ? ' · ' + esc(contact) : ''}</div>
    <div class="pr-footer-right">OS #${o.id} · Criado por Rivaldo Landim</div>
  </footer>`;
}
function printOrder(id, format, receipt) {
  const o = DB.orders.find(x => x.id === id);
  const c = DB.clients.find(x => x.id === o.clientId) || {};
  const total = orderTotal(o), paid = orderPaid(o), due = Math.max(0, total - paid);
  const s = DB.settings || {};
  const status = STATUS[o.status] || o.status;
  const payments = orderPayments(o).filter(f => f.paidDate || f.orderPayment);
  const equipName = [o.equipment, o.brandModel].filter(Boolean).join(' — ');
  if (format === 'termica') {
    const groups = printItemsGroups(o);
    doPrint(`<div class="thermal">${companyHead(true)}
      <hr class="pr-rule-double">
      <div class="pr-os-box-thermal">
        <div class="pr-os-thermal">${receipt ? 'COMPROVANTE DE RETIRADA' : 'ORDEM DE SERVIÇO'} #${o.id}</div>
        <div class="pr-status-thermal">${esc(status)}</div>
        <div class="pr-dates-thermal">Abertura: <b>${fmtDate(o.openedDate)}</b>${o.dueDate ? ' · Prazo: <b>' + fmtDate(o.dueDate) + '</b>' : ''}${o.deliveredDate ? '<br>Entrega: <b>' + fmtDate(o.deliveredDate) + '</b>' : ''}</div>
        ${printProgressThermal(o)}
      </div>
      ${receipt ? `<div class="pr-line-thermal">Declaro que retirei o equipamento abaixo${o.deliveredDate ? ' em <b>' + fmtDate(o.deliveredDate) + '</b>' : ''}, conferido no ato da entrega.</div>` : ''}
      <div class="pr-label-thermal">CLIENTE</div>
      <div class="pr-main-thermal">${esc(c.name || '')}</div>
      ${c.document ? `<div class="pr-line-thermal">${esc(c.document)}</div>` : ''}
      ${c.phone ? `<div class="pr-line-thermal">Tel: ${esc(c.phone)}</div>` : ''}
      ${c.email ? `<div class="pr-line-thermal">${esc(c.email)}</div>` : ''}
      ${c.address ? `<div class="pr-line-thermal">${esc(c.address)}</div>` : ''}
      <div class="pr-label-thermal">EQUIPAMENTO</div>
      <div class="pr-main-thermal">${esc(equipName)}</div>
      ${o.serial ? `<div class="pr-line-thermal">Série: ${esc(o.serial)}</div>` : ''}
      ${o.assetTag ? `<div class="pr-line-thermal">Patrimônio: ${esc(o.assetTag)}</div>` : ''}
      ${editionPrintRows(o,true)}
      ${o.specs ? `<div class="pr-line-thermal">Configuração: ${esc(o.specs)}</div>` : ''}
      ${o.accessories ? `<div class="pr-line-thermal">Acessórios: ${esc(o.accessories)}</div>` : ''}
      ${o.problem ? `<div class="pr-line-thermal"><b>Defeito:</b> ${esc(o.problem)}</div>` : ''}
      ${o.diagnosis ? `<div class="pr-line-thermal"><b>Diagnóstico:</b> ${esc(o.diagnosis)}</div>` : ''}
      ${o.solution ? `<div class="pr-line-thermal"><b>Serviço realizado:</b> ${esc(o.solution)}</div>` : ''}
      <div class="pr-label-thermal">SERVIÇOS E PEÇAS</div>
      ${groups.map(g => `${g.title ? `<div class="pr-label-thermal">${g.title.toUpperCase()}</div>` : ''}` +
        g.items.map(i => `<div class="pr-item-thermal"><span>${esc(i.name)}</span><span>${money(i.qty * i.unitCents)}</span></div>
          <div class="pr-item-sub-thermal">${i.qty} x ${money(i.unitCents)}</div>`).join('')).join('') || '<div class="pr-line-thermal">Nenhum item lançado.</div>'}
      <div class="pr-totals-thermal">
        ${o.discountCents ? `<div class="pr-row-thermal"><span>Desconto</span><span>− ${money(o.discountCents)}</span></div>` : ''}
        <div class="pr-total-thermal"><span>TOTAL</span><span>${money(total)}</span></div>
        <div class="pr-row-thermal"><span>Recebido</span><span>${money(paid)}</span></div>
        <div class="pr-due-thermal ${due > 0 ? '' : 'paid-off'}"><span>FALTA PAGAR</span><span>${money(due)}</span></div>
      </div>
      ${payments.map(f => `<div class="pr-item-sub-thermal">Pagamento: ${esc(paymentLabel(f))} ${money(f.amountCents)}${f.paidDate ? ' em ' + fmtDate(f.paidDate) : ''}</div>`).join('')}
      ${pixBlock(due, true)}
      ${termsPrintHtml(o, true)}
      <div class="pr-signs-thermal">
        <div class="pr-sign-col-thermal">
          ${techSignatureOf(o) ? `<img class="pr-sign-img-thermal" src="${esc(techSignatureOf(o))}" alt="Assinatura do técnico">` : '<div class="pr-sign-space-thermal"></div>'}
          <div class="pr-sign-line-thermal">${esc(techName())}<br>Técnico</div>
        </div>
        <div class="pr-sign-col-thermal">
          ${o.signature ? `<img class="pr-sign-img-thermal" src="${esc(o.signature)}" alt="Assinatura do cliente">` : '<div class="pr-sign-space-thermal"></div>'}
          <div class="pr-sign-line-thermal">${esc(o.signature ? (o.signatureName || c.name || 'Cliente') : (c.name || 'Cliente'))}<br>Cliente${o.signature && o.signedAt ? '<br>Retirada · ' + new Date(o.signedAt).toLocaleString('pt-BR') : ''}</div>
        </div>
      </div>
      <hr class="pr-rule-double">
      <div class="pr-thanks-thermal">Garantia de ${s.warrantyDays ?? 90} dias<br>Obrigado pela preferência!</div>
      <div class="center"><span class="pr-credit">Criado por Rivaldo Landim</span></div></div>`);
    return;
  }
  const groups = printItemsGroups(o);
  let zebra = false;
  const itemRows = groups.map(g =>
    `${g.title ? `<tr class="pr-group-row"><td colspan="4">${g.title}</td></tr>` : ''}` +
    g.items.map(i => { zebra = !zebra; return `<tr class="${zebra ? 'pr-zebra' : ''}"><td>${esc(i.name)}</td><td class="pr-qty">${i.qty}</td><td class="pr-num">${money(i.unitCents)}</td><td class="pr-num pr-sub">${money(i.qty * i.unitCents)}</td></tr>`; }).join('')
  ).join('');
  doPrint(`<div class="sheet pr-sheet">
    ${companyHead(false)}
    <div class="pr-docbar">
      <div>
        <div class="pr-doc-label">${receipt ? 'Comprovante de Retirada' : 'Ordem de Serviço'}</div>
        <div class="pr-doc-number">Nº ${o.id}</div>
      </div>
      <div class="pr-doc-right">
        <span class="pr-status ${printStatusClass(o.status)}">${esc(status)}</span>
        <div class="pr-dates">
          <div class="pr-date"><span>Abertura</span><b>${fmtDate(o.openedDate)}</b></div>
          <div class="pr-date"><span>Prazo</span><b>${fmtDate(o.dueDate)}</b></div>
          <div class="pr-date"><span>Entrega</span><b>${fmtDate(o.deliveredDate)}</b></div>
        </div>
      </div>
    </div>
    ${printTimeline(o)}
    ${receipt ? `<p class="pr-receipt-note">Declaro que retirei o equipamento abaixo${o.deliveredDate ? ' em <b>' + fmtDate(o.deliveredDate) + '</b>' : ''}, conferido no ato da entrega.</p>` : ''}
    <div class="pr-grid">
      <section class="pr-card">
        <div class="pr-card-head"><span class="pr-card-ic">${PRINT_ICONS.cliente}</span><span class="pr-card-title">Cliente</span></div>
        <div class="pr-card-main">${esc(c.name || '')}</div>
        ${printInfoRow('Documento', c.document)}
        ${printInfoRow('Telefone', c.phone)}
        ${printInfoRow('E-mail', c.email)}
        ${printInfoRow('Endereço', c.address)}
      </section>
      <section class="pr-card">
        <div class="pr-card-head"><span class="pr-card-ic">${PRINT_ICONS.equipamento}</span><span class="pr-card-title">Equipamento</span></div>
        ${o.equipmentImageUrl ? `<img class="pr-equip-photo" src="${esc(o.equipmentImageUrl)}" alt="">` : ''}
        <div class="pr-card-main">${esc(equipName)}</div>
        ${printInfoRow('Nº de série', o.serial)}
        ${printInfoRow('Patrimônio', o.assetTag)}
        ${editionPrintRows(o,false)}
        ${printInfoRow('Configuração', o.specs)}
        ${printInfoRow('Acessórios', o.accessories)}
        ${o.problem ? `<div class="pr-defect"><b>Defeito relatado:</b> ${esc(o.problem)}</div>` : ''}
      </section>
    </div>
    ${o.diagnosis ? `<section class="pr-block"><div class="pr-section-head"><h3>Diagnóstico / laudo</h3></div><div class="pr-text-box">${esc(o.diagnosis)}</div></section>` : ''}
    ${o.solution ? `<section class="pr-block"><div class="pr-section-head"><h3>Serviço realizado</h3></div><div class="pr-text-box">${esc(o.solution)}</div></section>` : ''}
    <section class="pr-block">
      <div class="pr-section-head"><h3>Serviços e peças</h3></div>
      <table class="pr-items">
        <thead><tr><th>Descrição</th><th class="pr-qty">Qtd</th><th class="pr-num">Unitário</th><th class="pr-num">Subtotal</th></tr></thead>
        <tbody>${itemRows || '<tr><td colspan="4" class="pr-empty">Nenhum item lançado.</td></tr>'}</tbody>
      </table>
      <div class="pr-totals-wrap">
        <div class="pr-payments"><h4>Pagamentos</h4>
        ${payments.length ? payments.map(f =>
          `<div class="pr-pay-line"><i>✓</i><span><b>${esc(paymentLabel(f) || '—')}</b> — ${money(f.amountCents)}${f.paidDate ? ' em ' + fmtDate(f.paidDate) : ' (a receber da operadora, vence ' + fmtDate(f.dueDate) + ')'}</span></div>`).join('')
          : '<div class="pr-pay-line"><span>Nenhum pagamento registrado ainda.</span></div>'}
        ${s.whatsapp ? `<div class="pr-pay-note">Dúvidas sobre esta ordem? Fale conosco no WhatsApp <b>${esc(s.whatsapp)}</b>.</div>` : ''}
        </div>
        <div class="pr-totals">
          ${o.discountCents ? `<div class="pr-total-row"><span>Desconto</span><b>− ${money(o.discountCents)}</b></div>` : ''}
          <div class="pr-total-row pr-total-main"><span>Total</span><b>${money(total)}</b></div>
          <div class="pr-total-row"><span>Recebido</span><b>${money(paid)}</b></div>
          <div class="pr-total-row pr-total-due ${due > 0 ? 'has-due' : 'paid-off'}"><span>Falta pagar</span><b>${money(due)}</b></div>
        </div>
      </div>
    </section>
    ${(o.photoBefore || o.photoAfter) ? `<section class="pr-block"><div class="pr-section-head"><h3>Fotos antes / depois</h3></div><div class="ba-print">
      ${o.photoBefore ? `<figure><img src="${esc(o.photoBefore)}" alt="Antes"><figcaption>Antes</figcaption></figure>` : ''}
      ${o.photoAfter ? `<figure><img src="${esc(o.photoAfter)}" alt="Depois"><figcaption>Depois</figcaption></figure>` : ''}
    </div></section>` : ''}
    ${pixBlock(due, false)}
    ${termsPrintHtml(o, false)}
    <div class="pr-signs">
      <div class="pr-sign-col">
        ${techSignatureOf(o) ? `<img class="pr-sign-img" src="${esc(techSignatureOf(o))}" alt="Assinatura do técnico">` : '<div class="pr-sign-space"></div>'}
        <div class="pr-sign-line">
        <div class="pr-sign-name">${esc(techName())}</div>
        <div class="pr-sign-role">Técnico responsável${s.companyName ? ' · ' + esc(s.companyName) : ''}</div></div></div>
      <div class="pr-sign-col">
        ${o.signature ? `<img class="pr-sign-img" src="${esc(o.signature)}" alt="Assinatura de retirada do cliente">` : '<div class="pr-sign-space"></div>'}
        <div class="pr-sign-line">
          <div class="pr-sign-name">${esc(o.signature ? (o.signatureName || c.name || 'Cliente') : (c.name || 'Cliente'))}</div>
          <div class="pr-sign-role">Cliente</div>
          ${o.signature && o.signedAt ? '<div class="pr-sign-when">Assinatura de retirada · ' + new Date(o.signedAt).toLocaleString('pt-BR') + '</div>' : ''}
        </div>
      </div>
    </div>
    ${printFooter(o)}
  </div>`);
}
function printSale(id, format) {
  const sale = DB.sales.find(x => x.id === id); if (!sale) return;
  const thermal = format === 'termica';
  doPrint(`<div class="${thermal ? 'thermal' : 'sheet pr-sheet'}"><div class="${thermal ? '' : 'pr-sale-head'}">${companyHead(thermal)}</div>${thermal ? '<hr class="pr-rule-double">' : ''}
    <div class="center"><b>VENDA #${sale.id}</b> · ${fmtDate(sale.date)}</div><hr>
    Cliente: ${esc(sale.clientId ? clientName(sale.clientId) : 'Consumidor')}<br>
    ${(sale.items || []).map(i => `${esc(i.name)}<br>${i.qty} x ${money(i.unitCents)} = ${money(i.qty * i.unitCents)}<br>`).join('')}
    <b>TOTAL: ${money(sale.totalCents)}</b> (${esc(sale.paymentMethod || '')})
    ${pixBlock(sale.paymentMethod === 'Pix' ? sale.totalCents : 0, thermal)}<hr>
    <div class="center">Obrigado pela preferência!<br>Criado por Rivaldo Landim</div></div>`);
}
boot();

// ---------- Visualizador de boardview embutido ----------
// Lê no próprio Pio-Bancada: GenCAD/.cad, .brd/.bv/.bvr/.bdv em texto, .asc,
// PDF, imagem e .zip com boardview dentro. Formatos criptografados/binários
// (.fz ASUS, .tvw Tebo, Allegro) mostram o que dá para extrair (textos,
// componentes e redes encontrados) e oferecem baixar/abrir no programa externo.
let bvState = null;
const BV_EXTS = ['.brd', '.bv', '.bvr', '.bdv', '.fz', '.cad', '.tvw', '.asc', '.pdf', '.png', '.jpg', '.jpeg', '.zip'];
function bvExt(name) { const m = String(name || '').toLowerCase().match(/\.[a-z0-9]+$/); return m ? m[0] : ''; }
async function openBoardviewViewer(id) {
  const b = (DB.boardviews || []).find(x => x.id === id);
  if (!b || !b.fileName) return notifyUser('Este boardview ainda não tem arquivo enviado.');
  modal(`<h2>🧩 ${esc(boardviewTitle(b))}</h2><p class="muted">Abrindo <b>${esc(b.fileName)}</b> no visualizador embutido…</p>`);
  try {
    const r = await fetch('/api/boardviews/file?id=' + id);
    if (!r.ok) throw new Error('Não consegui baixar o arquivo do banco.');
    const buf = await r.arrayBuffer();
    await bvOpenBuffer(buf, b.fileName, b);
  } catch (e) { modal(`<h2>🧩 Boardview</h2><p class="ia-warn">⚠️ ${esc(e.message)}</p><p><button class="btn ghost" onclick="closeModal()">Fechar</button></p>`); }
}
async function bvOpenBuffer(buf, fileName, rec) {
  const ext = bvExt(fileName);
  if (ext === '.zip') {
    const inner = await bvUnzipPick(buf);
    if (!inner) return bvShowFallback(buf, fileName, rec, 'Não achei boardview/PDF/imagem dentro deste ZIP.');
    return bvOpenBuffer(inner.buf, inner.name, rec);
  }
  if (ext === '.pdf') return bvShowEmbed(buf, fileName, rec, 'application/pdf');
  if (['.png', '.jpg', '.jpeg'].includes(ext)) return bvShowEmbed(buf, fileName, rec, ext === '.png' ? 'image/png' : 'image/jpeg');
  const parsed = bvParse(buf, fileName);
  if (parsed.components.some(c => c.x != null) || parsed.pins.length) return bvShowCanvas(parsed, fileName, rec);
  return bvShowFallback(buf, fileName, rec, parsed.note || 'Não consegui montar o desenho desta placa a partir deste arquivo.', parsed);
}
async function bvUnzipPick(buf) {
  try {
    const dv = new DataView(buf); const bytes = new Uint8Array(buf);
    let eocd = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 66000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) return null;
    const count = dv.getUint16(eocd + 10, true); let off = dv.getUint32(eocd + 16, true);
    const entries = [];
    for (let n = 0; n < count && off + 46 <= bytes.length; n++) {
      if (dv.getUint32(off, true) !== 0x02014b50) break;
      const method = dv.getUint16(off + 10, true), csize = dv.getUint32(off + 20, true);
      const nlen = dv.getUint16(off + 28, true), elen = dv.getUint16(off + 30, true), clen = dv.getUint16(off + 32, true);
      const lho = dv.getUint32(off + 42, true);
      const name = new TextDecoder().decode(bytes.slice(off + 46, off + 46 + nlen));
      entries.push({name, method, csize, lho}); off += 46 + nlen + elen + clen;
    }
    const pick = entries.filter(e => BV_EXTS.includes(bvExt(e.name)) && bvExt(e.name) !== '.zip')
      .sort((a, b2) => (bvExt(a.name) === '.pdf' ? 1 : 0) - (bvExt(b2.name) === '.pdf' ? 1 : 0))[0];
    if (!pick) return null;
    const nlen = dv.getUint16(pick.lho + 26, true), elen = dv.getUint16(pick.lho + 28, true);
    const start = pick.lho + 30 + nlen + elen;
    const data = bytes.slice(start, start + pick.csize);
    if (pick.method === 0) return {name: pick.name.split('/').pop(), buf: data.buffer};
    if (pick.method === 8 && window.DecompressionStream) {
      const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      return {name: pick.name.split('/').pop(), buf: await new Response(stream).arrayBuffer()};
    }
    return null;
  } catch (e) { return null; }
}
function bvParse(buf, fileName) {
  const bytes = new Uint8Array(buf);
  let printable = 0; const sample = Math.min(bytes.length, 20000);
  for (let i = 0; i < sample; i++) if (bytes[i] === 9 || bytes[i] === 10 || bytes[i] === 13 || (bytes[i] >= 32 && bytes[i] < 127)) printable++;
  const isText = sample && printable / sample > 0.85;
  const text = new TextDecoder(isText ? 'utf-8' : 'latin1').decode(bytes);
  const comps = new Map(), pins = [], nets = new Map(), outline = [];
  const REFDES = /^[A-Z]{1,5}\d{1,6}[A-Z]?$/i;
  const getComp = name => { const k = name.toUpperCase(); if (!comps.has(k)) comps.set(k, {name: k, x: null, y: null, side: '', rot: null, pins: []}); return comps.get(k); };
  const num = t => { const v = parseFloat(String(t).replace(',', '.')); return Number.isFinite(v) ? v : null; };
  let section = '', curComp = null, curNet = '';
  const lines = text.split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim(); if (!line) continue;
    const up = line.toUpperCase();
    if (up.startsWith('$')) { section = up.split(/\s+/)[0]; curComp = null; continue; }
    const toks = line.split(/[\s,;]+/).filter(Boolean);
    if (!toks.length) continue;
    const t0 = toks[0].toUpperCase();
    // GenCAD
    if (t0 === 'COMPONENT' && toks[1]) { curComp = getComp(toks[1]); continue; }
    if (t0 === 'PLACE' && curComp) { curComp.x = num(toks[1]); curComp.y = num(toks[2]); continue; }
    if (t0 === 'LAYER' && curComp) { curComp.side = /BOT/i.test(toks[1] || '') ? 'bottom' : 'top'; continue; }
    if ((t0 === 'ROTATION' || t0 === 'ROTATE') && curComp) { curComp.rot = num(toks[1]); continue; }
    if (t0 === 'SIGNAL' && toks[1]) { curNet = toks[1]; if (!nets.has(curNet)) nets.set(curNet, []); continue; }
    if (t0 === 'NODE' && toks[1]) {
      const ref = toks[1].toUpperCase(), pin = toks[2] || '';
      const p = {ref, pin: String(pin), net: curNet, x: num(toks[3]), y: num(toks[4]), side: ''};
      pins.push(p); getComp(ref).pins.push(p); if (curNet) nets.get(curNet).push(p); continue;
    }
    if (t0 === 'OUTLINE' || section === '$BOARD') { const x = num(toks[toks.length - 2]), y = num(toks[toks.length - 1]); if (x != null && y != null) outline.push([x, y]); }
    // Pino: REF.PINO [rede] x y  |  PIN REF PINO rede x y
    const pinMatch = line.match(/^([A-Za-z]{1,5}\d{1,6}[A-Za-z]?)[.\s]([A-Za-z0-9]{1,6})\b(.*)$/);
    const nums = toks.map(num).filter(v => v != null);
    if (t0 === 'PIN' && toks[1] && REFDES.test(toks[1])) {
      const p = {ref: toks[1].toUpperCase(), pin: toks[2] || '', net: toks[3] || '', x: nums[nums.length - 2] ?? null, y: nums[nums.length - 1] ?? null, side: /BOT/i.test(line) ? 'bottom' : /TOP/i.test(line) ? 'top' : ''};
      pins.push(p); getComp(p.ref).pins.push(p); continue;
    }
    // Componente com coordenadas: REF x y [lado] [rotação] ...
    if (REFDES.test(toks[0]) && nums.length >= 2 && !/^(GND|VCC|VDD)$/i.test(toks[0])) {
      const c = getComp(toks[0]);
      if (c.x == null) { c.x = nums[0]; c.y = nums[1]; }
      if (/BOT|BOTTOM|\bB\b/i.test(line)) c.side = 'bottom'; else if (/TOP|\bT\b/i.test(line)) c.side = c.side || 'top';
      if (pinMatch && toks[0].includes('.')) { /* tratado abaixo */ }
      continue;
    }
    if (pinMatch && nums.length >= 2 && line.includes('.')) {
      const p = {ref: pinMatch[1].toUpperCase(), pin: pinMatch[2], net: '', x: nums[nums.length - 2], y: nums[nums.length - 1], side: /BOT/i.test(line) ? 'bottom' : ''};
      pins.push(p); getComp(p.ref).pins.push(p);
    }
  }
  // Componentes só com pinos posicionados ganham posição média dos pinos
  for (const c of comps.values()) if (c.x == null) {
    const ps = c.pins.filter(p => p.x != null);
    if (ps.length) { c.x = ps.reduce((s, p) => s + p.x, 0) / ps.length; c.y = ps.reduce((s, p) => s + p.y, 0) / ps.length; }
  }
  const components = [...comps.values()];
  const strings = isText ? [] : bvStrings(bytes);
  if (!components.length && strings.length) {
    const seen = new Set();
    for (const s of strings) for (const tok of s.split(/[^A-Za-z0-9+]+/)) {
      if (REFDES.test(tok) && !seen.has(tok.toUpperCase()) && seen.size < 400) { seen.add(tok.toUpperCase()); getComp(tok); }
      if (/^(GND|VCC|VDD|\+3V3|\+5V|\+12V|VBAT|VIN)$/i.test(tok) && !nets.has(tok.toUpperCase())) nets.set(tok.toUpperCase(), []);
    }
  }
  const ext = bvExt(fileName);
  let note = '';
  if (ext === '.fz') note = 'Arquivo .fz (ASUS/Pegatron) é criptografado: o Pio-Bancada mostra o que conseguiu extrair, mas o desenho completo abre no OpenBoardView (com a chave FZ), FlexBV ou BoardViewer.';
  else if (ext === '.tvw') note = 'Arquivo .tvw (Tebo-ICT) é binário proprietário: o desenho completo abre no BoardViewer, FlexBV ou Tebo-ICT View. Abaixo, o que deu para extrair.';
  else if (!isText) note = 'Arquivo binário/proprietário: mostro textos, componentes e redes encontrados. Para o desenho completo, baixe e abra no OpenBoardView, FlexBV ou BoardViewer.';
  return {components: [...comps.values()], pins, nets, outline, strings, isText, note, format: ext.replace('.', '').toUpperCase() || 'boardview'};
}
function bvStrings(bytes) {
  const out = []; let cur = '';
  for (let i = 0; i < bytes.length && out.length < 3000; i++) {
    const c = bytes[i];
    if (c >= 32 && c < 127) cur += String.fromCharCode(c);
    else { if (cur.length >= 4) out.push(cur); cur = ''; }
  }
  if (cur.length >= 4) out.push(cur);
  return out;
}
function bvHeaderHtml(fileName, rec, extra) {
  return `<div class="rowflex" style="flex-wrap:wrap;justify-content:space-between;align-items:center">
    <h2 style="margin:0">🧩 ${esc(rec ? boardviewTitle(rec) : fileName)}</h2>
    <span class="rowflex" style="flex-wrap:wrap">
      ${rec ? `<a class="btn small" style="text-decoration:none" href="/api/boardviews/file?id=${rec.id}">${icon('download', 18)}<span>Baixar arquivo</span></a>` : ''}
      <button class="btn small ghost" onclick="closeModal()">Fechar</button>
    </span></div>
  <p class="muted small" style="margin:6px 0 10px"><b>${esc(fileName)}</b>${extra ? ' · ' + extra : ''} · Confira sempre o código e a revisão impressos na placa.</p>`;
}
function bvShowEmbed(buf, fileName, rec, mime) {
  const url = URL.createObjectURL(new Blob([buf], {type: mime}));
  modal(`<div class="bv-viewer">${bvHeaderHtml(fileName, rec, mime === 'application/pdf' ? 'PDF/esquema embutido' : 'imagem da placa')}
    ${mime === 'application/pdf'
      ? `<iframe class="bv-embed" src="${url}" title="Boardview PDF"></iframe>`
      : `<div class="bv-imgwrap"><img class="bv-img" src="${url}" alt="Boardview"></div>
         <p class="rowflex"><button class="btn small" onclick="bvImgZoom(1.25)">＋ Zoom</button><button class="btn small" onclick="bvImgZoom(0.8)">－ Zoom</button></p>`}
  </div>`);
  bvState = {imgScale: 1};
}
function bvImgZoom(f) { bvState.imgScale = Math.min(6, Math.max(0.3, (bvState.imgScale || 1) * f)); const img = document.querySelector('.bv-img'); if (img) img.style.width = (bvState.imgScale * 100) + '%'; }
function bvShowFallback(buf, fileName, rec, note, parsed) {
  parsed = parsed || bvParse(buf, fileName);
  const comps = parsed.components.map(c => c.name).sort();
  const netNames = [...parsed.nets.keys()].sort();
  modal(`<div class="bv-viewer">${bvHeaderHtml(fileName, rec, 'formato ' + parsed.format)}
    <p class="ia-warn">⚠️ ${esc(note)}</p>
    <p class="rowflex" style="flex-wrap:wrap">
      ${rec ? `<a class="btn" style="text-decoration:none" href="/api/boardviews/file?id=${rec.id}">${icon('download', 18)}<span>Baixar para abrir no programa externo</span></a>` : ''}
      <span class="muted small">Programas gratuitos: <b>OpenBoardView</b>, <b>FlexBV</b>, <b>BoardViewer</b>.</span></p>
    ${comps.length ? `<h3>Componentes encontrados (${comps.length})</h3><p class="bv-chips">${comps.slice(0, 300).map(c => `<span class="badge">${esc(c)}</span>`).join(' ')}</p>` : ''}
    ${netNames.length ? `<h3>Redes encontradas (${netNames.length})</h3><p class="bv-chips">${netNames.slice(0, 200).map(c => `<span class="badge">${esc(c)}</span>`).join(' ')}</p>` : ''}
    ${parsed.strings.length ? `<h3>Textos extraídos do arquivo</h3><pre class="bv-text">${esc(parsed.strings.slice(0, 400).join('\n'))}</pre>` : ''}
  </div>`);
}
function bvShowCanvas(parsed, fileName, rec) {
  const positioned = parsed.components.filter(c => c.x != null);
  const xs = [...positioned.map(c => c.x), ...parsed.pins.filter(p => p.x != null).map(p => p.x), ...parsed.outline.map(o => o[0])];
  const ys = [...positioned.map(c => c.y), ...parsed.pins.filter(p => p.y != null).map(p => p.y), ...parsed.outline.map(o => o[1])];
  const bbox = {minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys)};
  if (!(bbox.maxX > bbox.minX)) { bbox.maxX = bbox.minX + 1; }
  if (!(bbox.maxY > bbox.minY)) { bbox.maxY = bbox.minY + 1; }
  bvState = {parsed, bbox, scale: 1, ox: 0, oy: 0, flip: false, side: 'ambos', selected: null, highlightNet: '', pointers: new Map(), pinch: 0};
  modal(`<div class="bv-viewer">${bvHeaderHtml(fileName, rec, parsed.components.length + ' componente(s) · ' + parsed.pins.length + ' pino(s) · ' + parsed.nets.size + ' rede(s)')}
    ${parsed.note ? `<p class="ia-warn">⚠️ ${esc(parsed.note)}</p>` : ''}
    <div class="bv-toolbar">
      <input id="bv-find" type="search" placeholder="🔎 Componente, pino ou rede (ex.: PU1, GND)…" onkeydown="if(event.key==='Enter')bvFind()">
      <button class="btn small" onclick="bvFind()">Buscar</button>
      <button class="btn small ghost" onclick="bvZoom(1.3)">＋</button>
      <button class="btn small ghost" onclick="bvZoom(0.75)">－</button>
      <button class="btn small ghost" onclick="bvResetView()">Enquadrar</button>
      <button class="btn small ghost" id="bv-flip" onclick="bvFlip()">🔄 Virar lado</button>
      <select id="bv-side" onchange="bvSetSide(this.value)" aria-label="Lado da placa">
        <option value="ambos">Topo + verso</option><option value="top">Só topo</option><option value="bottom">Só verso</option>
      </select>
    </div>
    <div class="bv-stage"><canvas id="bv-canvas"></canvas>
      <div class="bv-info" id="bv-info">Toque num componente ou pino para ver detalhes e destacar a rede. Arraste para mover, role/pince para zoom.</div>
    </div>
  </div>`);
  bvSetupCanvas(); bvResetView();
}
function bvCanvas() { return document.getElementById('bv-canvas'); }
function bvSetupCanvas() {
  const cv = bvCanvas(); if (!cv) return;
  const resize = () => { const r = cv.parentElement.getBoundingClientRect(); cv.width = Math.max(300, r.width); cv.height = Math.max(320, Math.min(620, window.innerHeight * 0.62)); bvDraw(); };
  resize(); window.addEventListener('resize', resize, {once: true});
  cv.addEventListener('wheel', e => { e.preventDefault(); bvZoom(e.deltaY < 0 ? 1.15 : 0.87, e.offsetX, e.offsetY); }, {passive: false});
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); bvState.pointers.set(e.pointerId, {x: e.offsetX, y: e.offsetY, moved: false}); });
  cv.addEventListener('pointermove', e => {
    const p = bvState.pointers.get(e.pointerId); if (!p) return;
    const dx = e.offsetX - p.x, dy = e.offsetY - p.y;
    if (Math.abs(dx) + Math.abs(dy) > 3) p.moved = true;
    if (bvState.pointers.size === 2) {
      const pts = [...bvState.pointers.values()]; pts[bvState.pointers.has(e.pointerId) ? [...bvState.pointers.keys()].indexOf(e.pointerId) : 0] = {x: e.offsetX, y: e.offsetY};
      const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (bvState.pinch) bvZoom(d / bvState.pinch, (pts[0].x + pts[1].x) / 2, (pts[0].y + pts[1].y) / 2);
      bvState.pinch = d;
    } else if (p.moved) { bvState.ox += dx; bvState.oy += dy; bvDraw(); }
    p.x = e.offsetX; p.y = e.offsetY;
  });
  const up = e => {
    const p = bvState.pointers.get(e.pointerId);
    bvState.pointers.delete(e.pointerId); if (bvState.pointers.size < 2) bvState.pinch = 0;
    if (p && !p.moved) bvPick(e.offsetX, e.offsetY);
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
}
function bvToScreen(x, y) {
  const b = bvState.bbox;
  const bx = bvState.flip ? (b.minX + b.maxX - x) : x;
  return [bvState.ox + (bx - b.minX) * bvState.scale, bvState.oy + (b.maxY - y) * bvState.scale];
}
function bvResetView() {
  const cv = bvCanvas(); if (!cv || !bvState) return;
  const b = bvState.bbox, w = b.maxX - b.minX, h = b.maxY - b.minY;
  bvState.scale = Math.min((cv.width - 40) / w, (cv.height - 40) / h);
  bvState.ox = (cv.width - w * bvState.scale) / 2; bvState.oy = (cv.height - h * bvState.scale) / 2;
  bvDraw();
}
function bvZoom(f, cx, cy) {
  const cv = bvCanvas(); if (!cv) return;
  cx = cx ?? cv.width / 2; cy = cy ?? cv.height / 2;
  const ns = Math.min(bvState.scale * 60, Math.max(bvState.scale * 0.02, bvState.scale * f));
  const k = ns / bvState.scale;
  bvState.ox = cx - (cx - bvState.ox) * k; bvState.oy = cy - (cy - bvState.oy) * k; bvState.scale = ns;
  bvDraw();
}
function bvFlip() { bvState.flip = !bvState.flip; const b = document.getElementById('bv-flip'); if (b) b.textContent = bvState.flip ? '🔄 Verso (virado)' : '🔄 Virar lado'; bvDraw(); }
function bvSetSide(v) { bvState.side = v; bvDraw(); }
function bvVisible(side) { return bvState.side === 'ambos' || !side || side === bvState.side; }
function bvDraw() {
  const cv = bvCanvas(); if (!cv || !bvState || !bvState.parsed) return;
  const ctx = cv.getContext('2d'), {parsed, bbox} = bvState;
  ctx.clearRect(0, 0, cv.width, cv.height);
  const grad = ctx.createLinearGradient(0, 0, cv.width, cv.height);
  grad.addColorStop(0, '#0a2e22'); grad.addColorStop(1, '#06231a');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, cv.width, cv.height);
  // contorno da placa
  const [x1, y1] = bvToScreen(bbox.minX, bbox.maxY), [x2, y2] = bvToScreen(bbox.maxX, bbox.minY);
  ctx.strokeStyle = 'rgba(125,255,190,.75)'; ctx.lineWidth = 2;
  ctx.strokeRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
  if (parsed.outline.length > 2) {
    ctx.beginPath();
    parsed.outline.forEach(([x, y], i) => { const [sx, sy] = bvToScreen(x, y); i ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); });
    ctx.closePath(); ctx.strokeStyle = 'rgba(255,255,160,.8)'; ctx.stroke();
  }
  const sel = bvState.selected;
  // pinos
  for (const p of parsed.pins) {
    if (p.x == null || !bvVisible(p.side)) continue;
    const [sx, sy] = bvToScreen(p.x, p.y);
    if (sx < -10 || sy < -10 || sx > cv.width + 10 || sy > cv.height + 10) continue;
    const hot = (bvState.highlightNet && p.net === bvState.highlightNet) || (sel && sel.kind === 'pin' && sel.pin === p);
    ctx.fillStyle = hot ? '#ffd23d' : 'rgba(190,240,255,.85)';
    ctx.beginPath(); ctx.arc(sx, sy, hot ? 4.5 : 2.2, 0, 7); ctx.fill();
  }
  // componentes
  ctx.textAlign = 'center';
  for (const c of parsed.components) {
    if (c.x == null || !bvVisible(c.side)) continue;
    const [sx, sy] = bvToScreen(c.x, c.y);
    if (sx < -40 || sy < -40 || sx > cv.width + 40 || sy > cv.height + 40) continue;
    const hot = sel && sel.kind === 'comp' && sel.comp === c;
    const w = Math.max(10, Math.min(46, bvState.scale * (bbox.maxX - bbox.minX) / 55));
    ctx.fillStyle = hot ? 'rgba(255,210,61,.92)' : c.side === 'bottom' ? 'rgba(96,165,250,.75)' : 'rgba(52,211,153,.78)';
    ctx.strokeStyle = hot ? '#fff' : 'rgba(255,255,255,.55)'; ctx.lineWidth = hot ? 2 : 1;
    ctx.beginPath(); ctx.roundRect(sx - w / 2, sy - w / 3, w, w * 0.66, 3); ctx.fill(); ctx.stroke();
    if (bvState.scale * (bbox.maxX - bbox.minX) > cv.width * 0.9 || hot) {
      ctx.fillStyle = hot ? '#111' : '#eafff3'; ctx.font = '700 11px system-ui';
      ctx.fillText(c.name, sx, sy - w / 3 - 4);
    }
  }
  ctx.fillStyle = 'rgba(234,255,243,.85)'; ctx.font = '700 12px system-ui'; ctx.textAlign = 'left';
  ctx.fillText(bvState.flip ? 'VERSO da placa' : 'TOPO da placa', 12, 20);
}
function bvPick(sx, sy) {
  const {parsed} = bvState; let best = null, bestD = 26;
  for (const c of parsed.components) {
    if (c.x == null || !bvVisible(c.side)) continue;
    const [x, y] = bvToScreen(c.x, c.y), d = Math.hypot(x - sx, y - sy);
    if (d < bestD) { bestD = d; best = {kind: 'comp', comp: c}; }
  }
  for (const p of parsed.pins) {
    if (p.x == null || !bvVisible(p.side)) continue;
    const [x, y] = bvToScreen(p.x, p.y), d = Math.hypot(x - sx, y - sy);
    if (d < Math.min(bestD, 14)) { bestD = d; best = {kind: 'pin', pin: p}; }
  }
  if (best) bvSelect(best);
}
function bvSelect(sel) {
  bvState.selected = sel;
  const info = document.getElementById('bv-info'); if (!info) return;
  if (sel.kind === 'comp') {
    const c = sel.comp; bvState.highlightNet = '';
    info.innerHTML = `<b>${esc(c.name)}</b>${c.side ? ' · ' + (c.side === 'bottom' ? 'verso' : 'topo') : ''}${c.rot != null ? ' · rotação ' + c.rot + '°' : ''}<br>` +
      (c.pins.length ? c.pins.slice(0, 40).map(p => `<button type="button" class="badge badge-btn" onclick="bvHighlightNet('${esc(p.net || '')}')">${esc(c.name)}.${esc(p.pin)}${p.net ? ' · ' + esc(p.net) : ''}</button>`).join(' ') : '<span class="muted">Sem pinos detalhados neste arquivo.</span>');
  } else {
    const p = sel.pin; bvState.highlightNet = p.net || '';
    const same = p.net ? bvState.parsed.pins.filter(x => x.net === p.net) : [];
    info.innerHTML = `<b>${esc(p.ref)}.${esc(p.pin)}</b>${p.net ? ' · rede <b>' + esc(p.net) + '</b> (' + same.length + ' pino(s) destacados)' : ''}` +
      (same.length > 1 ? '<br>' + same.slice(0, 40).map(x => `<span class="badge">${esc(x.ref)}.${esc(x.pin)}</span>`).join(' ') : '');
  }
  bvDraw();
}
function bvHighlightNet(net) { bvState.highlightNet = net; bvDraw(); }
function bvFind() {
  const q = (document.getElementById('bv-find') || {}).value || '';
  const needle = q.trim().toUpperCase(); if (!needle || !bvState) return;
  const {parsed} = bvState;
  const comp = parsed.components.find(c => c.name === needle) || parsed.components.find(c => c.name.includes(needle));
  const pin = parsed.pins.find(p => (p.ref + '.' + p.pin).toUpperCase() === needle) || parsed.pins.find(p => (p.net || '').toUpperCase() === needle);
  const target = comp && comp.x != null ? comp : pin && pin.x != null ? pin : null;
  if (!target) return notifyUser('Não achei "' + q + '" neste boardview.');
  if (comp) bvSelect({kind: 'comp', comp}); else bvSelect({kind: 'pin', pin});
  const cv = bvCanvas(), [sx, sy] = bvToScreen(target.x, target.y);
  bvState.ox += cv.width / 2 - sx; bvState.oy += cv.height / 2 - sy;
  if (bvState.scale * (bvState.bbox.maxX - bvState.bbox.minX) < cv.width * 1.6) bvZoom(1.8);
  bvDraw();
}


/* ===== Botões bonitos: ícone/emoji em círculo colorido =====
   Só apresentação: embrulha o ícone inicial do botão num círculo.
   Não muda texto, onclick nem comportamento. */
(function () {
  var CORES = [
    [/whatsapp|💬|📱/i, 'green'],
    [/imprimir|cupom|comprovante|🖨|🧾|📄|📃|🗂/i, 'violet'],
    [/etiqueta|🏷/i, 'orange'],
    [/e-?mail|✉|📧|📩/i, 'blue'],
    [/baixar|receber|pagar|pagamento|dinheiro|pix|💰|💵|🪙|💳/i, 'green'],
    [/excluir|apagar|remover|cancelar|🗑|❌|✕|🚫/i, 'red'],
    [/editar|✏|📝|✍/i, 'amber'],
    [/preventiva|lembrete|agenda|🔔|📅|🗓|⏰/i, 'amber'],
    [/bios|💾|💿/i, 'blue'],
    [/boardview|placa|🧩|🔌|⚡/i, 'teal'],
    [/foto|imagem|📷|📸|🖼/i, 'pink'],
    [/buscar|pesquis|🔍|🔎/i, 'sky'],
    [/salvar|confirmar|entregar|aprovar|✅|✔|☑/i, 'green'],
    [/suporte|remoto|🖥|💻|🛠|🔧/i, 'teal'],
    [/portal|link|🌐|🔗|👀/i, 'sky'],
    [/assinatura|✍/i, 'violet'],
    [/cliente|👤|👥/i, 'blue'],
    [/estoque|produto|📦/i, 'orange'],
    [/relatório|grafico|gráfico|📊|📈/i, 'violet'],
    [/backup|copia|cópia|📋|⬇|⬆/i, 'blue'],
    [/ia|assistente|🤖|✨/i, 'violet'],
    [/novo|nova|adicionar|＋|\+/i, 'blue']
  ];
  function corDoBotao(btn, icone) {
    var texto = (icone || '') + ' ' + (btn.textContent || '');
    for (var i = 0; i < CORES.length; i++) if (CORES[i][0].test(texto)) return CORES[i][1];
    if (btn.classList.contains('danger')) return 'red';
    if (btn.classList.contains('btn-whats')) return 'green';
    if (btn.classList.contains('btn-email')) return 'blue';
    if (btn.classList.contains('btn-money')) return 'green';
    return 'blue';
  }
  function primeiroGrafema(s) {
    try {
      if (window.Intl && Intl.Segmenter) {
        var seg = new Intl.Segmenter('pt', { granularity: 'grapheme' });
        var it = seg.segment(s)[Symbol.iterator]().next();
        if (!it.done) {
          var g = it.value.segment;
          /* Só ícone/emoji/símbolo; letra ou número é texto, não embrulha */
          if (/\p{Extended_Pictographic}/u.test(g) || /^[＋+✓✔✕✖⬇⬆←→↑↓★☆⚙▶◀]$/u.test(g)) return g;
          return '';
        }
      }
    } catch (e) {}
    var m = s.match(/^(?:\p{Extended_Pictographic}(?:️|‍\p{Extended_Pictographic})*|[＋+✓✔✕✖⬇⬆←→↑↓★☆⚙▶◀])/u);
    return m ? m[0] : '';
  }
  function decorarBotao(btn) {
    if (!btn || btn.classList.contains('icon-btn') || btn.classList.contains('od-icon-btn') || btn.classList.contains('od-text-btn')) return;
    if (btn.querySelector(':scope > .btn-ic')) return;
    var primeiro = btn.firstChild;
    while (primeiro && primeiro.nodeType === 3 && !primeiro.nodeValue.trim()) primeiro = primeiro.nextSibling;
    if (!primeiro) return;
    /* Ícone SVG inicial seguido de texto */
    if (primeiro.nodeType === 1 && primeiro.tagName && primeiro.tagName.toLowerCase() === 'svg') {
      if (!(btn.textContent || '').trim()) return;
      var spanSvg = document.createElement('span');
      spanSvg.className = 'btn-ic btn-ic-' + corDoBotao(btn, '');
      spanSvg.setAttribute('aria-hidden', 'true');
      btn.insertBefore(spanSvg, primeiro);
      spanSvg.appendChild(primeiro);
      return;
    }
    if (primeiro.nodeType !== 3) return;
    var bruto = primeiro.nodeValue;
    var texto = bruto.replace(/^\s+/, '');
    var icone = primeiroGrafema(texto);
    if (!icone) return;
    var resto = texto.slice(icone.length).replace(/^\s+/, '');
    if (!resto && !(btn.textContent || '').trim().slice(icone.length).trim()) return;
    var span = document.createElement('span');
    span.className = 'btn-ic btn-ic-' + corDoBotao(btn, icone);
    span.setAttribute('aria-hidden', 'true');
    span.textContent = icone;
    primeiro.nodeValue = resto ? resto : '';
    btn.insertBefore(span, primeiro);
  }
  var agendado = false;
  function decorarTodos() {
    agendado = false;
    var botoes = document.querySelectorAll('.btn');
    for (var i = 0; i < botoes.length; i++) {
      try { decorarBotao(botoes[i]); } catch (e) {}
    }
  }
  function agendar() {
    if (agendado) return;
    agendado = true;
    if (window.requestAnimationFrame) requestAnimationFrame(decorarTodos);
    else setTimeout(decorarTodos, 30);
  }
  function iniciar() {
    decorarTodos();
    try {
      new MutationObserver(agendar).observe(document.body, { childList: true, subtree: true });
    } catch (e) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();

// Sincronização vice-versa na tela: se a nuvem/PC mudou os dados (dataVersion),
// recarrega sem atrapalhar quem está com janela aberta.
(function cloudSyncPoll(){
  let knownVersion = null;
  setInterval(async () => {
    try {
      if (!DB || !DB.currentUser) return;
      const r = await api('/api/cloud-sync/status');
      const cs = r.cloudSync || {};
      const prev = DB.cloudSync || {};
      DB.cloudSync = Object.assign({}, prev, cs);
      const box = document.getElementById('cloud-sync-result');
      if (box && page === 'configuracoes') box.innerHTML = '<p>' + cloudSyncStatusText() + '</p><p>' + cloudSyncResultText(cs.lastSync) + '</p>';
      const pLabel = document.getElementById('panel-sync-label');
      if (pLabel) pLabel.textContent = panelSyncShortText();
      const pBtn = document.getElementById('panel-sync-btn');
      if (pBtn) { pBtn.classList.toggle('is-running', !!cs.running); if (!cs.running) pBtn.disabled = false; }
      if (knownVersion === null) { knownVersion = cs.dataVersion || 0; return; }
      if ((cs.dataVersion || 0) !== knownVersion) {
        knownVersion = cs.dataVersion || 0;
        const busy = (typeof modalOpen !== 'undefined' && modalOpen) ||
          (typeof iaOpen !== 'undefined' && iaOpen) ||
          (typeof chatOpen !== 'undefined' && chatOpen);
        if (!busy) { await loadAll(); render(); }
      }
    } catch (e) {}
  }, 30000);
})();



// ---------- IA: foto da etiqueta do equipamento ----------
// Tira/escolhe foto da etiqueta, a IA (Gemini) lê e a tela de revisão mostra
// os campos editáveis; só aplica na OS depois do toque em "Aplicar" e nada
// é salvo até o técnico tocar em Salvar OS.
let etiquetaPhotoData = '';
let etiquetaCheckedSnapshot = null;
function etiquetaSnapshotOrderForm() {
  const values = {}, checked = {};
  document.querySelectorAll('#modal input, #modal select, #modal textarea').forEach(e => {
    if (!e.id) return;
    values[e.id] = e.value;
    if (e.type === 'checkbox' || e.type === 'radio') checked[e.id] = !!e.checked;
  });
  orderDraftSnapshot = {html: $('#modal').innerHTML, values, items: JSON.parse(JSON.stringify(draftItems))};
  etiquetaCheckedSnapshot = checked;
}
function etiquetaRestoreOrderForm() {
  restoreOrderForm();
  if (etiquetaCheckedSnapshot) {
    Object.entries(etiquetaCheckedSnapshot).forEach(([id, v]) => { const e = document.getElementById(id); if (e) e.checked = v; });
    etiquetaCheckedSnapshot = null;
  }
}
function etiquetaFromDetail(id) {
  orderForm(id);
  const s = document.getElementById('etiqueta-status');
  if (s) s.innerHTML = '👇 Toque em <b>Foto da etiqueta (IA)</b> aqui em cima para preencher os campos.';
}
async function etiquetaPhotoPick(input) {
  const f = input.files && input.files[0];
  input.value = '';
  if (!f) return;
  const status = document.getElementById('etiqueta-status');
  if (status) status.textContent = '📷 Preparando a foto da etiqueta…';
  try {
    etiquetaPhotoData = await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        const scale = Math.min(1, 1280 / Math.max(img.width, img.height));
        c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(img.src);
        resolve(c.toDataURL('image/jpeg', 0.78));
      };
      img.onerror = () => reject(new Error('Não consegui abrir essa foto. Tente outra.'));
      img.src = URL.createObjectURL(f);
    });
  } catch (e) { if (status) status.textContent = ''; return notifyUser(e.message); }
  const etStart = Date.now();
  const etTimer = status ? setInterval(() => { status.textContent = '✨ A IA está lendo a etiqueta… ' + Math.round((Date.now() - etStart) / 1000) + 's'; }, 500) : null;
  if (status) status.textContent = '✨ A IA está lendo a etiqueta… 0s';
  try {
    const r = await api('/api/ia/etiqueta', {method: 'POST', body: JSON.stringify({image: etiquetaPhotoData})});
    if (etTimer) clearInterval(etTimer);
    etiquetaReview(r.fields || {});
  } catch (e) {
    if (etTimer) clearInterval(etTimer);
    if (status) status.innerHTML = `⚠️ ${esc(e.message)}`;
  }
}
function etiquetaReview(fld) {
  etiquetaSnapshotOrderForm();
  const brandModel = [fld.brand, fld.model].filter(Boolean).join(' ').trim();
  const conf = {alta: '🟢 confiança alta', media: '🟡 confiança média — confira os códigos', baixa: '🔴 confiança baixa — confira tudo com a etiqueta na mão'}[fld.confidence] || '';
  const row = (id, label, value) => `<div><label>${label}</label><input id="e-${id}" value="${esc(value || '')}"></div>`;
  modal(`<h2>📷 Etiqueta lida pela IA</h2>
  <p class="muted small">Confira e corrija o que precisar — <b>nada é salvo ainda</b>. Ao aplicar, os campos entram na OS e você salva quando quiser.${conf ? ' ' + conf + '.' : ''}</p>
  ${fld.warnings ? `<div class="ia-warn">⚠️ ${esc(fld.warnings)}</div>` : ''}
  ${etiquetaPhotoData ? `<img src="${etiquetaPhotoData}" alt="Foto da etiqueta" style="width:100%;max-height:260px;object-fit:contain;border-radius:14px;border:1px solid var(--border);margin:8px 0">` : ''}
  <div class="form-grid">
    ${row('equipment', 'Equipamento (tipo)', fld.equipment)}
    ${row('brandModel', 'Marca / modelo', brandModel)}
    ${row('serial', 'Nº de série', fld.serial)}
    ${row('assetTag', 'Patrimônio', fld.assetTag)}
    ${row('cpu', 'Processador (modelo)', fld.cpu)}
    ${row('memory', 'Memória RAM (quantidade)', fld.memory)}
    ${row('accessories', 'Acessórios', fld.accessories)}
  </div>
  <div><label>Configuração / especificações da etiqueta</label><textarea id="e-specs" rows="3">${esc(fld.specs || '')}</textarea></div>
  <div><label>Outros dados da etiqueta (vai para observações internas)</label><textarea id="e-extra" rows="2">${esc(fld.extra || '')}</textarea></div>
  <p class="rowflex" style="flex-wrap:wrap;margin-top:14px">
    <button class="btn big" onclick="etiquetaApply()">✅ Aplicar na OS</button>
    <button class="btn ghost" onclick="etiquetaRestoreOrderForm()">Cancelar</button>
  </p>`);
}
function etiquetaApply() {
  const get = id => { const e = document.getElementById('e-' + id); return e ? e.value.trim() : ''; };
  const vals = {equipment: get('equipment'), brandModel: get('brandModel'), serial: get('serial'),
    assetTag: get('assetTag'), cpu: get('cpu'), memory: get('memory'), accessories: get('accessories'), specs: get('specs'), extra: get('extra')};
  etiquetaRestoreOrderForm();
  let applied = 0;
  ['equipment', 'brandModel', 'serial', 'assetTag', 'cpu', 'memory', 'accessories', 'specs'].forEach(id => {
    if (!vals[id]) return;
    const e = document.getElementById('f-' + id);
    if (e) { e.value = vals[id]; applied++; }
  });
  if (vals.extra) {
    const notes = document.getElementById('f-notes');
    if (notes && !notes.value.includes(vals.extra)) {
      notes.value = (notes.value ? notes.value + '\n' : '') + '[Etiqueta] ' + vals.extra;
      applied++;
    }
  }
  const status = document.getElementById('etiqueta-status');
  if (status) status.innerHTML = applied
    ? '✅ Campos preenchidos pela etiqueta — <b>confira e toque em Salvar OS</b>.'
    : '⚠️ A IA não achou dados legíveis nessa foto. Tire outra mais perto, sem reflexo.';
  notifyUser(applied ? 'Etiqueta aplicada na OS! Confira e salve. 📷✅' : 'Nada legível na etiqueta dessa foto.');
}

// ---------- 8 ideias da bancada (IA placa, checklist, calculadora, empréstimos, ranking, feira, OS parada) ----------
// 1) IA lê foto da placa
let placaPhotoData = '';
let placaResultText = '';
let placaOrderId = 0;
function placaIaForm(orderId) {
  placaOrderId = orderId || 0;
  placaPhotoData = ''; placaResultText = '';
  const o = placaOrderId ? DB.orders.find(x => x.id === placaOrderId) : null;
  modal(`<h2>📷 IA: foto da placa</h2>
  <p class="muted small">Tire ou escolha uma foto nítida da placa${o ? ` da OS #${o.id} (${esc([o.equipment, o.brandModel].filter(Boolean).join(' '))})` : ''}. A IA sugere defeitos prováveis e testes — <b>é sugestão, confira com medição</b> antes de trocar peça. A foto não fica guardada no servidor.</p>
  ${DB.ia && DB.ia.configured ? '' : `<div class="ia-warn">⚠️ A IA ainda não está configurada aqui. A chave não sincroniza por segurança: cole a mesma chave em <button type="button" class="clickable-text" onclick="closeModal();goConfigIa()"><b>Configurações → IA ›</b></button></div>`}
  <label class="btn big" style="display:block;text-align:center;cursor:pointer">📷 Tirar / escolher foto da placa
    <input type="file" accept="image/*" capture="environment" style="display:none" onchange="placaPhotoPick(this)"></label>
  <div id="placa-preview" style="margin-top:12px"></div>
  <div id="placa-result" style="margin-top:12px"></div>
  <p class="rowflex" style="flex-wrap:wrap;margin-top:14px">
    <button class="btn big" id="placa-run" onclick="placaIaRun()" disabled>✨ Analisar foto</button>
    ${o ? `<button class="btn ghost" id="placa-save" onclick="placaIaSave()" disabled>💾 Salvar análise na OS</button>` : ''}
    <button class="btn ghost" onclick="placaOrderId ? orderDetail(placaOrderId) : closeModal()">Voltar</button>
  </p>`);
}
function placaPhotoPick(input) {
  const f = input.files && input.files[0]; if (!f) return;
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas');
    const scale = Math.min(1, 1024 / Math.max(img.width, img.height));
    c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    placaPhotoData = c.toDataURL('image/jpeg', 0.78);
    const box = document.getElementById('placa-preview');
    if (box) box.innerHTML = `<img src="${placaPhotoData}" alt="Foto da placa" style="width:100%;max-height:320px;object-fit:contain;border-radius:14px;border:1px solid var(--border)">`;
    const btn = document.getElementById('placa-run'); if (btn) btn.disabled = false;
    URL.revokeObjectURL(img.src);
  };
  img.onerror = () => notifyUser('Não consegui abrir essa foto. Tente outra.');
  img.src = URL.createObjectURL(f);
}
async function placaIaRun() {
  if (!placaPhotoData) return notifyUser('Escolha a foto da placa primeiro.');
  const btn = document.getElementById('placa-run');
  const box = document.getElementById('placa-result');
  if (btn) { btn.disabled = true; btn.textContent = '✨ Analisando…'; }
  if (box) box.innerHTML = iaLoadingHtml('A IA está olhando a placa…');
  const o = placaOrderId ? DB.orders.find(x => x.id === placaOrderId) : null;
  try {
    const r = await api('/api/ia/placa', {method: 'POST', body: JSON.stringify({
      image: placaPhotoData,
      context: o ? [o.equipment, o.brandModel, o.problem].filter(Boolean).join(' · ') : ''
    })});
    placaResultText = r.result || '';
    if (box) box.innerHTML = `<div class="ia-report-text">${formatIaText(placaResultText)}</div>
      <p class="muted small">⚠️ Sugestão da IA a partir da foto — confirme com medição na bancada antes de condenar peça.</p>`;
    const save = document.getElementById('placa-save'); if (save) save.disabled = false;
  } catch (e) {
    if (box) box.innerHTML = `<div class="ia-warn">⚠️ ${esc(e.message)}</div>`;
  }
  if (btn) { btn.disabled = false; btn.textContent = '✨ Analisar de novo'; }
}
async function placaIaSave() {
  const o = DB.orders.find(x => x.id === placaOrderId);
  if (!o || !placaResultText) return;
  const stamp = new Date().toLocaleString('pt-BR');
  const note = `[IA foto da placa · ${stamp}]\n${placaResultText}\n(Conferir com medição.)`;
  await api('/api/col/orders', {method: 'POST', body: JSON.stringify(Object.assign({}, o, {
    diagnosis: (o.diagnosis ? o.diagnosis + '\n\n' : '') + note
  }))});
  await loadAll(); notifyUser('Análise salva no diagnóstico da OS! 📷✅'); orderDetail(o.id);
}

// 2) Teste de bancada guiado
const BENCH_TEMPLATES = {
  notebook: ['Fonte/carregador: tensão de saída conferida', 'Liga e dá imagem (tela interna)', 'Tela externa (HDMI/VGA) testada', 'Teclado: todas as teclas', 'Touchpad e botões', 'Wi-Fi e Bluetooth', 'USB: todas as portas', 'Áudio: alto-falante e fone', 'Webcam e microfone', 'Bateria: carrega e segura carga', 'SSD/HD: saúde e velocidade', 'Memória RAM: teste sem erro', 'Temperatura em uso (não superaquece)', 'Dobradiças e carcaça firmes'],
  pc: ['Fonte: tensões conferidas (multímetro/testador)', 'Liga e dá vídeo', 'Memória RAM: teste sem erro', 'SSD/HD: saúde e velocidade', 'USB: todas as portas (frente e trás)', 'Rede cabeada / Wi-Fi', 'Áudio: saída e microfone', 'Ventoinhas girando sem ruído', 'Temperatura CPU/GPU em uso', 'Botões power/reset e LEDs do gabinete'],
  celular: ['Liga e carrega', 'Tela: toque em toda a área, sem manchas', 'Botões físicos', 'Câmeras frontal e traseira', 'Áudio: alto-falante, auricular e microfone', 'Wi-Fi, Bluetooth e dados móveis', 'Sinal da operadora / chip', 'Sensores: proximidade, giroscópio, digital/face', 'Bateria: segura carga sem esquentar'],
  impressora: ['Liga sem erro no painel', 'Puxa papel sem travar', 'Imprime página de teste limpa', 'Cores/preto sem falha', 'Scanner copia (se tiver)', 'Wi-Fi/USB conecta e imprime', 'Cabeça/cartucho sem vazamento'],
  geral: ['Inspeção visual (oxidação, queimado, líquido)', 'Alimentação conferida', 'Liga e funciona a função principal', 'Conectores firmes, sem mau contato', 'Limpeza feita', 'Teste final com o cliente em mente']
};
function benchTypeOf(o) {
  const t = String((o && o.equipment) || '').toLowerCase();
  if (/notebook|laptop/.test(t)) return 'notebook';
  if (/celular|smartphone|iphone|tablet/.test(t)) return 'celular';
  if (/impressora|multifuncional/.test(t)) return 'impressora';
  if (/pc|computador|desktop|gabinete/.test(t)) return 'pc';
  return 'geral';
}
function benchCheckForm(orderId, type) {
  const o = DB.orders.find(x => x.id === orderId); if (!o) return;
  const saved = o.benchCheck || {};
  const kind = type || saved.type || benchTypeOf(o);
  const labels = BENCH_TEMPLATES[kind] || BENCH_TEMPLATES.geral;
  const doneMap = {};
  (saved.items || []).forEach(i => { doneMap[i.label] = i; });
  modal(`<h2>✅ Teste de bancada — OS #${o.id}</h2>
  <p class="muted small">${esc([o.equipment, o.brandModel].filter(Boolean).join(' '))} · marque o que já testou. Fica salvo na OS.</p>
  <div class="rowflex" style="flex-wrap:wrap;margin:10px 0">
    ${[['notebook','💻 Notebook'],['pc','🖥️ PC'],['celular','📱 Celular'],['impressora','🖨️ Impressora'],['geral','🔧 Geral']].map(([id, l]) =>
      `<button class="btn small ${kind === id ? '' : 'ghost'}" onclick="benchCheckForm(${o.id},'${id}')">${l}</button>`).join('')}
  </div>
  <div class="bench-check-list">
    ${labels.map((label, i) => `<label class="bench-check-item">
      <input type="checkbox" id="bench-${i}" ${doneMap[label] && doneMap[label].done ? 'checked' : ''}>
      <span>${esc(label)}</span></label>`).join('')}
  </div>
  ${field('benchNotes', 'Observações do teste', saved.notes || '')}
  <p class="rowflex" style="flex-wrap:wrap;margin-top:14px">
    <button class="btn big" onclick="benchCheckSave(${o.id},'${kind}')">💾 Salvar teste na OS</button>
    <button class="btn ghost" onclick="orderDetail(${o.id})">Voltar</button>
  </p>`);
}
async function benchCheckSave(orderId, kind) {
  const o = DB.orders.find(x => x.id === orderId); if (!o) return;
  const labels = BENCH_TEMPLATES[kind] || BENCH_TEMPLATES.geral;
  const items = labels.map((label, i) => {
    const el = document.getElementById('bench-' + i);
    return {label, done: !!(el && el.checked)};
  });
  const benchCheck = {type: kind, items, notes: val('benchNotes'),
    at: new Date().toISOString(), by: currentUser().name || currentUser().username};
  await api('/api/col/orders', {method: 'POST', body: JSON.stringify(Object.assign({}, o, {benchCheck}))});
  await loadAll();
  const done = items.filter(i => i.done).length;
  notifyUser(`Teste salvo na OS! ✅ ${done} de ${items.length} itens.`);
  orderDetail(orderId);
}

// 3) Calculadora de orçamento com margem
function calcOrcamentoForm(orderId) {
  const o = orderId ? DB.orders.find(x => x.id === orderId) : null;
  const saved = (o && o.calcOrcamento) || {};
  const v = c => c ? (c / 100).toFixed(2).replace('.', ',') : '';
  modal(`<h2>🧮 Calculadora de orçamento${o ? ` — OS #${o.id}` : ''}</h2>
  <p class="muted small">Custo + peças + mão de obra, com sua margem por cima. ${o ? 'Ao aplicar, entra como item na OS.' : ''}</p>
  <div class="form-grid">
    ${field('calcPecas', 'Peças / custo (R$)', v(saved.pecasCents), 'text', 'inputmode="decimal" oninput="calcOrcamentoCalc()"')}
    ${field('calcMao', 'Mão de obra (R$)', v(saved.maoCents), 'text', 'inputmode="decimal" oninput="calcOrcamentoCalc()"')}
    ${field('calcOutros', 'Outros custos (R$)', v(saved.outrosCents), 'text', 'inputmode="decimal" oninput="calcOrcamentoCalc()"')}
    ${field('calcMargem', 'Margem (%)', saved.margem != null ? saved.margem : 30, 'number', 'min="0" max="500" oninput="calcOrcamentoCalc()"')}
  </div>
  <div id="calc-result" style="margin-top:14px"></div>
  <p class="rowflex" style="flex-wrap:wrap;margin-top:14px">
    ${o ? `<button class="btn big" onclick="calcOrcamentoApply(${o.id})">✅ Aplicar na OS</button>` : ''}
    <button class="btn ghost" onclick="${o ? `orderDetail(${o.id})` : 'closeModal()'}">Voltar</button>
  </p>`);
  calcOrcamentoCalc();
}
function calcOrcamentoValues() {
  const pecas = cents(val('calcPecas')), mao = cents(val('calcMao')), outros = cents(val('calcOutros'));
  const margem = Math.max(0, Math.min(500, parseFloat(String(val('calcMargem')).replace(',', '.')) || 0));
  const base = pecas + mao + outros;
  const price = Math.round(base * (1 + margem / 100));
  return {pecasCents: pecas, maoCents: mao, outrosCents: outros, margem, baseCents: base, priceCents: price, lucroCents: price - pecas - outros};
}
function calcOrcamentoCalc() {
  const box = document.getElementById('calc-result'); if (!box) return;
  const c = calcOrcamentoValues();
  box.innerHTML = `<div class="calc-box">
    <div><small>Custo total</small><b>${money(c.baseCents)}</b></div>
    <div><small>Margem ${c.margem}%</small><b>+ ${money(c.priceCents - c.baseCents)}</b></div>
    <div class="calc-price"><small>Preço pro cliente</small><b>${money(c.priceCents)}</b></div>
    <div><small>Seu ganho (mão de obra + margem)</small><b>${money(c.lucroCents)}</b></div>
  </div>`;
}
async function calcOrcamentoApply(orderId) {
  const o = DB.orders.find(x => x.id === orderId); if (!o) return;
  const c = calcOrcamentoValues();
  if (!c.priceCents) return notifyUser('Preencha os valores primeiro.');
  const items = (o.items || []).filter(i => !i.calc);
  items.push({kind: 'servico', refId: null, calc: true,
    name: `Serviço completo (peças ${money(c.pecasCents)} + mão de obra ${money(c.maoCents)}${c.outrosCents ? ' + outros ' + money(c.outrosCents) : ''})`,
    qty: 1, unitCents: c.priceCents});
  await api('/api/col/orders', {method: 'POST', body: JSON.stringify(Object.assign({}, o, {items, calcOrcamento: c}))});
  await loadAll(); notifyUser(`Orçamento de ${money(c.priceCents)} aplicado na OS! 🧮✅`); orderDetail(orderId);
}

// Seção na OS juntando 1, 2, 3 e o aviso da assinatura pelo link (6)
function benchToolsSectionHtml(o) {
  const bc = o.benchCheck;
  const done = bc && bc.items ? bc.items.filter(i => i.done).length : 0;
  const total = bc && bc.items ? bc.items.length : 0;
  return `<section class="od-card od-sec">
    <div class="od-sec-head"><h3>🧰 Ferramentas da bancada</h3></div>
    ${bc ? `<p class="muted small">✅ Teste de bancada: <b>${done} de ${total}</b> itens${bc.at ? ' · ' + new Date(bc.at).toLocaleString('pt-BR') : ''}${bc.notes ? '<br>' + esc(bc.notes) : ''}</p>` : ''}
    ${o.calcOrcamento && o.calcOrcamento.priceCents ? `<p class="muted small">🧮 Último cálculo: <b>${money(o.calcOrcamento.priceCents)}</b> (margem ${o.calcOrcamento.margem}%)</p>` : ''}
    <p class="muted small">✍️ O cliente também pode assinar pelo link do portal, no celular dele — a assinatura cai aqui na OS.</p>
    <div class="od-actions">
      <button class="btn small" onclick="placaIaForm(${o.id})">📷 IA: foto da placa</button>
      <button class="btn small" onclick="etiquetaFromDetail(${o.id})">🏷️ IA: foto da etiqueta</button>
      <button class="btn small" onclick="benchCheckForm(${o.id})">✅ Teste de bancada</button>
      <button class="btn small" onclick="calcOrcamentoForm(${o.id})">🧮 Calculadora de orçamento</button>
    </div>
  </section>`;
}

// 4) Peças emprestadas / teste
let loanFilter = 'abertos';
function loanDays(l) { return l.loanDate ? Math.max(0, daysBetween(l.loanDate, l.returnedDate || today())) : 0; }
function viewEmprestimos() {
  const loans = (DB.loans || []).slice().sort((a, b) =>
    (a.status === 'devolvido') - (b.status === 'devolvido') || String(a.dueDate || '9999').localeCompare(String(b.dueDate || '9999')) || b.id - a.id);
  const abertos = loans.filter(l => l.status !== 'devolvido');
  const vencidos = abertos.filter(l => l.dueDate && l.dueDate < today());
  const shown = loanFilter === 'abertos' ? abertos : loanFilter === 'vencidos' ? vencidos : loans;
  $('#page').innerHTML = `
  <div class="card"><div class="rowflex" style="flex-wrap:wrap">
    <button class="btn big" onclick="loanForm()">＋ Emprestar peça</button>
    ${[['abertos', `Emprestadas (${abertos.length})`], ['vencidos', `Vencidas (${vencidos.length})`], ['todas', 'Todas']].map(([id, l]) =>
      `<button class="btn small ${loanFilter === id ? '' : 'ghost'}" onclick="loanFilter='${id}';render()">${l}</button>`).join('')}
  </div><p class="muted small" style="margin:8px 0 0">Peça que saiu pra teste ou empréstimo: quem pegou, quando e quando devolve.</p></div>
  ${shown.length ? shown.map(l => {
    const late = l.status !== 'devolvido' && l.dueDate && l.dueDate < today();
    return `<div class="card loan-card">
      <div class="loan-main">
        <b>🔁 ${esc(l.item || 'Peça')}</b>
        <span class="badge ${l.status === 'devolvido' ? 'ok' : late ? 'bad' : 'warn'}">${l.status === 'devolvido' ? 'Devolvida ✅' : late ? 'Vencida ⚠️' : 'Emprestada'}</span>
        <p class="muted small" style="margin:6px 0 0">
          Com <b>${esc(l.who || '—')}</b>${l.orderId ? ` · OS #${l.orderId}` : ''}<br>
          Saiu em ${fmtDate(l.loanDate)} · ${loanDays(l)} dia(s) fora${l.dueDate ? ` · devolver até <b>${fmtDate(l.dueDate)}</b>` : ''}${l.returnedDate ? `<br>Devolvida em ${fmtDate(l.returnedDate)}` : ''}
          ${l.notes ? `<br>${esc(l.notes)}` : ''}
        </p>
      </div>
      <div class="od-actions">
        ${l.status !== 'devolvido' ? `<button class="btn small" onclick="loanReturn(${l.id})">✅ Devolveu</button>
        <button class="btn small btn-whats" onclick="loanWhats(${l.id})">${icon('whatsapp',16)}<span>Cobrar</span></button>` : ''}
        <button class="btn small ghost" onclick="loanForm(${l.id})">✏️ Editar</button>
        <button class="btn small ghost" onclick="loanDelete(${l.id})">🗑️</button>
      </div>
    </div>`;
  }).join('') : '<div class="card" style="text-align:center;padding:28px"><div style="font-size:38px">🔁</div><h3>Nenhuma peça aqui</h3><p class="muted">Emprestou uma fonte, memória ou placa pra teste? Registre pra não perder.</p></div>'}`;
}
function loanForm(id) {
  const l = id ? (DB.loans || []).find(x => x.id === id) : null;
  modal(`<h2>🔁 ${l ? 'Editar empréstimo' : 'Emprestar peça'}</h2>
  <div class="form-grid">
    ${field('loanItem', 'Peça *', l ? l.item : '')}
    ${field('loanWho', 'Quem pegou *', l ? l.who : '')}
    <div><label>Cliente (opcional, pro WhatsApp)</label><select id="f-loanClient">
      <option value="">— nenhum —</option>
      ${DB.clients.map(c => `<option value="${c.id}" ${l && l.clientId === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
    </select></div>
    ${field('loanOrder', 'OS nº (opcional)', l && l.orderId ? l.orderId : '', 'number')}
    ${field('loanDate', 'Data que saiu', l ? l.loanDate : today(), 'date')}
    ${field('loanDue', 'Devolver até', l ? l.dueDate : addDays(today(), 7), 'date')}
  </div>
  ${field('loanNotes', 'Observação', l ? l.notes : '')}
  <p class="rowflex" style="flex-wrap:wrap;margin-top:14px">
    <button class="btn big" onclick="loanSave(${id || 0})">💾 Salvar</button>
    <button class="btn ghost" onclick="closeModal()">Cancelar</button>
  </p>`);
}
async function loanSave(id) {
  const old = id ? (DB.loans || []).find(x => x.id === id) : null;
  const item = val('loanItem'), who = val('loanWho');
  if (!item || !who) return notifyUser('Preencha a peça e quem pegou.');
  const rec = Object.assign({}, old || {}, {
    id: id || undefined, item, who,
    clientId: parseInt(val('loanClient'), 10) || null,
    orderId: parseInt(val('loanOrder'), 10) || null,
    loanDate: val('loanDate') || today(), dueDate: val('loanDue'),
    notes: val('loanNotes'),
    status: old && old.status === 'devolvido' ? 'devolvido' : 'emprestado',
    returnedDate: old ? (old.returnedDate || '') : ''
  });
  await api('/api/col/loans', {method: 'POST', body: JSON.stringify(rec)});
  closeModal(); await loadAll(); render(); notifyUser('Empréstimo registrado! 🔁');
}
async function loanReturn(id) {
  const l = (DB.loans || []).find(x => x.id === id); if (!l) return;
  await api('/api/col/loans', {method: 'POST', body: JSON.stringify(Object.assign({}, l, {status: 'devolvido', returnedDate: today()}))});
  await loadAll(); render(); notifyUser('Peça devolvida, registrado! ✅');
}
async function loanDelete(id) {
  if (!await askConfirm('Excluir este registro de empréstimo?')) return;
  await api('/api/col/loans/' + id, {method: 'DELETE'});
  await loadAll(); render();
}
function loanWhats(id) {
  const l = (DB.loans || []).find(x => x.id === id); if (!l) return;
  const c = l.clientId ? DB.clients.find(x => x.id === l.clientId) : null;
  const text = `Olá, ${l.who}! Tudo bem? Passando pra lembrar da peça emprestada aqui da loja: ${l.item} (saiu em ${fmtDate(l.loanDate)}${l.dueDate ? ', combinado devolver até ' + fmtDate(l.dueDate) : ''}). Consegue trazer de volta? Obrigado! 🙏`;
  if (c && c.phone) window.open(whatsLink(c.phone, text), '_blank');
  else window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank');
}

// 7) Feira de usados
let feiraFilter = 'disponivel';
let feiraPhotoData = null;
function viewFeira() {
  const items = (DB.used_items || []).slice().sort((a, b) => b.id - a.id);
  const shown = feiraFilter === 'todos' ? items : items.filter(i => (i.status || 'disponivel') === feiraFilter);
  const count = st => items.filter(i => (i.status || 'disponivel') === st).length;
  $('#page').innerHTML = `
  <div class="card"><div class="rowflex" style="flex-wrap:wrap">
    <button class="btn big" onclick="feiraForm()">＋ Anunciar usado</button>
    ${[['disponivel', `Disponíveis (${count('disponivel')})`], ['reservado', `Reservados (${count('reservado')})`], ['vendido', `Vendidos (${count('vendido')})`], ['todos', 'Todos']].map(([id, l]) =>
      `<button class="btn small ${feiraFilter === id ? '' : 'ghost'}" onclick="feiraFilter='${id}';render()">${l}</button>`).join('')}
  </div><p class="muted small" style="margin:8px 0 0">Catálogo de usados da loja: foto, preço e compartilhar no WhatsApp.</p></div>
  ${shown.length ? `<div class="feira-grid">${shown.map(i => `
    <div class="card feira-card">
      ${i.photo ? `<img class="feira-photo" src="${esc(i.photo)}" alt="${esc(i.name)}" onclick="enlargePhoto('${esc(i.photo)}','${esc(i.name)}')">` : '<div class="feira-photo feira-noimg">🏷️</div>'}
      <b>${esc(i.name)}</b>
      <span class="badge ${i.status === 'vendido' ? 'ok' : i.status === 'reservado' ? 'warn' : ''}">${{disponivel: 'Disponível', reservado: 'Reservado', vendido: 'Vendido ✅'}[i.status || 'disponivel']}</span>
      <div class="feira-price">${money(i.priceCents)}</div>
      ${i.description ? `<p class="muted small">${esc(i.description)}</p>` : ''}
      <div class="od-actions">
        <button class="btn small btn-whats" onclick="feiraWhats(${i.id})">${icon('whatsapp',16)}<span>Compartilhar</span></button>
        <button class="btn small ghost" onclick="feiraCopy(${i.id})">📋 Copiar anúncio</button>
        ${i.status !== 'vendido' ? `<button class="btn small" onclick="feiraStatus(${i.id},'vendido')">✅ Vendeu</button>` : ''}
        ${i.status === 'disponivel' ? `<button class="btn small ghost" onclick="feiraStatus(${i.id},'reservado')">Reservar</button>` : ''}
        ${i.status === 'reservado' ? `<button class="btn small ghost" onclick="feiraStatus(${i.id},'disponivel')">Liberar</button>` : ''}
        <button class="btn small ghost" onclick="feiraForm(${i.id})">✏️</button>
        <button class="btn small ghost" onclick="feiraDelete(${i.id})">🗑️</button>
      </div>
    </div>`).join('')}</div>`
  : '<div class="card" style="text-align:center;padding:28px"><div style="font-size:38px">🏷️</div><h3>Nada na feira ainda</h3><p class="muted">Anuncie aquele notebook/PC usado revisado e compartilhe no WhatsApp.</p></div>'}`;
}
function feiraForm(id) {
  const i = id ? (DB.used_items || []).find(x => x.id === id) : null;
  feiraPhotoData = i ? (i.photo || '') : '';
  modal(`<h2>🏷️ ${i ? 'Editar anúncio' : 'Anunciar usado'}</h2>
  <div class="form-grid">
    ${field('feiraName', 'Nome do produto *', i ? i.name : '')}
    ${field('feiraPrice', 'Preço (R$)', i && i.priceCents ? (i.priceCents / 100).toFixed(2).replace('.', ',') : '', 'text', 'inputmode="decimal"')}
  </div>
  <div><label>Descrição</label><textarea id="f-feiraDesc" rows="3" placeholder="Estado, configuração, garantia da loja…">${esc(i ? i.description : '')}</textarea></div>
  <label class="btn" style="display:block;text-align:center;cursor:pointer;margin-top:12px">📷 Câmera / galeria — foto do produto
    <input type="file" accept="image/*" style="display:none" onchange="feiraPhotoPick(this)"></label>
  <div id="feira-preview" style="margin-top:10px">${feiraPhotoData ? `<img src="${esc(feiraPhotoData)}" style="width:100%;max-height:240px;object-fit:contain;border-radius:14px">` : ''}</div>
  <p class="rowflex" style="flex-wrap:wrap;margin-top:14px">
    <button class="btn big" onclick="feiraSave(${id || 0})">💾 Salvar anúncio</button>
    <button class="btn ghost" onclick="closeModal()">Cancelar</button>
  </p>`);
}
function feiraPhotoPick(input) {
  const f = input.files && input.files[0]; if (!f) return;
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas');
    const scale = Math.min(1, 800 / Math.max(img.width, img.height));
    c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    feiraPhotoData = c.toDataURL('image/jpeg', 0.82);
    const box = document.getElementById('feira-preview');
    if (box) box.innerHTML = `<img src="${feiraPhotoData}" style="width:100%;max-height:240px;object-fit:contain;border-radius:14px">`;
    URL.revokeObjectURL(img.src);
  };
  img.src = URL.createObjectURL(f);
}
async function feiraSave(id) {
  const old = id ? (DB.used_items || []).find(x => x.id === id) : null;
  const name = val('feiraName');
  if (!name) return notifyUser('Dê um nome ao produto.');
  const rec = Object.assign({}, old || {}, {
    id: id || undefined, name,
    priceCents: cents(val('feiraPrice')),
    description: val('feiraDesc'),
    photo: feiraPhotoData || '',
    status: old ? (old.status || 'disponivel') : 'disponivel'
  });
  await api('/api/col/used_items', {method: 'POST', body: JSON.stringify(rec)});
  closeModal(); await loadAll(); render(); notifyUser('Anúncio salvo na feira! 🏷️');
}
async function feiraStatus(id, status) {
  const i = (DB.used_items || []).find(x => x.id === id); if (!i) return;
  await api('/api/col/used_items', {method: 'POST', body: JSON.stringify(Object.assign({}, i, {status}))});
  await loadAll(); render();
  notifyUser(status === 'vendido' ? 'Vendido! 🎉' : status === 'reservado' ? 'Reservado.' : 'Liberado pra venda.');
}
async function feiraDelete(id) {
  if (!await askConfirm('Excluir este anúncio da feira?')) return;
  await api('/api/col/used_items/' + id, {method: 'DELETE'});
  await loadAll(); render();
}
function feiraText(i) {
  const loja = brandName();
  return `🏷️ *${i.name}*\n💰 ${money(i.priceCents)}${i.description ? `\n${i.description}` : ''}\n\nRevisado aqui na ${loja}. Chama no WhatsApp pra garantir o seu! 🔧`;
}
function feiraWhats(id) {
  const i = (DB.used_items || []).find(x => x.id === id); if (!i) return;
  window.open('https://wa.me/?text=' + encodeURIComponent(feiraText(i)), '_blank');
}
async function feiraCopy(id) {
  const i = (DB.used_items || []).find(x => x.id === id); if (!i) return;
  try { await navigator.clipboard.writeText(feiraText(i)); notifyUser('Anúncio copiado! 📋 Cole onde quiser.'); }
  catch (e) { notifyUser(feiraText(i)); }
}

// 5) Ranking de defeitos mais comuns
const DEFECT_CATS = [
  ['Não liga / sem energia', /não liga|nao liga|sem energia|morto|não acende|nao acende|fonte queimada/],
  ['Tela / imagem', /tela|display|imagem|vídeo|video|monitor|trincad|quebrad.*tela/],
  ['Lentidão / travando', /lento|lentidão|lentidao|travando(?! papel)|demora pra ligar/],
  ['Superaquecimento', /esquent|superaquec|desligando|temperatura|pasta térmica|pasta termica/],
  ['Vírus / sistema', /vírus|virus|malware|propaganda|formatar|windows|sistema corrompido|tela azul/],
  ['Bateria / carregamento', /bateria|carreg|não carrega|nao carrega/],
  ['Teclado / touchpad / mouse', /teclado|touchpad|mouse|tecla/],
  ['HD/SSD / armazenamento', /\bhd\b|ssd|disco|armazenamento|setores/],
  ['Rede / Wi-Fi', /wi-?fi|rede|internet|sem conexão|sem conexao/],
  ['Áudio', /áudio|audio|som|alto-falante|fone/],
  ['Placa-mãe / eletrônica', /placa|curto|bios|componente|capacitor|mosfet|oxida/],
  ['Impressora', /impressora|imprime|papel|cartucho|toner/]
];
function defectRanking() {
  const cutoff = reportCutoff();
  const map = {};
  let total = 0;
  DB.orders.filter(o => (o.openedDate || '') >= cutoff).forEach(o => {
    const text = String([o.problem, o.diagnosis].filter(Boolean).join(' ')).toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const raw = String([o.problem, o.diagnosis].filter(Boolean).join(' ')).toLowerCase();
    let found = false;
    DEFECT_CATS.forEach(([label, re]) => {
      if (re.test(raw) || re.test(text)) { map[label] = (map[label] || 0) + 1; found = true; }
    });
    if (!found && (o.problem || o.diagnosis)) map['Outros'] = (map['Outros'] || 0) + 1;
    if (o.problem || o.diagnosis) total++;
  });
  return {rows: Object.entries(map).sort((a, b) => b[1] - a[1]), total};
}
function defectRankingHtml() {
  const {rows, total} = defectRanking();
  const max = Math.max(1, ...rows.map(r => r[1]));
  return `<div class="card" id="report-defects"><h3>🏆 Ranking de defeitos mais comuns</h3>
    <p class="chart-note">A partir do defeito relatado + diagnóstico das OS · ${reportPeriodLabel()} · base: ${total} OS com defeito descrito</p>
    ${rows.length ? rows.map(([label, n]) =>
      barRow(esc(label), n, max, `${n} OS${total ? ' · ' + Math.round(n / total * 100) + '%' : ''}`, '', 'background:linear-gradient(90deg,#e11d48,#fb7185)')).join('')
    : '<p class="muted">Ainda sem defeitos descritos nas OS deste período. Descreva o defeito na abertura que o ranking nasce sozinho.</p>'}
  </div>`;
}

// 8) OS parada há muitos dias
function staleDays() {
  const v = parseInt((DB.settings || {}).staleOrderDays, 10);
  return Math.max(1, Math.min(90, v || 7));
}
function staleOrders() {
  const limite = staleDays();
  return DB.orders
    .filter(o => OPEN_STATUS.includes(o.status) && o.openedDate && daysBetween(o.openedDate, today()) >= limite)
    .map(o => ({o, days: daysBetween(o.openedDate, today())}))
    .sort((a, b) => b.days - a.days);
}
async function setStaleDays(v) {
  const days = Math.max(1, Math.min(90, parseInt(v, 10) || 7));
  const st = Object.assign({}, DB.settings, {staleOrderDays: days});
  await api('/api/settings', {method: 'POST', body: JSON.stringify(st)});
  DB.settings = st;
  notifyUser(`Alerta de OS parada: a partir de ${days} dia(s). ⏳`);
  render();
}
function staleOrdersPanelHtml() {
  const rows = staleOrders();
  if (!rows.length) return '';
  return `<div class="card stale-card">
    <div class="rowflex" style="flex-wrap:wrap;justify-content:space-between">
      <h3 style="margin:0">⏳ OS paradas há ${staleDays()}+ dias (${rows.length})</h3>
      ${isAdmin() ? `<label class="muted small">Alertar a partir de
        <select onchange="setStaleDays(this.value)" style="width:auto;display:inline-block;padding:6px 8px">
          ${[3, 5, 7, 10, 15, 30].map(d => `<option value="${d}" ${staleDays() === d ? 'selected' : ''}>${d} dias</option>`).join('')}
        </select></label>` : ''}
    </div>
    ${rows.slice(0, 6).map(({o, days}) => `<button type="button" class="stale-row" onclick="orderDetail(${o.id})">
      <span><b>OS #${o.id}</b> · ${esc(clientName(o.clientId))}<br><small class="muted">${esc([o.equipment, o.brandModel].filter(Boolean).join(' '))} · ${STATUS[o.status] || o.status}</small></span>
      <span class="badge bad">${days} dias</span></button>`).join('')}
    ${rows.length > 6 ? `<button class="btn small ghost" onclick="goOrders('')">Ver todas as OS ›</button>` : ''}
  </div>`;
}


// ---------- Mercado Pago (Pix automático, link cartão, fechamento) ----------
let mpPollTimer = null;
function mpConfigured() { return !!(DB.mp && DB.mp.configured); }
function mpSectionHtml(o) {
  const falta = Math.max(0, orderTotal(o) - orderPaid(o));
  const pendPix = (o.mpPayments || []).filter(x => x.kind === 'pix' && x.status !== 'approved').slice(-1)[0];
  const pendLink = (o.mpPayments || []).filter(x => x.kind === 'link' && x.status !== 'approved').slice(-1)[0];
  const approved = (o.mpPayments || []).filter(x => x.status === 'approved');
  return `<section class="od-card od-sec">
    <div class="od-sec-head"><h3>◆ Mercado Pago</h3></div>
    ${!mpConfigured()
      ? `<p class="muted small">Pix automático, link de cartão até 12x e baixa automática. Cole seu Access Token em
         <button type="button" class="clickable-text" onclick="closeModal();goConfigTab('pagamentos')"><b>Configurações → Pagamentos ›</b></button>
         (fica só dentro do sistema). Sem isso, o Pix manual continua como hoje.</p>`
      : falta <= 0
        ? `<p class="muted small">✅ OS paga${approved.length ? ' · ' + approved.map(x => money(x.amountCents)).join(' + ') + ' confirmado(s) no Mercado Pago' : ''}.</p>`
        : `<p class="muted small">Falta <b>${money(falta)}</b>. Gere o Pix automático (QR + baixa sozinha quando cair) ou o link de cartão até 12x pro cliente.</p>
    ${pendPix && pendPix.qrCodeBase64 ? `<div style="text-align:center;margin:10px 0">
      <img src="data:image/png;base64,${esc(pendPix.qrCodeBase64)}" alt="QR Code Pix Mercado Pago" style="width:min(240px,80%);background:#fff;border-radius:16px;padding:10px">
      <p class="muted small">Pix de ${money(pendPix.amountCents)} aguardando — a tela confere sozinha e avisa quando cair. 💰</p>
      ${pendPix.qrCode ? `<p><button class="btn small ghost" onclick="mpCopyPix('${esc(pendPix.id)}')">📋 Copiar Pix copia e cola</button></p>` : ''}
    </div>` : ''}
    ${pendLink && pendLink.initPoint ? `<p class="muted small">💳 Link cartão de ${money(pendLink.amountCents)}:
      <a href="${esc(pendLink.initPoint)}" target="_blank" rel="noopener">abrir link</a>
      <button class="btn small ghost" onclick="mpCopyLink('${esc(pendLink.id)}')">📋 Copiar</button>
      <button class="btn small btn-whats" onclick="mpWhatsLink(${o.id},'${esc(pendLink.id)}')">${icon('whatsapp',16)}<span>Mandar no WhatsApp</span></button></p>` : ''}
    <div class="od-actions">
      <button class="btn small" onclick="mpGenerate(${o.id},'pix')">◆ Gerar Pix automático</button>
      <button class="btn small" onclick="mpGenerate(${o.id},'link')">💳 Link cartão até 12x</button>
      <button class="btn small ghost" onclick="mpCheck(${o.id},true)">🔄 Conferir pagamento</button>
    </div>
    <div id="mp-status-${o.id}"></div>`}
  </section>`;
}
function mpFindPayment(id) {
  for (const o of DB.orders) {
    const x = (o.mpPayments || []).find(p => String(p.id) === String(id));
    if (x) return x;
  }
  return null;
}
async function mpCopyPix(id) {
  const x = mpFindPayment(id); if (!x || !x.qrCode) return;
  try { await navigator.clipboard.writeText(x.qrCode); notifyUser('Pix copia e cola copiado! 📋'); }
  catch (e) { notifyUser(x.qrCode); }
}
async function mpCopyLink(id) {
  const x = mpFindPayment(id); if (!x || !x.initPoint) return;
  try { await navigator.clipboard.writeText(x.initPoint); notifyUser('Link de pagamento copiado! 📋'); }
  catch (e) { notifyUser(x.initPoint); }
}
function mpWhatsLink(orderId, paymentId) {
  const o = DB.orders.find(x => x.id === orderId);
  const x = mpFindPayment(paymentId);
  if (!o || !x) return;
  const c = DB.clients.find(v => v.id === o.clientId);
  const text = `Olá, ${clientName(o.clientId)}! Segue o link para pagar a OS #${o.id} (${money(x.amountCents)}) no cartão em até 12x pelo Mercado Pago: ${x.initPoint}`;
  if (c && c.phone) window.open(whatsLink(c.phone, text), '_blank');
  else window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank');
}
async function mpGenerate(orderId, kind) {
  try {
    notifyUser(kind === 'pix' ? 'Gerando Pix no Mercado Pago…' : 'Criando link de pagamento…');
    await api('/api/mp/' + kind, {method: 'POST', body: JSON.stringify({orderId})});
    await loadAll(); orderDetail(orderId);
    notifyUser(kind === 'pix' ? 'Pix gerado! Mostre o QR Code pro cliente. ◆' : 'Link criado! Mande pro cliente. 💳');
    if (kind === 'pix') mpStartPoll(orderId);
  } catch (e) { notifyUser(e.message); }
}
function mpStartPoll(orderId) {
  if (mpPollTimer) clearInterval(mpPollTimer);
  let tries = 0;
  mpPollTimer = setInterval(async () => {
    tries++;
    if (tries > 60 || !document.getElementById('mp-status-' + orderId)) {
      clearInterval(mpPollTimer); mpPollTimer = null; return;
    }
    try {
      const r = await api('/api/mp/check', {method: 'POST', body: JSON.stringify({orderId})});
      if (r.approved) {
        clearInterval(mpPollTimer); mpPollTimer = null;
        await loadAll(); orderDetail(orderId);
        notifyUser('Pix caiu! 💰 Baixa feita automaticamente na OS.');
      }
    } catch (e) { /* tenta de novo no próximo ciclo */ }
  }, 5000);
}
async function mpCheck(orderId, manual) {
  try {
    const r = await api('/api/mp/check', {method: 'POST', body: JSON.stringify({orderId})});
    await loadAll(); orderDetail(orderId);
    if (r.approved) notifyUser('Pagamento confirmado e baixado! 💰✅');
    else if (manual) notifyUser('Ainda não caiu. Assim que o cliente pagar, a baixa é automática. ⏳');
  } catch (e) { notifyUser(e.message); }
}
function mpConfigCardHtml() {
  const mp = DB.mp || {};
  return `<div class="card" id="config-pagamentos"><h3>◆ Mercado Pago</h3>
  <p class="muted small">Pix automático com QR Code e <b>baixa automática da OS</b> quando o pagamento confirma,
  <b>link de pagamento no cartão em até 12x</b>, aviso quando o Pix cai e <b>fechamento do dia</b> conferindo sistema × Mercado Pago.</p>
  <p class="muted small">Cole aqui o <b>Access Token</b> da sua conta Mercado Pago
  (mercadopago.com.br → Seu negócio → Configurações → Credenciais de produção).
  Ele fica <b>só dentro do sistema</b> (servidor/PC): não aparece na tela depois de salvo, não vai para backup,
  não sincroniza e nunca deve ser mandado por chat/WhatsApp. Sem token, o Pix manual continua como hoje.</p>
  ${mp.configured ? `<p>✅ <b>Conectado</b> · token ${esc(mp.maskedToken)}</p>` : '<p class="muted">Ainda não configurado.</p>'}
  <div class="form-grid">
    <div><label>Access Token do Mercado Pago</label>
      <input id="f-mpToken" type="password" autocomplete="off" placeholder="${mp.configured ? 'Cole um novo para trocar' : 'APP_USR-...'}"></div>
  </div>
  <p class="rowflex" style="flex-wrap:wrap">
    <button class="btn big" onclick="mpSaveToken()">💾 Salvar token</button>
    ${mp.configured ? `<button class="btn" onclick="mpTestToken()">🔌 Testar conexão</button>
    <button class="btn ghost" onclick="mpClearToken()">Remover token</button>` : ''}
  </p>
  <div id="mp-test-result"></div>
  <h4>Webhook (baixa automática)</h4>
  <p class="muted small">Na nuvem, a baixa acontece sozinha pelo webhook. Se o Mercado Pago pedir um endereço de notificação, use:<br>
  <b>${esc(location.origin)}/api/mp/webhook</b>
  <button class="btn small ghost" onclick="navigator.clipboard&&navigator.clipboard.writeText(location.origin+'/api/mp/webhook');notifyUser('Endereço do webhook copiado! 📋')">📋 Copiar</button><br>
  No programa local (sem endereço público), use o botão <b>🔄 Conferir pagamento</b> na OS — a tela também confere sozinha enquanto o QR Code está aberto.</p>
  <h4>📅 Fechamento do dia</h4>
  <p class="muted small">Confere o que caiu hoje no Mercado Pago contra o que foi baixado no sistema.</p>
  <p><button class="btn" onclick="mpFechamento()">📅 Conferir fechamento de hoje</button></p>
  <div id="mp-fechamento"></div>
  </div>`;
}
async function mpSaveToken() {
  const token = val('mpToken');
  if (!token) return notifyUser('Cole o Access Token primeiro.');
  await api('/api/mp/config', {method: 'POST', body: JSON.stringify({accessToken: token})});
  await loadAll(); configTab = 'pagamentos'; render();
  notifyUser('Token salvo dentro do sistema! ◆ Agora teste a conexão.');
}
async function mpClearToken() {
  if (!await askConfirm('Remover o Access Token? O Pix volta a ser manual.')) return;
  await api('/api/mp/config', {method: 'POST', body: JSON.stringify({clearToken: true})});
  await loadAll(); configTab = 'pagamentos'; render();
}
async function mpTestToken() {
  const box = document.getElementById('mp-test-result');
  if (box) box.innerHTML = '<p class="muted">Testando…</p>';
  try {
    const r = await api('/api/mp/test', {method: 'POST', body: '{}'});
    if (box) box.innerHTML = `<p>✅ Conectado${r.nickname ? ' como <b>' + esc(r.nickname) + '</b>' : ''}${r.email ? ' · ' + esc(r.email) : ''}. Pix automático liberado! ◆</p>`;
  } catch (e) {
    if (box) box.innerHTML = `<div class="ia-warn">⚠️ ${esc(e.message)}</div>`;
  }
}
async function mpFechamento() {
  const box = document.getElementById('mp-fechamento');
  if (box) box.innerHTML = '<p class="muted">Conferindo o dia…</p>';
  try {
    const r = await api('/api/mp/fechamento');
    const f = r.fechamento;
    const diff = f.diffCents;
    if (box) box.innerHTML = `<div class="calc-box">
      <div><small>No sistema hoje</small><b>${money(f.sistemaTotalCents)}</b><br><span class="muted small">${f.sistemaCount} pagamento(s) baixado(s)</span></div>
      <div><small>No Mercado Pago hoje</small><b>${f.mpTotalCents == null ? '—' : money(f.mpTotalCents)}</b><br><span class="muted small">${f.mpCount == null ? (f.mpError || 'sem token') : f.mpCount + ' aprovado(s)'}</span></div>
      <div class="calc-price"><small>Diferença</small><b>${diff == null ? '—' : money(diff)}</b><br>
        <span class="muted small">${diff === 0 ? '✅ Fechou certinho!' : diff == null ? 'Configure o token para conferir.' : '⚠️ Confira os pendentes abaixo.'}</span></div>
    </div>
    ${f.items.length ? `<table style="margin-top:12px"><tr><th>OS</th><th>Descrição</th><th>Forma</th><th>Valor</th></tr>
      ${f.items.map(i => `<tr><td>#${i.orderId || '—'}</td><td>${esc(i.description)}</td><td>${esc(i.method || '')}</td><td><b>${money(i.amountCents)}</b></td></tr>`).join('')}</table>` : '<p class="muted small">Nenhum pagamento Mercado Pago baixado hoje ainda.</p>'}
    ${f.pendentes.length ? `<p class="muted small">⏳ Pendentes gerados hoje: ${f.pendentes.map(p => `OS #${p.orderId} ${p.kind === 'pix' ? 'Pix' : 'link'} ${money(p.amountCents)}`).join(' · ')}</p>` : ''}`;
  } catch (e) {
    if (box) box.innerHTML = `<div class="ia-warn">⚠️ ${esc(e.message)}</div>`;
  }
}

// ---------- v3.1 Gestão: financeiro+, setores e extras ----------
let gestaoTab = 'financeiro';
const v31 = {
  fin: () => DB.finance || [], orders: () => DB.orders || [],
  scope: f => f.scope || 'loja',
  month: () => today().slice(0, 7),
  wa: (phone, text) => window.open(phone ? whatsLink(phone, text) : 'https://wa.me/?text=' + encodeURIComponent(text), '_blank'),
  copy: async t => { try { await navigator.clipboard.writeText(t); notifyUser('Copiado! 📋'); } catch (e) { notifyUser(t); } },
  save: async (col, rec) => { await api('/api/col/' + col, {method: 'POST', body: JSON.stringify(rec)}); await loadAll(); render(); },
  del: async (col, id) => { if (!await askConfirm('Excluir este registro?')) return; await api('/api/col/' + col + '/' + id, {method: 'DELETE'}); await loadAll(); render(); },
  card: (title, body) => `<div class="card"><h3>${title}</h3>${body}</div>`,
  empty: t => `<p class="muted">${t}</p>`
};
function gestaoTabs() {
  return [['financeiro','💰 Financeiro+'],['clientes','👥 Clientes'],['estoque','📦 Estoque'],['bancada','🔧 Bancada'],['vendas','🛒 Vendas'],['equipe','🧑‍🤝‍🧑 Equipe'],['marketing','📣 Marketing'],['extras','✨ Extras']]
    .map(([id,l]) => `<button class="btn small ${gestaoTab===id?'':'ghost'}" onclick="gestaoTab='${id}';render()">${l}</button>`).join(' ');
}
function viewGestao() {
  const fn = {financeiro: gestaoFinanceiro, clientes: gestaoClientes, estoque: gestaoEstoque, bancada: gestaoBancada, vendas: gestaoVendas, equipe: gestaoEquipe, marketing: gestaoMarketing, extras: gestaoExtras}[gestaoTab] || gestaoFinanceiro;
  $('#page').innerHTML = `<div class="card"><div class="rowflex" style="flex-wrap:wrap">${gestaoTabs()}</div>
  <p class="muted small">Pio-Bancada Celular v1.0.0 — tudo num lugar só, claro e escuro, PC e celular.</p></div>` + fn();
}
function gestaoFinanceiro() {
  const mes = v31.month(), fin = v31.fin();
  const pagar = fin.filter(f => f.kind === 'despesa' && !f.paidDate).sort((a,b) => String(a.dueDate).localeCompare(String(b.dueDate)));
  const venc = pagar.filter(f => f.dueDate && f.dueDate <= addDays(today(), 7));
  const prevRec = fin.filter(f => f.kind === 'receita' && !f.paidDate && (f.dueDate||'').startsWith(mes)).reduce((s,f)=>s+f.amountCents,0);
  const prevPag = fin.filter(f => f.kind === 'despesa' && !f.paidDate && (f.dueDate||'').startsWith(mes)).reduce((s,f)=>s+f.amountCents,0);
  const pagoMes = fin.filter(f => (f.paidDate||'').startsWith(mes));
  const entradas = pagoMes.filter(f=>f.kind==='receita').reduce((s,f)=>s+f.amountCents,0);
  const saidas = pagoMes.filter(f=>f.kind==='despesa').reduce((s,f)=>s+f.amountCents,0);
  const goal = (DB.settings && DB.settings.monthlyGoalCents) || 0;
  const pct = goal ? Math.min(100, Math.round(entradas / goal * 100)) : 0;
  const loja = pagoMes.filter(f=>v31.scope(f)==='loja').reduce((s,f)=>s+(f.kind==='receita'?f.amountCents:-f.amountCents),0);
  const pessoal = pagoMes.filter(f=>v31.scope(f)==='pessoal').reduce((s,f)=>s+(f.kind==='receita'?f.amountCents:-f.amountCents),0);
  const hourRate = (DB.settings && DB.settings.hourRateCents) || 5000;
  const commPct = (DB.settings && DB.settings.commissionPercent) || 0;
  const osLucro = v31.orders().filter(o=>o.status==='entregue').slice(-10).reverse().map(o => {
    const total = orderTotal(o);
    const custoPecas = (o.items||[]).filter(i=>i.kind==='produto').reduce((s,i)=>{ const p=(DB.products||[]).find(x=>x.id===i.refId); return s + i.qty * ((p&&p.costCents)||0); },0);
    const custoTempo = Math.round(((o.techMinutes||0)/60) * hourRate);
    return {o,total,custo:custoPecas+custoTempo,lucro:total-custoPecas-custoTempo};
  });
  const comissoes = {};
  v31.orders().filter(o=>o.status==='entregue' && o.technician).forEach(o=>{ comissoes[o.technician]=(comissoes[o.technician]||0)+Math.round(orderTotal(o)*commPct/100); });
  const devendo = fin.filter(f=>f.kind==='receita' && !f.paidDate && f.dueDate && f.dueDate < today());
  const cats = {};
  pagoMes.forEach(f=>{ const k=(f.kind==='receita'?'+ ':'− ')+(f.category||'Outros'); cats[k]=(cats[k]||0)+f.amountCents; });
  return `
  ${v31.card('⏰ Contas a pagar — vencimento', venc.length ? venc.map(f=>`<p>${f.dueDate<today()?'🔴':'🟡'} <b>${esc(f.description)}</b> · ${money(f.amountCents)} · vence ${fmtDate(f.dueDate)} <button class="btn small ghost" onclick="v31Scope(${f.id})">${v31.scope(f)==='loja'?'🏪 Loja':'🏠 Pessoal'}</button></p>`).join('') : v31.empty('Nada vencendo nos próximos 7 dias. ✅'))}
  ${v31.card('📈 Fluxo de caixa previsto do mês', `<p>A receber previsto: <b>${money(prevRec)}</b> · A pagar previsto: <b>${money(prevPag)}</b> · Previsto: <b>${money(prevRec-prevPag)}</b></p>
    <p>Meta de faturamento: <b>${money(entradas)}</b> de <b>${money(goal)}</b> (${pct}%)</p>
    <div style="height:14px;background:var(--border,#e5e7eb);border-radius:99px;overflow:hidden"><div style="height:100%;width:${pct}%;background:linear-gradient(90deg,#0b6fd6,#19c2e6)"></div></div>
    <p class="rowflex" style="flex-wrap:wrap;margin-top:10px"><input id="f-goal" placeholder="Meta do mês R$" inputmode="decimal"> <button class="btn small" onclick="v31Goal()">Salvar meta</button></p>`)}
  ${v31.card('🧾 DRE simples do mês + loja/pessoal', `<p>Entradas ${money(entradas)} − Saídas ${money(saidas)} = <b>${money(entradas-saidas)}</b></p>
    <p>🏪 Loja: <b>${money(loja)}</b> · 🏠 Pessoal: <b>${money(pessoal)}</b></p>
    ${Object.entries(cats).map(([k,v])=>`<p class="muted small">${esc(k)}: ${money(v)}</p>`).join('')}`)}
  ${v31.card('🔧 Custo e lucro real por OS entregue', osLucro.length ? osLucro.map(x=>`<p>OS #${x.o.id} ${esc(x.o.equipment||'')} · total ${money(x.total)} − custo ${money(x.custo)} = <b>${money(x.lucro)}</b>
    <button class="btn small ghost" onclick="v31OsCost(${x.o.id})">⏱️ tempo/técnico</button></p>`).join('') : v31.empty('Nenhuma OS entregue ainda.'))}
  ${v31.card('🏆 Comissão de técnico ('+commPct+'%)', (Object.entries(comissoes).map(([k,v])=>`<p>${esc(k)}: <b>${money(v)}</b></p>`).join('') || v31.empty('Informe o técnico na OS (botão tempo/técnico) e o % abaixo.')) +
    `<p class="rowflex" style="flex-wrap:wrap"><input id="f-comm" placeholder="% comissão" inputmode="decimal"> <input id="f-hour" placeholder="Hora técnica R$" inputmode="decimal"> <button class="btn small" onclick="v31Rates()">Salvar</button></p>`)}
  ${v31.card('📲 Cobrança de cliente devendo', devendo.length ? devendo.map(f=>{ const c=(DB.clients||[]).find(x=>x.id===f.clientId); return `<p><b>${esc(c?c.name:f.description)}</b> · ${money(f.amountCents)} · venceu ${fmtDate(f.dueDate)} <button class="btn small btn-whats" onclick="v31Cobrar(${f.id})">WhatsApp pronto</button></p>`; }).join('') : v31.empty('Ninguém devendo vencido. ✅'))}`;
}
async function v31Settings(patch) { DB.settings = Object.assign({}, DB.settings || {}, patch); await api('/api/settings', {method:'POST', body: JSON.stringify(DB.settings)}); await loadAll(); render(); notifyUser('Salvo! ✅'); }
function v31Goal() { v31Settings({monthlyGoalCents: cents(val('goal'))}); }
function v31Rates() { v31Settings({commissionPercent: parseFloat(String(val('comm')).replace(',','.'))||0, hourRateCents: cents(val('hour')) || 5000}); }
async function v31Scope(id) { const f = v31.fin().find(x=>x.id===id); if (f) await v31.save('finance', Object.assign({}, f, {scope: v31.scope(f)==='loja'?'pessoal':'loja'})); }
function v31Cobrar(id) { const f=v31.fin().find(x=>x.id===id); const c=(DB.clients||[]).find(x=>x.id===(f&&f.clientId));
  v31.wa(c&&c.phone, `Olá, ${c?c.name:''}! Tudo bem? Passando pra lembrar do valor em aberto aqui na loja: ${money(f.amountCents)} (${f.description}, venceu em ${fmtDate(f.dueDate)}). Pode pagar no Pix ou passar aqui. Obrigado! 🙏`); }
function v31OsCost(id) { const o=v31.orders().find(x=>x.id===id);
  modal(`<h2>⏱️ Tempo e técnico — OS #${id}</h2><div class="form-grid">
  ${field('osTech','Técnico',o.technician||'')}${field('osMin','Minutos de bancada',o.techMinutes||'','number')}</div>
  <p class="rowflex" style="margin-top:14px"><button class="btn big" onclick="v31OsCostSave(${id})">💾 Salvar</button><button class="btn ghost" onclick="closeModal()">Cancelar</button></p>`); }
async function v31OsCostSave(id) { const o=v31.orders().find(x=>x.id===id); closeModal();
  await v31.save('orders', Object.assign({}, o, {technician: val('osTech'), techMinutes: parseInt(val('osMin'),10)||0})); }

function gestaoClientes() {
  const hoje = today(), mmdd = hoje.slice(5), em7 = addDays(hoje,7).slice(5);
  const aniv = (DB.clients||[]).filter(c=>c.birthday && ((c.birthday>=mmdd && c.birthday<=em7) || (em7<mmdd && (c.birthday>=mmdd||c.birthday<=em7))));
  const last = {}; v31.orders().forEach(o=>{ if(o.clientId && (!last[o.clientId] || o.openedDate>last[o.clientId])) last[o.clientId]=o.openedDate; });
  const sumidos = (DB.clients||[]).filter(c=>last[c.id] && daysBetween(last[c.id], hoje) > 90);
  const google = (DB.settings && DB.settings.googleReviewUrl) || '';
  return `
  ${v31.card('🎂 Aniversários próximos', aniv.length ? aniv.map(c=>`<p><b>${esc(c.name)}</b> · ${esc(c.birthday.split('-').reverse().join('/'))} <button class="btn small btn-whats" onclick="v31.wa('${esc(c.phone||'')}','Parabéns, ${esc(c.name)}! 🎂 A equipe da loja deseja muita saúde e felicidade!')">Parabenizar</button></p>`).join('') : v31.empty('Nenhum aniversário nos próximos 7 dias. Cadastre o aniversário (MM-DD) no cliente.'))}
  ${v31.card('👋 Cliente sumido (+90 dias)', sumidos.length ? sumidos.map(c=>`<p><b>${esc(c.name)}</b> · última OS ${fmtDate(last[c.id])} <button class="btn small btn-whats" onclick="v31.wa('${esc(c.phone||'')}','Olá, ${esc(c.name)}! Sentimos sua falta aqui na loja. Precisando de manutenção, limpeza ou upgrade, chama a gente! 🔧')">Chamar</button></p>`).join('') : v31.empty('Nenhum cliente sumido. ✅'))}
  ${v31.card('⭐ Avaliação no Google', `<p class="rowflex" style="flex-wrap:wrap"><input id="f-google" placeholder="Link de avaliação do Google" value="${esc(google)}" style="flex:1;min-width:220px">
    <button class="btn small" onclick="v31Settings({googleReviewUrl:val('google')})">Salvar link</button>
    ${google?`<button class="btn small ghost" onclick="v31.copy('Obrigado pela confiança! Se puder, avalia a gente no Google: ${esc(google)} ⭐')">Copiar pedido</button>`:''}</p>`)}`;
}
function gestaoEstoque() {
  const prods = DB.products || [];
  const bySupplier = {}; prods.forEach(p=>{ if(p.supplier){ (bySupplier[p.supplier]=bySupplier[p.supplier]||[]).push(p); } });
  const lastMove = {}; (DB.stock_moves||[]).forEach(m=>{ if(!lastMove[m.productId]||m.date>lastMove[m.productId]) lastMove[m.productId]=m.date; });
  const paradas = prods.filter(p=>(p.stock||0)>0 && (!lastMove[p.id] || daysBetween(lastMove[p.id], today())>60));
  return `
  ${v31.card('🔎 Código de barras / busca', `<p class="rowflex" style="flex-wrap:wrap"><input id="f-barcode" placeholder="Bipe ou digite o código/SKU" style="flex:1;min-width:200px">
    <button class="btn small" onclick="v31Barcode()">Buscar</button></p><div id="barcode-result"></div>`)}
  ${v31.card('🏭 Fornecedores', Object.entries(bySupplier).map(([s,items])=>`<p><b>${esc(s)}</b>: ${items.map(p=>esc(p.name)+' ('+money(p.supplierPriceCents||p.costCents)+')').join(' · ')}</p>`).join('') || v31.empty('Cadastre fornecedor e preço no produto para comparar o mais barato.'))}
  ${v31.card('📦 Peça parada (+60 dias sem mexer)', paradas.length ? paradas.map(p=>`<p><b>${esc(p.name)}</b> · estoque ${p.stock} · ${lastMove[p.id]?'última movimentação '+fmtDate(lastMove[p.id]):'sem movimentação'}</p>`).join('') : v31.empty('Nenhuma peça parada. ✅'))}`;
}
function v31Barcode() { const q = val('barcode').toLowerCase();
  const found = (DB.products||[]).filter(p=>String(p.barcode||'').toLowerCase()===q || String(p.sku||'').toLowerCase()===q || p.name.toLowerCase().includes(q));
  document.getElementById('barcode-result').innerHTML = found.length ? found.map(p=>`<p><b>${esc(p.name)}</b> · ${money(p.priceCents)} · estoque ${p.stock} ${p.supplier?'· '+esc(p.supplier):''}</p>`).join('') : '<p class="muted">Não encontrei esse código.</p>'; }
function gestaoBancada() {
  const abertas = v31.orders().filter(o=>!['entregue','cancelada'].includes(o.status));
  return v31.card('⏱️ Tempo de reparo + foto antes/depois', abertas.length ? abertas.map(o=>`<p>OS #${o.id} <b>${esc(o.equipment||'')} ${esc(o.brandModel||'')}</b> · ${o.techMinutes||0} min
    ${o.photoBefore?'· 📷 antes':''}${o.photoAfter?'· 📷 depois':''}
    <button class="btn small ghost" onclick="v31OsCost(${o.id})">⏱️ Registrar tempo</button></p>`).join('') : v31.empty('Nenhuma OS em andamento.'));
}
function gestaoVendas() {
  const coupons = DB.coupons || [], returns = DB.returns || [];
  const garantias = (DB.sales||[]).filter(s=>s.warrantyUntil && s.warrantyUntil>=today());
  return `
  ${v31.card('🎟️ Cupons', `<p class="rowflex" style="flex-wrap:wrap"><input id="f-cupCode" placeholder="Código"><input id="f-cupPct" placeholder="% desconto" inputmode="decimal">
    <button class="btn small" onclick="v31Coupon()">Criar cupom</button></p>` +
    coupons.map(c=>`<p><b>${esc(c.code)}</b> · ${c.percent}% ${c.validUntil?'· até '+fmtDate(c.validUntil):''} <button class="btn small ghost" onclick="v31.del('coupons',${c.id})">🗑️</button></p>`).join(''))}
  ${v31.card('↩️ Troca / devolução', `<p class="rowflex" style="flex-wrap:wrap"><input id="f-retItem" placeholder="Produto" style="flex:1"><input id="f-retReason" placeholder="Motivo" style="flex:1">
    <button class="btn small" onclick="v31Return()">Registrar</button></p>` +
    returns.map(r=>`<p><b>${esc(r.item)}</b> · ${esc(r.reason||'')} · ${fmtDate(r.date)} · ${esc(r.status||'registrada')}</p>`).join(''))}
  ${v31.card('🛡️ Garantia de produto vigente', garantias.length ? garantias.map(s=>`<p>Venda #${s.id} · ${esc(clientName(s.clientId))} · garantia até <b>${fmtDate(s.warrantyUntil)}</b></p>`).join('') : v31.empty('Nenhuma garantia vigente registrada na venda.'))}`;
}
async function v31Coupon() { if(!val('cupCode')) return notifyUser('Digite o código do cupom.');
  await v31.save('coupons', {code: val('cupCode').toUpperCase(), percent: parseFloat(String(val('cupPct')).replace(',','.'))||0, active:1, validUntil: addDays(today(),30)}); }
async function v31Return() { if(!val('retItem')) return notifyUser('Digite o produto.');
  await v31.save('returns', {item: val('retItem'), reason: val('retReason'), date: today(), status:'registrada'}); }
function gestaoEquipe() {
  const tasks = (DB.tasks||[]).filter(t=>t.status!=='feita');
  const pontos = (DB.time_entries||[]).filter(t=>t.date===today());
  const chat = (DB.chat_messages||[]).slice(-30);
  return `
  ${v31.card('🕐 Ponto de hoje', `<p class="rowflex" style="flex-wrap:wrap"><input id="f-pontoNome" placeholder="Seu nome">
    <button class="btn small" onclick="v31Ponto('in')">Entrar</button><button class="btn small ghost" onclick="v31Ponto('out')">Sair</button></p>` +
    pontos.map(t=>`<p><b>${esc(t.user)}</b> · entrada ${esc(t.in||'—')} · saída ${esc(t.out||'—')}</p>`).join(''))}
  ${v31.card('✅ Tarefas do dia', `<p class="rowflex" style="flex-wrap:wrap"><input id="f-taskTitle" placeholder="Nova tarefa" style="flex:1"><input id="f-taskWho" placeholder="Responsável">
    <button class="btn small" onclick="v31Task()">Adicionar</button></p>` +
    tasks.map(t=>`<p><b>${esc(t.title)}</b> ${t.assignee?'· '+esc(t.assignee):''} <button class="btn small" onclick="v31TaskDone(${t.id})">Feita ✅</button></p>`).join(''))}
  ${v31.card('💬 Chat interno da equipe', `<div style="max-height:260px;overflow:auto">${chat.map(m=>`<p><b>${esc(m.author||'Equipe')}:</b> ${esc(m.text)}</p>`).join('')||v31.empty('Nenhuma mensagem ainda.')}</div>
    <p class="rowflex" style="flex-wrap:wrap"><input id="f-chatText" placeholder="Mensagem pra equipe" style="flex:1"><button class="btn small" onclick="v31Chat()">Enviar</button></p>`)}
  ${v31.card('🔐 Permissões', `<p class="muted">Quem acessa o quê fica em Configurações → Usuários (equipe, contratos e marketing são permissões novas da v3.1).</p>
    <button class="btn small" onclick="goConfigTab('usuarios')">Abrir usuários</button>`)}`;
}
async function v31Ponto(kind) { const name = val('pontoNome') || (currentUser() && currentUser().name) || 'Equipe';
  const now = new Date().toTimeString().slice(0,5);
  const open = (DB.time_entries||[]).find(t=>t.user===name && t.date===today() && !t.out);
  if (kind==='out' && open) return v31.save('time_entries', Object.assign({}, open, {out: now}));
  await v31.save('time_entries', {user:name, date:today(), in: kind==='in'?now:'', out: kind==='out'?now:''}); }
async function v31Task() { if(!val('taskTitle')) return notifyUser('Digite a tarefa.');
  await v31.save('tasks', {title:val('taskTitle'), assignee:val('taskWho'), date:today(), status:'pendente'}); }
async function v31TaskDone(id) { const t=(DB.tasks||[]).find(x=>x.id===id); if(t) await v31.save('tasks', Object.assign({},t,{status:'feita'})); }
async function v31Chat() { if(!val('chatText')) return;
  await v31.save('chat_messages', {author:(currentUser()&&(currentUser().name||currentUser().username))||'Equipe', text:val('chatText'), at:new Date().toISOString()}); }
function gestaoMarketing() {
  const entregues = v31.orders().filter(o=>o.status==='entregue').slice(-5).reverse();
  const promo = (DB.settings && DB.settings.weeklyPromo) || '';
  return `
  ${v31.card('📣 Post pronto — OS entregue', entregues.length ? entregues.map(o=>{ const t=`✅ Mais um serviço entregue aqui na loja!\n🔧 ${o.equipment||'Equipamento'} ${o.brandModel||''} revisado e funcionando.\nPrecisando de manutenção? Chama no WhatsApp! 💙`;
    return `<p>OS #${o.id} ${esc(o.equipment||'')} <button class="btn small ghost" onclick="v31.copy(${JSON.stringify(t)})">Copiar post</button>
    <button class="btn small btn-whats" onclick="v31.wa('',${JSON.stringify(t)})">WhatsApp</button></p>`; }).join('') : v31.empty('Entregue uma OS para gerar o post.'))}
  ${v31.card('🏷️ Promoção da semana', `<p class="rowflex" style="flex-wrap:wrap"><input id="f-promo" placeholder="Ex.: Limpeza + pasta térmica com 10% off" value="${esc(promo)}" style="flex:1;min-width:220px">
    <button class="btn small" onclick="v31Settings({weeklyPromo:val('promo')})">Salvar</button>
    ${promo?`<button class="btn small btn-whats" onclick="v31.wa('','🏷️ Promoção da semana: ${esc(promo)}')">Divulgar</button>`:''}</p>`)}`;
}
function gestaoExtras() {
  const visits = (DB.visits||[]).filter(v=>v.status==='agendada');
  const contracts = DB.contracts || [], budgets = DB.budgets || [];
  const reviews = v31.orders().filter(o=>o.review && o.review.stars);
  return `
  ${v31.card('🗺️ Agenda de visitas — rota no mapa', visits.length ? visits.map(v=>`<p><b>${esc(clientName(v.clientId))}</b> · ${fmtDate(v.date)} ${esc(v.time||'')} · ${esc(v.address||'')}
    <a class="btn small ghost" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(v.address||clientName(v.clientId))}">Abrir rota</a></p>`).join('') : v31.empty('Nenhuma visita agendada.'))}
  ${v31.card('📄 Contrato de manutenção mensal', `<p class="rowflex" style="flex-wrap:wrap"><input id="f-ctName" placeholder="Empresa/contrato" style="flex:1"><input id="f-ctValue" placeholder="Valor mensal R$" inputmode="decimal">
    <input id="f-ctNext" type="date" value="${today()}"><button class="btn small" onclick="v31Contract()">Criar contrato</button>
    <button class="btn small ghost" onclick="v31ContractGen()">Gerar cobranças/OS do mês</button></p>` +
    contracts.map(c=>`<p><b>${esc(c.name)}</b> · ${money(c.amountCents)}/mês · próxima ${fmtDate(c.nextDate)} <button class="btn small ghost" onclick="v31.del('contracts',${c.id})">🗑️</button></p>`).join(''))}
  ${v31.card('🧾 Orçamento → OS em 1 toque', `<p class="rowflex" style="flex-wrap:wrap"><input id="f-bdDesc" placeholder="Orçamento (equipamento/serviço)" style="flex:1"><input id="f-bdValue" placeholder="Valor R$" inputmode="decimal">
    <button class="btn small" onclick="v31Budget()">Salvar orçamento</button></p>` +
    budgets.map(b=>`<p><b>${esc(b.description||b.equipment||'Orçamento')}</b> · ${money(b.amountCents)} · ${esc(b.status||'aberto')}
    ${b.status!=='virou_os'?`<button class="btn small" onclick="v31BudgetToOs(${b.id})">Virar OS</button>`:''}</p>`).join(''))}
  ${v31.card('💾 Backup automático + download', `<p class="rowflex" style="flex-wrap:wrap"><input id="f-bkTime" type="time" value="23:00">
    <button class="btn small" onclick="v31BackupAuto()">Ativar backup diário</button>
    <button class="btn small ghost" onclick="goConfigBackup()">Baixar backup agora</button></p>
    <p class="muted small">O servidor gera o backup todo dia no horário escolhido e guarda os 30 últimos.</p>`)}
  ${v31.card('🧾 Recibo com QR + garantia por peça', `<p class="rowflex" style="flex-wrap:wrap"><button class="btn small" onclick="v31Receipt()">Imprimir recibo com QR</button></p>
    ${(DB.loans||[]).filter(l=>l.warrantyUntil).map(l=>`<p>🛡️ ${esc(l.item)} · garantia até ${fmtDate(l.warrantyUntil)}</p>`).join('')}`)}
  ${v31.card('⭐ Satisfação pós-entrega', reviews.length ? reviews.map(o=>`<p>OS #${o.id} · ${'★'.repeat(o.review.stars)}${'☆'.repeat(5-o.review.stars)} ${esc(o.review.comment||'')}</p>`).join('') : v31.empty('Avaliações do portal aparecem aqui.'))}
  ${v31.card('🛍️ Catálogo online + IA no portal', `<p><a class="btn small" href="/catalogo" target="_blank" rel="noopener">Abrir catálogo público</a>
    <button class="btn small ghost" onclick="v31.copy(publicOrigin()+'/catalogo')">Copiar link</button></p>
    <p class="muted small">No portal do cliente, a IA responde perguntas só com status e informações públicas da OS.</p>`)}`;
}
async function v31Contract() { if(!val('ctName')) return notifyUser('Digite o nome do contrato.');
  await v31.save('contracts', {name:val('ctName'), amountCents:cents(val('ctValue')), nextDate:val('ctNext')||today(), active:1, generateOrder:1}); }
async function v31ContractGen() { const r = await api('/api/contracts/generate', {method:'POST', body:'{}'});
  await loadAll(); render(); notifyUser(r.made ? r.made + ' contrato(s) gerado(s)! 📄' : 'Nenhum contrato vencendo agora.'); }
async function v31Budget() { if(!val('bdDesc')) return notifyUser('Descreva o orçamento.');
  await v31.save('budgets', {description:val('bdDesc'), equipment:val('bdDesc'), amountCents:cents(val('bdValue')), status:'aprovado', date:today()}); }
async function v31BudgetToOs(id) { const b=(DB.budgets||[]).find(x=>x.id===id); if(!b) return;
  const o = await api('/api/col/orders', {method:'POST', body: JSON.stringify({clientId:b.clientId||null, equipment:b.equipment||'Equipamento', problem:b.description||'', status:'aberta', priority:'normal', openedDate:today(), items:[{kind:'servico', name:b.description||'Serviço orçado', qty:1, unitCents:b.amountCents||0}], discountCents:0, notes:'Criada a partir do orçamento #' + b.id})});
  await api('/api/col/budgets', {method:'POST', body: JSON.stringify(Object.assign({}, b, {status:'virou_os', orderId:o.id}))});
  await loadAll(); render(); notifyUser('Orçamento virou OS #' + o.id + '! 🧾'); }
async function v31BackupAuto() { await api('/api/backup/auto', {method:'POST', body: JSON.stringify({enabled:true, time:val('bkTime')||'23:00'})});
  notifyUser('Backup automático diário ativado! 💾'); }
function v31Receipt() {
  const loja = brandName();
  const pix = (DB.settings && DB.settings.pixKey) || '';
  const w = window.open('', '_blank');
  w.document.write(`<html><head><title>Recibo</title></head><body style="font-family:system-ui;text-align:center;padding:30px">
  <h2>${esc(loja)}</h2><p>Recibo — ${fmtDate(today())}</p>
  ${pix?`<img src="/api/qr.svg?text=${encodeURIComponent(pix)}" width="220"><p>Pix: ${esc(pix)}</p>`:''}
  <p>Criado por Rivaldo Landim · Pio-Bancada Celular v1.0.0</p><script>window.print()<\/script></body></html>`);
  w.document.close();
}
