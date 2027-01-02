// Phones and tablets: a walking stick at the bottom left (push it to its edge to run), and a finger dragged anywhere
// on the world looks round. A tap does what a mouse click does. Nothing here runs on a computer with a mouse.
export const isTouch = window.matchMedia('(pointer: coarse)').matches;

const REACH = 46;        // how far the stick moves from its middle, in pixels
const TURN = 0.0055;     // how far you turn for each pixel dragged

export class TouchControls {
  constructor(player, dom) {
    if (!isTouch) return;
    this.player = player;
    document.body.classList.add('touch');
    this.pad = document.createElement('div');
    this.pad.id = 'stick';
    this.pad.innerHTML = '<i></i>';
    document.body.appendChild(this.pad);
    this.knob = this.pad.firstChild;

    let stick = null, look = null; // the finger on each: { id, x, y }
    const push = (e) => {
      const r = this.pad.getBoundingClientRect();
      let x = (e.clientX - r.left - r.width / 2) / REACH, y = (e.clientY - r.top - r.height / 2) / REACH;
      const len = Math.hypot(x, y);
      if (len > 1) { x /= len; y /= len; }
      this.knob.style.transform = `translate(${x * REACH}px, ${y * REACH}px)`;
      player.stick = len < 0.15 ? null : { x, y };
    };
    const letGo = () => { stick = null; player.stick = null; this.knob.style.transform = ''; };
    this.pad.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (stick !== null) return;
      stick = e.pointerId;
      this.pad.setPointerCapture(stick);
      push(e);
    });
    this.pad.addEventListener('pointermove', (e) => { if (e.pointerId === stick) push(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) this.pad.addEventListener(t, (e) => { if (e.pointerId === stick) letGo(); });
    window.addEventListener('blur', letGo);

    dom.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse' && !look) look = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
    window.addEventListener('pointermove', (e) => {
      if (e.pointerId !== look?.id) return;
      player.turn((look.x - e.clientX) * TURN, (look.y - e.clientY) * TURN);
      look.x = e.clientX;
      look.y = e.clientY;
    });
    for (const t of ['pointerup', 'pointercancel']) window.addEventListener(t, (e) => { if (e.pointerId === look?.id) look = null; });
  }
}
