// Everything you read in the Memory Desk: concept cards, the three levels (lesson stops with what the guide says,
// challenges, entry checks), and the question pools. Plain data, so it is easy to review and correct.
// Positions are in the district's own coordinates (x right, z towards the entrance, y up; the centre is 0,0).
// A card's `act` is a Control Room action the card's "Try it" button runs.
//
// The goal of this city is a working feel for how a chat assistant "remembers": the context window, the history the
// app resends, summaries and long-term memory. No maths, no hardware, no history of the field. The lab is a
// simulation (see memory.js) with real token counting; its desk is tiny on purpose, so you can watch it fill.
// Product and company names are left out on purpose.

const DESK = { pos: [0, 6, 4.5], look: [0, 6, -9.5] };
const PHONE = { pos: [-9, 5, 3], look: [-14, 5, -3.5] };
const BIN = { pos: [14, 3.8, 4.5], look: [10.5, 1.4, -2.5] };
const READER = { pos: [-4.5, 3.8, 3.5], look: [-8.6, 2.8, -1.8] };
const BOARD = { pos: [8, 4, 0], look: [14, 3.8, -9] };
const PAD = { pos: [-4, 3.4, 10.5], look: [-5, 2.6, 4.5] };
const CAB = { pos: [5, 4.2, 11], look: [5.5, 3.4, 4.5] };
const WIDE = { pos: [0, 8, 12], look: [0, 4, -6] };

export const content = {
  name: 'Memory Desk',
  greeting: 'Hi, I\'m {guide}! Welcome to the Memory Desk, where you can see what a chat assistant really remembers. Press E on me to pick your level.',

  cards: {
    // ---------------------------------------------------------------- basic
    overview: {
      emoji: '🤖', title: 'A model remembers nothing', term: 'Every reply starts from a blank page',
      what: 'A chat model does not remember you between replies. Each time it answers, it is handed some text, reads it, writes a reply and then forgets everything. It feels like a conversation only because the app around the model hands it the conversation again, every single time. Whatever is not in that text, the model simply does not know.',
      analogy: 'The robot by the desk is the model. It reads only the cards on the desk, answers, and then the desk is cleared for the next call.',
      example: 'you:    Hi! My name is Sam.\nmodel:  Hello Sam!\n\n(a moment later, a brand new call)\nyou:    What is my name?\nmodel:  Your name is Sam.\n        ← only because "My name is Sam"\n          was put on the desk again',
      tryIt: 'Ask "What is my name?" and watch which card it reads the answer from.',
      act: { a: 'ask', f: 'name', label: '🙂 Ask "What is my name?"' },
    },
    resend: {
      emoji: '📨', title: 'The app resends the chat', term: 'The conversation history',
      what: 'The chat app keeps the whole conversation. For every reply, it builds one long text: its own instructions, then the conversation so far, then your newest message, and sends all of it to the model. So message ten carries messages one to nine with it. That is why every reply costs a little more than the one before.',
      analogy: 'The giant phone is the chat app: it keeps every message. Each time you send one, it copies the conversation onto the desk as paper cards for the robot to read. Watch the bars on the board grow.',
      example: 'call 1 sends:  instructions + message 1\ncall 2 sends:  instructions + messages 1, 2, 3\ncall 3 sends:  instructions + messages 1 … 5\n…\nevery call carries everything before it',
      tryIt: 'Send a few messages and watch the bars on the board grow with each call.',
      act: { a: 'next', label: '💬 Send the next message' },
    },
    tokens: {
      emoji: '🧮', title: 'Counting in tokens', term: 'Tokens',
      what: 'Models read text in small pieces called tokens. A short common word is usually one token, a long or rare word two or three, and punctuation counts too. Everything about a model\'s memory is measured in tokens: how much fits, how long it takes and what it costs. On this desk, every word and every punctuation mark is one token, and each message adds 3 more for saying who wrote it.',
      analogy: 'Every card on the desk is exactly as wide as its tokens, and the ruler at the top shows how full the desk is.',
      example: '"Hi! My name is Sam."\n Hi | ! | My | name | is | Sam | .   = 7 tokens\n+ 3 for "the user wrote this"         = 10\n\nreal models: about 3 tokens for every\n2 to 3 English words',
      tryIt: 'Send a message and compare its card\'s width with its token count in the Control Room.',
      act: { a: 'next', label: '💬 Send the next message' },
    },
    window: {
      emoji: '🗂️', title: 'The context window', term: 'The desk has limited room',
      what: 'A model can read only so many tokens at once: its context window. Everything for one reply has to fit: the instructions, the conversation and the newest message, with some room left for the answer. Real windows hold from thousands to over a million tokens. That sounds a lot, but long chats, pasted documents and tool results fill them faster than you would think.',
      analogy: 'The big tilted desk is the context window. The dashed rows are its room, measured in tokens; the hatched part is outside the window.',
      example: 'medium desk: 120 tokens\n  instructions        21\n  conversation        83\n  your new message    12\n  ──────────────────────\n  total              116   nearly full!',
      tryIt: 'Play the whole chat and watch the desk fill up.',
      act: { a: 'fill', label: '⏩ Play the rest of the chat' },
    },
    falloff: {
      emoji: '🗑️', title: 'The oldest falls off', term: 'Trimming the history',
      what: 'When the conversation no longer fits in the window, the app has to leave something out. The simplest rule is to drop the oldest messages: the newest ones stay, and the start of the chat is no longer sent. The app still has those messages, but the model will never see them again in this chat.',
      analogy: 'When the desk is full, the oldest cards slide off into the wastebasket. The phone still shows them, greyed out: kept, but not sent.',
      example: 'desk full (120 tokens)\nnew message arrives (+14)\n→ "Hi! My name is Sam." falls off\n→ "I am planning a party…" falls off\nnow it fits again',
      tryIt: 'Play the chat to the end and count the cards in the wastebasket.',
      act: { a: 'fill', label: '⏩ Play the rest of the chat' },
    },
    guessing: {
      emoji: '🫥', title: 'Forgotten, and guessing', term: 'It does not know what it cannot see',
      what: 'Once a fact has fallen off the desk, the model is not "forgetting" it in the human sense: as far as it can tell, it was never said. Sometimes it says it does not know. Worse, it may guess, confidently and wrongly, because nothing on the desk tells it otherwise. That is why long chats sometimes drift and an assistant "forgets" what you said early on.',
      analogy: 'Play the whole chat, then ask about the walnuts. The card saying you are allergic to nuts is in the wastebasket, so the robot cheerfully says yes.',
      example: 'early in the chat:\n  "I am allergic to nuts."\n\nmuch later (that card fell off):\n  "Can I put walnuts on the cake?"\n  "Sure, walnuts would be tasty!"   ✘',
      tryIt: 'Play a whole chat and then ask about the walnuts.',
      act: { a: 'forgot', label: '🥜 Play a chat, then ask about walnuts' },
    },
    blank: {
      emoji: '✉️', title: 'Without the history', term: 'A stateless model',
      what: 'If the app sent only your newest message, the model would know nothing of the conversation at all, not even your name from one message earlier. Being "stateless" like this is how models work: each call stands alone. The memory you feel is built by the app, by choosing what to resend.',
      analogy: 'With resending switched off, only the newest card goes on the desk. The phone still has the whole chat, but the robot never sees it.',
      example: 'resending ON:   [instructions][Hi, I am Sam]…[What is my name?]\n                → "Your name is Sam."\n\nresending OFF:  [instructions][What is my name?]\n                → "Sorry, I do not know your name."',
      tryIt: 'Ask "What is my name?" once with resending switched off.',
      act: { a: 'blank', label: '✉️ Ask without resending' },
    },

    // ---------------------------------------------------------------- intermediate
    system: {
      emoji: '📌', title: 'The system prompt', term: 'Instructions the app puts first',
      what: 'Before your conversation, the app puts its own instructions on the desk: who the assistant is, how to answer, what to avoid. This is the system prompt. You do not see it, but it goes with every single call. A good app pins it, so it never falls off; if it fell off with the oldest messages, the assistant would quietly stop following it.',
      analogy: 'The yellow card with the pin is the system prompt: "You are Party Pal… end with 🎉". Unpin it, and it becomes just the oldest card, first to fall into the wastebasket.',
      example: 'pinned:    [📌 You are Party Pal … end with 🎉] stays\n           → "Green, your favourite colour! 🎉"\n\nunpinned:  falls off when the desk fills\n           → "How about red balloons?"\n             (no 🎉: the instructions are gone)',
      tryIt: 'Unpin the instructions, play a chat and ask a question: is the 🎉 still there?',
      act: { a: 'unpin', label: '📌 Unpin and play a chat' },
    },
    size: {
      emoji: '📏', title: 'Window size', term: 'Small, medium and large windows',
      what: 'Models come with different window sizes, and an app can choose to use less than the full window. A bigger window remembers further back in the conversation and can hold whole documents. A smaller one forgets sooner, but each call is cheaper and faster. There is no free lunch: which is best depends on the job.',
      analogy: 'Change the window size and the desk\'s dashed room grows or shrinks. In the small window, even your name falls off after two turns.',
      example: 'after the whole party chat:\n  small   60 tokens:   remembers the last 2 messages\n  medium 120 tokens:   remembers the last 6\n  large  260 tokens:   remembers almost all of it',
      tryIt: 'Pick the small window and play a chat: see how soon things fall off.',
      act: { a: 'window', w: 'small', label: '📏 Play a chat in a small window' },
    },
    cost: {
      emoji: '🪙', title: 'Cost and speed', term: 'You pay for every token, every time',
      what: 'Models are usually paid for by the token, and every token has to be read before the answer can start. Because the app resends the conversation, a long chat is paid for again and again: the hundredth message carries the ninety-nine before it. A full window makes every reply cost more and start later.',
      analogy: 'The board shows each call\'s tokens, its price in coins and how long it takes to read. In a large window the bars, the price and the waiting time all grow.',
      example: 'large window, the whole chat:\n  call 1:   31 tokens   🪙 0.31   ⏱️ 0.5 s\n  call 5:  162 tokens   🪙 1.62   ⏱️ 1.3 s\n  call 9:  252 tokens   🪙 2.52   ⏱️ 1.8 s\n  the chat so far:      🪙 14 and counting',
      tryIt: 'Play a chat in a large window and watch the price per call on the board.',
      act: { a: 'big', label: '📏 Play a chat in a large window' },
    },
    summary: {
      emoji: '📝', title: 'Summarising', term: 'Squeezing older messages into a note',
      what: 'Instead of letting old messages fall off, the app can ask a model to summarise them: many messages become one short note that keeps the main points. The note goes on the desk in their place. The chat can then go on much longer without losing what mattered, for far fewer tokens.',
      analogy: 'Press "Summarise": the older cards fly to the yellow pad and come back as one short note. See how few tokens it takes.',
      example: 'before: 10 messages, 155 tokens\n  "Hi! My name is Sam." …\n  "I am allergic to nuts…" …\n\nafter:  1 note, 31 tokens\n  "Earlier: planning a class party on\n   Saturday. The user is Sam. Allergic\n   to nuts. Favourite colour green."',
      tryIt: 'Summarise the older messages and compare the tokens before and after.',
      act: { a: 'summarise', label: '📝 Summarise the older messages' },
    },
    lossy: {
      emoji: '✂️', title: 'Summaries lose detail', term: 'A summary is not the original',
      what: 'A summary keeps the gist and drops details, and nobody can be sure in advance which details will matter later. An exact date, a number or the precise words of a request can turn into "soon", "some" or "something like". Once the original messages are gone from the desk, the model can only answer from the note.',
      analogy: 'You said the project is due "on Friday at 5 pm". The summary says only "Has a project due soon". Ask about it now.',
      example: 'original:  "My science project is due on\n            Friday at 5 pm."\nsummary:   "Has a project due soon."\n\n"When is my project due?"\n→ "Soon, I think, but I do not know\n   the exact day."',
      tryIt: 'Summarise after the deadline is mentioned, then ask when the project is due.',
      act: { a: 'vague', label: '✂️ Summarise, then ask about the deadline' },
    },
    middle: {
      emoji: '👀', title: 'Lost in the middle', term: 'A big window is not read evenly',
      what: 'Models tend to pay most attention to the start and the end of what they read. In a long text, something in the middle is more likely to be overlooked, even though it is right there in the window. So a bigger window is not a guarantee: putting what matters at the start or near the end helps.',
      analogy: 'In a large window with a long chat, the deadline card sits in the middle of the desk. The robot reads past it.',
      example: 'a long desk of 15 cards:\n  [start] …… [deadline card] …… [end]\n     ✔ read well    👀 overlooked     ✔ read well\n\n"When is my project due?"\n→ "I do not know about a project."',
      tryIt: 'Play a long chat in a large window and ask about the deadline.',
      act: { a: 'middle', label: '👀 Try it in a large window' },
    },
    engineering: {
      emoji: '🧩', title: 'Choosing what goes on the desk', term: 'Context engineering',
      what: 'Every call, someone has to decide what goes on the desk: which instructions, how much history, a summary or not, which documents and memories. People who build assistants spend a lot of effort on these choices, often called context engineering. A model with a well-chosen desk answers better than a cleverer model with a messy one.',
      analogy: 'Everything in this room is one of these choices: pinning, the window size, summarising, and (in Advanced) the memory drawer.',
      example: 'what goes on the desk for one reply:\n  📌 instructions      always, pinned\n  📝 summary note      if the chat is long\n  🗄️ matching memories  if any\n  📄 documents         (the Lookup Library)\n  💬 newest messages   as many as fit',
      tryIt: 'Try the same question with different settings: pinned or not, small or large, summarised or not.',
    },

    // ---------------------------------------------------------------- advanced
    memory: {
      emoji: '🗄️', title: 'Long-term memory', term: 'Memory that outlives the chat',
      what: 'Everything so far forgets at the end of a chat. Some assistants also keep a long-term memory: a store of short facts about you that the app saves and brings back in later chats. The model still remembers nothing itself; the app looks up the store and puts the matching facts on the desk, like any other card.',
      analogy: 'The green filing cabinet is the memory drawer. Start a new chat: the desk and the basket are empty, but the drawer keeps its cards.',
      example: 'chat 1:  "My name is Sam."  → saved: "User\'s name is Sam."\n\nchat 2 (a new chat, an empty desk):\n  "What is my name?"\n  the app fetches the matching memory\n  → "Your name is Sam."',
      tryIt: 'Save your name, start a new chat and ask what your name is.',
      act: { a: 'recall', label: '🗄️ Save, then ask in a new chat' },
    },
    save: {
      emoji: '📥', title: 'Saving a memory', term: 'Writing a fact to the store',
      what: 'A memory is saved as a short, standalone sentence, so it still makes sense months later, outside the conversation it came from. "So no nuts please" becomes "User is allergic to nuts." Some apps save when you ask them to ("remember that…"); others let the model decide what is worth saving.',
      analogy: 'Press a save button and a card flies from the phone into the drawer, rewritten as a short sentence.',
      example: 'said in the chat:\n  "About twenty kids. Oh, and I am allergic\n   to nuts, so no nuts please."\nsaved:\n  "User is allergic to nuts."   (8 tokens)',
      tryIt: 'Save the nut allergy to the memory drawer.',
      act: { a: 'save', f: 'allergy', label: '📥 Save the allergy' },
    },
    retrieve: {
      emoji: '🔎', title: 'Fetching memories by matching', term: 'Retrieval',
      what: 'An assistant might have hundreds of memories, far too many for the desk. So for each question, the app fetches only the memories that match it, by meaning rather than exact words: a question about walnuts finds the nut allergy. (The Meaning Map shows how meanings can be matched.) Memories that do not match stay in the drawer.',
      analogy: 'In a new chat, ask about walnuts: the allergy card is fetched onto the desk. Ask about balloons: no colour was saved, so nothing comes, and it guesses.',
      example: 'drawer: name, allergy\n\n"Can I put walnuts on the cake?"\n  matches → "User is allergic to nuts."\n"Which colour should the balloons be?"\n  no match → it guesses: "red?"',
      tryIt: 'Save the allergy, start a new chat and ask about walnuts and then balloons.',
      act: { a: 'retrieve', label: '🔎 Try fetching by matching' },
    },
    choose: {
      emoji: '🤖', title: 'Choosing what to remember', term: 'Not everything is worth keeping',
      what: 'Saving every message would fill the store with small talk and outdated details. A good memory keeps lasting facts (a name, an allergy, a preference) and skips the rest (what music to play tonight). Memories can also go out of date: a deadline that has passed should be updated or forgotten.',
      analogy: 'Press "Let the app pick": it reads the chat, keeps the four lasting facts and skips the small talk.',
      example: 'worth keeping:\n  ✔ name: Sam   ✔ allergic to nuts\n  ✔ favourite colour: green\nnot worth keeping:\n  ✘ "Should we play games or watch a film?"\n  ✘ "Two hours is plenty."',
      tryIt: 'Let the app pick what to save from the chat.',
      act: { a: 'pick', label: '🤖 Let the app pick' },
    },
    privacy: {
      emoji: '🔐', title: 'Seeing and deleting memories', term: 'Your memories, your control',
      what: 'Long-term memory is personal data, so you should be able to see what was saved and delete it. A deleted memory is gone from every later chat. Good assistants show you when they save something, let you switch memory off, and never keep things you asked them to forget. Think twice before telling any assistant something you would not want stored.',
      analogy: 'The panel lists every memory with a delete button. Delete your name, start a new chat and ask again.',
      example: 'drawer: "User\'s name is Sam."\n  🗑️ delete\n\nnew chat: "What is my name?"\n→ "Sorry, I do not know your name."',
      tryIt: 'Watch a memory work, get deleted, and then be gone in the next chat.',
      act: { a: 'privacy', label: '🔐 Save, use, then delete' },
    },
    compact: {
      emoji: '🗜️', title: 'Compaction', term: 'Summarising automatically when the desk is full',
      what: 'Long-running assistants and agents cannot ask you when to summarise. Instead, when the window is nearly full, the app automatically folds the oldest part of the conversation into a summary and carries on. This is called compaction. Nothing falls off without a trace, though details still blur, as with any summary.',
      analogy: 'Turn on compaction and play the chat: instead of falling into the wastebasket, the old cards fly to the summary pad.',
      example: 'desk nearly full\n→ the oldest 10 messages become one note\n→ the chat goes on with room to spare\n\n"What is my name?" → "Your name is Sam." 📝',
      tryIt: 'Play a chat with compaction on, then ask about your name.',
      act: { a: 'compact', label: '🗜️ Play with compaction on' },
    },
    cache: {
      emoji: '💾', title: 'Prompt caching', term: 'Reusing the start of the desk',
      what: 'Most of each call repeats the call before it. Many model services can cache the start of the text: if a call begins exactly like the last one, that part is not processed again, so it costs much less and the answer starts sooner. Caching only works for an unchanged start. Once the oldest message falls off, the start has changed, and only the pinned instructions still match.',
      analogy: 'The green part of each bar on the board is cached. While nothing falls off, most of the desk is the same as last time. Once cards start falling off, only the pinned card stays green.',
      example: 'call 3:  [📌][m1][m2][m3][m4][m5]\ncall 4:  [📌][m1][m2][m3][m4][m5][m6][m7]\n          ─── same as before: cached ───\n\nafter m1 falls off:\ncall 6:  [📌][m3][m4]…   only 📌 is cached',
      tryIt: 'Play a chat and watch the green, cached part of each bar.',
      act: { a: 'cache', label: '💾 Watch the cache' },
    },
  },

  levels: {
    basic: {
      blurb: 'Why a model forgets: the app resends the chat, tokens, the context window, the oldest cards falling off, and guessing.',
      badge: 'Desk Clerk',
      lesson: [
        { card: 'overview', ...READER, say: 'This robot is the model. It remembers nothing at all: it reads only the cards on the desk, answers, and forgets.' },
        { card: 'resend', ...PHONE, say: 'The chat app keeps the whole conversation. For every reply, it copies the chat onto the desk again.' },
        { card: 'tokens', ...BOARD, say: 'Everything is counted in tokens: little pieces of words. Each call\'s tokens go on this board.' },
        { card: 'window', ...DESK, say: 'The desk is the context window. It has room for only so many tokens.' },
        { card: 'falloff', ...BIN, say: 'When it is full, the oldest cards slide off into the wastebasket. The phone still has them, but they are not sent.' },
        { card: 'guessing', ...READER, say: 'And whatever fell off, the robot simply does not know. Sometimes it even guesses, wrongly.' },
        { card: 'blank', ...PHONE, say: 'If the app sent only the newest message, it would not even know your name. The memory is the app\'s doing.' },
      ],
      challenges: [
        { id: 'send', title: 'Send a message', hint: 'Press "Send the next message" in the Control Room.', check: (s) => s.sent >= 1 },
        { id: 'recall', title: 'Get a right answer from the desk', hint: 'Send the first message, then ask "What is my name?".', check: (s) => s.right >= 1 },
        { id: 'full', title: 'Fill the desk until a card falls off', hint: 'Keep sending messages, or play the rest of the chat.', check: (s) => s.falloffs >= 1 },
        { id: 'forgot', title: 'Ask about something that fell off', hint: 'Play the whole chat, then ask about walnuts or your name.', check: (s) => s.forgotten >= 1 },
        { id: 'blank', title: 'Ask something without resending', hint: 'Switch "Resend the chat" off, then ask about something you said.', check: (s) => s.blank >= 1 },
      ],
    },
    intermediate: {
      blurb: 'The pinned system prompt, window sizes, cost and speed, summaries and what they lose, lost in the middle, and choosing what goes on the desk.',
      badge: 'Desk Keeper',
      check: { from: ['basic'], count: 5, pass: 4 },
      lesson: [
        { card: 'system', ...DESK, say: 'The yellow card is the app\'s own instructions, the system prompt. It is pinned, so it never falls off.' },
        { card: 'size', ...DESK, say: 'The window can be small, medium or large. Bigger remembers more; smaller is cheaper and faster.' },
        { card: 'cost', ...BOARD, say: 'Every token costs and takes time to read, and the chat is resent every time. Long chats get expensive.' },
        { card: 'summary', ...PAD, say: 'Instead of letting old cards fall off, the app can squeeze them into one short summary note.' },
        { card: 'lossy', ...PAD, say: 'But a summary keeps the gist and loses details, like the exact time of a deadline.' },
        { card: 'middle', ...DESK, say: 'And in a long desk, cards in the middle are easier to overlook than ones at the start or the end.' },
        { card: 'engineering', ...WIDE, say: 'So every call, the app chooses what goes on the desk. Choosing well matters as much as the model.' },
      ],
      challenges: [
        { id: 'sizes', title: 'Make a call with each window size', hint: 'Pick small, medium and large in turn, and send a message with each.', check: (s) => s.sizes >= 3 },
        { id: 'unpinned', title: 'See the instructions fall off', hint: 'Unpin the instructions, play the chat and ask a question: no 🎉.', check: (s) => s.lostRules >= 1 },
        { id: 'summary', title: 'Summarise the older messages', hint: 'Send a few messages, then press "Summarise the older messages".', check: (s) => s.summaries >= 1 },
        { id: 'vague', title: 'See a summary lose a detail', hint: 'Summarise after the deadline is mentioned, then ask when the project is due.', check: (s) => s.vague >= 1 },
        { id: 'middle', title: 'See a fact get lost in the middle', hint: 'In a large window, play the whole chat, then ask about the deadline.', check: (s) => s.middle >= 1 },
        { id: 'big', title: 'Send a call of 200 tokens or more', hint: 'Pick the large window and play the whole chat.', check: (s) => s.bigCalls >= 1 },
      ],
    },
    advanced: {
      blurb: 'Long-term memory: saving, fetching by matching, choosing what to keep, seeing and deleting memories, compaction and prompt caching.',
      badge: 'Memory Keeper',
      check: { from: ['basic', 'intermediate'], count: 6, pass: 5 },
      lesson: [
        { card: 'memory', ...CAB, say: 'This filing cabinet is long-term memory. Its cards survive the end of a chat.' },
        { card: 'save', ...CAB, say: 'A memory is saved as a short sentence that makes sense on its own, months later.' },
        { card: 'retrieve', ...DESK, say: 'For each question, the app fetches only the memories that match it, and puts them on the desk.' },
        { card: 'choose', ...CAB, say: 'Not everything is worth keeping. Lasting facts, yes; small talk, no.' },
        { card: 'privacy', ...CAB, say: 'Memories are personal. You should be able to see them, and delete them for good.' },
        { card: 'compact', ...PAD, say: 'When the desk fills up, the app can summarise by itself and carry on. That is compaction.' },
        { card: 'cache', ...BOARD, say: 'And when a call starts just like the last one, that part can be cached: cheaper and faster.' },
      ],
      challenges: [
        { id: 'save', title: 'Save 2 facts to the memory drawer', hint: 'Play some of the chat, then press two of the save buttons.', check: (s) => s.saved >= 2 },
        { id: 'frommemory', title: 'Get an answer from the memory drawer', hint: 'Save a fact, start a new chat and ask about it.', check: (s) => s.fromMemory >= 1 },
        { id: 'pick', title: 'Let the app pick what to save', hint: 'Press "Let the app pick what to save".', check: (s) => s.picks >= 1 },
        { id: 'delete', title: 'Delete a memory', hint: 'Press a "Delete" button under the memory drawer.', check: (s) => s.deletes >= 1 },
        { id: 'compact', title: 'See compaction happen', hint: 'Turn compaction on and play the whole chat.', check: (s) => s.compactions >= 1 },
        { id: 'cache', title: 'Make a call that is at least half cached', hint: 'Send a few messages in a row and watch the green part of the bars.', check: (s) => s.cachedHalf >= 1 },
      ],
    },
  },

  // question pools: the level quiz draws 6 from its own level; entry checks draw from the levels below.
  // The right answer is always written first: the quiz shuffles the options.
  quiz: {
    basic: [
      { q: 'What does a chat model remember between two replies by itself?', options: ['Nothing: each reply starts fresh', 'Everything you ever said', 'Only your name', 'The last hour'], answer: 0, why: 'The model keeps nothing; the app resends what it needs.' },
      { q: 'Why does a chat feel like a conversation, then?', options: ['The app resends the conversation with every message', 'The model saves each chat inside its knobs as you talk', 'Your keyboard remembers it', 'It reads your screen'], answer: 0, why: 'Every call carries the chat so far.' },
      { q: 'What is a token?', options: ['A small piece of text, such as a short word or a punctuation mark', 'A password', 'A whole page', 'A coin you insert'], answer: 0, why: 'Models read and count text in tokens.' },
      { q: 'What is the context window?', options: ['How many tokens the model can read for one reply', 'The chat app\'s window on screen', 'The time it takes to answer', 'A list of facts about you that the app saved from earlier chats'], answer: 0, why: 'Everything for one reply has to fit in it.' },
      { q: 'When the chat no longer fits, what does the simplest app do?', options: ['Leaves out the oldest messages', 'Leaves out the newest message', 'Refuses to answer', 'Makes the window bigger by itself'], answer: 0, why: 'The newest stay; the oldest fall off.' },
      { q: 'A fact you said early on fell off the desk. What may the model do when asked about it?', options: ['Say it does not know, or guess wrongly', 'Look it up in its own memory', 'Ask the app for it', 'Always answer correctly'], answer: 0, why: 'As far as it can tell, the fact was never said.' },
      { q: 'If the app sent only your newest message, what would the model know about earlier messages?', options: ['Nothing', 'Everything', 'Only the first one', 'Only the facts'], answer: 0, why: 'A model is stateless: each call stands alone.' },
      { q: 'Message number ten is sent. What else goes with it, normally?', options: ['The instructions and messages one to nine', 'Nothing else', 'Only message nine and the model\'s reply to it, nothing earlier', 'A summary of the internet'], answer: 0, why: 'The app resends the history every time.' },
      { q: 'On the Memory Desk, why is each card a different width?', options: ['It is as wide as its tokens', 'Longer cards are more important', 'At random', 'Its width shows when it was sent'], answer: 0, why: 'Room on the desk is measured in tokens.' },
      { q: 'Who keeps the whole chat, even the parts no longer sent?', options: ['The chat app', 'The model', 'The context window', 'Nobody'], answer: 0, why: 'The app keeps it; the model only sees what is sent.' },
      { q: 'Why does each reply in a long chat cost a bit more than the one before?', options: ['More of the chat is resent each time', 'The model gets tired', 'Prices go up every minute', 'It does not: every reply costs the same'], answer: 0, why: 'More tokens are sent until the window is full.' },
      { q: 'Which is roughly one token?', options: ['A short common word like "cake"', 'A whole sentence', 'A paragraph', 'A page of a book'], answer: 0, why: 'Short words are usually one token; long ones two or three.' },
    ],
    intermediate: [
      { q: 'What is the system prompt?', options: ['The app\'s own instructions, put on the desk before the chat', 'The first thing you type', 'An error message', 'The model\'s name'], answer: 0, why: 'It tells the model who to be and how to answer.' },
      { q: 'Why should the system prompt be pinned?', options: ['So it never falls off with the oldest messages', 'So that you can always scroll up and read it in the chat window', 'So it costs nothing', 'So the model learns it forever'], answer: 0, why: 'Unpinned, it is just the oldest card, first to go.' },
      { q: 'What does a bigger context window give you?', options: ['It remembers further back, but costs more and is slower', 'Free answers', 'A smarter model that makes far fewer mistakes on every task', 'Nothing at all'], answer: 0, why: 'More tokens per call: more memory, more cost and time.' },
      { q: 'What does summarising do?', options: ['Turns many older messages into one short note', 'Deletes the whole chat', 'Rewrites every message in more detail so nothing can be lost', 'Translates the chat'], answer: 0, why: 'The note keeps the main points in far fewer tokens.' },
      { q: 'What is the catch with summaries?', options: ['Details can be lost, like an exact date', 'They are always longer', 'The model cannot read a summary, only the original messages', 'They cost more than the chat'], answer: 0, why: '"Friday at 5 pm" can become "soon".' },
      { q: 'What does "lost in the middle" mean?', options: ['Things in the middle of a long text are more easily overlooked', 'The chat app lost a message', 'The middle letters of long words are cut off to save tokens', 'The middle of a word is cut off'], answer: 0, why: 'The start and the end get the most attention.' },
      { q: 'How are models usually paid for?', options: ['By the token, for everything sent and written', 'A single payment that covers unlimited use from then on', 'By the minute of chatting', 'By the number of questions only'], answer: 0, why: 'And resending the chat means paying for it again.' },
      { q: 'Why does a full window make a reply start later?', options: ['All those tokens must be read first', 'The model takes a break', 'The app deliberately waits longer so the answer seems careful', 'It does not make a difference'], answer: 0, why: 'More to read means a longer wait before the answer starts.' },
      { q: 'What is context engineering?', options: ['Choosing carefully what goes on the desk for each call', 'Building bigger computers so that the model can run faster', 'Training a new model', 'Fixing the chat app\'s colours'], answer: 0, why: 'Instructions, history, summaries, documents and memories.' },
      { q: 'With the instructions unpinned and a full desk, what may happen?', options: ['The assistant quietly stops following them', 'It follows them even more strictly than it did before', 'The chat ends', 'The window grows'], answer: 0, why: 'They fell off; the model never sees them.' },
      { q: 'To make an important fact less likely to be overlooked in a long text, put it…', options: ['At the start or near the end', 'Exactly in the middle', 'Nowhere: say it once early on', 'In a different language'], answer: 0, why: 'The start and the end are read best.' },
      { q: 'A small window is a good choice when…', options: ['Short tasks need quick, cheap answers', 'You need to read a whole book', 'The chat is very long', 'Never'], answer: 0, why: 'It forgets sooner, but each call is cheaper and faster.' },
    ],
    advanced: [
      { q: 'What is long-term memory in a chat assistant?', options: ['A store of short facts the app saves and brings back in later chats', 'The model remembering everything forever', 'A bigger context window that holds every old chat in full', 'The chat app\'s history page'], answer: 0, why: 'The model still remembers nothing itself.' },
      { q: 'How does a saved memory reach the model in a new chat?', options: ['The app fetches it and puts it on the desk', 'The model looks in the drawer itself', 'It was trained into the model\'s weights overnight after the chat', 'It never does'], answer: 0, why: 'A memory is just another card on the desk.' },
      { q: 'Why is a memory saved as a short standalone sentence?', options: ['So it still makes sense outside the chat it came from', 'Because longer memories are not allowed to be stored by law', 'To confuse the model', 'So it looks nice'], answer: 0, why: '"So no nuts please" becomes "User is allergic to nuts."' },
      { q: 'With hundreds of memories, which go on the desk?', options: ['Only those that match the question', 'All of them, every time', 'The newest ten', 'None'], answer: 0, why: 'They would not fit, and most would not help.' },
      { q: 'How are memories matched to a question?', options: ['By meaning, so "walnuts" finds the nut allergy', 'Only by exact spelling, so the question must use the same words', 'At random', 'By the date they were saved'], answer: 0, why: 'Matching by meaning finds what is relevant.' },
      { q: 'Which is worth keeping as a long-term memory?', options: ['"User is allergic to nuts."', '"User asked about music tonight."', '"User said nice."', '"User typed a question mark."'], answer: 0, why: 'Lasting facts, not small talk.' },
      { q: 'You delete a memory. What happens in later chats?', options: ['It is gone: the app can no longer fetch it', 'It is hidden for a day and then comes back in the next new chat', 'Only the model still has it', 'Nothing changes'], answer: 0, why: 'Seeing and deleting memories is your control over them.' },
      { q: 'What is compaction?', options: ['Summarising automatically when the window is nearly full', 'Making the font smaller', 'Deleting all memories', 'Compressing pictures'], answer: 0, why: 'The chat can go on without letting cards fall off.' },
      { q: 'What does prompt caching reuse?', options: ['The start of the text, when it is the same as the last call', 'The model\'s previous answers', 'The finished answers to earlier questions, sent again unchanged', 'Random parts of the chat'], answer: 0, why: 'An unchanged start is not processed again.' },
      { q: 'Why does caching help less once old messages start falling off?', options: ['The start of the desk changes, so it no longer matches', 'The cache gets full of crumbs', 'Caching only works while the context window is still completely empty', 'It helps more'], answer: 0, why: 'Only the pinned instructions still match.' },
      { q: 'What is a good habit with assistants that have memory?', options: ['Check what they saved, and avoid sharing what you would not want stored', 'Tell it every private detail so that it never has to ask you again', 'Never use them', 'Turn the window off'], answer: 0, why: 'Memory is personal data.' },
      { q: 'What can go wrong with an old memory?', options: ['It can go out of date, like a deadline that has passed', 'It gets heavier', 'It slowly changes into another language the longer it is kept', 'Nothing can go wrong'], answer: 0, why: 'Memories need updating or forgetting.' },
    ],
  },
};
