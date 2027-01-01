# The console page

The service's root address, `https://alibi.linoxbt.tech/` (also `https://alibi-sanctions-production.up.railway.app/`, the address registered on the network), serves one page for people. It lists the 22 checks and runs any of them in the browser.

## What it does

- Lists every check in `miners.json`, grouped by subject, with the network's current verdict for it: approved, waiting (with its place in the queue), live but not graded, or rejected.
- Builds a form from each check's inputs and calls the same route an agent calls, such as `GET /dns?name=github.com&record_type=MX`. The page sends nothing an agent could not send.
- Shows the answer's `status` and `summary`, then the proof for that answer: the 3 entries planted in the same run, whether they were caught, whether the harmless entry was ignored, and the source, its date, the seed and the lookup time.
- Shows every other field of the answer, the raw JSON, and the same call as a `curl` line.

## How the page is laid out

The owner chose the layout of the NEVERHACK site (Site of the Day on Awwwards, 3 June 2025) as the model. The page takes its structure, not its name, artwork or code: a bar with the network's live count, a nav with pill buttons, a large headline with a short lede, and on the right a box that asks a real question. Here that box sends the name typed into it to `GET /sanctions` and shows the answer and its proof. Below that are one card per group of checks, a card that states the rule, and the console.

Each answer in the console shows:

- the check and the time of the run, then what was asked;
- the verdict as a pill: Found, Clear or Cannot clear, then the summary;
- the 3 planted entries as Exhibits A to C, each marked Caught or Missed, and the harmless entry as Exhibit D, marked Left alone. Its value is not shown, because the reply does not list it;
- the source, the source's date, the seed and the lookup time.

The page loads no outside fonts, scripts or images. The colored shapes on the cards are CSS gradients. Motion is switched off when the browser asks for reduced motion.

## Routes it adds

| Route | Returns |
| --- | --- |
| `GET /` | the page, `public/index.html` |
| `GET /catalog` | each check's name, route, intent, inputs and sources from `miners.json`, with the network's verdict. Plants, duds and traps are left out. |

The verdicts are read from `https://devnode.telegraphprotocol.com/api/miners/<id>/validation` at most once every 10 minutes. If the network cannot be reached, the page says so and shows the state last recorded in `evidence/scorecard.json`.

Neither route changes how any check answers. The code is in `src/console.ts`.

## Example inputs

"Fill an example" puts ordinary public values in the form, such as `github.com` or `CVE-2024-3094`. They are written in the page only. No check reads them, and none of them is a control.

## Proof

- `test/console.test.ts`: the page is served as HTML, `/catalog` lists all 22 checks without plants, duds or traps, and an unreachable network is reported as unreachable.
- `test/run-console.cjs` opens the page in a browser and runs every check with its example: `evidence/quality/console-local-2.json` and `evidence/quality/console-live.json`, `evidence/quality/console-live-2.json`, and after the current layout, `evidence/quality/console-live-3.json`.
