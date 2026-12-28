#!/usr/bin/env bash
# Cadastra um atendente ou troca a senha de um que já existe. Uso: sudo ./atendente.sh
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")"
read -rp "Nome do atendente: " nome
read -rp "E-mail (é o login; não precisa receber mensagens): " email
read -rp "É administrador? [s/N] " adm
[ -n "$nome" ] && [[ "$email" == *@*.* ]] || { echo "ERRO: informe o nome e um e-mail válido." >&2; exit 1; }
senha="Crm-$(openssl rand -hex 5)"
docker compose exec -T -e NOME="$nome" -e EMAIL="$email" -e ADM="$adm" -e SENHA="$senha" rails bundle exec rails runner - 2>/dev/null <<'RUBY' | sed -n 's/^>> //p'
conta = Account.first or (puts '>> ERRO: crie antes a conta do administrador.'; exit 1)
u = User.from_email(ENV['EMAIL'].strip.downcase) || User.new(email: ENV['EMAIL'].strip.downcase)
novo = u.new_record?
u.assign_attributes(name: ENV['NOME'].strip, password: ENV['SENHA'], password_confirmation: ENV['SENHA'])
u.confirmed_at ||= Time.current
u.save!
papel = ENV['ADM'].to_s.downcase.start_with?('s') ? :administrator : :agent
v = AccountUser.find_or_initialize_by(account: conta, user: u)
v.role = papel if v.new_record? || papel == :administrator
v.save!
conta.inboxes.each { |c| InboxMember.find_or_create_by!(inbox: c, user: u) }
puts ">> #{novo ? 'Atendente cadastrado' : 'Senha trocada'}: #{u.name}"
RUBY
echo "E-mail: $email"
echo "Senha provisória: $senha"
echo "Peça para trocar a senha no primeiro acesso, clicando no usuário do CRM."
