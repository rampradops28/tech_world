// Everything you read in the Meaning Map: concept cards, the three levels (lesson stops with what the guide says,
// challenges, entry checks), and the question pools. Plain data, so it is easy to review and correct.
// Positions are in the district's own coordinates (x right, z towards the entrance, y up; the centre is 0,0).
// A card's `act` is a Control Room action the card's "Try it" button runs.
//
// The goal of this city is a working feel for embeddings, not the maths: no formulas beyond "close means similar", no
// model names, no research history. The map's numbers are real but tiny and written by hand (see space.js): 48 words,
// 15 readable numbers each. The cards say where a real embedding model is the same and where it differs.
// Product and company names are left out on purpose.

const MAPV = { pos: [0, 5.8, 5.2], look: [0, 6.4, -8.5] };
const DESK = { pos: [0, 3.6, 9.5], look: [0, 1.3, 3.5] };
const NUMBERS = { pos: [-4.6, 4.2, 4.2], look: [-12.5, 3.7, -5.5] };
const SEARCH = { pos: [4.6, 4.2, 4.2], look: [12.5, 3.7, -5.5] };
const SHELF = { pos: [-4.2, 3.2, 9.6], look: [-8, 1.3, 4.5] };
const CABINET = { pos: [4.2, 3.2, 9.6], look: [8, 1.3, 4.5] };
const WIDE = { pos: [0, 7.8, 12], look: [0, 4.2, -6] };

export const content = {
  name: 'Meaning Map',
  greeting: 'Hi, I\'m {guide}! Welcome to the Meaning Map, where every word has its own spot and close means similar. Press E on me to pick your level.',

  cards: {
    // ---------------------------------------------------------------- basic
    overview: {
      emoji: '🧭', title: 'The Meaning Map', term: 'Embeddings',
      what: 'Computers work with numbers, not meanings. An embedding turns a word, a sentence or even a picture into a list of numbers, chosen so that things that mean similar things get similar numbers. Then "how alike are these two?" becomes a sum a computer can do in a blink. Search, recommendations and AI assistants all use embeddings to find things by what they mean.',
      analogy: 'The big map is the city\'s embedding: 48 words, each at its own spot. Cat sits near kitten and dog, cake near candy, car near bus. Nobody arranged them by hand: their numbers put them there.',
      example: 'word      its numbers (a few of them)\ncat       animal 1.0  big 0.2  fast 0.5\nkitten    animal 1.0  big 0.05 young 1.0\nbus       vehicle 1.0 big 0.8  fast 0.4\n\ncat and kitten: similar numbers → close on the map',
      tryIt: 'Press "Take the tour" and watch the pin visit a few words and their neighbours.',
      act: { a: 'tour', label: '🗺️ Take the tour' },
    },
    numbers: {
      emoji: '🔢', title: 'Words become numbers', term: 'A vector: one list of numbers per word',
      what: 'Each word gets the same number of numbers, in the same order. In this city each number says how much of something the word has: is it an animal? food? royal? young? big? fast? Such a list is called a vector. Once every word is a vector, a computer can compare any two words, sort them and group them, without understanding a single letter.',
      analogy: 'Pick a word and the number board on the left shows its list as bars: kitten has a full bar for "animal" and one for "young", and almost nothing for "vehicle".',
      example: 'kitten = [animal 1, food 0, vehicle 0, place 0,\n          feeling 0, person 0, royal 0, male 0,\n          female 0, young 1, big 0.05, fast 0.4,\n          sweet 0, good 0, job 0]\n\n15 numbers, always in the same order',
      tryIt: 'Pick "kitten" and read its bars on the number board.',
      act: { a: 'w-kitten', label: '🐱 Pick "kitten"' },
    },
    close: {
      emoji: '📍', title: 'Close means similar', term: 'The space of meanings',
      what: 'If two words have similar numbers, they point the same way and land close together. If they share nothing, they land far apart. So distance on the map stands for difference in meaning: animals gather in one area, food in another, vehicles in a third. This is the one big idea behind embeddings: meaning becomes position.',
      analogy: 'Look at the map: the orange animal dots crowd together, the pink food dots sit in their own corner, and the blue vehicles in theirs. Puppy and kitten sit nearly on top of each other.',
      example: 'puppy  → kitten  very close (both young animals)\npuppy  → dog     close\npuppy  → pizza   far (nothing in common)\n\nthe nearer two spots, the more alike the words',
      tryIt: 'Pick "puppy" and see how close kitten is.',
      act: { a: 'w-puppy', label: '🐶 Pick "puppy"' },
    },
    neighbours: {
      emoji: '✨', title: 'Nearest neighbours', term: 'The most similar items',
      what: 'To find what is most like a word, compare its numbers with every other word\'s and keep the closest few: its nearest neighbours. This simple step does a lot of work: "more like this" buttons, "people also bought", spotting duplicates, and finding the right page for a question all come down to finding nearest neighbours.',
      analogy: 'When you pick a word, the pin drops on it and lines reach out to its five nearest neighbours, each with how similar it is. The search board on the right lists them.',
      example: 'nearest to apple:\n  banana   100%\n  cake      95%\n  candy     95%\n  bread     90%\n  lemon     86%',
      tryIt: 'Pick a random word and look at the lines to its neighbours.',
      act: { a: 'random', label: '🎲 A random word' },
    },
    similarity: {
      emoji: '📏', title: 'How similar?', term: 'A similarity score',
      what: 'The usual way to score two vectors is to check whether they point the same way. Pointing exactly the same way scores 100%; having nothing in common scores 0%. This score is called cosine similarity. It ignores how big the numbers are and looks only at their mix, so a short sentence and a long one about the same thing still score high.',
      analogy: 'Press "Compare two words" and pick two: the number board puts their bars side by side, and the score shows how far their mixes match.',
      example: 'cat    vs dog      99%   same mix of numbers\ncat    vs lion     91%\ncat    vs bus      24%   only "fast" and "big" shared\nhappy  vs car       0%   nothing shared at all',
      tryIt: 'Compare the word you have with another one.',
      act: { a: 'compare', label: '📏 Compare two words' },
    },
    clusters: {
      emoji: '🫧', title: 'Groups form by themselves', term: 'Clusters',
      what: 'Because similar things land close together, groups appear on the map without anyone drawing them: animals, food, vehicles, places, feelings, people. Computers can find these groups automatically (clustering), which is used to sort news stories by topic, group customer messages, or spot the odd one out.',
      analogy: 'Show the groups and soft coloured clouds appear round each crowd of dots. Inside the people cloud you can even see smaller groups: royals, children, jobs.',
      example: 'cluster        words\n🐾 animals      cat dog lion tiger mouse …\n🍎 food         apple cake bread pizza …\n🚗 vehicles     car bus train plane …\n🧑 people       king queen boy girl doctor …',
      tryIt: 'Show the groups on the map.',
      act: { a: 'groups', label: '🫧 Show the groups' },
    },
    flatmap: {
      emoji: '🗺️', title: 'A flattened picture', term: 'Squashing many numbers into two',
      what: 'Each word here has 15 numbers, but a map only has two directions, across and up. To draw it, the computer squashes 15 numbers into 2, keeping close things close as best it can. Some detail is always lost, so a word can look a little far from a true neighbour. Real embeddings, with hundreds of numbers, are drawn the same way: nice to look at, but the real closeness is in the numbers.',
      analogy: 'Pick "castle": its true nearest neighbours are the other places, but on the flat map some of them, like school, sit far away from it. Squashing 15 numbers into 2 cannot keep every neighbour close. The lines always show the true closest.',
      example: '15 numbers per word  →  2 on the map\n\nthe map:     a picture, slightly squashed\nthe numbers: the truth used for every search',
      tryIt: 'Pick "castle" and compare the lines with where things sit.',
      act: { a: 'flat', label: '🏰 Pick "castle"' },
    },

    // ---------------------------------------------------------------- intermediate
    dimensions: {
      emoji: '🧮', title: 'Hundreds of numbers, no names', term: 'Dimensions',
      what: 'Each number in the list is called a dimension. This city uses 15, each with a name you can read. A real embedding model uses hundreds or thousands, and none of them has a name: the model chose them itself while learning, and a single number rarely means one clear thing. You cannot read a real embedding; you can only compare it with others.',
      analogy: 'Hide the names and the number board shows what a real one looks like: just a long strip of numbers, coloured from low to high, that only mean something next to other strips.',
      example: 'this city:   15 numbers   "animal 1.0, big 0.2 …"\na real model: 768 numbers  "0.031, -0.442, 0.117, …"\n\nmore numbers = room for finer shades of meaning',
      tryIt: 'Hide the names and look at the long strip on the number board.',
      act: { a: 'mystery', label: '🧮 Hide the names' },
    },
    learned: {
      emoji: '📚', title: 'Learned from text', term: 'Words that keep the same company',
      what: 'Nobody writes a real model\'s numbers by hand. The model reads a huge amount of text and learns them, using one simple clue: words that appear in the same places tend to mean similar things. "I ate a ripe ___" is filled by banana, apple or pear, so they end up with similar numbers. Here the numbers were written by hand so you can read them, but they show the same result.',
      analogy: 'Pick "banana": its neighbours are the foods you could fill into the same sentences. A real model would place it there purely from reading.',
      example: 'I ate a ripe ___ .      banana · apple · pear\nShe drove the ___ home.  car · truck · bus\n\nsame gaps in sentences → similar numbers',
      tryIt: 'Pick "banana" and look at its neighbours.',
      act: { a: 'w-banana', label: '🍌 Pick "banana"' },
    },
    sentence: {
      emoji: '📝', title: 'Sentences get numbers too', term: 'Sentence embeddings',
      what: 'Not just words: a whole sentence, a paragraph or a page can be turned into one list of numbers that captures what it is about. This city makes a sentence\'s numbers by averaging the numbers of its words, which works surprisingly well. Real models read the whole sentence at once, so they also understand word order and small words like "not".',
      analogy: 'The shelf holds twelve sentence cards. Embed one and its average lands on the map as a little card, in the area it is about.',
      example: '"a kitten sleeping in the sun"\n  kitten   [animal 1, young 1 …]\n  sleeping [good 0.3]\n  average  → lands among the animals\n\nwords it does not know are skipped',
      tryIt: 'Embed a sentence and see where it lands.',
      act: { a: 'sentence', label: '📝 Embed a sentence' },
    },
    search: {
      emoji: '🔎', title: 'Searching by meaning', term: 'Semantic search',
      what: 'To search by meaning, every item is embedded once and stored. When a question comes in, it is embedded the same way, and the items whose numbers are closest come back first. The question and the answer do not need to share a single word: only their meaning has to be close.',
      analogy: 'Type a search on the desk: a glowing ball flies to the spot on the map that matches what you mean, and the nearest sentence cards light up on the search board, best first.',
      example: 'search: "where royals live"\n  1. the king and queen live in a castle   91%\n  2. a sad boy at school                    38%\n  3. a happy girl riding a bike             27%',
      tryIt: 'Run a search and look at the search board.',
      act: { a: 'search', label: '🔎 Run a search' },
    },
    keyword: {
      emoji: '🔤', title: 'Meaning or matching words?', term: 'Keyword search versus meaning search',
      what: 'Classic keyword search looks for the exact words you typed. It is fast and great for names and codes, but it misses anything said in other words. Meaning search finds those too. Many real systems use both and mix the results, so exact matches and close meanings both come back.',
      analogy: 'The search board shows both: meaning results on the left, keyword results on the right. Search "a young cat": no card contains "young" or "cat", so keyword search finds nothing, but meaning search finds the kitten.',
      example: 'search: "a young cat"\n  keyword search: (nothing: no card says young or cat)\n  meaning search: a kitten sleeping in the sun  97%',
      tryIt: 'Search "a young cat" and compare the two columns.',
      act: { a: 'versus', label: '🔤 Search "a young cat"' },
    },
    topk: {
      emoji: '🥇', title: 'The best few', term: 'Top-k results',
      what: 'A meaning search always has an answer: something is always the closest, even if nothing is really relevant. So systems keep only the top few results (the "top k") and often a minimum score as well. Too few and the right item may be missed; too many and weak matches creep in.',
      analogy: 'Switch between top 1, 3 and 5: the search board shows more or fewer cards, and the weak ones at the bottom have low scores.',
      example: 'top 1: the best match only\ntop 3: the best three  ← a common choice\ntop 5: more chance to catch it, more noise\n\nand a floor: ignore anything under, say, 50%',
      tryIt: 'Switch to top 5 and run a search.',
      act: { a: 'topk', label: '🥇 Top 5' },
    },
    uses: {
      emoji: '🌍', title: 'Where you meet embeddings', term: 'Search, recommendations and assistants',
      what: 'Embeddings work quietly behind many apps. Search engines use them to find pages that answer your question in other words. Shops and video apps use them for "more like this". Mail apps group and filter messages. Chat assistants use them to find the right pages to read before answering. Whenever a computer finds things by meaning, embeddings are usually behind it.',
      analogy: 'Press "More like this" on a sentence card: the board finds the cards closest to it, which is how a recommendation works.',
      example: '"more like this":   nearest neighbours of an item\nduplicate finder:   pairs above 95% similar\ntopic sorting:      clusters\nassistant lookup:   nearest pages to a question',
      tryIt: 'Pick a sentence card and press "More like this".',
      act: { a: 'similar', label: '👍 More like this' },
    },

    // ---------------------------------------------------------------- advanced
    arithmetic: {
      emoji: '➕', title: 'Word sums', term: 'Directions in the space',
      what: 'In a good embedding, directions mean something too. The step from "man" to "woman" is about the same as the step from "king" to "queen". So you can do sums: start at king, take away man, add woman, and the nearest word to where you land is queen. Real models show this for many pairs, like country and capital, although it works less neatly than the famous examples suggest.',
      analogy: 'On the map, the sum draws two arrows: man → woman, and king → wherever king − man + woman lands. They point the same way, and the landing spot is next to queen.',
      example: 'king  − man  + woman  ≈  queen     100%\npuppy − dog  + cat    ≈  kitten    100%\nprince − boy + girl   ≈  princess  100%',
      tryIt: 'Do king − man + woman.',
      act: { a: 'queen', label: '👑 king − man + woman' },
    },
    bias: {
      emoji: '⚖️', title: 'Embeddings learn our bias', term: 'Bias in embeddings',
      what: 'A model learns its numbers from text people wrote, and that text is lopsided: it says "he" next to some jobs and "she" next to others more often. The embeddings pick that up, so a job word can end up closer to "man" or to "woman" for no good reason, and a search or a hiring tool built on it can repeat the slant. Teams test for this and try to balance it out.',
      analogy: 'Show the lean: lines run from doctor, nurse, engineer and teacher to man and woman, with their scores. Then balance the text and the scores even out.',
      example: '              man   woman\ndoctor        71%   47%    ← learned a lean\nnurse         46%   74%\nafter balancing:\ndoctor        50%   50%',
      tryIt: 'Show the lean of the job words.',
      act: { a: 'bias', label: '⚖️ Show the lean' },
    },
    cosine: {
      emoji: '📐', title: 'Direction or distance?', term: 'Cosine similarity versus distance',
      what: 'There are two common ways to say how close two vectors are: by direction (cosine similarity) or by the straight-line distance between their ends. Distance is fooled by how long the list of numbers is: a short, weak vector looks "close" to other weak ones even when they mean different things. Direction looks only at the mix. Many systems use direction, or make every vector the same length so the two agree.',
      analogy: 'Rank by distance and look up the word nearest to "little": by distance it is "sad", a short vector that only happens to be near. By direction, the answer is kitten.',
      example: 'nearest word to "little"  (young 0.5: a short vector)\n  by direction: kitten 68%   ← makes sense\n  by distance:  sad          ← just another short vector',
      tryIt: 'Switch to distance and look up "little".',
      act: { a: 'distance', label: '📐 Rank by distance' },
    },
    vectordb: {
      emoji: '🗄️', title: 'Storing the numbers', term: 'Vector databases',
      what: 'An app that searches by meaning embeds all its items once and keeps the vectors in a store built for them: a vector database (or a vector index inside an ordinary database). It stores each item\'s numbers next to the item itself, and answers "what is nearest to these numbers?" quickly, even with millions of items. When an item changes, it is embedded again.',
      analogy: 'The filing cabinet is the city\'s vector store. Store the sentences and each card flies into the drawer for its group of similar things.',
      example: 'item                                    its numbers\n"the king and queen live in a castle"   [0.0, 0.0, …, 0.5, …]\n"sweet cake and candy for a party"      [0.0, 0.6, …]\n\nnearest(query) → the closest items, fast',
      tryIt: 'Store the sentences in the cabinet.',
      act: { a: 'store', label: '🗄️ Store the sentences' },
    },
    index: {
      emoji: '🗂️', title: 'Not checking everything', term: 'An approximate index',
      what: 'Comparing a question with every single item is too slow for millions of items. So vector stores build an index: they sort similar items into groups ahead of time, and a search only looks inside the most promising groups. It is much faster and almost always right, but it can occasionally miss a good match sitting in another group. That trade of a little accuracy for a lot of speed is called approximate search.',
      analogy: 'Turn the index on and search: only the drawer that matches opens, and the board says how many cards were compared instead of all twelve.',
      example: 'without an index:  compare with 1,000,000 items\nwith an index:     open the 3 nearest drawers,\n                   compare with about 5,000\n\nmuch faster · very rarely misses one',
      tryIt: 'Turn the index on and run a search.',
      act: { a: 'index', label: '🗂️ Search with the index' },
    },
    multimodal: {
      emoji: '🖼️', title: 'Pictures and words together', term: 'One space for images and text',
      what: 'Some models are trained on pictures with their captions, so that a picture and a sentence about it get similar numbers. Then pictures and text share one map: you can search photos by typing words, find captions for a picture, or find pictures like another picture. This is how you can search your photos for "dog on a beach".',
      analogy: 'Add the photos: four pictures land on the map next to the words they show. Search "a pet animal" and the photo of a cat comes first, although nobody typed anything about it.',
      example: 'search "a pet animal"\n  1. 🖼️ photo: a cat on a sofa      88%\n  2. a lion and a tiger            74%\n\nthe photo was never described in words',
      tryIt: 'Add the photos and search for a pet.',
      act: { a: 'photos', label: '🖼️ Add the photos' },
    },
    rag: {
      emoji: '📚', title: 'Embeddings feed the assistant', term: 'Retrieval for chat assistants (RAG)',
      what: 'A chat assistant does not know your own documents. So before it answers, an app embeds your question, finds the nearest pieces of your documents with a meaning search, and hands them to the assistant along with the question. The assistant then answers from them. This is retrieval-augmented generation, and embeddings are the retrieval half. The Lookup Library shows the rest.',
      analogy: 'Ask a question: the search board finds the three closest sentence cards and hands them to the assistant, which answers from the best one.',
      example: 'question: "who lives in the castle?"\n  1. find:  the king and queen live in a castle\n  2. hand it to the assistant with the question\n  3. answer: "The king and queen do."',
      tryIt: 'Ask a question and watch what gets handed over.',
      act: { a: 'rag', label: '📚 Ask a question' },
    },
  },

  levels: {
    basic: {
      blurb: 'Words become numbers, close means similar, nearest neighbours, similarity scores, groups that form by themselves and the flattened map.',
      badge: 'Map Reader',
      lesson: [
        { card: 'overview', ...WIDE, say: 'This is the Meaning Map. Every word has its own spot, and words that mean similar things sit close together.' },
        { card: 'numbers', ...NUMBERS, say: 'The secret: every word is a list of numbers. This board shows them as bars: how much animal, food, royal, young, big and so on.' },
        { card: 'close', ...MAPV, say: 'Similar numbers put words close together. Look: puppy and kitten are almost on top of each other.' },
        { card: 'neighbours', ...DESK, say: 'Pick a word on this desk, and a pin drops on it. Lines reach out to its nearest neighbours.' },
        { card: 'similarity', ...SEARCH, say: 'This board scores how similar they are: 100% means the same mix of numbers, 0% means nothing in common.' },
        { card: 'clusters', ...MAPV, say: 'Groups form by themselves: animals here, food there, vehicles over there. Nobody drew them.' },
        { card: 'flatmap', ...WIDE, say: 'One honest warning: the map squashes 15 numbers into two directions, so it is a picture. The real closeness is in the numbers.' },
      ],
      challenges: [
        { id: 'pick', title: 'Pick a word', hint: 'Press any word in the Control Room.', check: (s) => s.picks >= 1 },
        { id: 'five', title: 'Pick 5 different words', hint: 'Press five different words, or "A random word" a few times.', check: (s) => s.distinct >= 5 },
        { id: 'twins', title: 'Find two words over 90% similar', hint: 'Press "Compare two words", then pick a second word from the same group.', check: (s) => s.bestPair >= 90 },
        { id: 'strangers', title: 'Find two words under 20% similar', hint: 'Compare two words from very different groups, such as a food and a vehicle.', check: (s) => s.lowPair <= 20 },
        { id: 'groups', title: 'Show the groups on the map', hint: 'Press "Show the groups".', check: (s) => s.groupsShown >= 1 },
      ],
    },
    intermediate: {
      blurb: 'Dimensions nobody can read, numbers learned from text, sentence embeddings, meaning search versus keyword search, top-k, and where apps use them.',
      badge: 'Navigator',
      check: { from: ['basic'], count: 5, pass: 4 },
      lesson: [
        { card: 'dimensions', ...NUMBERS, say: 'A real model has hundreds of numbers per word, and none of them has a name. Hide the names to see what that looks like.' },
        { card: 'learned', ...MAPV, say: 'Nobody writes those numbers. The model learns them from text: words that fit the same gaps get similar numbers.' },
        { card: 'sentence', ...SHELF, say: 'Whole sentences get numbers too. These cards are the things our search can find.' },
        { card: 'search', ...DESK, say: 'Type a search here. It becomes numbers too, flies to its spot on the map, and the nearest cards come back.' },
        { card: 'keyword', ...SEARCH, say: 'This board shows meaning search and keyword search side by side. Watch keyword search miss things said in other words.' },
        { card: 'topk', ...SEARCH, say: 'Something is always closest, even if it is not relevant, so searches keep only the best few.' },
        { card: 'uses', ...WIDE, say: 'Search engines, shops, mail and chat assistants all find things by meaning this way.' },
      ],
      challenges: [
        { id: 'mystery', title: 'Hide the names of the numbers', hint: 'Press "Hide the names" and look at the number board.', check: (s) => s.mystery >= 1 },
        { id: 'sentence', title: 'Embed a sentence', hint: 'Press a sentence card, or type a sentence and press Embed.', check: (s) => s.sentences >= 1 },
        { id: 'miss', title: 'Find something keyword search misses', hint: 'Search "a young cat": keyword search finds nothing, meaning search finds the kitten.', check: (s) => s.meaningWins >= 1 },
        { id: 'three', title: 'Run 3 different searches', hint: 'Use the search presets or type your own.', check: (s) => s.searches >= 3 },
        { id: 'k', title: 'Search with top 1 or top 5', hint: 'Switch to top 1 or top 5, then run a search.', check: (s) => s.topkUsed >= 1 },
        { id: 'typed', title: 'Type your own search', hint: 'Type something in the search box and press Enter.', check: (s) => s.typed >= 1 },
      ],
    },
    advanced: {
      blurb: 'Word sums, the bias embeddings learn, direction versus distance, vector stores and indexes, pictures and words in one space, and feeding a chat assistant.',
      badge: 'Cartographer',
      check: { from: ['basic', 'intermediate'], count: 6, pass: 5 },
      lesson: [
        { card: 'arithmetic', ...MAPV, say: 'Directions mean something too. King minus man plus woman lands right next to queen. Watch the two arrows.' },
        { card: 'bias', ...MAPV, say: 'Embeddings learn from text people wrote, slant included. Some job words lean towards man or woman for no good reason.' },
        { card: 'cosine', ...SEARCH, say: 'Closeness can be measured by direction or by distance. Distance gets fooled by short lists of numbers.' },
        { card: 'vectordb', ...CABINET, say: 'Apps keep all their numbers in a vector store, like this cabinet: every card filed by meaning.' },
        { card: 'index', ...CABINET, say: 'With millions of items, a search only opens the most promising drawers. Much faster, and only rarely misses one.' },
        { card: 'multimodal', ...MAPV, say: 'Pictures can share the same map as words, so you can search photos by typing what is in them.' },
        { card: 'rag', ...SEARCH, say: 'And chat assistants use exactly this to find the right pages before they answer. The Lookup Library shows the rest.' },
      ],
      challenges: [
        { id: 'queen', title: 'Land on queen with a word sum', hint: 'Press "king − man + woman".', check: (s) => s.queen >= 1 },
        { id: 'sums', title: 'Try 3 different word sums', hint: 'Use the sum presets or type three words of your own.', check: (s) => s.sums >= 3 },
        { id: 'bias', title: 'See the lean and balance it', hint: 'Press "Show the lean", then "Balance the text".', check: (s) => s.biasFixed >= 1 },
        { id: 'distance', title: 'See distance and direction disagree', hint: 'Switch to "by distance" and look up the word nearest to "little".', check: (s) => s.measureDiff >= 1 },
        { id: 'index', title: 'Search with the index on', hint: 'Turn on the index and run a search.', check: (s) => s.indexSearches >= 1 },
        { id: 'photo', title: 'Find a photo with words', hint: 'Add the photos and search for something a photo shows, such as "a pet animal".', check: (s) => s.photoFound >= 1 },
      ],
    },
  },

  // question pools: the level quiz draws 6 from its own level; entry checks draw from the levels below.
  // The right answer is always written first: the quiz shuffles the options.
  quiz: {
    basic: [
      { q: 'What is an embedding?', options: ['A list of numbers standing for the meaning of a word, sentence or picture', 'A picture of a word', 'A kind of password', 'A dictionary entry that gives the written definition of a word, with an example sentence'], answer: 0, why: 'Similar meanings get similar numbers.' },
      { q: 'Why turn words into numbers?', options: ['Computers can compare numbers quickly, so they can compare meanings', 'Numbers are shorter to type', 'To hide the words', 'Computers cannot store letters, so every word must be changed into a number first'], answer: 0, why: '"How alike?" becomes a sum.' },
      { q: 'On the Meaning Map, what does it mean when two words are close?', options: ['They have similar meanings', 'They start with the same letter', 'They are the same length', 'They were added at the same time'], answer: 0, why: 'Close means similar.' },
      { q: 'What is a vector, here?', options: ['One list of numbers, the same length for every word', 'An arrow on a road sign', 'A single number that says how often the word appears in text', 'A sentence'], answer: 0, why: 'Every word gets the same number of numbers in the same order.' },
      { q: 'What are a word\'s nearest neighbours?', options: ['The words whose numbers are most like its own', 'The words listed just before and after it in the dictionary', 'The words in the same sentence', 'Random words'], answer: 0, why: 'They are found by comparing numbers.' },
      { q: 'What does a similarity score of 100% mean?', options: ['The two lists of numbers point exactly the same way', 'The two words are spelled with exactly the same letters', 'One word is twice as long', 'They have nothing in common'], answer: 0, why: '0% means nothing in common.' },
      { q: 'Which pair would score highest?', options: ['cat and dog', 'cat and bus', 'happy and car', 'bread and train'], answer: 0, why: 'Both are animals with a similar mix.' },
      { q: 'What does cosine similarity look at?', options: ['Whether two vectors point the same way', 'How many letters the words have', 'Which word is older', 'The colour of the dots'], answer: 0, why: 'It looks at the mix, not the size.' },
      { q: 'How do groups such as animals and food appear on the map?', options: ['They form by themselves, because similar words land close together', 'Someone draws a border around each group by hand before the map is shown', 'They are sorted alphabetically', 'They do not appear'], answer: 0, why: 'Clustering finds them automatically.' },
      { q: 'Why can the flat map be slightly misleading?', options: ['It squashes many numbers into two directions, losing some detail', 'It is upside down', 'It shows different words from the ones that are stored in the real space', 'It is drawn at random each time'], answer: 0, why: 'The real closeness is in the numbers.' },
      { q: 'What is clustering used for?', options: ['Grouping similar things, such as news stories by topic', 'Making words longer', 'Translating each item into another language before it is stored', 'Spell checking'], answer: 0, why: 'Groups come straight from closeness.' },
      { q: 'What do a "more like this" button and a duplicate finder have in common?', options: ['Both find nearest neighbours', 'Both count words', 'Both sort every item into alphabetical order first', 'Nothing'], answer: 0, why: 'Many features come down to nearest neighbours.' },
    ],
    intermediate: [
      { q: 'What is a dimension of an embedding?', options: ['One of the numbers in its list', 'How many letters the word has in it', 'The size of the screen', 'A group of words'], answer: 0, why: 'Real models have hundreds or thousands.' },
      { q: 'Can you read what each number in a real embedding means?', options: ['Usually not: the model chose them itself and they have no names', 'Yes: each number has a label such as "size" or "animal"', 'Only the first one', 'Only in English'], answer: 0, why: 'You can only compare them with others.' },
      { q: 'Why do real models use hundreds of numbers instead of 15?', options: ['More numbers leave room for finer shades of meaning', 'To use more memory for fun', 'Because each letter of a word needs its own number', 'They do not'], answer: 0, why: 'Meaning has many sides.' },
      { q: 'How does a model learn its numbers?', options: ['From huge amounts of text: words used in the same places get similar numbers', 'People score every word by hand on a long list of questions about its meaning', 'From the dictionary order', 'At random, and they never change'], answer: 0, why: 'Words that keep the same company end up close.' },
      { q: 'How does this city make a sentence\'s numbers?', options: ['By averaging the numbers of its words', 'By adding up its letters', 'By taking the numbers of the first word and ignoring the rest', 'By counting its words'], answer: 0, why: 'Real models read the whole sentence at once.' },
      { q: 'What can averaging word numbers not tell apart?', options: ['"dog bites man" and "man bites dog"', '"cat" and "car", which differ by only one letter', 'food and vehicles', 'long and short words'], answer: 0, why: 'An average forgets word order; real models do not.' },
      { q: 'In a meaning search, what happens to the question?', options: ['It is turned into numbers the same way as the items', 'It is sent to a person, who picks the closest items by hand', 'It is spell-checked only', 'It is ignored'], answer: 0, why: 'Then the closest items come back.' },
      { q: 'Why can keyword search miss "a kitten sleeping" when you search "young cat"?', options: ['It looks for the exact words, and they are not there', 'It is too slow', 'It only matches words that have the same number of letters', 'It only searches titles'], answer: 0, why: 'Meaning search finds it anyway.' },
      { q: 'When is keyword search still the better choice?', options: ['For exact names, codes and numbers', 'For finding things said in other words', 'Never', 'For pictures'], answer: 0, why: 'Many systems mix both.' },
      { q: 'Why do searches keep only the top few results?', options: ['Something is always closest, even when nothing is relevant', 'Screens are small', 'Results below the top few are always wrong and unsafe to show', 'The rest are always wrong'], answer: 0, why: 'A minimum score helps too.' },
      { q: 'What does "top 3" mean?', options: ['Keep the three closest results', 'Search three times', 'Use three numbers per word', 'Show three groups'], answer: 0, why: 'Top-k keeps the k best.' },
      { q: 'Which of these uses embeddings?', options: ['A "more like this" button in a video app', 'A calculator app adding up a long column of prices', 'A clock', 'A light switch'], answer: 0, why: 'Recommendations are nearest neighbours.' },
    ],
    advanced: [
      { q: 'What does king − man + woman land nearest to?', options: ['queen', 'prince', 'man', 'castle'], answer: 0, why: 'The man → woman step is like king → queen.' },
      { q: 'Why do word sums work at all?', options: ['Directions in the space carry meaning, such as male → female', 'The words are stored in alphabetical order, so sums step along it', 'By luck every time', 'They are written in by hand'], answer: 0, why: 'They work less neatly than the famous examples suggest.' },
      { q: 'Where does bias in embeddings come from?', options: ['The text the model learned from was lopsided', 'A rounding error in the computer that stores the numbers', 'The users\' typing', 'It is added on purpose'], answer: 0, why: 'The model picks up the slant in its text.' },
      { q: 'Why does bias in embeddings matter?', options: ['Tools built on them, such as search or hiring filters, can repeat the slant', 'It makes them much slower to search, so people stop using the tools built on them', 'It changes word spelling', 'It does not matter'], answer: 0, why: 'Teams test for it and try to balance it.' },
      { q: 'Why can straight-line distance mislead?', options: ['It is fooled by how long a vector is, not just its direction', 'It is too precise', 'It only works for vectors with two numbers, not for hundreds', 'It cannot be computed'], answer: 0, why: 'Short vectors look close to each other.' },
      { q: 'How can direction and distance be made to agree?', options: ['Make every vector the same length first', 'Use fewer words', 'Round every number to the nearest whole number first', 'Sort them alphabetically'], answer: 0, why: 'Then only the direction differs.' },
      { q: 'What is a vector database for?', options: ['Storing items\' numbers and quickly finding the nearest ones', 'Drawing the flat map that shows every word as a dot on screen', 'Translating each stored item into other languages', 'Training the model'], answer: 0, why: 'It answers "what is nearest to this?" fast.' },
      { q: 'What happens when a stored document changes?', options: ['It is embedded again and its numbers are updated', 'Nothing ever', 'The whole store is deleted and rebuilt from nothing every time', 'The model is retrained'], answer: 0, why: 'The numbers must match the item.' },
      { q: 'What does an approximate index trade?', options: ['A tiny bit of accuracy for a lot of speed', 'Speed for colour', 'All accuracy for nothing', 'Memory for words'], answer: 0, why: 'It only looks in the most promising groups.' },
      { q: 'How can you search photos by typing words?', options: ['Pictures and text are embedded into one shared space', 'Every photo must first be given a written caption by a person', 'By the file name only', 'You cannot'], answer: 0, why: 'Models trained on pictures with captions do this.' },
      { q: 'In a chat assistant that answers from your documents, what do embeddings do?', options: ['Find the pieces of the documents closest to the question', 'Write the final answer word by word from the documents', 'Check the spelling of the question before anything else happens', 'Store the chat history only'], answer: 0, why: 'They are the retrieval half of RAG.' },
      { q: 'What does RAG stand for?', options: ['Retrieval-augmented generation', 'Random answer generator', 'Rapid action grid', 'Read and guess'], answer: 0, why: 'Find relevant pieces, then answer from them.' },
    ],
  },
};
