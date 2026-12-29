<img src="tela/logo.png" alt="Nacional Motos" width="280">

# Nacional CRM

CRM de WhatsApp para uso interno da Nacional Motos. Substitui a extensão waTidy e mostra quem está atendendo cada cliente, quem ainda não foi atendido e há quanto tempo cada um espera.

**Situação em 29/12/2026:** versão 1.2.0 testada em ambiente de teste. Falta testar a conexão com o WhatsApp no servidor da empresa.

## O que o sistema faz

- Reúne as conversas num servidor da empresa, com o mesmo histórico em todos os computadores.
- Inclui a assinatura do atendente em cada mensagem.
- Mostra o responsável por conversa e a fila de clientes sem atendimento.
- Mostra etiquetas, dados do contato e mídias.
- Permite gravar áudios pelo navegador.

Dimensão prevista: 6 atendentes, um número de WhatsApp e de 200 a 1.000 mensagens enviadas por dia.

## Prévia

Baixe [`previa/nacional-crm-previa.html`](previa/nacional-crm-previa.html) e abra com dois cliques. Ela usa o código real da tela, com um servidor simulado e dados fictícios. Não precisa instalar nada.

## Protótipo

Abra [`prototipo/index.html`](prototipo/index.html) no navegador. Ele usa clientes, atendentes e mensagens fictícios e não envia nada. O que dá para testar está em [docs/prototipo.md](docs/prototipo.md).

## Documentação

| Documento | Conteúdo |
| --- | --- |
| [Requisitos](docs/requisitos.md) | Funções, regras de atendimento, assinaturas e telas |
| [Arquitetura](docs/arquitetura.md) | Servidor, componentes, rede e backup |
| [Tela do CRM](docs/tela.md) | O que está pronto, o que falta e os arquivos |
| [Instalação](docs/instalacao.md) | Passo a passo, backup e o que já foi testado |
| [Plano](docs/plano.md) | Etapas, critérios para avançar e o que falta providenciar |
| [Decisões](docs/decisoes.md) | O que foi decidido, por quê, e o que está em aberto |
| [Riscos](docs/riscos.md) | Banimento do número, quedas e contingência |
| [Pesquisa](docs/pesquisa.md) | Viabilidade, projetos avaliados e fontes |
| [Protótipo](docs/prototipo.md) | O que foi feito e o que é simulado |

## Organização do repositório

```text
README.md
docs/         documentação do projeto
tela/         tela do CRM, ligada ao servidor
servidor/     usuários, primeiro acesso e regras da empresa
conector/     etiquetas do WhatsApp e gravação de contatos no celular
instalacao/   arquivos para instalar, fazer backup e restaurar
previa/       tela real com servidor simulado, para testar no navegador
prototipo/    tela navegável com dados fictícios
```

## Base usada

O servidor usa o [Chatwoot da fazer.ai](https://github.com/fazer-ai/chatwoot) e o [whatsapp-connector](https://github.com/fazer-ai/whatsapp-connector), projetos abertos com licença MIT.

## Cuidados

Não envie para o repositório senhas, arquivos `.env`, backups, a sessão do WhatsApp ou dados de clientes. O `.gitignore` já exclui os casos mais comuns.
