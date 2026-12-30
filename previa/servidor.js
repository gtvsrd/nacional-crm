// Servidor de mentira da prévia: responde como o servidor real, só na memória da página.
// Tem as mesmas funções de tela/api.js, para a prévia usar o código real da tela.
const espera = ms => new Promise(r => setTimeout(r, ms));
const agora = () => Date.now() / 1000;
const copia = x => structuredClone(x);
export class Falha extends Error { constructor(status, msg) { super(msg); this.status = status; } }

const desenho = d => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 120" width="640" height="480">${d}</svg>`)}`;
const FOTOS = [
  desenho('<rect width="160" height="120" fill="#c9d3dc"/><circle cx="58" cy="62" r="36" fill="#59636e"/><circle cx="58" cy="62" r="29" fill="#c9d3dc"/><circle cx="58" cy="62" r="12" fill="#59636e"/><path d="M58 28v68M24 62h68" stroke="#59636e" stroke-width="6"/><circle cx="122" cy="62" r="17" fill="#59636e"/><circle cx="122" cy="62" r="6" fill="#c9d3dc"/><path d="M58 24 122 43M58 100l64-19" stroke="#2b3138" stroke-width="5" stroke-dasharray="6 3"/>'),
  desenho('<rect width="160" height="120" fill="#e3d8c8"/><path d="M34 34q46-18 92 0l-6 32q-40-12-80 0z" fill="#3b3f45"/><path d="M42 40q38-13 76 0l-3 17q-35-9-70 0z" fill="#8a5a3c"/><path d="M34 78q46-18 92 0l-6 24q-40-12-80 0z" fill="#3b3f45"/>'),
];

const VIDEO = URL.createObjectURL(new Blob([Uint8Array.from(atob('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'), c => c.charCodeAt(0))], { type: 'video/webm' }));
const usuarios = [['Gustavo', 'administrator'], ['Ana', 'agent'], ['Bruno', 'agent'], ['Carla', 'agent'], ['Diego', 'agent'], ['Elisa', 'agent']]
  .map(([name, role], i) => ({ id: i + 1, name, role, email: `${name.toLowerCase()}@nacional.local`, message_signature: `**${name}:**` }));
const ETS = [['novo-cliente', 'Novo cliente', '#64c4ff'], ['novo-pedido', 'Novo pedido', '#ffd429'], ['pagamento-pendente', 'Pagamento pendente', '#ff9dff'], ['pago', 'Pago', '#6d7cce'], ['pedido-finalizado', 'Pedido finalizado', '#55ccb3']].map(([title, description, color], id) => ({ id: id + 1, title, description, color }));
const DE = [['novo-pedido'], ['novo-cliente'], [], ['novo-pedido'], ['pedido-finalizado'], [], ['novo-pedido', 'pagamento-pendente'], [], ['pagamento-pendente'], ['pago']];
const contatos = [], conversas = [], ouvintes = new Set();
const registros = [], copiaEx = { em: agora() - 3600 * 14, fora: 'nao', copiando: false, onde: {} };
let agenda = null; // contatos do celular, montados depois dos clientes
const rapidas = [['pix', 'Nossa chave Pix é o CNPJ da empresa. Assim que pagar, envie o comprovante por aqui.'], ['horario', 'Atendemos de segunda a sexta, das 8h às 18h, e no sábado até o meio-dia.'], ['entrega', 'Seu pedido sai na próxima rota. Avisamos quando o caminhão estiver a caminho.']].map(([short_code, content], id) => ({ id: id + 1, short_code, content }));
const caixa = { id: 1, name: 'WhatsApp da empresa', phone_number: '+557455500100', provider_connection: { connection: 'open' } };
// Desenho de exemplo: não é um QR Code que funcione.
const QR = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 25 25" width="300" height="300"><rect width="25" height="25" fill="#fff"/>${[...Array(625)].map((_, i) => { const x = i % 25, y = (i / 25) | 0, c = (a, b) => Math.max(Math.abs(x - a), Math.abs(y - b)), d = Math.min(c(3, 3), c(21, 3), c(3, 21)); return (d <= 4 ? d !== 2 && d !== 4 : (i * 7919 + x * y * 31) % 5 < 2) ? `<path d="M${x} ${y}h1v1h-1z"/>` : ''; }).join('')}</svg>`)}`;
let seq = 1, eu = usuarios[0], caiu = false, logado = true, perder = () => {};
const pessoa = u => ({ id: u.id, name: u.name, type: 'user' });

function mensagem(cv, tipo, content, extra = {}) {
  const m = { id: seq, source_id: `PV${seq++}`, content, message_type: tipo, private: false, status: 'sent', created_at: agora(), conversation_id: cv.id, content_attributes: {}, attachments: [], ...extra };
  cv.msgs.push(m); cv.last_activity_at = m.created_at;
  if (tipo === 0) { cv.unread_count++; cv.waiting_since ||= m.created_at; }
  if (tipo === 1 && !m.private) { cv.waiting_since = 0; }
  return m;
}
const anexo = (file_type, data_url, titulo) => ({ id: seq++, file_type, data_url, thumb_url: file_type === 'image' ? data_url : '', fallback_title: titulo });

(function semear() {
  const h = min => ({ created_at: agora() - min * 60 }), G = 0, A = 1, B = 2, C = 3, D = 4;
  const de = (i, min, texto, x) => [1, `**${usuarios[i].name}:**\n${texto}`, { ...h(min), sender: pessoa(usuarios[i]), status: 'read', ...x }];
  const cl = (min, t, x) => [0, t, { ...h(min), ...x }], cel = (min, t) => [1, t, { ...h(min), status: 'read' }], ev = (min, t) => [2, t, h(min)];
  const lista = [
    ['Oficina Dois Irmãos', '+557455501182', G, [cl(24, 'Bom dia, tem kit relação da Titan 160?'), ev(22, 'Gustavo assumiu a conversa'), de(G, 21, 'Bom dia! Temos sim, a pronta entrega. Quer quantos?'), de(G, 20, 'Este é o modelo', { attachments: [anexo('image', FOTOS[0])] }), cl(6, 'Quero 4. Consegue mandar hoje?')]],
    ['Moto Peças Sertão', '+557455503470', null, [cl(19, 'Boa tarde'), cl(18, 'Preciso de 10 pastilhas de freio da Bros 160, qual o valor?'), cl(17, 'Igual a esta', { attachments: [anexo('image', FOTOS[1])] })]],
    ['Josué Mecânica', '+557755502215', null, [cl(47, 'Meu pedido já saiu para entrega?')]],
    ['Casa do Motociclista', '+557155509034', A, [cl(1500, 'Serve nesta?', { attachments: [anexo('image', FOTOS[0])] }), cel(1490, 'Serve sim.'), cl(65, 'Vocês têm pneu traseiro 90/90-18?'), ev(63, 'Ana assumiu a conversa'), de(A, 62, 'Temos de duas marcas. Vou te mandar os valores.'), cl(33, 'Ok, fico aguardando')]],
    ['Marlene Araújo', '+557455506621', B, [cl(90, 'O retrovisor veio com o lado trocado'), ev(88, 'Bruno assumiu a conversa'), [1, 'Conferir com a expedição antes de prometer a troca.', { ...h(87), private: true, sender: pessoa(usuarios[B]) }], de(B, 80, 'Peço desculpas pelo erro. A troca segue na próxima entrega.'), cl(78, 'Certo, obrigada!'), de(B, 77, 'Por nada!')]],
    ['Auto Moto Barreiras', '+557755504408', null, [cl(130, 'Vocês abrem no sábado?'), cel(121, 'Abrimos sim, até o meio-dia.')]],
    ['Centro das Motos', '+557555507719', C, [cl(150, 'Segue o pedido da semana'), ev(149, 'Carla assumiu a conversa'), de(C, 140, 'Recebido! Já estou separando.')]],
    ['Raimundo Peças', '+557455505093', C, [cl(59, 'Tem carburador da Fan 125?'), cl(58, 'A moto está assim', { attachments: [anexo('video', VIDEO)] }), ev(55, 'Carla assumiu a conversa'), de(C, 54, 'Vou verificar no estoque.'), cl(12, 'Conseguiu ver?')]],
    ['Oficina do Tião', '+558755501346', D, [cl(4400, 'Chegou assim', { attachments: [anexo('image', FOTOS[1])] }), cel(4390, 'Vamos trocar.'), cl(200, 'Boleto venceu ontem, pode mandar outro?'), ev(198, 'Diego assumiu a conversa'), de(D, 190, 'Claro, envio agora mesmo.')]],
    ['Vitória Motos', '+557555508850', null, [cl(300, 'Obrigado, chegou tudo certo'), de(5, 296, 'Que bom! Conte com a gente.'), ev(295, 'Elisa encerrou a conversa')], 'resolved'],
  ];
  lista.forEach(([name, phone_number, ag, msgs, status = 'open'], i) => {
    contatos.push({ id: i + 1, name, phone_number, thumbnail: '', custom_attributes: i ? {} : { observacoes: 'Prefere receber na parte da manhã.' } });
    const cv = { id: i + 1, contato: i + 1, ag: ag === null ? null : usuarios[ag].id, status, et: DE[i], msgs: [], unread_count: 0, waiting_since: 0, created_at: msgs[0][2].created_at };
    conversas.push(cv); msgs.forEach(m => mensagem(cv, ...m));
    if (ag !== null || status === 'resolved' || cv.msgs.at(-1).message_type === 1) cv.unread_count = ag === 3 && cv.waiting_since ? 1 : 0;
  });
})();

const ficha = cv => {
  const c = contatos[cv.contato - 1], a = usuarios.find(u => u.id === cv.ag);
  return copia({
    id: cv.id, inbox_id: 1, status: cv.status, group_type: 'individual', labels: cv.et, unread_count: cv.unread_count, waiting_since: cv.waiting_since, created_at: cv.created_at,
    last_activity_at: cv.last_activity_at, last_non_activity_message: cv.msgs.findLast(m => m.message_type !== 2), messages: cv.msgs.slice(-1),
    meta: { sender: c, assignee: a ? pessoa(a) : null, assignee_type: a ? 'User' : null },
  });
};
const emitir = (nome, d) => { if (!caiu) setTimeout(() => ouvintes.forEach(o => o.evento(nome, copia(d))), 60); };
const mudou = cv => emitir('conversation.updated', ficha(cv));
const nova = (cv, m) => { emitir('message.created', m); mudou(cv); };
const fato = (cv, t) => nova(cv, mensagem(cv, 2, t));
const entregar = (cv, m) => ['delivered', 'read'].forEach((s, i) => setTimeout(() => { m.status = s; emitir('message.updated', m); }, 900 + i * 1200));

export function chegarMensagem(cv, texto) {
  if (cv.status === 'resolved') { cv.status = 'open'; cv.unread_count = 0; fato(cv, 'Conversa reaberta pelo cliente'); }
  nova(cv, mensagem(cv, 0, texto));
}
const respondidas = new Set();
function clienteResponde(cv) {
  if (respondidas.has(cv.id)) return;
  respondidas.add(cv.id);
  setTimeout(() => { if (cv.status === 'open') chegarMensagem(cv, 'Certo, obrigado!'); }, 6000);
}

/* Ligações */
const ligs = [];
const pend = () => ligs.filter(l => l.resultado === 'perdida' && !l.resolvida).length;
const novaLig = (cv, mais) => { const c = contatos[cv.contato - 1], l = { id: seq++, direcao: 'recebida', video: false, situacao: 'tocando', resultado: null, conversa: cv.id, contato: c.id, nome: c.name, telefone: c.phone_number, foto: c.thumbnail || null, atendente: null, por: null, responsavel: cv.ag, inicio: agora(), atendida: null, duracao: null, resolvida: false, resolvida_por: null, nota: null, nota_por: null, sdp: 'previa', ...mais }; ligs.unshift(l); return l; };
const avisaLig = l => emitir('ligacao', { ...l, pendentes: pend() });
const daLig = l => conversas.find(c => c.id === l.conversa);
function fimLig(l, resultado) {
  if (l.situacao === 'fim') return;
  const t = agora(), cv = daLig(l), s = l.atendida ? t - l.atendida : 0, tempo = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  Object.assign(l, { situacao: 'fim', resultado, duracao: l.atendida ? s : null, sdp: undefined });
  fato(cv, { atendida: l.direcao === 'feita' ? `${l.por} ligou, ${tempo}` : `Ligação atendida por ${l.por}, ${tempo}`, celular: 'Ligação atendida no celular', recusada: `Ligação recusada por ${eu.name}`, sem_resposta: `${l.por} ligou, sem resposta`, perdida: 'Ligação perdida' }[resultado]);
  cv.msgs.at(-1).source_id = `call:${l.id}`;
  if (resultado === 'perdida') { cv.status = 'open'; cv.waiting_since ||= l.inicio; }
  if (resultado === 'atendida' || resultado === 'celular') { cv.waiting_since = 0; ligs.forEach(x => { if (x.conversa === cv.id && x.resultado === 'perdida' && !x.resolvida) Object.assign(x, { resolvida: true, resolvida_por: l.por }); }); }
  mudou(cv); avisaLig(l);
}
function exemplosLig() {
  const t = agora(), d = (i, m, resultado, mais) => { const l = novaLig(conversas[i], { inicio: t - m * 60, situacao: 'fim', resultado, sdp: undefined, ...mais }); return l; };
  d(3, 2900, 'sem_resposta', { direcao: 'feita', atendente: 3, por: usuarios[2].name });
  d(6, 1530, 'perdida', { resolvida: true, resolvida_por: usuarios[1].name, nota: 'Queria saber do prazo da garantia', nota_por: usuarios[1].name });
  d(5, 180, 'celular'); d(0, 95, 'atendida', { atendente: 1, por: usuarios[0].name, duracao: 192 }); d(2, 40, 'atendida', { direcao: 'feita', atendente: 2, por: usuarios[1].name, duracao: 47 });
  d(4, 26, 'perdida');
}
function ligarPrevia(i) { const cv = conversas[i % conversas.length], l = novaLig(cv); avisaLig(l); setTimeout(() => { if (l.situacao === 'tocando') fimLig(l, 'perdida'); }, 25000); return l; }
function ligacao(metodo, id, acao, q, corpo) {
  if (!ligs.length) exemplosLig();
  const l = ligs.find(x => x.id === id);
  if (acao === 'atender') { if (l.situacao !== 'tocando') throw new Falha(409, 'A ligação já terminou.'); const cv = daLig(l); cv.ag ??= eu.id; cv.waiting_since = 0; mudou(cv); Object.assign(l, { situacao: 'em_curso', atendente: eu.id, por: eu.name, atendida: agora() }); avisaLig(l); return l; }
  if (acao === 'recusar') { fimLig(l, 'recusada'); return {}; }
  if (acao === 'encerrar') { fimLig(l, l.situacao === 'em_curso' ? 'atendida' : 'sem_resposta'); return {}; }
  if (acao === 'sinal') return {};
  if (metodo === 'DELETE') { ligs.splice(ligs.indexOf(l), 1); return {}; }
  if (metodo === 'PUT') { if ('nota' in corpo) Object.assign(l, { nota: corpo.nota.trim() || null, nota_por: eu.name }); if ('resolvida' in corpo) Object.assign(l, { resolvida: corpo.resolvida, resolvida_por: corpo.resolvida ? eu.name : null }); avisaLig(l); return l; }
  if (metodo === 'POST') {
    const n = novaLig(conversas.find(c => c.id === corpo.conversa), { direcao: 'feita', atendente: eu.id, por: eu.name, sdp: undefined }); avisaLig(n);
    setTimeout(() => { if (n.situacao === 'tocando') { Object.assign(n, { situacao: 'em_curso', atendida: agora(), sdp: 'previa' }); avisaLig(n); } }, 3000);
    return n;
  }
  if (acao === 'ativas') return { payload: ligs.filter(x => x.situacao !== 'fim'), pendentes: pend() };
  const f = q.get('filtro');
  return { payload: ligs.filter(x => x.situacao === 'fim' && (f === 'perdidas' ? x.resultado === 'perdida' : f === 'recebidas' ? x.direcao === 'recebida' : f === 'feitas' ? x.direcao === 'feita' : true)), proxima: null, pendentes: pend() };
}
export const adeus = () => {};

export async function api(metodo, rota, corpo) {
  await espera(90);
  if (caiu) throw new Falha(0, 'Sem conexão com o servidor');
  const u = new URL(rota, 'https://previa/'), q = u.searchParams, p = u.pathname.slice(1).split('/'), id = +p[1];
  if (p[0] === 'agents') return copia(usuarios);
  if (p[0] === 'labels') return { payload: copia(ETS) };
  if (rota === '/nacional/inicio') return { pronto: true };
  if (p[0] === 'atendentes') {
    const senha = String(Math.floor(Math.random() * 1e6)).padStart(6, '0'), quem = usuarios.find(x => x.id === id);
    if (metodo === 'DELETE') { usuarios.splice(usuarios.indexOf(quem), 1); conversas.forEach(c => { if (c.ag === id) { c.ag = null; mudou(c); } }); return {}; }
    if (metodo === 'PUT') return { id, usuario: usuarioDe(quem.email), senha };
    if (!/^[a-z0-9][a-z0-9._-]{1,29}$/i.test(corpo.usuario)) throw new Falha(422, 'O usuário precisa ter de 2 a 30 letras ou números, sem espaços nem acentos.');
    const email = `${corpo.usuario.toLowerCase()}@nacional.local`;
    if (usuarios.some(x => x.email === email)) throw new Falha(422, 'Já existe um atendente com esse usuário.');
    usuarios.push({ id: Math.max(...usuarios.map(x => x.id)) + 1, name: corpo.nome, role: corpo.admin ? 'administrator' : 'agent', email });
    return { usuario: usuarioDe(email), senha };
  }
  if (p[0] === 'canned_responses') {
    if (metodo === 'GET') return copia(rapidas);
    if (metodo === 'DELETE') { rapidas.splice(rapidas.findIndex(r => r.id === id), 1); return {}; }
    if (metodo === 'PATCH') return Object.assign(rapidas.find(r => r.id === id), corpo.canned_response);
    const r = { id: seq++, ...corpo.canned_response }; rapidas.push(r); return r;
  }
  if (p[0] === 'copia') {
    if (metodo === 'POST') {
      const ruim = corpo.acao === 'rede' && !/^\\\\[^\\]+\\.+/.test(corpo.pasta);
      Object.assign(copiaEx, { pedido: ruim ? { estado: 'erro', erro: 'Endereço inválido. Use o formato \\\\192.168.1.10\\Backup' } : corpo.acao === 'listar' ? { estado: 'pronto', discos: [{ uuid: 'A1', rotulo: 'Backup', tamanho: '931,5G', formato: 'exfat' }, { uuid: 'B2', rotulo: '', tamanho: '57,3G', formato: 'vfat' }], ...copiaEx.onde } : { estado: corpo.acao === 'desligar' ? 'pronto' : 'copiando' } });
      if (!ruim && corpo.acao !== 'listar') {
        copiaEx.onde = corpo.acao === 'disco' ? { disco: corpo.uuid } : corpo.acao === 'rede' ? { pasta: corpo.pasta, usuario: corpo.usuario } : {};
        if (corpo.acao === 'desligar') copiaEx.fora = 'nao'; else { copiaEx.copiando = true; setTimeout(() => Object.assign(copiaEx, { copiando: false, fora: 'sim', em: agora() }), 2500); }
      }
      return { id: '1' };
    }
    return p[1] ? copia(copiaEx.pedido) : { em: copiaEx.em, certo: true, fora: copiaEx.fora, copiando: copiaEx.copiando };
  }
  if (p[0] === 'agenda') {
    agenda ??= [
      ...contatos.slice(0, 6).map((c, i) => ({ telefone: c.phone_number, nome: c.name, ...(i === 3 ? { no_celular: false, nome_crm: c.name, crm_por: 'Ana', crm_em: agora() - 4e5 } : { no_celular: i !== 5, nome_celular: i === 1 ? `${c.name} Compras` : c.name, celular_em: agora() - 9e5 }) })),
      ...['Borracharia Avenida', 'Transportadora Sul', 'Zeca Entregador'].map((nome, i) => ({ telefone: `+55745550880${i}`, nome, no_celular: true, nome_celular: nome, celular_em: agora() - 9e5 })),
    ];
    const tel = n => (n || '').replace(/\D/g, '').replace(/^(55\d{2})9(\d{8})$/, '$1$2'), achar = n => agenda.find(x => tel(x.telefone) === tel(n));
    const junta = c => ({ nome: c.name, telefone: c.phone_number, no_celular: false, ...achar(c.phone_number), contato_id: c.id, nome: c.name, conversa: conversas.find(v => v.contato === c.id)?.id });
    const anota = (a, acao, de, para, por = eu.name) => registros.unshift({ id: seq++, acao, de, para, por, em: agora(), telefone: a?.telefone });
    const grava = (n, nome, extra) => { let a = achar(n); if (!a) agenda.push(a = { telefone: `+${tel(n)}`, no_celular: false }); Object.assign(a, { nome, nome_crm: nome, crm_por: eu.name, crm_em: agora() }, extra); const c = contatos.find(x => tel(x.phone_number) === tel(n)); if (c) { c.name = nome; conversas.filter(v => v.contato === c.id).forEach(mudou); } return { ...a, contato_id: c?.id }; };
    if (!registros.length) [['celular', agenda[1], 'Moto Pecas Sertao', 'Moto Peças Sertão', null, 26], ['salvou', agenda[3], 'Casa Motociclista', 'Casa do Motociclista', 'Ana', 111]].forEach(([acao, a, de, para, por, h]) => { anota(a, acao, de, para, por); registros[0].em -= h * 3600; }), registros.sort((a, b) => b.em - a.em);
    if ((p[1] === 'importar' || p[1] === 'backup' || metodo === 'DELETE' || (p[1] === 'historico' && !q.get('telefone'))) && eu.role !== 'administrator') throw new Falha(403, 'Só o administrador pode fazer isto.');
    if (p[1] === 'historico') return copia({ payload: registros.filter(r => !q.get('telefone') || tel(r.telefone) === tel(q.get('telefone'))), proxima: null });
    if (metodo === 'DELETE') {
      const a = achar(q.get('telefone')), c = contatos.find(x => tel(x.phone_number) === tel(a.telefone)), de = a.nome_crm || a.nome_celular;
      a.nome_crm = null; if (!a.no_celular) a.nome_celular = null;
      anota(a, 'apagou', de, a.nome_celular); a.nome = a.nome_celular || a.telefone; if (!a.nome_celular) agenda.splice(agenda.indexOf(a), 1);
      if (c) { c.name = a.nome; conversas.filter(v => v.contato === c.id).forEach(mudou); }
      return {};
    }
    if (p[1] === 'origem') return copia(junta(contatos[q.get('contato') - 1]));
    if (p[1] === 'importar') { const n = corpo.contatos.filter(c => !achar(c.telefone)); n.forEach(c => grava(c.telefone, c.nome)); if (n.length) anota(null, 'importou', null, String(n.length)); return { novos: n.length }; }
    const todos = [...contatos.map(junta), ...agenda.filter(a => !contatos.some(c => tel(c.phone_number) === tel(a.telefone)))];
    if (p[1] === 'backup') { const r = todos.filter(a => a.nome_crm || a.nome_celular); anota(null, 'backup', null, String(r.length)); return { payload: copia(r) }; }
    if (metodo === 'POST') { const a = achar(corpo.telefone), de = a && (a.nome_crm || a.nome_celular) || null; if (de !== corpo.nome) anota({ telefone: `+${tel(corpo.telefone)}` }, 'salvou', de, corpo.nome); }
    if (metodo === 'POST') return copia(grava(corpo.telefone, corpo.nome, corpo.celular && { nome_celular: corpo.nome, no_celular: true, celular_em: agora() }));
    const t = q.get('q').toLowerCase(), r = todos.filter(a => a.nome.toLowerCase().includes(t) || (tel(t).length > 2 && tel(a.telefone).includes(tel(t)))), g = { celular: a => a.no_celular, crm: a => !a.no_celular && !!(a.nome_crm || a.nome_celular), nao: a => !a.no_celular && !a.nome_crm && !a.nome_celular };
    return copia({ payload: r.filter(g[q.get('onde')] || (() => true)).sort((a, b) => a.nome.localeCompare(b.nome)), totais: { todos: r.length, ...Object.fromEntries(Object.entries(g).map(([k, f]) => [k, r.filter(f).length])) }, mais: false });
  }
  if (p[0] === 'ligacoes') return copia(ligacao(metodo, id, p[1] === 'ativas' ? 'ativas' : p[2], q, corpo));
  if (p[0] === 'midias') {
    const tipos = { fotos: ['image'], videos: ['video'], documentos: ['file'], audios: ['audio'] }[q.get('tipo')];
    return { payload: copia(conversas.flatMap(cv => cv.msgs.filter(m => !m.private).flatMap(m => m.attachments.filter(a => tipos.includes(a.file_type)).map(a => ({ ...a, conversa: cv.id, nome: contatos[cv.contato - 1].name, recebida: m.message_type === 0, quando: m.created_at })))).sort((a, b) => b.quando - a.quando)), proxima: null };
  }
  if (p[0] === 'inboxes') {
    if (p[2] === 'on_whatsapp') return { exists: !corpo.phone_number.endsWith('0000'), jid: `${corpo.phone_number.slice(1)}@s.whatsapp.net` };
    const liga = c => { caixa.provider_connection = c; emitir('inbox.provider_connection_updated', { inbox_id: 1, provider_connection: c }); };
    if (metodo === 'PATCH') caixa.phone_number = corpo.channel.phone_number;
    if (p[2] === 'disconnect_channel_provider') liga({ connection: 'close' });
    if (p[2] === 'setup_channel_provider') { liga({ connection: 'connecting' }); setTimeout(liga, 1200, { connection: 'connecting', qr_data_url: QR }); setTimeout(liga, 7000, { connection: 'open' }); }
    return { payload: [copia(caixa)] };
  }
  if (rota === '/api/v1/profile') { if (corpo.profile.message_signature) eu.message_signature = corpo.profile.message_signature; return {}; }
  if (p[0] === 'contacts' && p[1] === 'search') return { payload: copia(contatos.filter(c => c.phone_number.includes(q.get('q')))) };
  if (p[0] === 'contacts' && metodo === 'POST') { const c = { id: contatos.length + 1, thumbnail: '', custom_attributes: {}, ...corpo }; contatos.push(c); return { payload: { contact: copia(c) } }; }
  if (p[0] === 'contacts') { const c = contatos[id - 1]; if (metodo === 'PUT') { if (corpo.name) c.name = corpo.name; Object.assign(c.custom_attributes, corpo.custom_attributes); } return { payload: copia(c) }; }
  const acha = t => cv => cv.msgs.some(m => (m.content || '').toLowerCase().includes(t)) || contatos[cv.contato - 1].name.toLowerCase().includes(t);
  if (p[0] === 'search') return { payload: { conversations: conversas.filter(acha(q.get('q').toLowerCase())).map(c => ({ id: c.id })) } };
  if (p[0] !== 'conversations') throw new Falha(404, 'Não disponível na prévia');
  if (!id && metodo === 'POST') {
    const cv = { id: conversas.length + 1, contato: corpo.contact_id, ag: corpo.assignee_id, status: 'open', et: [], msgs: [], unread_count: 0, waiting_since: 0, created_at: agora(), last_activity_at: agora() };
    conversas.push(cv); return ficha(cv);
  }
  if (!id) {
    const r = conversas.filter(q.get('q') ? acha(q.get('q').toLowerCase()) : c => c.status === q.get('status')).sort((a, b) => b.last_activity_at - a.last_activity_at);
    const n = 25 * ((+q.get('page') || 1) - 1);
    return { data: { payload: r.slice(n, n + 25).map(ficha) } };
  }
  const cv = conversas[id - 1];
  if (!cv) throw new Falha(404, 'Conversa não encontrada');
  if (!p[2]) return ficha(cv);
  if (p[2] === 'attachments') return { payload: copia(cv.msgs.flatMap(m => m.attachments).reverse()) };
  if (p[2] === 'update_last_seen') { cv.unread_count = 0; mudou(cv); return {}; }
  if (p[2] === 'toggle_status') { cv.status = corpo.status; fato(cv, `${eu.name} ${corpo.status === 'open' ? 'reabriu' : 'encerrou'} a conversa`); return {}; }
  if (p[2] === 'assignments') {
    const a = usuarios.find(x => x.id === corpo.assignee_id); cv.ag = a?.id ?? null;
    if (a) fato(cv, a.id === eu.id ? `${eu.name} assumiu a conversa` : `${eu.name} transferiu a conversa para ${a.name}`); else mudou(cv);
    return {};
  }
  if (metodo === 'GET') { const a = +q.get('before') || Infinity; return { payload: copia(cv.msgs.filter(m => m.id < a).slice(-20)) }; }
  if (p[3]) {
    const m = cv.msgs.find(x => x.id === +p[3]);
    if (p[4] === 'reactions') {
      const r = cv.msgs.find(x => x.message_type === 1 && x.content_attributes.is_reaction && x.content_attributes.in_reply_to === m.id);
      if (!r) nova(cv, mensagem(cv, 1, corpo.emoji, { sender: pessoa(eu), content_attributes: { is_reaction: true, in_reply_to: m.id } }));
      else { r.content = r.content === corpo.emoji ? '' : corpo.emoji; emitir('message.updated', r); }
      return {};
    }
    if (p[4] === 'edit_content') { m.content = corpo.content; m.content_attributes.is_edited = true; }
    if (metodo === 'DELETE') Object.assign(m, { content: 'Mensagem apagada', attachments: [], content_attributes: { deleted: true } });
    emitir('message.updated', m); mudou(cv); return copia(m);
  }
  const form = corpo instanceof FormData, le = k => form ? corpo.get(k) : corpo[k], arq = form && corpo.get('attachments[]');
  const nota = le('private') === true || le('private') === 'true';
  const extras = le('content_attributes');
  const m = mensagem(cv, 1, le('content'), { content_attributes: typeof extras === 'string' ? JSON.parse(extras) : extras ?? {}, private: nota, echo_id: le('echo_id'), sender: pessoa(eu), attachments: arq ? [anexo(/^(image|audio|video)\//.exec(arq.type)?.[1] ?? 'file', URL.createObjectURL(arq), arq.name)] : [] });
  nova(cv, m); if (!nota) { entregar(cv, m); clienteResponde(cv); }
  return copia(m);
}

export const usarConta = () => {};
export const aoPerderSessao = f => { perder = f; };
export const temSessao = () => logado;
export const esquecer = () => { logado = false; };
export const usuarioDe = email => (email || '').replace('@nacional.local', '');
export const primeiroAcesso = async () => false;
export async function entrar(usuario) { await espera(150); eu = usuarios.find(u => usuarioDe(u.email) === usuario.trim().toLowerCase()); if (!eu) { eu = usuarios[0]; throw new Falha(401, ''); } logado = true; return eu; }
export async function quemSou() { await espera(90); return { ...eu, account_id: 1, pubsub_token: 'previa', accounts: [{ id: 1, role: eu.role }] }; }
// Na prévia, qualquer senha serve; os campos já voltam preenchidos.
export async function sair() { logado = false; $('e-usuario').value = usuarioDe(eu.email); $('e-senha').value = 'previa'; }
export function ouvir(_, evento, estado) { const o = { evento, estado }; ouvintes.add(o); setTimeout(() => estado(true), 100); return () => ouvintes.delete(o); }

/* Controles da prévia, no rodapé */
const $ = i => document.getElementById(i);
const falas = ['Olá, ainda tem vela de ignição da Biz?', 'Pode me passar o preço da bateria 5 amperes?', 'Quando sai a próxima entrega?', 'Alguém pode me atender?'];
let k = 0;
$('pv-msg').onclick = () => { chegarMensagem(conversas[[9, 5, 8, 1][k % 4]], falas[k % 4]); k++; };
let kl = 0;
$('pv-lig').onclick = () => { ligarPrevia([1, 5, 8][kl++ % 3]); };
$('pv-colega').onclick = () => {
  const cv = conversas.find(c => c.status === 'open' && c.ag === null); if (!cv) return;
  const col = usuarios.find(u => u.id !== eu.id && u.role === 'agent'); cv.ag = col.id; fato(cv, `${col.name} assumiu a conversa`);
  setTimeout(() => { const m = mensagem(cv, 1, `**${col.name}:**\nOlá! Já vou verificar para você.`, { sender: pessoa(col) }); nova(cv, m); entregar(cv, m); }, 1500);
};
// Como se alguém marcasse no celular: a etiqueta aparece sozinha na tela.
$('pv-et').onclick = () => { const cv = conversas.find(c => c.status === 'open' && !c.et.length) ?? conversas[0]; cv.et = cv.et.length ? [] : ['novo-cliente']; mudou(cv); };
$('pv-queda').onclick = () => { caiu = !caiu; $('pv-queda').textContent = caiu ? 'Religar servidor' : 'Derrubar servidor'; ouvintes.forEach(o => o.estado(!caiu)); };
$('pv-quem').innerHTML = usuarios.map(u => `<option value="${u.email}">${u.name}</option>`).join('');
$('pv-quem').onchange = () => { perder(); $('e-usuario').value = usuarioDe($('pv-quem').value); $('e-senha').value = 'previa'; $('entrar').querySelector('form').requestSubmit(); };
// Ao sair, a prévia já deixa o login preenchido: nenhuma senha é pedida.
new MutationObserver(() => { if (!$('entrar').hidden && !$('e-usuario').value) { $('e-usuario').value = eu.email; $('e-senha').value = 'previa'; } }).observe($('entrar'), { attributes: true });
$('e-usuario').readOnly = $('e-senha').readOnly = true;
document.addEventListener('click', e => { if (e.target.closest?.('a[href^="/app"]')) { e.preventDefault(); $('aviso').textContent = 'Na prévia não há administração do servidor'; $('aviso').hidden = false; setTimeout(() => { $('aviso').hidden = true; }, 3000); } }, true);
// O microfone é bloqueado em páginas publicadas: a prévia grava um som de teste.
Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: async () => {
  const c = new AudioContext(), o = c.createOscillator(), g = c.createGain(), d = c.createMediaStreamDestination();
  o.frequency.value = 330; g.gain.value = 0.15; o.connect(g).connect(d); o.start(); await c.resume(); return d.stream;
} } });
