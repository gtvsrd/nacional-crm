# Tela do CRM

A tela em [`tela/`](../tela/) é a definitiva, com o visual aprovado no [protótipo](prototipo.md). O servidor fica por trás: conecta ao WhatsApp, guarda as conversas e controla os usuários.

## Funções prontas

- Primeiro acesso, login por nome de usuário e assinatura de cada atendente.
- Cadastro de atendentes e conexão do WhatsApp por QR Code, só para o administrador.
- Lista com filtros, busca por nome, telefone ou mensagem, e tempo de espera.
- Conversa ao vivo, com texto, fotos, arquivos, áudio gravado e notas internas.
- Assumir, transferir com recado, encerrar e reabrir. Responder a uma conversa sem responsável a atribui a quem respondeu.
- Corte, giro e legenda da foto antes de enviar. Aceita foto escolhida, colada com Ctrl+V ou arrastada para a conversa.
- Dados do contato, observações da equipe e mídias da conversa.
- Painel de quem atende quem.
- Etiquetas do WhatsApp na lista, na conversa e no contato, com filtro. São marcadas no celular.
- Troca de senha pelo próprio atendente.
- Configurações: estado da conexão, alerta de espera, som e atendentes.
- Mensagens enviadas pelo aparelho aparecem como **Celular**.

## O que falta

| Função | Situação |
| --- | --- |
| Ligações | Dependem de licença paga ou de desenvolvimento próprio |
| Mídias de todas as conversas | O servidor não tem essa consulta pronta; por enquanto, só por conversa |

## Arquivos

| Arquivo | Função |
| --- | --- |
| `index.html`, `app.css` | Página e visual |
| `logo.png`, `logo-escura.png`, `icone.svg` | Marca, nos temas claro e escuro, e ícone da aba |
| `app.js` | Funcionamento da tela |
| `api.js` | Sessão, chamadas ao servidor e tempo real |
| `texto.js` | Formatação do WhatsApp |
| `cortar.js` | Corte da foto antes de enviar |
| `ogg.js` | Prepara o áudio gravado como mensagem de voz |

Não há etapa de montagem: basta salvar o arquivo e recarregar a página.

## Prévia

`previa/nacional-crm-previa.html` junta a tela real e o servidor simulado de `previa/servidor.js`. Depois de mudar a tela, gere de novo:

```bash
node previa/montar.mjs
```

Na prévia, a gravação usa um som de teste, e nada sai da página.
