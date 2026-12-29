// The animated diagram on each Temporal lesson card, keyed by card id. Built with the kit in engine/diagram.js.
import { C, svg, text, emoji, box, tag, arrow, mover, blink, during, cross } from '../../engine/diagram.js';

// a step square on the mission board, in a colour for its state
const ST = { todo: C.grey, run: C.yellow, done: C.green, fail: C.red, undo: C.purple, wait: C.blue };
const step = (x, y, icon, state = 'todo', label = '') =>
  `<rect x="${x - 20}" y="${y - 18}" width="40" height="36" rx="8" fill="#fff" stroke="${ST[state]}" stroke-width="3"/>` +
  emoji(x, y, icon, 18) + (label ? text(x, y + 30, label, { size: 9.5, fill: C.soft, weight: 500 }) : '');
// a game piece (the mission)
const PAWN = `<circle cx="0" cy="-12" r="6" fill="${C.pink}"/><path d="M -7 6 L 0 -8 L 7 6 Z" fill="${C.pink}"/>`;
// a task card: blue = workflow task, orange = activity task
const card = (color) => `<rect x="-9" y="-6" width="18" height="12" rx="2" fill="${color}" stroke="#fff" stroke-width="1"/>`;
// a chip on the history scroll
const chip = (x, y, s, color = C.blue) => tag(x, y, s, color);
const scroll = (x, y, w, h = 30) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="#fbf3dc" stroke="#c9a96a" stroke-width="2"/>` +
  `<rect x="${x - 6}" y="${y - 3}" width="8" height="${h + 6}" rx="4" fill="#a87b45"/><rect x="${x + w - 2}" y="${y - 3}" width="8" height="${h + 6}" rx="4" fill="#a87b45"/>`;
const worker = (x, y, label = 'Worker', opt = {}) => box(x, y, 66, 52, { icon: '👷', label, ...opt });

export const diagrams = {
  overview: () => svg(
    box(6, 74, 58, 52, { icon: '🚀', label: 'Client' }) +
    `<rect x="78" y="40" width="168" height="120" rx="14" fill="#f4f8ff" stroke="${C.blue}" stroke-width="2" stroke-dasharray="6 4"/>` +
    text(162, 54, 'Temporal Service', { size: 12, fill: C.blue }) +
    step(108, 92, '✈️', 'done') + step(160, 92, '🏨', 'run') + step(212, 92, '💳') +
    scroll(96, 126, 132, 20) + text(162, 136, '▶ ✅ 📋 …', { size: 10, fill: '#8a6a32' }) +
    worker(286, 70, 'Workers') + arrow(64, 100, 76, 100) + arrow(246, 96, 284, 96, { dash: true }) +
    mover(PAWN, 'M 108 84 L 160 84', { dur: 3 }) +
    text(180, 186, 'every step is recorded, so the workflow survives crashes', { size: 11, fill: C.soft, weight: 500 })),

  workflow: () => svg(
    `<rect x="16" y="18" width="190" height="160" rx="10" fill="#1f2a3d"/>` +
    ['@workflow.defn', 'class TripWorkflow:', '  @workflow.run', '  async def run(self, trip):', '    await book_flight', '    await book_hotel', '    await charge_card', '    await send_email'].map((l, i) =>
      `<text x="26" y="${38 + i * 18}" font-size="11" fill="${i < 3 ? '#8ec5ff' : '#e8eef8'}" font-family="Consolas, monospace" dominant-baseline="middle">${l}</text>`).join('') +
    during(`<rect x="20" y="102" width="182" height="16" rx="3" fill="${C.yellow}" opacity="0.35"/>`, 0, 0.25, 8) +
    during(`<rect x="20" y="120" width="182" height="16" rx="3" fill="${C.yellow}" opacity="0.35"/>`, 0.25, 0.5, 8) +
    during(`<rect x="20" y="138" width="182" height="16" rx="3" fill="${C.yellow}" opacity="0.35"/>`, 0.5, 0.75, 8) +
    during(`<rect x="20" y="156" width="182" height="16" rx="3" fill="${C.yellow}" opacity="0.35"/>`, 0.75, 1, 8) +
    step(250, 40, '✈️') + step(300, 40, '🏨') + step(250, 110, '💳') + step(300, 110, '📧') +
    mover(PAWN, 'M 250 32 L 300 32 L 250 102 L 300 102', { dur: 8, fade: false }) +
    text(276, 168, 'plain code,', { size: 11 }) + text(276, 184, 'made durable', { size: 11, fill: C.green })),

  activity: () => svg(
    step(50, 70, '🏨', 'run', 'book_hotel') + mover(PAWN, 'M 50 58 L 50 58', { dur: 3, fade: false }) +
    mover(card(C.orange), 'M 70 70 L 180 70 L 250 70', { dur: 3 }) +
    worker(252, 44, 'Worker') +
    box(240, 126, 90, 44, { icon: '🌍', label: 'hotel API' }) + arrow(285, 98, 285, 124, { color: C.orange }) +
    mover(tag(0, 0, '✓ ref H42', C.green), 'M 250 110 L 140 110 L 60 110', { dur: 3, begin: 1.5 }) +
    text(120, 160, 'side effects live in activities', { size: 11.5, fill: C.purple }) +
    text(120, 178, 'a worker runs them; the result is recorded', { size: 10.5, fill: C.soft, weight: 500 })),

  taskqueue: () => svg(
    box(10, 70, 70, 56, { icon: '🏛️', label: 'Service' }) +
    `<rect x="100" y="84" width="150" height="30" rx="8" fill="${C.belt}" stroke="${C.beltDark}" stroke-width="2"/>` +
    text(175, 74, 'task queue "trips"', { size: 11, fill: C.blue }) +
    `<g transform="translate(120 99)">${card(C.blue)}</g><g transform="translate(146 99)">${card(C.orange)}</g><g transform="translate(172 99)">${card(C.orange)}</g>` +
    mover(card(C.blue), 'M 80 99 L 198 99', { dur: 3 }) +
    worker(276, 40, 'W1') + worker(276, 110, 'W2') +
    mover(card(C.orange), 'M 250 99 L 300 66', { dur: 3, begin: 1.5 }) +
    tag(90, 160, 'workflow task', C.blue) + tag(210, 160, 'activity task', C.orange) +
    text(180, 188, 'workers poll; with no worker, tasks just wait', { size: 11, fill: C.soft, weight: 500 })),

  worker: () => svg(
    box(10, 40, 86, 120, { label: 'Task queue', sub: '"trips"', stroke: C.blue }) +
    [0, 1, 2].map((i) => worker(256, 18 + i * 60, `Worker ${i + 1}`) + arrow(98, 100, 252, 44 + i * 60, { color: C.teal, dash: true })).join('') +
    mover(card(C.orange), 'M 98 100 L 260 44', { dur: 2.4 }) +
    mover(card(C.blue), 'M 98 100 L 260 104', { dur: 2.4, begin: 0.8 }) +
    mover(card(C.orange), 'M 98 100 L 260 164', { dur: 2.4, begin: 1.6 }) +
    text(176, 192, 'your processes poll and run your code', { size: 11, fill: C.soft, weight: 500 })),

  history: () => svg(
    scroll(24, 30, 312, 120) +
    ['1 WorkflowExecutionStarted', '2–4 WorkflowTask …', '5 ActivityTaskScheduled', '6 ActivityTaskStarted', '7 ActivityTaskCompleted', '8 TimerStarted'].map((l, i) =>
      during(text(44, 46 + i * 18, l, { size: 11, anchor: 'start', fill: '#5a4520' }), i / 7, 1, 7)).join('') +
    text(180, 172, 'append-only: the truth about where the workflow is', { size: 11.5, fill: C.purple }) +
    text(180, 190, 'temporal workflow show --workflow-id trip-7', { size: 10.5, fill: C.soft, weight: 500 })),

  durable: () => svg(
    worker(20, 24, 'Worker 1') + during(cross(53, 50, 22) + tag(53, 92, 'crashed', C.red), 0.3, 1, 8) +
    worker(274, 24, 'Worker 2') +
    scroll(70, 116, 220, 22) + text(180, 127, '✅ flight · ✅ hotel · 📋 charge', { size: 10.5, fill: '#5a4520' }) +
    during(arrow(180, 112, 300, 80, { color: C.teal }) + tag(230, 100, 'replay', C.teal), 0.4, 1, 8) +
    step(100, 170, '✈️', 'done') + step(150, 170, '🏨', 'done') + step(200, 170, '💳', 'run') + step(250, 170, '📧') +
    during(mover(PAWN, 'M 100 162 L 200 162', { dur: 1.2, fade: false }), 0.45, 0.6, 8) +
    during(`<g transform="translate(200 162)">${PAWN}</g>`, 0.6, 1, 8) +
    during(`<g transform="translate(150 162)">${PAWN}</g>`, 0, 0.45, 8), 200),

  timer: () => svg(
    step(50, 90, '💳', 'done') + step(130, 90, '⏳', 'wait') + step(210, 90, '📧') +
    `<g transform="translate(130 82)">${PAWN}</g>` +
    `<g transform="translate(130 40)"><animateTransform attributeName="transform" type="rotate" values="0;0;180" keyTimes="0;0.85;1" dur="4s" repeatCount="indefinite" additive="sum"/>${emoji(0, 0, '⏳', 26)}</g>` +
    tag(130, 130, 'TimerStarted 3 days', C.blue) +
    worker(270, 60, '💤 free') +
    text(180, 168, 'the Temporal Service keeps the timer,', { size: 11.5 }) +
    text(180, 186, 'so no worker waits and restarts do not matter', { size: 11, fill: C.soft, weight: 500 })),

  retry: () => svg(
    text(20, 28, 'charge_card', { size: 12, anchor: 'start' }) +
    `<line x1="20" y1="90" x2="340" y2="90" stroke="${C.line}" stroke-width="2"/>` +
    [[30, '❌', C.red], [70, '❌', C.red], [130, '❌', C.red], [230, '✅', C.green]].map(([x, s, c], i) =>
      during(`<circle cx="${x}" cy="90" r="11" fill="${c}"/>` + text(x, 90, s, { size: 11, fill: '#fff' }) + text(x, 112, `#${i + 1}`, { size: 10, fill: C.soft }), i * 0.2, 1, 6)).join('') +
    during(text(50, 70, '1 s', { size: 11, fill: C.orange }), 0.2, 1, 6) +
    during(text(100, 70, '2 s', { size: 11, fill: C.orange }), 0.4, 1, 6) +
    during(text(180, 70, '4 s', { size: 11, fill: C.orange }), 0.6, 1, 6) +
    tag(180, 146, 'initial 1 s · ×2 · max 100 s · attempts ∞', C.blue) +
    text(180, 176, 'activities retry by default; workflows do not', { size: 11.5, fill: C.purple }) +
    text(180, 194, 'non-retryable errors fail at once', { size: 10.5, fill: C.soft, weight: 500 }), 205),

  timeout: () => svg(
    text(20, 24, 'one attempt', { size: 11, anchor: 'start', fill: C.soft }) +
    `<rect x="20" y="34" width="250" height="16" rx="4" fill="${C.belt}"/><rect x="20" y="34" width="250" height="16" rx="4" fill="none" stroke="${C.orange}" stroke-width="2"/>` +
    text(145, 42, 'start_to_close', { size: 10, fill: C.orange }) +
    text(20, 70, 'all attempts', { size: 11, anchor: 'start', fill: C.soft }) +
    `<rect x="20" y="80" width="330" height="16" rx="4" fill="none" stroke="${C.purple}" stroke-width="2"/>` + text(185, 88, 'schedule_to_close', { size: 10, fill: C.purple }) +
    worker(20, 118, 'Worker') +
    [0, 1, 2].map((i) => during(emoji(110 + i * 26, 132, '💓', 16), i * 0.15, 0.5, 6)).join('') +
    during(cross(53, 144, 18), 0.5, 1, 6) +
    during(tag(250, 144, 'heartbeat missed → retry', C.red), 0.7, 1, 6) +
    text(180, 190, 'heartbeats spot a dead worker sooner', { size: 11, fill: C.soft, weight: 500 })),

  signal: () => svg(
    box(10, 70, 66, 56, { icon: '🧑', label: 'Client' }) +
    mover(emoji(0, 0, '✉️', 22), 'M 76 98 L 170 98', { dur: 3 }) +
    step(200, 98, '📬', 'wait') + `<g transform="translate(200 86)">${PAWN}</g>` + step(270, 98, '⏳') +
    during(tag(200, 140, 'WorkflowExecutionSignaled', C.blue), 0.5, 1, 3) +
    text(180, 30, 'handle.signal(TripWorkflow.approve)', { size: 11, fill: C.purple }) +
    text(180, 180, 'recorded in the history; the sender gets no answer', { size: 11, fill: C.soft, weight: 500 })),

  query: () => svg(
    box(10, 70, 66, 56, { icon: '🧑', label: 'Client' }) +
    step(220, 98, '🏨', 'run') + `<g transform="translate(220 86)">${PAWN}</g>` +
    mover(tag(0, 0, 'status?', C.blue), 'M 90 84 L 196 84', { dur: 3 }) +
    mover(tag(0, 0, '"booking hotel"', C.green), 'M 196 120 L 90 120', { dur: 3, begin: 1.5 }) +
    scroll(260, 150, 80, 20) + text(300, 160, 'no new event', { size: 10, fill: '#5a4520' }) +
    text(180, 30, 'read-only handler', { size: 12, fill: C.purple }) +
    text(140, 186, 'nothing is written to the history', { size: 11, fill: C.soft, weight: 500 })),

  update: () => svg(
    box(10, 70, 66, 56, { icon: '📞', label: 'Client' }) +
    step(230, 98, '🏨', 'run') + `<g transform="translate(230 86)">${PAWN}</g>` +
    mover(tag(0, 0, 'add_guest("Asha")', C.purple), 'M 120 80 L 200 80', { dur: 4 }) +
    mover(tag(0, 0, '→ 2 guests', C.green), 'M 200 124 L 120 124', { dur: 4, begin: 2 }) +
    blink(text(43, 146, '⏳ waits', { size: 11, fill: C.orange })) +
    text(180, 30, 'changes state and returns a result', { size: 12, fill: C.purple }) +
    text(180, 178, 'a validator may reject it; accepted ones are recorded', { size: 10.5, fill: C.soft, weight: 500 })),

  idempotent: () => svg(
    worker(14, 30, 'Worker 1') + during(cross(47, 56, 20), 0.3, 1, 8) +
    box(140, 30, 80, 52, { icon: '🏦', label: 'payments' }) +
    arrow(82, 50, 138, 50, { color: C.orange }) + text(110, 40, '💳 1', { size: 10 }) +
    worker(14, 116, 'Worker 2') + during(arrow(82, 140, 138, 70, { color: C.orange }) + text(118, 116, 'retry', { size: 10, fill: C.orange }), 0.4, 1, 8) +
    tag(278, 46, 'key trip-7-3', C.teal) +
    during(tag(280, 112, 'same key → no 2nd charge', C.green), 0.55, 1, 8) +
    text(180, 186, 'activities can run twice: make them safe to repeat', { size: 11, fill: C.soft, weight: 500 })),

  workflowid: () => svg(
    box(10, 70, 66, 56, { icon: '🚀', label: 'start' }) +
    step(200, 66, '🏨', 'run') + `<g transform="translate(200 54)">${PAWN}</g>` + tag(200, 30, 'trip-7 · running', C.green) +
    mover(tag(0, 0, 'trip-7', C.blue), 'M 80 120 L 170 120', { dur: 3 }) +
    during(blink(tag(250, 130, '✋ WorkflowAlreadyStarted', C.red)), 0.6, 1, 3) +
    text(180, 176, 'one running workflow per id (per namespace)', { size: 11.5 }) +
    text(180, 194, 'after it closes, the id can be used again', { size: 10.5, fill: C.soft, weight: 500 }), 205),

  determinism: () => svg(
    scroll(20, 22, 320, 24) + text(180, 34, 'history: 📋 hotel → 📋 charge', { size: 11, fill: '#5a4520' }) +
    box(20, 64, 150, 70, { label: '✅ replay', sub: 'same commands', stroke: C.green }) +
    box(190, 64, 150, 70, { label: '❌ replay', sub: 'random → 📋 insurance', stroke: C.red }) +
    during(blink(tag(265, 152, 'NondeterminismError', C.red)), 0.3, 1, 4) +
    text(180, 182, 'use workflow.now(), workflow.random(); I/O in activities', { size: 10.5, fill: C.soft, weight: 500 })),

  versioning: () => svg(
    text(20, 24, 'old run (no marker)', { size: 11, anchor: 'start', fill: C.soft }) +
    step(50, 58, '🏨', 'done') + step(110, 58, '💳', 'run') + arrow(72, 58, 88, 58) +
    text(20, 104, 'new run (marker)', { size: 11, anchor: 'start', fill: C.soft }) +
    step(50, 138, '🏨', 'done') + step(110, 138, '🛡️', 'run') + step(170, 138, '💳') + arrow(72, 138, 88, 138) + arrow(132, 138, 148, 138) +
    box(214, 70, 136, 62, { label: 'patched("add-insurance")', sub: 'False / True', stroke: C.purple }) +
    arrow(212, 90, 134, 62, { color: C.purple, dash: true }) + arrow(212, 112, 192, 132, { color: C.purple, dash: true }) +
    text(180, 186, 'old histories take the old path; new ones the new', { size: 11, fill: C.soft, weight: 500 })),

  saga: () => svg(
    step(40, 70, '✈️', 'done', 'flight') + step(110, 70, '🏨', 'done', 'hotel') + step(180, 70, '💳', 'fail', 'declined') +
    during(step(110, 70, '🏨', 'undo', 'hotel') , 0.4, 1, 7) + during(step(40, 70, '✈️', 'undo', 'flight'), 0.65, 1, 7) +
    during(arrow(160, 120, 120, 120, { color: C.purple }) + tag(140, 140, 'cancel hotel', C.purple), 0.35, 1, 7) +
    during(arrow(90, 160, 50, 160, { color: C.purple }) + tag(70, 178, 'cancel flight', C.purple), 0.6, 1, 7) +
    box(232, 46, 118, 50, { label: 'compensations', sub: 'reverse order', stroke: C.purple }) +
    text(290, 130, 'each one is an', { size: 11 }) + text(290, 146, 'activity: retried,', { size: 11 }) + text(290, 162, 'durable', { size: 11, fill: C.green })),

  child: () => svg(
    text(20, 24, 'parent: trip-7', { size: 11, anchor: 'start' }) +
    step(50, 56, '💳', 'done') + step(110, 56, '⏳', 'done') + step(170, 56, '👶', 'run') +
    scroll(20, 92, 200, 20) + text(120, 102, '… 👶 started · 👶 done', { size: 10, fill: '#5a4520' }) +
    arrow(190, 70, 250, 120, { color: C.teal }) +
    `<rect x="230" y="120" width="120" height="66" rx="10" fill="#effbf9" stroke="${C.teal}" stroke-width="2"/>` +
    text(290, 134, 'child: notify-trip-7', { size: 10.5, fill: C.teal }) +
    step(262, 162, '📧', 'done') + step(318, 162, '📱', 'run') +
    text(110, 160, 'own id, own history', { size: 11.5, fill: C.purple }) +
    text(110, 178, 'closing the parent terminates it by default', { size: 10, fill: C.soft, weight: 500 })),

  continueasnew: () => svg(
    scroll(20, 30, 220, 26) + text(130, 43, '▶ ⏳ ⏰ 💳 ⏳ ⏰ 💳 ⏳ ⏰ 💳 …', { size: 11, fill: '#5a4520' }) +
    tag(296, 43, 'run 1 · long', C.orange) +
    arrow(130, 64, 130, 96, { color: C.teal }) + tag(200, 80, 'continue_as_new(state)', C.teal) +
    scroll(20, 104, 80, 26) + text(60, 117, '▶ ⏳', { size: 11, fill: '#5a4520' }) +
    tag(166, 117, 'run 2 · fresh', C.green) +
    text(180, 160, 'same workflow id, new run id, empty history', { size: 11.5 }) +
    text(180, 180, 'limit: 51,200 events or 50 MB (warning at 10,240)', { size: 10.5, fill: C.soft, weight: 500 })),
};
