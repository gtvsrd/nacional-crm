# Cadastro dos atendentes pelo administrador, com nome de usuário e sem e-mail.
class Nacional::AtendentesController < Api::V1::Accounts::BaseController
  before_action :so_administrador
  before_action :achar, except: :create

  def create
    login = NacionalCrm.login!(params[:usuario])
    u = User.find_by(email: login) || User.new(email: login)
    return falha('Já existe um atendente com esse usuário.') if u.persisted? && u.account_users.exists?

    u.name = params[:nome].to_s.strip
    u.skip_confirmation! unless u.confirmed?
    senha = nil
    ActiveRecord::Base.transaction do
      senha = trocar_senha(u)
      AccountUser.create!(account: Current.account, user: u, inviter: Current.user, role: params[:admin] == true ? :administrator : :agent)
      Current.account.inboxes.find_each { |c| InboxMember.find_or_create_by!(inbox: c, user: u) }
    end
    render json: { id: u.id, usuario: NacionalCrm.usuario(u), senha: senha }
  rescue NacionalCrm::UsuarioInvalido => e
    falha(e.message)
  rescue ActiveRecord::RecordInvalid => e
    falha(NacionalCrm.erro(e.record))
  end

  # Senha provisória nova, para quem esqueceu a sua. Sai de todos os computadores.
  def update
    render json: { id: @u.id, usuario: NacionalCrm.usuario(@u), senha: trocar_senha(@u) }
  end

  # O usuário perde o acesso, mas continua guardado: as mensagens antigas seguem com o nome dele.
  def destroy
    return falha('Você não pode remover o próprio usuário.') if @u.id == Current.user.id

    # Uma por uma e antes da remoção, para as telas abertas receberem a mudança na hora.
    Current.account.conversations.where(assignee_id: @u.id).find_each { |c| c.update!(assignee: nil) }
    ActiveRecord::Base.transaction do
      @u.account_users.find_by!(account: Current.account).destroy!
      trocar_senha(@u)
    end
    head :ok
  end

  private

  def trocar_senha(usuario)
    senha = "Crm-#{SecureRandom.random_number(10)}#{SecureRandom.hex(4)}"
    usuario.tokens = {}
    usuario.update!(password: senha, password_confirmation: senha)
    senha
  end

  def achar = @u = Current.account.users.find(params[:id])
  def falha(texto) = render(json: { error: texto }, status: :unprocessable_entity)

  def so_administrador
    render(json: { error: 'Só o administrador pode fazer isso.' }, status: :forbidden) unless Current.account_user&.administrator?
  end
end
