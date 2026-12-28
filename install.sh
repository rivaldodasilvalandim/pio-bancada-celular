#!/usr/bin/env bash
# Instalador do sistema Pio-Bancada Celular no Ubuntu (EC2).
# Uso: sudo bash install.sh   (idempotente: pode rodar de novo sem apagar dados)
set -euo pipefail
APP_DIR=/opt/landim-sistema
SRC_DIR="$(cd "$(dirname "$0")" && pwd)"

echo "==> Instalando Node.js (se necessário)..."
if ! command -v node >/dev/null 2>&1; then
  apt-get update -y
  apt-get install -y nodejs curl ca-certificates
fi
echo "Node: $(node --version)"

echo "==> Copiando o sistema para $APP_DIR (dados existentes são preservados)..."
mkdir -p "$APP_DIR/data/backups" "$APP_DIR/public"
cp "$SRC_DIR/server.js" "$APP_DIR/server.js"
# Biblioteca do Telegram (GramJS, JS puro) embutida — login por QR Code
if [ -d "$SRC_DIR/node_modules" ]; then mkdir -p "$APP_DIR/node_modules"; cp -r "$SRC_DIR/node_modules/." "$APP_DIR/node_modules/"; fi
cp "$SRC_DIR/backup.sh" "$SRC_DIR/export-backup.js" "$APP_DIR/"
cp -r "$SRC_DIR/public/." "$APP_DIR/public/"
chmod +x "$APP_DIR/backup.sh"

id landim >/dev/null 2>&1 || useradd --system --home "$APP_DIR" --shell /usr/sbin/nologin landim
chown -R landim:landim "$APP_DIR"

echo "==> Serviço systemd (sobe sozinho ao ligar o servidor)..."
cat > /etc/systemd/system/landim-sistema.service <<'UNIT'
[Unit]
Description=Pio-Bancada Celular - Ordens de Servico
After=network.target
[Service]
User=landim
WorkingDirectory=/opt/landim-sistema
Environment=PORT=80
Environment=DATA_DIR=/opt/landim-sistema/data
ExecStart=/usr/bin/node /opt/landim-sistema/server.js
Restart=always
RestartSec=3
AmbientCapabilities=CAP_NET_BIND_SERVICE
[Install]
WantedBy=multi-user.target
UNIT

echo "==> Backup automático diário às 23h (horário de Brasília), retenção de 30..."
cat > /etc/systemd/system/landim-backup.service <<'UNIT'
[Unit]
Description=Backup do sistema Pio-Bancada Celular
[Service]
Type=oneshot
User=landim
ExecStart=/bin/bash /opt/landim-sistema/backup.sh
UNIT
cat > /etc/systemd/system/landim-backup.timer <<'UNIT'
[Unit]
Description=Backup diario as 23h (America/Sao_Paulo)
[Timer]
OnCalendar=*-*-* 23:00:00 America/Sao_Paulo
Persistent=true
[Install]
WantedBy=timers.target
UNIT

systemctl daemon-reload
systemctl enable --now landim-sistema.service
systemctl enable --now landim-backup.timer
sleep 2
systemctl --no-pager --lines=3 status landim-sistema.service || true

IP="$(curl -s --max-time 5 http://checkip.amazonaws.com || hostname -I | awk '{print $1}')"
echo
echo "=================================================="
echo " Pronto! Sistema Pio-Bancada Celular no ar:"
echo "   http://$IP"
echo " Primeiro acesso: crie a senha do administrador."
echo " Depois, em Configurações > Importar dados, suba"
echo " o backup exportado do sistema atual."
echo "=================================================="
