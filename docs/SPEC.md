# Alibi build spec

## 1. What we are building

Alibi is a set of 22 Telegraph miners for checks where the answer that matters is "nothing found". Each one proves it could have found something before it says you are clear.

**The problem.** When a check says "nothing found", nobody can tell whether you are clear or the check failed.

**The idea.** An alibi is the proof that clears someone. Every "clear" we give comes with one. The miner takes three entries it knows are in the source, writes them the way your question was written, and runs all four through the same code at the same moment. If it misses any of the three, it refuses to clear you. It also runs one harmless input that must not match, which catches checks that say yes to everything.

### Why it matters on Telegraph today

These tests ran on 27 December 2026 against public miner endpoints.

| Test | Result |
| --- | --- |
| Four companies on the US sanctions list, "D.O.O." typed as "DOO" | 14 of 18 live miners cleared at least one. All 18 caught them as listed. |
| A confirmed Ethereum transaction from about a year ago | 2 live miners answered "pending" |
| A real VAT number given by the wrong company | 5 of 9 miners that read the number led with "valid" or "verified" |

Apple [paid $466,912](https://ofac.treasury.gov/media/25931/download) after its screening tool missed "SIS DOO" because the list said "SIS d.o.o.".

### What already works

The starter kit attached to this PDF holds a working core and three working miners: sanctions, DNS and transactions. Everything in this table was run on 27 December with that code.

| Check on the starter kit | Result |
| --- | --- |
| Listed names found as listed, without dots, in lower case, without commas and accents | 20,781 of 20,781 each |
| Listed names found with the word order reversed | 20,760 of 20,781 |
| Ordinary US-listed companies refused by mistake | 0 of 7,940 |
| Ordinary US-listed companies that match a listed name exactly | 1 (Carvana Co. and a listed "Carvana Company") |
| Ordinary US-listed companies flagged as similar, for a person to check | 12 |
| Matcher broken on purpose | refused to clear in 4 of 4 runs |
| Unit tests | 10 of 10 pass |
| Registration dry run against the live contract | accepted, nothing sent |

The first version of this design failed. It cleared a made-up company with a broken matcher, because the three controls it drew were already spelled like the question. The fix is rule 2 in section 4. With the tougher controls, the kit's own matcher then refused 283 of the 7,940 ordinary companies, which exposed a real bug with names such as "LL.C". That bug is fixed too.

## 2. What the hackathon requires

Season II Part 2 runs from 17 December 2026 to **1 January 2027, 23:59 UTC**, which is 00:59 on 2 January in Lagos. Source: the [official rules](https://anjoman.ai/dashboard/hackathon/season-2/part-2/rules), read on 27 December.

| Rule | How Alibi meets it | Proof |
| --- | --- | --- |
| Enter the Miners track with real, callable services | 22 public endpoints, one intent each | `evidence/registrations/` |
| Use only intents that already exist | All 22 checked against the live network | `miners.json` |
| Every miner and intent pair is tested on its own, with new inputs and failure cases | 20 fresh inputs per miner, plus a broken-lookup test | `evidence/quality/` |
| At least 70 of 100 overall, and 24 of 35 on quality for each miner counted | Score table in section 3 | `README.md` |
| Copies, aliases and near-identical wrappers do not count | One intent, one source set and one parser per miner | `evidence/sources.json` |
| Use Telegraph MCP for a real request. The Anjoman skill alone does not count | At least 3 questions on 2 dates | `evidence/mcp/` |
| Show client, version, network, result and payment record for that request | Recorded per question | `evidence/mcp/` |
| Disclose sources, licences, reused parts, network, costs and limits | One register of sources, plus "Points lost" in the README | `evidence/sources.json` |
| Keep testnet results apart from real paid use | Every proof names the network | `evidence/` |
| Show a demo of 2 to 5 minutes | Script in section 14 | demo link |
| Submit through the website or its API. A GitHub comment is not an entry | `scripts/submit.mjs` | `evidence/submission/` |
| New work, made during Part 2 | First commit is dated 27 December or later | git history |
| No invented receipts, no staged traffic | Agent rules 5 and 8 | `AGENTS.md` |

**Prizes.** The rules page lists six Miners prizes of $250. The GitHub README lists three of $500. The rules page is the one judges point to, so plan on that. One group can win once per track.

**How winners are picked.** Judges count distinct miners that pass. Ties go to breadth and mission fit, then measured quality, then repeat use and reliability. On 27 December about 16 passing miners held sixth place. Aim for 22 and treat 18 as the floor.

## 3. The score we are building for

These are targets, not predictions.

| Judging line | Points | Target | What earns it |
| --- | --- | --- | --- |
| Tested quality | 35 | 30 | Correct on fresh inputs, honest when it cannot answer |
| Reliability, uptime and capacity | 20 | 17 | Always-on host, second source for every miner |
| Useful coverage | 15 | 13 | 22 intents across 15 of the 18 missions |
| Real use through Telegraph | 10 | 7 | 7 is the most our own team can earn |
| Cost and speed | 10 | 8 | Free sources, under $1 a day, most replies under 2 s |
| Documentation | 10 | 9 | Scorecard README, one spec, runnable proofs |
| **Total** | **100** | **84** | 70 is the pass mark |

**The 10 points for real use** break down like this: 1 for a first real use, up to 3 for independent groups, 1 for three different inputs, 1 for use on two UTC dates, 2 for ranked routing, and 2 for matching payment records. Only outsiders can earn the 3 independent points. Never fake them.

## 4. How the check works

`src/alibi.ts` holds the whole mechanism in about 60 lines. Every miner supplies three functions: `lookup`, `plant` and `dud`.

1. **Three known entries.** `plant` picks them live from the source, never from a fixed list, unless the source cannot be listed. DNS and VAT are the exceptions.
2. **Each one must differ from its listed form in the way the question does.** If the question has no dots, the control is a listed name that has dots, with its dots removed. A control already spelled like the question proves nothing.
3. **One harmless input.** `dud` must not match. If it does, a "yes" from this check is worthless too.
4. **Blind.** All five inputs go through one `lookup` in shuffled order. The function cannot tell which is the question.
5. **Same moment.** Controls run with the question. If a source limits calls, controls may be reused for up to one hour, and the reply says how old they are.
6. **Repeatable.** The controls come from a seed made of the question and the date of the source. Anyone can rerun them.
7. **Match the age.** For blockchains, controls come from new, older and much older blocks, because pruned nodes only forget old data.

### The three answers

| Status | When | What the graded field says |
| --- | --- | --- |
| `found` | The source has it and the harmless input was ignored | the value |
| `clear` | Not found, 3 of 3 caught, harmless input ignored | `false`, 0 or not_found |
| `cannot_clear` | Any control missed, harmless input matched, or source down | `null`, with the reason |

Before it answers `cannot_clear`, a miner tries its second source or its last good copy. A list older than 48 hours past its normal update counts as down.

### Why cannot_clear is still HTTP 200

Telegraph counts a `4xx`, a `5xx` or a timeout as no answer. Two rounds in a row without an answer removes a miner from that intent. A `200` with a clear reason is an answer, and it is useful. It may lose the points for that one question, so keep it rare.

### A real reply

Question: `/sanctions?name=MERIDEIS DOO`

```json
{
  "name": "MERIDEIS DOO", "matched": true, "matches": ["MERIDEIS D.O.O."],
  "possible_matches": [], "match_score": 1,
  "lists": ["US OFAC SDN", "US OFAC non-SDN", "UN Security Council"],
  "status": "found",
  "summary": "MERIDEIS DOO matches MERIDEIS D.O.O. on US OFAC SDN.",
  "alibi": { "source": "US, UN sanctions lists", "as_of": "Fri, 18 Dec 2026 16:32:31 GMT",
    "planted": 3, "caught": 3, "dud_ignored": true,
    "controls": ["PALEA DOO", "INZINJERING-BN BIJELJINA DOO",
                 "ARKTEC TEHNOLOGIJE NA PODROCJU ELEKTRONIKE DOO"],
    "seed": 3565669638, "ms": 4 }
}
```

A similar name that is not the same gives `matched: false` and fills `possible_matches`. A name match is not proof of identity, and the summary must say so.

## 5. The 22 miners

`miners.json` is the full list. This list replaces the 25 in the earlier plan. Telegraph says a miner must answer every input its intent allows, and several of the earlier ones could not. A retraction-only miner, for example, cannot answer a general fact-check question.

Each miner serves one intent, because one failed intent rejects the whole registration. The figure beside each miner shows how many miners registered since 17 December have been approved for that intent. Undecided ones never count against you.

| # | Miner | Intent | Graded | Wave | Entry test so far |
| --- | --- | --- | --- | --- | --- |
| 1 | `alibi-cve` | `CVE_LOOKUP_CVSS` | cvss_score | 1 | 20 of 20 approved |
| 2 | `alibi-tls` | `SSL_VERIFICATION_CERT` | certificate_valid | 1 | 17 of 18 approved, 1 rejected |
| 3 | `alibi-url-live` | `URL_SCAN_VERDICT` | safe | 1 | 12 of 12 approved |
| 4 | `alibi-indicator` | `THREAT_INTELLIGENCE_INDICATOR` | malicious | 1 | 10 of 11 approved |
| 5 | `alibi-dns` | `DNS_RECORD_LOOKUP_GENERAL` | has_record | 1 | 17 of 21 approved |
| 6 | `alibi-sanctions` | `SANCTIONS_SCREENING_MATCH_GENERAL` | matched | 1 | 11 of 16 approved, 1 rejected |
| 7 | `alibi-papers` | `ACADEMIC_SEARCH_GENERAL` | written answer | 1 | 17 of 20 approved |
| 8 | `alibi-balance` | `WALLET_BALANCE_CHECK_GENERAL` | balance | 1 | 11 of 14 approved |
| 9 | `alibi-filings` | `REGULATORY_FILING_MONITOR_GENERAL` | filing_count | 2 | 13 of 19 approved |
| 10 | `alibi-registry` | `CORPORATE_REGISTRY_LOOKUP_GENERAL` | active | 2 | 11 of 17 approved |
| 11 | `alibi-tx` | `ONCHAIN_TX_LOOKUP_GENERAL` | block_number | 2 | 6 of 13 approved, 1 rejected |
| 12 | `alibi-triage` | `VULNERABILITY_TRIAGE_GENERAL` | cvss_base_score | 2 | 9 of 14 approved, 2 rejected |
| 13 | `alibi-blocklists` | `URL_SAFE_GENERAL` | detections | 2 | 6 of 7 approved |
| 14 | `alibi-hash` | `MALWARE_DETECTION_HASH` | malicious | 2 | 4 of 6 approved |
| 15 | `alibi-uptime` | `SERVER_UPTIME_MONITOR_GENERAL` | written answer | 2 | 6 of 7 approved |
| 16 | `alibi-txrisk` | `TRANSACTION_RISK_GENERAL` | risk level | 3 | 4 of 5 approved |
| 17 | `alibi-vat` | `VENDOR_VERIFY_GENERAL` | valid | 3 | 3 of 9 approved |
| 18 | `alibi-mail` | `EMAIL_SECURITY_GENERAL` | lookup_ok | 3 | 6 of 17 approved, 1 rejected |
| 19 | `alibi-ip` | `THREAT_IP_REPUTATION_GENERAL` | written answer | 3 | 0 of 2 approved |
| 20 | `alibi-transfer` | `CRYPTO_TRANSFER_VERIFY_GENERAL` | written answer | 3 | 1 of 3 approved |
| 21 | `alibi-packages` | `SECURITY_REVIEW_GENERAL` | vulnerability_count | 3 | 2 of 7 approved, 1 rejected |
| 22 | `alibi-storm` | `STORM_ALERT_GENERAL` | risk_score | 4 | 9 of 11 approved |

Wave 4 is a reserve. Build it only if one of the others is rejected twice.

## 6. Tools and accounts

### What only the human can set up

| Account | Why | Cost |
| --- | --- | --- |
| Anjoman, signed in with a wallet | Entries are filed under it | free |
| A new wallet for the miners | Owns every registration and signs every entry | free |
| Sepolia ETH, about 0.02 | Gas for 22 registrations. Use a public faucet | free |
| Test USDC, 10 | Bond is $2.71 for 22 intents. Claim at the [Anjoman faucet](https://anjoman.ai/dashboard/faucet) or mint it | free |
| Public GitHub repository | Required by the entry form. Also hosts the YAML files | free |
| [Railway](https://docs.railway.com/pricing/plans) Hobby plan | Always-on host | $5 a month |
| A domain you control | Lets you change host without re-registering | optional |
| [NVD key](https://nvd.nist.gov/developers/request-an-api-key) | Raises the limit from 5 to 50 calls per 30 seconds | free |
| Discord username | Required by the entry form | free |

### Packages

| Package | Version on 27 December | Used for |
| --- | --- | --- |
| Node.js | 22 or later | runtime |
| `typescript`, `tsx` | 7.1.2, 4.23.16 | types and running TypeScript |
| `hono`, `@hono/node-server` | 5.0.6, 2.2.0 | web server |
| `zod` | 4.6.7 | checking inputs |
| `yaml` | 2.9.1 | writing and checking YAML |
| `fast-xml-parser` | 5.12.2 | UN and EU lists |
| `viem` | 2.58.15 | registering, signing entries, reading chains |
| `vitest` | 5.1.2 | tests |

No AI model, no database and no paid API. Lists are held in memory.

### MCP servers for the coding agent

| Server | Needed? | Add it to Claude Code |
| --- | --- | --- |
| Telegraph MCP 2.4.4 | **Required by the rules** | `claude mcp add --scope user telegraph -e TELEGRAPH_API_KEY=$TELEGRAPH_API_KEY -- npx -y @telegraphprotocol/telegraph-protocol-mcp@latest` |
| Railway | Helpful for logs and deploys | `claude mcp add railway --transport http https://mcp.railway.com` |
| GitHub | Optional. The `gh` command also works | `claude mcp add github --transport http https://api.githubcopilot.com/mcp/` |

The human creates the Telegraph key at [API keys](https://anjoman.ai/dashboard/api-keys) and puts test funds in the account. The server caps spending at $0.50 a question and $5 a day by default.

Telegraph MCP tools the agent will use: `telegraph_ask`, `telegraph_ask_miner`, `telegraph_find_intents`, `telegraph_intent`, `telegraph_find_miners`, `telegraph_ranking`, `telegraph_account` and `telegraph_docs`.

### Telegraph addresses

| What | Value |
| --- | --- |
| Network | Ethereum Sepolia, chain id 11155111 |
| Main contract (Diamond) | `0x72a70e949362670Bf8bceAd24eFC5b8f950aa08b` |
| Test USDC, 6 decimals | `0xcc194e1a843B658526D0D5C431f670028582Ae17` |
| Public RPC | `https://ethereum-sepolia-rpc.publicnode.com` |
| Telegraph node | `https://devnode.telegraphprotocol.com` |
| Submission API | `https://backend.telegraphprotocol.com` |

### Data sources

Every source below answered without a key on 27 December.

| Source | Address | Know before you use it |
| --- | --- | --- |
| US OFAC lists | `treasury.gov/ofac/downloads/` | `sdn.csv`, `alt.csv`, `consolidated/cons_prim.csv`. Latin-1 text |
| UN list | `scsanctions.un.org/resources/xml/en/consolidated.xml` | XML, 2 MB |
| UK list | `sanctionslist.fcdo.gov.uk/docs/UK-Sanctions-List.csv` | 50 MB. First line is the report date, headers are on line 2. Names sit in `Name 1` to `Name 6` |
| EU list | link in `scripts/fetch-lists.mjs` | 32 MB XML. Names are in `wholeName` |
| GLEIF | `api.gleif.org/api/v1/lei-records` | Filter by `entity.legalName` and country |
| EU VIES | `ec.europa.eu/taxation_customs/vies/rest-api` | Call `/check-status` first |
| SEC EDGAR | `efts.sec.gov/LATEST/search-index` | 10 calls per second. Contact in User-Agent |
| Federal Register | `federalregister.gov/api/v1/documents.json` | |
| Crossref, OpenAlex | `api.crossref.org`, `api.openalex.org` | |
| DNS over HTTPS | `cloudflare-dns.com/dns-query`, `dns.google/resolve` | |
| Cloudflare security DNS | `security.cloudflare-dns.com/dns-query` | Blocked names answer `0.0.0.0` |
| Phishing.Database | `phish.co.za/latest/phishing-domains-ACTIVE.txt` | 393,388 domains |
| Block List Project | `blocklistproject.github.io/Lists/` | MIT licence. Phishing list last changed in July 2026 |
| IPsum | `raw.githubusercontent.com/stamparm/ipsum/master/ipsum.txt` | Unlicense. 150,327 addresses |
| Spamhaus DROP | `spamhaus.org/drop/drop_v4.json` | At most one download a day. Credit required |
| Tor exits | `check.torproject.org/torbulkexitlist` | |
| Team Cymru hashes | DNS name `<hash>.hash.cymru.com` | Split SHA-256 into two 32-character parts. **Free for non-commercial use only** |
| NVD, CVE.org | `services.nvd.nist.gov/rest/json/cves/2.0`, `cveawg.mitre.org/api/cve/` | |
| CISA exploited list, EPSS | `cisa.gov`, `api.first.org/data/v1/epss` | 1,867 entries on the CISA list |
| OSV, npm, PyPI | `api.osv.dev/v1/query`, `registry.npmjs.org`, `pypi.org/pypi` | |
| US weather alerts | `api.weather.gov/alerts/active` | US only |
| MET Norway forecast | `api.met.no/weatherapi/locationforecast/2.0/complete` | Real User-Agent, 4 decimals at most |
| GeoNames cities | `download.geonames.org/export/dump/cities15000.zip` | For place names |

**Do not use:** OpenPhish, whose [terms](https://openphish.com/terms.html) bar commercial use and passing the data to others. The free Open-Meteo API, whose [terms](https://open-meteo.com/en/terms) allow non-commercial use only. URLhaus, which now needs a key. The earlier plan named OpenPhish, so remove it if you see it.

### Blockchain nodes

Free nodes differ in how far back they remember. This was tested on 27 December with transactions from the newest blocks down to half the chain's height.

| Chain | Use these | Avoid for old transactions |
| --- | --- | --- |
| Ethereum | `eth.drpc.org`, `cloudflare-eth.com` | `ethereum-rpc.publicnode.com` loses receipts within weeks |
| Base | `mainnet.base.org`, `base-rpc.publicnode.com` | |
| Arbitrum | `arb1.arbitrum.io/rpc`, `arbitrum.drpc.org` | `arbitrum-one-rpc.publicnode.com` |
| Optimism | `mainnet.optimism.io` | `optimism-rpc.publicnode.com` |
| Polygon | `polygon.drpc.org` | `polygon-bor-rpc.publicnode.com` |
| BNB Chain | `bsc-dataseed.bnbchain.org` | `bsc-rpc.publicnode.com`, `bsc.drpc.org` |

## 7. Repository

```text
alibi/
  AGENTS.md              rules for the coding agent (CLAUDE.md points to it)
  README.md              the scorecard, built by a script, never by hand
  miners.json            the single list of 22 miners
  banned-words.json      words, phrases and claims that fail the build
  src/
    alibi.ts             the mechanism: controls, blind run, three answers
    names.ts             name comparison and style copying
    known-harmless.ts    hashes that are harmless by definition
    server.ts            one route per miner, plus /health
    miners/              one file per miner
  yaml/                  one file per miner, built from miners.json
  scripts/
    fetch-lists.mjs      downloads lists, keeps the last good copy
    make-yaml.mjs        builds yaml/
    check-yaml.mjs       checks yaml/ against Telegraph's rules
    check-words.mjs      checks public text against banned-words.json
    evidence.mjs         records proofs, checks them, builds README.md
    register.mjs         registers or updates one miner (human runs --send)
    submit.mjs           files one entry (human runs --send)
  test/                  unit tests and the full sanctions run
  evidence/              proofs, see section 10
  docs/SPEC.md           this document
```

**Shape.** One Node service holds all 22 routes. Lists load into memory at start and refresh once a day in the background. A failed refresh keeps the last good copy. `/health` answers 200 only when every list is loaded and in date.

**Already in the starter kit:** everything above except 19 of the miner files and `yaml/`, which `npm run yaml` builds. The sanctions miner reads the US and UN lists. Adding the UK and EU lists is the first job.

## 8. Host it

1. Deploy to Railway. Build command: `npm ci && npm run lists`. Start command: `npm start`. Set `CONTACT_UA` to a real contact, because some sources refuse requests without one.
2. Leave Serverless off. A sleeping service can answer its first request with a 502, and Telegraph would count that as no answer.
3. Point your own domain at it, for example `api.yourdomain`. Use that address in every YAML file. If the host fails, you move the domain and every miner stays registered.
4. Call `/health` and one question per miner every 5 minutes from outside, and save the results. That is the uptime proof.

One warning from the field: on 27 December every host checked for the wallet with the most Part 2 miners answered `402 DEPLOYMENT_DISABLED`. One switched-off account took all of them down. Check that Railway has a payment method and a usage limit you can live with.

## 9. Register it

`npm run yaml` writes and checks all 22 files. Set two values first:

```bash
BASE_URL=https://api.yourdomain REPO_URL=https://github.com/YOUR_GITHUB/alibi npm run yaml
```

Commit and push `yaml/`, then point `YAML_BASE` at that exact commit, so the file can never change after it is hashed:

```bash
YAML_BASE=https://raw.githubusercontent.com/YOUR_GITHUB/alibi/<commit>/yaml
```

The human runs these. The first is a free dry run:

```bash
node --env-file=.env.local scripts/register.mjs alibi-sanctions
node --env-file=.env.local scripts/register.mjs alibi-sanctions --send
```

The script checks that the hosted file matches the local one, that the intent is real, that the slug is unused and that the bond is covered. Then it asks the contract to simulate the call. With `--send`, it saves the receipt to `evidence/registrations/`.

### What happens next

1. The node sees the registration after about 10 to 15 minutes.
2. It asks up to 5 questions. At least 60% of the graded ones must pass, and at most 40% may go unanswered. It waits up to 90 seconds for each.
3. `approved` means live. `inconclusive` never counts against you. An intent still undecided after 24 hours counts as passed.
4. `rejected` comes with a reason. Fix it, then run the script again with `--update <id> --send`. Never register the slug twice.

```bash
curl -s https://devnode.telegraphprotocol.com/api/miners/<id>/validation
```

Every 3 hours the network asks live miners again. Miss two rounds in a row and you are out of that intent until you fix it and call `requalifyMiner` or send an update. Check with `/miner-status?miner=<slug>`.

## 10. The evidence folder

```text
evidence/
  scorecard.json         every score row: result, target, pass, proof
  sources.json           every source: address, terms, limits, credit line
  raw/                   untouched command output, never edited
  quality/<miner>.json   20 fresh inputs, plus the broken-lookup run
  compare/               the same test on other live miners, and on ours
  registrations/         transaction, miner id, YAML fingerprint
  validation/            the network's own verdict for each miner
  mcp/                   questions asked through Telegraph MCP
  uptime/                5-minute checks, one file per day
  cost/                  host usage and spend per day
  submission/            answers for each entry, and the receipts
```

A proof is one small file. The recorder writes it, so nobody types a result by hand:

```json
{
  "id": "quality/sanctions",
  "claim": "Finds every listed name with its dots removed",
  "command": "npx tsx test/run-sanctions.ts",
  "exit_code": 0, "ran_at": "2026-12-27T07:31:02Z", "ms": 48211,
  "commit": "9f2c1ab", "dirty": false,
  "raw": "evidence/raw/quality/sanctions.txt",
  "sha256": "fingerprint of the raw file"
}
```

| Rule | How it is enforced |
| --- | --- |
| No result without a proof | `npm run evidence` fails |
| A raw file cannot be edited later | its fingerprint stops matching, and the check fails |
| No keys, tokens or private data | the recorder refuses to save output that looks like a secret |
| Failures stay | keep the failing run beside the one that fixed it |
| Every proof names its network | "Ethereum Sepolia testnet", unless it was real money |

**Proof for one MCP question** holds: the date in UTC, the client and its version, Telegraph MCP version, network, the exact question, the full answer, the `fulfillment` block that shows which miners were paid, and `telegraph_account` before and after. Hide the account's address if you want. Never save the API key.

## 11. The README is a scorecard

A judge should learn how well Alibi does in ten seconds, without reading how it works. `npm run readme` builds the file from `evidence/scorecard.json` in this order:

1. **One line:** the promise, how many miners are live, how many targets are met, and the date.
2. **Score:** measure, result, target, pass, proof.
3. **Miners:** one row each, with id, entry-test result, false clears, refusals, speed and proof.
4. **Points lost:** what it gets wrong, in plain words. This section is never empty.
5. **Check the score yourself:** three commands.

It holds no feature list, no architecture, no tech stack, no roadmap and no badges. A row that fails stays and says FAIL. A row nobody measured says "not measured".

This is how the top of a finished one could look. The numbers here are examples:

```markdown
# Alibi

**Every "clear" needs an alibi.** 21 of 22 checks live on Telegraph. 8 of 9 targets met. Updated 1 January 2027.

| Measure | Result | Target | Pass | Proof |
| --- | --- | --- | --- | --- |
| Miners past the network's entry test | 21 | 18 or more | pass | proof |
| Listed entries cleared by mistake | 0 of 440 | 0 | pass | proof |
| Uptime since launch | 98.9% | 99.5% | FAIL | proof |

## Points lost

- Misses 21 of 20,781 listed names when the word order is fully reversed.
- 40 minutes down on 30 December while the UK list reloaded.
```

## 12. Tests and pass marks

| Test | Pass mark |
| --- | --- |
| Unit tests in `test/` | all pass, on every commit |
| Broken lookup, every miner | `cannot_clear` every time |
| Source switched off, every miner | second source answers, or `cannot_clear` |
| A lookup that says yes to everything | refused |
| 20 fresh inputs per miner | at least 18 right, 0 false clears |
| Sanctions: every listed name, four spellings | all found, on all four lists |
| Sanctions: ordinary companies | under 0.5% refused, exact matches listed by name |
| The network's public question keys | right answers, with no code that recognises them |
| Speed | 95% of replies under 5 s, all under 30 s |
| Load | 10 questions a second for a minute, no errors |
| Private addresses, redirects and huge files on URL miners | refused safely |
| `check-yaml`, `check-words`, `evidence verify` | all pass |

## 13. Build plan

| Day (UTC) | Build | Done by the end of the day |
| --- | --- | --- |
| 27 Dec | Gates 0 and 1. Add UK and EU lists. Deploy. Ask the first Telegraph MCP question | `alibi-sanctions` registered |
| 28 Dec | Gate 2, then wave 1. Second MCP question, on a new date | 8 miners registered |
| 29 Dec | Wave 2 | 15 registered. Fix rejections the same day |
| 30 Dec | Wave 3 | 18 to 21 registered |
| 31 Dec | Last registrations by 12:00. Fresh-input tests, comparison run, demo | README score complete |
| 1 Jan | Fix, then submit from 08:00 | every entry filed by 18:00 |

**Why noon on 31 December.** An undecided miner counts as passed after 24 hours. Registering by noon leaves that window and 12 hours to spare.

**If you fall behind,** cut from wave 3 first. Eighteen miners that pass beat 22 that wobble.

## 14. The demo, about 3 minutes

1. **0:00** Ask a live, high-ranked miner about a sanctioned company. It says match.
2. **0:20** Delete two dots and ask again. It says no match.
3. **0:35** "This is the mistake Apple paid $466,912 for."
4. **0:50** Ask Alibi the same thing. Match, with 3 of 3 controls.
5. **1:10** Ask Alibi about a clean name. "Clear", and show the three controls it caught.
6. **1:30** Switch in the broken matcher. "Cannot clear: missed 2 of 3."
7. **1:55** Ask a live miner about a year-old transaction. "Pending." Ask Alibi. "Confirmed", with its block number.
8. **2:20** Ask through Telegraph MCP and show the payment record.
9. **2:45** Open the README. Read the score, then one line from "Points lost".

Blur the other miners' names. Record the comparison on the day, because they may have fixed it.

## 15. Submit it

File one entry per miner at [the submission page](https://anjoman.ai/dashboard/submit) or with the script. The wallet that registered the miner must sign. The Anjoman account must have signed in with a wallet at least once.

| Field | What goes in it |
| --- | --- |
| Contact name, email, Discord | required |
| `projectName`, `githubUrl`, `accessUrl`, `howToRun` | required |
| `missions` | at least one, already set in `miners.json` |
| `evidence` | links to the proofs, at a fixed commit, with costs and limits |
| `publicSummary` | two sentences, no banned words |
| `details.pairs` | miner id, intent, quality, availability, serving terms |
| `details.mcp` | the Telegraph MCP question, client, version, network, result, receipt |
| `details.consumption` | uses, dates, routes and payment records |
| `demoUrl`, `liveUrl` | the demo and the base address |

The API requires every field above except `details.consumption`, `demoUrl` and `liveUrl`. The rules still ask for a demo, so send it. Each text answer can be up to 4,000 characters, and each link up to 500. The API takes 30 requests a minute.

```bash
node --env-file=.env.local scripts/submit.mjs alibi-dns          # shows the entry, sends nothing
node --env-file=.env.local scripts/submit.mjs alibi-dns --send
```

Optional: comment `/claim` on a [mission issue](https://github.com/telegraphprotocol/bounties), `/progress` at least every 72 hours, and `/submit` with links. It helps reviewers find the work. It does not replace the entry.

## 16. Limits and open questions

- **Controls can pass while the real name still slips through.** Replayed on 18 live miners, three controls exposed 37 of 40 false clears and missed 3.
- **Judges may count miners on one shared core as one.** Each has its own source, parser and controls, but this is not confirmed. Ask in the mission issue.
- **Mission fit is partly our own argument.** Telegraph's catalogue links 11 of our 22 intents to a mission. It lists none for DNS, mail, TLS, live URL, threat indicator, IP, file hash, CVE score, transaction lookup, wallet balance and storm. Say in each entry who in that mission needs the check.
- **Most entry-test rates come from few miners.** IP reputation is 0 approved of 2, both undecided.
- **Team Cymru is for non-commercial use.** Fine on a testnet with test money. Ask them before mainnet.
- **Terms still to check:** OFAC, UN, UK, EU, GLEIF, Crossref, OpenAlex, Phishing.Database, public RPC nodes. Record each in `evidence/sources.json` before launch.
- **The TLS miner is untested.** The sandbox used for this spec re-signs all traffic, so every bad certificate looked good. The known-bad controls caught that. Test it from the real host.
- **Payout date and Part 1 winners** were not found.
- **This is not legal advice.** A sanctions result is a lead for a person to check.

## 17. Sources

- [Part 2 rules](https://anjoman.ai/dashboard/hackathon/season-2/part-2/rules), [bounties repository](https://github.com/telegraphprotocol/bounties)
- [YAML rules](https://github.com/telegraphprotocol/telegraph-docs/blob/main/miners/yaml-config.md), [registration](https://github.com/telegraphprotocol/telegraph-docs/blob/main/miners/miner-registration.md), [entry test](https://github.com/telegraphprotocol/telegraph-docs/blob/main/miners/miner-validation.md)
- [Submission API](https://github.com/telegraphprotocol/telegraph-docs/blob/main/using/hackathon-submission-api.md), [Telegraph MCP](https://github.com/telegraphprotocol/telegraph-mcp)
- [Apple settlement](https://ofac.treasury.gov/media/25931/download), [NVD limits](https://nvd.nist.gov/developers/start-here), [Team Cymru](https://hash.cymru.com/docs_dns), [Spamhaus DROP](https://www.spamhaus.org/blocklists/do-not-route-or-peer/)
- [Railway plans](https://docs.railway.com/pricing/plans), [Railway Serverless](https://docs.railway.com/reference/app-sleeping), [Railway MCP](https://railway.com/mcp.md)
