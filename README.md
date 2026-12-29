# 🌍 Tech World

A bright cartoon 3D world you walk through to learn the technologies behind modern systems. Each **district is one technology**. From outside, a district is one giant everyday object that says what its technology does, with the technology's name in chasing coloured lights on a marquee board above its door. Walk in and you are under its roof, in a big lit hall with the district inside: each building in it is one of that technology's ideas. At the front of it is Rambo's classroom.

At every door stands **Rambo** 🕰️, the world's clock guide. Pick a level on Rambo's level board (Basic, Intermediate or Advanced), and Rambo comes to stand in front of you and explains each idea with an animated diagram. Then you try it for real in the district's **Control Room**.

Built so far: **📮 Kafka (Post Office City)**. The other 12 districts stand closed ("coming soon"), each with its name in lights and its own Rambo at the door.

| District | From outside | Why |
|---|---|---|
| 📮 Kafka | a giant red post box | messages are posted and kept |
| 🚪 API gateway | a castle gatehouse with towers and a drawbridge | one front door for everything |
| 🛂 OAuth2 · JWT | a giant passport book standing up | your token is your passport |
| 📝 Outbox · CDC | a sealed envelope, with a paper plane flying round it | the change and its "send this" note go together |
| 🧭 Temporal | an hourglass | workflows that wait hours or days and carry on |
| 📞 REST vs gRPC | a rotary telephone with a curly cord | programs calling each other |
| ⚡ Redis | a stack of books with a lightning bolt through it | the library that fetches instantly |
| 🏦 PostgreSQL | a stone bank with columns and a round vault door | rows kept safe, each tenant's box locked |
| 📦 S3 | a bucket full of files and boxes | S3 stores files in buckets |
| 🚢 Docker | a tower of shipping containers | a container packs a program with what it needs |
| 🏗️ Kubernetes | a beehive with glowing hexagon cells and bees | the cells are pods; the hive keeps them running |
| 🔭 OpenTelemetry | a lighthouse whose beam sweeps the world at night | watching everything from above |
| 🤖 MCP | a giant robot sitting down, door in its chest | robots using tools |

There are no logos (no whale, ship's wheel, elephant or cube): the shapes are generic. At night their lamps, windows, cells and eyes light up.

## Run it

Double-click **`start.bat`** (or run `./start.sh`), then open **http://localhost:8765**. It runs `serve.py`, a small local server that tells the browser not to keep old copies, so a normal refresh always shows the latest version.

The page has to be served: browsers do not load JavaScript modules from a file opened with a double-click. It needs only Python, and no internet: three.js is in `lib/`.

It opens in dark outer space: twinkling stars, the Moon and a realistic Earth (seas that catch the sun, continents, soft clouds, a dark night side), all drawn in code. Click the Earth and Rambo flies in to ask: *Do you want to explore Tech World?* Say **Yes** and Rambo snaps its fingers; the Earth spins up smoothly while you glide down to its surface, the screen fades to white through the clouds, and you land at Rambo's adventure map.

(**Not yet** lets you look a little longer; **Skip intro** goes straight to the map.) The cities and the map are built, and their shaders compiled, while the intro plays.

## Rambo's adventure map

There is no big shared world to walk across: you travel by map. A paper map lies on a wooden table and fills the screen, seen almost straight from above. Rambo hops in, snaps its fingers, and the map unrolls. On it, every technology is a little landmark (its giant object in miniature) in a region: Gate Ridge, Data Hills, Talk Town, Message Coast and Run Valley, with roads, a river, the Byte Sea and named stops such as Request Square and the Bridge of Bytes.

- Point at a place: it bounces, a note says what it is (open or not, visited, badges), and Rambo says a line about it.
- Places still being built stand in mist ("not explored yet"). Click one and Rambo says it is coming.
- Click an open place: Rambo jumps up, flies straight across the map to it and dives in through its door, with the camera gliding down after it. A snap covers the screen, and you land on the city's plaza, in front of its giant object. Walk in through its door.
- In a city, **M** or the **🗺️ Map** button brings the map back with a snap. On the map, **M**, **Esc** or **⬅ Back** returns you to the city you came from.

Every built district is a city of its own: its giant object on a paved plot, a ring road, a plaza at the door with a welcome sign, a fountain, lamps and trees, and its own sky and clouds. Places you have been get a flag on the map.

## Day and night

The buttons at the bottom left (or **N**) switch between ☀️ **Day**, 🌙 **Night** and 🕒 **Auto**, which follows your computer's clock (night from 18:30 to 6:30). Your choice is remembered. At night the sky turns dark blue with twinkling stars and a moon, the moon lights the world (and casts the shadows), the street lamps throw warm pools of light, and lamps, windows, LEDs and the marquee bulbs glow brighter.

## Rambo's classroom

Walk in through the big door and Rambo asks: **🏫 Classroom** or **🔬 Lab**? (Or just look around.)

- **The classroom** is at the front, like a school room: a chalkboard on the back wall, Rambo as the teacher beside it, three rows of desks and benches, a few cartoon classmates (they look about and put their hands up now and then), a wall clock that keeps your time, and posters.
- **Pick your bench.** Point at a free seat (it lights up) and click it to sit, facing the board; you can still look round with the mouse. **Esc** or **🚶 Stand up** gets you up, and you can change seats any time.
- **The board** shows the levels first (the same entry checks as below). Choose one and its topics go up, each with ✅ once you have had it. Click a topic and Rambo goes to the board, points and explains it: the definition is written in chalk, with the analogy, and the topic's animated diagram beside it. Rambo says it in the speech bubble (and out loud with **V**). Under it: **◀ Topics**, **🔬 Practical**, **💻 Code** (the real code, on the board) and **Next**.
- **🔬 Practical** opens the lab door beside the board: Rambo takes you into the district itself, to where the idea can be seen working, its card opens and an experiment that only adds something runs by itself (more producers, a burst of parcels, another truck, ...); a switch (keys on/off, a broker crash, acks) waits for you to press it on the card. **🎒 Back to class** (or Esc) brings you back to your bench. A topic you have seen in the lab gets a 🔬 on the board.
- **📝 Class test.** When every topic of the level is ✅, the board offers the level's quiz.
- **The lab** is the district, as it always was, with the Control Room on the right; the classroom is back through the door marked 🏫.

Under the roof you see a lined hall with a ceiling and hanging lamps, never the sky; the roof casts no shadow inside, so the district stays in the sun. A district gets a classroom by giving its module a `classroom` (see the district pattern below); the room, the board and the teaching are in `engine/classroom.js`.

## How learning works

1. **Choose a level** on the level board (talk to Rambo with **E**, point at the marquee board or the green sign beside the door, or press **L**). In the classroom, these open the chalkboard instead.
   - 🌱 **Basic**: what Kafka is: producers, topics, partitions, offsets, consumers and retention.
   - 🚀 **Intermediate**: keys and ordering, consumer groups, committed offsets, lag, rebalancing and delivery guarantees.
   - 🧠 **Advanced**: brokers, replication and failover, scaling out, producer acks and min.insync.replicas.
2. **Entry check.** Basic is always open. Intermediate starts with a 5-question "choose the best answer" check (pass with 4) drawn from the Basic questions. Advanced starts with 6 questions (pass with 5) from Basic and Intermediate. Each answer shows why it is right. If you fail, you can take the level below first or try the check again. A passed check is remembered, and passing a level's quiz opens the next level without its check.
3. **Lesson.** In the classroom, Rambo teaches it at the board (above). Outside it, with **T**, Rambo walks over and stands in front of you; the camera flies to each part of the district; a card shows the idea with an animated diagram, a plain explanation, what it is in the city, real code, and a **Try it** button that runs the experiment in the world. Rambo says the key point in a speech bubble (and out loud if you turn the voice on with **V**).
4. **Experiment.** The city and the Control Room change with the level: Basic shows only producers, belts and trucks; Intermediate adds coloured keys, the committed-offset flags, lag, rewind and a second group; Advanced adds the broker towers with leader and follower cables, crashes, more partitions, acks and min.insync.replicas. Changing level starts the simulation afresh.
5. **Challenges and quiz.** Each level has its own challenges (they tick themselves off as you do them) and a quiz of 6 random questions from that level's pool; 5 right earns the level's badge.

Progress (level, cards read, lessons, checks, challenges, quiz scores, badges) is kept in the browser's localStorage.

## Controls

| Key | Does |
|---|---|
| W A S D, mouse | walk and look (click the world first) |
| Shift | run |
| E | talk to Rambo, or read the card of what you point at (or click it while the mouse is free) |
| click | in the classroom: sit at the bench, or press the board's button, you point at |
| L | level board |
| T | lesson for the level you are on |
| Q | quiz for the level you are on |
| ← → / Enter | previous / next step in a lesson |
| V | Rambo's voice on or off (off at first) |
| M | Rambo's map (and back to the city from the map) |
| N | day, night or auto (follows your clock) |
| G | graphics quality: Ultra, High, Medium, Low |
| Esc | free the mouse (for the Control Room), close a card, leave a lesson, stand up from a bench, or go back to class from a practical |

## About Rambo

Rambo is an original character made for Tech World: a small round orange clock with a gold rim, a clock-dial face with expressions (happy, talking, surprised, wink, blink), waving arms and little legs. It is built in code in `engine/guide.js`; change `GUIDE.name` there to rename it everywhere. The voice uses the browser's own speech (`speechSynthesis`), so it sounds different on each computer.

## Graphics

A clear blue sky with puffy clouds by day and a starry one with a moon by night, soft cartoon shading (three.js toon materials with a smooth light ramp), clean bright colours, soft sun shadows, and gentle reflections on glass and metal. Every texture is drawn in code, so there are no image files.

**Texture and normal maps.** Surfaces have a texture (colour) and a normal map (relief), both drawn in code. The normal maps are made the standard way, from a height picture (`normalFrom` in `engine/textures.js`: the slope at each pixel, from a Sobel filter, stored as a direction in RGB):

- the ground: a lawn of tiny blades, slabs with sunk joints, stony tarmac, concrete with saw cuts;
- the giant objects, each by what it is made of (`SURFACE` in `engine/wrappers.js`): painted metal, cut stone (vault, gatehouse), corrugated ribs (containers), book cloth (books, passport), paper (envelope), wood (hourglass, beehive); shiny metal gets brushed metal;
- the district's buildings: painted metal, and brushed metal on chrome and steel;
- the map: paper fibres and the creases where it was folded, and wood grain on the table.

They are laid on by box mapping (`addSurfaceDetail` in `engine/helpers.js`): texture coordinates come from each point's position in world units, so a texture keeps one size on every part, big or small.

**Ambient occlusion** (GTAO) puts soft shade in corners, under things and where parts meet: in the cities on High and Ultra, and on the map on every quality but Low.

**Ray-traced reflections** (Ultra only): glass, water, chrome and other shiny metal reflect what is around them. Browsers have no hardware ray tracing (WebGL has none), so this is screen-space ray tracing: from each shiny pixel a ray is marched through the picture's depth to find what it would reflect (`SSRPass`, from three.js, in `lib/addons`). It only reflects what is on screen, and it is slow, so the frame-rate watcher never picks Ultra and never drops you out of it.

| Quality | What is on | Measured on Intel Iris Xe, 1400×820 |
|---|---|---|
| Ultra | High, plus ray-traced reflections and SMAA | about 10–12 fps |
| High | shadows, ambient occlusion, bloom, 4× antialiasing | about 18–25 fps |
| Medium | shadows, bloom, 2× antialiasing | about 27–40 fps |
| Low | none of these | about 50–58 fps |

(The ranges are from runs with the computer busy and idle.) Integrated graphics start on Medium, others on High. If the frame rate stays under 26 it steps down by itself (never into or out of Ultra), and G changes it by hand (your choice is remembered).

To keep it fast, everything in a district that never moves is merged into a few meshes (`bake()` in `engine/helpers.js`), and invisible proxy boxes stand in for merged buildings when you point at them. Gate guides far away are not drawn. Shaders compile in the background while the start screen is showing.

## Folder layout

```
index.html               the page and its overlays
engine/                  shared by every district
  main.js                shows the intro, then the map; builds each city, its wrapper, district and door guide;
                         runs the loop
  advmap.js              Rambo's adventure map: the paper (drawn in code), landmarks, Rambo's flight into a place
  intro.js               the space intro: stars, the Moon and the Earth drawn in code, Rambo's question, the dive
  snap.js                Rambo's finger snap: its sound (made in the browser) and the burst that wipes the screen
  wrappers.js            the giant object over each district (post box, vault, lighthouse, ...), its board, and its
                         inside (lining, ceiling, hanging lamps)
  tent.js                the big-top tent (still a wrapper you can choose), the board's lettering, and the
                         chasing bulbs (one instanced mesh for every board)
  render.js              renderer, day and night sky (stars, moon), shadows, reflections, ambient occlusion, bloom,
                         quality levels, day/night/auto
  guide.js               Rambo: the model, face expressions, gestures, standing at the gate or in front of you
  classroom.js           Rambo's classroom: the room, the chalkboard (drawn on a canvas, clicked by where you point),
                         benches, classmates, the practical in the lab, and the choice at the door
  diagram.js             a small kit for the animated SVG diagrams on cards (boxes, arrows, parcels, belts, movers)
  ui.js                  level board, entry checks, lessons, cards, speech bubble and voice, Control Room panel,
                         challenges, quiz, toasts
  textures.js            surfaces drawn in code: concrete, asphalt, brick, cardboard, glass facades, ...
  world.js               the land round each city: grass, ring road, plaza, fountain, signs, trees, lamps, clouds
  player.js              walking, collisions, lesson camera flights
  labels.js              text in 3D (labels that face you, flat signs)
  helpers.js             cartoon materials, boxes, signs, trees, fences, lamps, cables, smoke, bake(), proxy()
  progress.js            saved progress, levels
  style.css
districts/
  index.js               the list of districts: position, name, technology, blurb
  kafka/
    content.js           WHAT YOU READ: cards, the three levels (lesson steps and what Rambo says, challenges,
                         entry checks, badges) and the question pools (plain data)
    diagrams.js          WHAT EACH CARD DRAWS: one animated diagram per card
    district.js          WHAT HAPPENS: the simulation, the levels, the Control Room, where everything stands
    models.js            WHAT YOU SEE: factories, hall, conveyors, parcels, towers, trucks
lib/three.module.js      three.js r171 (MIT, see lib/THREE-LICENSE)
lib/addons/              three.js add-ons used: post-processing passes, rounded boxes, geometry merging
```

## The district pattern (Kafka is the template)

Every district follows the same shape, so a new one copies `districts/kafka/`:

1. **`content.js`: plain data, easy to review and correct**
   - `name` and `greeting` (what Rambo says when you arrive; `{guide}` becomes the guide's name).
   - `cards`: one per idea, each with `emoji`, `title`, `term`, `what` (the real definition), `analogy` (what it is in the city), `example` (real code or config), `tryIt`, and optionally `act: { a, label }`, the Control Room action its **Try it** button runs.
   - `levels.basic`, `levels.intermediate`, `levels.advanced`, each with `blurb`, `badge`, `lesson` (steps: `card`, camera `pos` and `look` in the district's own coordinates, and `say`, Rambo's line), `challenges` (each with a `check(stats)` that reads the live stats) and, above Basic, `check: { from, count, pass }` for the entry check.
   - `quiz.basic`, `quiz.intermediate`, `quiz.advanced`: question pools with `options`, the `answer` index and `why`. The level quiz draws 6 from its own pool; entry checks draw from the pools in `check.from`. Options are shuffled each time.
2. **`diagrams.js`**: `diagrams[cardId]()` returns an SVG built with `engine/diagram.js`. A card without a diagram simply shows none.
3. **`models.js`**: functions that build the district's objects. Each calls `bake()` on its static parts before returning; anything that changes later (a material that changes colour, a moving belt, a waving flag) keeps working or sets `userData.keep`.
4. **`district.js`: exports `{ content, diagrams, build(ctx) }`**, and optionally `classroom` for Rambo's classroom at the front: `room: { x0, x1, back, front, door, lab }` (where it stands in the district's coordinates, the board on the `back` wall, the front door's x and the lab door's x in the back wall), `posters` (lines for its posters) and `labLook` (where you look on entering the lab). The practical of a topic flies to the camera `pos` and `look` of its lesson step. `build` returns an object with:
   - `level` and `setLevel(level)`: shows what the level needs and starts the simulation afresh
   - `update(dt)`: runs every frame
   - `mountPanel(el)` / `refreshPanel()`: the Control Room for the current level
   - `action(name, data)`: a Control Room action (also used by the cards' Try it buttons)
   - `stats`: what the challenges check

   `ctx` gives it `group` (its origin is the plot's centre; +z faces the entrance), `groundY` (the top of the plot's paving), `helpers`, `makeLabel`, `makeTextPlane`, `addCollider(x1, z1, x2, z2)` (returns the box; set `.off` to let people through), `addInteractable(object, cardId)`, `removeInteractable(object)`, `noAO(object)` and `toast(message, kind)`.
5. **Register it** in `districts/index.js` by importing it and setting `module:` on its entry. Its wrapper opens a door, and its door guide and level sign appear by themselves. `wrapper:` there picks the giant object it hides in (any kind in `engine/wrappers.js`, or `tent`), and `board:` is the name in lights above the door. `map:` places its landmark on Rambo's map (x from -32 to 32, z from -22 to 22), and `line:` is what Rambo says about it there; a road to it can be drawn by adding it to `ROADS` in `engine/advmap.js`. A new wrapper is one entry in `KINDS` in `engine/wrappers.js`: it must cover the 65 × 55 plot and keep the door at the front.

The plot is 60 × 50 units, its entrance is on the +z side, and the map's travel lands you on the plaza in front of it.

## Kafka: what is simplified

The Kafka district runs a small simulation, not real Kafka. It keeps the rules that matter for learning:

- `partition = hash(key) % partitions`; keyless messages stick to one partition for a few messages, then move on (like the sticky partitioner)
- one consumer per partition within a group; extra consumers sit idle; range assignment; a short pause on rebalance
- each group has its own committed offsets; rewind moves them to the earliest kept message
- retention deletes the oldest messages (12 per partition here) whether they were read or not
- replication factor 2: if the leader's broker fails, the follower becomes leader; with both down the partition goes offline and producers keep its messages and retry
- `acks=1`: a message lives only on the leader for about 2 seconds; if the leader crashes in that time, it is lost (its offset is given to the next message). `acks=all` (the default): nothing acknowledged is lost
- `min.insync.replicas=2` with `acks=all`: a partition with only one copy in sync refuses writes (NotEnoughReplicas) and producers retry
- partitions can be added but not removed

Left out on purpose: batching, idempotence and transactions (explained on the delivery card, not simulated), compaction, the controller and KRaft, the high watermark (here consumers may read a message before it is copied), and preferred-leader election (a restarted broker comes back as a follower).
