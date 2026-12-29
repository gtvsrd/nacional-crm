# Resultado da última cópia diária, gravado pelo backup.sh na tabela nacional_copia.
class Nacional::CopiasController < Api::V1::Accounts::BaseController
  def show
    return render(json: { error: 'Só o administrador pode ver isto.' }, status: :forbidden) unless Current.account_user.administrator?

    banco = ActiveRecord::Base.connection
    r = banco.table_exists?('nacional_copia') ? banco.select_one('SELECT em, certo, fora FROM nacional_copia LIMIT 1') : nil
    render json: r ? { em: r['em'].to_i, certo: r['certo'], fora: r['fora'] } : {}
  end
end
