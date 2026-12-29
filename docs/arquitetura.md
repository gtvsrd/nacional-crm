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

A pasta [`servidor/`](../servidor/) acrescenta o que é só nosso:

- **Uma empresa só:** o primeiro acesso cria a Nacional Motos, e o servidor recusa uma segunda empresa.
- **Login por usuário:** a base exige um e-mail, então cada usuário é guardado como `usuario@nacional.local`. Esse endereço não existe e não recebe nada.
- **Mídias:** consulta de fotos, vídeos, documentos e áudios de todas as conversas.
- **Cadastro de atendentes** com senha provisória, sem convite por e-mail.

O Caddy só deixa passar os endereços que a nossa tela usa. As telas da base ficam inacessíveis.

## Etiquetas

O conector original ignora as etiquetas. A pasta [`conector/`](../conector/) acrescenta essa leitura:

1. `aplicar.sh` inclui o nosso código no conector, durante a montagem da imagem. Se o conector mudar e o código não encaixar, a montagem para com um aviso.
2. O conector grava as etiquetas e as marcações em duas tabelas, no mesmo banco do Chatwoot.
3. [`servidor/nacional_crm.rb`](../servidor/nacional_crm.rb) confere mudanças a cada 4 segundos e as leva para as conversas.
4. A tela recebe a mudança em tempo real.

Ao trocar a versão do Chatwoot, atualize também `CONECTOR_VERSAO` no `.env`.

## Contatos

O conector recebe a agenda do celular pareado, mas a base a descarta. O servidor guarda uma cópia na tabela `nacional_contatos`, que entra no backup diário:

- **Nome:** vale o último salvo, no celular ou no CRM. Ele aparece na conversa no lugar do nome do perfil.
- **Contato apagado do celular:** continua na tabela, marcado como fora dele.
- **Histórico:** a tabela `nacional_registros` guarda quem mudou, quando, o nome de antes e o de depois, e também cada importação e cada backup baixado.
- **Quem pode:** todos salvam, editam e veem o histórico de um contato. Importar, baixar o backup, apagar e ver o histórico geral, só o administrador. O servidor confere.
- **Apagar:** tira do CRM só o nome salvo. As conversas ficam, e o celular não muda.
- **Salvar no celular:** o CRM envia o comando `contact.save`, que acrescentamos ao conector. Só funciona com números que têm WhatsApp.
- **Limite:** o WhatsApp não informa os contatos sem WhatsApp. Para esses, exporte a agenda do celular em `.vcf` e use **Importar**.

## Servidor

- **Máquina:** computador dedicado, com 4 núcleos, 8 GB de RAM e SSD. O mínimo indicado pelo Chatwoot é 4 GB.
- **Sistema:** Ubuntu instalado direto na máquina. O Chatwoot não roda nativamente no Windows.
- **Instalação:** contêineres Docker, com a versão fixada. Cada atualização é testada antes de ir para a produção.

## Rede e acesso

- Acesso só dentro da rede da empresa, com HTTPS. Sem HTTPS, o navegador bloqueia o microfone e as notificações.
- Um usuário por atendente, com senha própria.

## Áudios e ligações

- Cada computador de atendimento precisa de headset ou microfone.
- As ligações pelo navegador **não estão na edição gratuita**. O código do servidor faz parte do Chatwoot Enterprise, que exige licença paga da Chatwoot Inc. Sem ela, as chamadas são atendidas no celular da empresa.
- Se a licença for contratada, a voz passa por uma porta UDP do conector (`WAC_CALLS_UDP_PORT`) e só há chamadas individuais, sem vídeo nem grupo.

## Backup

Cópia diária do banco, dos anexos e das configurações, com uma segunda cópia em outro computador ou num HD externo. O resultado da última aparece em Configurações, para o administrador.

O CRM roda em contêiner e não alcança os discos do servidor. Para configurar a segunda cópia pela tela:

1. O CRM grava um pedido em `/var/lib/nacional-crm/novos`.
2. O systemd chama o `pedidos.py`, que lê e apaga o arquivo na hora.
3. Ele aceita só quatro ações: listar discos, usar um disco, usar uma pasta da rede e desligar.
4. A resposta volta pela tabela `nacional_pedidos`.

A senha da pasta não passa pelo banco nem pelos registros. Ela fica em `/etc/nacional-crm-copia.cred`, que só o root lê. A restauração é testada na etapa 1.
