// Lê e grava contatos no formato .vcf, o que os celulares usam para exportar a agenda.
const escapar = s => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
export const gravarVcf = lista => lista.map(c => `BEGIN:VCARD\r\nVERSION:3.0\r\nN:;${escapar(c.nome)};;;\r\nFN:${escapar(c.nome)}\r\nTEL;TYPE=CELL:+${c.telefone.replace(/\D/g, '')}\r\nEND:VCARD\r\n`).join('');

// Android antigo grava os acentos como =C3=A3 e quebra a linha com um = no fim.
const acentos = (v, cs) => {
  const b = []; for (let i = 0; i < v.length; i++) { const h = v[i] === '=' && /^[0-9A-F]{2}$/i.test(v.slice(i + 1, i + 3)); if (h) { b.push(parseInt(v.slice(i + 1, i + 3), 16)); i += 2; } else b.push(...new TextEncoder().encode(v[i])); }
  try { return new TextDecoder(cs || 'utf-8').decode(new Uint8Array(b)); } catch { return new TextDecoder().decode(new Uint8Array(b)); }
};
const limpar = v => v.replace(/\\n/gi, ' ').replace(/\\([,;\\:])/g, '$1').trim();

// Devolve o número com 55, ou nada quando falta o DDD.
export function numero(t) {
  const mais = t.trim().startsWith('+'); let n = t.replace(/\D/g, '');
  if (mais) return n.length >= 11 && n.length <= 15 ? n : null;
  if (n.startsWith('00')) n = n.slice(2);
  if (n[0] === '0') { n = n.slice(1); if (n.length === 12 || n.length === 13) n = n.slice(2); } // 0 + operadora + DDD
  if (n.length === 10 || n.length === 11) return `55${n}`;
  return /^55\d{10,11}$/.test(n) ? n : null;
}
export function lerVcf(texto) {
  const linhas = []; let qp = false;
  for (const l of texto.split(/\r?\n/)) {
    if (qp) linhas[linhas.length - 1] = linhas.at(-1).slice(0, -1) + l;
    else if (/^[ \t]/.test(l) && linhas.length) linhas[linhas.length - 1] += l.slice(1);
    else linhas.push(l);
    qp = /ENCODING=QUOTED-PRINTABLE/i.test(linhas.at(-1)) && l.endsWith('=');
  }
  const contatos = new Map(); let sem = 0, c = null;
  for (const l of linhas) {
    if (/^BEGIN:VCARD/i.test(l)) c = { fn: '', n: '', org: '', tel: [] };
    else if (/^END:VCARD/i.test(l) && c) {
      const nome = c.fn || c.n || c.org;
      for (const t of c.tel) { const n = numero(t); if (n && nome) contatos.set(n, { nome, telefone: n }); else if (!n) sem++; }
      c = null;
    } else if (c) {
      const i = l.indexOf(':'); if (i < 0) continue;
      const [chave, ...ps] = l.slice(0, i).split(';'), tipo = chave.split('.').pop().toUpperCase(); let v = l.slice(i + 1);
      if (ps.some(p => /QUOTED-PRINTABLE/i.test(p))) v = acentos(v, ps.find(p => /^CHARSET=/i.test(p))?.split('=')[1]);
      if (tipo === 'FN') c.fn ||= limpar(v);
      else if (tipo === 'N') { const [s, p, m] = v.split(/(?<!\\);/).map(limpar); c.n ||= [p, m, s].filter(Boolean).join(' '); }
      else if (tipo === 'ORG') c.org ||= limpar(v.split(';')[0]);
      else if (tipo === 'TEL') c.tel.push(v.replace(/^tel:/i, ''));
    }
  }
  return { contatos: [...contatos.values()], sem };
}
