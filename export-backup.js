// Gera o backup JSON (mesmo formato da tela) a partir do banco, para o timer das 23h.
'use strict';
const fs = require('fs'); const path = require('path');
const DATA_DIR = process.env.DATA_DIR || '/opt/landim-sistema/data';
const COLS = ['clients', 'services', 'products', 'orders', 'sales', 'finance', 'stock_moves'];
let settings = {}; const out = {app: 'landim-informatica', version: 1, exportedAt: new Date().toISOString()};
try {
  const {DatabaseSync} = require('node:sqlite');
  const db = new DatabaseSync(path.join(DATA_DIR, 'landim.db'), {readOnly: true});
  const s = db.prepare("SELECT v FROM kv WHERE k='settings'").get();
  if (s) settings = JSON.parse(s.v);
  for (const c of COLS) out[c] = db.prepare('SELECT json FROM col WHERE name=? ORDER BY id').all(c).map(r => JSON.parse(r.json));
} catch (e) {
  const store = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'landim.json'), 'utf8'));
  settings = store.kv.settings || {};
  for (const c of COLS) out[c] = Object.values(store.col[c] || {});
}
out.settings = settings;
fs.mkdirSync(path.join(DATA_DIR, 'backups'), {recursive: true});
const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
const file = path.join(DATA_DIR, 'backups', `backup-automatico-${stamp}.json`);
fs.writeFileSync(file, JSON.stringify(out, null, 1));
const files = fs.readdirSync(path.join(DATA_DIR, 'backups')).filter(f => f.endsWith('.json')).sort();
while (files.length > 30) fs.unlinkSync(path.join(DATA_DIR, 'backups', files.shift()));
console.log('Backup automático:', file);
