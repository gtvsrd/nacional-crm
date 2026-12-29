#!/usr/bin/env bash
# Escolhe onde guardar a segunda cópia do backup diário. O normal é usar a tela do CRM, em Configurações.
# Pelo terminal: sudo ./copia.sh
# O pedidos.py, que atende a tela, usa: listar | disco UUID | rede PASTA USUARIO (senha na entrada) | desligar
# A cópia contém conversas, contatos e a sessão do WhatsApp: use um lugar que só o administrador abra.
set -euo pipefail
umask 077
cd "$(dirname "$(readlink -f "$0")")"
erro() { echo "ERRO: $*" >&2; exit 1; }
[ "$(id -u)" = 0 ] || erro "execute com sudo: sudo ./copia.sh"
[ -f .env ] || erro "execute o instalar.sh antes."
ponto=/mnt/nacional-crm-copia
cred=/etc/nacional-crm-copia.cred

gravar() { # caminho no .env
  if grep -q '^BACKUP_COPIA=' .env; then sed -i "s|^BACKUP_COPIA=.*|BACKUP_COPIA=$1|" .env; else printf '\nBACKUP_COPIA=%s\n' "$1" >> .env; fi
}
# Tira do fstab só a linha deste destino.
limpar() { awk -v p="$ponto" '$2 != p' /etc/fstab > /etc/fstab.nacional && cat /etc/fstab.nacional > /etc/fstab; rm -f /etc/fstab.nacional; }
solto() { if mountpoint -q "$ponto"; then umount "$ponto" || erro "o destino está em uso. Tente de novo em alguns minutos."; fi; }

# Um disco por linha: uuid, formato, nome, tamanho e rótulo. Lê direto do disco; os que estão em uso ficam de fora.
discos() {
  local nome tam fs uuid alvo
  while read -r nome tam; do
    fs=$(blkid -p -s TYPE -o value "$nome" 2>/dev/null) || continue
    uuid=$(blkid -p -s UUID -o value "$nome" 2>/dev/null) || continue
    [[ "$fs" =~ ^(vfat|exfat|ntfs|ext4)$ && "$uuid" =~ ^[0-9A-Za-z-]+$ ]] || continue
    alvo=$(findmnt -nro TARGET -S "$nome" | head -1 || true)
    [ -z "$alvo" ] || [ "$alvo" = "$ponto" ] || continue
    printf '%s\t%s\t%s\t%s\t%s\n' "$uuid" "$fs" "$nome" "$tam" "$(blkid -p -s LABEL -o value "$nome" 2>/dev/null || true)"
  done < <(lsblk -lnpo NAME,SIZE)
}

# Troca o destino. Se o novo não funcionar, tudo volta a ser como era.
trocar() { # linha do fstab; a credencial nova, quando existe, já está em $cred.novo
  local antes saida
  antes=$(mktemp); cat /etc/fstab > "$antes"; [ ! -f "$cred" ] || cp "$cred" "$cred.antes"
  voltar() {
    mountpoint -q "$ponto" && umount "$ponto" || true
    cat "$1" > /etc/fstab; rm -f "$1" "$cred" "$cred.novo"; [ ! -f "$cred.antes" ] || mv "$cred.antes" "$cred"
  }
  trap "voltar '$antes'" EXIT
  solto
  rm -f "$cred"; [ ! -f "$cred.novo" ] || mv "$cred.novo" "$cred"
  mkdir -p "$ponto"; limpar; echo "$1" >> /etc/fstab
  if ! saida=$(LC_ALL=C mount "$ponto" 2>&1); then
    echo "$saida" >&2
    case "$saida" in
      *'error(13)'*|*'error(1)'*) erro "Usuário ou senha incorretos, ou sem permissão na pasta." ;;
      *'error(2)'*|*'error(6)'*) erro "Pasta não encontrada nesse computador." ;;
      *'error(11'*|*'error(101)'*|*'could not resolve'*) erro "Computador não encontrado na rede." ;;
      *) erro "Não consegui abrir o destino." ;;
    esac
  fi
  { echo teste > "$ponto/.teste-crm" && rm "$ponto/.teste-crm"; } 2>/dev/null || erro "O destino abriu, mas não deixa gravar."
  umount "$ponto"
  trap - EXIT; rm -f "$antes" "$cred.antes"
  gravar "$ponto"
}

disco() {
  local fs opcoes=noauto,nofail
  fs=$(discos | awk -F'\t' -v u="$1" '$1 == u {print $2; exit}')
  [ -n "$fs" ] || erro "Disco não encontrado. Confira se ele está ligado."
  [ "$fs" = ext4 ] || opcoes+=,umask=077
  [ "$fs" != ntfs ] || fs=ntfs3
  trocar "UUID=$1 $ponto $fs $opcoes 0 0"
}

rede() { # pasta usuário; a senha vem na entrada
  local pasta senha
  pasta="//$(sed 's|\\|/|g; s|^/*||; s|/*$||' <<< "$1")"
  # Só o que cabe num endereço de pasta: nada que vire outra linha ou outra opção no fstab.
  [[ "$pasta" =~ ^//[A-Za-z0-9._-]+/[^/[:cntrl:]\"\#:*?\<\>\|]+(/[^/[:cntrl:]\"\#:*?\<\>\|]+)*$ && ! "$pasta/" =~ /\.\./ ]] || erro 'Endereço inválido. Use o formato \\192.168.1.10\Backup'
  IFS= read -r senha || true
  [[ -n "$2" && ! "$2$senha" =~ [[:cntrl:]] ]] || erro "Informe o usuário e a senha."
  command -v mount.cifs >/dev/null || { apt-get update -q && apt-get install -yq cifs-utils; } >&2 || erro "Não consegui instalar o acesso a pastas da rede."
  printf 'username=%s\npassword=%s\n' "$2" "$senha" > "$cred.novo"
  trocar "${pasta// /\\040} $ponto cifs credentials=$cred,uid=0,gid=0,file_mode=0600,dir_mode=0700,noauto,nofail 0 0"
}

desligar() { solto; limpar; rm -f "$cred"; gravar ''; }

case "${1:-}" in
  listar)
    # Primeira linha: o destino de agora, como está no fstab.
    printf 'atual\t%s\t%s\n' "$(awk -v p="$ponto" '$2 == p {print $1}' /etc/fstab)" "$(sed -n 's/^username=//p' "$cred" 2>/dev/null || true)"
    discos; exit ;;
  disco) disco "${2:?}"; exit ;;
  rede) rede "${2:?}" "${3:-}"; exit ;;
  desligar) desligar; exit ;;
  '') ;;
  *) erro "comando desconhecido: $1" ;;
esac

echo "Onde guardar a segunda cópia?"
echo "  1) Pasta compartilhada em outro computador"
echo "  2) HD externo ou pen drive neste servidor"
echo "  3) Desligar a segunda cópia"
read -rp "Número: " op
case "$op" in
  1)
    read -rp 'Endereço da pasta (ex.: \\192.168.1.10\Backup): ' pasta
    read -rp "Usuário do Windows: " usuario
    read -rsp "Senha: " senha; echo
    rede "$pasta" "$usuario" <<< "$senha" ;;
  2)
    mapfile -t lista < <(discos)
    [ "${#lista[@]}" -gt 0 ] || erro "nenhum disco externo livre. Conecte o HD e tente de novo."
    for i in "${!lista[@]}"; do IFS=$'\t' read -r _ fs nome tam rotulo <<< "${lista[$i]}"; echo "  $((i + 1))) $nome  $tam  $fs  $rotulo"; done
    read -rp "Número do disco: " n
    [[ "$n" =~ ^[0-9]+$ ]] && [ "$n" -ge 1 ] && [ "$n" -le "${#lista[@]}" ] || erro "número inválido."
    disco "${lista[$((n - 1))]%%$'\t'*}" ;;
  3) desligar; echo "Segunda cópia desligada."; exit 0 ;;
  *) erro "escolha 1, 2 ou 3." ;;
esac
echo "Destino pronto. Fazendo a primeira cópia..."
exec ./backup.sh
