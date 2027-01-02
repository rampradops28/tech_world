// Everything on top of the 3D view: the level board, entry checks, lessons with the guide, concept cards with
// diagrams, the guide's speech bubble and voice, the Control Room panel, challenges, quiz and toasts. (The map is engine/advmap.js.)
import { isTouch } from './touch.js';
import { progress, LEVELS, LEVEL_INFO } from './progress.js';
import { GUIDE } from './guide.js';
import { dressPanel } from './panel.js';

const $ = (id) => document.getElementById(id);
const fill = (s) => String(s).replaceAll('{guide}', GUIDE.name);
const QUIZ_SIZE = 6, QUIZ_PASS = 5;

function shuffle(list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** A question with its options in a new random order (so the right answer is not always in the same place). */
function shuffled(q) {
  const order = shuffle(q.options.map((_, i) => i));
  return { ...q, options: order.map((i) => q.options[i]), answer: order.indexOf(q.answer) };
}

export class UI {
  constructor({ districts, instances, player, guides, camera, onFly, onOpenMap }) {
    this.districts = districts;
    this.instances = instances;
    this.player = player;
    this.guides = guides;
    this.camera = camera;
    this.onFly = onFly;
    this.onOpenMap = onOpenMap;
    // the classroom you are in, if any (set by main.js): it takes the level board and the lesson onto its chalkboard
    this.classroomOf = () => null;
    this.current = null;
    this.hovered = null;
    this.cardOpen = null;
    this.lesson = null;
    this.quiz = null;
    this.levelsFor = null;
    this.refreshT = 0;
    this.started = false;
    this.bubble = { guide: null };
    this.greeted = new Set();
    this.voice = localStorage.getItem('techcity.voice') === 'on';

    this.card = $('card');
    if (isTouch) {
      $('clickhint').textContent = 'Stick: walk · drag: look round · tap things to learn about them';
      $('panel').classList.add('collapsed'); // a small screen: open it with its button
    }
    $('panel-collapse').onclick = () => $('panel').classList.toggle('collapsed');
    this.card.querySelector('.card-close').onclick = () => (this.lesson ? this.endLesson(false) : this.closeCard());
    this.card.querySelector('.card-prev').onclick = () => this.lessonStep(-1);
    this.card.querySelector('.card-next').onclick = () => this.lessonStep(1);
    $('btn-lesson').onclick = () => this.startLesson(this.current);
    $('btn-quiz').onclick = () => this.openQuiz(this.current);
    $('btn-level').onclick = () => this.openLevels(this.current);
    $('btn-voice').onclick = () => this.toggleVoice();
    document.addEventListener('keydown', (e) => this.onKey(e));
    this.renderVoice();
  }

  isOpen(id) { const el = $(id); return !!el && !el.classList.contains('hidden'); }
  get modalOpen() { return !this.started || this.isOpen('quiz') || this.isOpen('levels') || this.isOpen('class-choice'); }

  onKey(e) {
    if (!this.started || e.target?.closest?.('input, textarea, select')) return;
    if (e.code === 'Escape') {
      if (this.isOpen('quiz')) this.closeQuiz();
      else if (this.isOpen('levels')) this.closeLevels();
      else if (this.lesson) this.endLesson(false);
      else if (this.cardOpen) this.closeCard();
      return;
    }
    if (e.code === 'KeyV') { this.toggleVoice(); return; }
    if (this.isOpen('quiz') || this.isOpen('levels')) return;
    if (e.code === 'KeyM' && !this.lesson) { this.onOpenMap?.(); return; }
    if (this.lesson) {
      if (e.code === 'ArrowRight' || e.code === 'Enter') this.lessonStep(1);
      if (e.code === 'ArrowLeft') this.lessonStep(-1);
      return;
    }
    if (e.code === 'KeyE') {
      if (this.hovered && (!this.cardOpen || this.cardOpen.card !== this.hovered.card)) this.interact(this.hovered);
      else if (this.cardOpen) this.closeCard();
    }
    if (e.code === 'KeyT') this.startLesson(this.current);
    if (e.code === 'KeyQ') this.openQuiz(this.current);
    if (e.code === 'KeyL') this.openLevels(this.current ?? this.guides.nearest(this.camera, 14)?.district);
  }

  // ---- toasts and prompts ----
  toast(msg, kind = '') {
    const el = document.createElement('div');
    el.className = 'toast ' + kind;
    el.textContent = msg;
    $('toasts').appendChild(el);
    while ($('toasts').children.length > 4) $('toasts').firstChild.remove();
    setTimeout(() => el.remove(), kind === 'win' ? 6000 : 4500);
  }

  setPrompt(hit) {
    this.hovered = hit;
    const el = $('prompt');
    if (!hit) { el.classList.add('hidden'); return; }
    if (hit.card === '@guide') el.textContent = `E — ${GUIDE.emoji} Talk to ${GUIDE.name}`;
    else if (hit.card === '@levels') el.textContent = 'E — 🎓 Choose your level';
    else {
      const card = this.getCard(hit.district, hit.card);
      el.textContent = `E — ${card?.emoji ?? ''} ${card?.title ?? ''}`;
    }
    el.classList.remove('hidden');
  }

  updateHints() {
    const showHint = this.started && !this.player.locked && !this.lesson && !this.modalOpen;
    $('clickhint').classList.toggle('hidden', !showHint);
    $('crosshair').classList.toggle('hidden', !this.player.locked);
  }

  /** E (or a click) on something: the guide and the level sign open the level board; anything else its card. */
  interact(hit) {
    const d = hit.district;
    if (hit.card === '@guide' || hit.card === '@levels') {
      if (d.module) this.openLevels(d);
      else {
        const g = this.guides.of(d);
        g?.gesture('wave', 1.5);
        this.say(g, `🚧 ${d.name} (${d.tech}) is still being built. Press M and I'll show you the map!`);
      }
      return;
    }
    this.openCard(d, hit.card);
  }

  // ---- the guide's speech bubble and voice ----
  say(guide, text, seconds) {
    if (!guide) return;
    text = fill(text);
    this.bubble = { guide, text, shown: 0, until: performance.now() / 1000 + (seconds ?? Math.max(5, text.length * 0.065 + 2)) };
    $('bubble-who').textContent = `${GUIDE.emoji} ${GUIDE.name}`;
    $('bubble-text').textContent = '';
    guide.talk(Math.min(6, text.length * 0.045));
    this.speak(text);
  }

  updateBubble(dt) {
    const b = this.bubble, el = $('bubble');
    const sticky = this.lesson && b.guide === this.lesson.guide;
    // a gate guide you have walked (or travelled) far away from stops talking
    const gone = b.guide && !sticky && b.guide.mode === 'home' && b.guide.home.distanceTo(this.camera.position) > 35;
    if (!b.guide || (!sticky && performance.now() / 1000 > b.until) || this.modalOpen || gone) {
      el.classList.add('hidden');
      if (b.guide && !sticky && !this.modalOpen) this.bubble = { guide: null };
      return;
    }
    if (b.shown < b.text.length) {
      b.shown = Math.min(b.text.length, b.shown + dt * 48);
      $('bubble-text').textContent = b.text.slice(0, Math.ceil(b.shown));
    }
    const v = b.guide.headPosition().project(this.camera);
    if (v.z > 1 || Math.abs(v.x) > 1.3 || Math.abs(v.y) > 1.3) { el.classList.add('hidden'); return; }
    const w = window.innerWidth, h = window.innerHeight;
    const x = Math.max(160, Math.min(w - 160, (v.x + 1) / 2 * w));
    const y = Math.max(150, (1 - (v.y + 1) / 2) * h - 14);
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.classList.remove('hidden');
  }

  speak(text) {
    if (!this.voice || !window.speechSynthesis) return;
    speechSynthesis.cancel();
    // emoji are skipped: voices read them out by name
    const u = new SpeechSynthesisUtterance(text.replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, ''));
    u.pitch = 1.35;
    u.rate = 1.05;
    const voices = speechSynthesis.getVoices();
    u.voice = voices.find((v) => /en[-_](US|GB)/i.test(v.lang) && /female|zira|aria|jenny|samantha|google/i.test(v.name))
      ?? voices.find((v) => /^en/i.test(v.lang)) ?? null;
    speechSynthesis.speak(u);
  }

  toggleVoice() {
    this.voice = !this.voice;
    localStorage.setItem('techcity.voice', this.voice ? 'on' : 'off');
    if (!this.voice && window.speechSynthesis) speechSynthesis.cancel();
    this.renderVoice();
    this.toast(this.voice ? `🔊 ${GUIDE.name}'s voice is on` : `🔇 ${GUIDE.name}'s voice is off`);
    if (this.voice && this.bubble.guide) this.speak(this.bubble.text);
  }

  renderVoice() { $('btn-voice').textContent = this.voice ? '🔊' : '🔇'; }

  // ---- concept cards ----
  getCard(district, cardId) {
    if (district.module) return district.module.content.cards[cardId];
    return {
      emoji: district.emoji,
      title: district.name,
      term: district.tech,
      what: district.blurb,
      analogy: district.analogy,
      example: '',
      tryIt: 'Nothing yet: this place is still being built. Open the map (M) to pick one that is open.',
    };
  }

  openCard(district, cardId, { lesson = false } = {}) {
    const c = this.getCard(district, cardId);
    if (!c) return;
    this.cardOpen = { district, card: cardId };
    const q = (s) => this.card.querySelector(s);
    q('.card-emoji').textContent = c.emoji;
    q('.card-title').textContent = c.title;
    q('.card-term').textContent = `${district.tech} · ${c.term ?? ''}`;
    const diagram = district.module?.diagrams?.[cardId];
    q('.card-diagram').innerHTML = diagram ? diagram() : '';
    q('.card-what').textContent = c.what;
    q('.card-analogy').textContent = c.analogy ?? '';
    q('.card-analogy').classList.toggle('hidden', !c.analogy);
    q('.card-example').textContent = c.example ?? '';
    q('.card-code').classList.toggle('hidden', !c.example);
    q('.card-code').open = false;
    q('.card-try-text').textContent = c.tryIt ?? '';
    q('.card-try').classList.toggle('hidden', !c.tryIt);
    const inst = this.instances[district.id];
    const act = q('.card-act');
    act.classList.toggle('hidden', !(c.act && inst));
    if (c.act && inst) {
      act.textContent = c.act.label;
      act.onclick = () => {
        inst.action(c.act.a, c.act);
        const g = this.lesson?.guide ?? this.guides.of(district);
        g?.gesture('wow', 1.4);
      };
    }
    const nav = q('.card-nav');
    nav.classList.toggle('hidden', !lesson);
    if (lesson) {
      const { i, stops } = this.lesson;
      q('.card-step').textContent = `${LEVEL_INFO[this.lesson.level].emoji} Step ${i + 1} of ${stops.length}`;
      q('.card-prev').disabled = i === 0;
      q('.card-next').textContent = i === stops.length - 1 ? 'Finish ✓' : 'Next ▶';
    }
    this.card.classList.remove('hidden');
    // replay the pop-in animation for each new card
    this.card.style.animation = 'none';
    void this.card.offsetWidth;
    this.card.style.animation = '';
    this.card.scrollTop = 0;
    if (district.module) {
      progress.seeCard(district.id, cardId);
      this.renderProgress();
    }
  }

  closeCard() {
    this.cardOpen = null;
    this.card.classList.add('hidden');
  }

  // ---- levels ----
  levelOf(d) { return progress.of(d.id).level ?? 'basic'; }

  /** Puts a district on a level: its world and Control Room change, and its simulation starts afresh. */
  setLevel(d, level) {
    const p = progress.of(d.id);
    p.level = level;
    progress.save();
    const inst = this.instances[d.id];
    if (inst && inst.level !== level) inst.setLevel(level);
    if (this.current === d) { this.current = null; this.setDistrict(d); }
  }

  levelUnlocked(d, level) { return progress.level(d.id, level).check; }

  openLevels(d) {
    if (!d?.module) { this.toast('This place is still being built. Open the map (M) and pick one with a red pin to choose a level.', 'warn'); return; }
    const room = this.classroomOf(d);
    if (room) { room.showLevels(); return; }
    if (this.lesson) this.endLesson(false);
    this.closeCard();
    this.player.unlock();
    this.levelsFor = d;
    const content = d.module.content;
    const cur = this.levelOf(d);
    const box = $('levels').querySelector('.levels-box');
    box.innerHTML = `<h2>${d.emoji} ${content.name ?? d.tech} · choose your level</h2>
      <p class="sub">${GUIDE.emoji} ${GUIDE.name} teaches each level with pictures and live experiments. Intermediate and Advanced start with a short check, so you begin where you are ready.</p>
      <div class="levels-grid">${LEVELS.map((l) => {
        const info = LEVEL_INFO[l], cfg = content.levels[l], lp = progress.level(d.id, l);
        const unlocked = lp.check;
        const topics = cfg.lesson.map((s) => content.cards[s.card]).map((c) => `<li>${c.emoji} ${c.title}</li>`).join('');
        const ticks = `${lp.lesson ? '✅' : '⬜'} Lesson · 🏆 ${lp.challenges.length}/${cfg.challenges.length} challenges<br>` +
          (lp.badge ? `🏅 <b>${cfg.badge}</b>` : `📝 Quiz best ${lp.quizBest}/${QUIZ_SIZE}`);
        const action = unlocked
          ? `<button class="primary" data-go="lesson" data-level="${l}">▶ ${lp.lesson ? 'Take the lesson again' : 'Start the lesson'}</button>
             <button data-go="explore" data-level="${l}">🎮 Just explore</button>`
          : `<div class="lock">🔒 Entry check first: ${cfg.check.count} questions, pass with ${cfg.check.pass}.</div>
             <button class="primary" data-go="check" data-level="${l}">📝 Take the entry check</button>`;
        return `<div class="level ${l === cur ? 'current' : ''}"><h3>${info.emoji} ${info.title}${l === cur ? ' <small>(now)</small>' : ''}</h3>
          <div class="blurb">${cfg.blurb}</div><ul>${topics}</ul><div class="ticks">${ticks}</div>${action}</div>`;
      }).join('')}</div>
      <div class="levels-foot"><span class="note">Passing a level's quiz opens the next level without its check.</span><button id="levels-close">Close</button></div>`;
    box.querySelectorAll('button[data-go]').forEach((b) => {
      b.onclick = () => {
        const level = b.dataset.level;
        this.closeLevels();
        if (b.dataset.go === 'check') this.startCheck(d, level);
        else if (b.dataset.go === 'lesson') this.startLesson(d, level);
        else {
          this.setLevel(d, level);
          this.toast(`${LEVEL_INFO[level].emoji} ${LEVEL_INFO[level].title} level: the Control Room on the right has its experiments.`, 'good');
        }
      };
    });
    $('levels-close').onclick = () => this.closeLevels();
    $('levels').classList.remove('hidden');
    const g = this.guides.of(d);
    if (g && g.home.distanceTo(this.camera.position) < 30) this.say(g, 'Which level shall we try? Basic needs no check. For the others, show me what you know first!');
  }

  closeLevels() {
    this.levelsFor = null;
    $('levels').classList.add('hidden');
  }

  // ---- the district you stand in, and its Control Room ----
  setDistrict(d) {
    if (d === this.current) return;
    this.current = d;
    $('hud-emoji').textContent = d ? d.emoji : '🌍';
    $('hud-name').textContent = d ? d.name : 'Tech World';
    $('hud-tech').textContent = d ? d.tech + (d.module ? ` · ${LEVEL_INFO[this.levelOf(d)].emoji} ${LEVEL_INFO[this.levelOf(d)].title}` : ' · coming soon') : 'Press M for the map';
    const inst = d && this.instances[d.id];
    $('panel').classList.toggle('hidden', !inst || !!this.lesson);
    if (!inst) return;
    const level = this.levelOf(d);
    if (inst.level !== level) inst.setLevel(level);
    $('panel-emoji').textContent = d.emoji;
    $('panel-name').textContent = d.name;
    $('panel-tech').textContent = d.tech;
    $('btn-level').innerHTML = `<span class="bars">${LEVELS.map((l, i) => `<i class="${i <= LEVELS.indexOf(level) ? 'on' : ''}"></i>`).join('')}</span><span class="level-name">${LEVEL_INFO[level].title}</span><span class="level-change">Change level <kbd>L</kbd></span>`;
    const controls = $('panel-controls');
    controls.innerHTML = '';
    inst.mountPanel(controls);
    dressPanel(controls);
    this.renderChallenges();
    this.renderProgress();
  }

  renderChallenges() {
    const d = this.current;
    if (!d?.module) return;
    const level = this.levelOf(d);
    const done = progress.level(d.id, level).challenges;
    const all = d.module.content.levels[level].challenges;
    $('panel-done').textContent = `${all.filter((c) => done.includes(c.id)).length} of ${all.length}`;
    $('panel-challenges').innerHTML = all.map((c) =>
      `<li class="${done.includes(c.id) ? 'done' : ''}"><i></i><div>${c.title}<small>${c.hint}</small></div></li>`).join('');
  }

  renderProgress() {
    const d = this.current;
    if (!d?.module) return;
    const content = d.module.content;
    const p = progress.of(d.id);
    const level = this.levelOf(d);
    const lp = p.levels[level];
    const badges = LEVELS.filter((l) => p.levels[l].badge).map((l) => `<span>${content.levels[l].badge}</span>`);
    const tile = (label, n, of) => `<div class="tile"><small>${label}</small><b>${n}<em>/${of}</em></b><i style="--p:${Math.min(1, n / of)}"></i></div>`;
    $('panel-progress').innerHTML = `<h3>Your progress <small>${lp.lesson ? 'Lesson finished' : 'Lesson not finished'}</small></h3><div class="tiles">` +
      tile('Ideas read', p.cards.length, Object.keys(content.cards).length) +
      tile('Challenges', lp.challenges.length, content.levels[level].challenges.length) +
      tile('Best quiz', lp.quizBest, QUIZ_SIZE) + '</div>' +
      (badges.length ? `<div class="badges">${badges.join('')}</div>` : '');
  }

  update(dt) {
    this.updateHints();
    this.updateBubble(dt);
    // the gate guide greets you when you come near (and again after you have walked away)
    if (this.started && !this.lesson && !this.modalOpen) {
      for (const g of this.guides.list) {
        const dist = g.home.distanceTo(this.camera.position);
        if (dist < 9 && !this.greeted.has(g)) {
          this.greeted.add(g);
          g.gesture('wave', 2.2);
          this.say(g, g.district.module ? g.district.module.content.greeting
            : `Hi, I'm {guide}! ${g.district.name} (${g.district.tech}) is still being built. Press M for the map.`);
        } else if (dist > 18) this.greeted.delete(g);
      }
    }
    this.refreshT += dt;
    if (this.refreshT < 0.25) return;
    this.refreshT = 0;
    const inst = this.current && this.instances[this.current.id];
    if (inst && this.isOpen('panel')) inst.refreshPanel();
    // challenges are checked only in the place you are in
    for (const d of this.districts) {
      const i = this.instances[d.id];
      if (!i || d !== this.current) continue;
      for (const c of d.module.content.levels[i.level].challenges) {
        if (!progress.level(d.id, i.level).challenges.includes(c.id) && c.check(i.stats)) {
          progress.completeChallenge(d.id, i.level, c.id);
          this.toast(`🏆 Challenge complete: ${c.title}`, 'win');
          this.guides.of(d)?.gesture('cheer', 1.6);
          if (d === this.current) { this.renderChallenges(); this.renderProgress(); }
        }
      }
    }
  }

  // ---- lessons: the guide comes to you and explains each idea ----
  startLesson(d, level = d ? this.levelOf(d) : 'basic') {
    if (!d?.module) { this.toast('This place is still being built. Open the map (M) and pick one with a red pin to take its lesson.', 'warn'); return; }
    const room = this.classroomOf(d);
    if (room) { room.openLevel(level); return; }
    if (!this.levelUnlocked(d, level)) { this.openLevels(d); return; }
    if (this.lesson) this.endLesson(false);
    this.setLevel(d, level);
    const guide = this.guides.of(d);
    this.lesson = { district: d, level, stops: d.module.content.levels[level].lesson, i: 0, guide };
    this.player.unlock();
    this.player.inputEnabled = false;
    $('panel').classList.add('hidden');
    guide?.follow(true);
    this.showLessonStop();
  }

  showLessonStop() {
    const { district, i, stops, guide } = this.lesson;
    const stop = stops[i];
    this.onFly(district, stop);
    this.openCard(district, stop.card, { lesson: true });
    this.say(guide, stop.say);
    guide?.gesture(i === 0 ? 'wave' : 'point', 2.4);
  }

  lessonStep(dir) {
    if (!this.lesson) return;
    const next = this.lesson.i + dir;
    if (next >= this.lesson.stops.length) { this.endLesson(true); return; }
    if (next < 0) return;
    this.lesson.i = next;
    this.showLessonStop();
  }

  endLesson(finished = false) {
    if (!this.lesson) return;
    const { district, level, guide } = this.lesson;
    this.lesson = null;
    this.player.inputEnabled = true;
    this.closeCard();
    guide?.follow(false);
    if (window.speechSynthesis && !finished) speechSynthesis.cancel();
    this.current = null;
    this.setDistrict(district);
    if (finished) {
      const lp = progress.level(district.id, level);
      lp.lesson = true;
      progress.save();
      this.renderProgress();
      guide?.gesture('cheer', 2.5);
      this.say(guide, `Well done! That's the ${LEVEL_INFO[level].title} lesson. Now try the challenges in the Control Room, then take the quiz (Q).`, 8);
      this.toast('🎉 Lesson finished! Challenges are on the right; the quiz is on Q.', 'good');
    }
  }

  // ---- quizzes and entry checks (same screen) ----
  /** The level quiz: 6 random questions from the level's pool; 5 right earns the level's badge. */
  openQuiz(d) {
    if (!d?.module) { this.toast('Quizzes live in places that are built. Open the map (M) and pick one with a red pin.', 'warn'); return; }
    if (this.lesson) this.endLesson(false);
    const level = this.levelOf(d);
    const qs = shuffle(d.module.content.quiz[level]).slice(0, QUIZ_SIZE).map(shuffled);
    this.beginQuiz({ mode: 'quiz', district: d, level, qs, pass: QUIZ_PASS });
  }

  /** The entry check for Intermediate or Advanced: questions from the levels below. */
  startCheck(d, level) {
    const cfg = d.module.content.levels[level].check;
    const pool = cfg.from.flatMap((l) => d.module.content.quiz[l]);
    const qs = shuffle(pool).slice(0, cfg.count).map(shuffled);
    this.beginQuiz({ mode: 'check', district: d, level, qs, pass: cfg.pass });
    const g = this.guides.of(d);
    if (g) this.say(g, `A quick check before ${LEVEL_INFO[level].title}: get ${cfg.pass} of ${cfg.count} right. You can do it!`);
  }

  beginQuiz(q) {
    this.player.unlock();
    this.quiz = { ...q, i: 0, score: 0, answered: false, marks: [] };
    $('quiz').classList.remove('hidden');
    this.renderQuiz();
  }

  closeQuiz() {
    this.quiz = null;
    $('quiz').classList.add('hidden');
  }

  renderQuiz() {
    const box = $('quiz').querySelector('.quiz-box');
    const z = this.quiz;
    const { district, level, qs, score, pass, mode } = z;
    const info = LEVEL_INFO[level];
    const content = district.module.content;
    const dots = `<div class="dots">${qs.map((_, k) => `<span class="${z.marks[k] === true ? 'ok' : z.marks[k] === false ? 'no' : k === z.i ? 'now' : ''}"></span>`).join('')}</div>`;
    const title = mode === 'check' ? `🔒 Entry check · ${info.emoji} ${info.title}` : `📝 ${content.name ?? district.name} quiz · ${info.emoji} ${info.title}`;
    const g = this.guides.of(district);

    if (z.i >= qs.length) {
      const passed = score >= pass;
      let body, buttons;
      if (mode === 'check') {
        if (passed) {
          progress.level(district.id, level).check = true;
          progress.save();
          body = `<h2>🎉 Passed: ${score} / ${qs.length}</h2><p>${info.title} is open. ${GUIDE.name} will meet you for the lesson.</p>`;
          buttons = `<button id="q-back">Back to levels</button><button id="q-go" class="primary">▶ Start the ${info.title} lesson</button>`;
          g?.gesture('cheer', 2.4);
        } else {
          const below = LEVELS[LEVELS.indexOf(level) - 1];
          body = `<h2>📚 Not yet: ${score} / ${qs.length}</h2><p>You need ${pass} to start ${info.title}. The ${LEVEL_INFO[below].title} lesson covers every one of these questions.</p>`;
          buttons = `<button id="q-retry">↻ Try the check again</button><button id="q-below" class="primary">${LEVEL_INFO[below].emoji} Take the ${LEVEL_INFO[below].title} lesson first</button>`;
          z.below = below;
        }
      } else {
        const lp = progress.level(district.id, level);
        lp.quizBest = Math.max(lp.quizBest, score);
        const next = LEVELS[LEVELS.indexOf(level) + 1];
        if (passed) {
          if (!lp.badge) { lp.badge = true; this.toast(`🏅 You earned the ${content.levels[level].badge} badge!`, 'win'); }
          // passing a level's quiz proves you are ready for the next level
          if (next) progress.level(district.id, next).check = true;
          g?.gesture('cheer', 2.4);
        }
        progress.save();
        this.renderProgress();
        body = `<h2>${passed ? '🏅' : '📝'} You scored ${score} / ${qs.length}</h2><p>${passed
          ? `That earns the <b>${content.levels[level].badge}</b> badge.${next ? ` ${LEVEL_INFO[next].title} is open now, no check needed.` : ' You have finished every level here!'}`
          : `Score ${pass} or more for the badge. The lesson (T) covers every answer.`}</p>`;
        buttons = `<button id="q-retry">↻ Try again</button>` + (passed && next ? `<button id="q-next" class="primary">${LEVEL_INFO[next].emoji} Go to ${LEVEL_INFO[next].title}</button>` : '<button id="q-close" class="primary">Close</button>');
        z.next = next;
      }
      box.innerHTML = `${dots}${body}<div class="quiz-foot">${buttons}</div>`;
      const on = (id, f) => { const b = $(id); if (b) b.onclick = f; };
      on('q-back', () => { this.closeQuiz(); this.openLevels(district); });
      on('q-go', () => { this.closeQuiz(); this.startLesson(district, level); });
      on('q-retry', () => { this.closeQuiz(); if (mode === 'check') this.startCheck(district, level); else this.openQuiz(district); });
      on('q-below', () => { this.closeQuiz(); this.startLesson(district, z.below); });
      on('q-next', () => { this.closeQuiz(); this.openLevels(district); });
      on('q-close', () => this.closeQuiz());
      return;
    }

    const q = qs[z.i];
    box.innerHTML = `<h2>${title}</h2>${dots}
      <div class="note">Question ${z.i + 1} of ${qs.length} · ${score} right · pass with ${pass}</div>
      <div class="quiz-q">${q.q}</div>
      <div class="quiz-opts">${q.options.map((o, k) => `<button data-k="${k}">${String.fromCharCode(65 + k)}. ${o}</button>`).join('')}</div>
      <div class="quiz-why hidden"></div>
      <div class="quiz-foot"><button id="quiz-close">Close</button><button id="quiz-next" class="primary hidden">Next ▶</button></div>`;
    box.querySelectorAll('.quiz-opts button').forEach((b) => {
      b.onclick = () => {
        if (z.answered) return;
        z.answered = true;
        const k = +b.dataset.k;
        const right = k === q.answer;
        if (right) z.score++;
        z.marks[z.i] = right;
        box.querySelectorAll('.quiz-opts button').forEach((x) => {
          if (+x.dataset.k === q.answer) x.classList.add('right');
          else if (x === b) x.classList.add('wrong');
        });
        const why = box.querySelector('.quiz-why');
        why.textContent = (right ? '✅ Right! ' : '❌ Not quite. ') + q.why;
        why.classList.remove('hidden');
        $('quiz-next').classList.remove('hidden');
        $('quiz-next').textContent = z.i === qs.length - 1 ? 'See my score ▶' : 'Next ▶';
      };
    });
    $('quiz-close').onclick = () => this.closeQuiz();
    $('quiz-next').onclick = () => { z.i++; z.answered = false; this.renderQuiz(); };
  }
}
