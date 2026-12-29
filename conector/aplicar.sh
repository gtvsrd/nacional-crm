#!/bin/sh
# Acrescenta ao conector a leitura de etiquetas e o comando de salvar contato no celular. Uso: aplicar.sh pasta-do-conector
# Para se algum trecho esperado não existir, em vez de gerar um conector incompleto.
set -eu
aqui=$(cd "$(dirname "$0")" && pwd); cd "$1"
trocar() { # arquivo, texto exato (uma linha), linha a inserir depois
  [ "$(grep -cxF "$2" "$3")" = 1 ] || { echo "ERRO: $3 mudou; revise conector/aplicar.sh" >&2; exit 1; }
  L=$2 N=$1 awk '{print} $0==ENVIRON["L"]{print ENVIRON["N"]}' "$3" > "$3.novo" && cat "$3.novo" > "$3" && rm "$3.novo"
}
cp "$aqui/etiquetas_store.go" internal/store/etiquetas.go
cp "$aqui/etiquetas_engine.go" internal/engine/whatsmeow/etiquetas.go
cp "$aqui/etiquetas_test.go" internal/engine/whatsmeow/etiquetas_test.go
trocar '	if err := c.migrateEtiquetas(ctx); err != nil {
		return err
	}' 'func (c *Container) migrate(ctx context.Context) error {' internal/store/store.go
trocar '	s.etiquetas(rawEvent)' 'func (s *Session) handle(rawEvent any) bool {' internal/engine/whatsmeow/session.go

cp "$aqui/contatos_engine.go" internal/engine/whatsmeow/contatos.go
cp "$aqui/contatos_test.go" internal/engine/whatsmeow/contatos_test.go
t=internal/protocol/types.go
trocar '	CommandContactSave             CommandType = "contact.save"' '	CommandContactResolve          CommandType = "contact.resolve"' $t
trocar '	CommandContactSave,' '	CommandContactResolve,' $t
trocar '	CommandContactSave:             true,' '	CommandContactResolve:          true,' $t
trocar '	case protocol.CommandContactSave:
		return s.salvarContato(ctx, command)' '		return s.resolveContact(ctx, command)' internal/engine/whatsmeow/session.go

# No primeiro pareamento, a biblioteca só entrega as etiquetas já existentes se isto for ligado.
# Ligado apenas para o grupo de dados "regular", que as contém; o resto segue como o conector espera.
wm=$(go list -m -f '{{.Dir}}' go.mau.fi/whatsmeow)
cp -r "$wm" third_party/whatsmeow && chmod -R u+w third_party/whatsmeow
f=third_party/whatsmeow/appstate.go
[ "$(grep -c '	if fullSync && !cli.EmitAppStateEventsOnFullSync {' $f)" = 1 ] || { echo "ERRO: whatsmeow mudou; revise conector/aplicar.sh" >&2; exit 1; }
sed -i 's/	if fullSync && !cli.EmitAppStateEventsOnFullSync {/	if fullSync \&\& !cli.EmitAppStateEventsOnFullSync \&\& name != appstate.WAPatchRegular {/' $f
go mod edit -replace go.mau.fi/whatsmeow=./third_party/whatsmeow
