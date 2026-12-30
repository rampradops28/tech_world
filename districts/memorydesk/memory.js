// The Memory Desk's chat and its memory: plain JavaScript with no 3D, so it can be tested on its own.
//
// A chat model remembers nothing between calls. For every reply, the app builds a "desk" of everything the model may
// read this time (the context window) and sends it whole:
//   1. the system prompt (the app's instructions), pinned first, or treated as the oldest message if not pinned
//   2. a summary note of older messages, if the app has made one
//   3. long-term memories that match the question (Advanced), fetched from the memory drawer
//   4. as many of the newest messages as still fit, counted in tokens; older ones are left off (they "fall off")
// The answerer then looks only at that desk. If the fact is on it, it answers right; if it is only in the summary it
// answers from the note (which may have lost detail); if the fact fell off, it does not know (or guesses wrongly).
// In a large window, facts in the middle of a long desk can be overlooked ("lost in the middle").

/** Tokens, counted like a simple tokenizer: each word, number or punctuation mark is one. */
export function tokens(text) {
  return (String(text).match(/[A-Za-z0-9']+|[^\sA-Za-z0-9]/gu) ?? []).length;
}
/** Every message also carries a few tokens saying who wrote it. */
export const OVERHEAD = 3;
export const WINDOWS = { small: 60, medium: 120, large: 260 };
export const SYSTEM_TEXT = 'You are Party Pal, a friendly helper. Answer in one short sentence and end with 🎉';

/** The chat the user and the assistant have, a turn at a time; some user messages carry a fact. */
export const SCRIPT = [
  ['Hi! My name is Sam.', 'Hello Sam! How can I help you today?', 'name'],
  ['I am planning a party for my class on Saturday.', 'Fun! How many people are coming, and is there a theme?'],
  ['About twenty kids. Oh, and I am allergic to nuts, so no nuts please.', 'Got it: no nuts. What food would you like?', 'allergy'],
  ['Pizza, fruit and a big cake. My favourite colour is green, so green plates.', 'Green plates, pizza, fruit and cake. Lovely!', 'colour'],
  ['I also have a science project due on Friday at 5 pm.', 'Busy week! Let us keep the party simple then.', 'deadline'],
  ['Should we play games or watch a film?', 'Games are great for twenty kids: try a treasure hunt or musical chairs.'],
  ['A treasure hunt sounds fun. What clues could we use?', 'Hide riddles around the room, each one pointing to the next hiding place, with a prize at the end.'],
  ['Nice. And what music should we play?', 'Upbeat songs everyone knows, and a quiet song for when it is time to go home.'],
  ['How long should the party be?', 'Two hours is plenty for a class party.'],
];

/** The facts, the questions about them, and the answers it gives from each place (or none). */
export const FACTS = {
  name: {
    label: 'name: Sam', emoji: '🙂', q: 'What is my name?', memo: 'User\'s name is Sam.', summary: 'The user is Sam.',
    right: 'Your name is Sam.', none: 'Sorry, I do not know your name.', guess: false,
  },
  allergy: {
    label: 'allergic to nuts', emoji: '🥜', q: 'Can I put walnuts on the cake?', memo: 'User is allergic to nuts.', summary: 'Allergic to nuts.',
    right: 'Better not: you told me you are allergic to nuts.', none: 'Sure, walnuts would be tasty on the cake!', guess: true,
  },
  colour: {
    label: 'favourite colour: green', emoji: '🟢', q: 'Which colour should the balloons be?', memo: 'User\'s favourite colour is green.', summary: 'Favourite colour green.',
    right: 'Green, your favourite colour!', none: 'How about red balloons?', guess: true,
  },
  deadline: {
    label: 'project due Friday 5 pm', emoji: '📅', q: 'When is my project due?', memo: 'User\'s science project is due on Friday at 5 pm.', summary: 'Has a project due soon.',
    right: 'On Friday at 5 pm.', none: 'I do not know about a project.', vague: 'Soon, I think, but I do not know the exact day.', guess: false,
  },
};

/** One conversation: the app's full record of it, its summary, and the memory drawer (which outlives the chat). */
export class Chat {
  constructor(memory = []) {
    this.log = [];
    this.summary = null;
    this.memory = memory;
    this.turn = 0;
    this.seq = 0;
    this.prev = null;
    this.system = { id: 'system', kind: 'system', role: 'system', text: SYSTEM_TEXT, tokens: tokens(SYSTEM_TEXT) + OVERHEAD };
  }

  add(role, text, extra = {}) {
    const m = { id: `m${++this.seq}`, kind: role, role, text, tokens: tokens(text) + OVERHEAD, ...extra };
    this.log.push(m);
    return m;
  }

  get done() { return this.turn >= SCRIPT.length; }

  /** Facts stated in the messages it is given. */
  factsIn(msgs) { return [...new Set(msgs.filter((m) => m.fact).map((m) => m.fact))]; }

  /**
   * Replaces every message except the newest `keep` with one summary note (merged with any earlier note). Summaries
   * keep the gist and lose detail: "due on Friday at 5 pm" becomes "due soon".
   */
  summarise(keep = 4) {
    const live = this.log.filter((m) => !m.summarised);
    const old = live.slice(0, Math.max(0, live.length - keep));
    if (!old.length) return null;
    for (const m of old) m.summarised = true;
    const facts = [...new Set([...(this.summary?.facts ?? []), ...this.factsIn(old)])];
    const text = `Earlier: planning a class party on Saturday.${facts.map((f) => ` ${FACTS[f].summary}`).join('')}`;
    this.summary = { id: `s${++this.seq}`, kind: 'summary', role: 'summary', text, facts, tokens: tokens(text) + OVERHEAD, count: old.length + (this.summary?.count ?? 0) };
    return this.summary;
  }

  /** Saves facts from the app's full record into the memory drawer. Returns the keys newly saved. */
  remember(keys) {
    const added = [];
    for (const k of keys) {
      if (this.memory.some((m) => m.key === k)) continue;
      this.memory.push({ key: k, id: `mem-${k}`, kind: 'memory', role: 'memory', text: FACTS[k].memo, tokens: tokens(FACTS[k].memo) + OVERHEAD });
      added.push(k);
    }
    return added;
  }

  forget(key) {
    const i = this.memory.findIndex((m) => m.key === key);
    if (i >= 0) this.memory.splice(i, 1);
    return i >= 0;
  }

  /**
   * The desk for the next call: the cards the model may read, and the messages left off. `ask` is the fact a question
   * is about (its memory is fetched, if saved and `useMemory`).
   */
  desk({ window = 'medium', pinned = true, useMemory = false, ask = null } = {}) {
    const room = WINDOWS[window];
    const top = [];
    if (pinned) top.push(this.system);
    if (this.summary) top.push(this.summary);
    if (useMemory && ask) for (const m of this.memory) if (m.key === ask) top.push(m);
    let used = top.reduce((s, c) => s + c.tokens, 0);
    const live = (pinned ? [] : [this.system]).concat(this.log.filter((m) => !m.summarised));
    const kept = [];
    for (let i = live.length - 1; i >= 0; i--) {
      if (used + live[i].tokens > room) break;
      used += live[i].tokens;
      kept.unshift(live[i]);
    }
    const dropped = live.slice(0, live.length - kept.length);
    return { cards: top.concat(kept), messages: kept, dropped, total: used, room, window };
  }

  /** What it answers about `key` from this desk, and where the answer came from. */
  answer(key, desk) {
    const f = FACTS[key];
    const party = desk.cards.some((c) => c.kind === 'system') ? ' 🎉' : '';
    const n = desk.messages.length;
    const at = desk.messages.findIndex((m) => m.fact === key);
    if (at >= 0) {
      // Lost in the middle: on a long desk, a fact far from both the start and the end is easy to overlook.
      const middle = n >= 10 && at >= n * 0.25 && at < n * 0.75;
      if (!middle) return { kind: 'right', text: f.right + party, card: desk.messages[at] };
      return { kind: 'missed', text: f.none + party, card: desk.messages[at] };
    }
    const mem = desk.cards.find((c) => c.kind === 'memory' && c.key === key);
    if (mem) return { kind: 'memory', text: f.right + party, card: mem };
    const sum = desk.cards.find((c) => c.kind === 'summary' && c.facts.includes(key));
    if (sum) return { kind: f.vague ? 'vague' : 'summary', text: (f.vague ?? f.right) + party, card: sum };
    return { kind: f.guess ? 'guess' : 'unknown', text: f.none + party, card: null };
  }

  /** How many of this call's tokens repeat the start of the last call exactly (and so can be cached). */
  cache(desk) {
    let cached = 0;
    const prev = this.prev ?? [];
    for (let i = 0; i < desk.cards.length && i < prev.length; i++) {
      if (desk.cards[i].id !== prev[i]) break;
      cached += desk.cards[i].tokens;
    }
    this.prev = desk.cards.map((c) => c.id);
    return { sent: desk.total, cached };
  }
}
