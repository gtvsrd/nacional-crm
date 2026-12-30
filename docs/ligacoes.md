# Ligações

Objetivo: atender as ligações do WhatsApp em qualquer computador com o CRM aberto e cuidar do histórico no mesmo lugar.

## Como funciona

1. O cliente liga. O conector avisa o servidor, que faz tocar todos os CRMs abertos.
2. O primeiro que clica em Atender fica com a ligação. O servidor decide, e os outros param de tocar.
3. A voz vai do navegador ao conector pela rede da empresa, e do conector ao WhatsApp pela internet.
4. Quando termina, o servidor grava quem atendeu, a duração e o resultado.

O conector (MIT) já transporta a voz: `call.offer`, `call.accept`, `call.reject`, `call.start`, `call.answered` e `call.terminate`.
O controle no servidor e a tela são nossos. O módulo de ligações do Chatwoot Enterprise é pago e não é usado nem copiado.

## No servidor

- `servidor/evento_ligacao.rb` recebe os avisos do conector, `servidor/ligacao.rb` guarda cada ligação e `servidor/ligacoes_controller.rb` atende a tela.
- A voz entra pela porta UDP 40000, que o instalador abre. Só a rede da empresa precisa alcançá-la.
- Quem atende dá sinal a cada 20 segundos. Sem sinal por 3 minutos, a ligação é encerrada e não fica presa.
- Perdida: a conversa volta a esperar, com o tempo contando da ligação. Responder, retornar ou encerrar a conversa tira a ligação das pendentes.
- Nada é gravado do som.

## Testar sem o WhatsApp

`conector/simulador/aplicar.sh` monta um conector de teste com um cliente falso que liga e fala um tom. Ele nunca vai para o servidor da empresa.

## Etapas

As etapas 1 a 4 estão prontas. A 5 depende do chip.

| Etapa | O que é feito | Como é conferido |
|---|---|---|
| 1. Servidor | Porta de voz, eventos, disputa entre atendentes, tabela de ligações | Dois atendentes clicam juntos: só um atende |
| 2. Tela | Aviso com toque, atender, recusar, mudo, encerrar, tempo e ligar para o cliente | Vários navegadores ao mesmo tempo |
| 3. Histórico | Lista de ligações com filtros e as ações escolhidas | Cada tipo de ligação aparece certo |
| 4. Voz simulada | Um cliente falso no conector, para testar o áudio até o navegador | O som vai e volta |
| 5. Celular real | Chip secundário: Android, iPhone, ligação longa e duas ao mesmo tempo | Lista de testes abaixo |

## Limites

- O celular da empresa toca junto. Quem atender primeiro, nele ou no CRM, fica com a ligação.
- Só voz, um para um. Vídeo e grupo tocam apenas no celular.
- Ligação feita pelo CRM toca só no celular do cliente, não no WhatsApp Web dele.
- Outro programa ligado ao mesmo número que recuse chamadas sozinho derruba a ligação para todos.
- Fechar o CRM durante a ligação a encerra. A tela pede confirmação antes.
- O WhatsApp não documenta as ligações e pode mudá-las sem aviso. O celular continua sendo a reserva.

## Testes com o chip

- [ ] Receber de Android, de iPhone e de WhatsApp Business
- [ ] Ligar para o cliente com o WhatsApp Web dele aberto
- [ ] Ligação de mais de 30 minutos
- [ ] Duas ligações ao mesmo tempo
- [ ] Atender no celular enquanto o CRM toca
- [ ] Qualidade da voz com headset, em todos os computadores
