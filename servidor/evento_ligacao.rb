# Avisos de ligação que chegam do conector. A base só registra que alguém ligou; aqui a ligação toca nos CRMs abertos.
class Nacional::EventoLigacao < Whatsapp::Session::Inbound::Handlers::Base
  TIPOS = %w[call.offer call.answered call.terminate command.failed].freeze
  ATRASO = 60 # segundos; mais velha que isso, a ligação já acabou e só entra no histórico

  def self.trata?(event)
    TIPOS.include?(event.type) && event.known? && (event.type != 'command.failed' || event.payload.command_type.to_s.start_with?('call.'))
  end

  def perform
    Nacional::Ligacao.preparar
    case event.type
    when 'call.offer' then tocar
    when 'call.answered' then atendida
    when 'call.terminate' then fim
    else falha
    end
  end

  private

  def tocar
    return :ignored if payload.from.blank? || payload.call_id.blank?

    inbound::Locks.with_chat_lock(inbox, payload.from.source_id) do
      next :duplicate if Nacional::Ligacao.exists?(caixa_id: inbox.id, call_id: payload.call_id)

      ci = inbound::ContactResolver.new(inbox: inbox, party: payload.from, overwrite: true).perform
      next :ignored if ci.nil? || Whatsapp::BlockedSender.silenced?(ci.contact, from_me: false)

      quando = payload.timestamp.present? ? Time.zone.at(payload.timestamp / 1000.0) : Time.current
      conversa = inbound::ConversationFinder.new(inbox: inbox, contact: ci.contact, contact_inbox: ci, occurred_at: quando).perform
      l = Nacional::Ligacao.create!(conta_id: account.id, caixa_id: inbox.id, conversa: conversa, contato: ci.contact, call_id: payload.call_id,
                                    direcao: 'recebida', video: payload.video || false, sdp: payload.sdp.presence, inicio: quando)
      quando < ATRASO.seconds.ago ? l.encerrar('atrasada') : l.avisar
      :handled
    end
  end

  # O cliente atendeu uma ligação feita pelo CRM.
  def atendida
    l = achar(esperar: true)
    return :ignored unless l

    agora = Time.current
    n = Nacional::Ligacao.where(id: l.id, situacao: 'tocando').update_all(situacao: 'em_curso', atendida_em: agora, vista_em: agora, sdp: payload.sdp)
    return :duplicate if n.zero?

    l.reload.avisar
    :handled
  end

  def fim
    l = achar(esperar: true)
    return :ignored unless l

    l.encerrar(payload.reason) ? :handled : :duplicate
  end

  # O comando de atender não deu certo; o cliente pode continuar chamando.
  def falha
    Rails.logger.warn("[NACIONAL CRM] #{payload.command_type} falhou: #{payload.error&.code}")
    return :ignored unless payload.command_type == 'call.accept'

    Nacional::Ligacao.find_by(comando_id: payload.command_id)&.soltar
    :handled
  end

  # Numa ligação feita, o aviso pode chegar antes de o número da chamada ser gravado.
  def achar(esperar: false)
    6.times do
      l = Nacional::Ligacao.find_by(caixa_id: inbox.id, call_id: payload.call_id)
      return l if l || !esperar || !Nacional::Ligacao.exists?(caixa_id: inbox.id, call_id: nil, situacao: 'tocando')

      sleep 0.4
    end
    nil
  end
end
