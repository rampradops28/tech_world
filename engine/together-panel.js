// The "Together" panel (P, or the 👥 button): type your name, host a room (you become the admin node and get a code to
// tell the others) or join one with its code; then see who is in, chat, and send quick emoji.
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const NAME_KEY = 'techworld.name';
const EMOJI = ['👋', '👍', '❓', '🎉', '😂', '🤔'];
const CAPS = [10, 20, 30, 40];

export class TogetherPanel {
  /** `canOpen()`: whether the panel may open now (not in the intro or on the map). `freeMouse()`: lets go of the mouse. */
  constructor(together, { canOpen, freeMouse }) {
    this.t = together;
    this.canOpen = canOpen ?? (() => true);
    this.freeMouse = freeMouse ?? (() => {});
    this.log = [];
    this.busy = false;
    this.error = '';

    const btn = document.createElement('button');
    btn.id = 'btn-together';
    btn.title = 'Together: people in the same room (P)';
    btn.innerHTML = '👥 Together <kbd>P</kbd>';
    btn.onclick = (e) => { e.stopPropagation(); btn.blur(); this.toggle(); };
    document.body.appendChild(btn);
    this.btn = btn;

    const el = document.createElement('div');
    el.id = 'together';
    el.className = 'ui-card hidden';
    document.body.appendChild(el);
    this.el = el;
    // keys typed in the panel stay in the panel (no walking, no shortcuts); Esc leaves the box
    el.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.code === 'Escape') { if (e.target.closest('input, select')) e.target.blur(); else this.toggle(false); }
      if (e.code === 'Enter' && e.target.id === 'tg-say') this.send();
      if (e.code === 'Enter' && e.target.id === 'tg-code') this.join();
    });
    el.addEventListener('click', (e) => e.stopPropagation());
    document.addEventListener('keydown', (e) => {
      if (e.code !== 'KeyP' || e.target?.closest?.('input, textarea, select')) return;
      this.toggle();
    });
    this.render();
  }

  get open() { return !this.el.classList.contains('hidden'); }

  toggle(on = !this.open) {
    if (on && !this.canOpen()) return;
    this.el.classList.toggle('hidden', !on);
    if (on) { this.freeMouse(); this.render(); }
  }

  addLine({ name, text, mine }) {
    this.log.push({ who: mine ? 'You' : name, text });
    this.trimAndShow();
  }

  addNews(text) {
    this.log.push({ news: text });
    this.trimAndShow();
  }

  trimAndShow() {
    this.log = this.log.slice(-30);
    const box = $('tg-log');
    if (box) { box.innerHTML = this.logHtml(); box.scrollTop = box.scrollHeight; }
    this.renderButton();
  }

  logHtml() {
    if (!this.log.length) return '<div class="tg-empty">No messages yet. Say hello!</div>';
    return this.log.map((l) => (l.news ? `<div class="tg-news">${esc(l.news)}</div>` : `<div><b>${esc(l.who)}:</b> ${esc(l.text)}</div>`)).join('');
  }

  renderButton() {
    const n = this.t.connected ? this.t.count : 0;
    this.btn.innerHTML = n ? `👥 ${n} together <kbd>P</kbd>` : '👥 Together <kbd>P</kbd>';
    this.btn.classList.toggle('live', !!n);
  }

  render() {
    this.renderButton();
    if (!this.open) return;
    const t = this.t;
    // keep what is being typed (and where) across the redraw
    const typed = Object.fromEntries([...this.el.querySelectorAll('input')].map((i) => [i.id, i.value]));
    const focused = this.el.contains(document.activeElement) ? document.activeElement.id : null;
    const name = esc(typed['tg-name'] ?? localStorage.getItem(NAME_KEY) ?? '');
    let html = '<div class="tg-head"><b>👥 Together</b><button id="tg-close" title="Close (Esc)">✕</button></div>';
    if (t.role === 'host' || t.role === 'guest') {
      const names = [t.name + ' (you)', ...t.names];
      html += t.role === 'host'
        ? `<div class="tg-code-box"><small>Tell people this room code</small><div class="tg-code">${esc(t.code)}</div><small>You are the admin node: keep this page open. ${t.count} / ${t.cap} people.</small></div>`
        : `<div class="tg-code-box"><small>Room</small><div class="tg-code">${esc(t.code)}</div><small>${t.count} / ${t.cap} people</small></div>`;
      html += `<div class="tg-names">${names.map((n) => `<span>${esc(n)}</span>`).join('')}</div>`;
      html += `<div id="tg-log">${this.logHtml()}</div>`;
      html += `<div class="tg-say"><input id="tg-say" maxlength="140" placeholder="Say something… (Enter)" autocomplete="off"><button id="tg-send" class="primary">Send</button></div>`;
      html += `<div class="tg-emoji">${EMOJI.map((e) => `<button data-e="${e}">${e}</button>`).join('')}</div>`;
      html += `<button id="tg-leave" class="tg-leave">${t.role === 'host' ? '🛑 End the room for everyone' : '🚪 Leave the room'}</button>`;
    } else if (t.role === 'joining' || this.busy) {
      html += `<p class="tg-wait">⏳ ${t.role === 'joining' ? 'Knocking on the host\'s door… (this takes a few seconds)' : 'Making the room…'}</p><button id="tg-cancel">Cancel</button>`;
    } else {
      html += `<label class="tg-label">Your name<input id="tg-name" maxlength="20" value="${name}" placeholder="e.g. Asha" autocomplete="off"></label>`;
      html += `<div class="tg-row"><button id="tg-host" class="primary">🏠 Host a room</button><label class="tg-cap">for <select id="tg-cap">${CAPS.map((c) => `<option ${c === 30 ? 'selected' : ''}>${c}</option>`).join('')}</select> people</label></div>`;
      html += '<div class="tg-or">or join one</div>';
      html += '<div class="tg-row"><input id="tg-code" maxlength="8" placeholder="Room code" autocomplete="off"><button id="tg-join">Join</button></div>';
      html += '<p class="tg-note">Everyone needs to be on the same Wi-Fi as the host. The host\'s page is the admin node: when it closes, the room ends.</p>';
      if (this.error) html += `<p class="tg-error">⚠️ ${esc(this.error)}</p>`;
    }
    this.el.innerHTML = html;
    $('tg-close').onclick = () => this.toggle(false);
    if ($('tg-host')) $('tg-host').onclick = () => this.host();
    if ($('tg-join')) $('tg-join').onclick = () => this.join();
    if ($('tg-cancel')) $('tg-cancel').onclick = () => { this.busy = false; this.t.leave(true); this.render(); };
    if ($('tg-send')) $('tg-send').onclick = () => this.send();
    if ($('tg-leave')) $('tg-leave').onclick = () => this.t.leave();
    this.el.querySelectorAll('[data-e]').forEach((b) => { b.onclick = () => this.t.say(b.dataset.e); });
    for (const [id, v] of Object.entries(typed)) if (id !== 'tg-name' && $(id)) $(id).value = v;
    if (focused && $(focused)) $(focused).focus();
    const box = $('tg-log');
    if (box) box.scrollTop = box.scrollHeight;
  }

  myName() {
    const n = ($('tg-name')?.value ?? '').trim();
    if (n) localStorage.setItem(NAME_KEY, n);
    return n;
  }

  async host() {
    const name = this.myName();
    if (!name) { this.error = 'Type your name first.'; this.render(); return; }
    const cap = Number($('tg-cap')?.value) || 30; // read before the redraw below removes the box
    this.error = '';
    this.busy = true;
    this.render();
    try {
      await this.t.host(name, cap);
      this.log = [];
      this.addNews(`🏠 Room ${this.t.code} is open. Tell people the code.`);
    } catch (e) {
      this.error = e.message;
    }
    this.busy = false;
    this.render();
  }

  async join() {
    const name = this.myName();
    const code = ($('tg-code')?.value ?? '').trim();
    if (!name) { this.error = 'Type your name first.'; this.render(); return; }
    if (!code) { this.error = 'Type the room code the host gave you.'; this.render(); return; }
    this.error = '';
    try {
      const joining = this.t.join(code, name);
      this.render();
      await joining;
      this.log = [];
      this.addNews(`✅ You joined room ${this.t.code}.`);
    } catch (e) {
      if (e.message !== 'cancelled') this.error = e.message;
    }
    this.render();
  }

  send() {
    const input = $('tg-say');
    if (!input?.value.trim()) return;
    this.t.say(input.value);
    input.value = '';
    input.focus();
  }
}
