import { api, adeus, entrar, primeiroAcesso, usuarioDe, quemSou, sair, ouvir, usarConta, aoPerderSessao, temSessao } from './api.js';
import { esc, proteger, assinar, nomeDaAssinatura, resumo, resumoFiel, formatar } from './texto.js';
import { paraOgg } from './ogg.js';
import { recortar } from './cortar.js';
import { escolher, posicionar } from './emoji.js';
import { gravarVcf, lerVcf } from './vcf.js';
import { aparelhos, liberarMicrofone } from './voz.js';
import { criarLigacoes } from './ligacoes.js';

const $ = i => document.getElementById(i);
const guardado = (k, v) => { try { return JSON.parse(localStorage.getItem(k)) ?? v; } catch { return v; } };
const guardar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem armazenamento, vale só até fechar */ } };
// Conversas e Ligações dividem a mesma página: só a coluna da esquerda muda.
const TELAS = ['conversas', 'contatos', 'midias', 'painel', 'config'];
// Sem escolha, vale o tema do computador.
const aplicarTema = t => { if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme; };
if (guardado('crm_tema', '')) aplicarTema(guardado('crm_tema', ''));
const S = {
  eu: null, ags: [], caixas: [], cs: new Map(), sel: null, msgs: [], antigas: false, contato: null, anexos: [],
  tela: 'conversas', filtro: 'abertas', lim: 60, nota: false, rascunhos: {}, info: innerWidth > 1180,
  ets: [], et: '', limite: guardado('crm_limite', 30), som: guardado('crm_som', true), toca: guardado('crm_toca', true), avisa: guardado('crm_avisa', false), agenda: { onde: '', q: '', itens: [], pagina: 1, pronto: false }, origem: null, resp: null, edit: null, citadas: new Map(), rap: [], mid: { tipo: 'fotos', itens: [], prox: null, pronto: false }, pagFim: 0, fimAcabou: false, achados: null, pronto: false,
};
let desligar = () => {};

/* ---------- ajudantes ---------- */
const cores = ['#1456d9', '#8a3ffc', '#b3420a', '#0b7285', '#a61e5b', '#4c5a14'];
const av = (nome, id, foto) => `<span class="av" style="background:${cores[id % 6]}">${foto ? `<img src="${esc(foto)}" alt="">` : esc(nome.split(/\s+/).map(p => p[0]).slice(0, 2).join(''))}</span>`;
const agente = id => S.ags.find(a => a.id === id)?.name ?? 'Outro atendente';
const dur = t => { const m = Math.max(0, Math.floor((Date.now() - t) / 6e4)); return m < 1 ? 'agora' : m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h ${m % 60 ? `${m % 60} min` : ''}`.trim() : `${Math.floor(m / 1440)} d`; };
const ha = t => { const d = dur(t); return d === 'agora' ? d : `há ${d}`; };
const hora = t => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const hoje = t => new Date(t).toDateString() === new Date().toDateString();
const dia = t => hoje(t) ? 'Hoje' : new Date(t).toDateString() === new Date(new Date().setDate(new Date().getDate() - 1)).toDateString() ? 'Ontem' : new Date(t).toLocaleDateString('pt-BR');
const seg = n => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
// Só mexe na página quando algo mudou, para não perder o foco nem interromper um áudio.
const pintar = (el, html) => { if (el.pintado !== html) { el.pintado = html; el.innerHTML = html; } };
let relogio;
const avisar = t => { $('aviso').textContent = t; $('aviso').hidden = false; clearTimeout(relogio); relogio = setTimeout(() => { $('aviso').hidden = true; }, 3500); };
const tentar = async f => { try { return await f(); } catch (e) { avisar(e.message); return undefined; } };

/* ---------- conversas ---------- */
// Contato novo chega batizado com o próprio número, sem o "+".
const chamar = p => (p.phone_number && p.name === p.phone_number.slice(1) ? p.phone_number : p.name || p.phone_number) || 'Sem nome';
const ler = j => {
  const ult = j.last_non_activity_message ?? j.messages?.at(-1);
  // Resposta dada pelo celular também encerra a espera, embora o servidor não a conte.
  const respondida = ult && ![0, 2].includes(ult.message_type) && !ult.private && !(j.waiting_since > ult.created_at); // aviso do sistema não é resposta, e uma ligação perdida depois da resposta conta de novo
  const p = j.meta?.sender ?? {}, a = j.meta?.assignee_type === 'AgentBot' ? null : j.meta?.assignee;
  return {
    id: j.id, contato: p.id, nome: chamar(p), tel: p.phone_number || '', foto: p.thumbnail || '',
    ag: a?.id ?? null, aberta: j.status !== 'resolved', novas: j.unread_count || 0, espera: respondida ? 0 : (j.waiting_since || 0) * 1000,
    ult, t: (j.last_activity_at || j.created_at) * 1000, caixa: j.inbox_id, et: j.labels || [],
  };
};
// Conversas de grupo ficam fora do CRM.
const por = j => { if (j?.id && j.meta && j.group_type !== 'group') S.cs.set(j.id, ler(j)); };
const st = c => !c.aberta ? 'fim' : c.ag === null ? 'sem' : c.espera ? 'esp' : 'ok';
const tarde = c => c.espera && Date.now() - c.espera >= S.limite * 6e4;
const ICONE = {
  abertas: '<path d="M4 5h16v11H9l-5 4z"/>',
  sem: '<circle cx="10" cy="8" r="4"/><path d="M3 20c.5-4 3.500-6 7-6 1.500 0 2.800.3 4 1M19.500 12.500v4M19.500 20v.01"/>',
  minhas: '<circle cx="12" cy="8" r="4"/><path d="M5 20c.5-4 3.500-6 7-6s6.500 2 7 6"/>',
  esp: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.500 2"/>',
  fim: '<path d="m4 12.500 5 5L20 6.500"/>',
};
// Botões do topo da conversa: só o ícone, com o nome na dica.
const ACAO = {
  Assumir: '<circle cx="9" cy="8" r="4"/><path d="M2 20c.5-4 3.500-6 7-6s6.500 2 7 6M19 8v6M16 11h6"/>',
  Transferir: '<path d="M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4"/>',
  Encerrar: '<circle cx="12" cy="12" r="9"/><path d="m8 12.500 3 3 5.500-6"/>',
  Ligar: '<path d="M6 3h3l2 5-2.500 1.500a12 12 0 0 0 6 6L16 13l5 2v3a3 3 0 0 1-3 3A15 15 0 0 1 3 6a3 3 0 0 1 3-3z"/>',
  Reabrir: '<path d="M4 12a8 8 0 1 0 2.500-5.800L4 8.500M4 4v4.500h4.500"/>',
};
// Botões das listas: só o ícone, com o nome na dica.
const BT = {
  mais: '<path d="M12 5v14M5 12h14"/>',
  lapis: '<path d="M4 20l1-4L16 5l3 3L8 19zM13.500 7.500l3 3"/>',
  lixo: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  volta: '<path d="M4 9h10a6 6 0 0 1 0 12H9M8 5 4 9l4 4"/>',
  busca: '<circle cx="11" cy="11" r="7"/><path d="m16.500 16.500 4 4"/>',
  tempo: '<path d="M4 12a8 8 0 1 0 2.500-5.800L4 8.500M4 4v4.500h4.500M12 8v4.500l3 2"/>',
  certo: '<path d="m4 12.500 5 5L20 6.500"/>',
  chave: '<circle cx="8" cy="15" r="4"/><path d="M11 12l8-8M16 7l3 3"/>',
};
const bt = (icone, nome, dado, cor = '') => `<button class="bt ${cor}" ${dado} title="${nome}" aria-label="${nome}"><svg viewBox="0 0 24 24">${BT[icone]}</svg></button>`;
const acao = (a, nome, forte) => `<button${forte ? ' class="go"' : ''} data-a="${a}" title="${nome}" aria-label="${nome}"><svg viewBox="0 0 24 24">${ACAO[nome]}</svg></button>`;
// Bolinha com número. A posição sai da medida do desenho dos algarismos, porque cada fonte sobra de um jeito em volta deles.
const regua = document.createElement('canvas').getContext('2d'), bolas = new Map();
// Toda bolinha de número da tela sai daqui, no mesmo tamanho e na mesma cor.
function quantia(n) {
  const alt = 16, corpo = 11, t = String(n), k = t;
  if (!bolas.has(k)) {
    // Medido 20 vezes maior, porque em letra pequena o navegador arredonda. A altura vem do 7, que não tem curva em cima nem embaixo.
    regua.font = `700 ${corpo * 20}px ${getComputedStyle(document.body).fontFamily}`;
    const m = regua.measureText(t), e = m.actualBoundingBoxLeft / 20, d = m.actualBoundingBoxRight / 20, l = Math.max(alt, 2 * Math.ceil((e + d + alt / 2) / 2));
    // O 1 sozinho tem o peso todo na haste da direita; um pouco à esquerda, ele parece no meio.
    bolas.set(k, { l, x: (l / 2 - (d - e) / 2 - (t === '1' ? corpo * .04 : 0)).toFixed(2), y: Math.round(alt / 2 + regua.measureText('7').actualBoundingBoxAscent / 40) });
  }
  const b = bolas.get(k);
  return `<svg class="bola${n ? '' : ' zero'}" width="${b.l}" height="${alt}" viewBox="0 0 ${b.l} ${alt}"><rect width="${b.l}" height="${alt}" rx="${alt / 2}"/><text x="${b.x}" y="${b.y}" font-size="${corpo}">${t}</text></svg>`;
}
const F = {
  abertas: ['Abertas', c => c.aberta], sem: ['Sem atendimento', c => st(c) === 'sem'], minhas: ['Minhas', c => c.aberta && c.ag === S.eu.id],
  esp: ['Aguardando resposta', c => st(c) === 'esp'], fim: ['Encerradas', c => !c.aberta],
};
// Etiquetas do WhatsApp: marcadas no celular, só exibidas aqui.
const corEt = c => /^#[0-9a-f]{6}$/i.test(c) ? c : '#99b6c1';
const etiqueta = t => { const e = S.ets.find(x => x.title === t); return `<span class="et" style="--c:${corEt(e?.color)}">${esc(e?.description || t)}</span>`; };
const etiquetas = c => c.et.length ? `<span class="ets">${c.et.map(etiqueta).join('')}</span>` : '';
async function carregarEtiquetas() { S.ets = (await api('GET', 'labels')).payload; desenhar(); }
const porEspera = (a, b) => (a.espera || 1e15) - (b.espera || 1e15);
// Situação da conversa, com os mesmos ícones dos filtros. A frase inteira fica só na dica do mouse.
//   pessoa com ! e tempo em vermelho: ninguém assumiu e o cliente espera
//   pessoa com ! em cinza: ninguém assumiu, mas já responderam (pelo celular, por exemplo)
//   nome, relógio e tempo em amarelo: o atendente deve resposta; em vermelho, passou do alerta de espera
//   só o nome: respondida
const sinal = (icone, cor, frase, tempo) => `<span class="sinal ${cor}" title="${frase}" aria-label="${frase}" role="img"><svg viewBox="0 0 24 24">${ICONE[icone]}</svg>${tempo ? dur(tempo) : ''}</span>`;
// Na lista, o tempo fica à esquerda e o atendente, no selo verde, à direita. No topo da conversa, um ao lado do outro.
const quem = c => c.ag === null ? '' : `<span class="quem">${esc(agente(c.ag))}</span>`;
const rot = (c, lista) => {
  const s = st(c);
  if (s === 'fim') return `<span class="tag">${sinal('fim', '', 'Encerrada')}</span>`;
  if (s === 'sem') return `<span class="tag">${c.espera ? sinal('sem', 'sem', `Sem atendimento ${ha(c.espera)}`, c.espera) : sinal('sem', '', 'Sem atendimento, já respondida')}</span>`;
  return `<span class="tag">${lista ? '' : quem(c)}${s === 'esp' ? sinal('esp', tarde(c) ? 'sem' : 'esp', `Aguardando resposta ${ha(c.espera)}`, c.espera) : ''}</span>`;
};
const TIPO = { image: 'Foto', audio: 'Áudio', video: 'Vídeo', file: 'Documento', location: 'Localização', contact: 'Contato' };
const previa = m => {
  if (!m) return '';
  if (m.content_attributes?.deleted) return 'Mensagem apagada';
  if (m.content_attributes?.is_reaction) return m.content ? `Reagiu com ${m.content}` : 'Retirou a reação';
  const texto = resumo(m.content), tipo = TIPO[m.attachments?.[0]?.file_type] || '';
  // Arquivo sem legenda leva só a assinatura; mostra "Gustavo: Documento".
  return tipo && /^\*\*[^\n]+:\*\*\s*$/.test(m.content || '') ? `${texto} ${tipo}` : texto || tipo;
};

const noFio = () => S.tela === 'conversas' || S.tela === 'ligacoes';
async function carregarAbertas() {
  const vistas = new Set();
  for (let p = 1; p <= 40; p++) {
    const { data } = await api('GET', `conversations?status=open&assignee_type=all&page=${p}`);
    data.payload.forEach(j => { por(j); vistas.add(j.id); });
    if (p === 1) desenhar();
    if (data.payload.length < 25) break;
  }
  for (const [id, c] of S.cs) if (c.aberta && !vistas.has(id)) buscarConversa(id);
}
async function carregarEncerradas() {
  if (S.fimAcabou || S.carregandoFim) return;
  S.carregandoFim = true;
  await tentar(async () => {
    const { data } = await api('GET', `conversations?status=resolved&assignee_type=all&page=${S.pagFim + 1}`);
    S.pagFim++; data.payload.forEach(por); S.fimAcabou = data.payload.length < 25;
  });
  S.carregandoFim = false; desenhar();
}
async function buscarConversa(id) {
  try { por(await api('GET', `conversations/${id}`)); if (S.cs.get(id)?.et.some(t => !S.ets.some(e => e.title === t))) carregarEtiquetas().catch(() => {}); } catch (e) { if (e.status === 404 || e.status === 403) S.cs.delete(id); }
  desenhar();
  return S.cs.get(id);
}
const fila = {};
const atualizar = id => { clearTimeout(fila[id]); fila[id] = setTimeout(() => { delete fila[id]; buscarConversa(id); }, 200); };

/* ---------- lista ---------- */
function lista() {
  const todas = [...S.cs.values()], q = $('busca').value.trim().toLowerCase(), so = q.replace(/\D/g, '');
  $('qual').textContent = q ? 'Resultados' : F[S.filtro][0];
  pintar($('filtros'), Object.entries(F).map(([k, [r, f]]) => { const n = k === 'fim' ? '' : todas.filter(f).length; return `<button data-f="${k}" title="${r}" aria-label="${r}${n === '' ? '' : `, ${n}`}" aria-pressed="${!q && S.filtro === k}"><i><svg viewBox="0 0 24 24">${ICONE[k]}</svg>${n === '' ? '' : quantia(n)}</i></button>`; }).join(''));
  const r = q ? todas.filter(c => c.nome.toLowerCase().includes(q) || (so.length > 2 && c.tel.includes(so)) || S.achados?.has(c.id)) : todas.filter(c => F[S.filtro][1](c) && (!S.et || c.et.includes(S.et)));
  if (S.et && !S.ets.some(e => e.title === S.et)) S.et = '';
  $('f-et').hidden = !S.ets.length;
  if (document.activeElement !== $('f-et')) { pintar($('f-et'), `<option value="">Etiquetas</option>${S.ets.map(e => `<option value="${esc(e.title)}">${esc(e.description || e.title)}, ${todas.filter(c => c.aberta && c.et.includes(e.title)).length}</option>`).join('')}`); $('f-et').value = S.et; }
  r.sort((a, b) => !q && (S.filtro === 'sem' || S.filtro === 'esp') ? porEspera(a, b) : b.t - a.t);
  pintar($('lista'), r.slice(0, S.lim).map(c => {
    const m = c.ult, nossa = m && m.message_type !== 0;
    return `<button class="conv" data-c="${c.id}" aria-current="${c.id === S.sel}">${av(c.nome, c.contato ?? 0, c.foto)}<div><div class="lin"><span class="nome"><b>${esc(c.nome)}</b>${etiquetas(c)}</span><span class="hr">${hoje(c.t) ? hora(c.t) : dia(c.t)}</span></div><div class="lin"><span class="pv">${m?.private ? 'Nota: ' : nossa && !m.sender ? 'Celular: ' : ''}${esc(previa(m))}</span>${c.novas && c.aberta ? quantia(c.novas) : ''}</div><div class="lin">${rot(c, true)}${quem(c)}</div></div></button>`;
  }).join('') || `<p class="vazio">${S.pronto ? 'Nenhuma conversa' : 'Carregando…'}</p>`);
  S.total = r.length;
  const n = todas.filter(c => st(c) === 'sem' && c.espera).length;
  document.title = n ? `(${n}) Nacional CRM` : 'Nacional CRM';
}

/* ---------- conversa aberta ---------- */
const TEL = '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>', X = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>';
function cabecalho() {
  const c = S.cs.get(S.sel);
  for (const i of ['cab', 'fio', 'form']) $(i).hidden = !c;
  $('nenhuma').hidden = !!c;
  if (!c) { S.sel = null; $('contato').hidden = true; $('conversas').classList.remove('info', 'aberta'); return; }
  pintar($('cab'), `<button class="ic" id="volta" data-a="volta" aria-label="Voltar">${TEL}</button>${av(c.nome, c.contato ?? 0, c.foto)}<button class="q" data-a="info" aria-label="Dados do contato"><b>${esc(c.nome)}</b><span class="pe">${rot(c)}${etiquetas(c)}</span></button><div class="acoes">${c.tel && !LG.ocupado() ? acao('ligar', 'Ligar') : ''}${c.aberta ? `${c.ag === S.eu.id ? '' : acao('assumir', 'Assumir', c.ag === null)}${acao('transferir', 'Transferir')}${acao('encerrar', 'Encerrar')}` : acao('assumir', 'Reabrir', true)}</div>`);
}
function modo() {
  $('form').classList.toggle('nota', S.nota);
  $('m-msg').setAttribute('aria-pressed', !S.nota); $('m-nota').setAttribute('aria-pressed', S.nota);
  $('texto').placeholder = S.nota ? 'Nota interna' : 'Mensagem';
  botoes();
}
const botoes = () => { const t = $('texto').value.trim(); $('mic').hidden = S.nota || !!t; $('env').hidden = !S.nota && !t; };
const altura = () => { const t = $('texto'); t.style.height = '46px'; t.style.height = `${Math.max(46, Math.min(140, t.scrollHeight + 2))}px`; };

const anexo = a => {
  const u = esc(a.data_url), nome = esc(a.fallback_title || decodeURIComponent((a.data_url || '').split('/').pop().split('?')[0]) || 'Arquivo');
  if (a.file_type === 'image') return `<a class="foto" href="${u}" target="_blank" rel="noopener"><img src="${esc(a.thumb_url || a.data_url)}" alt="Foto" loading="lazy"></a>`;
  if (a.file_type === 'audio') return `<audio controls preload="none" src="${u}"></audio>`;
  if (a.file_type === 'video') return `<video controls preload="none" src="${u}"></video>`;
  if (a.file_type === 'location') return `<a href="https://www.google.com/maps?q=${+a.coordinates_lat},${+a.coordinates_long}" target="_blank" rel="noopener noreferrer">Localização: ${nome}</a>`;
  if (a.file_type === 'contact') return `Contato: ${nome}`;
  return `<a class="doc" href="${u}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24"><path d="M6 3h8l5 5v13H6zM14 3v5h5"/></svg>${nome}</a>`;
};
const SETA = '<svg viewBox="0 0 24 24"><path d="m7 10 5 5 5-5"/></svg>';
const viva = m => m.content_attributes?.is_reaction && m.content && !m.content_attributes.deleted;
const alvoDe = m => { const a = m.content_attributes || {}; return S.msgs.find(x => (a.in_reply_to && x.id === a.in_reply_to) || (a.in_reply_to_external_id && x.source_id === a.in_reply_to_external_id)); };
const reacoes = m => S.msgs.filter(r => viva(r) && alvoDe(r) === m);
const autor = m => m.private ? 'Nota interna' : m.message_type === 0 ? S.cs.get(S.sel)?.nome || 'Cliente' : m.sender?.name || 'Celular';
// Texto sem a assinatura, para citar, copiar e editar.
const ASS = /^\*\*[^\n]+:\*\* *(\n|$)/;
const semAss = m => m.message_type === 0 || m.private ? m.content || '' : (m.content || '').replace(ASS, '');
const curto = m => m.content_attributes?.deleted ? 'Mensagem apagada' : resumo(semAss(m)) || TIPO[m.attachments?.[0]?.file_type] || 'Mensagem';
function citacao(m) {
  const a = m.content_attributes || {}; if (!a.in_reply_to && !a.in_reply_to_external_id) return '';
  const o = alvoDe(m) || S.citadas.get(a.in_reply_to);
  if (!o && a.in_reply_to && !S.citadas.has(a.in_reply_to)) buscarCitada(a.in_reply_to);
  return `<button class="cita" ${o ? `data-ir="${o.id}"` : ''}>${o ? `<b>${esc(autor(o))}</b><span>${esc(curto(o))}</span>` : '<span>Mensagem anterior</span>'}</button>`;
}
// A mensagem citada pode ser mais antiga do que as carregadas.
async function buscarCitada(id) {
  S.citadas.set(id, null); const cv = S.sel;
  try { const r = await api('GET', `conversations/${cv}/messages?before=${id + 1}`), m = r.payload.find(x => x.id === id); if (m) { S.citadas.set(id, m); if (S.sel === cv) fio(); } } catch { /* fica como "Mensagem anterior" */ }
}
const ESTADO = { progress: 'Enviando', sent: '✓', delivered: '✓✓', read: '<span class="lida">✓✓</span>' };
function balao(m) {
  const t = m.created_at * 1000;
  if (m.message_type === 2) return `<div class="ev">${m.source_id?.startsWith('call:') ? `<svg viewBox="0 0 24 24">${ACAO.Ligar}</svg>` : ''}${esc(m.content)}, ${hora(t)}</div>`;
  const cls = m.private ? 'n' : m.message_type === 0 ? 'c' : m.sender ? 'a' : 'p', apagada = m.content_attributes?.deleted;
  const assinada = /^\*\*[^\n]+:\*\* *(\n|$)/.test(m.content || '');
  // Foto sem legenda aparece sem nome; o autor fica na dica do balão.
  const foto = !apagada && m.attachments?.length > 0 && m.attachments.every(a => a.file_type === 'image');
  const so = foto && cls !== 'n' && (!m.content?.trim() || /^\*\*[^\n]+:\*\*\s*$/.test(m.content));
  const quem = so ? '' : cls === 'n' ? `<b>Nota interna de ${esc(m.sender?.name || 'atendente')}</b>` : cls === 'p' ? '<b>Celular</b>' : cls === 'a' && !assinada ? `<b>${esc(m.sender.name)}</b>` : '';
  const cit = apagada ? '' : citacao(m), re = reacoes(m);
  let corpo = apagada ? '<em>Mensagem apagada</em>' : m.content_attributes?.is_reaction ? esc(previa(m)) : (m.attachments || []).map(anexo).join('') + (so || !m.content ? '' : foto ? `<div class="leg">${formatar(m.content)}</div>` : formatar(m.content));
  if (assinada && !apagada) corpo = corpo.replace(/<\/strong>\n/, '</strong><br>');
  const falha = m.status === 'failed' ? `<span class="falha">Não enviada${m.local ? '' : ` <button data-re="${m.id}">Tentar de novo</button>`}</span>` : '';
  const acoes = m.local || apagada || m.content_attributes?.is_reaction ? '' : `<button class="mb" data-menu="${m.id}" aria-label="Opções da mensagem">${SETA}</button>`;
  const emo = re.length ? `<div class="reac">${re.map(r => `<span title="${esc(autor(r))}">${esc(r.content)}</span>`).join('')}</div>` : '';
  return `<div class="m ${cls}${foto ? ' ft' : ''}${so ? ' so' : ''}${emo ? ' re' : ''}"${so && cls !== 'c' ? ` title="${esc(m.sender?.name || 'Celular')}"` : ''}>${quem}${cit}${corpo}${falha}<time>${m.content_attributes?.is_edited && !apagada ? '<span class="ed">Editada</span>' : ''}${hora(t)}${cls === 'a' ? ` ${ESTADO[m.status] ?? ''}` : ''}</time>${acoes}${emo}</div>`;
}
function fio(rolar) {
  const el = $('fio'), noFim = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  const partes = S.antigas ? [['mais', '<button class="mais" id="mais">Mensagens anteriores</button>']] : [];
  let d = '';
  for (const m of S.msgs) {
    // A reação aparece no balão a que pertence, não como mensagem.
    if (m.content_attributes?.is_reaction && (!viva(m) || alvoDe(m))) continue;
    const x = dia(m.created_at * 1000);
    if (x !== d) partes.push([`dia-${x}`, `<div class="ev">${x}</div>`]);
    d = x; partes.push([String(m.id), balao(m)]);
  }
  // Reaproveita os balões que não mudaram.
  const antes = new Map([...el.children].map(n => [n.dataset.k, n]));
  el.replaceChildren(...partes.map(([k, html]) => {
    const velho = antes.get(k);
    if (velho?.pintado === html) return velho;
    const t = document.createElement('template'); t.innerHTML = html;
    const n = t.content.firstElementChild; n.dataset.k = k; n.pintado = html; return n;
  }));
  if (rolar || noFim) el.scrollTop = el.scrollHeight;
}
function porMsg(m) {
  const i = S.msgs.findIndex(x => x.id === m.id || (m.echo_id && x.echo_id === m.echo_id));
  if (i >= 0) S.msgs[i] = { ...m, echo_id: m.echo_id ?? S.msgs[i].echo_id }; else S.msgs.push(m);
  S.msgs.sort((a, b) => a.created_at - b.created_at || (a.id > b.id ? 1 : -1));
}
const marcarLida = id => { const c = S.cs.get(id); if (c) c.novas = 0; api('POST', `conversations/${id}/update_last_seen`).catch(() => {}); };

async function carregarMsgs(antes) {
  const id = S.sel, r = await tentar(() => api('GET', `conversations/${id}/messages${antes ? `?before=${antes}` : ''}`));
  if (!r || S.sel !== id) return;
  const el = $('fio'), alt = el.scrollHeight;
  if (!antes) S.msgs = S.msgs.filter(m => m.local);
  r.payload.forEach(porMsg); S.antigas = r.payload.length >= 20;
  fio(!antes);
  if (antes) el.scrollTop = el.scrollHeight - alt;
}
async function abrir(id, naLista) {
  // Busca antes de selecionar: a tela larga a seleção de uma conversa que ainda não conhece.
  if (!S.cs.has(id)) await buscarConversa(id);
  if (S.sel !== id) { parar(false); if (S.sel) S.rascunhos[S.sel] = $('texto').value; S.msgs = []; S.antigas = false; S.contato = S.origem = null; S.anexos = []; S.nota = false; S.citadas.clear(); if (S.edit) S.rascunhos[S.sel] = S.edit.antes; S.resp = S.edit = null; citar(); $('texto').value = S.rascunhos[id] || ''; if (innerWidth <= 1180) S.info = false; }
  S.sel = id; if (!naLista) S.tela = 'conversas'; $('conversas').classList.add('aberta');
  marcarLida(id); desenhar(); fio(true); modo(); altura();
  await carregarMsgs();
  if (S.info) carregarContato();
}

/* ---------- ações ---------- */
// Confere no servidor antes de assumir, para dois atendentes não pegarem a mesma conversa.
async function assumir(id, forcar) {
  const antes = S.cs.get(id)?.ag ?? null, c = await buscarConversa(id);
  if (!c) throw new Error('A conversa não está mais disponível');
  if (!forcar && c.ag !== null && c.ag !== S.eu.id && c.ag !== antes) { avisar(`${agente(c.ag)} já assumiu esta conversa`); return false; }
  if (!c.aberta) await api('POST', `conversations/${id}/toggle_status`, { status: 'open' });
  await api('POST', `conversations/${id}/assignments`, { assignee_id: S.eu.id });
  await buscarConversa(id);
  return true;
}
async function enviar(texto, arquivo, voz, resp = S.resp) {
  const id = S.sel, c = S.cs.get(id), nota = S.nota, echo = crypto.randomUUID();
  const corpo = nota ? proteger(texto) : voz || (arquivo?.type.startsWith('image/') && !texto) ? '' : [assinar(S.assinatura), proteger(texto)].filter(Boolean).join('\n');
  const local = { id: `local-${echo}`, echo_id: echo, local: true, content: corpo || (voz ? 'Enviando áudio…' : arquivo ? 'Enviando arquivo…' : ''), message_type: 1, private: nota, status: 'progress', created_at: Date.now() / 1000, sender: { name: S.eu.name } };
  if (resp) { local.content_attributes = { in_reply_to: resp.id }; S.resp = null; citar(); }
  porMsg(local); fio(true);
  try {
    if (!nota && (!c.aberta || c.ag === null)) await assumir(id, false);
    let dados = { content: corpo, private: nota, echo_id: echo, ...(resp && { content_attributes: { in_reply_to: resp.id } }) };
    if (arquivo) {
      const f = new FormData();
      Object.entries(dados).forEach(([k, v]) => f.append(k, typeof v === 'object' ? JSON.stringify(v) : v));
      f.append('attachments[]', arquivo, arquivo.name);
      if (voz) { f.append('is_voice_message', 'true'); f.append('is_recorded_audio', 'true'); }
      dados = f;
    }
    const m = await api('POST', `conversations/${id}/messages`, dados);
    if (S.sel === id) { S.msgs = S.msgs.filter(x => x.echo_id !== echo); porMsg({ ...m, echo_id: echo }); fio(true); }
    return true;
  } catch (e) {
    avisar(`Mensagem não enviada: ${e.message}`);
    if (S.sel === id) { S.msgs = S.msgs.filter(x => x.echo_id !== echo); fio(true); if (resp && !S.resp) { S.resp = resp; citar(); } if (texto && !$('texto').value) { $('texto').value = texto; altura(); botoes(); } } else if (texto) S.rascunhos[id] ||= texto;
    return false;
  }
}
// As fotos passam pelo corte antes de ir; os outros arquivos vão direto. Cada arquivo vira uma mensagem.
async function anexar(lista) {
  const id = S.sel, escrever = x => { $('texto').value = x; altura(); botoes(); };
  let fs = [...(lista || [])];
  if (!fs.length || !id || G || document.querySelector('dialog[open]')) return;
  if (S.edit) largar();
  if (fs.some(f => f.size > 40 * 1048576)) return avisar('Há um arquivo com mais de 40 MB');
  if (fs.length > 30) return avisar('Envie até 30 arquivos por vez');
  let x = $('texto').value.trim();
  const fotos = fs.filter(f => f.type.startsWith('image/')), resto = fs.filter(f => !fotos.includes(f));
  if (fotos.length) {
    const r = await recortar(fotos, x, S.nota ? 'Foto na nota interna' : 'Enviar foto');
    if (S.sel !== id) return;
    if (!r.enviar) { escrever(r.texto); return $('texto').focus(); }
    fs = [...r.arquivos, ...resto]; x = r.texto;
  }
  escrever(''); $('texto').focus();
  // A legenda e a citação vão na primeira. Se alguma não for, ela e as seguintes voltam para tentar de novo.
  for (let n = 0; n < fs.length; n++) {
    if (S.sel !== id) { avisar(`${fs.length - n} de ${fs.length} arquivos não foram enviados: a conversa mudou`); return; }
    if (!await enviar(n ? '' : x, fs[n])) { if (S.sel === id && fs[n].type.startsWith('image/')) anexar(fs.slice(n)); return; }
  }
}

/* ---------- responder, editar, apagar e reagir ---------- */
function citar() {
  const m = S.edit?.m || S.resp; $('cit').hidden = !m; if (!m) return;
  $('cit').innerHTML = `<div><b>${S.edit ? 'Editando mensagem' : `Respondendo a ${esc(autor(m))}`}</b><span>${esc(curto(m))}</span></div><button type="button" class="ic" aria-label="Cancelar">${X}</button>`;
}
function largar() {
  if (S.edit) { $('texto').value = S.edit.antes; altura(); botoes(); }
  S.resp = S.edit = null; citar();
}
const minha = m => m.message_type === 1 && (m.sender?.id === S.eu.id || (S.eu.papel === 'administrator' && !!m.sender));
const idade = m => Date.now() / 1000 - m.created_at;
// Prazos do WhatsApp: 15 minutos para editar e pouco mais de 2 dias para apagar.
const podeEditar = m => m.message_type === 1 && m.sender?.id === S.eu.id && !m.attachments?.length && m.status !== 'failed' && (m.private || (m.source_id && idade(m) < 15 * 60));
const podeApagar = m => minha(m) && (m.private || !m.source_id || idade(m) < 60 * 3600);
function menu(id, botao) {
  const m = S.msgs.find(x => x.id === id); if (!m) return;
  const p = $('menu'), minhaR = reacoes(m).find(r => r.message_type === 1)?.content;
  const reage = !m.private && m.source_id && m.status !== 'failed';
  p.innerHTML = `${reage ? `<div class="rr">${['👍', '❤️', '😂', '😮', '🙏', '✅'].map(e => `<button data-r="${e}" aria-pressed="${e === minhaR}">${e}</button>`).join('')}<button data-mais aria-label="Outros emojis"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button></div>` : ''}
  ${!m.private && m.source_id ? '<button data-f="responder">Responder</button>' : ''}${semAss(m) ? '<button data-f="copiar">Copiar texto</button>' : ''}${podeEditar(m) ? '<button data-f="editar">Editar</button>' : ''}${podeApagar(m) ? '<button data-f="apagar" class="perigo">Apagar</button>' : ''}`;
  if (!p.textContent.trim() && !reage) return avisar('Espere a mensagem ser enviada');
  p.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    p.hidePopover();
    if (b.dataset.r) reagir(m, b.dataset.r);
    if ('mais' in b.dataset) escolher(botao.isConnected ? botao : $('emo'), x => reagir(m, x));
    ({ responder, copiar, editar, apagar })[b.dataset.f]?.(m);
  };
  p.showPopover(); posicionar(p, botao.getBoundingClientRect());
}
const semZap = m => { const c = !m.private && m.source_id && zap()?.provider_connection; return c && c.connection !== 'open' && (avisar('O WhatsApp está desconectado'), true); };
const reagir = (m, emoji) => semZap(m) || tentar(() => api('POST', `conversations/${S.sel}/messages/${m.id}/reactions`, { emoji }));
function responder(m) { if (S.edit) largar(); S.nota = false; modo(); S.resp = m; citar(); $('texto').focus(); }
const paraEditar = m => resumoFiel(semAss(m));
async function copiar(m) { try { await navigator.clipboard.writeText(paraEditar(m)); avisar('Texto copiado'); } catch { avisar('O navegador não deixou copiar'); } }
function editar(m) {
  if (semZap(m)) return;
  S.resp = null; S.edit = { m, antes: S.edit ? S.edit.antes : $('texto').value };
  $('texto').value = paraEditar(m); citar(); altura(); botoes(); $('texto').focus();
}
async function salvarEdicao(texto) {
  const { m } = S.edit, cv = S.sel, cabeca = m.private ? '' : (m.content.match(ASS)?.[0] ?? '');
  largar();
  if (texto === paraEditar(m) || semZap(m)) return;
  try { const r = await api('PATCH', `conversations/${cv}/messages/${m.id}/edit_content`, { content: cabeca + proteger(texto) }); if (S.sel === cv && r?.id) { porMsg(r); fio(); } }
  catch (x) { avisar(`Edição não enviada: ${x.message}`); if (S.sel === cv && !$('texto').value) { editar(m); $('texto').value = texto; altura(); botoes(); } }
}
function apagar(m) {
  if (semZap(m)) return;
  const cv = S.sel;
  confirmar('Apagar mensagem', m.private ? 'Some para toda a equipe.' : m.source_id ? 'Some também no WhatsApp do cliente.' : 'O cliente não chegou a receber.', 'Apagar', async () => { await api('DELETE', `conversations/${cv}/messages/${m.id}`); if (S.sel === cv) carregarMsgs(); });
}

/* ---------- respostas rápidas ---------- */
const carregarRapidas = async () => { S.rap = (await api('GET', 'canned_responses')).sort((a, b) => a.short_code.localeCompare(b.short_code)); };
let rapN = 0;
function rapidas() {
  const t = $('texto').value, q = /^\/([^\n]*)$/.exec(t)?.[1].toLowerCase(), el = $('rapidas');
  const r = q === undefined || S.edit ? [] : S.rap.filter(x => x.short_code.toLowerCase().startsWith(q)).concat(S.rap.filter(x => !x.short_code.toLowerCase().startsWith(q) && `${x.short_code} ${x.content}`.toLowerCase().includes(q))).slice(0, 8);
  el.hidden = !r.length; rapN = Math.min(rapN, Math.max(0, r.length - 1));
  el.innerHTML = r.map((x, i) => `<button type="button" role="option" data-rap="${x.id}" aria-selected="${i === rapN}"><b>/${esc(x.short_code)}</b><span>${esc(x.content)}</span></button>`).join('');
  el.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' });
}
function usarRapida(id) { $('texto').value = S.rap.find(x => x.id === id).content; $('rapidas').hidden = true; altura(); botoes(); $('texto').focus(); }
function abrirRapida(r) {
  $('r-tit').textContent = r ? 'Editar resposta rápida' : 'Nova resposta rápida'; $('r-cod').value = r?.short_code ?? ''; $('r-txt').value = r?.content ?? ''; $('r-erro').textContent = '';
  $('d-rap').querySelector('form').onsubmit = async e => {
    e.preventDefault();
    const canned_response = { short_code: $('r-cod').value.trim().replace(/^\/+/, '').replace(/\s+/g, '-').toLowerCase(), content: $('r-txt').value.trim() };
    if (!canned_response.short_code || !canned_response.content) { $('r-erro').textContent = 'Preencha o atalho e a mensagem.'; return; }
    if (S.rap.some(x => x.short_code === canned_response.short_code && x.id !== r?.id)) { $('r-erro').textContent = 'Já existe uma resposta com esse atalho.'; return; }
    try { await api(r ? 'PATCH' : 'POST', `canned_responses${r ? `/${r.id}` : ''}`, { canned_response }); await carregarRapidas(); $('d-rap').close(); modo(); config(); } catch (x) { $('r-erro').textContent = x.message; }
  };
  $('d-rap').showModal();
}

/* ---------- conversa nova ---------- */
const soNumero = v => { const n = v.replace(/\D/g, ''); return n.length === 10 || n.length === 11 ? `55${n}` : n; };
// Com ou sem o nono dígito, é o mesmo cliente.
const semNono = n => /^55\d{2}9\d{8}$/.test(n) ? n.slice(0, 4) + n.slice(5) : n;
async function novaConversa(e) {
  e.preventDefault();
  const n = soNumero($('n-num').value), nome = $('n-nome').value.trim(), erro = t => { $('n-erro').textContent = t; };
  if (n.length < 12 || n.length > 15) return erro('Informe o número com DDD.');
  const igual = t => semNono((t || '').replace(/\D/g, '')) === semNono(n), ja = () => [...S.cs.values()].find(c => igual(c.tel));
  if (ja()) { $('d-nova').close(); return abrir(ja().id); }
  const cx = zap() || S.caixas[0];
  if (!cx || (cx.provider_connection && cx.provider_connection.connection !== 'open')) return erro('O WhatsApp está desconectado.');
  $('n-ok').disabled = true; erro('');
  try {
    let tel = `+${n}`;
    if (cx.provider_connection) {
      const r = await api('POST', `inboxes/${cx.id}/on_whatsapp`, { phone_number: tel });
      if (r && r.exists === false) return erro('Esse número não tem WhatsApp.');
      const certo = String(r?.jid || '').split('@')[0].split(':')[0]; if (/^\d{10,15}$/.test(certo) && /@s\.whatsapp\.net/.test(r.jid)) tel = `+${certo}`;
    }
    const achar = async t => (await api('GET', `contacts/search?q=${encodeURIComponent(t)}`)).payload.find(c => igual(c.phone_number));
    const p = await achar(semNono(n).slice(-8)) || (await api('POST', 'contacts', { name: tel, phone_number: tel })).payload.contact;
    if (nome && nome !== p.name) await api('POST', 'agenda', { nome, telefone: p.phone_number.replace(/\D/g, ''), celular: false });
    const c = await api('POST', 'conversations', { inbox_id: cx.id, contact_id: p.id, status: 'open', assignee_id: S.eu.id });
    $('d-nova').close(); await abrir(c.id); $('texto').focus();
  } catch (x) { erro(x.message); } finally { $('n-ok').disabled = false; }
}

/* ---------- mídias de todas as conversas ---------- */
const ABAS = { fotos: 'Fotos', videos: 'Vídeos', documentos: 'Documentos', audios: 'Áudios' };
async function carregarMidias(tipo) {
  const M = S.mid; if (tipo) S.mid = { tipo, itens: [], prox: null, pronto: false };
  const eu = S.mid; if (!tipo && !M.prox) return;
  midias();
  await tentar(async () => { const r = await api('GET', `midias?tipo=${eu.tipo}${eu.prox ? `&antes=${eu.prox}` : ''}`); eu.itens.push(...r.payload); eu.prox = r.proxima; });
  eu.pronto = true; if (S.mid === eu && S.tela === 'midias') midias();
}
function midias() {
  const M = S.mid, ir = m => `<button class="ir" data-abre="${m.conversa}"><b>${esc(m.nome || 'Sem nome')}</b><small title="${m.recebida ? 'Recebida' : 'Enviada'}">${hora(m.quando * 1000)}</small></button>`;
  // Do dia mais novo para o mais antigo. "Mostrar mais" continua o último dia, sem repetir o título.
  const dias = new Map();
  [...M.itens].sort((a, b) => b.quando - a.quando).forEach(m => { const d = dia(m.quando * 1000); dias.set(d, [...dias.get(d) ?? [], m]); });
  const grade = M.tipo === 'fotos' || M.tipo === 'videos';
  const vazio = `<p class="vazio">${M.pronto ? 'Nenhuma mídia' : 'Carregando…'}</p>`;
  const cartao = m => `<div>${m.file_type === 'video' ? `<a class="foto filme" href="${esc(m.data_url)}" target="_blank" rel="noopener"><video src="${esc(m.data_url)}#t=0.1" preload="metadata" muted></video></a>` : anexo(m)}${ir(m)}</div>`;
  pintar($('midias'), `<h1>Mídias</h1><div class="barra">${Object.entries(ABAS).map(([k, v]) => `<button data-midia="${k}" aria-pressed="${k === M.tipo}">${v}</button>`).join('')}</div>
  ${[...dias].map(([d, r]) => `<section><h2>${d}</h2>${grade ? `<div class="grade">${r.map(cartao).join('')}</div>` : r.map(m => `<div class="li">${anexo(m)}${ir(m)}</div>`).join('')}</section>`).join('') || vazio}${M.prox ? '<button class="mais" data-mais-midia>Mostrar mais</button>' : ''}`);
}
const encerrar = id => tentar(async () => {
  await api('POST', `conversations/${id}/toggle_status`, { status: 'resolved' });
  // Sem responsável, a conversa volta para "Sem atendimento" se o cliente escrever de novo.
  await api('POST', `conversations/${id}/assignments`, { assignee_id: null });
  await buscarConversa(id); avisar('Conversa encerrada');
});

/* ---------- gravação ---------- */
let G = null;
async function gravar() {
  const id = S.sel;
  let fluxo;
  try { fluxo = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { return avisar('Libere o microfone no navegador para gravar'); }
  if (S.sel !== id || G) return fluxo.getTracks().forEach(t => t.stop());
  const mime = ['audio/ogg;codecs=opus', 'audio/webm;codecs=opus', 'audio/mp4'].find(t => MediaRecorder.isTypeSupported(t));
  const rec = new MediaRecorder(fluxo, mime ? { mimeType: mime } : undefined), partes = [];
  rec.ondataavailable = e => partes.push(e.data);
  G = { rec, partes, fluxo, conversa: id, n: 0, h: setInterval(() => { $('g-t').textContent = seg(++G.n); }, 1000) };
  rec.start(); $('g-t').textContent = '0:00'; document.querySelector('.esc').hidden = true; $('grav').hidden = false; $('g-env').focus();
}
function parar(manda) {
  if (!G) return;
  const g = G; G = null; clearInterval(g.h);
  $('grav').hidden = true; document.querySelector('.esc').hidden = false;
  g.rec.onstop = () => {
    g.fluxo.getTracks().forEach(t => t.stop());
    if (!manda) return;
    tentar(async () => {
      let som = new Blob(g.partes, { type: (g.rec.mimeType || 'audio/webm').split(';')[0] });
      if (som.type === 'audio/webm') som = await paraOgg(som);
      if (S.sel !== g.conversa) throw new Error('A conversa mudou; grave de novo');
      const ext = som.type === 'audio/ogg' ? 'ogg' : 'm4a';
      enviar('', new File([som], `audio-${Date.now()}.${ext}`, { type: som.type }), true);
    });
  };
  g.rec.stop();
}

/* ---------- contato ---------- */
async function carregarContato() {
  const c = S.cs.get(S.sel); if (!c) return;
  const id = S.sel, [p, a, o] = await Promise.all([tentar(() => api('GET', `contacts/${c.contato}`)), tentar(() => api('GET', `conversations/${id}/attachments`)), api('GET', `agenda/origem?contato=${c.contato}`).catch(() => null)]);
  if (S.sel !== id) return;
  S.contato = p?.payload ?? null; S.anexos = a?.payload ?? []; S.origem = o; contato();
}
function contato() {
  const c = S.cs.get(S.sel), ver = S.info && !!c;
  $('contato').hidden = !ver; $('conversas').classList.toggle('info', ver);
  if (!ver || document.activeElement?.id === 'obs') return;
  const fotos = S.anexos.filter(a => a.file_type === 'image'), outros = S.anexos.filter(a => a.file_type !== 'image');
  pintar($('contato'), `<header><button class="ic" data-a="info" aria-label="Fechar">${X}</button></header>${av(c.nome, c.contato ?? 0, c.foto)}<div class="c"><b>${esc(c.nome)}</b><br>${esc(c.tel)}</div>
  <div class="salvo-em">${S.origem ? `${selos(S.origem) || '<span class="selo">Não salvo</span>'}${S.origem.telefone ? (salvo(S.origem) ? bt('lapis', 'Editar contato', 'data-a="salvar-contato"') : bt('mais', 'Salvar contato', 'data-a="salvar-contato"')) : ''}` : ''}</div>
  ${etiquetas(c)}
  <textarea id="obs" aria-label="Observações da equipe" title="Só a equipe vê" placeholder="Observações" ${S.contato ? '' : 'disabled'}>${esc(S.contato?.custom_attributes?.observacoes)}</textarea>
  ${fotos.length ? `<div class="galeria">${fotos.map(a => `<a href="${esc(a.data_url)}" target="_blank" rel="noopener"><img src="${esc(a.thumb_url || a.data_url)}" alt="Foto" loading="lazy"></a>`).join('')}</div>` : ''}${outros.map(anexo).join('')}`);
}

/* ---------- contatos ---------- */
const GRUPO = { '': ['Todos', 'todos'], celular: ['No celular', 'celular'], crm: ['Só no CRM', 'crm'], nao: ['Não salvos', 'nao'] };
const quando = t => new Date(t * 1000).toLocaleDateString('pt-BR');
// Onde o contato está gravado, em frases curtas.
function origem(o) {
  const r = [];
  if (o.no_celular) r.push(`Celular da empresa${o.nome_celular && o.nome_celular !== o.nome ? `, como ${o.nome_celular}` : ''}`);
  if (o.nome_crm) r.push(`CRM${o.nome_crm !== o.nome ? `, como ${o.nome_crm}` : ''}, por ${o.crm_por} em ${quando(o.crm_em)}`);
  if (!o.no_celular && o.nome_celular) r.push(`Saiu do celular em ${quando(o.celular_em)}. O nome${o.nome_celular !== o.nome ? ` ${o.nome_celular}` : ''} ficou guardado aqui`);
  return r.length ? r : ['Não está salvo. O nome é o do perfil do WhatsApp'];
}
const salvo = o => o.no_celular || o.nome_crm || o.nome_celular;
// Onde o contato está salvo. Quem saiu do celular continua como CRM, porque o nome ficou guardado aqui.
// Com quem salvou, quando e com que nome: na dica do mouse.
const selos = o => { const t = esc(origem(o).join('. ')); return `${o.no_celular ? `<span class="selo cel" title="${t}">Celular</span>` : ''}${o.nome_crm || (o.nome_celular && !o.no_celular) ? `<span class="selo" title="${t}">CRM</span>` : ''}`; };
let buscaCt = 0;
async function carregarContatos(mais) {
  const A = S.agenda, vez = ++buscaCt; A.pagina = mais ? A.pagina + 1 : 1;
  const r = await tentar(() => api('GET', `agenda?pagina=${A.pagina}&onde=${A.onde}&q=${encodeURIComponent(A.q)}`));
  if (!r || vez !== buscaCt) return;
  A.itens = mais ? A.itens.concat(r.payload) : r.payload; A.totais = r.totais; A.mais = r.mais; A.pronto = true;
  if (S.tela === 'contatos') contatos();
}
function contatos() {
  const A = S.agenda;
  if (!$('q-ct')) {
    $('contatos').innerHTML = `<div class="topo"><h1>Contatos</h1><div class="bts">${admin() ? `${bt('tempo', 'Histórico', 'data-ct="historico"')}<button data-ct="importar">Importar</button><button data-ct="backup">Backup</button>` : ''}${bt('mais', 'Novo contato', 'data-ct="novo"', 'go')}</div></div>
    <label class="busca"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m16.5 16.5 4 4"/></svg><input id="q-ct" type="search" placeholder="Buscar" aria-label="Buscar contatos"></label><div class="barra" id="ct-g"></div><div id="ct-l"></div>`;
    $('q-ct').value = A.q; $('q-ct').oninput = () => { A.q = $('q-ct').value.trim(); clearTimeout(A.t); A.t = setTimeout(carregarContatos, 250); };
  }
  pintar($('ct-g'), Object.entries(GRUPO).map(([k, [r, t]]) => `<button data-onde="${k}" aria-pressed="${A.onde === k}">${r}${A.totais ? ` ${A.totais[t]}` : ''}</button>`).join(''));
  pintar($('ct-l'), (A.itens.map((o, i) => `<div class="li pes">${av(o.nome, o.contato_id ?? i)}<div class="abre"><b>${esc(o.nome)}${selos(o)}</b>${o.nome === o.telefone ? '' : esc(o.telefone || 'Número oculto')}</div><div class="bts">${o.conversa || o.telefone ? `<button class="ic" data-fala="${i}" title="Conversar" aria-label="Conversar"><svg viewBox="0 0 24 24"><path d="M4 5h16v11H9l-5 4z"/></svg></button>` : ''}${o.telefone ? `${salvo(o) ? bt('lapis', 'Editar', `data-salva="${i}"`) : bt('mais', 'Salvar contato', `data-salva="${i}"`)}` : ''}</div></div>`).join('')
    || `<p class="vazio">${A.pronto ? (A.q || A.onde ? 'Nenhum contato encontrado' : 'Nenhum contato') : 'Carregando…'}</p>`) + (A.mais ? '<button class="mais" data-ct="mais">Mostrar mais</button>' : ''));
}
// Só o administrador importa, baixa o backup, apaga e vê o histórico de todos. O servidor confere de novo.
const admin = () => S.eu.papel === 'administrator';
// Quem está no celular se apaga no celular; aqui sai só o que é do CRM.
const doCrm = o => o.nome_crm || (o.nome_celular && !o.no_celular);
function abrirContato(o) {
  const lig = zap()?.provider_connection?.connection === 'open';
  $('t-tit').textContent = o?.volta ? 'Voltar nome' : !o ? 'Novo contato' : salvo(o) ? 'Editar contato' : 'Salvar contato';
  $('t-nome').value = o && !/^[+\d\s()-]+$/.test(o.nome) ? o.nome : ''; $('t-num').value = o?.telefone || ''; $('t-num').disabled = !!o; $('t-erro').textContent = '';
  $('t-cel').checked = lig; $('t-cel').disabled = !lig; $('t-ok').disabled = false;
  $('t-mais').innerHTML = !o || o.volta ? '' : `${bt('tempo', 'Histórico', 'type="button" data-t="historico"')}${admin() && doCrm(o) ? bt('lixo', 'Apagar do CRM', 'type="button" data-t="apagar"', 'fora') : ''}`;
  $('t-mais').onclick = e => {
    const t = e.target.closest('[data-t]')?.dataset.t;
    if (t === 'historico') historico(o.telefone);
    if (t === 'apagar') { $('d-ct').close(); confirmar('Apagar contato', `${o.nome} sai do CRM. As conversas ficam.`, 'Apagar', async () => { await api('DELETE', `agenda?telefone=${soNumero(o.telefone)}`); mudouContato(o.contato_id); }); }
  };
  $('d-ct').querySelector('form').onsubmit = async e => {
    e.preventDefault();
    const telefone = soNumero($('t-num').value); if (telefone.length < 12) { $('t-erro').textContent = 'Informe o número com DDD.'; return; }
    $('t-ok').disabled = true;
    try {
      const r = await api('POST', 'agenda', { nome: $('t-nome').value.trim(), telefone, celular: $('t-cel').checked });
      $('d-ct').close(); avisar(r.aviso ? `Salvo no CRM. ${r.aviso}` : r.no_celular && $('t-cel').checked ? 'Contato salvo no CRM e no celular' : 'Contato salvo no CRM');
      mudouContato(r.contato_id);
    } catch (x) { $('t-erro').textContent = x.message; $('t-ok').disabled = false; }
  };
  $('d-ct').showModal(); $('t-nome').focus();
}
function mudouContato(id) {
  if (S.tela === 'contatos') carregarContatos();
  const c = S.cs.get(S.sel); if (!c) return;
  if (c.contato === id) atualizar(c.id);
  carregarContato();
}
// Um contato só, ou todos quando não vem o telefone. O nome de antes aparece riscado.
// Voltar abre a edição com o nome antigo, para também poder gravar no celular.
const ACOES = { celular: 'Celular', saiu: 'Saiu do celular', apagou: 'Apagado', importou: 'Importação', backup: 'Backup' };
async function historico(tel) {
  const H = { r: [], prox: null }, todos = !tel;
  const linha = (x, i) => {
    const nome = x.acao === 'importou' || x.acao === 'backup' ? (x.para === '1' ? '1 contato' : `${x.para} contatos`) : x.acao === 'apagou' || x.acao === 'saiu' ? x.de : x.para;
    const antes = x.de && x.de !== nome ? `<s>${esc(x.de)}</s>` : '', quem = [x.por, `${dia(x.em * 1000)} ${hora(x.em * 1000)}`].filter(Boolean).map(esc).join(', ');
    return `<div class="li"><div class="abre"><b>${esc(nome)}${ACOES[x.acao] ? `<span class="selo">${ACOES[x.acao]}</span>` : ''}</b><span class="pv">${[antes, todos && x.telefone ? esc(x.telefone) : ''].filter(Boolean).join(' ')}</span><span class="pv">${quem}</span></div>${x.de && x.telefone && x.acao !== 'saiu' ? bt('volta', `Voltar para ${esc(x.de)}`, `type="button" data-volta="${i}"`) : ''}</div>`;
  };
  const mostrar = () => { $('h-l').innerHTML = (H.r.map(linha).join('') || '<p class="vazio">Nenhuma alteração</p>') + (H.prox ? '<button type="button" class="mais" data-mais>Mostrar mais</button>' : ''); };
  const buscar = () => tentar(async () => {
    const q = [tel && `telefone=${soNumero(tel)}`, H.prox && `antes=${H.prox}`].filter(Boolean).join('&'), r = await api('GET', `agenda/historico?${q}`);
    H.r.push(...r.payload); H.prox = r.proxima; mostrar(); return true;
  });
  if (!await buscar()) return;
  $('h-l').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if ('mais' in b.dataset) return buscar();
    const x = H.r[b.dataset.volta]; $('d-hist').close(); if ($('d-ct').open) $('d-ct').close();
    abrirContato({ telefone: x.telefone, nome: x.de, volta: true });
  };
  $('d-hist').showModal();
}
async function backupContatos() {
  const r = await tentar(() => api('GET', 'agenda/backup')); if (!r) return;
  if (!r.payload.length) return avisar('Ainda não há contatos salvos');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([gravarVcf(r.payload)], { type: 'text/vcard' }));
  a.download = `contatos-nacional-${new Date().toLocaleDateString('sv')}.vcf`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  avisar(`Backup com ${r.payload.length} contatos`);
}
async function importarContatos(f) {
  if (!f) return;
  const { contatos: lista, sem } = lerVcf(await f.text());
  if (!lista.length) return avisar(sem ? 'Os números do arquivo não têm DDD' : 'O arquivo não tem contatos');
  confirmar('Importar contatos', `${lista.length === 1 ? '1 número' : `${lista.length} números`}${sem ? `, fora ${sem} sem DDD` : ''}`, 'Importar', async () => {
    let novos = 0; for (let i = 0; i < lista.length; i += 500) novos += (await api('POST', 'agenda/importar', { contatos: lista.slice(i, i + 500) })).novos;
    avisar(novos === 1 ? '1 contato novo' : `${novos} contatos novos`); carregarContatos();
  }, true);
}

/* ---------- painel e configurações ---------- */
function painel() {
  const cs = [...S.cs.values()], L = k => cs.filter(c => st(c) === k).sort(porEspera), sem = L('sem'), esp = L('esp');
  const li = (r, cl) => r.map(c => `<div class="li"><button class="abre" data-abre="${c.id}"><b>${esc(c.nome)}</b><span class="pv">${esc(c.ag === null ? previa(c.ult) : agente(c.ag))}</span></button><span class="t ${tarde(c) ? 'sem' : cl}">${c.espera ? dur(c.espera) : ''}</span>${c.ag === null ? `<button class="bt" data-pega="${c.id}" title="Assumir" aria-label="Assumir"><svg viewBox="0 0 24 24">${ACAO.Assumir}</svg></button>` : ''}</div>`).join('');
  // O número grande é o título da lista, em vez de repetir o nome em dois lugares. Lista vazia é só o zero.
  const quadro = (nome, r, cl) => `<section><h2 class="num ${r.length ? cl : ''}"><strong>${r.length}</strong> ${nome}</h2>${li(r, cl)}</section>`;
  pintar($('painel'), `<h1>Painel</h1><div class="duas">${quadro('Sem atendimento', sem, 'sem')}${quadro('Aguardando resposta', esp, 'esp')}</div>
  <section><h2>Atendentes</h2>${S.ags.map(g => { const r = cs.filter(c => c.aberta && c.ag === g.id).sort(porEspera); return `<div class="at"><div class="w">${av(g.name, g.id)}<b>${esc(g.name)}</b></div><div class="chips">${r.map(c => `<button data-abre="${c.id}" class="${tarde(c) ? 'sem' : st(c)}">${esc(c.nome)}${c.espera ? ` <span>${dur(c.espera)}</span>` : ''}</button>`).join('')}</div></div>`; }).join('')}</section>`);
}
const LIG = { open: 'Conectado', connecting: 'Conectando', close: 'Desconectado' };
// Cópia diária: verde, feita e guardada também fora do servidor. Amarelo, só no servidor.
// Vermelho, falhou, a de fora falhou ou passou mais de um dia sem nenhuma.
function copia(c) {
  if (c.copiando) return '<span><i class="luz meia"></i>Copiando…</span>';
  const velha = !c.em || Date.now() / 1000 - c.em > 26 * 3600;
  const [luz, diz] = !c.em ? ['', 'Nenhuma ainda'] : !c.certo ? ['', 'Falhou'] : c.fora === 'falhou' ? ['', 'A cópia externa falhou'] : velha ? ['', 'Atrasada'] : c.fora === 'nao' ? ['meia', 'Só no servidor'] : ['on', ''];
  return `<span><i class="luz ${luz}"></i>${[diz, c.em && `${dia(c.em * 1000)} ${hora(c.em * 1000)}`].filter(Boolean).join(', ')}</span>`;
}
// O CRM não alcança os discos: deixa o pedido, e o servidor responde em alguns segundos.
async function pedirCopia(corpo) {
  const { id } = await api('POST', 'copia', corpo);
  for (;;) {
    await new Promise(r => setTimeout(r, 700));
    const r = await api('GET', `copia/${id}`);
    if (r.estado === 'erro') throw new Error(r.erro);
    if (r.estado === 'pronto' || r.estado === 'copiando') return r;
  }
}
async function acompanharCopia() {
  clearTimeout(S.relCopia); if (!S.eu || S.tela !== 'config') return;
  const antes = JSON.stringify(S.copia); S.copia = await api('GET', 'copia').catch(() => S.copia);
  if (JSON.stringify(S.copia) !== antes) config();
  if (S.copia?.copiando) S.relCopia = setTimeout(acompanharCopia, 3000);
}
function abrirCopia() {
  let tipo = 'disco', r = null;
  const ocupar = v => { ['b-ok', 'b-fora'].forEach(k => { $(k).disabled = v; }); $('b-ok').textContent = v ? 'Testando…' : 'Ativar'; };
  const ver = () => {
    document.querySelectorAll('#b-tipo button').forEach(b => b.setAttribute('aria-pressed', b.dataset.tipo === tipo));
    $('b-disco').hidden = tipo !== 'disco'; $('b-rede').hidden = tipo !== 'rede'; $('b-fora').hidden = !(r?.disco || r?.pasta);
    $('b-ok').disabled = !r || (tipo === 'disco' && !r.discos.length);
  };
  const procurar = async () => {
    r = null; $('b-erro').textContent = ''; $('b-disco').innerHTML = '<p class="vazio">Procurando…</p>'; ver();
    try { r = await pedirCopia({ acao: 'listar' }); } catch (x) { $('b-disco').innerHTML = ''; $('b-erro').textContent = x.message; return; }
    $('b-disco').innerHTML = r.discos.map((d, i) => `<label class="marca disco"><input type="radio" name="disco" value="${esc(d.uuid)}"${d.uuid === r.disco || (!r.disco && !i) ? ' checked' : ''}><span><b>${esc(d.rotulo || 'Disco')}</b><span class="pv">${esc(d.tamanho.replace(/([MGT])$/, ' $1B'))}</span></span></label>`).join('') || `<p class="vazio">Nenhum disco ligado ao servidor</p>`;
    $('b-disco').insertAdjacentHTML('beforeend', bt('busca', 'Procurar de novo', 'type="button" data-procurar'));
    if (r.pasta) { tipo = 'rede'; $('b-pasta').value = r.pasta; $('b-usuario').value = r.usuario; }
    ver();
  };
  const mandar = async corpo => {
    $('b-erro').textContent = ''; ocupar(true);
    try { await pedirCopia(corpo); $('d-copia').close(); avisar(corpo.acao === 'desligar' ? 'Cópia externa desligada' : 'Cópia externa ativada'); acompanharCopia(); } catch (x) { $('b-erro').textContent = x.message; } finally { $('b-senha').value = ''; ocupar(false); }
  };
  $('b-tipo').onclick = e => { const t = e.target.closest('[data-tipo]'); if (t) { tipo = t.dataset.tipo; ver(); } };
  $('b-disco').onclick = e => { if (e.target.closest('[data-procurar]')) procurar(); };
  $('b-fora').onclick = () => mandar({ acao: 'desligar' });
  $('d-copia').querySelector('form').onsubmit = e => {
    e.preventDefault();
    if (tipo === 'disco') return mandar({ acao: 'disco', uuid: document.querySelector('#b-disco input:checked').value });
    if (!$('b-pasta').value.trim() || !$('b-usuario').value.trim() || !$('b-senha').value) { $('b-erro').textContent = 'Preencha a pasta, o usuário e a senha.'; return; }
    mandar({ acao: 'rede', pasta: $('b-pasta').value.trim(), usuario: $('b-usuario').value.trim(), senha: $('b-senha').value });
  };
  $('d-copia').querySelector('form').reset(); ocupar(false); $('d-copia').showModal(); procurar();
}
// Microfone e fone das ligações, deste computador. Antes de o microfone ser liberado, o navegador esconde os nomes.
let som = { mics: [], fones: [] };
const voz = () => {
  const campo = (nome, id, r) => `<label class="op"><b>${nome}</b><select id="${id}"><option value="">Padrão</option>${r.map(x => `<option value="${esc(x.id)}"${x.id === guardado(`crm_${id}`, '') ? ' selected' : ''}>${esc(x.nome)}</option>`).join('')}</select></label>`;
  if (!som.mics.length && !som.fones.length) return `<div class="op"><b>Microfone</b><button id="libera">Permitir</button></div>`;
  return campo('Microfone', 'mic-lig', som.mics) + (som.fones.length ? campo('Fone', 'fone', som.fones) : '');
};
async function verAparelhos() { som = await aparelhos(); if (S.tela === 'config' && !$('config').contains(document.activeElement)) config(); }
// Alerta de espera: minutos até o tempo do cliente ficar vermelho.
// Notificações: aviso do sistema quando o CRM não está à frente.
// Alerta, tema, notificações e som ficam gravados no navegador, então valem só para aquele computador.
function config() {
  const adm = admin();
  const op = (nome, campo) => `<label class="op"><b>${nome}</b>${campo}</label>`;
  const linha = (nome, sub, botao) => `<div class="op"><div><b>${nome}</b>${sub}</div>${adm && botao ? `<div class="bts">${botao}</div>` : ''}</div>`;
  const zaps = S.caixas.map(b => {
    const p = b.provider_connection, l = p && (LIG[p.connection] ?? 'Desconectado'), on = p?.connection === 'open';
    return linha(esc(b.name), `<span>${p ? `<i class="luz${on ? ' on' : ''}" title="${l}" role="img" aria-label="${l}"></i>` : ''}${esc(b.phone_number || '')}</span>`, p && (on ? `<button data-desliga="${b.id}">Desconectar</button>` : `<button class="go" data-liga="${b.id}">Conectar</button>`));
  }).join('') || linha('WhatsApp', '', '<button class="go" data-liga="">Conectar</button>');
  const abertas = [...S.cs.values()].filter(c => c.aberta);
  $('config').innerHTML = `<h1>Configurações</h1><section>${zaps}
  ${adm && S.copia ? linha('Cópia diária', copia(S.copia), S.copia.copiando ? '' : '<button data-copia>Configurar</button>') : ''}
  ${op('Alerta de espera', `<span class="min"><input type="number" id="limite" min="1" max="600" value="${S.limite}"> min</span>`)}
  ${op('Tema', `<select id="tema">${Object.entries({ '': 'Automático', light: 'Claro', dark: 'Escuro' }).map(([k, v]) => `<option value="${k}"${k === guardado('crm_tema', '') ? ' selected' : ''}>${v}</option>`).join('')}</select>`)}
  ${op('Notificações', `<input type="checkbox" id="avisa" ${S.avisa && globalThis.Notification?.permission === 'granted' ? 'checked' : ''}>`)}
  ${op('Som', `<input type="checkbox" id="som" ${S.som ? 'checked' : ''}>`)}
  ${op('Tocar ligações', `<input type="checkbox" id="toca" ${S.toca ? 'checked' : ''}>`)}
  ${S.toca ? voz() : ''}</section>
  ${S.ets.length ? `<section><h2>Etiquetas</h2>${S.ets.map(e => `<div class="li"><div class="abre">${etiqueta(e.title)}</div><span class="hr" title="Conversas abertas">${abertas.filter(c => c.et.includes(e.title)).length || ''}</span></div>`).join('')}</section>` : ''}
  <section><div class="tit2"><h2>Respostas rápidas</h2>${bt('mais', 'Nova resposta rápida', 'data-rapnova', 'go')}</div>${S.rap.map(r => `<div class="li pes"><div class="abre"><b>/${esc(r.short_code)}</b><span class="rap pv">${esc(r.content)}</span></div><div class="bts">${bt('lapis', 'Editar', `data-rapedita="${r.id}"`)}${bt('lixo', 'Apagar', `data-raptira="${r.id}"`, 'fora')}</div></div>`).join('')}</section>
  <section><div class="tit2"><h2>Atendentes</h2>${adm ? bt('mais', 'Novo atendente', 'data-novo', 'go') : ''}</div>${S.ags.map(g => `<div class="li pes">${av(g.name, g.id)}<div class="abre"><b>${esc(g.name)}${g.role === 'administrator' ? '<span class="selo">Admin</span>' : ''}</b><span class="pv">${esc(usuarioDe(g.email))}</span></div>${adm && g.id !== S.eu.id ? `<div class="bts">${bt('chave', 'Nova senha', `data-senha="${g.id}"`)}${bt('lixo', 'Remover', `data-tira="${g.id}"`, 'fora')}</div>` : ''}</div>`).join('')}</section>`;
}
const carregarAtendentes = async () => { S.ags = await api('GET', 'agents'); };

/* ---------- atendentes e conexão, só para o administrador ---------- */
function confirmar(titulo, texto, botao, fazer, bom) {
  $('k-tit').textContent = titulo; $('k-txt').textContent = texto; $('k-ok').textContent = botao; $('k-ok').className = bom ? 'go' : 'mal'; $('k-erro').textContent = ''; $('k-ok').disabled = false;
  $('d-conf').querySelector('form').onsubmit = async e => {
    e.preventDefault(); $('k-ok').disabled = true;
    try { await fazer(); $('d-conf').close(); } catch (x) { $('k-erro').textContent = x.message; $('k-ok').disabled = false; }
    if (S.tela === 'config') config();
  };
  $('d-conf').showModal();
}
function credencial(r) {
  $('c-dados').innerHTML = `Usuário: <b>${esc(r.usuario)}</b><br>Senha provisória: <b>${esc(r.senha)}</b>`;
  $('d-cred').showModal();
}
// Um número só: cria a caixa na primeira vez e depois só reconecta ou troca o número.
const zap = () => S.caixas.find(b => b.provider_connection);
function verZap() {
  const c = zap()?.provider_connection ?? {}, ligado = c.connection === 'open';
  if (ligado) { S.pareando = false; $('d-zap').close(); avisar('WhatsApp conectado'); return; }
  if (S.pareando && c.connection === 'close' && (c.error || S.viuQr)) S.pareando = false;
  if (c.qr_data_url) S.viuQr = true;
  $('z-qr').innerHTML = c.qr_data_url && S.pareando ? `<img src="${esc(c.qr_data_url)}" alt="QR Code">No celular, abra o WhatsApp Business e vá em Aparelhos conectados, Conectar aparelho.` : S.pareando ? 'Gerando o QR Code…' : '';
  $('z-erro').textContent = S.pareando ? '' : c.error || (S.viuQr ? 'O QR Code venceu. Gere outro para tentar de novo.' : '');
  $('z-ok').hidden = S.pareando; $('z-num').disabled = S.pareando;
}
function conectar() {
  S.pareando = S.viuQr = false; $('z-num').value = (zap()?.phone_number || '').replace(/^\+55/, ''); $('z-qr').innerHTML = ''; $('z-erro').textContent = ''; $('z-ok').hidden = false; $('z-num').disabled = false;
  $('d-zap').showModal();
}
async function parear(e) {
  e.preventDefault();
  let n = $('z-num').value.replace(/\D/g, ''); if (n.length === 10 || n.length === 11) n = `55${n}`;
  if (!/^55\d{10,11}$/.test(n)) { $('z-erro').textContent = 'Informe o número com DDD.'; return; }
  S.pareando = true; S.viuQr = false;
  if (zap()) zap().provider_connection = { connection: 'connecting' };
  verZap();
  try {
    const numero = `+${n}`;
    if (!zap()) await api('POST', 'inboxes', { name: 'WhatsApp da empresa', channel: { type: 'whatsapp', phone_number: numero, provider: 'native', provider_config: {} } });
    else if (zap().phone_number !== numero) await api('PATCH', `inboxes/${zap().id}`, { channel: { phone_number: numero } });
    await carregarCaixas();
    await api('POST', `inboxes/${zap().id}/setup_channel_provider`);
    await carregarCaixas(); if (S.pareando && $('d-zap').open) verZap();
  } catch (x) {
    await carregarCaixas().catch(() => {}); S.pareando = false; verZap();
    $('z-erro').textContent = (x.status === 503 && zap()?.provider_connection.error) || (x.status === 503 ? 'O servidor não conseguiu falar com o WhatsApp. Confira a internet e tente de novo.' : x.message);
  }
}
const carregarCaixas = async () => { S.caixas = (await api('GET', 'inboxes')).payload; };

// Agrupa vários eventos num desenho só. Funciona também com a aba em segundo plano.
let quadro;
function desenhar() { quadro ??= setTimeout(() => { quadro = null; desenharJa(); }, 16); }
function desenharJa() {
  if (!S.eu) return;
  const lig = S.tela === 'ligacoes';
  for (const v of TELAS) $(v).hidden = v !== (lig ? 'conversas' : S.tela);
  $('ligacoes').hidden = !lig; $('l-conversas').hidden = lig;
  pintar($('l-pend'), LG.pendentes() ? quantia(LG.pendentes()) : '');
  document.querySelectorAll('[data-tela]').forEach(b => b.setAttribute('aria-current', b.dataset.tela === S.tela));
  pintar($('perfil'), av(S.eu.name, S.eu.id)); $('perfil').title = `Usuário do CRM: ${S.eu.name}`; $('perfil').setAttribute('aria-label', $('perfil').title);
  if (S.tela === 'painel') painel();
  else if (S.tela === 'midias') midias();
  else if (S.tela === 'contatos') contatos();
  else if (noFio()) { lista(); if (lig) LG.lista(); cabecalho(); contato(); }
  LG.titulo();
}

/* ---------- tempo real ---------- */
let audio;
function tocar() {
  if (!S.som) return;
  try {
    audio ??= new AudioContext();
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
    o.frequency.value = 740; g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.35);
  } catch { /* o navegador só libera som depois do primeiro clique */ }
}
function notificar(titulo, body, id) {
  if (!S.avisa || globalThis.Notification?.permission !== 'granted') return;
  try { const n = new Notification(titulo, { body, icon: '/crm/icone.svg', tag: id ? `conversa-${id}` : 'crm' }); n.onclick = () => { window.focus(); n.close(); if (id) abrir(id); }; } catch { /* celular: o navegador não aceita este tipo de aviso */ }
}
function evento(nome, d) {
  if (nome === 'ligacao' || nome === 'ligacoes') return LG.evento(nome, d);
  if (nome.startsWith('message.')) {
    const id = d.conversation_id;
    if (id === S.sel) {
      porMsg(d); fio(d.message_type === 1);
      if (nome === 'message.created' && d.message_type === 0 && document.hasFocus() && noFio()) marcarLida(id);
      if (nome === 'message.created' && d.attachments?.length && S.info) carregarContato();
    }
    atualizar(id);
    const c = S.cs.get(id);
    if (nome === 'message.created' && d.message_type === 0 && (id !== S.sel || !document.hasFocus()) && (!c || c.ag === null || c.ag === S.eu.id)) {
      tocar();
      if (!document.hasFocus()) notificar(d.sender?.name || c?.nome || 'Cliente', previa(d) || 'Mensagem nova', id);
    }
  } else if (nome === 'assignee.changed' || nome.startsWith('conversation.')) {
    if (/typing|recording|pinned|mentioned/.test(nome)) return;
    if (d.id) atualizar(d.id);
    const quem = d.meta?.assignee?.id;
    if (quem && !S.ags.some(g => g.id === quem)) carregarAtendentes().then(desenhar).catch(() => {}); // atendente cadastrado há pouco
  } else if (nome === 'inbox.provider_connection_updated') {
    const b = S.caixas.find(x => x.id === d.inbox_id); if (!b) return;
    b.provider_connection = d.provider_connection;
    if ($('d-zap').open && S.pareando) verZap();
    if (S.tela === 'config' && !$('config').contains(document.activeElement)) config();
  } else if (nome === 'contact.updated') {
    for (const c of S.cs.values()) if (c.contato === d.id) { c.nome = d.name ? chamar(d) : c.nome; c.tel = d.phone_number || c.tel; c.foto = d.thumbnail || c.foto; }
    desenhar();
  }
}
let jaConectou = false;
async function estado(ligado) {
  $('rede').hidden = ligado;
  if (!ligado) return;
  // Depois de uma queda, busca de novo o que pode ter chegado enquanto estava fora.
  if (jaConectou) { await tentar(carregarEtiquetas); await tentar(carregarAbertas); if (S.sel) carregarMsgs(); }
  jaConectou = true;
  tentar(LG.retomar);
}

/* ---------- ligações ---------- */
const LG = criarLigacoes({ $, S, api, adeus, esc, av, agente, hora, dia, hoje, seg, bt, quantia, pintar, tentar, avisar, confirmar, notificar, guardado, abrir, desenhar, admin });

/* ---------- início ---------- */
async function iniciar() {
  let u;
  try { u = await quemSou(); } catch (e) { if (e.status !== 401) { $('rede').hidden = false; setTimeout(iniciar, 5000); } else mostrarLogin(); return; }
  const cta = u.accounts?.find(a => a.id === u.account_id) ?? u.accounts?.[0];
  if (!cta) { mostrarLogin('Este usuário não está ligado a nenhuma conta'); return; }
  usarConta(cta.id);
  $('contatos').innerHTML = ''; S.copia = null; // os botões dependem de quem entrou
  S.eu = { id: u.id, name: u.display_name || u.name, papel: cta.role, conta: cta.id };
  S.assinatura = nomeDaAssinatura(u.message_signature) || S.eu.name;
  $('entrar').hidden = true; $('rede').hidden = true;
  desligar(); jaConectou = false;
  await tentar(async () => { await carregarAtendentes(); await carregarCaixas(); await carregarEtiquetas(); await carregarRapidas(); });
  desligar = ouvir({ token: u.pubsub_token, usuario: u.id }, evento, estado);
  await tentar(carregarAbertas);
  S.pronto = true; desenhar();
  if (!u.message_signature) abrirPerfil();
}
function mostrarLogin(erro = '') { LG.parar(); desligar(); document.querySelectorAll('dialog[open]').forEach(d => d.close()); S.eu = null; S.cs.clear(); Object.assign(S, { sel: null, pronto: false, pagFim: 0, fimAcabou: false, filtro: 'abertas', tela: 'conversas', rascunhos: {}, msgs: [], contato: null, anexos: [], ets: [], et: '', agenda: { onde: '', q: '', itens: [], pagina: 1, pronto: false }, origem: null, resp: null, edit: null, rap: [], mid: { tipo: 'fotos', itens: [], prox: null, pronto: false } }); $('contatos').innerHTML = ''; citar(); S.citadas.clear(); $('texto').value = ''; $('busca').value = ''; $('entrar').hidden = false; $('e-erro').textContent = erro; modoEntrar(false); $('e-usuario').focus(); primeiroAcesso().then(modoEntrar).catch(() => {}); }
function modoEntrar(inicio) {
  $('entrar').classList.toggle('inicio', inicio); $('e-ok').textContent = inicio ? 'Criar usuário' : 'Entrar';
  $('e-nome').required = $('e-repete').required = inicio; $('e-senha').autocomplete = inicio ? 'new-password' : 'current-password';
  if (inicio) $('e-nome').focus();
}
aoPerderSessao(() => mostrarLogin('Sua sessão terminou. Entre de novo.'));

const mostrarPrevia = () => { $('previa').innerHTML = `<b>${esc($('ass').value || 'Nome')}:</b>Bom dia! A peça já está disponível.`; };
function abrirPerfil() { $('p-quem').textContent = S.eu.name; $('ass').value = S.assinatura; mostrarPrevia(); $('d-perfil').returnValue = ''; $('d-perfil').showModal(); }

/* ---------- cliques ---------- */
$('entrar').querySelector('form').onsubmit = async e => {
  e.preventDefault(); $('e-ok').disabled = true; $('e-erro').textContent = '';
  try {
    if ($('entrar').classList.contains('inicio')) {
      if ($('e-senha').value !== $('e-repete').value) throw new Error('As duas senhas não são iguais.');
      await api('POST', '/nacional/inicio', { nome: $('e-nome').value, usuario: $('e-usuario').value, senha: $('e-senha').value });
    }
    await entrar($('e-usuario').value, $('e-senha').value); $('e-senha').value = $('e-repete').value = ''; modoEntrar(false); await iniciar();
  } catch (x) { $('e-erro').textContent = x.status === 401 ? 'Usuário ou senha incorretos.' : x.message; if (x.status === 409) modoEntrar(false); }
  $('e-ok').disabled = false;
};
$('rail').onclick = async e => {
  const t = e.target.closest('[data-tela]')?.dataset.tela; if (!t) return;
  S.tela = t; $('conversas').classList.remove('aberta'); desenhar();
  if (t === 'config') { config(); verAparelhos(); await tentar(async () => { await carregarAtendentes(); await carregarCaixas(); await carregarEtiquetas(); await carregarRapidas(); if (admin()) S.copia = await api('GET', 'copia'); }); if (S.tela === 'config') config(); if (S.copia?.copiando) acompanharCopia(); }
  if (t === 'midias') carregarMidias(S.mid.tipo);
  if (t === 'ligacoes') LG.carregar();
  if (t === 'contatos') carregarContatos();
};
$('perfil').onclick = abrirPerfil; $('ass').oninput = mostrarPrevia;
$('d-perfil').onclose = async () => {
  const r = $('d-perfil').returnValue;
  if (r === 'sair') { LG.parar(); desligar(); await sair(); mostrarLogin(); }
  if (r === 'senha') { $('d-senha').querySelector('form').reset(); $('s-erro').textContent = ''; $('d-senha').showModal(); }
  if (r !== 'ok') return;
  const n = $('ass').value.trim().replace(/[*:\s]+$/, '').replace(/^\*+/, '') || S.eu.name;
  await tentar(async () => { await api('PUT', '/api/v1/profile', { profile: { message_signature: assinar(n), ui_settings: undefined } }); S.assinatura = n; modo(); avisar('Assinatura salva'); });
};
$('s-x').onclick = () => $('d-senha').close();
$('d-senha').querySelector('form').onsubmit = async e => {
  e.preventDefault();
  const nova = $('s-nova').value;
  if (nova !== $('s-de-novo').value) { $('s-erro').textContent = 'As duas senhas novas não são iguais.'; return; }
  try {
    await api('PUT', '/api/v1/profile', { profile: { current_password: $('s-atual').value, password: nova, password_confirmation: nova } });
    $('d-senha').querySelector('form').reset(); $('d-senha').close(); avisar('Senha trocada');
  } catch (x) { $('s-erro').textContent = /current|atual/i.test(x.message) ? 'A senha atual está incorreta.' : /password|senha/i.test(x.message) ? 'A senha precisa ter pelo menos 6 caracteres.' : x.message; }
};
$('config').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  const g = S.ags.find(x => x.id === +(b.dataset.senha || b.dataset.tira));
  const r = S.rap.find(x => x.id === +(b.dataset.rapedita || b.dataset.raptira));
  if ('rapnova' in b.dataset) abrirRapida();
  if (b.dataset.rapedita) abrirRapida(r);
  if (b.dataset.raptira) confirmar('Apagar resposta rápida', `/${r.short_code}`, 'Apagar', async () => { await api('DELETE', `canned_responses/${r.id}`); await carregarRapidas(); });
  if ('novo' in b.dataset) { $('d-at').querySelector('form').reset(); $('a-erro').textContent = ''; $('d-at').showModal(); }
  if (b.dataset.senha) confirmar('Nova senha', `${g.name} sai do CRM e entra com a senha nova.`, 'Gerar senha', async () => { const r = await api('PUT', `atendentes/${g.id}`); setTimeout(credencial, 0, r); });
  if (b.dataset.tira) confirmar('Remover atendente', `${g.name} perde o acesso, e as conversas dele ficam sem atendimento.`, 'Remover', async () => { await api('DELETE', `atendentes/${g.id}`); await carregarAtendentes(); });
  if (b.id === 'libera') liberarMicrofone().then(() => { b.blur(); return verAparelhos(); }).catch(() => avisar('Libere o microfone no navegador e tente de novo'));
  if ('copia' in b.dataset) abrirCopia();
  if ('liga' in b.dataset) conectar();
  if (b.dataset.desliga) confirmar('Desconectar o WhatsApp', 'O CRM para de receber mensagens até ler um novo QR Code.', 'Desconectar', async () => { await api('POST', `inboxes/${b.dataset.desliga}/disconnect_channel_provider`); await carregarCaixas(); });
};
const simples = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().split(/\s+/)[0].replace(/[^a-z0-9._-]/g, '');
$('a-nome').oninput = () => { $('a-usuario').value = simples($('a-nome').value); };
$('d-at').querySelector('form').onsubmit = async e => {
  e.preventDefault(); $('a-erro').textContent = '';
  try {
    const r = await api('POST', 'atendentes', { nome: $('a-nome').value, usuario: $('a-usuario').value, admin: $('a-adm').checked });
    $('d-at').close(); credencial(r); await carregarAtendentes(); config();
  } catch (x) { $('a-erro').textContent = x.message; }
};
$('d-cred').querySelector('form').onsubmit = async e => {
  e.preventDefault();
  try { await navigator.clipboard.writeText($('c-dados').innerText); avisar('Acesso copiado'); $('d-cred').close(); } catch { avisar('Selecione o texto e copie com Ctrl+C'); }
};
$('d-zap').querySelector('form').onsubmit = parear; $('d-zap').onclose = () => { S.pareando = false; if (S.tela === 'config') config(); };
document.querySelectorAll('[data-fecha]').forEach(b => { b.onclick = () => b.closest('dialog').close(); });
document.querySelectorAll('.ano').forEach(n => { n.textContent = new Date().getFullYear(); });
$('f-et').onchange = () => { S.et = $('f-et').value; S.lim = 60; $('f-et').blur(); lista(); };
let buscaT;
$('busca').oninput = () => {
  S.achados = null; S.lim = 60; lista(); clearTimeout(buscaT);
  const q = $('busca').value.trim(); if (q.length < 3) return;
  buscaT = setTimeout(() => tentar(async () => {
    const [a, b] = await Promise.all([api('GET', `conversations?status=all&q=${encodeURIComponent(q)}`), api('GET', `search/conversations?q=${encodeURIComponent(q)}`)]);
    if ($('busca').value.trim() !== q) return;
    a.data.payload.forEach(por); const ids = b.payload.conversations.map(c => c.id);
    await Promise.all(ids.filter(i => !S.cs.has(i)).slice(0, 15).map(buscarConversa));
    S.achados = new Set([...a.data.payload.map(c => c.id), ...ids]); lista();
  }), 350);
};
$('filtros').onclick = e => { const b = e.target.closest('[data-f]'); if (!b) return; S.filtro = b.dataset.f; S.lim = 60; $('busca').value = ''; $('lista').scrollTop = 0; lista(); if (S.filtro === 'fim' && !S.pagFim) carregarEncerradas(); };
$('lista').onscroll = () => { const l = $('lista'); if (l.scrollHeight - l.scrollTop - l.clientHeight > 300) return; if (S.lim < S.total) { S.lim += 60; lista(); } else if (S.filtro === 'fim' && !$('busca').value) carregarEncerradas(); };
$('lista').onclick = e => { const b = e.target.closest('[data-c]'); if (b) abrir(+b.dataset.c); };
$('painel').onclick = async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.abre) abrir(+b.dataset.abre);
  if (b.dataset.pega) { b.disabled = true; if (await tentar(() => assumir(+b.dataset.pega))) avisar('Conversa assumida'); desenhar(); }
};
$('cab').onclick = e => {
  const a = e.target.closest('[data-a]')?.dataset.a, id = S.sel, c = S.cs.get(id);
  if (a === 'volta') $('conversas').classList.remove('aberta');
  if (a === 'info') { S.info = !S.info; contato(); if (S.info) carregarContato(); }
  if (a === 'assumir') tentar(() => assumir(id, c.ag !== null));
  if (a === 'ligar') LG.ligar(c);
  if (a === 'encerrar') encerrar(id);
  if (a === 'transferir') { $('para').innerHTML = S.ags.filter(g => g.id !== c.ag).map(g => `<option value="${g.id}">${esc(g.name)}</option>`).join(''); $('recado').value = ''; $('d-transf').dataset.c = id; $('d-transf').returnValue = ''; $('d-transf').showModal(); }
};
$('d-transf').onclose = () => {
  if ($('d-transf').returnValue !== 'ok') return;
  const id = +$('d-transf').dataset.c, para = +$('para').value, r = $('recado').value.trim();
  tentar(async () => {
    if (r) await api('POST', `conversations/${id}/messages`, { content: proteger(r), private: true });
    await api('POST', `conversations/${id}/assignments`, { assignee_id: para });
    await buscarConversa(id); avisar(`Transferida para ${agente(para)}`);
  });
};
$('fio').onclick = e => {
  const mb = e.target.closest('[data-menu]'); if (mb) return menu(+mb.dataset.menu, mb);
  const ir = e.target.closest('[data-ir]')?.dataset.ir;
  if (ir) { const n = [...$('fio').children].find(x => x.dataset.k === ir); if (n) { n.scrollIntoView({ block: 'center' }); n.classList.remove('pisca'); void n.offsetWidth; n.classList.add('pisca'); } else avisar('A mensagem está mais acima. Use Mensagens anteriores'); return; }
  if (e.target.id === 'mais') { e.target.disabled = true; carregarMsgs(S.msgs.find(m => !m.local)?.id); }
  const re = e.target.dataset.re; if (re) { e.target.disabled = true; tentar(() => api('POST', `conversations/${S.sel}/messages/${re}/retry`)); }
};
$('contato').onclick = e => { const a = e.target.closest('[data-a]')?.dataset.a; if (a === 'salvar-contato') abrirContato(S.origem); if (a === 'info') { S.info = false; contato(); } };
$('contato').addEventListener('change', e => {
  if (e.target.id !== 'obs' || !S.contato) return;
  const p = S.contato, v = e.target.value; p.custom_attributes = { ...p.custom_attributes, observacoes: v };
  tentar(async () => { await api('PUT', `contacts/${p.id}`, { custom_attributes: { observacoes: v } }); avisar('Observação salva'); });
});
$('config').onchange = e => {
  if (e.target.id === 'limite') { S.limite = Math.min(600, Math.max(1, Math.round(+e.target.value) || 30)); e.target.value = S.limite; guardar('crm_limite', S.limite); }
  if (e.target.id === 'tema') { guardar('crm_tema', e.target.value); aplicarTema(e.target.value); }
  if (e.target.id === 'avisa') {
    const c = e.target;
    if (!c.checked) { S.avisa = false; guardar('crm_avisa', false); return; }
    c.checked = false;
    if (!globalThis.Notification) return avisar('Este navegador não mostra avisos');
    Notification.requestPermission().then(p => {
      if (p !== 'granted') return avisar('O navegador bloqueou os avisos deste endereço');
      S.avisa = true; guardar('crm_avisa', true); if (c.isConnected) c.checked = true;
      notificar('Nacional CRM', 'Os avisos vão aparecer assim.');
    });
  }
  if (e.target.id === 'toca') { S.toca = e.target.checked; guardar('crm_toca', S.toca); e.target.blur(); config(); LG.cartoes(); }
  if (e.target.id === 'mic-lig' || e.target.id === 'fone') guardar(`crm_${e.target.id}`, e.target.value);
  if (e.target.id === 'som') { S.som = e.target.checked; guardar('crm_som', S.som); tocar(); }
};
$('m-msg').onclick = () => { S.nota = false; modo(); }; $('m-nota').onclick = () => { if (S.resp || S.edit) largar(); S.nota = true; parar(false); modo(); };
$('texto').oninput = () => { altura(); botoes(); rapN = 0; rapidas(); };
$('rapidas').onclick = e => { const id = e.target.closest('[data-rap]')?.dataset.rap; if (id) usarRapida(+id); };
$('texto').onblur = () => setTimeout(() => { if (!$('form').contains(document.activeElement)) $('rapidas').hidden = true; }, 150);
$('cit').onclick = e => { if (e.target.closest('button')) { largar(); $('texto').focus(); } };
$('emo').onclick = () => escolher($('emo'), x => { const t = $('texto'); t.setRangeText(x, t.selectionStart, t.selectionEnd, 'end'); altura(); botoes(); t.focus(); });
$('nova').onclick = () => { $('d-nova').querySelector('form').reset(); $('n-erro').textContent = ''; $('d-nova').showModal(); };
$('d-nova').querySelector('form').onsubmit = novaConversa;
$('contatos').onclick = e => {
  const b = e.target.closest('button'); if (!b) return; const A = S.agenda, d = b.dataset;
  if ('onde' in d) { A.onde = d.onde; carregarContatos(); }
  if (d.ct === 'novo') abrirContato();
  if (d.ct === 'historico') historico();
  if (d.ct === 'mais') carregarContatos(true);
  if (d.ct === 'backup') backupContatos();
  if (d.ct === 'importar') $('vcf').click();
  if (d.salva) abrirContato(A.itens[d.salva]);
  if (d.fala) { const o = A.itens[d.fala]; if (o.conversa) return abrir(o.conversa); $('nova').click(); $('n-num').value = o.telefone; $('n-nome').value = salvo(o) ? o.nome : ''; }
};
$('vcf').onchange = () => { const f = $('vcf').files[0]; $('vcf').value = ''; importarContatos(f); };
$('midias').onclick = e => {
  const a = e.target.closest('[data-midia]')?.dataset.midia; if (a) carregarMidias(a);
  if (e.target.closest('[data-mais-midia]')) carregarMidias();
  const c = e.target.closest('[data-abre]')?.dataset.abre; if (c) abrir(+c);
};
$('texto').onkeydown = e => {
  if (!$('rapidas').hidden) {
    const op = $('rapidas').querySelectorAll('[data-rap]');
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); rapN = (rapN + (e.key === 'ArrowDown' ? 1 : op.length - 1)) % op.length; return rapidas(); }
    if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Tab') { e.preventDefault(); return usarRapida(+op[rapN].dataset.rap); }
    if (e.key === 'Escape') { $('rapidas').hidden = true; return; }
  }
  if (e.key === 'Escape' && (S.resp || S.edit)) return largar();
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('form').requestSubmit(); } };
$('form').onsubmit = e => { e.preventDefault(); if (G) return; const x = $('texto').value.trim(); if (!x) return; if (S.edit) return salvarEdicao(x); $('rapidas').hidden = true; $('texto').value = ''; altura(); botoes(); enviar(x); $('texto').focus(); };
$('anexo').onclick = () => $('arq').click();
$('arq').onchange = () => { const f = [...$('arq').files]; $('arq').value = ''; anexar(f); };
// Copiar do Excel ou do Word traz texto e imagem juntos; nesse caso vale o texto.
document.addEventListener('paste', e => {
  const f = [...(e.clipboardData?.files || [])];
  if (!f.length || e.clipboardData.getData('text/plain') || !noFio() || !S.sel || (e.target.closest?.('input,textarea') && e.target.id !== 'texto')) return;
  e.preventDefault(); anexar(f);
});
const comArquivo = e => e.dataTransfer?.types.includes('Files'), alvo = document.querySelector('.right');
document.addEventListener('dragover', e => { if (!comArquivo(e)) return; e.preventDefault(); const aqui = !!S.sel && !G && alvo.contains(e.target) && !document.querySelector('dialog[open]'); alvo.classList.toggle('solta', aqui); if (!aqui) e.dataTransfer.dropEffect = 'none'; });
document.addEventListener('dragleave', e => { if (!e.relatedTarget) alvo.classList.remove('solta'); });
document.addEventListener('drop', e => { if (!comArquivo(e)) return; e.preventDefault(); alvo.classList.remove('solta'); if (alvo.contains(e.target)) anexar(e.dataTransfer.files); });
$('mic').onclick = gravar; $('g-fora').onclick = () => parar(false); $('g-env').onclick = () => parar(true);
// O servidor pode anunciar a foto antes de terminar de gravá-la; tenta de novo por alguns segundos.
document.addEventListener('error', e => {
  const i = e.target, n = +(i.dataset?.n || 0);
  if (i.tagName !== 'IMG' || n >= 5) return;
  i.dataset.n = n + 1;
  setTimeout(() => { const u = i.src; i.removeAttribute('src'); i.src = u; }, 500 * (n + 1));
}, true);
addEventListener('focus', () => { if (S.sel && S.cs.get(S.sel)?.novas) { marcarLida(S.sel); desenhar(); } });
matchMedia('(max-width:1180px)').onchange = e => { if (e.matches && S.info) { S.info = false; contato(); } };
setInterval(() => { if (S.eu && S.tela !== 'config') desenhar(); }, 30000);

if (temSessao()) iniciar(); else mostrarLogin();
