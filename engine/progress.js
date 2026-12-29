// What you have learned so far, kept in this browser (localStorage).
// Per district: the level you are on, the cards you have read, and per level: lesson finished, entry check passed,
// challenges done, best quiz score and badge.
const KEY = 'techcity.progress.v2';
export const LEVELS = ['basic', 'intermediate', 'advanced'];
export const LEVEL_INFO = {
  basic: { title: 'Basic', emoji: '🌱' },
  intermediate: { title: 'Intermediate', emoji: '🚀' },
  advanced: { title: 'Advanced', emoji: '🧠' },
};

function load() {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
}

const blankLevel = (level) => ({ lesson: false, check: level === 'basic', challenges: [], quizBest: 0, badge: false });

export const progress = {
  data: load(),
  of(districtId) {
    const d = (this.data[districtId] ??= { level: null, cards: [], levels: {} });
    for (const l of LEVELS) d.levels[l] ??= blankLevel(l);
    return d;
  },
  level(districtId, level) { return this.of(districtId).levels[level]; },
  seeCard(districtId, cardId) {
    const p = this.of(districtId);
    if (!p.cards.includes(cardId)) { p.cards.push(cardId); this.save(); }
  },
  completeChallenge(districtId, level, id) {
    const l = this.level(districtId, level);
    if (l.challenges.includes(id)) return false;
    l.challenges.push(id);
    this.save();
    return true;
  },
  save() { localStorage.setItem(KEY, JSON.stringify(this.data)); },
  reset() { this.data = {}; this.save(); },
};
