# Plano

Cada etapa só começa depois que a anterior for aprovada. O waTidy continua ativo até a migração.

| Etapa | O que é feito | Critério para avançar |
| --- | --- | --- |
| 0. Protótipo | Tela navegável com dados fictícios | Aprovação da organização, das funções e das regras |
| 1. Instalação | Servidor, HTTPS, Chatwoot, backup e conexão de um número secundário | Enviar e receber texto, foto, áudio e PDF; restaurar um backup com sucesso |
| 2. Piloto | 2 ou 3 atendentes usam o sistema por duas semanas | Nenhuma mensagem perdida, reconexão sem intervenção após reiniciar o servidor e aprovação dos atendentes |
| 3. Tela do CRM | Tela aprovada no protótipo, ligada ao Chatwoot, com o painel | Os dados da tela batem com as conversas reais |
| 4. Ajustes | Nome e logo, assinaturas, usuários e alertas | Aprovação do gerente e dos atendentes |
| 5. Migração | Número principal conectado, equipe treinada e waTidy desligado | Uma semana de uso normal, sem voltar ao waTidy |
| 6. Manutenção | Atualizações testadas, verificação do backup e aviso quando a conexão cair | Rotina contínua |

O piloto da etapa 2 usa a tela do próprio Chatwoot, para testar a conexão antes de investir na tela definitiva.

## Testes da instalação e do piloto

- [ ] Etiquetas do WhatsApp podem ser lidas e alteradas. **Testar primeiro**, porque o resultado pode mudar a escolha do conector
- [ ] Mensagens enviadas pelo celular aparecem no CRM com a assinatura Celular
- [ ] A assinatura chega ao cliente em negrito, com dois pontos, na linha acima da mensagem
- [ ] Responder uma conversa sem responsável já a atribui a quem respondeu
- [ ] Os grupos podem ser ocultados
- [ ] Áudio gravado no navegador chega como nota de voz
- [ ] Fazer e atender ligações pelo navegador, com registro na conversa
- [ ] Duas ligações ao mesmo tempo no mesmo número
- [ ] Para quais atendentes a ligação toca: todos ou só o responsável
- [ ] Qualidade da voz na rede da empresa

## O que falta providenciar

- [ ] Computador dedicado, com a configuração descrita em [Arquitetura](arquitetura.md)
- [ ] Chip secundário com WhatsApp ativo, usado só no piloto
- [ ] Outra máquina ou disco para receber o backup diário
- [ ] Headset ou microfone para os computadores de atendimento
- [ ] Nomes dos 6 atendentes e quais deles participam do piloto
- [ ] Cópia da agenda de clientes fora do WhatsApp

## O que dá para adiantar sem o servidor

- Ajustes no protótipo.
- Pacote de instalação, com configuração, HTTPS e backup.
- Teste das funções numa máquina virtual Hyper-V. Ela não serve para o piloto, que precisa de um servidor sempre ligado.
