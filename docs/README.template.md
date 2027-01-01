<p align="center">
  <img src="docs/img/mark.svg" width="96" alt="Alibi logo: a tick through three solid points, with a hollow fourth point" />
</p>

<h1 align="center">Alibi</h1>

<p align="center">
  <strong>Public checks for AI agents that prove they could have found it before they say "nothing found".</strong><br/>
  Every "clear" needs an alibi.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Telegraph-{{LIVE}}%20of%20{{TOTAL}}%20approved-6a2cf0" alt="{{LIVE}} of {{TOTAL}} approved on Telegraph" />
  <img src="https://img.shields.io/badge/tests-{{TESTS}}%20passing-0d7a5c" alt="{{TESTS}} tests passing" />
  <img src="https://img.shields.io/badge/Node-22-c9d1e0" alt="Node 22" />
  <img src="https://img.shields.io/badge/updated-{{UPDATED_BADGE}}-c9d1e0" alt="Updated {{UPDATED}}" />
</p>

<p align="center">
  <a href="https://alibi.linoxbt.tech">Live app</a> ·
  <a href="https://youtu.be/j5O_9TqUGYw">Demo video</a> ·
  <a href="#score">Scorecard</a> ·
  <a href="evidence/">Evidence</a> ·
  <a href="docs/SPEC.md">Build spec</a>
</p>

<p align="center">
  <a href="https://youtu.be/j5O_9TqUGYw"><img src="demo/thumbnail.png" width="640" alt="Demo video on YouTube, 3 minutes 56 seconds: It said clear. It could never find it." /></a><br/>
  <sub>Demo video, 3:56, on YouTube. The same file is in <a href="demo/alibi-demo.mp4">demo/alibi-demo.mp4</a>.</sub>
</p>

---

Alibi is a set of {{TOTAL}} miners on the [Telegraph](https://anjoman.ai) network. A miner is a public web service
that answers one kind of question for AI agents: is this company on a sanctions list, does this domain have an MX
record, is this transaction confirmed, what is this CVE's score. {{LIVE}} of the {{TOTAL}} passed the network's entry
test and answer questions today.

Every answer carries an **alibi**. Before a check is allowed to say "not listed", "clear" or "not found", the same run
must find 3 entries known to be in the source and leave 1 harmless entry alone. If it misses even one, the answer is
`cannot_clear` with a plain reason, never a false "no".

Built for Telegraph Hackathon Season II, Part 2. All {{LIVE}} approved miners were filed as entries on 1 January 2027
([receipts](evidence/submission/receipts/)).

## Contents

- [The problem](#the-problem)
- [What Alibi does](#what-alibi-does)
- [Proven on the Telegraph network](#proven-on-the-telegraph-network)
- [Quick start](#quick-start)
- [How it works](#how-it-works)
- [Rules the code keeps](#rules-the-code-keeps)
- [Score](#score)
- [The checks](#the-checks)
- [Points lost](#points-lost)
- [Development](#development)
- [Verification status](#verification-status)
- [Hackathon criteria](#hackathon-criteria)
- [Documentation](#documentation)
- [Licence](#licence)

## The problem

A lookup that finds nothing looks exactly like a lookup that is broken. Both come back empty.

In 2019 Apple paid OFAC $466,912 because its screening tool missed a company on the US sanctions list. The list
wrote the name as "SIS d.o.o."; Apple's records wrote "SIS DOO". The tool compared the two, saw no match, and cleared
it ([OFAC's notice](https://ofac.treasury.gov/media/25931/download)). Nothing in the tool's answer showed that it
could not see past two dots.

AI agents now ask these questions thousands of times a day, and they act on the answer. A feed that is down, a parser
that drops a field, or a matcher that trips on punctuation all return the same thing: nothing found. The agent has no
way to tell "clear" from "could not check".

Alibi makes the difference visible in every reply.

## What Alibi does

| Capability | What it means |
| --- | --- |
| **Planted controls** | Each question is sent to the source together with 3 entries known to be there right now, written the way the question is written (same dots, case and word order). |
| **A harmless control** | One made-up entry goes in too. If the lookup matches it, the matcher says yes to everything, and the answer is refused. |
| **A blind lookup** | The question and the 4 controls go through one function in a shuffled order. The lookup is never told which one is the real question. |
| **Cannot clear, never a false no** | If any control is missed, or the source is down, the answer is `status: "cannot_clear"` with `null` in place of the verdict and a plain reason. It is never turned into `false` or `0`. |
| **Replayable proof** | The reply names the source, the source's own date, the controls used, how many were caught, the seed and the time taken. The same question and source date give the same controls. |
| **The intent's own fields** | Each reply returns the exact field names of the Telegraph intent it serves, at the top level, with HTTP 200 for every question it understood. |
| **No model in the answer** | Every answer comes from a public source and code. No AI model decides anything. |
| **A second source or a last good copy** | Where the first source fails, the check falls back to a second source or the last good download, and says so in the reply. |
| **A page anyone can use** | The base address serves a page that runs every check in a browser and lays out the proof next to the answer. |

## Proven on the Telegraph network

{{LIVE}} checks passed the network's entry test. The network asks each miner graded questions it has not seen before
and approves it only if enough answers are right. Every verdict below is saved with the command that read it.

| Step | Evidence |
| --- | --- |
| First miner, alibi-sanctions (7579), approved on its third try: 4 of 5 graded answers | [verdict](evidence/registrations/alibi-sanctions-approved.json) |
| {{LIVE}} of {{TOTAL}} miners approved by 1 January 2027 | [miner table](#the-checks), [registrations](evidence/registrations/) |
| 0 of 20 new inputs cleared by mistake on each approved miner (40 for sanctions) | [quality runs](evidence/quality/) |
| The same 320 inputs asked again of the hosted service on 1 January: 312 right and 2 wrong answers, then after fixing both, 315 right, 0 wrong answers, 5 refusals | [first rerun](evidence/raw/quality/live-all-2027-01-01.txt), [after the fixes](evidence/raw/quality/live-all-2027-01-01-after-fix.txt), [points lost](#points-lost) |
| 4 questions asked through Telegraph MCP on 31 December and 1 January, paid from the account with the balance before and after | [mcp/03](evidence/raw/mcp/03.txt), [mcp/04](evidence/raw/mcp/04.txt) |
| {{LIVE}} hackathon entries filed, each signed by the wallet that registered the miner, {{LIVE}} of {{LIVE}} accepted | [receipts](evidence/submission/receipts/) |

## Quick start

### Try it in the browser

Open <https://alibi.linoxbt.tech>. Type a company name into the box at the top, or pick any of
the {{TOTAL}} checks further down, press **Fill an example** and **Run check**. It works on a phone.

![The Alibi page](docs/img/alibi-page.png)

### Ask a check from a terminal

```bash
curl -s "https://alibi.linoxbt.tech/sanctions?name=Karner%20doo%20Ljubljana"
```

```json
{
  "name": "Karner doo Ljubljana",
  "matched": true,
  "matches": ["KARNER D.O.O. LJUBLJANA"],
  "status": "found",
  "summary": "Karner doo Ljubljana matches KARNER D.O.O. LJUBLJANA on US OFAC SDN. A name match is not proof it is the same person or company.",
  "alibi": {
    "source": "US OFAC SDN, US OFAC non-SDN, UN Security Council, UK Sanctions List, EU Financial Sanctions",
    "as_of": "Wed, 16 Dec 2026 17:00:58 GMT",
    "planted": 3,
    "caught": 3,
    "dud_ignored": true,
    "seed": 261708506,
    "ms": 108
  }
}
```

The same service also answers at <https://alibi-sanctions-production.up.railway.app>, the address registered on the Telegraph network.

The dots were left out on purpose. It is the same mistake as the Apple case, and the check still finds the name.

### Run it on your own machine

Requires Node.js 22 and git.

```bash
git clone https://github.com/linoxbt/Alibi && cd Alibi
npm ci
npm run lists      # downloads the four sanctions lists into data/
npm start          # serves every check and the page on http://localhost:8787
npm test           # {{TESTS}} tests
```

## How it works

### The path of one question

```mermaid
flowchart LR
  A["AI agent"] -- "question" --> T["Telegraph network<br/>routes to a miner"]
  T -- "GET /sanctions?name=..." --> R["Route<br/>src/server.ts"]
  R --> W["withAlibi<br/>src/alibi.ts"]
  W -- "3 planted entries<br/>+ 1 harmless entry" --> B["Shuffled batch<br/>question + 4 controls"]
  B --> L["One lookup path<br/>src/miners/*.ts"]
  L <--> S[("Public sources<br/>sanctions lists, NVD, DNS,<br/>chain nodes, registries")]
  L --> V{"3 of 3 caught and<br/>harmless one left alone?"}
  V -- "yes" --> F["found or clear"]
  V -- "no, or source down" --> C["cannot_clear<br/>with a reason"]
  F --> T
  C --> T
```

Each miner is one file in `src/miners/` that exports a `Check` with four parts and nothing else:

| Part | Job |
| --- | --- |
| `lookup(q)` | Asks the source. The question and the controls all go through it. |
| `plant(q, n, seed)` | Picks `n` entries known to be in the source right now, written in the question's style. |
| `dud(q, seed)` | Makes one harmless input that must not match. |
| `asOf()` | Reads the source's own date, so the reply can say how fresh it is. |

`withAlibi` in `src/alibi.ts` runs the batch and decides the status. No miner decides its own status.

### The reply

| Field | What it holds |
| --- | --- |
| The intent's fields | Named exactly as the Telegraph intent names them, flat at the top level |
| `status` | `found`, `clear` or `cannot_clear` |
| `summary` | One plain sentence a person can act on |
| `alibi.source`, `alibi.as_of` | Where the answer came from and the source's own date |
| `alibi.planted`, `alibi.caught` | Controls planted and controls found |
| `alibi.dud_ignored` | Whether the harmless control was left alone |
| `alibi.controls`, `alibi.seed` | The controls used and the seed that picked them, so the run can be replayed |
| `alibi.ms` | Time taken |

### What a run looks like

![A transaction lookup with its exhibits](docs/img/alibi-console.png)

## Rules the code keeps

Each rule is enforced in code and attacked by a named test.

| ID | Rule | Enforced by | Tests |
| --- | --- | --- | --- |
| R-1 | **No clear without an alibi.** "Clear", "not found" or 0 only when 3 of 3 controls were caught and the harmless one was left alone | `withAlibi`, `src/alibi.ts` | "one missed control is enough to refuse", "too few controls is a refusal" |
| R-2 | **Could not check stays could not check.** A dead source gives `cannot_clear`, `null` and a reason, never `false` or `0` | `withAlibi` and every route | "a dead source is refused, not cleared" |
| R-3 | **The lookup is blind.** One function, one path, a shuffled batch; controls copy the question's style | `withAlibi`, `src/names.ts` | "a control copies the query's habits", "a control drops dotted initials whole" |
| R-4 | **A broken matcher is caught.** One that never matches misses the controls; one that always matches trips on the harmless entry | `withAlibi` | "a broken matcher is never allowed to clear", "a matcher that says yes to everything is refused" |
| R-5 | **Runs can be replayed.** The seed comes from the question and the source date | `seedOf`, `rng` in `src/alibi.ts` | "the same question gets the same controls" |
| R-6 | **No code recognises a test input.** The only fixed list is `src/known-harmless.ts`, for hashes such as the empty file, each with a reason a reader can check | review, `src/known-harmless.ts` | `test/hash.test.ts` |
| R-7 | **Stale lists are refused.** A sanctions list more than 72 hours past its last good download counts as down | `src/lists.ts` | `test/lists.test.ts` |
| R-8 | **Every answer has the contract's shape.** HTTP 200 for every question the route understood, 400 only for input that makes no sense | routes in `src/server.ts` | `test/shapes.test.ts` |
| R-9 | **Every number has a proof.** Proofs are saved by the recorder with the command, output, time, commit and a fingerprint; a changed raw file fails the build | `scripts/evidence.mjs` | `npm run evidence` |

### What Alibi assumes

- **The sources are honest and current.** Alibi shows each source's own date; it cannot know about an entry the source
  has not published yet.
- **A name match is not proof of identity.** The sanctions check says so in every match.
- **Controls test the shapes they are built from.** A listed name of one word with other words around it is a shape
  the controls do not cover; the miss is counted under [Points lost](#points-lost).
- **Our own tests do not predict the network's graders.** Several miners passed 20 of 20 of our inputs and still
  failed the graded test. Both results are kept.

## Score

{{SCORE_TABLE}}

## The checks

{{MINER_TABLE}}

What each one answers and where it reads from:

{{CHECKS_TABLE}}

## Points lost

{{MISSES}}

## Development

### Repository layout

```
src/alibi.ts          the alibi: blind batch, controls, status (pure, no I/O)
src/miners/           one file per check: lookup, plant, dud, asOf
src/names.ts          one name normaliser and one style copier for list screening
src/lists.ts          sanctions list freshness
src/known-harmless.ts the only fixed list: harmless hashes with a reason each
src/server.ts         every route, plus /health
src/console.ts        the page at the base address
public/index.html     the page itself, plain HTML, CSS and JavaScript
scripts/              list download, YAML builder, evidence recorder, register and submission tools
test/                 unit tests and the 20-input runs used for each miner
evidence/             every proof: quality runs, registrations, MCP records, submission receipts
yaml/                 the miner files registered on Telegraph
demo/                 the demo video, and in demo/make the files that build it
docs/                 build spec, page notes, demo notes
```

### Quality

- **Tests:** `npm test` runs {{TESTS}} tests. `npm run types` type-checks the code with strict TypeScript.
- **Evidence:** `npm run evidence` fails if a raw proof changed after it was recorded, if a result has no proof, or
  if anything looks like a secret.
- **Words:** `npm run words` fails on any entry in `banned-words.json` in the README, docs, YAML, page or
  submission answers.
- **Before each miner went live:** controls run against the live source, the lookup broken on purpose in a test, and
  20 new inputs it had not seen (8 that should be found, 8 that should not, 4 odd ones), saved as a run.

## Verification status

| Area | Local and tests | Hosted and network |
| --- | --- | --- |
| The alibi rule: controls, blind batch, refusals | Verified by `test/alibi.test.ts` | Same code on every route |
| Sanctions: four lists, dots, case and accents | Verified: every listed name found with dots, case and accents changed; 0 of 7,940 ordinary companies refused by mistake | Approved (7579) |
| Each approved miner: 20 new inputs | Saved in `evidence/quality/` | {{LIVE}} approved by the network |
| Telegraph MCP | | 4 paid questions on 2 dates, saved |
| Uptime over time | | Not measured |
| Hosting cost per day | | Not measured |
| Same test on other entrants' sanctions miners | | Not measured |

## Hackathon criteria

| Requirement | How Alibi meets it |
| --- | --- |
| Miners past the network's entry test | {{LIVE}} of {{TOTAL}}; the target was 18 ([score](#score)) |
| Each miner with a public GitHub repository | This repository |
| Miner and intent pairs with quality, availability and serving terms | One answer file per miner in [evidence/submission/](evidence/submission/) |
| A real request through Telegraph MCP, with its receipt | 4 questions, with the account balance before and after ([mcp/04](evidence/raw/mcp/04.txt)) |
| Evidence at a fixed commit | Every link in the entries points at one commit |
| A demo | [on YouTube](https://youtu.be/j5O_9TqUGYw) and in [demo/alibi-demo.mp4](demo/alibi-demo.mp4), 3 minutes 56 seconds with a narrator, showing screens from the live service ([notes](docs/demo.md)) |
| Entries filed by the registering wallet | {{LIVE}} of {{LIVE}} accepted ([receipts](evidence/submission/receipts/)) |

## Check the score yourself

```bash
{{REPRODUCE}}
```

## Documentation

| Document | Contents |
| --- | --- |
| [docs/SPEC.md](docs/SPEC.md) | The build spec: the rule, the miners, the gates and the demo |
| [docs/console.md](docs/console.md) | How the page at the base address is built and tested |
| [docs/demo.md](docs/demo.md) | What the demo video shows and what it leaves out |
| [docs/gate-2.md](docs/gate-2.md) | How the first miner was hosted and registered |
| [evidence/sources.json](evidence/sources.json) | Every source, its terms, what they allow, call limits and credit line |
| [evidence/scorecard.json](evidence/scorecard.json) | The numbers this README is built from |
| [miners.json](miners.json) | The single list of miners: intent, route, controls and sources |
| [docs/img/](docs/img/) | The logo: symbol, app icon and lockups as SVG, built by `scripts/make-logo.py`. The tick is the 3 controls a check must catch; the hollow point is the harmless one it must leave alone |

## Licence

No licence has been chosen yet. The code is public to read and check.

This README is built by `npm run readme` from [docs/README.template.md](docs/README.template.md) and
[evidence/scorecard.json](evidence/scorecard.json). Edit those, not this file.
