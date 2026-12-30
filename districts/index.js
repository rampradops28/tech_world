// The districts of Tech World. Each one is one technology.
// A district with `module` is built; the others stand closed ("coming soon") until their module exists.
// `wrapper` is the giant object that covers it from outside (see engine/wrappers.js: postbox, gatehouse, passport,
// envelope, hourglass, telephone, books, vault, bucket, containers, beehive, lighthouse, robot, typewriter, kettlebell,
// compass, notepad, catalogue, toolbox, or tent).
// `board` is the name in lights on the marquee board above its door.
// `map` is where its landmark stands on Rambo's adventure map (x from -32 to 32, z from -22 to 22, north is -z), in
// `region`; `line` is what Rambo says when you point at it there. Every built district gets its own city at runtime
// (engine/main.js sets its x and z), so they never get in each other's way.
// To add a district: make districts/<id>/district.js (see districts/kafka) and set `module` here.
import kafka from './kafka/district.js';
import outbox from './outbox/district.js';
import redis from './redis/district.js';
import postgres from './postgres/district.js';
import temporal from './temporal/district.js';
import s3 from './s3/district.js';
import gateway from './gateway/district.js';
import watchtower from './watchtower/district.js';
import mcp from './mcp/district.js';
import passport from './passport/district.js';
import telephone from './telephone/district.js';
import docker from './docker/district.js';
import k8s from './k8s/district.js';
import wordfactory from './wordfactory/district.js';
import learninggym from './learninggym/district.js';
import meaningmap from './meaningmap/district.js';
import memorydesk from './memorydesk/district.js';
import lookup from './lookup/district.js';
import agents from './agents/district.js';

export const DISTRICTS = [
  { id: 'gateway', wrapper: 'gatehouse', board: 'API GATEWAY', map: [-2, -14], region: 'Security',
    line: "The API Gateway! Every request walks through here first.",
    emoji: '🚪', name: 'API Gateway', tech: 'API gateway / reverse proxy',
    blurb: 'One front door for many back-end programs. The gateway routes each request by its path to the right program, and can add TLS, rate limits and request ids.',
    analogy: 'A city gate with signposts sending each visitor down the right road.', module: gateway },
  { id: 'passport', wrapper: 'passport', board: 'OAUTH2 · JWT', map: [8, -15], region: 'Security',
    line: "OAuth2 and JWT: no valid token, no entry!",
    emoji: '🛂', name: 'OAuth2 · JWT', tech: 'OAuth2 · JWT · Keycloak',
    blurb: 'Sign in once, get a signed token that says who you are and what you may do, and show it at every door. Tokens expire and can be exchanged for one addressed to another service.',
    analogy: 'Visitors get a passport with stamps (roles); guards check it at every door.', module: passport },
  { id: 'kafka', wrapper: 'postbox', board: 'KAFKA', map: [17, -2], region: 'Messaging',
    line: "Kafka! Messages go in, and nobody ever loses one.",
    emoji: '📮', name: 'Kafka', tech: 'Apache Kafka', module: kafka },
  { id: 'outbox', wrapper: 'envelope', board: 'OUTBOX · CDC', map: [17, 11], region: 'Messaging',
    line: "The outbox pattern: write it down first, then send it.",
    emoji: '📝', name: 'Outbox · CDC', tech: 'Outbox pattern · CDC (Debezium)',
    blurb: 'Save a change and the event about it in the same database transaction, then let change data capture publish the event. No change is saved without its event, and no event is sent for a change that was rolled back.',
    analogy: 'A clerk writes the record and the "send this" note together; a courier watches the notebook and carries the notes.', module: outbox },
  { id: 'temporal', wrapper: 'hourglass', board: 'TEMPORAL', map: [6, 13], region: 'Containers & Workflows',
    line: "Temporal never forgets a step, even after a crash.",
    emoji: '🧭', name: 'Temporal', tech: 'Workflow engine (Temporal)',
    blurb: 'Long-running processes written as ordinary code. The engine records every step, so a workflow survives crashes and restarts, retries failed steps and waits days if it must.',
    analogy: 'A mission board where every mission remembers its step and carries on after a power cut.', module: temporal },
  { id: 'telephone', wrapper: 'telephone', board: 'REST vs gRPC', map: [-4, -3], region: 'APIs',
    line: "REST or gRPC: a letter, or a fast phone line?",
    emoji: '📞', name: 'REST vs gRPC', tech: 'REST vs gRPC',
    blurb: 'Two ways for programs to call each other: REST sends readable JSON over HTTP, gRPC sends compact binary messages over HTTP/2 with a contract written in .proto files.',
    analogy: 'Letters in envelopes (REST) next to a fast direct phone line (gRPC).', module: telephone },
  { id: 'redis', wrapper: 'books', board: 'REDIS', map: [-13, -9], region: 'Data & Storage',
    line: "Redis! Ask for something and it's already in your hand.",
    emoji: '⚡', name: 'Redis', tech: 'Redis',
    blurb: 'An in-memory key-value store: very fast reads and writes, keys that expire on their own (TTL), and data types such as lists, sets, hashes and sorted sets.',
    analogy: 'A librarian who fetches instantly, with boxes that vanish when their timer runs out.', module: redis },
  { id: 'postgres', wrapper: 'vault', board: 'POSTGRESQL', map: [-22, -13], region: 'Data & Storage',
    line: "PostgreSQL: every tenant sees only their own rows.",
    emoji: '🏦', name: 'PostgreSQL', tech: 'PostgreSQL · multi-tenancy · row-level security',
    blurb: 'A relational database with transactions. Row-level security lets one table hold many tenants while each tenant can only see its own rows.',
    analogy: 'Safe-deposit boxes where each tenant\'s key opens only their own boxes.', module: postgres },
  { id: 's3', wrapper: 'bucket', board: 'S3 STORAGE', map: [-24, -2], region: 'Data & Storage',
    line: "S3 storage: buckets and buckets of files.",
    emoji: '📦', name: 'S3 Storage', tech: 'S3 object storage · signed URLs',
    blurb: 'Files stored as objects in buckets. A signed URL lets a browser upload or download one object directly, for a limited time, without the server touching the bytes.',
    analogy: 'A warehouse where visitors with a time-limited pass load their own boxes.', module: s3 },
  { id: 'docker', wrapper: 'containers', board: 'DOCKER', map: [-18, 10], region: 'Containers & Workflows',
    line: "Docker: boxes that run the same on any machine.",
    emoji: '🚢', name: 'Docker', tech: 'Docker · containers · Compose',
    blurb: 'A container packs a program with everything it needs, so it runs the same everywhere. Compose starts a set of containers together from one file.',
    analogy: 'Ships carrying identical containers, with Compose as the harbour plan.', module: docker },
  { id: 'k8s', wrapper: 'beehive', board: 'KUBERNETES', map: [-7, 12], region: 'Containers & Workflows',
    line: "Kubernetes keeps every worker busy, and restarts the ones that fall.",
    emoji: '🏗️', name: 'Kubernetes', tech: 'Kubernetes · Jobs · Kueue',
    blurb: 'Kubernetes keeps containers running on a cluster: it restarts failed pods, runs batch Jobs and separates teams with namespaces. Kueue queues Jobs fairly when capacity is short.',
    analogy: 'Workers (pods) doing tasks (Jobs), a queue line (Kueue) and fenced zones (namespaces).', module: k8s },
  { id: 'watchtower', wrapper: 'lighthouse', board: 'OPENTELEMETRY', map: [27, -12], region: 'Messaging',
    line: "OpenTelemetry shows every request's footprints.",
    emoji: '🔭', name: 'OpenTelemetry', tech: 'OpenTelemetry · traces · logs · metrics',
    blurb: 'Traces follow one request across programs, logs record what happened, and metrics count how much and how fast. One request id ties them together.',
    analogy: 'Footprints of a request\'s path, a diary of events and gauges on the wall.', module: watchtower },
  { id: 'mcp', wrapper: 'robot', board: 'MCP', map: [6, -4], region: 'APIs',
    line: "MCP: AI agents picking the right tool for the job.",
    emoji: '🤖', name: 'MCP', tech: 'MCP (tools for AI agents)',
    blurb: 'The Model Context Protocol lets an AI agent discover the tools a server offers and call them with structured inputs, the same way for every server.',
    analogy: 'Robots picking tools from a labelled toolbox to do a job.', module: mcp },
  { id: 'wordfactory', wrapper: 'typewriter', board: 'WORD FACTORY', map: [-9.5, -16.5], region: 'AI',
    line: "The Word Factory! See how an AI writes, one word at a time.",
    emoji: '✍️', name: 'Word Factory', tech: 'Language models (LLMs)',
    blurb: 'A language model writes by guessing the next word (token) from the odds it learned from text, picking one, and doing it again. Temperature, the context window and training all change what it writes.',
    analogy: 'A factory belt where a big machine guesses each next word tile and a lucky wheel picks one.', module: wordfactory },
  { id: 'learninggym', wrapper: 'kettlebell', board: 'LEARNING GYM', map: [-16, -14.5], region: 'AI',
    line: "The Learning Gym! Watch a model learn from examples.",
    emoji: '🏋️', name: 'Learning Gym', tech: 'How models are trained',
    blurb: 'A model learns from examples with the right answers: it guesses, measures its mistake and nudges its weights, over and over. Learning rate, test data, overfitting and the quality of the data all decide how well it learns.',
    analogy: 'A gym where a model practises sorting sweet fruit from sour, turning its knobs a little after every mistake.', module: learninggym },
  { id: 'meaningmap', wrapper: 'compass', board: 'MEANING MAP', map: [-27.5, -14], region: 'AI',
    line: "The Meaning Map! Words become numbers, and close means similar.",
    emoji: '🧭', name: 'Meaning Map', tech: 'Embeddings',
    blurb: 'An embedding turns a word, a sentence or a picture into a list of numbers, so that things with similar meanings get similar numbers. That lets a computer search by meaning instead of by matching words, group things and do word sums.',
    analogy: 'A giant map where every word has its own spot: cat sits by kitten, cake by candy, and a search finds the spots nearest to what you mean.', module: meaningmap },
  { id: 'memorydesk', wrapper: 'notepad', board: 'MEMORY DESK', map: [-21.5, -18.5], region: 'AI',
    line: "The Memory Desk! See what a chat assistant really remembers.",
    emoji: '🗂️', name: 'Memory Desk', tech: 'Context window and memory',
    blurb: 'A chat model remembers nothing by itself: for every reply the app resends the conversation, and only as many tokens as fit in the context window. Pinned instructions, summaries and long-term memory decide what it can still see.',
    analogy: 'A desk with room for only so many paper cards: the oldest slide into the bin, a summary pad squeezes them, and a filing cabinet keeps facts between chats.', module: memorydesk },
  { id: 'lookup', wrapper: 'catalogue', board: 'LOOKUP LIBRARY', map: [-28, -7.3], region: 'AI',
    line: "The Lookup Library! See how an AI looks things up before it answers.",
    emoji: '📚', name: 'Lookup Library', tech: 'Retrieval (RAG)',
    blurb: 'A model only knows its training text. To answer from your own or newer documents, the app first searches them for matching passages, puts those in the prompt, and the model answers from them and cites them, or says "I don\'t know".',
    analogy: 'A library where a cart fetches the best-matching cards from the catalogue drawers, and the model answers only from the cards on its desk.', module: lookup },
  { id: 'agents', wrapper: 'toolbox', board: 'AGENT WORKSHOP', map: [9, 2.8], region: 'AI',
    line: "The Agent Workshop! Watch an AI agent use tools to get a job done.",
    emoji: '🛠️', name: 'Agent Workshop', tech: 'AI agents',
    blurb: 'An AI agent is a language model in a loop with tools: it decides the next step, calls a tool, reads the result and goes round again until the goal is done. Plans, errors, step limits, asking before risky actions and prompt injection decide how well and how safely it works.',
    analogy: 'A workshop where a little robot walks to a wall of tools, brings back what it finds, pins it to its scratchpad and ticks off its plan.', module: agents },
];
