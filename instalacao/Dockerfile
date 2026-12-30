# Imagem do Nacional CRM: o Chatwoot da fazer.ai com o conector que lê as etiquetas do WhatsApp.
ARG CHATWOOT_TAG
ARG CONECTOR_VERSAO

FROM golang:1.27-alpine AS conector
ARG CONECTOR_VERSAO
RUN apk add --no-cache git
RUN git clone -q --depth 1 --branch "v${CONECTOR_VERSAO}" https://github.com/fazer-ai/whatsapp-connector /src
COPY conector /conector
WORKDIR /src
RUN go mod download && sh /conector/aplicar.sh /src \
 && CGO_ENABLED=0 go build -trimpath -ldflags "-s -w -X github.com/fazer-ai/whatsapp-connector/internal/app.Version=${CONECTOR_VERSAO}" -o /connector ./cmd/connector

FROM ghcr.io/fazer-ai/chatwoot:${CHATWOOT_TAG}
ARG CONECTOR_VERSAO
# A versão do conector precisa ser a mesma que a imagem original traz.
RUN [ "$(whatsapp-connector version)" = "${CONECTOR_VERSAO}" ]
COPY --from=conector /connector /usr/local/bin/whatsapp-connector
COPY servidor/nacional_crm.rb /app/config/initializers/zz_nacional_crm.rb
COPY servidor/inicio_controller.rb servidor/atendentes_controller.rb servidor/midias_controller.rb servidor/contatos_controller.rb servidor/copias_controller.rb servidor/ligacoes_controller.rb /app/app/controllers/nacional/
COPY servidor/contato.rb servidor/registro.rb servidor/ligacao.rb servidor/evento_ligacao.rb /app/app/models/nacional/
