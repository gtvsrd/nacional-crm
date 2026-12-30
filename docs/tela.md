# Tela do CRM

A tela em [`tela/`](../tela/) é a definitiva, com o visual aprovado no [protótipo](prototipo.md). O servidor fica por trás: conecta ao WhatsApp, guarda as conversas e controla os usuários.

## Funções prontas

- Primeiro acesso, login por nome de usuário e assinatura de cada atendente.
- Cadastro de atendentes e conexão do WhatsApp por QR Code, só para o administrador.
- Lista com filtros, busca por nome, telefone ou mensagem, e tempo de espera.
- Conversa ao vivo, com texto, fotos, arquivos, áudio gravado e notas internas.
- Assumir, transferir com recado, encerrar e reabrir. Responder a uma conversa sem responsável a atribui a quem respondeu.
- Corte, giro e legenda da foto antes de enviar. Aceita foto escolhida, colada com Ctrl+V ou arrastada para a conversa.
- Várias fotos de uma vez, até 30, cada uma com seu corte. A legenda vai na primeira.
- Conversa nova pelo número, conferindo antes se ele tem WhatsApp. O nono dígito não duplica o cliente.
- Responder citando, copiar, editar, apagar e reagir. Cada atendente edita só as próprias mensagens, por até 15 minutos, e apaga por até 60 horas; o administrador também apaga as da equipe.
- Emojis, com os recentes na frente.
- Respostas rápidas da equipe, chamadas com `/` na conversa e cadastradas nas Configurações.
- Tema claro, escuro ou igual ao do computador, escolhido em cada computador.
- Aviso na tela do computador quando chega mensagem de cliente seu ou sem atendimento.
- Dados do contato, observações da equipe e mídias da conversa.
- Contatos: lista única com os do celular e os salvos pela equipe, onde cada um está gravado, cadastro no CRM e no celular, importação e backup em `.vcf`. Histórico com volta ao nome anterior.
- Mídias de todas as conversas: fotos, vídeos, documentos e áudios, cada tipo em sua aba, separados por dia.
- Painel de quem atende quem.
- Etiquetas do WhatsApp na lista, na conversa e no contato, com filtro. São marcadas no celular.
- Troca de senha pelo próprio atendente.
- Configurações: estado da conexão, alerta de espera, som e atendentes.
- Mensagens enviadas pelo aparelho aparecem como **Celular**.

## O que falta

| Função | Situação |
| --- | --- |
| Ligações | Prontas; falta testar com um celular real. Veja [Ligações](ligacoes.md) |

## Arquivos

| Arquivo | Função |
| --- | --- |
| `index.html`, `app.css` | Página e visual |
| `logo.png`, `logo-escura.png`, `icone.svg` | Marca, nos temas claro e escuro, e ícone da aba |
| `app.js` | Funcionamento da tela |
| `api.js` | Sessão, chamadas ao servidor e tempo real |
| `texto.js` | Formatação do WhatsApp |
| `vcf.js` | Leitura e gravação de arquivos de contatos |
| `emoji.js` | Painel de emojis |
| `cortar.js` | Corte da foto antes de enviar |
| `ogg.js` | Prepara o áudio gravado como mensagem de voz |

Não há etapa de montagem: basta salvar o arquivo e recarregar a página.

## Prévia

`previa/nacional-crm-previa.html` junta a tela real e o servidor simulado de `previa/servidor.js`. Depois de mudar a tela, gere de novo:

```bash
node previa/montar.mjs
```

Na prévia, a gravação usa um som de teste, e nada sai da página.

## Textos na tela

- A tela mostra o dado. Ícone, cor e posição dizem o que ele é.
- O nome por extenso de um ícone fica na dica do mouse e no `aria-label`.
- Explicação de como ou por que algo funciona vai em comentário no código, nunca na tela.
- Nada aparece escrito duas vezes na mesma tela. Lista vazia não ganha frase de consolo.
- Exceção: antes de uma ação sem volta, uma frase curta diz a consequência.

| Sinal na conversa | Significado |
|---|---|
| Pessoa com ! e tempo, vermelho | Ninguém assumiu e o cliente espera |
| Pessoa com !, cinza | Ninguém assumiu, mas já foi respondida |
| Relógio e tempo, amarelo | O atendente deve resposta |
| Relógio e tempo, vermelho | Passou do alerta de espera |
| Só o atendente, no selo verde | Respondida |
