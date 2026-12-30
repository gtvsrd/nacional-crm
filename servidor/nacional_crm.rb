# Nacional CRM: ajustes do servidor (config/initializers).
# 0. Uma empresa só, login por nome de usuário e as rotas próprias da nossa tela.
# No Sidekiq, a cada poucos segundos:
# 1. Leva as etiquetas do WhatsApp, guardadas pelo conector, para as conversas.
# 2. Mantém as caixas do WhatsApp com as regras da empresa.
module NacionalCrm
  EMPRESA = 'Nacional Motos'.freeze
  # O servidor exige um e-mail em cada usuário. O nome de usuário vira um endereço interno, que não existe fora daqui.
  DOMINIO = '@nacional.local'.freeze
  UsuarioInvalido = Class.new(StandardError)

  module Agenda
    def perform
      return super unless event.type == 'contact.updated' && event.known?
      return :ignored if converted? || repointed? || !allowed_while_disowned?('Agenda')

      Nacional::Contato.receber(channel.account, event.payload.contacts)
      :handled
    end
  end

  module Ligacoes
    def perform
      return super unless Nacional::EventoLigacao.trata?(event)
      return :ignored if converted? || repointed? || !allowed_while_disowned?('Ligacoes')

      Nacional::EventoLigacao.new(channel: channel, event: event, instance: instance).perform
    end
  end

  # Pede ao conector que traga a voz das ligações. Sem isso, elas tocam só no celular.
  module ComVoz
    def connect(comando) = super(comando.with(calls: { answer: true }))
  end
  ESQUEMA = 'whatsapp_connector'.freeze
  INTERVALO = 4
  # Cores das etiquetas do WhatsApp Business, na ordem em que ele as numera.
  CORES = %w[#ff9485 #64c4ff #ffd429 #dfaef0 #99b6c1 #55ccb3 #ff9dff #d3a91d #6d7cce #d7e752
             #00d0e2 #ffc5c7 #93ceac #f74848 #00a0f2 #83e422 #ffaf04 #b5ebff #9ba6ff #9368cf].freeze

  module_function

  def login!(nome)
    nome = nome.to_s.strip.downcase
    return nome + DOMINIO if nome.match?(/\A[a-z0-9][a-z0-9._-]{1,29}\z/)

    raise UsuarioInvalido, 'O usuário precisa ter de 2 a 30 letras ou números, sem espaços nem acentos.'
  end

  def nomear(pessoa)
    r = Nacional::Contato.achar(pessoa.account, telefone: pessoa.phone_number, lid: pessoa.identifier.to_s[/\A(\d+)@lid\z/, 1])
    pessoa.update!(name: r.nome) if r&.nome.present? && pessoa.name != r.nome
  rescue ActiveRecord::ActiveRecordError => e
    Rails.logger.warn("[NACIONAL CRM] nome da agenda não aplicado: #{e.class}")
  end

  def usuario(pessoa) = pessoa.email.delete_suffix(DOMINIO)

  # Seis números, fáceis de ditar. O servidor bloqueia quem erra várias vezes seguidas.
  def senha_provisoria = format('%06d', SecureRandom.random_number(1_000_000))

  def erro(registro)
    return 'A senha precisa ter pelo menos 6 caracteres.' if registro.errors.include?(:password)
    return 'Informe o nome.' if registro.errors.include?(:name)

    registro.errors.full_messages.first
  end

  def ciclo
    Channel::Whatsapp.where(provider: 'native').find_each do |canal|
      next unless canal.inbox

      regras(canal.inbox)
      sid = canal.provider_config['session_id']
      etiquetas(canal.inbox, sid) if sid.present? && tabelas?
      pedir_voz(canal, sid) if sid.present?
    end
    Nacional::Ligacao.preparar
    Nacional::Ligacao.vencer
  end

  # Um número conectado antes das ligações existirem precisa pedir a voz uma vez.
  def pedir_voz(canal, sid)
    chave = "NACIONAL_VOZ::#{sid}"
    return if canal.provider_connection.to_h['connection'] != 'open' || Redis::Alfred.get(chave)

    canal.provider_service.reassert_desired_state
    Redis::Alfred.set(chave, '1')
  rescue Whatsapp::Session::Errors::Error => e
    Rails.logger.warn("[NACIONAL CRM] voz ainda não pedida: #{e.message}")
  end

  # Todos atendem o número da empresa, o atendente assume a conversa e o histórico do cliente fica num lugar só.
  def regras(caixa)
    faltam = caixa.account.account_users.pluck(:user_id) - caixa.inbox_members.pluck(:user_id)
    faltam.each { |id| caixa.inbox_members.create!(user_id: id) }
    return if !caixa.enable_auto_assignment && caixa.lock_to_single_conversation

    caixa.update!(enable_auto_assignment: false, lock_to_single_conversation: true)
  end

  def banco = ActiveRecord::Base.connection

  def tabelas?
    @tabelas ||= banco.select_value("SELECT to_regclass('#{ESQUEMA}.crm_etiqueta_conversa')").present?
  end

  def ler(sql, *valores) = banco.select_all(ActiveRecord::Base.sanitize_sql([sql, *valores])).to_a

  # Só trabalha quando algo mudou: etiqueta, marcação ou conversa nova.
  def etiquetas(caixa, sid)
    marca = ler("SELECT (SELECT coalesce(sum(mudou), 0) + count(*) FROM #{ESQUEMA}.crm_etiqueta WHERE sid = :s) AS a,
                        (SELECT coalesce(sum(mudou), 0) + count(*) FROM #{ESQUEMA}.crm_etiqueta_conversa WHERE sid = :s) AS b,
                        (SELECT coalesce(max(id), 0) FROM conversations WHERE inbox_id = :c) AS c", { s: sid, c: caixa.id }).first
    @vistas ||= {}
    return if @vistas[sid] == marca

    titulos, antigos = catalogo(caixa.account, sid)
    marcar(caixa, sid, titulos, antigos)
    @vistas[sid] = marca
  end

  # O Chatwoot só aceita título em minúsculas e sem espaços; o nome original vai na descrição.
  def titulo(nome, id)
    t = nome.downcase.gsub(/[^\p{L}\p{N}_-]+/, '-').gsub(/\A[-_]+|[-_]+\z/, '')
    t.length < 2 ? "etiqueta-#{id}" : t
  end

  def catalogo(conta, sid)
    vivos = {}
    antigos = []
    linhas = ler("SELECT * FROM #{ESQUEMA}.crm_etiqueta WHERE sid = ? ORDER BY apagada DESC, etiqueta", sid)
    linhas.each do |l|
      id, nome, atual = l.values_at('etiqueta', 'nome', 'titulo')
      if l['apagada'].to_i == 1 || nome.blank?
        next if atual.blank?

        antigos << atual
        conta.labels.find_by(title: atual)&.destroy! if linhas.none? { |o| o != l && o['titulo'] == atual && o['apagada'].to_i.zero? }
        gravar_titulo(sid, id, '')
        next
      end
      novo = titulo(nome, id)
      novo = "#{novo}-#{id}" if vivos.value?(novo)
      antigos << atual if atual.present? && atual != novo
      rotulo = conta.labels.find_by(title: novo) || conta.labels.find_by(title: atual.presence) || conta.labels.new
      rotulo.assign_attributes(title: novo, description: nome, color: CORES[l['cor'].to_i % CORES.size], show_on_sidebar: true)
      rotulo.save! if rotulo.changed?
      gravar_titulo(sid, id, novo) if atual != novo
      vivos[id] = novo
    end
    [vivos, antigos]
  end

  def gravar_titulo(sid, id, valor)
    banco.execute(ActiveRecord::Base.sanitize_sql(["UPDATE #{ESQUEMA}.crm_etiqueta SET titulo = ? WHERE sid = ? AND etiqueta = ?", valor, sid, id]))
  end

  def marcar(caixa, sid, titulos, antigos)
    por_chave = {}
    caixa.contact_inboxes.joins(:contact).pluck(:source_id, 'contacts.phone_number', :contact_id).each do |origem, tel, contato|
      [origem, tel.to_s.delete('+')].compact_blank.each { |k| por_chave[k] ||= contato }
    end
    desejadas = Hash.new { |h, k| h[k] = [] }
    ler("SELECT etiqueta, conversa FROM #{ESQUEMA}.crm_etiqueta_conversa WHERE sid = ? AND marcada = 1", sid).each do |l|
      numero = l['conversa'].split('@').first
      # No Brasil, o mesmo número pode aparecer com ou sem o nono dígito.
      contato = [numero, *Whatsapp::Session::PhoneMatch.variants(numero)].filter_map { |n| por_chave[n] }.first
      desejadas[contato] |= [titulos[l['etiqueta']]].compact if contato
    end
    nossas = titulos.values | antigos
    caixa.conversations.where(contact_id: desejadas.keys).or(caixa.conversations.where(id: ja_marcadas(caixa, nossas))).find_each do |c|
      atuais = c.label_list.to_a
      novas = (atuais - nossas) | desejadas.fetch(c.contact_id, [])
      next if novas.sort == atuais.sort

      # A troca vem do celular: não precisa de um aviso dentro da conversa.
      c.define_singleton_method(:create_label_change) { |*| nil }
      c.update_labels(novas)
    end
  end

  def ja_marcadas(caixa, nossas)
    return [] if nossas.empty?

    caixa.conversations.where.not(cached_label_list: [nil, '']).tagged_with(nossas, any: true).map(&:id)
  end

  def vigiar
    Thread.new do
      loop do
        begin
          Rails.application.executor.wrap { ciclo }
        rescue StandardError => e
          Rails.logger.error("[NACIONAL CRM] #{e.class}: #{e.message}")
        end
        sleep INTERVALO
      end
    end
  end
end

# Os avisos gravados em segundo plano também saem em português.
Rails.application.config.after_initialize { I18n.default_locale = :pt_BR }

# Senha simples: basta ter 6 caracteres, de qualquer tipo.
Devise.setup do |config|
  config.password_length = 6..128
  config.password_required_uppercase_count = 0
  config.password_required_lowercase_count = 0
  config.password_required_number_count = 0
  config.password_required_special_character_count = 0
end

# A base só esconde do registro os campos em inglês.
Rails.application.config.filter_parameters += [:senha]

Rails.application.config.to_prepare do
  # A base descarta a agenda do celular; aqui ela é guardada.
  Whatsapp::Session::Inbound::Dispatcher.prepend(NacionalCrm::Agenda)
  Whatsapp::Session::Inbound::Dispatcher.prepend(NacionalCrm::Ligacoes)
  Whatsapp::Session::Backends::Connector::Backend.prepend(NacionalCrm::ComVoz)
  Message.after_create_commit { (Nacional::Ligacao.preparar; Nacional::Ligacao.respondida(self)) if outgoing? && !private? }
  Conversation.after_update_commit { (Nacional::Ligacao.preparar; Nacional::Ligacao.encerrada(self)) if saved_change_to_status? && resolved? }
  # Quem chega depois da agenda já entra com o nome salvo.
  Contact.after_save_commit { NacionalCrm.nomear(self) if saved_change_to_phone_number? || saved_change_to_identifier? }
  NacionalCrm.const_set(:SalvarContato, Class.new(Data.define(:party, :name)) do
    include Whatsapp::Session::Model::Serializable
    wire_type 'contact.save'
    coerce party: Whatsapp::Session::Model::Address
  end) unless NacionalCrm.const_defined?(:SalvarContato, false)
  User.class_eval { def validate_unknown(_) = nil } # aceita espaço e acento na senha
  Account.validate(on: :create) { errors.add(:base, 'O Nacional CRM atende uma empresa só.') if Account.exists? }
end

Rails.application.routes.prepend do
  get 'nacional/inicio', to: 'nacional/inicio#show'
  post 'nacional/inicio', to: 'nacional/inicio#create'
  scope 'api/v1/accounts/:account_id', defaults: { format: 'json' } do
    get 'agenda', to: 'nacional/contatos#index'
    get 'agenda/origem', to: 'nacional/contatos#origem'
    get 'agenda/backup', to: 'nacional/contatos#backup'
    get 'agenda/historico', to: 'nacional/contatos#historico'
    post 'agenda', to: 'nacional/contatos#create'
    delete 'agenda', to: 'nacional/contatos#destroy'
    get 'copia', to: 'nacional/copias#show'
    post 'copia', to: 'nacional/copias#create'
    get 'copia/:id', to: 'nacional/copias#pedido'
    post 'agenda/importar', to: 'nacional/contatos#importar'
    get 'midias', to: 'nacional/midias#index'
    get 'ligacoes', to: 'nacional/ligacoes#index'
    get 'ligacoes/ativas', to: 'nacional/ligacoes#ativas'
    post 'ligacoes', to: 'nacional/ligacoes#create'
    %w[atender recusar encerrar sinal].each { |a| post "ligacoes/:id/#{a}", to: "nacional/ligacoes##{a}" }
    delete 'ligacoes/:id', to: 'nacional/ligacoes#destroy'
    post 'atendentes', to: 'nacional/atendentes#create'
    put 'atendentes/:id', to: 'nacional/atendentes#update'
    delete 'atendentes/:id', to: 'nacional/atendentes#destroy'
  end
end

Sidekiq.configure_server { |config| config.on(:startup) { NacionalCrm.vigiar } }
