#!/usr/bin/env bash
# Escolhe onde guardar a segunda cópia do backup diário. Uso: sudo ./copia.sh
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

echo "Onde guardar a segunda cópia?"
echo "  1) Pasta compartilhada em outro computador"
echo "  2) HD externo ou pen drive neste servidor"
echo "  3) Desligar a segunda cópia"
read -rp "Número: " op

case "$op" in
  1)
    read -rp "Endereço da pasta (ex.: \\\\192.168.1.10\\Backup): " pasta
    pasta=${pasta//\\//}; pasta="//$(sed 's|^/*||; s|/*$||' <<< "$pasta")"
    [[ "$pasta" =~ ^//[^/]+/.+ ]] || erro "o endereço precisa ter o computador e a pasta."
    read -rp "Usuário do Windows: " usuario
    read -rsp "Senha: " senha; echo
    command -v mount.cifs >/dev/null || { apt-get update -q && apt-get install -yq cifs-utils; }
    novo="$cred.novo"; printf 'username=%s\npassword=%s\n' "$usuario" "$senha" > "$novo"
    linha="${pasta// /\\040} $ponto cifs credentials=$cred,uid=0,gid=0,file_mode=0600,dir_mode=0700,noauto,nofail 0 0" ;;
  2)
    # Lê direto do disco, sem depender do que o sistema já catalogou. Discos em uso ficam de fora.
    discos=()
    while read -r nome tam; do
      fs=$(blkid -p -s TYPE -o value "$nome" 2>/dev/null) || continue
      uuid=$(blkid -p -s UUID -o value "$nome" 2>/dev/null) || continue
      [[ "$fs" =~ ^(vfat|exfat|ntfs|ext4)$ ]] && [ -n "$uuid" ] || continue
      alvo=$(findmnt -nro TARGET -S "$nome" | head -1 || true)
      [ -z "$alvo" ] || [ "$alvo" = "$ponto" ] || continue
      discos+=("$uuid $fs $nome $tam")
    done < <(lsblk -lnpo NAME,SIZE)
    [ "${#discos[@]}" -gt 0 ] || erro "nenhum disco externo livre. Conecte o HD e tente de novo."
    for i in "${!discos[@]}"; do read -r _ fs nome tam <<< "${discos[$i]}"; echo "  $((i + 1))) $nome  $tam  $fs"; done
    read -rp "Número do disco: " n
    [[ "$n" =~ ^[0-9]+$ ]] && [ "$n" -ge 1 ] && [ "$n" -le "${#discos[@]}" ] || erro "número inválido."
    read -r uuid fs _ <<< "${discos[$((n - 1))]}"
    [ "$fs" != vfat ] || echo "AVISO: este disco é FAT32 e não aceita arquivos com mais de 4 GB."
    opcoes=noauto,nofail; [ "$fs" = ext4 ] || opcoes+=,umask=077
    [ "$fs" != ntfs ] || fs=ntfs3
    linha="UUID=$uuid $ponto $fs $opcoes 0 0" ;;
  3) mountpoint -q "$ponto" && umount "$ponto"; limpar; rm -f "$cred"; gravar ''; echo "Segunda cópia desligada."; exit 0 ;;
  *) erro "escolha 1, 2 ou 3." ;;
esac

# Se o destino novo não funcionar, tudo volta a ser como era.
antes=$(mktemp); cat /etc/fstab > "$antes"; [ ! -f "$cred" ] || cp "$cred" "$cred.antes"
voltar() {
  mountpoint -q "$ponto" && umount "$ponto" || true
  cat "$antes" > /etc/fstab; rm -f "$antes" "$cred" "$cred.novo"; [ ! -f "$cred.antes" ] || mv "$cred.antes" "$cred"
}
trap voltar EXIT
mountpoint -q "$ponto" && umount "$ponto"
rm -f "$cred"; [ ! -f "$cred.novo" ] || mv "$cred.novo" "$cred"
mkdir -p "$ponto"; limpar; echo "$linha" >> /etc/fstab
mount "$ponto" || erro "não consegui abrir o destino. Confira o endereço, o usuário e a senha."
{ echo teste > "$ponto/.teste-crm" && rm "$ponto/.teste-crm"; } || erro "o destino abriu, mas não deixa gravar."
umount "$ponto"
trap - EXIT; rm -f "$antes" "$cred.antes"
gravar "$ponto"
echo "Destino pronto. Fazendo a primeira cópia..."
exec ./backup.sh
