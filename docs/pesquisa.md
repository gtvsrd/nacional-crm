# Pesquisa de viabilidade

Feita em 28/12/2026, por leitura de documentação e páginas dos projetos. Nada foi instalado ou testado.

**Conclusão:** o projeto é viável a partir de uma base aberta. A leitura das etiquetas do WhatsApp é o principal ponto técnico sem confirmação.

## Bases avaliadas

| Opção | Avaliação |
| --- | --- |
| Extensão waTidy | Descartada. Os dados ficam em cada computador, e ela depende da tela do WhatsApp Web |
| [Chatwoot da fazer.ai](https://github.com/fazer-ai/chatwoot) | Escolhida. Conexão por QR Code, interface em português e licença MIT, exceto a pasta `enterprise` |
| [Ticketz](https://github.com/ticketz-oss/ticketz) | Alternativa. A licença AGPL exige oferecer o código aos usuários |
| Criar tudo do zero | Só se a base não atender, pelo trabalho com conexão, mídias e histórico |

## Recursos do WhatsApp na base

| Recurso | Situação encontrada |
| --- | --- |
| Assinatura por atendente | [Existe no Chatwoot](https://www.chatwoot.com/hc/user-guide/articles/1695209306-how-to-use-the-omnichannel-message-signature). O formato pedido precisa ser testado |
| Mídias | [O conector baixa os arquivos recebidos](https://github.com/fazer-ai/whatsapp-connector) |
| Ligações | [Disponíveis na conexão por QR Code desde a versão 4.18.0-fazer-ai.130](https://github.com/fazer-ai/chatwoot/releases/tag/v4.18.0-fazer-ai.130). **Correção:** o servidor da edição gratuita não traz esse código; é preciso licença paga do Chatwoot Enterprise. [Requisitos no conector](https://github.com/fazer-ai/whatsapp-connector/pull/408) |
| Áudios | [Enviados como nota de voz](https://github.com/fazer-ai/chatwoot) |
| Etiquetas do WhatsApp | O protocolo do conector não prevê etiquetas (verificado em 28/12/2026). A leitura foi desenvolvida neste projeto; falta testar com um celular real. A biblioteca usada pelo conector, whatsmeow, tem identificadores para elas, o que sugere ser possível |

Alternativa para as etiquetas: segundo a [pesquisa de outro projeto](https://github.com/autonom-ia2/chat/issues/1823), o WAHA lista, cria e edita etiquetas e avisa quando elas mudam numa conversa.

## API oficial

Fora do escopo por decisão da empresa. Registro da comparação: desde outubro de 2026, as respostas pela API custam R$ 0,035 cada, com 1.000 gratuitas por número ao mês. Para 200 a 1.000 mensagens por dia, em 26 dias úteis, isso daria cerca de R$ 150 a R$ 875 por mês, sem mensagens de marketing. Ela evita o risco de banimento das conexões não oficiais.

## Fontes

- [Requisitos do Chatwoot](https://developers.chatwoot.com/self-hosted/deployment/requirements)
- [Planos do Chatwoot em servidor próprio](https://chatwoot.com/pricing/self-hosted-plans)
- [Termos de Serviço do WhatsApp](https://www.whatsapp.com/legal/updates/terms-of-service/?lang=pt_br.)
- [Banimento por apps não oficiais](https://faq.whatsapp.com/1064395290901991/?locale=pt_BR)
- [Preço das mensagens de serviço](https://www.nimochat.com.br/blog/geral/whatsapp-api-cobranca-mensagem-servico-outubro-2026/)
- [Página do waTidy](https://hotmart.com/pt-br/marketplace/produtos/watidycrm/E70735740F)
