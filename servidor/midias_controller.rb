# Fotos, vídeos, documentos e áudios de todas as conversas, do mais novo para o mais antigo.
class Nacional::MidiasController < Api::V1::Accounts::BaseController
  TIPOS = { 'fotos' => %w[image], 'videos' => %w[video], 'documentos' => %w[file], 'audios' => %w[audio] }.freeze
  POR_PAGINA = 40

  def index
    lista = Attachment.joins(:message).where(account_id: Current.account.id, file_type: TIPOS.fetch(params[:tipo], TIPOS['fotos']))
                      .where(messages: { private: false }).includes(:file_attachment, message: { conversation: :contact }).order(id: :desc).limit(POR_PAGINA)
    lista = lista.where(attachments: { id: ...params[:antes].to_i }) if params[:antes].present?
    itens = lista.to_a
    render json: { payload: itens.filter_map { |a| item(a) }, proxima: (itens.last.id if itens.size == POR_PAGINA) }
  end

  private

  def item(anexo)
    conversa = anexo.message.conversation
    return unless conversa

    anexo.push_event_data.slice(:file_type, :data_url, :thumb_url, :fallback_title).merge(
      id: anexo.id, conversa: conversa.display_id, nome: conversa.contact&.name, recebida: anexo.message.incoming?, quando: anexo.message.created_at.to_i
    )
  end
end
