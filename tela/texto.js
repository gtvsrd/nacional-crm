// Formatação de textos. O servidor guarda Markdown; o WhatsApp usa os próprios sinais.
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`);

// Protege o que foi digitado para chegar ao WhatsApp exatamente igual.
export const proteger = s => s
  .replace(/[\\*_`[\]<&]/g, '\\$&')
  .replace(/^(\s{0,3})([#>+=-])/gm, '$1\\$2')
  .replace(/^(\s{0,3}\d+)([.)])/gm, '$1\\$2')
  .replace(/^[ \t]{4,}/gm, '   ');

export const assinar = nome => `**${proteger(nome)}:**`;
export const nomeDaAssinatura = s => limpar(s || '').replace(/^\*+|\*+$/g, '').replace(/:$/, '').trim();

// Volta do Markdown para o texto como aparece no WhatsApp.
const limpar = s => String(s ?? '').replace(/\*\*/g, '*').replace(/ +\n/g, '\n').replace(/\\([!-/:-@[-`{-~])/g, '$1');
export const resumo = s => limpar(s).replace(/(^|\s)[*_~](\S(?:[^\n]*?\S)?)[*_~](?=$|[\s.,!?:;])/g, '$1$2').replace(/\s+/g, ' ').trim();

// Igual ao que foi digitado, com as quebras de linha.
export const resumoFiel = s => limpar(s).trim();

export function formatar(s) {
  const links = [];
  let t = esc(limpar(s)).replace(/https?:\/\/[^\s]+/g, u => {
    const fim = u.match(/[.,!?)]+$/)?.[0] ?? '', url = fim ? u.slice(0, -fim.length) : u;
    links.push(`<a href="${url}" target="_blank" rel="noopener noreferrer">${url}</a>`);
    return `\uE000${links.length - 1}\uE001${fim}`;
  });
  for (const [sinal, tag] of [['\\*', 'strong'], ['_', 'em'], ['~', 's'], ['`', 'code']])
    t = t.replace(new RegExp(`(^|[\\s(>])${sinal}(\\S(?:[^\\n]*?\\S)?)${sinal}(?=$|[\\s.,!?:;)<])`, 'gm'), `$1<${tag}>$2</${tag}>`);
  return t.replace(/\uE000(\d+)\uE001/g, (_, i) => links[i]);
}
