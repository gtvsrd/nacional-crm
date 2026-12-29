# Histórico dos contatos: quem mudou, quando, e o nome de antes e o de depois.
# acao: salvou, apagou, importou e backup vêm da tela; celular e saiu vêm da agenda do aparelho, sem autor.
class Nacional::Registro < ApplicationRecord
  self.table_name = 'nacional_registros'
end
