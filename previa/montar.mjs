// Junta a tela real e o servidor simulado num arquivo só. Uso: node previa/montar.mjs
import { readFileSync, writeFileSync } from 'node:fs';
const ler = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const modulo = (nome, f) => {
  const s = ler(f), nomes = [...s.matchAll(/^export (?:async )?(?:const|function|class) (\w+)/gm)].map(m => m[1]);
  const corpo = s.replace(/^import \{(.+?)\} from '\.\/(\w+)\.js';$/gm, (_, i, m) => `const {${i}} = mod_${m};`).replace(/^export /gm, '');
  return `const mod_${nome} = (() => {\n${corpo}\nreturn { ${nomes.join(', ')} };\n})();\n`;
};
const js = modulo('texto', 'tela/texto.js') + modulo('ogg', 'tela/ogg.js') + modulo('cortar', 'tela/cortar.js') + modulo('emoji', 'tela/emoji.js') + modulo('vcf', 'tela/vcf.js') + modulo('voz', 'previa/voz.js') + modulo('ligacoes', 'tela/ligacoes.js') + modulo('api', 'previa/servidor.js') + modulo('app', 'tela/app.js').replace("icon: '/crm/icone.svg', ", '');
const rodape = `<div class="rod"><label>Prévia <select id="pv-quem"></select></label><button id="pv-msg">Simular mensagem</button><button id="pv-lig">Simular ligação</button><button id="pv-colega">Colega assume</button><button id="pv-et">Etiquetar no celular</button><button id="pv-queda">Derrubar servidor</button></div>\n</div>\n\n<dialog id="d-perfil">`;
const img = f => `data:image/png;base64,${readFileSync(new URL(`../tela/${f}`, import.meta.url)).toString('base64')}`;
const css = `${ler('tela/app.css')}\n.rod{font-size:13px;color:var(--mute);text-align:center;padding:4px 12px;border-top:1px solid var(--line);flex:none}.rod button,.rod select{min-height:28px;font-size:13px;padding:0 10px;margin:2px 3px;border:1px solid var(--line);border-radius:8px;background:var(--bg)}`;
let h = ler('tela/index.html')
  .replace('<title>Nacional CRM</title>', '<title>Prévia do Nacional CRM</title>\n<meta name="claude:search" content="Prévia do Nacional CRM para testar no navegador, com servidor simulado e dados fictícios. Lista de conversas, conversa ao vivo, contato, painel de quem atende quem e configurações. Permite assumir, transferir, encerrar, responder com assinatura, gravar áudio e simular mensagens.">')
  .replace('<link rel="icon" type="image/svg+xml" href="/crm/icone.svg">\n', '')
  .replace('/crm/logo.png', () => img('logo.png')).replace('/crm/logo-escura.png', () => img('logo-escura.png'))
  .replace('<link rel="stylesheet" href="/crm/app.css">', () => `<style>${css}</style>`)
  .replace('<script type="module" src="/crm/app.js"></script>\n', '')
  .replace('</div>\n\n<dialog id="d-perfil">', () => rodape)
  .replace('</body>', () => `<script>\n${js.replaceAll('</script', '<\\/script')}</script>\n</body>`);
if (h.includes('/crm/') || !h.includes('pv-msg')) throw new Error('A página mudou de formato; revise o montar.mjs');
writeFileSync(new URL('nacional-crm-previa.html', import.meta.url), h);
