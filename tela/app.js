import { api, entrar, primeiroAcesso, usuarioDe, quemSou, sair, ouvir, usarConta, aoPerderSessao, temSessao } from './api.js';
import { esc, proteger, assinar, nomeDaAssinatura, resumo, formatar } from './texto.js';
import { paraOgg } from './ogg.js';
import { recortar } from './cortar.js';

const $ = i => document.getElementById(i);
const guardado = (k, v) => { try { return JSON.parse(localStorage.getItem(k)) ?? v; } catch { return v; } };
const guardar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem armazenamento, vale só até fechar */ } };
const TELAS = ['conversas', 'painel', 'config'];
const S = {
  eu: null, ags: [], caixas: [], cs: new Map(), sel: null, msgs: [], antigas: false, contato: null, anexos: [],
  tela: 'conversas', filtro: 'abertas', lim: 60, nota: false, rascunhos: {}, info: innerWidth > 1180,
  ets: [], et: '', limite: guardado('crm_limite', 30), som: guardado('crm_som', true), pagFim: 0, fimAcabou: false, achados: null, pronto: false,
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
const dia = t => hoje(t) ? 'Hoje' : new Date(t).toLocaleDateString('pt-BR');
const seg = n => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
// Só mexe na página quando algo mudou, para não perder o foco nem interromper um áudio.
const pintar = (el, html) => { if (el.pintado !== html) { el.pintado = html; el.innerHTML = html; } };
let relogio;
const avisar = t => { $('aviso').textContent = t; $('aviso').hidden = false; clearTimeout(relogio); relogio = setTimeout(() => { $('aviso').hidden = true; }, 3500); };
const tentar = async f => { try { return await f(); } catch (e) { avisar(e.message); return undefined; } };

/* ---------- conversas ---------- */
const ler = j => {
  const ult = j.last_non_activity_message ?? j.messages?.at(-1);
  // Resposta dada pelo celular também encerra a espera, embora o servidor não a conte.
  const respondida = ult && ult.message_type !== 0 && !ult.private;
  const p = j.meta?.sender ?? {}, a = j.meta?.assignee_type === 'AgentBot' ? null : j.meta?.assignee;
  return {
    id: j.id, contato: p.id, nome: p.name || p.phone_number || 'Sem nome', tel: p.phone_number || '', foto: p.thumbnail || '',
    ag: a?.id ?? null, aberta: j.status !== 'resolved', novas: j.unread_count || 0, espera: respondida ? 0 : (j.waiting_since || 0) * 1000,
    ult, t: (j.last_activity_at || j.created_at) * 1000, caixa: j.inbox_id, et: j.labels || [],
  };
};
// Conversas de grupo ficam fora do CRM.
const por = j => { if (j?.id && j.meta && j.group_type !== 'group') S.cs.set(j.id, ler(j)); };
const st = c => !c.aberta ? 'fim' : c.ag === null ? 'sem' : c.espera ? 'esp' : 'ok';
const tarde = c => c.espera && Date.now() - c.espera >= S.limite * 6e4;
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
const rot = c => {
  const s = st(c);
  if (s === 'fim') return '<span class="tag">Encerrada</span>';
  if (s === 'sem') return `<span class="tag sem">Sem atendimento${c.espera ? ` ${ha(c.espera)}` : ', já respondida'}</span>`;
  return `<span class="tag ${s === 'esp' ? (tarde(c) ? 'sem' : 'esp') : ''}">${esc(agente(c.ag))}${s === 'esp' ? `, aguardando ${ha(c.espera)}` : ''}</span>`;
};
const TIPO = { image: 'Foto', audio: 'Áudio', video: 'Vídeo', file: 'Documento', location: 'Localização', contact: 'Contato' };
const previa = m => {
  if (!m) return '';
  if (m.content_attributes?.deleted) return 'Mensagem apagada';
  const texto = resumo(m.content), tipo = TIPO[m.attachments?.[0]?.file_type] || '';
  // Arquivo sem legenda leva só a assinatura; mostra "Gustavo: Documento".
  return tipo && /^\*\*[^\n]+:\*\*\s*$/.test(m.content || '') ? `${texto} ${tipo}` : texto || tipo;
};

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
  pintar($('filtros'), Object.entries(F).map(([k, [r, f]]) => `<button data-f="${k}" aria-pressed="${!q && S.filtro === k}">${r}${k === 'fim' ? '' : ` ${todas.filter(f).length}`}</button>`).join(''));
  const r = q ? todas.filter(c => c.nome.toLowerCase().includes(q) || (so.length > 2 && c.tel.includes(so)) || S.achados?.has(c.id)) : todas.filter(c => F[S.filtro][1](c) && (!S.et || c.et.includes(S.et)));
  if (S.et && !S.ets.some(e => e.title === S.et)) S.et = '';
  $('f-et').hidden = !S.ets.length;
  if (document.activeElement !== $('f-et')) { pintar($('f-et'), `<option value="">Todas as etiquetas</option>${S.ets.map(e => `<option value="${esc(e.title)}">${esc(e.description || e.title)}, ${todas.filter(c => c.aberta && c.et.includes(e.title)).length}</option>`).join('')}`); $('f-et').value = S.et; }
  r.sort((a, b) => !q && (S.filtro === 'sem' || S.filtro === 'esp') ? porEspera(a, b) : b.t - a.t);
  pintar($('lista'), r.slice(0, S.lim).map(c => {
    const m = c.ult, nossa = m && m.message_type !== 0;
    return `<button class="conv" data-c="${c.id}" aria-current="${c.id === S.sel}">${av(c.nome, c.contato ?? 0, c.foto)}<div><div class="lin"><b>${esc(c.nome)}</b><span class="hr">${hoje(c.t) ? hora(c.t) : dia(c.t)}</span></div><div class="lin"><span class="pv">${m?.private ? 'Nota: ' : nossa && !m.sender ? 'Celular: ' : ''}${esc(previa(m))}</span>${c.novas && c.aberta ? `<span class="n">${c.novas}</span>` : ''}</div>${rot(c)}${etiquetas(c)}</div></button>`;
  }).join('') || `<p class="vazio">${S.pronto ? 'Nenhuma conversa aqui.' : 'Carregando…'}</p>`);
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
  pintar($('cab'), `<button class="ic" id="volta" data-a="volta" aria-label="Voltar">${TEL}</button>${av(c.nome, c.contato ?? 0, c.foto)}<button class="q" data-a="info" aria-label="Dados do contato"><b>${esc(c.nome)}</b>${rot(c)}${etiquetas(c)}</button><div class="acoes">${c.aberta ? `${c.ag === S.eu.id ? '' : `<button class="${c.ag === null ? 'go' : ''}" data-a="assumir">Assumir</button>`}<button data-a="transferir">Transferir</button><button data-a="encerrar">Encerrar</button>` : '<button class="go" data-a="assumir">Reabrir</button>'}</div>`);
}
function modo() {
  $('form').classList.toggle('nota', S.nota);
  $('m-msg').setAttribute('aria-pressed', !S.nota); $('m-nota').setAttribute('aria-pressed', S.nota);
  $('texto').placeholder = S.nota ? 'Só a equipe vê esta nota' : 'Digite uma mensagem';
  $('dica').textContent = S.nota ? 'O cliente não recebe' : `Assinando como ${S.assinatura}`;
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
const ESTADO = { progress: 'Enviando', sent: '✓', delivered: '✓✓', read: '<span class="lida">✓✓</span>' };
function balao(m) {
  const t = m.created_at * 1000;
  if (m.message_type === 2) return `<div class="ev">${esc(m.content)}, ${hora(t)}</div>`;
  const cls = m.private ? 'n' : m.message_type === 0 ? 'c' : m.sender ? 'a' : 'p', apagada = m.content_attributes?.deleted;
  const assinada = /^\*\*[^\n]+:\*\* *(\n|$)/.test(m.content || '');
  // Foto sem legenda aparece sem nome; o autor fica na dica do balão.
  const foto = !apagada && m.attachments?.length > 0 && m.attachments.every(a => a.file_type === 'image');
  const so = foto && cls !== 'n' && (!m.content?.trim() || /^\*\*[^\n]+:\*\*\s*$/.test(m.content));
  const quem = so ? '' : cls === 'n' ? `<b>Nota interna de ${esc(m.sender?.name || 'atendente')}</b>` : cls === 'p' ? '<b>Celular</b>' : cls === 'a' && !assinada ? `<b>${esc(m.sender.name)}</b>` : '';
  let corpo = apagada ? '<em>Mensagem apagada</em>' : m.content_attributes?.is_reaction ? `Reagiu com ${esc(m.content)}` : (m.attachments || []).map(anexo).join('') + (so || !m.content ? '' : foto ? `<div class="leg">${formatar(m.content)}</div>` : formatar(m.content));
  if (assinada && !apagada) corpo = corpo.replace(/<\/strong>\n/, '</strong><br>');
  const falha = m.status === 'failed' ? `<span class="falha">Não enviada${m.local ? '' : ` <button data-re="${m.id}">Tentar de novo</button>`}</span>` : '';
  return `<div class="m ${cls}${foto ? ' ft' : ''}${so ? ' so' : ''}"${so && cls !== 'c' ? ` title="${esc(m.sender?.name || 'Celular')}"` : ''}>${quem}${corpo}${falha}<time>${hora(t)}${cls === 'a' ? ` ${ESTADO[m.status] ?? ''}` : ''}</time></div>`;
}
function fio(rolar) {
  const el = $('fio'), noFim = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  const partes = S.antigas ? [['mais', '<button class="mais" id="mais">Mensagens anteriores</button>']] : [];
  let d = '';
  for (const m of S.msgs) {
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
async function abrir(id) {
  if (S.sel !== id) { parar(false); if (S.sel) S.rascunhos[S.sel] = $('texto').value; S.msgs = []; S.antigas = false; S.contato = null; S.anexos = []; S.nota = false; $('texto').value = S.rascunhos[id] || ''; if (innerWidth <= 1180) S.info = false; }
  S.sel = id; S.tela = 'conversas'; $('conversas').classList.add('aberta');
  if (!S.cs.has(id)) await buscarConversa(id);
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
async function enviar(texto, arquivo, voz) {
  const id = S.sel, c = S.cs.get(id), nota = S.nota, echo = crypto.randomUUID();
  const corpo = nota ? proteger(texto) : voz || (arquivo?.type.startsWith('image/') && !texto) ? '' : [assinar(S.assinatura), proteger(texto)].filter(Boolean).join('\n');
  const local = { id: `local-${echo}`, echo_id: echo, local: true, content: corpo || (voz ? 'Enviando áudio…' : arquivo ? 'Enviando arquivo…' : ''), message_type: 1, private: nota, status: 'progress', created_at: Date.now() / 1000, sender: { name: S.eu.name } };
  porMsg(local); fio(true);
  try {
    if (!nota && (!c.aberta || c.ag === null)) await assumir(id, false);
    let dados = { content: corpo, private: nota, echo_id: echo };
    if (arquivo) {
      const f = new FormData();
      Object.entries(dados).forEach(([k, v]) => f.append(k, v));
      f.append('attachments[]', arquivo, arquivo.name);
      if (voz) { f.append('is_voice_message', 'true'); f.append('is_recorded_audio', 'true'); }
      dados = f;
    }
    const m = await api('POST', `conversations/${id}/messages`, dados);
    if (S.sel === id) { S.msgs = S.msgs.filter(x => x.echo_id !== echo); porMsg({ ...m, echo_id: echo }); fio(true); }
    return true;
  } catch (e) {
    avisar(`Mensagem não enviada: ${e.message}`);
    if (S.sel === id) { S.msgs = S.msgs.filter(x => x.echo_id !== echo); fio(true); if (texto && !$('texto').value) { $('texto').value = texto; altura(); botoes(); } } else if (texto) S.rascunhos[id] ||= texto;
    return false;
  }
}
// A foto passa pelo corte antes de ir; os outros arquivos vão direto.
async function anexar(f) {
  const id = S.sel, escrever = x => { $('texto').value = x; altura(); botoes(); };
  if (!f || !id || G || document.querySelector('dialog[open]')) return;
  if (f.size > 40 * 1048576) return avisar('O arquivo passa de 40 MB');
  let x = $('texto').value.trim();
  if (f.type.startsWith('image/')) {
    const r = await recortar(f, x, S.nota ? 'Foto na nota interna' : 'Enviar foto');
    if (S.sel !== id) return;
    if (!r.enviar) { escrever(r.texto); return $('texto').focus(); }
    ({ arquivo: f, texto: x } = r);
  }
  escrever(''); $('texto').focus();
  // Se não foi, a foto volta já cortada para tentar de novo.
  if (!await enviar(x, f) && S.sel === id && f.type.startsWith('image/')) anexar(f);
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
  const id = S.sel, [p, a] = await Promise.all([tentar(() => api('GET', `contacts/${c.contato}`)), tentar(() => api('GET', `conversations/${id}/attachments`))]);
  if (S.sel !== id) return;
  S.contato = p?.payload ?? null; S.anexos = a?.payload ?? []; contato();
}
function contato() {
  const c = S.cs.get(S.sel), ver = S.info && !!c;
  $('contato').hidden = !ver; $('conversas').classList.toggle('info', ver);
  if (!ver || document.activeElement?.id === 'obs') return;
  const fotos = S.anexos.filter(a => a.file_type === 'image'), outros = S.anexos.filter(a => a.file_type !== 'image');
  pintar($('contato'), `<header><h2>Contato</h2><button class="ic" data-a="info" aria-label="Fechar">${X}</button></header>${av(c.nome, c.contato ?? 0, c.foto)}<div class="c"><b>${esc(c.nome)}</b><br>${esc(c.tel)}</div>
  <h3>Responsável</h3><div>${c.ag === null ? 'Sem responsável' : esc(agente(c.ag))}</div>
  <h3>Etiquetas do WhatsApp</h3>${etiquetas(c) || '<span class="pv">Nenhuma etiqueta.</span>'}
  <h3>Observações da equipe</h3><textarea id="obs" aria-label="Observações da equipe" placeholder="Visível só para a equipe" ${S.contato ? '' : 'disabled'}>${esc(S.contato?.custom_attributes?.observacoes)}</textarea>
  <h3>Mídias e documentos</h3>${fotos.length ? `<div class="galeria">${fotos.map(a => `<a href="${esc(a.data_url)}" target="_blank" rel="noopener"><img src="${esc(a.thumb_url || a.data_url)}" alt="Foto" loading="lazy"></a>`).join('')}</div>` : ''}${outros.map(anexo).join('')}${S.anexos.length ? '' : '<span class="pv">Nenhuma mídia nesta conversa.</span>'}`);
}

/* ---------- painel e configurações ---------- */
function painel() {
  const cs = [...S.cs.values()], L = k => cs.filter(c => st(c) === k).sort(porEspera), sem = L('sem'), esp = L('esp'), ok = L('ok');
  const li = (r, cl, vz) => r.map(c => `<div class="li"><button class="abre" data-abre="${c.id}"><b>${esc(c.nome)}</b>${c.ag === null ? esc(previa(c.ult)) : `Com ${esc(agente(c.ag))}`}</button><span class="t ${c.espera ? (tarde(c) ? 'sem' : cl) : ''}">${c.espera ? dur(c.espera) : 'Respondida'}</span>${c.ag === null ? `<button data-pega="${c.id}">Assumir</button>` : ''}</div>`).join('') || `<p class="vazio">${vz}</p>`;
  pintar($('painel'), `<h1>Painel</h1><div class="nums"><div class="sem"><strong>${sem.length}</strong><span>Sem atendimento</span></div><div class="esp"><strong>${esp.length}</strong><span>Aguardando resposta</span></div><div><strong>${ok.length}</strong><span>Respondidas</span></div></div>
  <div class="duas"><section><h2>Sem atendimento</h2>${li(sem, 'sem', 'Todos os clientes têm um atendente.')}</section><section><h2>Aguardando resposta</h2>${li(esp, 'esp', 'Ninguém está esperando resposta.')}</section></div>
  <section><h2>Quem atende quem</h2>${S.ags.map(g => { const r = cs.filter(c => c.aberta && c.ag === g.id).sort(porEspera); return `<div class="at"><div class="w">${av(g.name, g.id)}<div><b>${esc(g.name)}</b><span>${r.length === 1 ? '1 conversa' : `${r.length} conversas`}</span></div></div><div class="chips">${r.map(c => `<button data-abre="${c.id}" class="${st(c)}">${esc(c.nome)}${c.espera ? `, ${dur(c.espera)}` : ''}</button>`).join('') || '<span class="tag">Livre</span>'}</div></div>`; }).join('')}</section>`);
}
const LIG = { open: 'Conectado', connecting: 'Conectando', close: 'Desconectado' };
function config() {
  const adm = S.eu.papel === 'administrator';
  $('config').innerHTML = `<h1>Configurações</h1><section>${S.caixas.map(b => `<div class="op"><b>${esc(b.name)}</b><span>${esc(b.phone_number || 'Sem número')}${b.provider_connection ? `, ${LIG[b.provider_connection.connection] ?? 'Desconectado'}` : ''}</span>${adm && b.provider_connection ? `<div class="bts"><button ${b.provider_connection.connection === 'open' ? `data-desliga="${b.id}">Desconectar` : `class="go" data-liga="${b.id}">Conectar`}</button></div>` : '<span></span>'}</div>`).join('') || `<div class="op"><b>WhatsApp</b><span>Nenhum número conectado</span>${adm ? '<div class="bts"><button class="go" data-liga="">Conectar</button></div>' : '<span></span>'}</div>`}
  <label class="op"><b>Alerta de espera</b><span>Minutos até o cliente aparecer em vermelho</span><input type="number" id="limite" min="1" max="600" value="${S.limite}"></label>
  <label class="op"><b>Som de nova mensagem</b><span>Vale só neste computador</span><input type="checkbox" id="som" ${S.som ? 'checked' : ''}></label></section>
  ${S.ets.length ? `<section><h2>Etiquetas do WhatsApp</h2>${S.ets.map(e => { const n = [...S.cs.values()].filter(c => c.aberta && c.et.includes(e.title)).length; return `<div class="li"><div class="abre">${etiqueta(e.title)}</div><span class="hr">${n === 1 ? '1 conversa aberta' : `${n} conversas abertas`}</span></div>`; }).join('')}</section>` : ''}
  <section><div class="tit2"><h2>Atendentes</h2>${adm ? '<button class="go" data-novo>Novo atendente</button>' : ''}</div>${S.ags.map(g => `<div class="li pes">${av(g.name, g.id)}<div class="abre"><b>${esc(g.name)}</b>${esc(usuarioDe(g.email))}, ${g.role === 'administrator' ? 'administrador' : 'atendente'}</div>${adm && g.id !== S.eu.id ? `<div class="bts"><button data-senha="${g.id}">Nova senha</button><button class="mal" data-tira="${g.id}">Remover</button></div>` : ''}</div>`).join('')}</section>`;
}
const carregarAtendentes = async () => { S.ags = await api('GET', 'agents'); };

/* ---------- atendentes e conexão, só para o administrador ---------- */
function confirmar(titulo, texto, botao, fazer) {
  $('k-tit').textContent = titulo; $('k-txt').textContent = texto; $('k-ok').textContent = botao; $('k-erro').textContent = ''; $('k-ok').disabled = false;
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
  for (const v of TELAS) $(v).hidden = v !== S.tela;
  document.querySelectorAll('[data-tela]').forEach(b => b.setAttribute('aria-current', b.dataset.tela === S.tela));
  pintar($('perfil'), av(S.eu.name, S.eu.id)); $('perfil').title = `Usuário do CRM: ${S.eu.name}`; $('perfil').setAttribute('aria-label', $('perfil').title);
  if (S.tela === 'painel') painel();
  else if (S.tela === 'conversas') { lista(); cabecalho(); contato(); }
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
function evento(nome, d) {
  if (nome.startsWith('message.')) {
    const id = d.conversation_id;
    if (id === S.sel) {
      porMsg(d); fio(d.message_type === 1);
      if (nome === 'message.created' && d.message_type === 0 && document.hasFocus() && S.tela === 'conversas') marcarLida(id);
      if (nome === 'message.created' && d.attachments?.length && S.info) carregarContato();
    }
    atualizar(id);
    const c = S.cs.get(id);
    if (nome === 'message.created' && d.message_type === 0 && (id !== S.sel || !document.hasFocus()) && (!c || c.ag === null || c.ag === S.eu.id)) tocar();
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
    for (const c of S.cs.values()) if (c.contato === d.id) { c.nome = d.name || c.nome; c.tel = d.phone_number || c.tel; c.foto = d.thumbnail || c.foto; }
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
}

/* ---------- início ---------- */
async function iniciar() {
  let u;
  try { u = await quemSou(); } catch (e) { if (e.status !== 401) { $('rede').hidden = false; setTimeout(iniciar, 5000); } else mostrarLogin(); return; }
  const cta = u.accounts?.find(a => a.id === u.account_id) ?? u.accounts?.[0];
  if (!cta) { mostrarLogin('Este usuário não está ligado a nenhuma conta'); return; }
  usarConta(cta.id);
  S.eu = { id: u.id, name: u.display_name || u.name, papel: cta.role, conta: cta.id };
  S.assinatura = nomeDaAssinatura(u.message_signature) || S.eu.name;
  $('entrar').hidden = true; $('rede').hidden = true;
  desligar(); jaConectou = false;
  await tentar(async () => { await carregarAtendentes(); await carregarCaixas(); await carregarEtiquetas(); });
  desligar = ouvir({ token: u.pubsub_token, usuario: u.id }, evento, estado);
  await tentar(carregarAbertas);
  S.pronto = true; desenhar();
  if (!u.message_signature) abrirPerfil();
}
function mostrarLogin(erro = '') { desligar(); document.querySelectorAll('dialog[open]').forEach(d => d.close()); S.eu = null; S.cs.clear(); Object.assign(S, { sel: null, pronto: false, pagFim: 0, fimAcabou: false, filtro: 'abertas', tela: 'conversas', rascunhos: {}, msgs: [], contato: null, anexos: [], ets: [], et: '' }); $('texto').value = ''; $('busca').value = ''; $('entrar').hidden = false; $('e-erro').textContent = erro; modoEntrar(false); $('e-usuario').focus(); primeiroAcesso().then(modoEntrar).catch(() => {}); }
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
  if (t === 'config') { config(); await tentar(async () => { await carregarAtendentes(); await carregarCaixas(); await carregarEtiquetas(); }); if (S.tela === 'config') config(); }
};
$('perfil').onclick = abrirPerfil; $('ass').oninput = mostrarPrevia;
$('d-perfil').onclose = async () => {
  const r = $('d-perfil').returnValue;
  if (r === 'sair') { desligar(); await sair(); mostrarLogin(); }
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
  } catch (x) { $('s-erro').textContent = /current password/i.test(x.message) ? 'A senha atual está incorreta.' : /password/i.test(x.message) ? 'Use pelo menos 8 caracteres, com maiúscula, minúscula, número e símbolo.' : x.message; }
};
$('config').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  const g = S.ags.find(x => x.id === +(b.dataset.senha || b.dataset.tira));
  if ('novo' in b.dataset) { $('d-at').querySelector('form').reset(); $('a-erro').textContent = ''; $('d-at').showModal(); }
  if (b.dataset.senha) confirmar('Nova senha', `${g.name} sai do CRM em todos os computadores e entra de novo com a senha provisória.`, 'Gerar senha', async () => { const r = await api('PUT', `atendentes/${g.id}`); setTimeout(credencial, 0, r); });
  if (b.dataset.tira) confirmar('Remover atendente', `${g.name} perde o acesso, e as conversas dele voltam para Sem atendimento. As mensagens continuam guardadas.`, 'Remover', async () => { await api('DELETE', `atendentes/${g.id}`); await carregarAtendentes(); });
  if ('liga' in b.dataset) conectar();
  if (b.dataset.desliga) confirmar('Desconectar o WhatsApp', 'O CRM para de receber e enviar mensagens até alguém ler um novo QR Code. As conversas continuam guardadas.', 'Desconectar', async () => { await api('POST', `inboxes/${b.dataset.desliga}/disconnect_channel_provider`); await carregarCaixas(); });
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
  if (e.target.id === 'mais') { e.target.disabled = true; carregarMsgs(S.msgs.find(m => !m.local)?.id); }
  const re = e.target.dataset.re; if (re) { e.target.disabled = true; tentar(() => api('POST', `conversations/${S.sel}/messages/${re}/retry`)); }
};
$('contato').onclick = e => { if (e.target.closest('[data-a]')) { S.info = false; contato(); } };
$('contato').addEventListener('change', e => {
  if (e.target.id !== 'obs' || !S.contato) return;
  const p = S.contato, v = e.target.value; p.custom_attributes = { ...p.custom_attributes, observacoes: v };
  tentar(async () => { await api('PUT', `contacts/${p.id}`, { custom_attributes: { observacoes: v } }); avisar('Observação salva'); });
});
$('config').onchange = e => {
  if (e.target.id === 'limite') { S.limite = Math.min(600, Math.max(1, Math.round(+e.target.value) || 30)); e.target.value = S.limite; guardar('crm_limite', S.limite); }
  if (e.target.id === 'som') { S.som = e.target.checked; guardar('crm_som', S.som); tocar(); }
};
$('m-msg').onclick = () => { S.nota = false; modo(); }; $('m-nota').onclick = () => { S.nota = true; parar(false); modo(); };
$('texto').oninput = () => { altura(); botoes(); };
$('texto').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('form').requestSubmit(); } };
$('form').onsubmit = e => { e.preventDefault(); if (G) return; const x = $('texto').value.trim(); if (!x) return; $('texto').value = ''; altura(); botoes(); enviar(x); $('texto').focus(); };
$('anexo').onclick = () => $('arq').click();
$('arq').onchange = () => { const f = $('arq').files[0]; $('arq').value = ''; anexar(f); };
// Copiar do Excel ou do Word traz texto e imagem juntos; nesse caso vale o texto.
document.addEventListener('paste', e => {
  const f = e.clipboardData?.files[0];
  if (!f || e.clipboardData.getData('text/plain') || S.tela !== 'conversas' || !S.sel || (e.target.closest?.('input,textarea') && e.target.id !== 'texto')) return;
  e.preventDefault(); anexar(f);
});
const comArquivo = e => e.dataTransfer?.types.includes('Files'), alvo = document.querySelector('.right');
document.addEventListener('dragover', e => { if (!comArquivo(e)) return; e.preventDefault(); const aqui = !!S.sel && !G && alvo.contains(e.target) && !document.querySelector('dialog[open]'); alvo.classList.toggle('solta', aqui); if (!aqui) e.dataTransfer.dropEffect = 'none'; });
document.addEventListener('dragleave', e => { if (!e.relatedTarget) alvo.classList.remove('solta'); });
document.addEventListener('drop', e => { if (!comArquivo(e)) return; e.preventDefault(); alvo.classList.remove('solta'); if (alvo.contains(e.target)) anexar(e.dataTransfer.files[0]); });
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
