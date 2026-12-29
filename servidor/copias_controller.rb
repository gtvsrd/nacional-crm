# Cópia diária: resultado da última, gravado pelo backup.sh, e pedidos para mudar a cópia externa.
# O contêiner não monta discos. O pedido vira um arquivo que o pedidos.py, no servidor, lê e apaga na hora.
class Nacional::CopiasController < Api::V1::Accounts::BaseController
  PASTA = Pathname.new('/pedidos')
  CAMPOS = { 'listar' => [], 'desligar' => [], 'disco' => %w[uuid], 'rede' => %w[pasta usuario senha] }.freeze
  ESPERA = 20.seconds

  before_action :so_administrador
  before_action :preparar, except: :show

  def show
    r = banco.table_exists?('nacional_copia') ? banco.select_one('SELECT em, certo, fora FROM nacional_copia LIMIT 1') : nil
    render json: (r ? { em: r['em'].to_i, certo: r['certo'], fora: r['fora'] } : {}).merge(copiando: copiando?)
  end

  def create
    campos = CAMPOS[params[:acao]]
    return falha('Pedido inválido.') unless campos
    return falha('Uma cópia está em andamento. Tente de novo quando ela terminar.') if copiando?
    return falha('Atualize o servidor para usar esta função.') unless PASTA.join('novos').directory?

    id = SecureRandom.hex
    sql('DELETE FROM nacional_pedidos WHERE em < now() - interval \'1 day\'')
    sql('INSERT INTO nacional_pedidos (id, estado) VALUES (?, ?)', id, 'esperando')
    # Escreve ao lado e move, para o servidor nunca ler pela metade. A senha não passa pelo banco.
    tmp = PASTA.join('escrevendo', id)
    File.write(tmp, campos.index_with { |c| params[c].to_s.first(500) }.merge(id: id, acao: params[:acao]).to_json, perm: 0o600)
    File.rename(tmp, PASTA.join('novos', id))
    render json: { id: id }
  end

  def pedido
    id = params[:id].to_s
    r = banco.select_one(ActiveRecord::Base.sanitize_sql(['SELECT estado, resposta, em < now() - interval ? AS velho FROM nacional_pedidos WHERE id = ?', "#{ESPERA.to_i} seconds", id]))
    return falha('Pedido não encontrado.') unless r

    # Ninguém atendeu: o arquivo sai, para a senha não ficar parada no disco.
    if r['estado'] == 'esperando' && r['velho']
      FileUtils.rm_f(PASTA.join('novos', id)) if id.match?(/\A\h{32}\z/)
      return render json: { estado: 'erro', erro: 'O servidor não respondeu. Rode a atualização nele.' }
    end
    render json: JSON.parse(r['resposta'].presence || '{}').merge(estado: r['estado'])
  end

  private

  # Depois de 3 horas, considera que a cópia parou no meio, como numa queda de energia.
  def copiando?
    banco.table_exists?('nacional_pedidos') && banco.select_value("SELECT 1 FROM nacional_pedidos WHERE estado = 'copiando' AND em > now() - interval '3 hours' LIMIT 1").present?
  end

  def preparar
    sql('CREATE TABLE IF NOT EXISTS nacional_pedidos (id text PRIMARY KEY, estado text NOT NULL, resposta text, em timestamptz NOT NULL DEFAULT now())')
  end

  def so_administrador
    render json: { error: 'Só o administrador pode fazer isto.' }, status: :forbidden unless Current.account_user.administrator?
  end

  def banco = ActiveRecord::Base.connection
  def sql(texto, *vars) = banco.execute(ActiveRecord::Base.sanitize_sql([texto, *vars]))
  def falha(texto) = render(json: { error: texto }, status: :unprocessable_entity)
end
