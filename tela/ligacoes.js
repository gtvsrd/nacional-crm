// Ligações: o cartão que toca, a ligação em andamento e o histórico.
// O servidor decide quem atende. Aqui, "minha" é a ligação que está neste computador.
import { abrirVoz } from './voz.js';

const D = {
  atender: '<path d="M6 3h3l2 5-2.500 1.500a12 12 0 0 0 6 6L16 13l5 2v3a3 3 0 0 1-3 3A15 15 0 0 1 3 6a3 3 0 0 1 3-3z"/>',
  desligar: '<path d="M2.500 14.500c0-6 19-6 19 0 0 1.500-.5 2.500-1.500 2.500l-3.500-.8c-.8-.2-1-.8-1-1.600v-1.800a15 15 0 0 0-7 0v1.800c0 .8-.2 1.400-1 1.600L4 17c-1 0-1.500-1-1.500-2.500z"/>',
  calar: '<path d="M6 16V11a6 6 0 0 1 9.500-4.900M18 11v5M4 16h16M10 20h4M4 4l16 16"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3"/>',
  mudo: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3M4 3l16 18"/>',
  recebida: '<path d="M18 6 7 17M7 8v9h9"/>',
  feita: '<path d="M6 18 17 7M8 7h9v9"/>',
  perdida: '<path d="M10 3.500H6v4M6 3.500l6 6 6-6M2.500 18c0-5.500 19-5.500 19 0 0 1.200-.6 2-1.500 2l-3-.7c-.8-.2-1-.7-1-1.400v-1.300a15 15 0 0 0-8 0v1.300c0 .7-.2 1.200-1 1.400L4 20c-.9 0-1.500-.8-1.500-2z"/>',
  todas: '<path d="M6 3h3l2 5-2.500 1.500a12 12 0 0 0 6 6L16 13l5 2v3a3 3 0 0 1-3 3A15 15 0 0 1 3 6a3 3 0 0 1 3-3z"/>',
};
const FILTROS = { todas: 'Todas', perdidas: 'Perdidas', recebidas: 'Recebidas', feitas: 'Feitas' };
const DESENHO = { todas: 'todas', perdidas: 'perdida', recebidas: 'recebida', feitas: 'feita' };
const FRASE = { atendida: 'Atendida', celular: 'Atendida no celular', perdida: 'Perdida', recusada: 'Recusada', sem_resposta: 'Sem resposta', falhou: 'Não completou' };

export function criarLigacoes({ $, S, api, adeus, esc, av, agente, hora, dia, hoje, seg, bt, quantia, pintar, tentar, avisar, confirmar, notificar, guardado, abrir, desenhar, admin }) {
  const L = { vivas: new Map(), minha: null, voz: null, mudo: false, caladas: new Set(), itens: [], filtro: 'todas', prox: null, pronto: false, pendentes: 0, sel: null, nota: null };
  const ico = d => `<svg viewBox="0 0 24 24">${D[d]}</svg>`;
  const redondo = (acao, d, nome, cor = '', extra = '') => `<button class="rd ${cor}" data-l="${acao}" title="${nome}" aria-label="${nome}" ${extra}>${ico(d)}</button>`;
  const tempo = l => seg(Math.max(0, Math.floor(Date.now() / 1000 - l.atendida)));
  const ocupado = () => !!(L.voz || L.minha);

  /* ---------- toque ---------- */
  let audio, relogio;
  function nota(freq, t) {
    const o = audio.createOscillator(), g = audio.createGain();
    o.frequency.value = freq; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.16, t + 0.03); g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.55);
  }
  const tocando = () => [...L.vivas.values()].filter(l => l.situacao === 'tocando' && l.direcao === 'recebida' && l.id !== L.minha && S.toca && !L.caladas.has(l.id));
  function toque() {
    // Quem já está em ligação vê o cartão, sem barulho no ouvido.
    const deve = tocando().length && !ocupado();
    if (!deve) { clearInterval(relogio); relogio = null; return; }
    if (relogio) return;
    const vez = () => { try { audio ??= new AudioContext(); audio.resume(); const t = audio.currentTime + 0.05; [659, 784, 659, 784].forEach((f, i) => nota(f, t + i * 0.28)); } catch { /* o navegador só libera som depois do primeiro clique */ } };
    vez(); relogio = setInterval(vez, 3000);
  }

  /* ---------- cartões ---------- */
  function cartoes() {
    const minha = L.vivas.get(L.minha);
    const linhas = tocando().map(l => {
      const dono = l.responsavel && l.responsavel !== S.eu.id ? `<span class="quem">${esc(agente(l.responsavel))}</span>` : '';
      // Sem voz para o navegador (vídeo ou servidor sem a porta), só o celular atende.
      const atende = l.sdp ? redondo('atender', 'atender', ocupado() ? 'Encerre a ligação atual para atender' : 'Atender', 'verde', ocupado() ? 'disabled' : '') : '';
      return `<div class="lcard toca" data-id="${l.id}">${av(l.nome, l.contato ?? 0, l.foto)}<div class="q"><b>${esc(l.nome)}</b><span>${l.sdp ? '' : `${l.video ? 'Vídeo' : 'Voz'}, só no celular `}${dono || (l.sdp ? esc(l.telefone && l.telefone !== l.nome ? l.telefone : 'Ligando') : '')}</span></div>${redondo('calar', 'calar', 'Silenciar neste computador')}${redondo('recusar', 'desligar', 'Recusar para todos', 'verm')}${atende}</div>`;
    });
    // A ligação em andamento é uma faixa no topo, que empurra a tela em vez de cobrir os botões.
    const l = L.voz || minha ? minha ?? L.ligando : null;
    pintar($('emlig'), l ? `<button class="q" data-l="ver">${ico('atender')}<b>${esc(l.nome)}</b><span class="relogio">${l.situacao === 'em_curso' ? tempo(l) : 'Chamando…'}</span></button>${redondo('mudo', L.mudo ? 'mudo' : 'mic', L.mudo ? 'Ligar o microfone' : 'Desligar o microfone', L.mudo ? 'on' : '')}${redondo('encerrar', 'desligar', 'Encerrar', 'verm')}` : ''); $('emlig').hidden = !l;
    pintar($('chamadas'), linhas.join('')); $('chamadas').hidden = !linhas.length;
    toque(); titulo();
  }
  // O nome de quem liga vai para a aba, para aparecer mesmo com outra janela na frente.
  function titulo() { const l = tocando()[0]; if (l && !ocupado()) document.title = `${l.nome} está ligando`; }
  setInterval(() => { const l = L.vivas.get(L.minha), r = $('emlig').querySelector('.relogio'); if (l?.situacao === 'em_curso' && r) r.textContent = tempo(l); }, 500);
  setInterval(() => { if (S.eu && L.minha && L.vivas.get(L.minha)?.situacao === 'em_curso') api('POST', `ligacoes/${L.minha}/sinal`).catch(() => {}); }, 20000);

  /* ---------- ligação deste computador ---------- */
  function largar() { L.voz?.fechar(); L.voz = L.minha = L.ligando = null; L.mudo = false; }
  const caiu = () => { const id = L.minha; largar(); avisar('A ligação caiu'); if (id) api('POST', `ligacoes/${id}/encerrar`).catch(() => {}); cartoes(); };
  const opcoes = () => ({ mic: guardado('crm_mic-lig', ''), fone: guardado('crm_fone', ''), aoCair: caiu });
  async function atender(id) {
    const l = L.vivas.get(id); if (!l || ocupado()) return;
    L.minha = id; cartoes();
    try {
      const voz = await abrirVoz({ oferta: l.sdp, ...opcoes() });
      if (L.minha !== id) { voz.fechar(); return; } // terminou enquanto o microfone abria
      L.voz = voz;
      const r = await api('POST', `ligacoes/${id}/atender`, { sdp: voz.sdp });
      if (L.minha !== id) return;
      L.vivas.set(id, { ...l, ...r }); cartoes(); desenhar();
      if (l.conversa) abrir(l.conversa);
    } catch (e) { if (L.minha === id) largar(); avisar(e.message); cartoes(); }
  }
  async function ligar(c) {
    if (ocupado()) return avisar('Você já está em uma ligação');
    L.ligando = { nome: c.nome, contato: c.contato, foto: c.foto, conversa: c.id, situacao: 'tocando' };
    L.voz = { fechar() {}, mudo() {} }; cartoes(); desenhar(); // guarda o lugar enquanto o microfone abre
    const vez = L.voz;
    try {
      const voz = await abrirVoz(opcoes());
      if (L.voz !== vez) { voz.fechar(); return; }
      L.voz = voz; voz.mudo(L.mudo);
      const r = await api('POST', 'ligacoes', { conversa: c.id, sdp: voz.sdp });
      if (L.voz !== voz) { api('POST', `ligacoes/${r.id}/encerrar`).catch(() => {}); return; } // desistiu antes de tocar
      if (r.situacao === 'fim') return;
      L.minha = r.id; if (!L.vivas.has(r.id)) L.vivas.set(r.id, r);
    } catch (e) { if (L.voz) largar(); avisar(e.message); }
    cartoes(); desenhar();
  }
  async function encerrar() {
    const id = L.minha; largar(); if (id) L.vivas.delete(id); cartoes(); desenhar();
    if (id) await tentar(() => api('POST', `ligacoes/${id}/encerrar`));
  }

  /* ---------- avisos do servidor ---------- */
  function evento(nome, d) {
    if ('pendentes' in d) L.pendentes = d.pendentes;
    if (nome === 'ligacoes') { if (S.tela === 'ligacoes') carregar(true); return desenhar(); }
    const antes = L.vivas.get(d.id);
    if (d.situacao === 'fim') {
      L.vivas.delete(d.id); L.caladas.delete(d.id);
      if (L.minha === d.id) { largar(); avisar(d.resultado === 'atendida' ? `Ligação encerrada, ${seg(d.duracao ?? 0)}` : { recusada: 'O cliente recusou', sem_resposta: 'O cliente não atendeu', celular: 'Atendida no celular' }[d.resultado] ?? 'A ligação terminou'); }
      guardarItem(d);
    } else {
      if (!antes && d.situacao === 'em_curso' && d.atendente === S.eu.id && L.minha !== d.id) L.outroPc = d.id;
      const l = { ...antes, ...d }; L.vivas.set(d.id, l);
      if (d.direcao === 'feita' && d.atendente === S.eu.id && L.voz && !L.minha && L.ligando) L.minha = d.id;
      if (L.minha === d.id) {
        // O servidor não conseguiu atender, e o cliente continua chamando.
        if (d.direcao === 'recebida' && d.situacao === 'tocando' && antes?.situacao === 'em_curso') { largar(); avisar('Não foi possível atender. O cliente continua chamando'); }
        if (d.direcao === 'feita' && d.sdp && L.voz && !L.voz.ouvida) { L.voz.ouvida = true; L.voz.responder(d.sdp).catch(caiu); }
      }
      if (!antes && d.situacao === 'tocando' && d.direcao === 'recebida' && S.toca && !document.hasFocus()) notificar(d.nome, 'Ligando agora', d.conversa);
    }
    cartoes(); desenhar();
  }
  // Ao abrir o CRM ou voltar de uma queda da rede.
  async function retomar() {
    const r = await api('GET', 'ligacoes/ativas'); L.pendentes = r.pendentes;
    const vivas = new Map(r.payload.map(l => [l.id, l]));
    if (L.minha && !vivas.has(L.minha)) { largar(); avisar('A ligação terminou'); }
    L.vivas = vivas; r.payload.forEach(l => evento('ligacao', l));
    if (S.tela === 'ligacoes') carregar(true);
    cartoes(); desenhar();
  }
  function parar() { largar(); L.vivas.clear(); L.itens = []; L.pronto = false; cartoes(); }

  /* ---------- histórico ---------- */
  const cabe = l => L.filtro === 'todas' || (L.filtro === 'perdidas' ? l.resultado === 'perdida' : l.direcao === L.filtro.slice(0, -1));
  function guardarItem(l) {
    if (!L.pronto) return;
    const i = L.itens.findIndex(x => x.id === l.id);
    if (i >= 0) L.itens[i] = l; else if (cabe(l)) L.itens = [l, ...L.itens].sort((a, b) => b.id - a.id);
  }
  async function carregar(calado) {
    if (!calado) { L.itens = []; L.pronto = false; lista(); }
    const f = L.filtro, r = await tentar(() => api('GET', `ligacoes?filtro=${f}`));
    if (!r || f !== L.filtro) return;
    Object.assign(L, { itens: r.payload, prox: r.proxima, pendentes: r.pendentes, pronto: true }); lista(); desenhar();
  }
  async function mais() {
    const f = L.filtro, p = L.prox; if (!p || L.indo) return;
    L.indo = true; const r = await tentar(() => api('GET', `ligacoes?filtro=${f}&antes=${p}`)); L.indo = false;
    if (r && f === L.filtro) { L.itens.push(...r.payload); L.prox = r.proxima; lista(); }
  }
  function linha(l) {
    const viva = l.situacao !== 'fim', perdida = l.resultado === 'perdida', aberta = L.sel === l.id && !viva;
    const cor = perdida ? 'sem' : ['recusada', 'sem_resposta', 'falhou'].includes(l.resultado) ? '' : 'bom';
    const frase = viva ? (l.situacao === 'tocando' ? 'Chamando' : 'Em ligação') : l.resultado === 'atendida' ? seg(l.duracao ?? 0) : FRASE[l.resultado];
    const acoes = aberta ? `<div class="lac">${l.telefone ? `<button class="bt" data-h="ligar" title="Ligar" aria-label="Ligar">${ico('atender')}</button>` : ''}${perdida ? bt('certo', l.resolvida ? 'Voltar a pendente' : 'Marcar como resolvida', 'data-h="resolver"', l.resolvida ? 'on' : '') : ''}${bt('lapis', 'Anotar', 'data-h="nota"')}${admin() ? bt('lixo', 'Apagar', 'data-h="apagar"', 'fora') : ''}</div>` : '';
    const nota = aberta && L.nota !== null ? `<textarea id="l-nota" maxlength="1000" aria-label="Anotação" placeholder="Anotação">${esc(L.nota)}</textarea>` : l.nota ? `<p class="lnota" title="${esc(l.nota_por ?? '')}">${esc(l.nota)}</p>` : '';
    return `<div class="lg" data-id="${l.id}" aria-current="${aberta}"><button class="conv" data-h="abrir">${av(l.nome, l.contato ?? 0, l.foto)}<div><div class="lin"><b>${esc(l.nome)}</b><span class="hr">${hoje(l.inicio * 1000) ? hora(l.inicio * 1000) : `${dia(l.inicio * 1000)} ${hora(l.inicio * 1000)}`}</span></div><div class="lin"><span class="sinal ${perdida && l.resolvida ? '' : cor}" title="${l.direcao === 'feita' ? 'Feita' : 'Recebida'}${l.resolvida ? `, resolvida por ${esc(l.resolvida_por ?? '')}` : ''}">${ico(perdida ? 'perdida' : l.direcao)}${l.video ? 'Vídeo, ' : ''}${frase}${l.resolvida ? '<svg viewBox="0 0 24 24"><path d="m4 12.500 5 5L20 6.500"/></svg>' : ''}</span>${l.por ? `<span class="quem">${esc(l.por)}</span>` : ''}</div></div></button>${acoes}${nota}</div>`;
  }
  function lista() {
    pintar($('l-filtros'), Object.entries(FILTROS).map(([k, n]) => `<button data-f="${k}" title="${n}" aria-label="${n}" aria-pressed="${L.filtro === k}"><i>${ico(DESENHO[k])}${k === 'perdidas' && L.pendentes ? quantia(L.pendentes) : ''}</i></button>`).join(''));
    $('l-qual').textContent = FILTROS[L.filtro];
    if (document.activeElement?.id === 'l-nota') return; // não apaga o que está sendo escrito
    const vivas = L.filtro === 'todas' ? [...L.vivas.values()].filter(l => l.situacao === 'em_curso') : [];
    pintar($('l-lista'), [...vivas, ...L.itens].map(linha).join('') || `<p class="vazio">${L.pronto ? 'Nenhuma ligação' : 'Carregando…'}</p>`);
  }
  async function salvarNota(l, texto) {
    L.nota = null;
    if (texto.trim() !== (l.nota ?? '')) { const r = await tentar(() => api('PUT', `ligacoes/${l.id}`, { nota: texto })); if (r) guardarItem(r); }
    lista();
  }

  /* ---------- cliques ---------- */
  $('chamadas').onclick = $('emlig').onclick = e => {
    const a = e.target.closest('[data-l]')?.dataset.l, id = +e.target.closest('.lcard')?.dataset.id; if (!a) return;
    if (a === 'atender') atender(id);
    if (a === 'calar') { L.caladas.add(id); cartoes(); }
    if (a === 'recusar') tentar(() => api('POST', `ligacoes/${id}/recusar`));
    if (a === 'encerrar') encerrar();
    if (a === 'mudo') { L.mudo = !L.mudo; L.voz?.mudo(L.mudo); cartoes(); }
    if (a === 'ver') { const c = (L.vivas.get(L.minha) ?? L.ligando)?.conversa; if (c) abrir(c); }
  };
  $('l-filtros').onclick = e => { const f = e.target.closest('[data-f]')?.dataset.f; if (f) { L.filtro = f; L.sel = L.nota = null; carregar(); } };
  $('l-lista').onscroll = () => { const x = $('l-lista'); if (x.scrollHeight - x.scrollTop - x.clientHeight < 300) mais(); };
  $('l-lista').onclick = e => {
    const h = e.target.closest('[data-h]')?.dataset.h, id = +e.target.closest('.lg')?.dataset.id; if (!h) return;
    const l = L.itens.find(x => x.id === id) ?? L.vivas.get(id); if (!l) return;
    if (h === 'abrir') { L.sel = id; L.nota = null; lista(); if (l.conversa) tentar(() => abrir(l.conversa, true)); }
    if (h === 'ligar') ligar({ id: l.conversa, nome: l.nome, contato: l.contato, foto: l.foto });
    if (h === 'resolver') tentar(async () => { guardarItem(await api('PUT', `ligacoes/${id}`, { resolvida: !l.resolvida })); lista(); });
    if (h === 'nota') { L.nota = l.nota ?? ''; lista(); $('l-nota')?.focus(); }
    if (h === 'apagar') confirmar('Apagar ligação', 'Some do histórico para toda a equipe.', 'Apagar', async () => { await api('DELETE', `ligacoes/${id}`); L.itens = L.itens.filter(x => x.id !== id); L.sel = null; lista(); });
  };
  $('l-lista').addEventListener('focusout', e => { if (e.target.id === 'l-nota') { const v = e.target.value, l = L.itens.find(x => x.id === L.sel); setTimeout(() => l && L.nota !== null && salvarNota(l, v)); } });
  $('l-lista').addEventListener('keydown', e => { if (e.target.id !== 'l-nota') return; if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); e.target.blur(); } if (e.key === 'Escape') { L.nota = null; e.target.blur(); lista(); } });
  // Fechar o CRM derruba a ligação deste computador: o navegador pergunta antes.
  addEventListener('beforeunload', e => { if (ocupado()) e.preventDefault(); });
  addEventListener('pagehide', () => { if (L.minha) { adeus(`ligacoes/${L.minha}/encerrar`); largar(); } });

  return { evento, retomar, parar, carregar, lista, ligar, titulo, cartoes, ocupado, pendentes: () => L.pendentes };
}
