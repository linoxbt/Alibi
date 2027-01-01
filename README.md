<p align="center">
  <img src="docs/img/mark.svg" width="96" alt="Alibi logo: a tick through three solid points, with a hollow fourth point" />
</p>

<h1 align="center">Alibi</h1>

<p align="center">
  <strong>Public checks for AI agents that prove they could have found it before they say "nothing found".</strong><br/>
  Every "clear" needs an alibi.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Telegraph-16%20of%2022%20approved-6a2cf0" alt="16 of 22 approved on Telegraph" />
  <img src="https://img.shields.io/badge/tests-142%20passing-0d7a5c" alt="142 tests passing" />
  <img src="https://img.shields.io/badge/Node-22-c9d1e0" alt="Node 22" />
  <img src="https://img.shields.io/badge/updated-1%20January%202027-c9d1e0" alt="Updated 1 January 2027" />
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

Alibi is a set of 22 miners on the [Telegraph](https://anjoman.ai) network. A miner is a public web service
that answers one kind of question for AI agents: is this company on a sanctions list, does this domain have an MX
record, is this transaction confirmed, what is this CVE's score. 16 of the 22 passed the network's entry
test and answer questions today.

Every answer carries an **alibi**. Before a check is allowed to say "not listed", "clear" or "not found", the same run
must find 3 entries known to be in the source and leave 1 harmless entry alone. If it misses even one, the answer is
`cannot_clear` with a plain reason, never a false "no".

Built for Telegraph Hackathon Season II, Part 2. All 16 approved miners were filed as entries on 1 January 2027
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

16 checks passed the network's entry test. The network asks each miner graded questions it has not seen before
and approves it only if enough answers are right. Every verdict below is saved with the command that read it.

| Step | Evidence |
| --- | --- |
| First miner, alibi-sanctions (7579), approved on its third try: 4 of 5 graded answers | [verdict](evidence/registrations/alibi-sanctions-approved.json) |
| 16 of 22 miners approved by 1 January 2027 | [miner table](#the-checks), [registrations](evidence/registrations/) |
| 0 of 20 new inputs cleared by mistake on each approved miner (40 for sanctions) | [quality runs](evidence/quality/) |
| The same 320 inputs asked again of the hosted service on 1 January: 312 right and 2 wrong answers, then after fixing both, 315 right, 0 wrong answers, 5 refusals | [first rerun](evidence/raw/quality/live-all-2027-01-01.txt), [after the fixes](evidence/raw/quality/live-all-2027-01-01-after-fix.txt), [points lost](#points-lost) |
| 4 questions asked through Telegraph MCP on 31 December and 1 January, paid from the account with the balance before and after | [mcp/03](evidence/raw/mcp/03.txt), [mcp/04](evidence/raw/mcp/04.txt) |
| 16 hackathon entries filed, each signed by the wallet that registered the miner, 16 of 16 accepted | [receipts](evidence/submission/receipts/) |

## Quick start

### Try it in the browser

Open <https://alibi.linoxbt.tech>. Type a company name into the box at the top, or pick any of
the 22 checks further down, press **Fill an example** and **Run check**. It works on a phone.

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
npm test           # 142 tests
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

| Measure | Result | Target | Pass | Proof |
| --- | --- | --- | --- | --- |
| Miners past the network's entry test | 16 of 22 | 18 or more | FAIL | [proof](evidence/registrations/) |
| Listed entries cleared by mistake, all miners | 0 of 320 on the live rerun after the fixes on 1 January; 2 of 320 on the rerun before them | 0 | pass | [proof](evidence/quality/live-all-2027-01-01-after-fix.json) |
| Same test on other live sanctions miners | not measured | reported, not scored | - | - |
| Broken matcher refused to clear | 4 of 4 runs | every run | pass | [proof](evidence/quality/sanctions.json) |
| Ordinary companies refused by mistake | 0 of 7,940 | under 0.5% | pass | [proof](evidence/quality/sanctions.json) |
| Uptime, all 22 routes and /health checked every 5 minutes | 506 of 506 checks answered within 8 seconds (100%), 22 rounds on 1 January, 14:41 to 16:25 UTC | 99.5% | pass | [proof](evidence/availability/uptime-2027-01-01.json) |
| Slowest miner, 95th percentile | 4.7 s (alibi-papers) | under 5 s | pass | [proof](evidence/quality/papers-fresh-live-2.json) |
| Distinct questions asked through Telegraph MCP | 4, on 31 December and 1 January | 3 or more, on 2 dates | pass | [proof](evidence/mcp/04.json) |
| Hosting cost per day | not measured | under $1 | - | - |

## The checks

| Miner | Intent | Id | Entry test | False clears | Refusals | p95 ms | Proof |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Alibi CVE Score | `CVE_LOOKUP_CVSS` | 7806 | approved | 0 of 20 new inputs | 2 of 20, live rerun on 1 January | 3836 | [proof](evidence/registrations/alibi-cve-approved.json) |
| Alibi TLS Certificate | `SSL_VERIFICATION_CERT` | 7802 | approved | 0 of 20 new inputs | 1 of 20, live rerun on 1 January | 615 | [proof](evidence/registrations/alibi-tls-approved.json) |
| Alibi Live URL Check | `URL_SCAN_VERDICT` | 7804 | approved | 0 of 20 new inputs | 2 of 20, live rerun on 1 January | 1016 | [proof](evidence/registrations/alibi-url-live-approved.json) |
| Alibi Threat Indicator | `THREAT_INTELLIGENCE_INDICATOR` | 7803 | approved | 0 of 20 new inputs | 2 of 20, live rerun on 1 January | 229 | [proof](evidence/registrations/alibi-indicator-approved.json) |
| Alibi DNS Record | `DNS_RECORD_LOOKUP_GENERAL` | 7807 | approved | 0 of 20 new inputs | 0 of 20, live rerun on 1 January | 750 | [proof](evidence/registrations/alibi-dns-approved.json) |
| Alibi Sanctions Screen | `SANCTIONS_SCREENING_MATCH_GENERAL` | 7579 | approved | 0 of 40 new inputs | 0 of 20, live rerun on 1 January | 153 | [proof](evidence/registrations/alibi-sanctions-approved.json) |
| Alibi Paper Finder | `ACADEMIC_SEARCH_GENERAL` | 7805 | approved | 0 of 20 new inputs | 0 of 20, live rerun on 1 January | 4687 | [proof](evidence/registrations/alibi-papers-approved.json) |
| Alibi Wallet Balance | `WALLET_BALANCE_CHECK_GENERAL` | 7801 | approved | 0 of 20 new inputs | 1 of 20, live rerun on 1 January | 563 | [proof](evidence/registrations/alibi-balance-approved.json) |
| Alibi Filing Monitor | `REGULATORY_FILING_MONITOR_GENERAL` | 7849 | approved | 0 of 20 new inputs | 0 of 20, live rerun on 1 January | 1170 | [proof](evidence/registrations/alibi-filings-approved.json) |
| Alibi Company Registry | `CORPORATE_REGISTRY_LOOKUP_GENERAL` | 7847 | approved | 0 of 20 new inputs | 0 of 20, live rerun on 1 January | 2637 | [proof](evidence/registrations/alibi-registry-approved.json) |
| Alibi Transaction Lookup | `ONCHAIN_TX_LOOKUP_GENERAL` | 7844 | approved | 0 of 20 new inputs | 1 of 20, live rerun on 1 January | 1396 | [proof](evidence/registrations/alibi-tx-approved.json) |
| Alibi Vulnerability Triage | `VULNERABILITY_TRIAGE_GENERAL` | 7895 | registered, not tested yet | 0 of 20 new inputs | not measured | 818 | [proof](evidence/quality/triage-fresh-live-2.json) |
| Alibi Blocklist Count | `URL_SAFE_GENERAL` | 7846 | rejected | 0 of 20 new inputs | not measured | 2580 | [proof](evidence/registrations/alibi-blocklists-rejection-3.json) |
| Alibi File Hash | `MALWARE_DETECTION_HASH` | 7845 | approved | 0 of 20 new inputs | 0 of 20, live rerun on 1 January | 221 | [proof](evidence/registrations/alibi-hash-approved.json) |
| Alibi Uptime Check | `SERVER_UPTIME_MONITOR_GENERAL` | 7848 | approved | 0 of 20 new inputs | 4 of 20, live rerun on 1 January | 679 | [proof](evidence/registrations/alibi-uptime-approved.json) |
| Alibi Transaction Risk | `TRANSACTION_RISK_GENERAL` | 7873 | rejected | 0 of 20 new inputs graded LOW when risky; 19 of 20 right | not measured | 234 | [proof](evidence/registrations/alibi-txrisk-rejection-2.json) |
| Alibi VAT Check | `VENDOR_VERIFY_GENERAL` | 7872 | active and routable, not graded (inconclusive) | 0 of 20 new inputs | not measured | 2626 | [proof](evidence/quality/vat-fresh-live-2.json) |
| Alibi Mail Security | `EMAIL_SECURITY_GENERAL` | 7850 | rejected | 0 of 20 new inputs | not measured | 277 | [proof](evidence/registrations/alibi-mail-rejection-2.json) |
| Alibi IP Reputation | `THREAT_IP_REPUTATION_GENERAL` | 7890 | rejected three times, stopped | 0 of 20 new inputs | not measured | 181 | [proof](evidence/quality/ip-fresh-6-live.json) |
| Alibi Transfer Proof | `CRYPTO_TRANSFER_VERIFY_GENERAL` | 7888 | approved on the third try (2 of 3 graded), activation pending | 0 of 20 new inputs | 1 of 20, live rerun on 1 January | 2448 | [proof](evidence/quality/transfer-fresh-5-live.json) |
| Alibi Package Review | `SECURITY_REVIEW_GENERAL` | 7851 | approved | 0 of 20 new inputs | 3 of 20, live rerun on 1 January | 837 | [proof](evidence/registrations/alibi-packages-approved.json) |
| Alibi Storm Alert | `STORM_ALERT_GENERAL` | 7874 | approved | 0 of 20 new inputs | 1 of 20, live rerun on 1 January | 2266 | [proof](evidence/registrations/alibi-storm-approved.json) |

What each one answers and where it reads from:

| Check | Route | What it answers | Sources |
| --- | --- | --- | --- |
| Alibi CVE Score | `GET /cve` | Returns the CVSS v3 base score of a CVE, or says plainly that none has been published. | NVD API 2.0; CVE.org as fallback |
| Alibi TLS Certificate | `GET /tls` | Opens a TLS connection to a host and says whether its certificate is valid and trusted now. | Direct TLS handshake from Node |
| Alibi Live URL Check | `GET /url-scan` | Fetches a URL safely, inspects what it serves and checks its domain, then says whether it is safe to visit. | Live fetch; Cloudflare security DNS; Phishing.Database active list |
| Alibi Threat Indicator | `GET /indicator` | Takes an IP, domain, file hash or CVE and says whether public threat feeds report it as malicious. | IPsum; Tor exit list; Cloudflare security DNS; Phishing.Database; Team Cymru; CISA KEV |
| Alibi DNS Record | `GET /dns` | Says whether a DNS name has a record of a given type, and proves the resolver could have found one. | Cloudflare DNS over HTTPS; Google DNS as fallback |
| Alibi Sanctions Screen | `GET /sanctions` | Screens a person or company name against the US, UN, UK and EU sanctions lists and proves the check worked. | OFAC SDN, OFAC non-SDN, UN, UK and EU lists |
| Alibi Paper Finder | `GET /papers` | Finds academic papers by topic or title, and says plainly when a cited paper does not exist. | Crossref; OpenAlex |
| Alibi Wallet Balance | `GET /balance` | Reads a wallet's coin or token balance at a named block, and proves that a zero is a real zero. | The RPC nodes in section 6 of the spec |
| Alibi Filing Monitor | `GET /filings` | Counts and lists Federal Register documents that name a company, product or concern in a period. A period it cannot read is answered for the last 12 months, and the answer says so. | Federal Register API |
| Alibi Company Registry | `GET /registry` | Looks a company up in public registers and says whether it is active. | GLEIF; SEC company list; Norway's Brreg |
| Alibi Transaction Lookup | `GET /tx` | Looks up a transaction by hash on 33 EVM chains and test networks or on Bitcoin, gives its block, and proves that not_found is real, at every age. | The RPC nodes in section 6 of the spec, PublicNode for the other EVM chains, and PublicNode's Bitcoin node |
| Alibi Vulnerability Triage | `GET /triage` | Scores how urgent a CVE is: severity, known exploitation and predicted exploitation. | NVD; CISA Known Exploited Vulnerabilities; EPSS |
| Alibi Blocklist Count | `GET /blocklists` | Counts how many of 6 independent blocklists and filtering resolvers flag a URL's domain, or for an IP host how many lists in IPsum hold it, and names each one with its date. | Phishing.Database; Block List Project; CERT Polska warning list; Cloudflare security DNS; Quad9; DNS4EU; IPsum and the Tor exit list for IP hosts |
| Alibi File Hash | `GET /hash` | Says whether a file hash is reported as malware, and proves the registry was answering. | Team Cymru Malware Hash Registry over DNS |
| Alibi Uptime Check | `GET /uptime` | Says whether a site or server is reachable now, and proves that down does not mean our own network is down. | Direct HTTP request |
| Alibi Transaction Risk | `GET /tx-risk` | Grades a transaction, an address or a written description of a payment: every party against sanctioned crypto addresses and Tornado Cash contracts, and the text against 14 named red-flag rules. | 521 crypto addresses in the OFAC file of 17 December; 91 Tornado Cash addresses from OFAC's 2022 notices; red-flag rules from FATF (2020) and FinCEN; the RPC nodes in section 6 of the spec |
| Alibi VAT Check | `GET /vat` | Checks a Finnish or Norwegian VAT number in that country's VAT register and whether it belongs to the vendor who gave it. Numbers from other countries are answered cannot_clear, because the EU's VIES service forbids passing its answers on. | Finnish Patent and Registration Office open data (VAT register entries); Norway's Brreg (VAT register) |
| Alibi Mail Security | `GET /mail` | Reads a domain's mail records (MX, SPF, DMARC) and says what is missing. A lookup that fails with SERVFAIL or REFUSED is answered as failed, with the status named. | Cloudflare and Google DNS over HTTPS |
| Alibi IP Reputation | `GET /ip` | Checks an IP address against blocklists, network blocks and attack reports, names every list read, and says who runs the address. | IPsum (150,327 addresses on 27 December); Spamhaus DROP; blocklist.de (26,909 addresses on 31 December); Tor exit list; iptoasn.com for the owner |
| Alibi Transfer Proof | `GET /transfer` | Verifies a transaction on chain: status, fee paid and burned, sender and recipient, confirmations, and that any claimed transfer happened with the right token, amount, sender and recipient. | The RPC nodes in section 6 of the spec |
| Alibi Package Review | `GET /packages` | Counts known vulnerabilities in a package version, or known weaknesses in a code snippet. | OSV; npm and PyPI registries |
| Alibi Storm Alert | `GET /storm` | Grades storm risk for a place in a time window, and proves that no alert is real. | US National Weather Service; MET Norway forecast; OpenStreetMap Nominatim |

## Points lost

- Second live rerun on 1 January, after the fixes below: 315 of 320 right, 0 wrong answers, 5 refusals. Proof: evidence/raw/quality/live-all-2027-01-01-after-fix.txt.
- Fixed: alibi-papers now drops the words a question wraps around its topic ("what papers exist on"), so a question finds the same papers as the topic alone.
- Fixed, and it touched every miner: when a lookup failed with an error that had no message, withAlibi read it as "no error" and the empty result could become clear. Node gives such an error when every address of a host fails at once. This is how alibi-uptime called www.gnu.org down. Such a failure is now a refusal with its error code, and a test covers it.
- alibi-uptime now calls a site down only when every address fails with a down error, twice, half a second apart; an IPv6 address the host machine has no route to does not count, and a timeout is a refusal. After this, www.gnu.org (slow to connect from the host) and the closed ports github.com:81 and example.com:9 (dropped without an answer) are refused instead of answered. Earlier runs called those two ports down; part of that may have come from the empty-error bug above.
- alibi-cve still refused 2 of 20 on the second rerun: NVD's rate limit left the controls unanswered, so the check would not say "no score".
- Live rerun on 1 January, 312 of 320 right: each approved miner's last 20-input test was asked again of the hosted service. The inputs were used before, so this checks today's service, not new inputs.
- alibi-papers cleared a question written as a sentence, "what papers exist on long covid fatigue?", with 0 papers. It passed the same input on its earlier run. Counted as a false clear.
- alibi-uptime said www.gnu.org was down while 3 of 3 control sites answered. gnu.org gave no HTTP answer within the time limit at that moment. Counted as a wrong answer.
- alibi-cve refused 3 of 20 (cannot_clear) because NVD's limit of 5 requests in 30 seconds ran out during the rerun. No score was given wrongly.
- alibi-url-live refused archive.org and alibi-uptime refused github.com:81 (cannot_clear): a control was missed or the port gave no answer in 4 seconds. No wrong answer was given.
- alibi-storm reported a Winter Weather Advisory for Salt Lake City that the National Weather Service had in force on 1 January. The test input expected no alert, so the test scored it wrong; the answer matches the source.
- Before a fix on 27 December, 2 of 20 fresh inputs were cleared by mistake: a Cyrillic name and a wallet address on the US list. "Ramzan Kadyrov" was cleared too. All three are now found. Proof: evidence/quality/sanctions-fresh-before-fix.json.
- Misses 23 of 35,000 listed names when the word order is fully reversed, mostly Latin American company names such as "S.A.DE C.V.".
- Misses 121 of 13,432 listed people when one middle name is left out.
- An ordinary US-listed company named Sun matches a ship called SUN on the UK list, and Carvana Co. matches a listed "Carvana Company". Both are name matches, not proof of identity.
- The UN list's terms allow personal, non-commercial use only. A request for permission is drafted but not sent yet.
- The first registration transaction for alibi-sanctions ran out of gas: it was given 1,500,000 and needed about 2,330,000. It cost about 0.0014 test ETH. The second attempt registered it as miner 7579. Proof: evidence/registrations/alibi-sanctions-broadcast.json.
- The network rejected registration 7579 on 28 December: its schema requires top-level input_schema and output_schema, which the YAML builder did not write. Telegraph's docs list both as optional. Proof: evidence/registrations/alibi-sanctions-rejection.json.
- After the YAML fix the network tested miner 7579 and rejected it: 0 of 5 graded answers passed, 3 needed. Proof: evidence/registrations/alibi-sanctions-rejection-2.json.
- A listed name of one word, or of fewer than 5 letters, is not found when other words are around it: 939 of 35,000 listed names, such as CUBAEXPORT in "CUBAEXPORT, Russia". The controls never test that shape. Proof: evidence/quality/sanctions.json.
- 9 of 7,940 ordinary US-listed companies now count as a match because they contain a listed name of two words, such as "Japan Post Bank" containing "Post Bank". Before this change it was 2. Proof: evidence/quality/sanctions.json.
- Miner 7579 passed the entry test on its third try, 4 of 5 graded answers on 30 December. The first try had a YAML without input_schema and output_schema; the second passed 0 of 5 because names with words around them came back clear. Proof: evidence/registrations/.
- The DNS run in the build container missed 1 of 20: bbc.co.uk came back cannot_clear because the container's own network policy blocks any DNS question that names bbc. The miner refused rather than answering wrong. Proof: evidence/quality/dns-fresh.json.
- The first bond approval for wave 1 ran out of gas: it was given 100,000 and needed about 129,000. It cost about 0.0001 test ETH. The second one went through. Proof: evidence/registrations/alibi-dns-broadcast.json.
- alibi-cve failed its first three live runs: 9, 18 and 19 of 20 right. The misses were slow replies (up to 10.9 s) and controls missed, which gave cannot_clear. No scored CVE was answered as unscored in any run. The fourth run was 20 of 20, slowest 4.0 s. Proof: evidence/quality/cve-fresh-live.json to cve-fresh-live-4.json.
- alibi-tls and alibi-cve were approved on 1 graded question each, so the network's test of them is thin.
- alibi-indicator does not check file hashes or threat actor names; it answers cannot_clear for both.
- alibi-balance reads Ethereum and Polygon through one public node each. If that node is down the answer is cannot_clear.
- alibi-cve uses NVD without an API key, so NVD allows few calls. When NVD does not answer and CVE.org has no score, the answer is cannot_clear.
- alibi-tx was rejected twice: 0 of 4 graded answers, then 1 of 4 after the reply's status field was changed to carry the transaction's own status. 3 were needed. Proof: evidence/registrations/alibi-tx-rejection-2.json.
- alibi-blocklists was rejected twice, 1 of 5 graded answers both times, 3 needed. Adding Quad9 and IP checks between the two tries did not change the score. Proof: evidence/registrations/alibi-blocklists-rejection-2.json.
- alibi-filings was rejected once: it answered 400 to periods it could not read. It now answers for the last 12 months and says so, and passed 2 of 3 graded answers on its second file. Proof: evidence/registrations/alibi-filings-approved.json.
- The first rejections of alibi-tx, alibi-blocklists and alibi-filings on 30 December were read from the network but not saved with the recorder. The network has since replaced them with the second results, so no proof file exists for them.
- The Phishing.Database download failed on the hosted miner from 10:36 UTC on 30 December. alibi-blocklists then got 2 of 20 right on its live run. A copy of the list from 11:42 UTC is now loaded when the download fails, and the next live run got 20 of 20. Proof: evidence/quality/blocklists-fresh-live-2.json and blocklists-fresh-live-3.json.
- alibi-uptime sat untested from its registration until 31 December, because the network refused its YAML for a missing intent_mapping block. After the fix it passed 3 of 4. Proof: evidence/registrations/alibi-uptime-not-queued.json, evidence/registrations/alibi-uptime-approved.json.
- alibi-uptime got 19 of 20 right on its live run. Proof: evidence/quality/uptime-fresh-live.json.
- alibi-triage was held back for an NVD API key, then registered on 31 December without one. Without a key NVD allows 5 calls in 30 seconds for triage and alibi-cve together; past that the miner answers from its last copy or CVE.org, or says it could not check. Proof: evidence/registrations/alibi-triage.json.
- alibi-packages answers cannot_clear for code snippets and web addresses. It reviews published npm and PyPI versions only.
- All 22 miners are built, and 16 passed the network's entry test. alibi-vat, alibi-ip, alibi-mail, alibi-blocklists and alibi-txrisk did not pass or were never graded, and alibi-triage was still waiting for its test on 1 January, so the floor of 18 was not met.
- alibi-hash was rejected on 30 December: it answered HTTP 400 to both of the network's questions, which counts as no answer. It turned down a hash written with a prefix such as sha256:, or with quotes or a file name. It now reads those, and a live run got 10 of 10 such inputs right. Proof: evidence/registrations/alibi-hash-rejection.json and evidence/quality/hash-fresh-live-2.json.
- alibi-mail was rejected on 30 December: 1 of 4 graded answers. A lookup that failed with SERVFAIL or REFUSED came back cannot_clear with lookup_ok null, while the contract says it is false. It now answers false and names the status; a live run got 8 of 8 right. Proof: evidence/registrations/alibi-mail-rejection.json and evidence/quality/mail-fresh-live-2.json.
- alibi-mail was rejected a second time on 30 December, on the YAML with the SERVFAIL fix: 1 of 4 graded answers again. The intent is graded by an evaluator model, not by a fixed answer, and the network does not say which answers failed. Proof: evidence/registrations/alibi-mail-rejection-2.json.
- alibi-blocklists was rejected a third time on 30 December, after CERT Polska and DNS4EU were added: 1 of 5 graded answers again, although a live run of 20 new inputs got 20 of 20 right. Proof: evidence/registrations/alibi-blocklists-rejection-3.json and evidence/quality/blocklists-fresh-live-4.json.
- alibi-vat covers Finland and Norway only. The EU's VIES service, which the spec planned to use, forbids retransmitting its answers, so VAT numbers from the other 25 EU countries are answered cannot_clear. Proof: evidence/sources.json and evidence/quality/vat-fresh-live-2.json.
- alibi-vat's first hosted run failed 3 of 20: the Finnish register answered HTTP 429 to a burst of calls. Records are now kept as long as its cache header allows and calls are spaced out; the second run got 20 of 20. Proof: evidence/quality/vat-fresh-live.json and evidence/quality/vat-fresh-live-2.json.
- The network refused the YAML for alibi-transfer, alibi-ip and alibi-uptime: "intent_mapping is required". Their intents publish no answer fields, so the YAML builder left the block out. alibi-uptime sat untested for this reason since it was registered. Fixed and updated on 31 December. Proof: evidence/registrations/alibi-transfer-update-2.json.
- alibi-transfer was rejected on its first real test: 0 of 4 graded answers. alibi-ip was rejected on its first real test: 1 of 4. Proof: evidence/registrations/alibi-transfer-rejection-1.json, evidence/registrations/alibi-ip-rejection-1.json.
- A transfer run on 31 December scored 19 of 20 because the test itself picked a reverted transaction as a true claim; the miner answered that it moved nothing, which is right. Proof: evidence/quality/transfer-fresh-2-local.json.
- The first hosted run after the transfer fix had a slowest reply of 9.0 seconds, over the 8 second limit. After keeping controls for 10 minutes the slowest was 2.3 seconds. Proof: evidence/quality/transfer-fresh-2-live.json, evidence/quality/transfer-fresh-3-live.json.
- The first local run of the new ip inputs scored 19 of 20: the test sent no address because its Tor list download failed. The test now stops when a source list is empty; the rerun scored 20 of 20. Proof: evidence/quality/ip-fresh-2-local.json, evidence/quality/ip-fresh-3-local.json.
- alibi-ip and alibi-transfer each passed 20 of 20 of our own new inputs on the hosted miner, then failed the network's graded test a second time (0 of 4 each). Our tests do not predict the graders. Proof: evidence/registrations/alibi-ip-rejection-2.json, evidence/registrations/alibi-transfer-rejection-2.json.
- The first Telegraph MCP attempts failed: Node's fetch skipped the session proxy, so the key never reached the backend (401), then the account had no deposit. Both are recorded. After the fix and the deposit, 3 questions were answered on 31 December for $0.04 in total, with payment receipts. A fourth question was answered on 1 January for $0.01. Proof: evidence/mcp/00-key-refused.json, evidence/mcp/00-no-balance.json, evidence/mcp/01.json, evidence/mcp/02.json, evidence/mcp/03.json, evidence/mcp/04.json.
- A local ip run on 31 December had 17 inputs instead of 20, by mistake in the test; it passed 17 of 17 and was run again with 20. Proof: evidence/quality/ip-fresh-4-local.json, evidence/quality/ip-fresh-5-local.json.
- alibi-ip was rejected a third time (0 of 4) after the update that answered every point in the intent description. Our 20-input run passed 20 of 20, which shows our tests do not measure what the network grades. Proof: evidence/registrations/alibi-ip-rejection-3.json.
- alibi-vat was never graded: the network marked it inconclusive after 24 hours with 0 questions asked, cause on the network side. Not counted as past the entry test. Proof: evidence/registrations/alibi-vat-verdict-1.json.
- Uptime was measured for 1 hour 45 minutes on 1 January (22 rounds), not since launch. An earlier attempt that ran from the morning was stopped by the 2-hour limit on background jobs before it saved anything.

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

- **Tests:** `npm test` runs 142 tests. `npm run types` type-checks the code with strict TypeScript.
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
| Each approved miner: 20 new inputs | Saved in `evidence/quality/` | 16 approved by the network |
| Telegraph MCP | | 4 paid questions on 2 dates, saved |
| Uptime over time | | Not measured |
| Hosting cost per day | | Not measured |
| Same test on other entrants' sanctions miners | | Not measured |

## Hackathon criteria

| Requirement | How Alibi meets it |
| --- | --- |
| Miners past the network's entry test | 16 of 22; the target was 18 ([score](#score)) |
| Each miner with a public GitHub repository | This repository |
| Miner and intent pairs with quality, availability and serving terms | One answer file per miner in [evidence/submission/](evidence/submission/) |
| A real request through Telegraph MCP, with its receipt | 4 questions, with the account balance before and after ([mcp/04](evidence/raw/mcp/04.txt)) |
| Evidence at a fixed commit | Every link in the entries points at one commit |
| A demo | [on YouTube](https://youtu.be/j5O_9TqUGYw) and in [demo/alibi-demo.mp4](demo/alibi-demo.mp4), 3 minutes 56 seconds with a narrator, showing screens from the live service ([notes](docs/demo.md)) |
| Entries filed by the registering wallet | 16 of 16 accepted ([receipts](evidence/submission/receipts/)) |

## Check the score yourself

```bash
git clone https://github.com/linoxbt/Alibi && cd Alibi && npm ci
npm test
npm run evidence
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
