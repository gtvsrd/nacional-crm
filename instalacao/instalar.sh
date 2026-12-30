#!/usr/bin/env bash
# Instala o Nacional CRM num Ubuntu. Uso: sudo ./instalar.sh [IP-do-servidor]
# Pode ser executado de novo: mantém o .env e os dados que já existem.
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")"

erro() { echo "ERRO: $*" >&2; exit 1; }
[ "$(id -u)" = 0 ] || erro "execute com sudo: sudo ./instalar.sh"

mem=$(awk '/MemTotal/{print int($2/1024)}' /proc/meminfo)
[ "$mem" -ge 3500 ] || erro "são necessários pelo menos 4 GB de memória; esta máquina tem ${mem} MB."

if ! docker compose version >/dev/null 2>&1; then
  echo "Instalando o Docker..."
  apt-get update -q
  apt-get install -yq docker.io docker-compose-v2
  systemctl enable --now docker
fi

if [ ! -f .env ]; then
  ip="${1:-$(ip -4 route get 1.1.1.1 2>/dev/null | grep -oP 'src \K\S+' || true)}"
  [[ "$ip" =~ ^[0-9]+(\.[0-9]+){3}$ ]] || erro "não achei o IP do servidor. Informe: sudo ./instalar.sh 192.168.0.10"
  (umask 077; cp .env.example .env; chmod 600 .env)
  sed -i "s|^CRM_IP=.*|CRM_IP=$ip|" .env
  for v in SECRET_KEY_BASE ENC_PRIMARY ENC_DETERMINISTIC ENC_SALT POSTGRES_PASSWORD REDIS_PASSWORD; do
    sed -i "s|^$v=.*|$v=$(openssl rand -hex 32)|" .env
  done
  echo "Configuração criada para o IP $ip."
fi
ip=$(sed -n 's/^CRM_IP=//p' .env)
grep -q '^CRM_NOME=' .env || printf '\nCRM_NOME=nacional-crm.local\n' >> .env
nome=$(sed -n 's/^CRM_NOME=//p' .env)

# Pasta por onde a tela pede mudanças na cópia externa. Só o root entra.
install -d -m 700 /var/lib/nacional-crm /var/lib/nacional-crm/novos /var/lib/nacional-crm/escrevendo

echo "Baixando e iniciando o sistema. A primeira vez leva vários minutos..."
docker compose pull -q --ignore-buildable
docker compose build -q rails
docker compose up -d --wait --wait-timeout 900
# Um Caddyfile atualizado só é lido quando a entrada do sistema reinicia.
docker compose restart caddy >/dev/null 2>&1

# Limpa o que sobrou da montagem.
docker builder prune -f >/dev/null

cat > /etc/cron.d/nacional-crm-backup <<CRON
# Backup diário do Nacional CRM, às 21h
0 21 * * * root "$PWD/backup.sh" >> /var/log/nacional-crm-backup.log 2>&1
CRON

# Atende os pedidos da tela assim que chegam.
cat > /etc/systemd/system/nacional-crm-pedidos.service <<UNIDADE
[Unit]
Description=Nacional CRM: configura a cópia externa pedida pela tela
After=docker.service

[Service]
Type=oneshot
ExecStart=/usr/bin/python3 "$PWD/pedidos.py"
UNIDADE
cat > /etc/systemd/system/nacional-crm-pedidos.path <<UNIDADE
[Unit]
Description=Nacional CRM: espera pedidos da tela

[Path]
DirectoryNotEmpty=/var/lib/nacional-crm/novos

[Install]
WantedBy=multi-user.target
UNIDADE
systemctl daemon-reload
systemctl enable -q nacional-crm-pedidos.path
systemctl restart nacional-crm-pedidos.path

if command -v ufw >/dev/null && ufw status | grep -q '^Status: active'; then
  ufw allow 80/tcp; ufw allow 443/tcp; ufw allow 40000/udp # a última é a voz das ligações
fi

# Anuncia o nome .local na rede. Só na placa da empresa: as redes internas do Docker dariam endereços errados.
anunciar() {
  local placa conf=/etc/avahi/avahi-daemon.conf
  placa=$(ip -o -4 addr show | awk -v ip="$ip/" 'index($4, ip) == 1 {print $2; exit}')
  [ -n "$placa" ] || return 1
  [ -f "$conf" ] || { apt-get update -q && apt-get install -yq avahi-daemon; } || return 1
  sed -i -E "s|^#?host-name=.*|host-name=${nome%.local}|; s|^#?allow-interfaces=.*|allow-interfaces=$placa|; s|^#?use-ipv6=.*|use-ipv6=no|; s|^#?publish-aaaa-on-ipv4=.*|publish-aaaa-on-ipv4=no|" "$conf"
  { systemctl enable -q avahi-daemon && systemctl restart avahi-daemon; } || return 1
  if command -v ufw >/dev/null && ufw status | grep -q '^Status: active'; then ufw allow 5353/udp; fi
}
endereco=$ip
if [[ "$nome" == *.local ]]; then
  if anunciar >/dev/null; then endereco=$nome; else echo "AVISO: não consegui anunciar $nome na rede. Use o IP: https://$ip" >&2; fi
else
  endereco=$nome
fi

cat <<FIM

Nacional CRM no ar.

1. Em cada computador, baixe e instale o certificado: http://$ip/certificado.crt
2. Abra https://$endereco e crie o seu usuário de administrador.
3. Em Configurações, cadastre os atendentes e conecte o WhatsApp.

Se o nome não abrir em algum computador, use https://$ip
FIM
