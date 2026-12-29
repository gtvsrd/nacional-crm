# Instalação

Serve para o teste em máquina virtual e para o computador dedicado. Os arquivos estão em [`instalacao/`](../instalacao/).

## 1. Preparar a máquina

- Ubuntu Server 24.04, com 4 núcleos, 8 GB de memória e 60 GB de disco. O mínimo é 4 GB de memória.
- No Hyper-V, crie a máquina virtual com **memória fixa** e use um **comutador externo**, para ela receber um IP da rede da empresa.
- Reserve um IP fixo para a máquina no roteador. Se o IP mudar, o endereço do sistema e o certificado mudam também.

## 2. Instalar

No terminal do Ubuntu:

```bash
sudo apt update && sudo apt install -y git
git clone https://github.com/gtvsrd/nacional-crm.git
cd nacional-crm/instalacao
sudo ./instalar.sh
```

O script instala o Docker, cria as senhas, baixa e monta o sistema e agenda o backup diário às 21h. Se ele não achar o IP certo, informe: `sudo ./instalar.sh 192.168.0.10`.

**Copie o arquivo `instalacao/.env` para um local seguro.** Ele guarda as chaves do sistema e não vai para o GitHub.

### Endereço

O CRM abre em `https://nacional-crm.local` e também pelo IP do servidor. O instalador anuncia o nome na rede, então normalmente não é preciso configurar os computadores.

O nome só funciona na mesma rede do servidor. Se ele não abrir em algum computador, use o IP. Para trocar o nome, altere `CRM_NOME` no `.env` e rode `sudo ./instalar.sh` de novo; mantenha o final `.local`.

## 3. Instalar o certificado nos computadores

1. Abra `http://nacional-crm.local/certificado.crt` e baixe o arquivo.
2. Abra o arquivo e clique em **Instalar Certificado**.
3. Escolha **Máquina Local** e **Colocar todos os certificados no repositório a seguir**.
4. Selecione **Autoridades de Certificação Raiz Confiáveis** e conclua.
5. Feche e abra o navegador.

Sem o certificado, o navegador mostra um aviso e pode bloquear o microfone e as notificações.

## 4. Primeiro acesso

Logo após instalar, abra `https://nacional-crm.local` e crie o seu usuário de administrador. Até isso ser feito, qualquer pessoa na rede pode criá-lo. A senha precisa ter pelo menos 6 caracteres, de qualquer tipo.

Em **Configurações > Atendentes**, cadastre cada pessoa com nome e usuário. O CRM mostra uma senha provisória, que o atendente troca clicando no próprio usuário. Para quem esquecer a senha, use **Nova senha**.

Se o próprio administrador esquecer a senha, rode `sudo ./atendente.sh` no servidor.

## 5. Conectar o WhatsApp

Comece com o **chip secundário** e o WhatsApp Business instalado:

1. Em **Configurações**, clique em **Conectar** e informe o número com DDD.
2. No celular, vá em **Aparelhos conectados > Conectar aparelho** e leia o QR Code da tela.

Para trocar de número depois, desconecte, clique em **Conectar** e informe o novo. As conversas continuam guardadas.

O CRM ajusta o resto sozinho em alguns segundos: desliga a distribuição automática, mantém o histórico do cliente numa conversa só e dá acesso a todos os atendentes.

As etiquetas já existentes no WhatsApp Business chegam no primeiro pareamento. Se um número for conectado sem elas, desconecte e leia o QR Code de novo.

## 6. Usar o CRM

Cada atendente abre `https://nacional-crm.local`, entra com usuário e senha e confirma o nome da assinatura, que aparece no primeiro acesso.

## Atualizar

```bash
cd ~/nacional-crm && git pull && cd instalacao && sudo ./instalar.sh
```

As conversas, os usuários e a conexão do WhatsApp continuam como estavam.

## Backup e restauração

```bash
sudo ./backup.sh
sudo ./restaurar.sh /var/backups/nacional-crm/crm-AAAA-MM-DD-HHMMSS.tar.gz
```

O backup contém conversas, contatos e a sessão do WhatsApp. Guarde em lugar que só o administrador abra.

### Segunda cópia, fora do servidor

No CRM, como administrador: **Configurações > Cópia diária > Configurar**. O servidor testa o destino e já faz a primeira cópia.

- **HD externo ou pen drive:** ligado no servidor. Nada é apagado do disco, e ele fica montado só durante a cópia.
- **Pasta da rede:** o outro computador precisa estar ligado às 21h. Use um usuário do Windows que só acesse essa pasta.

Pelo terminal, `sudo ./copia.sh` faz o mesmo.

Em Configurações, a linha **Cópia diária** fica verde quando as duas cópias deram certo, amarela quando existe só a do servidor e vermelha quando alguma falhou ou está atrasada. Os detalhes ficam em `/var/log/nacional-crm-backup.log`.

Não deixe duas instalações restauradas do mesmo backup ligadas ao mesmo tempo: elas disputam a mesma sessão do WhatsApp.

## O que já foi testado

Em 28 e 29/12/2026, com a versão `v4.21.0-fazer-ai.169`, num ambiente de teste, com dados fictícios e dois atendentes conectados ao mesmo tempo:

- [x] Instalação do zero, HTTPS, backup, restauração e reinício
- [x] Login, lista, filtros, busca, assumir, transferir, encerrar e reabrir
- [x] Mensagens ao vivo entre os atendentes e volta automática após queda do servidor
- [x] Assinatura e texto idênticos ao digitado, já no formato do WhatsApp
- [x] Envio de foto e de áudio gravado, em Opus/Ogg
- [x] Notas internas, observações do contato e painel
- [x] Etiquetas: marcar, desmarcar, renomear, apagar e conversa nova, com os dados do celular simulados
- [x] Primeiro acesso, cadastro, nova senha e remoção de atendente pela tela
- [x] Tela do QR Code, com a resposta do WhatsApp simulada
- [x] Conversa nova, citação, edição, exclusão, reação, respostas rápidas, várias fotos e mídias, entre dois atendentes
- [ ] Essas mesmas ações chegando ao WhatsApp do cliente
- [x] Agenda de contatos, com os dados do celular simulados
- [x] Contatos: histórico, voltar nome, apagar e permissões do administrador
- [x] Segunda cópia ativada pela tela, em disco e em pasta de rede com a montagem simulada
- [ ] Segunda cópia numa pasta compartilhada de um Windows real
- [ ] Agenda e gravação de contato num celular real
- [ ] Etiquetas vindas de um WhatsApp Business real
- [ ] Leitura do QR Code e troca de mensagens reais: o ambiente de teste não alcança o WhatsApp
- [ ] Instalação do Docker pelo script num Ubuntu limpo
- [x] Acesso pelo nome e pelo IP, com fotos e tempo real
- [ ] Nome aberto nos computadores da empresa
- [ ] Instalação do certificado no Windows
