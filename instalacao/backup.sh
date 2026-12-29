#!/usr/bin/env bash
# Copia o banco, os anexos e a configuração. Uso: sudo ./backup.sh
# O backup contém conversas e a sessão do WhatsApp: guarde em local protegido.
set -euo pipefail
umask 077
cd "$(dirname "$(readlink -f "$0")")"
# Uma cópia por vez: a das 21h espera a que foi pedida pela tela, e vice-versa.
exec 9> /run/lock/nacional-crm-backup; flock 9
ler() { sed -n "s/^$1=//p" .env; }

dir=$(ler BACKUP_DIR); dias=$(ler BACKUP_DIAS); copia=$(ler BACKUP_COPIA)
[ -n "$dir" ] && [[ "$dias" =~ ^[0-9]+$ ]] || { echo "ERRO: confira BACKUP_DIR e BACKUP_DIAS no .env" >&2; exit 1; }
mkdir -p "$dir"
nome="crm-$(date +%Y-%m-%d-%H%M%S)"
tmp=$(mktemp -d "$dir/.parcial-XXXXXX")
# O resultado vai para o banco, para o CRM mostrar em Configurações.
certo=false; fora=nao
anotar() {
  docker compose exec -T postgres psql -U chatwoot -d chatwoot_production -q <<SQL >/dev/null 2>&1 || true
BEGIN;
CREATE TABLE IF NOT EXISTS nacional_copia (em bigint, certo boolean, fora text);
DELETE FROM nacional_copia;
INSERT INTO nacional_copia VALUES (extract(epoch FROM now())::bigint, $certo, '$fora');
COMMIT;
SQL
}
trap 'rm -rf "$tmp"; anotar' EXIT

docker compose exec -T postgres pg_dump -U chatwoot -Fc chatwoot_production > "$tmp/banco.dump"
docker compose exec -T rails tar -C /app/storage -cf - . > "$tmp/anexos.tar"
cp .env "$tmp/env"
# Confere se o banco copiado pode ser lido antes de aceitar o backup.
docker compose exec -T postgres pg_restore -l < "$tmp/banco.dump" > /dev/null
tar -C "$tmp" -czf "$dir/$nome.parcial" banco.dump anexos.tar env
mv "$dir/$nome.parcial" "$dir/$nome.tar.gz"

certo=true
find "$dir" -maxdepth 1 -name 'crm-*.tar.gz' -mtime "+$dias" -delete

# Segunda cópia, fora do servidor. O destino fica montado só durante a cópia, e o arquivo é conferido no fim.
copiar() {
  local montei= certa=
  mountpoint -q "$copia" || { mount "$copia" || return 1; montei=1; }
  cp "$dir/$nome.tar.gz" "$copia/$nome.parcial" && sync "$copia/$nome.parcial" \
    && cmp -s "$dir/$nome.tar.gz" "$copia/$nome.parcial" && mv "$copia/$nome.parcial" "$copia/$nome.tar.gz" && certa=1
  if [ "$certa" ]; then find "$copia" -maxdepth 1 -name 'crm-*.tar.gz' -mtime "+$dias" -delete; else rm -f "$copia/$nome.parcial"; fi
  [ -z "$montei" ] || umount "$copia" || true
  [ "$certa" ]
}
echo "$(date '+%d/%m/%Y %H:%M') Backup concluído: $dir/$nome.tar.gz"
if [ -z "$copia" ]; then
  echo "AVISO: o backup existe só nesta máquina. Configure outra no CRM, em Configurações."
elif copiar; then
  fora=sim; echo "Cópia externa concluída."
else
  fora=falhou; echo "ERRO: a cópia externa em $copia falhou." >&2; exit 1
fi
