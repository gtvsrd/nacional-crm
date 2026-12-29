// Confere a foto antes de enviar: cortar, girar e escrever a legenda.
const $ = i => document.getElementById(i);
const prende = (v, a, b) => Math.min(b, Math.max(a, v));
let E = null; // foto aberta: bitmap, giro (quartos de volta), tamanho e corte, em pixels da foto já girada

function desenhar(ctx, { bmp, giro }) {
  ctx.rotate(giro * Math.PI / 2);
  ctx.drawImage(bmp, giro === 2 || giro === 3 ? -bmp.width : 0, giro === 1 || giro === 2 ? -bmp.height : 0);
}
function foto() {
  const deitada = E.giro % 2, k = prende(1, 320 / Math.max(E.bmp.width, E.bmp.height), 1600 / Math.max(E.bmp.width, E.bmp.height));
  E.L = deitada ? E.bmp.height : E.bmp.width; E.A = deitada ? E.bmp.width : E.bmp.height;
  const c = $('i-foto'), ctx = c.getContext('2d');
  c.width = Math.max(1, Math.round(E.L * k)); c.height = Math.max(1, Math.round(E.A * k));
  ctx.scale(k, k); ctx.imageSmoothingQuality = 'high'; desenhar(ctx, E);
}
const inteira = () => E.r.x < 1 && E.r.y < 1 && E.r.w > E.L - 1 && E.r.h > E.A - 1;
function moldura() {
  const { r, L, A } = E;
  for (const i of ['i-sombra', 'i-corte']) Object.assign($(i).style, { left: `${r.x / L * 100}%`, top: `${r.y / A * 100}%`, width: `${r.w / L * 100}%`, height: `${r.h / A * 100}%` });
  $('i-corte').classList.toggle('livre', inteira());
  $('i-tudo').disabled = inteira() && !E.giro;
}
async function resultado() {
  // Sem alteração, vai o arquivo original, com a qualidade que tinha.
  if (!E.r || (inteira() && !E.giro)) return E.arquivo;
  const x = Math.round(E.r.x), y = Math.round(E.r.y), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(E.r.x + E.r.w) - x); c.height = Math.max(1, Math.round(E.r.y + E.r.h) - y);
  const ctx = c.getContext('2d'), png = E.arquivo.type === 'image/png';
  if (!png) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); }
  ctx.translate(-x, -y); desenhar(ctx, E);
  const b = await new Promise(ok => c.toBlob(ok, png ? 'image/png' : 'image/jpeg', .92));
  if (!b) throw new Error('Não foi possível cortar esta foto');
  return new File([b], `${E.arquivo.name.replace(/\.[^.]+$/, '') || 'foto'}.${png ? 'png' : 'jpg'}`, { type: b.type });
}

let F = [], tirar = () => {}; // fotos abertas nesta janela
function mostrar(n) {
  E = F[n]; foto(); E.r ??= { x: 0, y: 0, w: E.L, h: E.A }; moldura();
  const varias = F.length > 1;
  $('d-img').classList.toggle('varias', varias); $('i-tiras').hidden = $('i-tira').hidden = !varias;
  $('i-tiras').replaceChildren(...F.map((f, k) => {
    const b = document.createElement('button'), i = new Image();
    b.type = 'button'; b.setAttribute('aria-label', `Foto ${k + 1} de ${F.length}`); b.setAttribute('aria-current', f === E); i.src = f.url; i.alt = ''; b.append(i); b.onclick = () => mostrar(k); return b;
  }));
}
// Devolve { arquivos, texto, enviar }. Formato que o navegador não abre segue como veio.
export async function recortar(arquivos, texto, titulo) {
  const crus = []; F = [];
  for (const arquivo of arquivos) {
    try { F.push({ arquivo, bmp: await createImageBitmap(arquivo), giro: 0, url: URL.createObjectURL(arquivo) }); } catch { crus.push(arquivo); }
  }
  if (!F.length) return { arquivos: crus, texto, enviar: true };
  mostrar(0);
  $('i-tit').textContent = F.length > 1 ? `${titulo}, ${F.length} fotos` : titulo; $('i-leg').value = texto; $('i-env').disabled = false; $('i-erro').textContent = '';
  tirar = () => { const n = F.indexOf(E), [f] = F.splice(n, 1); f.bmp.close(); URL.revokeObjectURL(f.url); $('i-tit').textContent = F.length > 1 ? `${titulo}, ${F.length} fotos` : titulo; mostrar(Math.min(n, F.length - 1)); };
  return new Promise(fim => {
    let saida = null;
    $('i-form').onsubmit = async e => {
      e.preventDefault();
      if ($('i-env').disabled) return;
      $('i-env').disabled = true;
      try { const prontas = []; for (E of F) prontas.push(await resultado()); saida = [...prontas, ...crus]; $('d-img').close(); } catch (x) { $('i-erro').textContent = x.message; $('i-env').disabled = false; }
    };
    $('d-img').onclose = () => { F.forEach(f => { f.bmp.close(); URL.revokeObjectURL(f.url); }); F = []; E = null; fim({ arquivos: saida, texto: $('i-leg').value.trim(), enviar: !!saida }); };
    $('d-img').showModal(); $('i-leg').focus();
  });
}

$('i-tira').onclick = () => tirar();
$('i-x').onclick = () => $('d-img').close();
$('i-leg').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('i-form').requestSubmit(); } };
$('i-gira').onclick = () => {
  const { r, A } = E;
  E.r = { x: A - r.y - r.h, y: r.x, w: r.h, h: r.w }; E.giro = (E.giro + 1) % 4; foto(); moldura();
};
$('i-tudo').onclick = () => { E.giro = 0; foto(); E.r = { x: 0, y: 0, w: E.L, h: E.A }; moldura(); };

/* Alças mudam o tamanho; dentro do corte, arrasta; fora dele, ou com a foto inteira, começa um corte novo. */
$('i-quadro').onpointerdown = e => {
  if (e.button || !E || E.puxa) return;
  e.preventDefault(); $('i-corte').focus({ preventScroll: true });
  const q = $('i-quadro'), caixa = q.getBoundingClientRect(), kx = E.L / caixa.width, ky = E.A / caixa.height, r0 = E.r;
  const em = v => [(v.clientX - caixa.left) * kx, (v.clientY - caixa.top) * ky];
  const [px, py] = em(e), alca = e.target.dataset.p, novo = !alca && (e.target.id !== 'i-corte' || inteira());
  const mw = Math.min(E.L, 32 * kx), mh = Math.min(E.A, 32 * ky), dir = r0.x + r0.w, baixo = r0.y + r0.h;
  E.puxa = true; q.setPointerCapture(e.pointerId);
  q.onpointermove = v => {
    if (!E || v.pointerId !== e.pointerId) return;
    const [x, y] = em(v), dx = x - px, dy = y - py;
    if (novo) {
      const a = prende(px, 0, E.L), b = prende(x, 0, E.L), c = prende(py, 0, E.A), d = prende(y, 0, E.A);
      E.r = Math.abs(a - b) < mw || Math.abs(c - d) < mh ? r0 : { x: Math.min(a, b), y: Math.min(c, d), w: Math.abs(a - b), h: Math.abs(c - d) };
    } else if (!alca) E.r = { ...r0, x: prende(r0.x + dx, 0, E.L - r0.w), y: prende(r0.y + dy, 0, E.A - r0.h) };
    else {
      const x0 = alca.includes('w') ? prende(r0.x + dx, 0, dir - mw) : r0.x, x1 = alca.includes('e') ? prende(dir + dx, r0.x + mw, E.L) : dir;
      const y0 = alca.includes('n') ? prende(r0.y + dy, 0, baixo - mh) : r0.y, y1 = alca.includes('s') ? prende(baixo + dy, r0.y + mh, E.A) : baixo;
      E.r = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    }
    moldura();
  };
  q.onpointerup = q.onpointercancel = v => { if (v.pointerId !== e.pointerId) return; q.onpointermove = q.onpointerup = q.onpointercancel = null; if (E) E.puxa = false; };
};
$('i-corte').onkeydown = e => {
  const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!d) return;
  e.preventDefault();
  const p = Math.max(E.L, E.A) / 50, r = E.r, m = Math.min(E.L, E.A, 2 * p);
  E.r = e.shiftKey ? { ...r, w: prende(r.w + d[0] * p, Math.min(m, r.w), E.L - r.x), h: prende(r.h + d[1] * p, Math.min(m, r.h), E.A - r.y) }
    : { ...r, x: prende(r.x + d[0] * p, 0, E.L - r.w), y: prende(r.y + d[1] * p, 0, E.A - r.h) };
  moldura();
};
