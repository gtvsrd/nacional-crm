#!/usr/bin/env bash
# Substitui os dados atuais pelos de um backup. Uso: sudo ./restaurar.sh arquivo.tar.gz
set -euo pipefail
umask 077
arq=$(readlink -f "${1:?informe o arquivo do backup}")
cd "$(dirname "$(readlink -f "$0")")"
[ -f .env ] || { echo "ERRO: execute o instalar.sh antes de restaurar." >&2; exit 1; }

echo "Isto apaga as conversas atuais e coloca as do backup $(basename "$arq")."
read -rp "Digite RESTAURAR para continuar: " ok
[ "$ok" = RESTAURAR ] || { echo "Cancelado."; exit 1; }

tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
tar -C "$tmp" -xzf "$arq" banco.dump anexos.tar env
docker compose exec -T postgres pg_restore -l < "$tmp/banco.dump" > /dev/null

# As chaves precisam ser as do backup. A versão também, para o banco combinar com o programa. IP e senhas dos serviços ficam os desta máquina.
for v in SECRET_KEY_BASE ENC_PRIMARY ENC_DETERMINISTIC ENC_SALT CHATWOOT_TAG CONECTOR_VERSAO; do
  val=$(sed -n "s/^$v=//p" "$tmp/env"); [ -n "$val" ] || continue; sed -i "s|^$v=.*|$v=$val|" .env
done

docker compose build -q rails
docker compose stop rails sidekiq
docker compose exec -T postgres dropdb -U chatwoot --force --if-exists chatwoot_production
docker compose exec -T postgres createdb -U chatwoot chatwoot_production
docker compose exec -T postgres pg_restore -U chatwoot --exit-on-error -d chatwoot_production < "$tmp/banco.dump"
docker compose run --rm -T --no-deps --entrypoint sh rails -c 'find /app/storage -mindepth 1 -delete && tar -C /app/storage -xf -' < "$tmp/anexos.tar"
docker compose up -d --wait --wait-timeout 900
echo "Backup restaurado. Confira se o WhatsApp está conectado."
