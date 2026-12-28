// Troca a embalagem da gravação de WebM para Ogg, sem recomprimir o som.
// O WhatsApp só mostra como mensagem de voz o Opus em Ogg, e o Chrome grava Opus em WebM.
// (A conversão do Chatwoot 4.21 falha com "closed stream", por isso é feita aqui.)
const CONTEINERES = new Set([0x18538067, 0x1F43B675, 0x1654AE6B, 0xAE, 0xA0]); // Segment, Cluster, Tracks, TrackEntry, BlockGroup

function lerWebm(b) {
  const pacotes = []; let cabeca = null, i = 0;
  const vint = manter => {
    let n = 1, mascara = 0x80;
    while (n <= 8 && !(b[i] & mascara)) { n++; mascara >>= 1; }
    if (n > 8) throw new Error('Gravação inválida');
    let v = manter ? b[i] : b[i] & (mascara - 1), desconhecido = !manter && (b[i] & (mascara - 1)) === mascara - 1;
    for (let k = 1; k < n; k++) { v = v * 256 + b[i + k]; desconhecido &&= b[i + k] === 255; }
    i += n; return desconhecido ? Infinity : v;
  };
  while (i < b.length) {
    const id = vint(true), tam = vint(false);
    if (CONTEINERES.has(id)) continue;
    const fim = i + tam;
    if (fim > b.length) break;
    if (id === 0x63A2) cabeca = b.slice(i, fim); // CodecPrivate = OpusHead
    if (id === 0xA3 || id === 0xA1) pacotes.push(b.subarray(i + 4, fim)); // SimpleBlock ou Block
    i = fim;
  }
  if (!pacotes.length || !cabeca) throw new Error('Gravação vazia');
  return { cabeca, pacotes };
}

function amostras(p) {
  const c = p[0] >> 3, ms = c < 12 ? [10, 20, 40, 60][c & 3] : c < 16 ? [10, 20][c & 1] : [2.5, 5, 10, 20][c & 3];
  return ms * 48 * [1, 2, 2, p[1] & 63][p[0] & 3];
}

const TABELA = Uint32Array.from({ length: 256 }, (_, n) => { let r = n << 24; for (let k = 0; k < 8; k++) r = r & 0x80000000 ? (r << 1) ^ 0x04C11DB7 : r << 1; return r >>> 0; });

export async function paraOgg(blob) {
  const { cabeca, pacotes } = lerWebm(new Uint8Array(await blob.arrayBuffer()));
  const serie = crypto.getRandomValues(new Uint32Array(1))[0], paginas = [];
  const pagina = (lista, posicao, marca) => {
    const seg = lista.flatMap(p => [...Array(Math.floor(p.length / 255)).fill(255), p.length % 255]);
    const b = new Uint8Array(27 + seg.length + lista.reduce((n, p) => n + p.length, 0)), v = new DataView(b.buffer);
    b.set([79, 103, 103, 83, 0, marca]); v.setBigUint64(6, BigInt(posicao), true); v.setUint32(14, serie, true); v.setUint32(18, paginas.length, true);
    b[26] = seg.length; b.set(seg, 27);
    let i = 27 + seg.length; for (const p of lista) { b.set(p, i); i += p.length; }
    let crc = 0; for (const x of b) crc = ((crc << 8) ^ TABELA[(crc >>> 24) ^ x]) >>> 0;
    v.setUint32(22, crc, true); paginas.push(b);
  };
  pagina([cabeca], 0, 2);
  pagina([new TextEncoder().encode('OpusTags\u0003\0\0\0CRM\0\0\0\0')], 0, 0);
  let lote = [], segs = 0, pos = 0;
  pacotes.forEach((p, k) => {
    const n = Math.floor(p.length / 255) + 1;
    if (segs + n > 255 || lote.length === 50) { pagina(lote, pos, 0); lote = []; segs = 0; }
    lote.push(p); segs += n; pos += amostras(p);
    if (k === pacotes.length - 1) pagina(lote, pos, 4);
  });
  return new Blob(paginas, { type: 'audio/ogg' });
}
