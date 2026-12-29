# Agenda do Nacional CRM: cópia dos contatos do celular mais os nomes salvos pela equipe.
# Um contato apagado do celular continua aqui, marcado como fora dele.
class Nacional::Contato < ApplicationRecord
  self.table_name = 'nacional_contatos'
  # Número sem o nono dígito: com ou sem ele, é a mesma pessoa.
  SEM_NONO = /\A(55\d{2})9(\d{8})\z/
  CHAVE_SQL = "regexp_replace(regexp_replace(phone_number, '\\D', '', 'g'), '^(55\\d{2})9(\\d{8})$', '\\1\\2')".freeze

  class << self
    def chave(numero) = numero.to_s.gsub(/\D/, '').sub(SEM_NONO, '\1\2').presence

    # A tabela é nossa, fora das migrações da base, para não atrapalhar as atualizações dela.
    def preparar
      return if @pronta

      connection.execute(<<~SQL.squish)
        CREATE TABLE IF NOT EXISTS nacional_contatos (
          id bigserial PRIMARY KEY, conta_id bigint NOT NULL, chave text, telefone text, lid text,
          nome_celular text, no_celular boolean NOT NULL DEFAULT false, celular_em timestamptz,
          nome_crm text, crm_por text, crm_em timestamptz)
      SQL
      connection.execute('CREATE UNIQUE INDEX IF NOT EXISTS nacional_contatos_chave ON nacional_contatos (conta_id, chave)')
      connection.execute('CREATE INDEX IF NOT EXISTS nacional_contatos_lid ON nacional_contatos (conta_id, lid)')
      reset_column_information
      @pronta = true
    rescue ActiveRecord::RecordNotUnique, ActiveRecord::StatementInvalid
      # Dois processos criaram ao mesmo tempo; se a tabela existe, está pronta.
      raise unless connection.table_exists?('nacional_contatos')

      reset_column_information
      @pronta = true
    end

    def achar(conta, telefone: nil, lid: nil)
      preparar
      c = chave(telefone)
      (find_by(conta_id: conta.id, chave: c) if c) || (find_by(conta_id: conta.id, lid: lid) if lid.present?)
    end

    # Nomes que chegaram da agenda do celular. `saved_name` vazio quer dizer que saiu dela.
    def receber(conta, entradas)
      preparar
      entradas = entradas.reject { |e| e.party.nil? || (e.party.phone.blank? && e.party.lid.blank?) }
      todos = where(conta_id: conta.id, chave: entradas.filter_map { |e| chave(e.party.phone) })
              .or(where(conta_id: conta.id, lid: entradas.filter_map { |e| e.party.lid })).to_a
      por_chave = todos.select(&:chave).index_by(&:chave)
      por_lid = todos.select(&:lid).index_by(&:lid)
      entradas.each do |e|
        c = chave(e.party.phone)
        r = (c && por_chave[c]) || por_lid[e.party.lid]
        next if r.nil? && e.saved_name.blank?

        r ||= new(conta_id: conta.id)
        r.chave ||= c
        r.telefone ||= e.party.phone
        r.lid = e.party.lid if e.party.lid.present?
        r.assign_attributes(e.saved_name.present? ? { nome_celular: e.saved_name, no_celular: true } : { no_celular: false })
        por_chave[r.chave] = r if r.chave
        por_lid[r.lid] = r if r.lid
        next unless r.changed?

        mudou = r.nome_celular_changed? || r.no_celular_changed?
        r.celular_em = Time.current if mudou
        r.save!
        r.nomear if mudou && r.no_celular
      rescue ActiveRecord::RecordInvalid, ActiveRecord::RecordNotUnique => x
        Rails.logger.warn("[NACIONAL CRM] contato da agenda ignorado: #{x.class}")
      end
    end
  end

  # O nome salvo por último, no celular ou no CRM.
  def nome
    return nome_celular || nome_crm if nome_crm.blank? || nome_celular.blank?
    return nome_crm unless no_celular

    crm_em.to_i > celular_em.to_i ? nome_crm : nome_celular
  end

  def pessoas
    base = Contact.where(account_id: conta_id)
    r = base.none
    r = r.or(base.where("#{self.class::CHAVE_SQL} = ?", chave)) if chave
    r = r.or(base.where(identifier: "#{lid}@lid")) if lid
    r
  end

  # Leva o nome para a conversa. Vai um por um para a tela receber a mudança na hora.
  def nomear
    pessoas.find_each { |p| p.update!(name: nome) if nome.present? && p.name != nome }
  end
end
