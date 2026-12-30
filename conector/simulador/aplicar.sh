#!/bin/sh
# Monta um conector de teste, com um cliente falso no lugar do WhatsApp. Uso: aplicar.sh pasta-do-conector saida
set -eu
aqui=$(cd "$(dirname "$0")" && pwd); cd "$1"
f=internal/engine/fake/fake.go
cp "$aqui/simulador.go" internal/engine/fake/simulador.go
sed -i 's/^func PhoneFor(sid string) string {$/&\n\tif f := os.Getenv("SIM_FONE"); f != "" {\n\t\treturn f\n\t}/' $f
sed -i 's/^func New(opts \.\.\.Option) \*Engine {$/&\n\tsimular()/' $f
sed -i 's/^\tsession := newSession(sid)$/&\n\tsim.atual = session/' $f
sed -i 's/^\tbound, _ := ctx.Deadline()$/\tif r, err, meu := s.ligacao(command); meu {\n\t\treturn r, err\n\t}\n&/' $f
[ "$(grep -c 'simular()\|sim.atual = \|s.ligacao(command)\|SIM_FONE' $f)" = 4 ] || { echo "ERRO: o motor de teste mudou" >&2; exit 1; }
CGO_ENABLED=0 go build -trimpath -ldflags "-s -w -X github.com/fazer-ai/whatsapp-connector/internal/app.Version=1.3.0" -o "$2" ./cmd/connector
