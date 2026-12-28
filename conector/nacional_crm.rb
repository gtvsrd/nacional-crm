# Nacional CRM: roda dentro do Sidekiq do Chatwoot (config/initializers).
# 1. Leva as etiquetas do WhatsApp, guardadas pelo conector, para as conversas.
# 2. Mantém as caixas do WhatsApp com as regras da empresa.
module NacionalCrm
  ESQUEMA = 'whatsapp_connector'.freeze
  INTERVALO = 4
  # Cores das etiquetas do WhatsApp Business, na ordem em que ele as numera.
  CORES = %w[#ff9485 #64c4ff #ffd429 #dfaef0 #99b6c1 #55ccb3 #ff9dff #d3a91d #6d7cce #d7e752
             #00d0e2 #ffc5c7 #93ceac #f74848 #00a0f2 #83e422 #ffaf04 #b5ebff #9ba6ff #9368cf].freeze

  module_function

  def ciclo
    Channel::Whatsapp.where(provider: 'native').find_each do |canal|
      next unless canal.inbox

      regras(canal.inbox)
      sid = canal.provider_config['session_id']
      etiquetas(canal.inbox, sid) if sid.present? && tabelas?
    end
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

Sidekiq.configure_server { |config| config.on(:startup) { NacionalCrm.vigiar } }
