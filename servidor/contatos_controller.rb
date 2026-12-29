# Gerenciador de contatos: lista, origem de cada um, cadastro no CRM e no celular, histórico, importação e backup.
class Nacional::ContatosController < Api::V1::Accounts::BaseController
  POR_PAGINA = 50
  ONDE = { 'celular' => 'no_celular', 'crm' => 'NOT no_celular AND (nome_crm IS NOT NULL OR nome_celular IS NOT NULL)', 'nao' => 'NOT no_celular AND nome_crm IS NULL AND nome_celular IS NULL' }.freeze
  COM = 'áàâãäéèêëíìîïóòôõöúùûüçñ'.freeze
  SEM = 'aaaaaeeeeiiiiooooouuuucn'.freeze

  # A lista inteira de clientes só sai ou entra pelas mãos do administrador.
  before_action :so_administrador, only: %i[backup importar destroy]
  before_action { Nacional::Contato.preparar }

  def index
    q = params[:q].to_s.strip.downcase
    numero = q.gsub(/\D/, '')
    # A busca pode vir com o nono dígito, com ou sem DDD; a chave não tem.
    numeros = [numero, numero.sub(/\A9(?=\d{4})/, ''), numero.sub(/\A((?:55)?\d{2})9(?=\d{4})/, '\1')].uniq
    cond = []
    if q.present?
      cond << "(translate(lower(nome), '#{COM}', '#{SEM}') LIKE translate(:q, '#{COM}', '#{SEM}')#{' OR chave LIKE ANY (ARRAY[:n])' if numero.size > 2})"
    end
    vars = { conta: Current.account.id, q: "%#{ActiveRecord::Base.sanitize_sql_like(q)}%", n: numeros.map { |x| "%#{x}%" }, pula: POR_PAGINA * [params[:pagina].to_i - 1, 0].max }
    onde = cond.any? ? "WHERE #{cond.join(' AND ')}" : ''
    totais = linhas("SELECT count(*) AS todos, #{ONDE.map { |k, v| "count(*) FILTER (WHERE #{v}) AS #{k}" }.join(', ')} FROM t #{onde}", vars).first
    cond << "(#{ONDE[params[:onde]]})" if ONDE.key?(params[:onde])
    onde = cond.any? ? "WHERE #{cond.join(' AND ')}" : ''
    r = linhas("SELECT * FROM t #{onde} ORDER BY nome ~ '^[+0-9]', translate(lower(nome), '#{COM}', '#{SEM}'), chave LIMIT #{POR_PAGINA + 1} OFFSET :pula", vars)
    pagina = r.first(POR_PAGINA)
    conversas = Conversation.where(account_id: Current.account.id, contact_id: pagina.filter_map { |x| x['contato_id'] }).order(:last_activity_at).pluck(:contact_id, :display_id).to_h
    render json: { payload: pagina.map { |x| item(x).merge(conversa: conversas[x['contato_id']]) }, totais: totais, mais: r.size > POR_PAGINA }
  end

  # Onde o contato da conversa está gravado.
  def origem
    p = Current.account.contacts.find(params[:contato])
    r = Nacional::Contato.achar(Current.account, telefone: p.phone_number, lid: p.identifier.to_s[/\A(\d+)@lid\z/, 1])
    render json: item((r&.attributes || {}).merge('nome' => p.name, 'telefone' => p.phone_number.presence || r&.telefone, 'contato_id' => p.id))
  end

  def create
    nome = params[:nome].to_s.squish
    numero = params[:telefone].to_s.gsub(/\D/, '')
    return falha('Informe o nome.') if nome.blank?
    return falha('Informe o número com DDD.') unless numero.match?(/\A\d{12,15}\z/)

    r = gravar(numero, nome)
    r.nomear
    aviso = no_celular(r, nome) if params[:celular] == true
    render json: item(r.reload.attributes.merge('nome' => r.nome)).merge(aviso: aviso)
  end

  # Nomes de um arquivo .vcf. Quem já tem nome salvo fica como está.
  def importar
    novos = params.permit(contatos: %i[nome telefone])[:contatos].to_a.first(500).count do |c|
      nome = c[:nome].to_s.squish
      numero = c[:telefone].to_s.gsub(/\D/, '')
      next if nome.blank? || !numero.match?(/\A\d{12,15}\z/) || Nacional::Contato.achar(Current.account, telefone: numero)&.nome.present?

      gravar(numero, nome).nomear
      true
    end
    anotar('importou', novos) if novos.positive?
    render json: { novos: novos }
  end

  def backup
    r = linhas('SELECT nome, telefone FROM t WHERE telefone IS NOT NULL AND (nome_crm IS NOT NULL OR nome_celular IS NOT NULL) ORDER BY nome', conta: Current.account.id)
    anotar('backup', r.size)
    render json: { payload: r }
  end

  # Sai do CRM. As conversas ficam, e o celular não muda.
  def destroy
    r = Nacional::Contato.achar(Current.account, telefone: params[:telefone])
    return falha('Este contato não está salvo no CRM.') unless r&.do_crm?

    ActiveRecord::Base.transaction do
      antes = r.nome
      r.apagar
      r.registrar('apagou', antes, r.nome, Current.user.name)
    end
    head :no_content
  end

  # De um contato, para todos; de tudo, só para o administrador.
  def historico
    lista = Nacional::Registro.where(conta_id: Current.account.id).order(id: :desc).limit(POR_PAGINA)
    if params[:telefone].present?
      r = Nacional::Contato.achar(Current.account, telefone: params[:telefone])
      return render(json: { payload: [] }) unless r

      lista = lista.where(registro_id: r.id)
    elsif !Current.account_user.administrator?
      return so_administrador
    end
    lista = lista.where(id: ...params[:antes].to_i) if params[:antes].present?
    lista = lista.to_a
    telefones = Nacional::Contato.where(id: lista.filter_map(&:registro_id)).pluck(:id, :telefone).to_h
    render json: { payload: lista.map { |x| { id: x.id, acao: x.acao, de: x.de, para: x.para, por: x.por, em: x.em.to_i, telefone: telefones[x.registro_id]&.then { |t| "+#{t.delete('+')}" } } },
                   proxima: (lista.last.id if lista.size == POR_PAGINA) }
  end

  private

  def so_administrador
    render json: { error: 'Só o administrador pode fazer isto.' }, status: :forbidden unless Current.account_user.administrator?
  end

  def anotar(acao, quantos)
    Nacional::Registro.create!(conta_id: Current.account.id, acao: acao, para: quantos.to_s, por: Current.user.name)
  end

  def gravar(numero, nome)
    r = Nacional::Contato.achar(Current.account, telefone: numero) || Nacional::Contato.new(conta_id: Current.account.id)
    r.chave ||= Nacional::Contato.chave(numero)
    r.telefone ||= numero
    antes = r.nome
    ActiveRecord::Base.transaction do
      r.update!(nome_crm: nome, crm_por: Current.user.name, crm_em: Time.current)
      # A importação tem um registro só, com a quantidade.
      r.registrar('salvou', antes, nome, Current.user.name) if antes != nome && action_name == 'create'
    end
    r
  end

  # Devolve o motivo quando não deu para gravar no celular; no CRM já está salvo.
  def no_celular(reg, nome)
    canal = Current.account.inboxes.where(channel_type: 'Channel::Whatsapp').map(&:channel).find { |c| c.provider == 'native' }
    return 'O WhatsApp está desconectado.' unless canal && canal.provider_connection['connection'] == 'open'

    achado = canal.on_whatsapp("+#{reg.telefone}").to_h.with_indifferent_access
    return 'Esse número não tem WhatsApp, e o celular só recebe pelo CRM quem tem.' if achado[:exists] == false

    numero = achado[:jid].to_s[/\A(\d+)(?::\d+)?@s\.whatsapp\.net\z/, 1] || reg.telefone
    Whatsapp::Connector::Client.new(canal.provider_config['session_id']).call(NacionalCrm::SalvarContato.new(party: Whatsapp::Session::Model::Address.phone(numero), name: nome), timeout: 12)
    reg.update!(nome_celular: nome, no_celular: true, celular_em: Time.current)
    nil
  rescue Whatsapp::Session::Errors::Error => e
    Rails.logger.warn("[NACIONAL CRM] contato não gravado no celular: #{e.class} #{e.message}")
    'O WhatsApp não confirmou a gravação no celular. Tente de novo.'
  end

  def item(linha)
    linha.slice('nome', 'contato_id', 'nome_celular', 'no_celular', 'nome_crm', 'crm_por').merge(
      telefone: linha['telefone'].presence && "+#{linha['telefone'].delete('+')}", celular_em: linha['celular_em']&.to_i, crm_em: linha['crm_em']&.to_i
    )
  end

  def linhas(sql, vars) = ActiveRecord::Base.connection.select_all(ActiveRecord::Base.sanitize_sql([TABELA + sql, vars])).to_a

  # Quem já conversou com a empresa, mais quem só está na agenda.
  TABELA = <<~SQL.freeze
    WITH k AS MATERIALIZED (
      SELECT id, name, phone_number, identifier, #{Nacional::Contato::CHAVE_SQL} AS chave FROM contacts
      WHERE account_id = :conta AND group_type = 0 AND (phone_number <> '' OR identifier LIKE '%@lid')),
    n AS MATERIALIZED (SELECT * FROM nacional_contatos WHERE conta_id = :conta),
    t AS (
      SELECT k.id AS contato_id, k.name AS nome, COALESCE(k.chave, a.chave, b.chave) AS chave, COALESCE(NULLIF(k.phone_number, ''), a.telefone, b.telefone) AS telefone,
        COALESCE(a.nome_celular, b.nome_celular) AS nome_celular, COALESCE(a.no_celular, b.no_celular, false) AS no_celular, COALESCE(a.celular_em, b.celular_em) AS celular_em,
        COALESCE(a.nome_crm, b.nome_crm) AS nome_crm, COALESCE(a.crm_por, b.crm_por) AS crm_por, COALESCE(a.crm_em, b.crm_em) AS crm_em
      FROM k LEFT JOIN n a ON a.chave = k.chave LEFT JOIN (SELECT DISTINCT ON (lid) * FROM n WHERE lid IS NOT NULL) b ON b.lid || '@lid' = k.identifier
      UNION ALL
      SELECT NULL, CASE WHEN no_celular AND (nome_crm IS NULL OR celular_em >= crm_em) THEN nome_celular ELSE COALESCE(nome_crm, nome_celular) END, chave, telefone,
        nome_celular, no_celular, celular_em, nome_crm, crm_por, crm_em
      FROM n WHERE (no_celular OR nome_crm IS NOT NULL OR nome_celular IS NOT NULL) AND NOT EXISTS (SELECT 1 FROM k WHERE k.chave = n.chave) AND NOT EXISTS (SELECT 1 FROM k WHERE k.identifier = n.lid || '@lid'))
  SQL

  def falha(texto) = render(json: { error: texto }, status: :unprocessable_entity)
end
