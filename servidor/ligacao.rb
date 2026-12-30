# Uma ligação do WhatsApp, do toque ao fim.
# direcao: recebida ou feita. situacao: tocando, em_curso ou fim.
# resultado, só no fim: atendida, celular (atendida no aparelho), perdida, recusada, sem_resposta (feita e não atendida) ou falhou.
class Nacional::Ligacao < ApplicationRecord
  self.table_name = 'nacional_ligacoes'

  TOQUE = 2.minutes      # o WhatsApp desiste antes disso
  SEM_SINAL = 3.minutes  # a tela de quem atende dá sinal a cada 20 segundos
  FORA = /\Aaccepted_elsewhere|\Aanswered_elsewhere/
  RECUSA = /reject|declin|busy/

  belongs_to :conta, class_name: 'Account'
  belongs_to :caixa, class_name: 'Inbox'
  belongs_to :conversa, class_name: 'Conversation', optional: true
  belongs_to :contato, class_name: 'Contact', optional: true
  belongs_to :atendente, class_name: 'User', optional: true

  scope :vivas, -> { where(situacao: %w[tocando em_curso]) }
  scope :pendentes, -> { where(resultado: 'perdida', resolvida_em: nil) }

  class << self
    def preparar
      return if @pronta

      connection.execute(<<~SQL.squish)
        CREATE TABLE IF NOT EXISTS nacional_ligacoes (
          id bigserial PRIMARY KEY, conta_id bigint NOT NULL, caixa_id bigint NOT NULL, conversa_id bigint, contato_id bigint,
          call_id text, direcao text NOT NULL, video boolean NOT NULL DEFAULT false, situacao text NOT NULL DEFAULT 'tocando', resultado text, motivo text,
          atendente_id bigint, sdp text, comando_id text, inicio timestamptz NOT NULL, atendida_em timestamptz, vista_em timestamptz, fim timestamptz,
          resolvida_em timestamptz, resolvida_por text, nota text, nota_por text)
      SQL
      connection.execute('CREATE UNIQUE INDEX IF NOT EXISTS nacional_ligacoes_chamada ON nacional_ligacoes (caixa_id, call_id)')
      connection.execute('CREATE INDEX IF NOT EXISTS nacional_ligacoes_conversa ON nacional_ligacoes (conversa_id) WHERE resolvida_em IS NULL')
      @pronta = true
    rescue ActiveRecord::StatementInvalid
      # Dois processos criando ao mesmo tempo: basta um conseguir.
      raise unless connection.table_exists?('nacional_ligacoes')
    end

    # Ligações cujo fim não chegou, por queda do conector ou do computador de quem atendia.
    def vencer
      where(situacao: 'tocando').where(inicio: ...TOQUE.ago).find_each { |l| l.encerrar('timeout') }
      where(situacao: 'em_curso').where('coalesce(vista_em, atendida_em) < ?', SEM_SINAL.ago).find_each do |l|
        l.mandar(comandos::CallTerminate.new(call_id: l.call_id))
        l.encerrar('sem_sinal')
      rescue Whatsapp::Session::Errors::Error
        l.encerrar('sem_sinal')
      end
    end

    # Responder o cliente resolve as perdidas dele.
    def respondida(mensagem)
      return unless mensagem.outgoing? && !mensagem.private? && mensagem.conversation_id

      feitas = pendentes.where(conversa_id: mensagem.conversation_id, fim: ..mensagem.created_at)
      return if feitas.update_all(resolvida_em: Time.current, resolvida_por: mensagem.sender.try(:name) || 'Celular').zero?

      avisar_contagem(mensagem.account_id)
    end

    def avisar_contagem(conta_id)
      ActionCable.server.broadcast("account_#{conta_id}", { event: 'ligacoes', data: { pendentes: where(conta_id: conta_id).pendentes.count } })
    end

    def comandos = Whatsapp::Session::Model::Commands
  end

  # Um só atendente fica com a ligação: o banco decide quem chegou primeiro.
  def pegar(usuario)
    agora = Time.current
    n = self.class.where(id: id, situacao: 'tocando', direcao: 'recebida').where.not(sdp: nil)
            .update_all(situacao: 'em_curso', atendente_id: usuario.id, atendida_em: agora, vista_em: agora)
    reload
    n == 1
  end

  # O conector não conseguiu atender: volta a tocar para todos, se o cliente ainda estiver esperando.
  def soltar
    n = self.class.where(id: id, situacao: 'em_curso', direcao: 'recebida').update_all(situacao: 'tocando', atendente_id: nil, atendida_em: nil, vista_em: nil, comando_id: nil)
    reload
    avisar if n == 1
  end

  def encerrar(motivo, por: nil)
    mudou = with_lock do
      next false if situacao == 'fim'

      update!(resultado: desfecho(motivo.to_s, por), situacao: 'fim', motivo: motivo, fim: Time.current, sdp: nil, atendente_id: atendente_id || por&.id)
      true
    end
    return false unless mudou

    depois
    avisar
    true
  end

  def depois
    return unless conversa

    case resultado
    when 'perdida' then esperar
    when 'atendida', 'celular' then resolver_anteriores
    end
    registrar_na_conversa
  end

  # O cliente volta para a fila, com o tempo contando desde a ligação.
  def esperar
    c = conversa.reload
    ultima = c.messages.where(message_type: %i[incoming outgoing template], private: false).order(:id).last
    esperando = c.waiting_since && !(ultima && !ultima.incoming? && ultima.created_at >= c.waiting_since)
    c.update!({ status: :open, waiting_since: esperando ? c.waiting_since : inicio })
  end

  def resolver_anteriores
    self.class.pendentes.where(conversa_id: conversa_id).update_all(resolvida_em: Time.current, resolvida_por: atendente&.name || 'Celular')
    conversa.reload.update!(waiting_since: nil) if conversa.waiting_since
  end

  def resolver(usuario, sim)
    return update!(resolvida_em: nil, resolvida_por: nil) unless sim

    update!(resolvida_em: Time.current, resolvida_por: usuario.name)
    # Se o cliente só esperava por causa desta ligação, a espera acaba junto.
    conversa.update!(waiting_since: nil) if conversa&.waiting_since && (conversa.waiting_since - inicio).abs < 2
  end

  def duracao = atendida_em && fim ? (fim - atendida_em).round : nil

  def texto
    tempo = duracao && format('%d:%02d', *duracao.divmod(60))
    quem = atendente&.name
    case resultado
    when 'atendida' then direcao == 'feita' ? "#{quem} ligou, #{tempo}" : "Ligação atendida por #{quem}, #{tempo}"
    when 'celular' then 'Ligação atendida no celular'
    when 'recusada' then direcao == 'feita' ? "#{quem} ligou, cliente recusou" : ['Ligação recusada', quem].compact.join(' por ')
    when 'sem_resposta' then "#{quem} ligou, sem resposta"
    when 'falhou' then "#{quem} tentou ligar"
    else video ? 'Ligação de vídeo perdida' : 'Ligação perdida'
    end
  end

  # Contato novo chega batizado com o próprio número, sem o "+".
  def nome
    n = contato&.name.presence
    n = nil if n && contato.phone_number && n == contato.phone_number.delete('+')
    n || contato&.phone_number || 'Número oculto'
  end

  def mandar(comando, **opcoes)
    Whatsapp::Connector::Client.new(caixa.channel.provider_config['session_id']).publish(comando, timeout: 15, **opcoes)
  end

  # A oferta de voz vai para todos enquanto toca. A resposta de uma ligação feita, só para quem ligou.
  def dados(usuario = nil)
    com_voz = situacao == 'tocando' ? direcao == 'recebida' : situacao == 'em_curso' && direcao == 'feita' && usuario && usuario.id == atendente_id
    { id: id, direcao: direcao, video: video, situacao: situacao, resultado: resultado, conversa: conversa&.display_id, contato: contato_id,
      nome: nome, telefone: contato&.phone_number, foto: contato&.avatar_url.presence,
      atendente: atendente_id, por: atendente&.name, responsavel: conversa&.assignee_id, inicio: inicio.to_i, atendida: atendida_em&.to_i, duracao: duracao,
      resolvida: resolvida_em.present?, resolvida_por: resolvida_por, nota: nota, nota_por: nota_por }.merge(com_voz ? { sdp: sdp } : {})
  end

  def avisar
    ActionCable.server.broadcast("account_#{conta_id}", { event: 'ligacao', data: dados.merge(pendentes: self.class.where(conta_id: conta_id).pendentes.count) })
    return unless situacao == 'em_curso' && direcao == 'feita' && atendente

    ActionCable.server.broadcast(atendente.pubsub_token, { event: 'ligacao', data: dados(atendente) })
  end

  private

  def desfecho(motivo, por)
    return 'celular' if motivo.match?(FORA)
    return 'atendida' if situacao == 'em_curso'
    return motivo == 'falhou' ? 'falhou' : motivo.match?(RECUSA) ? 'recusada' : 'sem_resposta' if direcao == 'feita'

    por || motivo.match?(RECUSA) ? 'recusada' : 'perdida'
  end

  def registrar_na_conversa
    chave = "call:#{call_id || id}"
    return if conversa.messages.exists?(source_id: chave)

    conversa.messages.create!(account_id: conta_id, inbox_id: caixa_id, message_type: :activity, source_id: chave, content: texto)
  end
end
