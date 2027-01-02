// Dresses a district's Control Room. Each district writes plain headings, rows of buttons, tables and notes (see
// mountPanel in districts/*/district.js); this groups them into cards, joins "- 2 +" into a stepper, puts the speed
// switch in the title row, and leaves out the small pictures in front of the words, so every panel looks the same.
const PICTURE = '(?:\\p{Extended_Pictographic}|[⏹■▶]|\\p{Regional_Indicator})(?:\\uFE0F|\\p{Emoji_Modifier}|\\u200D\\p{Extended_Pictographic})*';
const ALL = new RegExp(`${PICTURE}\\s*`, 'gu');
const FIRST = new RegExp(`^(?:${PICTURE}\\s+)+(?=\\S)`, 'u');
const STATE = /^(?:🟢|🔴|🟡|🟠|🔵|⚪|⚫|✅|❌|⚠)/u; // these say something the words may not

const div = (cls) => Object.assign(document.createElement('div'), { className: cls });

/** Takes the picture off the front of a button's words ("🏗️ Build image"); one with no words keeps it. */
function plain(button) {
  const t = button.firstChild;
  if (t?.nodeType !== Node.TEXT_NODE || STATE.test(t.data.trimStart())) return;
  const words = t.data.trimStart().replace(FIRST, '');
  if (words !== t.data) t.data = words;
}

let watcher = null;

export function dressPanel(el) {
  watcher?.disconnect();
  const title = el.querySelector(':scope > h3');
  for (const h of el.querySelectorAll('h3, h4')) for (const t of h.childNodes) if (t.nodeType === Node.TEXT_NODE) t.data = t.data.replace(ALL, '');

  // a card for each heading with what follows it; the numbers at the end get a card of their own
  let card = null, live = null, speed = null;
  for (const n of [...el.children]) {
    if (n === title) continue;
    if (n.tagName === 'H4') { card = div('group'); n.before(card); live = null; }
    else if (n.matches('table.stats') && !live) {
      card = live = div('group live');
      n.before(card);
      card.append(Object.assign(document.createElement('h4'), { textContent: 'Live' }));
    }
    if (!card) { card = div('group'); n.before(card); }
    card.append(n);
  }
  const first = el.querySelector('button[data-a="speed"]');
  if (first && title) {
    speed = first.parentElement;
    const old = speed.parentElement;
    speed.className = 'speed';
    const row = div('room-head');
    title.before(row);
    row.append(title, speed);
    // its own card is left with only the heading "Speed", or with a note
    if (old.classList.contains('group')) old.querySelector('h4')?.remove();
    if (!old.children.length) old.remove();
  }
  for (const count of el.querySelectorAll('.count')) {
    const less = count.previousElementSibling, more = count.nextElementSibling;
    if (less?.tagName !== 'BUTTON' || more?.tagName !== 'BUTTON') continue;
    const step = div('stepper');
    less.before(step);
    step.append(less, count, more);
  }

  // districts rewrite their buttons' words as things change: tidy them again before they are drawn
  const tidy = () => el.querySelectorAll('button').forEach(plain);
  tidy();
  watcher = new MutationObserver(tidy);
  watcher.observe(el, { childList: true, characterData: true, subtree: true });
}
