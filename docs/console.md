# The console page

The service's root address, `https://alibi-sanctions-production.up.railway.app/`, serves one page for people. It lists the 22 checks and runs any of them in the browser.

## What it does

- Lists every check in `miners.json`, grouped by subject, with the network's current verdict for it: approved, waiting (with its place in the queue), live but not graded, or rejected.
- Builds a form from each check's inputs and calls the same route an agent calls, such as `GET /dns?name=github.com&record_type=MX`. The page sends nothing an agent could not send.
- Shows the answer's `status` and `summary`, then the proof for that answer: the 3 entries planted in the same run, whether they were caught, whether the harmless entry was ignored, and the source, its date, the seed and the lookup time.
- Shows every other field of the answer, the raw JSON, and the same call as a `curl` line.

## How an answer is laid out

Each answer is drawn as a case record, because that is what an alibi is: a claim shown next to the evidence for it.

- A tab names the check and the time of the run, and the first line repeats what was asked.
- The verdict is a stamp: Found, Clear or Cannot clear. It lands after the exhibits are on the page, in the order the check works: controls first, verdict second.
- The 3 planted entries are Exhibits A to C, each marked Caught or Missed. The harmless entry is Exhibit D, drawn with a dashed edge and marked Left alone. Its value is not shown, because the reply does not list it.
- Under the exhibits: the source, the source's date, the seed and the lookup time.

The layout borrows two ideas from pages listed on Awwwards. People's Audit (Devoco Studio, nominee, June 2026) presents a budget as an open case where every figure cites a source. Alethia (++hellohello, Site of the Day, 5 August 2026) labels each measurement as verified where it appears. No code, type or image was taken from either. The page still loads no outside fonts, scripts or images, and the motion is switched off when the browser asks for reduced motion.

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
- `test/run-console.cjs` opens the page in a browser and runs every check with its example: `evidence/quality/console-local-2.json` and `evidence/quality/console-live.json`, and after the case-record layout, `evidence/quality/console-live-2.json`.
