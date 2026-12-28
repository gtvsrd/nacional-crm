#!/usr/bin/env bash
# Copia o banco, os anexos e a configuração. Uso: sudo ./backup.sh
# O backup contém conversas e a sessão do WhatsApp: guarde em local protegido.
set -euo pipefail
umask 077
cd "$(dirname "$(readlink -f "$0")")"
ler() { sed -n "s/^$1=//p" .env; }

dir=$(ler BACKUP_DIR); dias=$(ler BACKUP_DIAS); copia=$(ler BACKUP_COPIA)
[ -n "$dir" ] && [[ "$dias" =~ ^[0-9]+$ ]] || { echo "ERRO: confira BACKUP_DIR e BACKUP_DIAS no .env" >&2; exit 1; }
mkdir -p "$dir"
nome="crm-$(date +%Y-%m-%d-%H%M%S)"
tmp=$(mktemp -d "$dir/.parcial-XXXXXX")
trap 'rm -rf "$tmp"' EXIT

docker compose exec -T postgres pg_dump -U chatwoot -Fc chatwoot_production > "$tmp/banco.dump"
docker compose exec -T rails tar -C /app/storage -cf - . > "$tmp/anexos.tar"
cp .env "$tmp/env"
# Confere se o banco copiado pode ser lido antes de aceitar o backup.
docker compose exec -T postgres pg_restore -l < "$tmp/banco.dump" > /dev/null
tar -C "$tmp" -czf "$dir/$nome.parcial" banco.dump anexos.tar env
mv "$dir/$nome.parcial" "$dir/$nome.tar.gz"

if [ -n "$copia" ]; then
  mountpoint -q "$copia" || { echo "ERRO: a pasta $copia não está montada; a segunda cópia não foi feita." >&2; exit 1; }
  cp "$dir/$nome.tar.gz" "$copia/"
else
  echo "AVISO: BACKUP_COPIA está vazio; o backup existe só nesta máquina."
fi
find "$dir" -maxdepth 1 -name 'crm-*.tar.gz' -mtime "+$dias" -delete
echo "$(date '+%d/%m/%Y %H:%M') Backup concluído: $dir/$nome.tar.gz"
