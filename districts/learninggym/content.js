// Everything you read in the Learning Gym: concept cards, the three levels (lesson stops with what the guide says,
// challenges, entry checks), and the question pools. Plain data, so it is easy to review and correct.
// Positions are in the district's own coordinates (x right, z towards the entrance, y up; the centre is 0,0).
// A card's `act` is a Control Room action the card's "Try it" button runs.
//
// The goal of this city is a working feel for how a model learns from examples, not the maths: no formulas, no GPUs,
// no research history. The lab's model is real but tiny (see trainer.js): it learns to tell sweet fruit from sour by
// their size and colour, and the cards say where training a large language model is the same and where it differs.
// Product and company names are left out on purpose.

const FIELD = { pos: [0, 5.6, 5.5], look: [0, 6, -8] };
const DESK = { pos: [0, 3.6, 9.5], look: [0, 1.4, 3.5] };
const DOCK = { pos: [-6.5, 3.6, 4.5], look: [-11.5, 1.4, -3] };
const BOARD = { pos: [6.5, 4, 1.5], look: [12.5, 3.4, -6] };
const WIDE = { pos: [0, 7.5, 11.5], look: [0, 4, -6] };

export const content = {
  name: 'Learning Gym',
  greeting: 'Hi, I\'m {guide}! Welcome to the Learning Gym, where you can watch a model learn from examples. Press E on me to pick your level.',

  cards: {
    // ---------------------------------------------------------------- basic
    overview: {
      emoji: '🏋️', title: 'Training a model', term: 'Learning from examples instead of rules',
      what: 'Nobody writes the rules inside an AI model by hand. Instead it is shown examples with the right answers, and it adjusts itself until its answers match. This is training. Afterwards the model can answer for new examples it has never seen. Every AI model you use, from a photo sorter to a chat assistant, was made this way: the same loop of guessing, checking and adjusting, run a very large number of times.',
      analogy: 'The gym\'s model learns to tell sweet fruit from sour. Nobody tells it the rule; it only sees fruit, their size and colour, and whether a taster found them sweet.',
      example: 'a rule written by hand:\n  if colour > 0.6: "sweet"   ← someone had to know this\n\ntraining instead:\n  show 28 tasted fruit, with the answers\n  the model adjusts its knobs until it gets them right\n  then ask it about a fruit nobody has tasted',
      tryIt: 'Press "Train fast" and watch the fence on the field find its place.',
      act: { a: 'fast', label: '⏩ Train fast' },
    },
    examples: {
      emoji: '🍎', title: 'Examples and labels', term: 'Training data',
      what: 'Each training example has inputs (what the model gets to see) and a label (the right answer). Here the inputs are a fruit\'s size and colour, and the label is "sweet" or "sour", written down by someone who tasted it. The model learns only from these pairs, so it can only be as good as its examples: they have to be many, varied and correctly labelled.',
      analogy: 'The basket by the field holds the practice fruit. Each one is a dot on the field: across for its size, up for its colour, red if it was sweet and green if it was sour.',
      example: 'size  colour  label\n0.21  0.85    sweet 😋\n0.30  0.20    sour  😖\n0.80  0.35    sweet 😋\n0.55  0.40    sour  😖\n…  28 fruit in the practice basket',
      tryIt: 'Train on one fruit and watch it fly from the basket to its spot on the field.',
      act: { a: 'step', label: '▶ Train on one fruit' },
    },
    guess: {
      emoji: '🤔', title: 'The model guesses', term: 'A prediction, with how sure it is',
      what: 'For every example, the model first makes a guess with its current settings. It does not just say "sweet" or "sour": it gives a chance, such as "sweet, 80% sure". At the start its settings are random, so its guesses are no better than a coin toss. The coloured areas on the field show what it would guess for every possible fruit, and the fence is where it is exactly 50% sure.',
      analogy: 'The pink area of the field is where the model would say "sweet" and the green area "sour". The deeper the colour, the surer it is. The line between them is its fence.',
      example: 'fruit:  size 0.30, colour 0.80\nmodel:  "sweet: 64%"\n\nbefore training: guesses are random\nafter training:  "sweet: 98%"',
      tryIt: 'Press "Reset the brain" to give it random knobs, then look at the field: its fence is in a random place.',
      act: { a: 'reset', label: '🎲 Reset the brain' },
    },
    loss: {
      emoji: '📏', title: 'Counting mistakes', term: 'The loss',
      what: 'After each guess the answer is checked against the label, and the mistake is measured as a number called the loss. Right and sure gives a loss near zero; wrong and sure gives a big loss; unsure gives something in between. The point of training is to make the average loss over all the examples as small as possible.',
      analogy: 'The lamp by the field shows green ✔ or red ✘ after every guess, with how big the mistake was. The board on the right keeps a chart of the mistakes over time.',
      example: 'label sweet, guess "sweet 95%"  → mistake 0.05  (tiny)\nlabel sweet, guess "sweet 50%"  → mistake 0.69\nlabel sweet, guess "sweet 5%"   → mistake 3.00  (huge)',
      tryIt: 'Train one round and watch the lamp and the mistakes chart.',
      act: { a: 'round', label: '🔁 Train one round' },
    },
    adjust: {
      emoji: '🎛️', title: 'Adjusting the knobs', term: 'Weights and gradient descent',
      what: 'The model\'s settings are numbers called weights (or parameters). After each mistake, every weight is nudged a little in the direction that would have made that mistake smaller. Nothing is decided all at once: thousands of small nudges add up. This way of learning, by always stepping a little "downhill" on the mistakes, is called gradient descent.',
      analogy: 'The desk in front holds the model\'s knobs. Watch them turn a little after every fruit, and the fence on the field move with them.',
      example: 'knob      before   after one fruit\nstart     -0.20    -0.26\nsize      +0.35    +0.31\ncolour    +0.10    +0.42\n\n(each knob moves by: how wrong × how much that knob mattered × the learning rate)',
      tryIt: 'Train on one fruit and watch the knobs turn.',
      act: { a: 'step', label: '▶ Train on one fruit' },
    },
    epochs: {
      emoji: '🔁', title: 'Rounds', term: 'Epochs',
      what: 'One pass through all the training examples is called an epoch. A single pass is rarely enough, so training goes round many times, in a new order each time. Each round the mistakes usually get smaller, quickly at first and then more slowly.',
      analogy: 'One round means every fruit in the basket gets one turn. The counter on the board says which round it is on.',
      example: 'round 1:  57% right   average mistake 0.62\nround 2:  86% right   average mistake 0.41\nround 5:  96% right   average mistake 0.22\nround 20: 100% right  average mistake 0.08',
      tryIt: 'Train one round, then another, and compare the scores.',
      act: { a: 'round', label: '🔁 Train one round' },
    },
    curve: {
      emoji: '📉', title: 'The learning curve', term: 'Loss over time',
      what: 'A chart of the loss as training goes on is called a learning curve. A healthy curve drops steeply at first and then levels off. People who train models watch these curves all the time: a curve that will not go down, or that jumps about, tells them something is wrong.',
      analogy: 'The board on the right draws the curve: the blue line is the mistakes on the practice fruit.',
      example: 'mistake\n 0.7 |█\n 0.5 | █\n 0.3 |  ██\n 0.1 |    ████████████\n     +------------------ rounds',
      tryIt: 'Reset the brain, then press "Train fast" and watch the curve fall.',
      act: { a: 'fast', label: '⏩ Train fast' },
    },

    // ---------------------------------------------------------------- intermediate
    rate: {
      emoji: '🚀', title: 'Learning rate', term: 'How big each nudge is',
      what: 'The learning rate decides how far the knobs move after each mistake. Too small, and training crawls: it needs far more rounds. Too big, and every nudge overshoots: the model swings back and forth and its mistakes jump up instead of down. Choosing it well is one of the main jobs when training a model, and big models are often trained with a rate that starts larger and is lowered over time.',
      analogy: 'The lever on the left: 🐢 tiny, 🙂 good, or 🚀 huge. At 🚀 watch the fence leap about and the curve bounce.',
      example: 'learning rate 0.03  → round 3: 86% right (slow)\nlearning rate 0.5   → round 3: 100% right\nlearning rate 15    → mistakes jump up and down',
      tryIt: 'Pull the lever to 🚀 huge and train a round.',
      act: { a: 'huge', label: '🚀 Huge rate, one round' },
    },
    exam: {
      emoji: '📝', title: 'Practice and exam', term: 'Training and test data',
      what: 'A model is never judged on the examples it trained on, just as a pupil should not be marked on questions they have already seen the answers to. Some examples are kept back and never used for training: the test set. The score on those shows how well the model will do on new data. A model that is great in practice but poor in the exam has not really learned the rule.',
      analogy: 'The locked box holds the exam fruit. The model never trains on them. Show them on the field as squares, and the board scores practice and exam separately.',
      example: 'all tasted fruit\n├── practice (training set):  28 fruit, used to learn\n└── exam (test set):           40 fruit, only for marking\n\npractice 100%, exam 98%  → it learned the rule',
      tryIt: 'Show the exam fruit, then train fast and compare the two scores.',
      act: { a: 'exam', label: '📝 Show the exam fruit' },
    },
    generalize: {
      emoji: '🌍', title: 'Working on new things', term: 'Generalisation',
      what: 'What a model is for is answering for things it never saw in training. That is called generalising. It works when the training examples covered the kinds of things it will meet later, and when the model learned the general pattern rather than the individual examples.',
      analogy: 'Press "A new fruit" and a fruit nobody has tasted appears on the field. The model says sweet or sour from where it lands, without learning anything from it.',
      example: 'new fruit:  size 0.62, colour 0.31\nmodel:      "sweet, 77%"\n(no knob moves: this is using the model, not training it)',
      tryIt: 'Train it first, then ask it about a few new fruit.',
      act: { a: 'newfruit', label: '🍑 A new fruit' },
    },
    batch: {
      emoji: '🧺', title: 'Batches', term: 'Learning from many examples at once',
      what: 'Instead of nudging the knobs after every single example, training can look at a batch of examples, average their nudges, and move the knobs once. Averaging makes each step steadier, and computers are fast at handling a batch all together. Big models train on batches of millions of tokens at a time.',
      analogy: 'Switch from "one fruit at a time" to "whole basket": each round becomes one careful nudge instead of 28 small jumpy ones.',
      example: 'one at a time:  28 nudges per round, each from one fruit\nwhole basket:   1 nudge per round, the average of all 28\n\nreal training: batches somewhere in between,\nfrom a few dozen to millions of examples',
      tryIt: 'Turn on "whole basket" and train a few rounds: the knobs move smoothly.',
      act: { a: 'batch', label: '🧺 Whole basket at once' },
    },
    features: {
      emoji: '👀', title: 'What the model can see', term: 'Inputs (features)',
      what: 'A model can only learn from the information it is given. If what decides the answer is missing from its inputs, no amount of training will fix that. Choosing and preparing inputs used to be a big part of building models; large modern models take in raw text, sound or pixels and find their own useful features.',
      analogy: 'Hide the colour, and the model sees only each fruit\'s size. Sweet and sour fruit of the same size look identical to it, so it gets stuck at about 70%.',
      example: 'sees size and colour:  100% right\nsees only size:         ~70% right, however long it trains',
      tryIt: 'Hide the colour, reset, and train fast.',
      act: { a: 'blind', label: '🙈 Hide the colour' },
    },
    random: {
      emoji: '🎲', title: 'A random start', term: 'Initialisation',
      what: 'Training starts with the knobs set to small random numbers. From different random starts the model takes a different path and can end up in a slightly different place, though a well-set-up training run gets to a similar score each time. Big training runs are expensive, so teams test their settings on small runs first.',
      analogy: 'Press "Reset the brain" a few times: each time the fence starts somewhere new, but training brings it back to about the same place.',
      example: 'run 1:  start at random → 100% after 3 rounds\nrun 2:  start at random → 100% after 5 rounds\nrun 3:  start at random →  96% after 3 rounds',
      tryIt: 'Reset the brain and train fast. Then do it again.',
      act: { a: 'reset', label: '🎲 Reset the brain' },
    },
    scale: {
      emoji: '🏭', title: 'Training a big model', term: 'Same loop, enormous scale',
      what: 'A large language model is trained with this same loop: guess, measure the mistake, nudge the weights. Its guess is the next token of real text, and its mistake is how unlikely it found the token that actually came next. The difference is size: billions of weights instead of 3, trillions of tokens instead of 28 fruit, and thousands of special chips running for weeks. That is why training a big model costs so much, while using one is comparatively cheap.',
      analogy: 'Picture this gym with billions of knobs on the desk and a basket the size of a library, running for months.',
      example: 'this gym             a large language model\n3 or 10 knobs        billions of weights\n28 fruit             trillions of tokens\nseconds              weeks, on thousands of chips\nsweet or sour?       which token comes next?',
      tryIt: 'Visit the Word Factory to see what a trained language model does with its weights.',
    },

    // ---------------------------------------------------------------- advanced
    overfit: {
      emoji: '🧷', title: 'Overfitting', term: 'Learning the examples, not the rule',
      what: 'A model with lots of freedom, trained for long on few examples, can learn every example by heart, including its mistakes and oddities. Its practice score reaches 100%, but its exam score falls, because it has learned the examples rather than the rule. This is overfitting, and it is the main thing to watch for when training.',
      analogy: 'The bendy model on a small basket with a few wrong labels: its fence twists round every single fruit, right or wrong. Practice: 100%. Exam: much worse.',
      example: 'bendy model, 14 fruit (3 wrongly labelled), 400 rounds\n  practice: 100%   (it even "learned" the wrong labels)\n  exam:     ~70%   (it did not learn the rule)',
      tryIt: 'Press "Make it overfit" and watch the fence twist.',
      act: { a: 'overfit', label: '🧷 Make it overfit' },
    },
    capacity: {
      emoji: '🧠', title: 'Model size', term: 'More weights, more freedom',
      what: 'More weights let a model learn more complicated patterns: a bendy fence instead of a straight one. That is why big models can do so much. But more freedom also makes overfitting easier, so a bigger model needs more examples to learn well. Large language models get away with their size because they train on so much text.',
      analogy: 'The straight model has 3 knobs, so its fence is a straight line. The bendy model has 10, so its fence can curve.',
      example: 'straight: 3 knobs  → fence is a straight line\nbendy:    10 knobs → fence can curve and loop\n\nthe hidden rule here has a bend, so a straight\nfence can never fit it perfectly',
      tryIt: 'Switch to the bendy model and train fast.',
      act: { a: 'bendy', label: '🧠 Bendy model' },
    },
    moredata: {
      emoji: '📦', title: 'More data', term: 'The best cure for overfitting',
      what: 'With many more examples, a model cannot learn them all by heart, so it is pushed to learn the real pattern instead. A few wrong labels also stop mattering much, because they are outvoted. More and better data is usually the surest way to a better model, which is why so much effort goes into collecting and cleaning it.',
      analogy: 'Swap the small basket for the big one, 90 fruit with the same share of wrong labels, and train the bendy model again: its fence smooths out and the exam score climbs.',
      example: 'bendy model, 14 fruit, a few wrong labels:\n  practice 100%, exam ~70%   (learned them by heart)\nbendy model, 90 fruit, same share wrong:\n  practice ~80%, exam ~90%   (the wrong ones are outvoted)\nbendy model, 90 fruit, all labels right:\n  practice 100%, exam 100%',
      tryIt: 'Press "More data" to swap in the big basket and train.',
      act: { a: 'moredata', label: '📦 More data' },
    },
    noise: {
      emoji: '🏷️', title: 'Wrong labels', term: 'Noisy data',
      what: 'Real training data has mistakes: a wrong label, a typo, a joke taken seriously. A model with enough examples mostly learns around them, but it cannot tell which ones are wrong, and a model trained too long will start learning them too. Cleaning data is a big part of training real models.',
      analogy: 'Turn on the tired taster: about one fruit in five gets the wrong label. Watch the practice score stall below 100% while the straight fence stays sensible.',
      example: 'about 1 label in 5 wrong, straight model:\n  practice: ~70%  (it will not learn the wrong labels)\n  exam:     ~80%  (it still mostly learned the rule)',
      tryIt: 'Turn on the wrong labels and train fast.',
      act: { a: 'noise', label: '🏷️ Wrong labels on' },
    },
    bias: {
      emoji: '⚖️', title: 'Lopsided data', term: 'Bias in the data',
      what: 'If the training examples leave out a whole kind of case, the model has nothing to learn it from, and it will be confidently wrong there. Real models pick up the gaps and slants of their data in the same way: a model trained mostly on one language, place or group of people works worse for the others.',
      analogy: 'The lopsided basket holds only small fruit. The model never learns that big fruit are sweet even when green, so it fails the exam on exactly those.',
      example: 'trained on small fruit only:\n  practice: 100%\n  exam:      78%  (wrong on big green fruit, which are sweet)',
      tryIt: 'Swap in the lopsided basket, reset and train fast. Then show the exam fruit.',
      act: { a: 'lopsided', label: '⚖️ Lopsided basket' },
    },
    early: {
      emoji: '⏱️', title: 'Stopping at the right time', term: 'Early stopping',
      what: 'While a model trains, people keep checking it on examples it does not train on. As long as that score improves, training goes on; when it starts getting worse, the model has begun to overfit, so training stops and the best version is kept. Strictly this check uses a separate validation set, so that the final exam stays a fair test.',
      analogy: 'Turn on early stopping and make it overfit again: the gym watches the exam score and stops, keeping the knobs from its best round.',
      example: 'round  practice  check\n  4      79%      95%   ← best: keep these knobs\n 40      79%      70%\n400     100%      65%   (overfitting)\n\nearly stopping: stop, go back to round 4',
      tryIt: 'Turn on early stopping, then press "Make it overfit".',
      act: { a: 'early', label: '⏱️ Early stopping on' },
    },
    llm: {
      emoji: '✍️', title: 'From the gym to a chat assistant', term: 'Pre-training, then fine-tuning',
      what: 'A chat assistant is trained in stages. Pre-training: the model guesses the next token of a huge amount of text, round after round, and learns language and a lot about the world. Fine-tuning: it trains further on a smaller set of good example conversations, and on people\'s ratings of its answers, which turns a text predictor into a helpful assistant. Every stage is this gym\'s loop: guess, check, adjust.',
      analogy: 'In the gym the examples are fruit; in pre-training they are next words; in fine-tuning they are good answers and thumbs up or down.',
      example: 'stage            examples                    learns\npre-training     trillions of tokens of text  language, facts, style\nfine-tuning      good example conversations   how to answer helpfully\nfeedback         people\'s ratings of answers  what people prefer',
      tryIt: 'In the Word Factory\'s Advanced level, teach it a sentence and give 👍 or 👎: small versions of these stages.',
    },
  },

  levels: {
    basic: {
      blurb: 'How a model learns: examples and labels, guessing, counting mistakes, adjusting its knobs, rounds and the learning curve.',
      badge: 'Gym Rookie',
      lesson: [
        { card: 'overview', ...WIDE, say: 'This gym trains a model to tell sweet fruit from sour. Nobody gives it the rule: it learns from tasted examples. Let\'s watch!' },
        { card: 'examples', ...DOCK, say: 'These are the practice fruit. Each one has a size, a colour and a label from the taster: sweet or sour.' },
        { card: 'guess', ...FIELD, say: 'On the field, every fruit is a dot. The coloured areas are what the model would guess, and the line between them is its fence.' },
        { card: 'loss', pos: [-5, 4, 1.5], look: [-9.8, 3.4, -8.5], say: 'After each guess, the lamp checks it: green if right, red if wrong, and how big the mistake was.' },
        { card: 'adjust', ...DESK, say: 'Then every knob on this desk turns a little, so that mistake would be smaller next time. That is all learning is: lots of little nudges.' },
        { card: 'epochs', ...FIELD, say: 'Every fruit gets a turn, round after round. Watch the fence slide into place.' },
        { card: 'curve', ...BOARD, say: 'And this board draws the mistakes over time: a learning curve. Down quickly, then it levels off.' },
      ],
      challenges: [
        { id: 'first', title: 'Train on one fruit', hint: 'Press "Train on one fruit" in the Control Room.', check: (s) => s.steps >= 1 },
        { id: 'ten', title: 'Train on 10 fruit one at a time', hint: 'Press "Train on one fruit" ten times.', check: (s) => s.steps >= 10 },
        { id: 'round', title: 'Finish a whole round', hint: 'Press "Train one round".', check: (s) => s.rounds >= 1 },
        { id: 'good', title: 'Get 90% of the practice fruit right', hint: 'Train a few rounds and watch the practice score on the board.', check: (s) => s.bestPractice >= 90 },
        { id: 'fresh', title: 'Reset the brain and train it again', hint: 'Press "Reset the brain", then train until it gets 90% right.', check: (s) => s.retrained >= 1 },
      ],
    },
    intermediate: {
      blurb: 'The learning rate, practice and exam fruit, working on new things, batches, what the model can see, random starts and training at scale.',
      badge: 'Coach',
      check: { from: ['basic'], count: 5, pass: 4 },
      lesson: [
        { card: 'rate', pos: [-3.5, 3.2, 9.5], look: [-6.5, 1.4, 4.5], say: 'This lever sets the learning rate: how far the knobs move after each mistake. Too small is slow; too big overshoots.' },
        { card: 'exam', pos: [5, 3.2, 9.5], look: [8, 1.3, 4.5], say: 'The exam fruit stay locked in this box. The model never trains on them, so they tell us how it does on new fruit.' },
        { card: 'generalize', ...FIELD, say: 'That is the whole point: a good model gets fruit right that it has never seen.' },
        { card: 'batch', ...FIELD, say: 'It can learn from one fruit at a time, or from the whole basket at once: one steady nudge from the average.' },
        { card: 'features', ...DESK, say: 'It can only learn from what it sees. Hide the colour, and it simply cannot tell some fruit apart.' },
        { card: 'random', ...DESK, say: 'Every training run starts from random knobs, and still ends up in about the same place.' },
        { card: 'scale', ...WIDE, say: 'A large language model learns with this same loop, with billions of knobs and trillions of examples.' },
      ],
      challenges: [
        { id: 'tiny', title: 'Train a round with a tiny learning rate', hint: 'Pull the lever to 🐢 tiny and train a round.', check: (s) => s.tinyRounds >= 1 },
        { id: 'huge', title: 'See a huge learning rate overshoot', hint: 'Pull the lever to 🚀 huge and train until the mistakes jump up.', check: (s) => s.bounces >= 1 },
        { id: 'exam', title: 'Get 90% in the exam', hint: 'Train well, with a good learning rate, and check the exam score on the board.', check: (s) => s.bestExam >= 90 },
        { id: 'batch', title: 'Train 5 rounds with the whole basket', hint: 'Turn on "whole basket" and train five rounds.', check: (s) => s.batchRounds >= 5 },
        { id: 'blind', title: 'Train with the colour hidden', hint: 'Hide the colour and train a round.', check: (s) => s.blindRounds >= 1 },
        { id: 'newfruit', title: 'Ask about 3 new fruit', hint: 'Press "A new fruit" three times.', check: (s) => s.newFruit >= 3 },
      ],
    },
    advanced: {
      blurb: 'Overfitting, model size, more data, wrong labels, lopsided data, early stopping, and how chat assistants are trained.',
      badge: 'Head Coach',
      check: { from: ['basic', 'intermediate'], count: 6, pass: 5 },
      lesson: [
        { card: 'overfit', ...FIELD, say: 'Give a bendy model few fruit and lots of time, and it learns every fruit by heart, even the wrongly labelled ones.' },
        { card: 'capacity', ...DESK, say: 'The bendy model has ten knobs instead of three. More knobs, more freedom, for better and for worse.' },
        { card: 'moredata', ...DOCK, say: 'The cure: more data. With ninety fruit it cannot learn them by heart, so it learns the rule.' },
        { card: 'noise', ...DOCK, say: 'Real data has mistakes. A tired taster gets some labels wrong, and the model cannot tell which.' },
        { card: 'bias', ...FIELD, say: 'And if the basket leaves out a whole kind of fruit, the model never learns about it.' },
        { card: 'early', ...BOARD, say: 'Watch the exam score while training, and stop when it starts to fall.' },
        { card: 'llm', ...WIDE, say: 'Chat assistants are trained this way too: first on next words, then on good answers and people\'s ratings.' },
      ],
      challenges: [
        { id: 'overfit', title: 'Make the model overfit', hint: 'Press "Make it overfit": practice goes to the top, the exam drops.', check: (s) => s.overfits >= 1 },
        { id: 'moredata', title: 'Fix it with more data', hint: 'With the bendy model, press "More data" and train until the exam passes 85%.', check: (s) => s.fixedByData >= 1 },
        { id: 'noisy', title: 'Train with wrong labels', hint: 'Turn on the wrong labels and train a round.', check: (s) => s.noisyRounds >= 1 },
        { id: 'lopsided', title: 'See lopsided data fail the exam', hint: 'Use the lopsided basket, train a few rounds and look at the exam score.', check: (s) => s.lopsidedSeen >= 1 },
        { id: 'early', title: 'Stop early at the best round', hint: 'Turn on early stopping, then make it overfit.', check: (s) => s.earlyStops >= 1 },
        { id: 'bendy', title: 'Train the bendy model', hint: 'Switch to the bendy model and train a round.', check: (s) => s.bendyRounds >= 1 },
      ],
    },
  },

  // question pools: the level quiz draws 6 from its own level; entry checks draw from the levels below.
  // The right answer is always written first: the quiz shuffles the options.
  quiz: {
    basic: [
      { q: 'How does a model learn, instead of being given rules?', options: ['From examples with the right answers', 'By reading its own code', 'By asking a person for the answer every time', 'It never changes'], answer: 0, why: 'It adjusts itself until its answers match the examples.' },
      { q: 'In a training example, what is the label?', options: ['The right answer for that example', 'The name of the model that is being trained', 'The size of the fruit', 'A sticker with the price'], answer: 0, why: 'Inputs are what the model sees; the label is what it should answer.' },
      { q: 'What are a model\'s guesses like before training?', options: ['Random: no better than a coin toss', 'Mostly right, since it already knows the rule', 'Always "sweet"', 'Copied from the internet'], answer: 0, why: 'Its knobs start at random values.' },
      { q: 'What does the loss measure?', options: ['How wrong the model\'s guesses are', 'How fast the computer finishes each step', 'How many fruit there are', 'How much the model costs'], answer: 0, why: 'Training tries to make it as small as possible.' },
      { q: 'Which guess gives the biggest loss?', options: ['Wrong and very sure', 'Right and very sure', 'Unsure', 'Right and unsure'], answer: 0, why: 'Confident mistakes are punished the most.' },
      { q: 'What are a model\'s weights?', options: ['The numbers inside it that training adjusts', 'How heavy the computer running the model is', 'The training examples it has stored inside', 'The right answers'], answer: 0, why: 'Also called parameters: the gym\'s knobs.' },
      { q: 'How are the weights changed during training?', options: ['Nudged a little after each mistake, in the direction that reduces it', 'Set once by a person', 'Replaced with new random numbers after each mistake', 'Never changed'], answer: 0, why: 'Lots of small nudges: gradient descent.' },
      { q: 'What is an epoch?', options: ['One pass through all the training examples', 'One single example', 'A larger model made by joining two smaller ones together', 'The final exam'], answer: 0, why: 'Training usually runs many epochs.' },
      { q: 'What does a healthy learning curve look like?', options: ['It drops quickly, then levels off', 'It goes straight up', 'It jumps up and down by large amounts until the last step', 'It stays flat at the top'], answer: 0, why: 'Mistakes fall fast at first, then more slowly.' },
      { q: 'What is the fence on the gym\'s field?', options: ['Where the model is exactly 50% sure: it guesses sweet on one side, sour on the other', 'A wall that stops fruit of one taste from being placed on the other side', 'The hidden rule that was used to label every fruit, shown to the model as a line on the field', 'The exam fruit'], answer: 0, why: 'As the knobs turn, the fence moves.' },
      { q: 'Why does the model need many examples?', options: ['It only learns from what it is shown', 'To fill up the computer\'s memory before it can start', 'Examples are cheap decoration', 'It does not'], answer: 0, why: 'A model is only as good as its examples.' },
      { q: 'After training, what can the model do?', options: ['Guess the answer for new examples it has never seen', 'Only give answers for the exact examples it was trained on', 'Nothing more than before', 'Change its own rules by hand'], answer: 0, why: 'That is what training is for.' },
    ],
    intermediate: [
      { q: 'What does the learning rate control?', options: ['How far the weights move after each mistake', 'How many training examples the model is shown in total', 'How fast the screen updates', 'The price of training'], answer: 0, why: 'Too small is slow; too big overshoots.' },
      { q: 'What happens with a learning rate that is far too big?', options: ['The model overshoots and its mistakes jump up and down', 'It learns perfectly in one step', 'Nothing changes', 'It trains more slowly'], answer: 0, why: 'Each nudge goes past the best setting.' },
      { q: 'What happens with a tiny learning rate?', options: ['Training is very slow', 'The model overshoots', 'It learns the exam fruit', 'It stops at once'], answer: 0, why: 'The knobs barely move each time.' },
      { q: 'Why keep some examples out of training (a test set)?', options: ['To check how the model does on data it has not seen', 'To save memory', 'Because those examples have wrong labels that would mislead it', 'To train on them later'], answer: 0, why: 'Marking it on its own practice examples would flatter it.' },
      { q: 'A model gets 100% in practice and 60% in the exam. What does that suggest?', options: ['It learned the examples, not the rule', 'It is perfect', 'The exam set is broken, since practice scores are the true ones', 'It needs a bigger learning rate'], answer: 0, why: 'Good models do well on new data too.' },
      { q: 'What is generalisation?', options: ['Doing well on new examples, not just the training ones', 'Making the model smaller', 'Using one general-purpose computer for every kind of training job', 'Using a general-purpose computer'], answer: 0, why: 'It is the point of training.' },
      { q: 'Does asking a trained model about a new fruit change its weights?', options: ['No: that is using the model, not training it', 'Yes, every time', 'Only if it is wrong', 'Only for sweet fruit'], answer: 0, why: 'Using a model and training it are separate.' },
      { q: 'What is a batch?', options: ['A group of examples whose nudges are averaged into one step', 'One example', 'An example that was labelled wrongly and must be skipped', 'A broken example'], answer: 0, why: 'Batches make steps steadier and computers faster.' },
      { q: 'Why can\'t the model learn well with the colour hidden?', options: ['What decides the answer is missing from its inputs', 'It is too fast', 'The learning rate is wrong', 'There are too many fruit'], answer: 0, why: 'A model can only learn from what it sees.' },
      { q: 'What does training start from?', options: ['Weights set to small random numbers', 'The correct answers, which are copied straight into the weights', 'The weights of the exam', 'All weights at 100'], answer: 0, why: 'Different random starts take different paths.' },
      { q: 'How is a large language model\'s training like the gym\'s?', options: ['Same loop: guess, measure the mistake, nudge the weights', 'It is completely different', 'People write its rules by hand instead of adjusting any weights', 'It never makes mistakes'], answer: 0, why: 'Its guess is the next token of real text.' },
      { q: 'Why is training a big model so expensive?', options: ['Billions of weights, trillions of tokens, thousands of chips for weeks', 'The electricity for the screen', 'People must write each of its billions of weights by hand over many years', 'It is not expensive'], answer: 0, why: 'Using a trained model is comparatively cheap.' },
    ],
    advanced: [
      { q: 'What is overfitting?', options: ['Learning the training examples by heart instead of the rule', 'Training too little', 'Using a model that is too small to learn even the training examples', 'Using the wrong computer'], answer: 0, why: 'Practice score high, exam score low.' },
      { q: 'Which makes overfitting most likely?', options: ['A big, flexible model trained long on few examples', 'A huge and varied set of examples with a very small model', 'A small model', 'A short training run'], answer: 0, why: 'Freedom plus few examples lets it memorise.' },
      { q: 'What do more weights give a model?', options: ['Freedom to learn more complicated patterns', 'A promise of fewer mistakes on new data without any more examples', 'A smaller size', 'A faster learning rate'], answer: 0, why: 'And more risk of overfitting without enough data.' },
      { q: 'What is usually the best cure for overfitting?', options: ['More (and better) data', 'A bigger learning rate', 'Training for longer', 'Hiding inputs'], answer: 0, why: 'With many examples it cannot memorise them all.' },
      { q: 'Why do a few wrong labels matter less in a big dataset?', options: ['They are outvoted by the many correct ones', 'The model can tell which labels are wrong and skips them', 'They are deleted automatically', 'They matter more'], answer: 0, why: 'Cleaning data still helps.' },
      { q: 'What happens if training data leaves out a whole kind of case?', options: ['The model has nothing to learn it from and may be confidently wrong there', 'It works out those cases perfectly from the other examples it was given', 'It notices the gap and refuses to answer for that kind of case', 'Nothing'], answer: 0, why: 'Models pick up the gaps in their data.' },
      { q: 'What is bias in data, in this sense?', options: ['Data that is lopsided: some cases or groups are missing or under-represented', 'A wrong learning rate', 'A fault in the computer chip that rounds some of the numbers the wrong way', 'A fast model'], answer: 0, why: 'The model inherits the slant.' },
      { q: 'What does early stopping do?', options: ['Stops training when the score on held-out data starts to fall, keeping the best version', 'Stops after one example', 'Stops as soon as the model gets half of its practice examples right, to save time and money', 'Deletes the model'], answer: 0, why: 'It catches the moment overfitting begins.' },
      { q: 'Why use a separate validation set for early stopping?', options: ['So the final test stays a fair check', 'To train faster', 'Because test sets are too small to measure any score at all', 'It is not needed'], answer: 0, why: 'Deciding with the test set would quietly tune to it.' },
      { q: 'In pre-training, what does a language model learn to guess?', options: ['The next token of real text', 'Whether the fruit named in a sentence tastes sweet or sour', 'People\'s names', 'The weather'], answer: 0, why: 'Its mistake is how unlikely it found the real next token.' },
      { q: 'What does fine-tuning add?', options: ['Training on good example conversations and people\'s ratings, to make it helpful', 'Fresh random weights that replace everything learned in pre-training', 'A much bigger tokenizer, so that the model can split words into more pieces than before', 'Nothing'], answer: 0, why: 'It turns a text predictor into an assistant.' },
      { q: 'Which is the same in every stage of training a chat assistant?', options: ['The loop: guess, check, adjust', 'The examples', 'The size of the batches', 'The learning rate'], answer: 0, why: 'Only the examples and the scale change.' },
    ],
  },
};
