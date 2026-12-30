# Ligações: atender, recusar, ligar, encerrar e cuidar do histórico.
class Nacional::LigacoesController < Api::V1::Accounts::BaseController
  POR_PAGINA = 40
  FILTROS = { 'recebidas' => { direcao: 'recebida' }, 'feitas' => { direcao: 'feita' }, 'perdidas' => { resultado: 'perdida' } }.freeze

  before_action { Nacional::Ligacao.preparar }
  before_action :achar, except: %i[index ativas create]
  rescue_from(Whatsapp::Session::Errors::Error) { |e| falha(frase(e)) }

  def index
    lista = todas.where(situacao: 'fim').where(FILTROS.fetch(params[:filtro].to_s, {})).includes(:contato, :atendente, conversa: :assignee).order(id: :desc).limit(POR_PAGINA)
    lista = lista.where(conversa_id: Current.account.conversations.find_by!(display_id: params[:conversa]).id) if params[:conversa].present?
    lista = lista.where(id: ...params[:antes].to_i) if params[:antes].present?
    lista = lista.to_a
    render json: { payload: lista.map(&:dados), proxima: (lista.last.id if lista.size == POR_PAGINA), pendentes: todas.pendentes.count }
  end

  # Para quem abre ou recarrega o CRM no meio de uma ligação.
  def ativas
    render json: { payload: todas.vivas.order(:id).map { |l| l.dados(Current.user) }, pendentes: todas.pendentes.count }
  end

  def create
    conversa = Current.account.conversations.find_by!(display_id: params[:conversa])
    numero = conversa.contact.phone_number.to_s.delete('^0-9')
    return falha('Este contato não tem um número para ligar.') if numero.blank?
    return falha('Você já está em uma ligação.') if ocupado?

    l = Nacional::Ligacao.create!(conta_id: Current.account.id, caixa_id: conversa.inbox_id, conversa: conversa, contato: conversa.contact,
                                  direcao: 'feita', atendente_id: Current.user.id, inicio: Time.current)
    l.avisar
    ligar(l, numero)
  end

  def atender
    return falha('Você já está em uma ligação.') if ocupado?
    return falha('Não foi possível usar o microfone.') if params[:sdp].blank?
    return falha(@l.atendente ? "#{@l.atendente.name} já atendeu." : 'A ligação já terminou.', :conflict) unless @l.pegar(Current.user)

    begin
      @l.update!(comando_id: @l.mandar(comandos::CallAccept.new(call_id: @l.call_id, sdp: params[:sdp], stream: nil)))
    rescue Whatsapp::Session::Errors::Error
      @l.soltar
      raise
    end
    assumir
    @l.avisar
    render json: @l.dados(Current.user)
  end

  # Recusa para todos, inclusive no celular da empresa.
  def recusar
    return head(:no_content) unless @l.situacao == 'tocando' && @l.direcao == 'recebida'

    @l.mandar(comandos::CallReject.new(call_id: @l.call_id, from: Whatsapp::Session::Model::Address.for_contact(@l.contato)))
    @l.encerrar('reject', por: Current.user)
    head :no_content
  end

  def encerrar
    return falha('Esta ligação é de outro atendente.', :forbidden) unless @l.atendente_id == Current.user.id
    return head(:no_content) if @l.situacao == 'fim'

    @l.mandar(comandos::CallTerminate.new(call_id: @l.call_id)) if @l.call_id
    @l.encerrar('hangup')
    head :no_content
  end

  # A tela de quem está na ligação avisa que continua aberta.
  def sinal
    Nacional::Ligacao.where(id: @l.id, situacao: 'em_curso', atendente_id: Current.user.id).update_all(vista_em: Time.current)
    render json: { situacao: @l.situacao }
  end

  def update
    @l.update!(nota: params[:nota].to_s.strip.first(1000).presence, nota_por: params[:nota].to_s.strip.present? ? Current.user.name : nil) if params.key?(:nota)
    @l.resolver(Current.user, ActiveModel::Type::Boolean.new.cast(params[:resolvida])) if params.key?(:resolvida) && @l.resultado == 'perdida'
    @l.avisar
    render json: @l.dados
  end

  def destroy
    return falha('Só o administrador pode apagar.', :forbidden) unless Current.account_user.administrator?
    return falha('A ligação ainda não terminou.') unless @l.situacao == 'fim'

    @l.destroy!
    Nacional::Ligacao.avisar_contagem(Current.account.id)
    head :no_content
  end

  private

  def todas = Nacional::Ligacao.where(conta_id: Current.account.id)
  def achar = @l = todas.find(params[:id])
  def comandos = Whatsapp::Session::Model::Commands
  def ocupado? = todas.exists?(situacao: %w[tocando em_curso], atendente_id: Current.user.id)
  def falha(texto, estado = :unprocessable_entity) = render(json: { error: texto }, status: estado)

  # O WhatsApp responde com o número da chamada quando o telefone do cliente começa a tocar.
  def ligar(ligacao, numero)
    r = Whatsapp::Connector::Client.new(ligacao.caixa.channel.provider_config['session_id'])
                                   .call(comandos::CallStart.new(to: Whatsapp::Session::Model::Address.phone(numero), sdp: params[:sdp]), idempotency_key: SecureRandom.uuid)
    ligacao.update!(call_id: r['call_id'] || r[:call_id])
    # Quem ligou desistiu antes de tocar.
    ligacao.mandar(comandos::CallTerminate.new(call_id: ligacao.call_id)) if ligacao.reload.situacao == 'fim'
    render json: ligacao.dados(Current.user)
  rescue Whatsapp::Session::Errors::Error
    ligacao.encerrar('falhou')
    raise
  end

  # Atender um cliente sem responsável já assume a conversa.
  def assumir
    c = @l.conversa or return
    c.update!(status: :open) unless c.open?
    c.update!(assignee: Current.user) if c.assignee_id.nil?
    @l.resolver_anteriores
  end

  def frase(erro)
    case erro
    when Whatsapp::Session::Errors::NotSupported then 'As ligações estão desligadas neste servidor.'
    when Whatsapp::Session::Errors::ProviderUnavailable then 'O WhatsApp não está conectado.'
    else erro.message.to_s.match?(/not_on_whatsapp|recipient/i) ? 'Este número não tem WhatsApp.' : 'O WhatsApp não aceitou a ligação.'
    end
  end
end
