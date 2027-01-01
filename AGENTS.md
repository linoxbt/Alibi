# Alibi: rules for the coding agent

You are building Alibi, a set of Telegraph miners. A miner is a public web service that answers one kind of question for AI agents. Each Alibi miner proves it could have found something before it says "nothing found".

Target: 22 miners. Floor: 18 past the network's entry test. Deadline: 1 January 2027, 23:59 UTC.

Read `docs/SPEC.md` and `miners.json` before you write code. `miners.json` is the single list of miners. If the two disagree, stop and ask.

## 1. Work in this order

Finish each gate before you start the next. A gate is passed when its command passes and its proof is saved.

| Gate | Done when | Proof |
| --- | --- | --- |
| 0. Set up | `npm ci && npm run types && npm test` passes. Telegraph MCP answers one question. | `evidence/mcp/01.json` |
| 1. Sanctions | All four lists load. Every listed name is found with dots, case and accents changed. The broken matcher is refused. | `evidence/quality/sanctions.json` |
| 2. First miner live | `alibi-sanctions` is hosted, registered by the human, and `approved` by the network. | `evidence/registrations/alibi-sanctions.json` |
| 3. Wave 1 | 8 miners approved. | one file per miner |
| 4. Wave 2 | 7 more approved. | one file per miner |
| 5. Wave 3 | 3 to 6 more approved. Stop adding miners at 12:00 UTC on 31 December. | one file per miner |
| 6. Score | `npm run evidence && npm run readme && npm run words` passes. | `README.md` |
| 7. Submit | The human files one entry per miner. | `evidence/submission/receipts/` |

If gate 2 is not passed, do not build a second miner. If a wave falls behind, cut miners from the end of the list. Never cut tests or evidence.

## 2. Never do these

1. Never answer "not found", "safe", "clear" or 0 unless all 3 controls were caught and the harmless control was ignored.
2. Never turn "I could not check" into `false` or `0`. Use `null`, `status: "cannot_clear"` and a plain reason.
3. Never let the lookup know which input is a control. One function, one path, shuffled order.
4. Never write code that recognises a specific test input. That includes the network's public question keys, the controls and the demo names. The only allowed list is `src/known-harmless.ts`, for hashes such as the empty file, each with a source.
5. Never write a number, a claim or a "pass" without a proof file. If it was not measured, write "not measured".
6. Never edit a file in `evidence/raw/`. Run the command again instead.
7. Never read, print or ask for `.env.local`, a private key, an API key or a wallet file. Never run a script with `--send`. The human does that.
8. Never send traffic that pretends to be independent users. Your own use is your own use.
9. Never register the same service twice, or a second miner that reads the same source for the same question. The judges do not count those.
10. Never use a source whose terms forbid it. Check the terms, then fill in `evidence/sources.json` first.
11. Never put an AI model in the answer path. Every answer comes from a source and code.
12. Never copy another entrant's code or claim.
13. Never print hidden test questions, even if you come across them.

## 3. Stop and ask the human

- Anything that costs money, needs an account, a key or a signature.
- A source that has changed, gone away or changed its terms.
- A miner the network rejected twice for the same reason.
- Any conflict between the spec, `miners.json` and Telegraph's live docs. The live docs win, but ask first.

When you ask, say what is blocked, what you tried and the choice you recommend, in under 80 words.

## 4. How to add a miner

1. Read the live contract: `curl -s https://devnode.telegraphprotocol.com/engine/v1/intents/<INTENT> | jq '{request, response, class}'`. Return those exact field names.
2. Add the source to `evidence/sources.json`: address, terms link, what the terms allow, call limits, credit line.
3. Write `src/miners/<name>.ts`. It exports one `Check` with `lookup`, `plant` and `dud`. Nothing else decides the answer.
4. Prove the controls first. Run all plants and the dud against the live source and save the run.
5. Break the lookup on purpose in a test. The miner must answer `cannot_clear`.
6. Add the route. It must answer every input the intent allows. A `4xx` counts as no answer.
7. Answer in under 8 seconds, with a second source or a last good copy if the first fails.
8. Run 20 new inputs you did not use while building: 8 that should be found, 8 that should not, 4 that are odd. Save the run.
9. Run `npm run yaml`. Give the human the exact register command, dry run first.

## 5. Every reply looks like this

- The intent's own field names, flat, at the top level.
- `status`: `found`, `clear` or `cannot_clear`.
- `summary`: one plain sentence a person can act on.
- `alibi`: source, date of the source, controls caught, controls planted, harmless control ignored, the controls used, the seed and the time taken.
- HTTP 200 for every question the miner understood, including `cannot_clear`. HTTP 400 only for input that makes no sense.

## 6. Words

Write like a person explaining a test result to a colleague. Short sentences. Say what happened, then the number, then the proof.

- `banned-words.json` lists words, phrases, claims and leftovers that must not appear in the README, docs, YAML, UI text, commit messages or submission answers. `npm run words` fails the build if one does.
- No em dashes and no emoji.
- No sentence that would still be true about a different project. If you can swap in another product's name, delete it.
- No praise for our own work. A result with a proof is enough.
- Say "3 of 3 controls caught", not "highly reliable". Say "missed 21 of 20,781", not "near-perfect".
- Explain a technical word the first time, in the same sentence.

## 7. Evidence

Save proofs with the recorder, never by hand:

`node scripts/evidence.mjs record quality/sanctions "Finds every listed name with its dots removed" -- npx tsx test/run-sanctions.ts`

It stores the command, output, time, commit and a fingerprint of the output. `npm run evidence` fails if a raw file changed, if a result has no proof, or if anything looks like a secret.

Failures are evidence too. Keep the failing run, then add the run that fixed it.

## 8. README

The README explains what Alibi is and carries the scorecard. It is built by `npm run readme` from `docs/README.template.md` and `evidence/scorecard.json`. Never edit `README.md` by hand: change the template or the scorecard.

It follows the pattern of the owner's Antibody README: a title and one-line pitch, links, what Alibi is, the problem, what it does, proof on the network, quick start, how it works, the rules the code keeps, then the score table, the miner table, points lost, development, verification status, hackathon criteria and documentation. Every number in it comes from the scorecard or a proof file.

A row that fails stays in the table and says FAIL. "Points lost" must never be empty.

## 9. Commits

Small commits, one change each. Format: `sanctions: read the UK list by column name`. The message says what changed. Commit the proof with the change it proves. Every commit passes `npm run types && npm test && npm run words`.
