// Emojis mais usados, com os recentes de cada computador na frente. Uso: escolher(botão, emoji => …)
const GRUPOS = {
  'Rostos': '😀 😃 😄 😁 😅 😂 🤣 😊 😇 🙂 🙃 😉 😌 😍 🥰 😘 😋 😜 🤪 🤨 🧐 🤓 😎 🥳 😏 😒 😔 😟 🙁 😣 😫 🥺 😢 😭 😤 😠 😡 🤯 😳 🥵 🥶 😱 😨 😰 🤗 🤔 🤭 🤫 🤥 😶 😐 😬 🙄 😮 😴 🤤 😷 🤒 🤕 🤑 🤠',
  'Gestos': '👍 👎 👏 🙌 🙏 🤝 👌 🤌 🤏 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ ✋ 👋 💪 ✍️ 👀 🫶 🤷‍♂️ 🤷‍♀️ 🤦‍♂️ 🤦‍♀️ 🙋‍♂️ 🙋‍♀️',
  'Símbolos': '❤️ 🧡 💛 💚 💙 💜 🖤 🤍 💔 ✅ ☑️ ❌ ⚠️ ❗ ❓ ⛔ 🚫 💯 🔥 ⭐ ✨ 🎉 🎊 🎁 🏆 🔔 🔒 🔑 ➡️ ⬅️ ⬆️ ⬇️ 🔴 🟡 🟢 🔵',
  'Trabalho': '🏍️ 🛵 🛞 🔧 🔩 ⚙️ 🛠️ 🧰 🔋 ⛽ 🛢️ 🚚 📦 🏷️ 🏪 🏢 📍 🗺️ 💰 💵 💳 🧾 📈 📊 📋 📝 📎 📌 📅 ⏰ ⏳ 📞 📱 💻 🖨️ 📷 📄 ✉️ 🛒 🤖',
  'Dia a dia': '☀️ 🌤️ 🌧️ ⛈️ 🌙 🌈 🌵 🌻 🌹 🍀 ☕ 🍺 🍻 🥂 🍕 🍔 🥩 🍰 🎂 ⚽ 🎮 🎵 🎬 ✈️ 🚗 🏠 🐶 🐱 🐔 🐂',
};
const RECENTES = 'crm_emojis';
const recentes = () => { try { return JSON.parse(localStorage.getItem(RECENTES)) || []; } catch { return []; } };
let usar = null;

export function escolher(alvo, f) {
  usar = f;
  const p = document.getElementById('emojis'), r = recentes();
  p.innerHTML = Object.entries(r.length ? { Recentes: r.join(' '), ...GRUPOS } : GRUPOS)
    .map(([nome, lista]) => `<h3>${nome}</h3><div>${lista.split(' ').map(e => `<button type="button" data-e="${e}">${e}</button>`).join('')}</div>`).join('');
  p.showPopover(); p.scrollTop = 0; posicionar(p, alvo.getBoundingClientRect());
}
// Abre acima do botão quando há espaço; senão, abaixo. Nunca sai da janela.
export function posicionar(p, r) {
  const l = p.offsetWidth, a = p.offsetHeight;
  p.style.left = `${Math.max(8, Math.min(r.left, innerWidth - l - 8))}px`;
  p.style.top = `${r.top - a - 6 >= 8 ? r.top - a - 6 : Math.max(8, Math.min(r.bottom + 6, innerHeight - a - 8))}px`;
}
document.getElementById('emojis').onclick = ev => {
  const e = ev.target.dataset.e; if (!e) return;
  try { localStorage.setItem(RECENTES, JSON.stringify([e, ...recentes().filter(x => x !== e)].slice(0, 16))); } catch { /* sem armazenamento, fica sem recentes */ }
  document.getElementById('emojis').hidePopover(); usar?.(e);
};
