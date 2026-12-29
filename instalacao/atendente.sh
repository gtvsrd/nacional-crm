#!/usr/bin/env bash
# Cadastra um atendente ou troca a senha de um que já existe. Uso: sudo ./atendente.sh
# No dia a dia, use as Configurações do CRM. Este serve para quando o administrador esquece a própria senha.
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")"
read -rp "Nome do atendente: " nome
read -rp "Usuário: " usuario
read -rp "É administrador? [s/N] " adm
[ -n "$nome" ] && [[ "$usuario" =~ ^[A-Za-z0-9][A-Za-z0-9._-]{1,29}$ ]] || { echo "ERRO: informe o nome e um usuário sem espaços nem acentos." >&2; exit 1; }
senha=$(printf '%06d' $((0x$(openssl rand -hex 4) % 1000000)))
docker compose exec -T -e NOME="$nome" -e USUARIO="$usuario" -e ADM="$adm" -e SENHA="$senha" rails bundle exec rails runner - 2>/dev/null <<'RUBY' | sed -n 's/^>> //p'
conta = Account.first or (puts '>> ERRO: crie antes a conta do administrador.'; exit 1)
login = NacionalCrm.login!(ENV['USUARIO'])
u = User.from_email(login) || User.new(email: login)
novo = u.new_record?
u.assign_attributes(name: ENV['NOME'].strip, password: ENV['SENHA'], password_confirmation: ENV['SENHA'])
u.tokens = {}
u.confirmed_at ||= Time.current
u.save!
papel = ENV['ADM'].to_s.downcase.start_with?('s') ? :administrator : :agent
v = AccountUser.find_or_initialize_by(account: conta, user: u)
v.role = papel if v.new_record? || papel == :administrator
v.save!
conta.inboxes.each { |c| InboxMember.find_or_create_by!(inbox: c, user: u) }
puts ">> #{novo ? 'Atendente cadastrado' : 'Senha trocada'}: #{u.name}"
RUBY
echo "Usuário: ${usuario,,}"
echo "Senha provisória: $senha"
echo "Peça para trocar a senha no primeiro acesso, clicando no usuário do CRM."
