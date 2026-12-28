# Arquitetura

Tudo roda num único servidor da empresa, ligado o tempo todo. Os atendentes usam só o navegador.

```mermaid
flowchart LR
  A[Atendentes<br>navegador] <--> T
  subgraph S[Servidor da empresa]
    T[Tela do CRM] <--> C[Chatwoot da fazer.ai<br>conversas e responsáveis]
    C <--> W[Conector do WhatsApp<br>QR Code]
    C --> D[(PostgreSQL)]
    W --> D
  end
  W <--> Z[WhatsApp]
  Z <--> P[Celular da empresa]
  D --> B[Backup diário<br>em outra máquina]
```

## Componentes

| Componente | Função | Origem |
| --- | --- | --- |
| Tela do CRM | Conversas, painel, contato, ligações, mídias e configurações | A desenvolver |
| [Chatwoot da fazer.ai](https://github.com/fazer-ai/chatwoot) | Conversas, usuários, responsáveis e histórico | Projeto aberto |
| [Conector do WhatsApp](https://github.com/fazer-ai/whatsapp-connector) | Conexão por QR Code | Projeto aberto, embutido na base |
| PostgreSQL e Redis | Dados e fila de tarefas | Exigidos pela base |

A tela do CRM é separada e conversa com o Chatwoot pela API dele, sem alterar o código da base. Isso facilita atualizar.

O plano original usava a tela do próprio Chatwoot e desenvolvia só o painel. A tela própria surgiu com o protótipo e aumenta o trabalho de construção e manutenção. Veja [Decisões](decisoes.md).

## Servidor

- **Máquina:** computador dedicado, com 4 núcleos, 8 GB de RAM e SSD. O mínimo indicado pelo Chatwoot é 4 GB.
- **Sistema:** Ubuntu instalado direto na máquina. O Chatwoot não roda nativamente no Windows.
- **Instalação:** contêineres Docker, com a versão fixada. Cada atualização é testada antes de ir para a produção.

## Rede e acesso

- Acesso só dentro da rede da empresa, com HTTPS. Sem HTTPS, o navegador bloqueia o microfone e as notificações.
- Um usuário por atendente, com senha própria.

## Áudios e ligações

- Cada computador de atendimento precisa de headset ou microfone.
- As ligações exigem a versão 4.18.0-fazer-ai.130 ou mais nova, com o recurso de voz liberado na instalação e ativado na caixa de entrada.
- A voz passa por uma porta UDP do conector (`WAC_CALLS_UDP_PORT`, 40000 nos exemplos do projeto), que precisa estar liberada no firewall para a rede interna.
- Cada chamada usa cerca de um décimo de um núcleo do processador.
- Só há chamadas de voz individuais, sem vídeo nem grupo.

## Backup

Cópia diária do banco, dos anexos e das configurações para outra máquina. A restauração é testada na etapa 1.
