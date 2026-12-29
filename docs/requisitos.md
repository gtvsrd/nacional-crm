# Requisitos

## Escopo

| Função | Entrega |
| --- | --- |
| Conversas compartilhadas | Todos veem o mesmo histórico, guardado no servidor |
| Assinatura do atendente | Nome escolhido por ele, em negrito e com dois pontos, na linha acima da mensagem |
| Responsável por conversa | Assumir, transferir e encerrar |
| Conversas sem responsável | Lista própria e alerta |
| Painel de atendimento | Quem atende quem e há quanto tempo cada cliente espera |
| Etiquetas do WhatsApp | Só exibição: na lista, na conversa e no contato, com filtro. São marcadas pelo celular |
| Painel do contato | Telefone, responsável, etiquetas, observações, mídias e ligações |
| Áudios | Gravar no navegador e enviar como nota de voz |
| Ligações, dependem de decisão | Fazer e atender chamadas de voz individuais; histórico de perdidas, recebidas, feitas e recusadas |
| Mídias | Fotos, documentos e áudios de todas as conversas |
| Configurações | Conexão do número, alerta de espera, som, etiquetas e atendentes |

Fora do escopo: API oficial da Meta, conversas de grupos, disparo em massa, robôs de resposta e funil de vendas.

## Regras de atendimento

1. O cliente escreve e a conversa entra em **Sem atendimento**.
2. Um atendente assume, e o nome dele aparece para toda a equipe.
3. As mensagens saem com a assinatura do atendente.
4. Se precisar, o atendente transfere a conversa, com uma nota interna.
5. Ao terminar, encerra a conversa.

Cada conversa aberta tem um único responsável ou aparece sem atendimento. O painel separa **sem responsável** de **com responsável, mas aguardando resposta**.

### Regras usadas no protótipo, a confirmar

- Responder a uma conversa sem responsável a atribui a quem respondeu.
- Qualquer atendente pode responder na conversa de um colega, sem mudar o responsável.
- Se o cliente escreve depois do encerramento, a conversa volta para **Sem atendimento**.
- Atender a ligação de um cliente sem responsável atribui a conversa a quem atendeu.
- Após 30 minutos de espera, o cliente aparece em vermelho. O tempo é configurável.

## Assinaturas

Cada atendente escreve o nome que quer usar. O cliente recebe:

> **Gustavo:**<br>
> Bom dia! A peça já está disponível.

No WhatsApp, o negrito é feito com asteriscos. O texto enviado é:

```text
*Gustavo:*
Bom dia! A peça já está disponível.
```

Mensagens enviadas pelo celular aparecem no CRM com a assinatura **Celular**, visível só para a equipe. O cliente recebe a mensagem como foi escrita. O CRM não identifica qual pessoa usou o aparelho.

Fotos sem legenda vão sem assinatura. O nome de quem enviou aparece no CRM ao passar o mouse sobre a foto.

Áudios não têm espaço para a assinatura. O CRM mostra à equipe quem enviou, mas o cliente não vê o nome.

## Telas

- **Barra lateral esquerda:** Conversas, Painel, Ligações, Mídias, Configurações e usuário do CRM. Mostra só os ícones; o nome aparece ao passar o mouse.
- **Conversas:** lista à esquerda, conversa em balões ao centro e contato à direita.

A organização é a que a equipe já conhece do WhatsApp Web. Cores, ícones e identidade são próprios.

### Regras de interface

- Janelas fecham pelo X no canto superior direito, sem botão Cancelar.
- Botões de confirmação ficam à direita e são azuis. Os que apagam ou removem são vermelhos.
- Textos de tela não trazem explicações técnicas entre parênteses.
