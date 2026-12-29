# Primeiro acesso do Nacional CRM: cria a empresa e o administrador, uma única vez.
class Nacional::InicioController < ActionController::API
  def show = render(json: { pronto: User.exists? })

  def create
    pronto = false
    ActiveRecord::Base.transaction do
      # Dois pedidos ao mesmo tempo não criam dois administradores.
      ActiveRecord::Base.connection.execute('SELECT pg_advisory_xact_lock(74553)')
      if User.exists?
        pronto = true
      else
        conta = Account.first || Account.create!(name: NacionalCrm::EMPRESA, locale: 'pt_BR')
        u = User.new(name: params[:nome].to_s.strip, email: NacionalCrm.login!(params[:usuario]), password: params[:senha].to_s, password_confirmation: params[:senha].to_s)
        u.skip_confirmation!
        u.save!
        AccountUser.create!(account: conta, user: u, role: :administrator)
      end
    end
    return render(json: { error: 'O primeiro acesso já foi feito. Entre com seu usuário e senha.' }, status: :conflict) if pronto

    Redis::Alfred.delete(Redis::Alfred::CHATWOOT_INSTALLATION_ONBOARDING)
    render json: { pronto: true }
  rescue NacionalCrm::UsuarioInvalido => e
    render json: { error: e.message }, status: :unprocessable_entity
  rescue ActiveRecord::RecordInvalid => e
    render json: { error: NacionalCrm.erro(e.record) }, status: :unprocessable_entity
  end
end
