// The guide's finger snap: the click you hear, and the burst that wipes the screen to the next place.
// The sound is made with the browser's own audio (no sound files): a short crack of noise and a high click.

let audio = null;

/** A finger-snap sound. Call it from a click or a key press, so the browser lets it play. */
export function playSnap() {
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
    const now = audio.currentTime;
    // the crack: a few milliseconds of noise through a band-pass filter
    const len = Math.floor(audio.sampleRate * 0.06);
    const buffer = audio.createBuffer(1, len, audio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 6);
    const noise = audio.createBufferSource();
    noise.buffer = buffer;
    const band = audio.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 2600;
    band.Q.value = 1.2;
    const crack = audio.createGain();
    crack.gain.setValueAtTime(0.45, now);
    crack.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    noise.connect(band).connect(crack).connect(audio.destination);
    noise.start(now);
    // the click: a short high tone that drops fast
    const tone = audio.createOscillator();
    tone.type = 'triangle';
    tone.frequency.setValueAtTime(1900, now);
    tone.frequency.exponentialRampToValueAtTime(700, now + 0.04);
    const click = audio.createGain();
    click.gain.setValueAtTime(0.16, now);
    click.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    tone.connect(click).connect(audio.destination);
    tone.start(now);
    tone.stop(now + 0.06);
  } catch { /* no audio: the snap is still seen */ }
}

/** The layer on top of the page: spark lines and a ring round the fingers at (x, y), and the circle if `fill`. */
function snapLayer(x, y, fill) {
  const el = document.createElement('div');
  el.className = 'snap-wipe';
  el.style.setProperty('--x', `${x}px`);
  el.style.setProperty('--y', `${y}px`);
  let sparks = '<div class="snap-ring"></div>';
  for (let i = 0; i < 6; i++) sparks += `<i style="--a:${i * 60 + 15}deg;--l:${i % 2 ? 18 : 26}px"></i>`;
  el.innerHTML = `<div class="snap-sparks">${sparks}</div>${fill ? '<div class="snap-fill"></div>' : ''}`;
  document.body.appendChild(el);
  return el;
}

/** Just the sparks at the fingers, with nothing covering the screen. */
export function snapSparks(x, y) {
  const el = snapLayer(x, y, false);
  setTimeout(() => el.remove(), 600);
}

/**
 * The snap wipe: sparks fly out of the point (x, y) on screen, then a circle grows from it until it covers the
 * screen. Returns `covered`, a promise that resolves once the screen is covered (move the player then), and
 * `reveal()`, which opens the screen again.
 */
export function snapWipe(x = window.innerWidth / 2, y = window.innerHeight / 2) {
  const el = snapLayer(x, y, true);
  const far = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y)) + 40;
  const fill = el.querySelector('.snap-fill');
  const grow = fill.animate(
    [{ clipPath: `circle(0px at ${x}px ${y}px)` }, { clipPath: `circle(${far}px at ${x}px ${y}px)` }],
    { duration: 420, delay: 120, easing: 'cubic-bezier(.6,0,.3,1)', fill: 'forwards' },
  );
  return {
    covered: grow.finished.then(() => undefined),
    reveal() {
      const fade = el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 450, easing: 'ease-out', fill: 'forwards' });
      fade.finished.then(() => el.remove());
    },
  };
}
