# Last good copies

Each file here is a copy of a public list, used only when the live download fails. An answer read from a copy says the copy's date.

| File | Source | Copied (UTC) | Licence |
| --- | --- | --- | --- |
| phishing-domains-ACTIVE.txt.gz | https://phish.co.za/latest/phishing-domains-ACTIVE.txt | 2026-12-30T11:42:25Z | MIT, see Phishing.Database-LICENSE.txt |
| tornado-cash-ofac-2022.json | https://ofac.treasury.gov/recent-actions/20220808 and /20221108 | 2026-12-31T08:15:31Z | US government work, public domain |

SHA-256 of the unpacked file: bc0a6a7115dd08f051737f7b4b3d8e83a87ae0d78a3a48b1e3f2c2db92ca28d6

tornado-cash-ofac-2022.json is not a fallback: OFAC's 2022 notices do not change, so this copy is the source alibi-txrisk reads. Rebuild it with `node scripts/fetch-mixers.mjs`.
