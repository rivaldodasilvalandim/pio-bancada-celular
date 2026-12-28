#!/usr/bin/env bash
# Backup diário: exporta os dados em JSON chamando o próprio app localmente
# via arquivo do banco (cópia segura) + retenção de 30 arquivos.
set -euo pipefail
DATA_DIR="${DATA_DIR:-/opt/landim-sistema/data}"
mkdir -p "$DATA_DIR/backups"
STAMP="$(date +%Y-%m-%d-%H-%M-%S)"
# Exporta JSON no mesmo formato da tela (restaurável pela interface), retenção 30:
DATA_DIR="$DATA_DIR" node "$(dirname "$0")/export-backup.js"
echo "Backup automático concluído em $STAMP"
