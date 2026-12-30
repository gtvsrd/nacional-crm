// Conversa com o servidor: sessão, chamadas à API e eventos em tempo real.
const CHAVE = 'crm_sessao';
const CAMPOS = ['access-token', 'client', 'uid', 'token-type', 'expiry'];
let sessao = null;
try { sessao = JSON.parse(localStorage.getItem(CHAVE)); } catch { /* sem sessão guardada */ }

let conta = null;
let aoPerder = () => {};
export const usarConta = id => { conta = id; };
export const aoPerderSessao = f => { aoPerder = f; };
export const temSessao = () => !!sessao;

function guardar(h) {
  if (!h.get('access-token')) return;
  sessao = Object.fromEntries(CAMPOS.map(c => [c, h.get(c) || '']));
  localStorage.setItem(CHAVE, JSON.stringify(sessao));
}
export function esquecer() { sessao = null; localStorage.removeItem(CHAVE); }

export class Falha extends Error {
  constructor(status, msg) { super(msg); this.status = status; }
}

// O servidor monta os links dos arquivos com o IP. Aqui eles passam a seguir o endereço aberto, seja o nome ou o IP.
const ler = texto => JSON.parse(texto, (_, v) => typeof v === 'string' ? v.replace(/^https?:\/\/[^/]+(?=\/rails\/active_storage\/)/, '') : v);

// Rotas que começam com "/" são globais; as outras ficam dentro da conta.
export async function api(metodo, rota, corpo) {
  const url = rota[0] === '/' ? rota : `/api/v1/accounts/${conta}/${rota}`;
  const form = corpo instanceof FormData;
  let r;
  try {
    r = await fetch(url, {
      method: metodo,
      headers: { Accept: 'application/json', ...sessao, ...(corpo && !form ? { 'Content-Type': 'application/json' } : {}) },
      body: corpo && !form ? JSON.stringify(corpo) : corpo,
    });
  } catch { throw new Falha(0, 'Sem conexão com o servidor'); }
  const dados = await r.text().then(ler).catch(() => null);
  if (r.status === 401 && rota !== '/auth/sign_in') { esquecer(); aoPerder(); }
  if (r.status === 429) throw new Falha(429, `Muitas tentativas. Espere ${dados?.retry_after ?? 60} segundos e tente de novo.`);
  if (r.status >= 500 && r.status !== 503) throw new Falha(r.status, 'O servidor não conseguiu concluir. Tente de novo em instantes.');
  if (!r.ok) throw new Falha(r.status, [].concat(dados?.errors ?? dados?.error ?? dados?.message ?? `Erro ${r.status}`)[0]);
  guardar(r.headers);
  return dados;
}

// Aviso final, que o navegador entrega mesmo com a página fechando.
export const adeus = rota => { fetch(`/api/v1/accounts/${conta}/${rota}`, { method: 'POST', keepalive: true, headers: { Accept: 'application/json', ...sessao } }).catch(() => {}); };

// Por dentro, o servidor guarda cada usuário como um endereço interno.
const DOMINIO = '@nacional.local';
export const usuarioDe = email => (email || '').replace(DOMINIO, '');
export const primeiroAcesso = async () => !(await api('GET', '/nacional/inicio')).pronto;
export async function entrar(usuario, password) {
  const nome = usuario.trim().toLowerCase();
  const d = await api('POST', '/auth/sign_in', { email: nome.includes('@') ? nome : nome + DOMINIO, password });
  if (!d?.data?.id) throw new Falha(0, 'Esta conta usa verificação em duas etapas, que esta tela ainda não aceita');
  return d.data;
}
export const quemSou = async () => (await api('GET', '/auth/validate_token')).payload.data;
export async function sair() { try { await api('DELETE', '/auth/sign_out'); } catch { /* a sessão local some do mesmo jeito */ } esquecer(); }

export function ouvir({ token, usuario }, aoEvento, aoEstado) {
  const id = JSON.stringify({ channel: 'RoomChannel', pubsub_token: token, account_id: conta, user_id: usuario, provider_connections: true });
  let ws, vivo = 0, espera = 1000, fim = false;
  const abrir = () => {
    if (fim) return;
    vivo = Date.now();
    ws = new WebSocket(`wss://${location.host}/cable`, ['actioncable-v1-json', 'actioncable-unsupported']);
    ws.onmessage = e => {
      vivo = Date.now();
      const m = ler(e.data);
      if (m.type === 'welcome') ws.send(JSON.stringify({ command: 'subscribe', identifier: id }));
      else if (m.type === 'confirm_subscription') { espera = 1000; aoEstado(true); }
      else if (m.message?.event) aoEvento(m.message.event, m.message.data);
    };
    ws.onclose = () => { if (fim) return; aoEstado(false); setTimeout(abrir, espera); espera = Math.min(espera * 2, 15000); };
  };
  abrir();
  // O servidor manda um sinal a cada 3 s; sem ele, a conexão caiu mesmo que o navegador não perceba.
  const vigia = setInterval(() => { if (ws.readyState === 1 && Date.now() - vivo > 12000) ws.close(); }, 4000);
  const presenca = setInterval(() => { if (ws.readyState === 1) ws.send(JSON.stringify({ command: 'message', identifier: id, data: JSON.stringify({ action: 'update_presence' }) })); }, 20000);
  return () => { fim = true; clearInterval(vigia); clearInterval(presenca); ws.close(); };
}
