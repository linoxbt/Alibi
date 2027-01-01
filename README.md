# Alibi

**Every "clear" needs an alibi.** 15 of 22 checks live on Telegraph. 4 of 9 targets met. Updated 1 January 2027.

## Score

| Measure | Result | Target | Pass | Proof |
| --- | --- | --- | --- | --- |
| Miners past the network's entry test | 16 of 22 | 18 or more | FAIL | [proof](evidence/registrations/) |
| Listed entries cleared by mistake, all miners | not measured | 0 | - | - |
| Same test on other live sanctions miners | not measured | reported, not scored | - | - |
| Broken matcher refused to clear | 4 of 4 runs | every run | pass | [proof](evidence/quality/sanctions.json) |
| Ordinary companies refused by mistake | 0 of 7,940 | under 0.5% | pass | [proof](evidence/quality/sanctions.json) |
| Uptime since launch, checked every 5 minutes | not measured | 99.5% | - | - |
| Slowest miner, 95th percentile | 4.7 s (alibi-papers) | under 5 s | pass | [proof](evidence/quality/papers-fresh-live-2.json) |
| Distinct questions asked through Telegraph MCP | 4, on 31 December and 1 January | 3 or more, on 2 dates | pass | [proof](evidence/mcp/04.json) |
| Hosting cost per day | not measured | under $1 | - | - |

## Miners

| Miner | Intent | Id | Entry test | False clears | Refusals | p95 ms | Proof |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Alibi CVE Score | `CVE_LOOKUP_CVSS` | 7806 | approved | 0 of 20 new inputs | not measured | 3836 | [proof](evidence/registrations/alibi-cve-approved.json) |
| Alibi TLS Certificate | `SSL_VERIFICATION_CERT` | 7802 | approved | 0 of 20 new inputs | not measured | 615 | [proof](evidence/registrations/alibi-tls-approved.json) |
| Alibi Live URL Check | `URL_SCAN_VERDICT` | 7804 | approved | 0 of 20 new inputs | not measured | 1016 | [proof](evidence/registrations/alibi-url-live-approved.json) |
| Alibi Threat Indicator | `THREAT_INTELLIGENCE_INDICATOR` | 7803 | approved | 0 of 20 new inputs | not measured | 229 | [proof](evidence/registrations/alibi-indicator-approved.json) |
| Alibi DNS Record | `DNS_RECORD_LOOKUP_GENERAL` | 7807 | approved | 0 of 20 new inputs | not measured | 750 | [proof](evidence/registrations/alibi-dns-approved.json) |
| Alibi Sanctions Screen | `SANCTIONS_SCREENING_MATCH_GENERAL` | 7579 | approved | 0 of 40 new inputs | 0 of 7,940 ordinary companies | 153 | [proof](evidence/registrations/alibi-sanctions-approved.json) |
| Alibi Paper Finder | `ACADEMIC_SEARCH_GENERAL` | 7805 | approved | 0 of 20 new inputs | not measured | 4687 | [proof](evidence/registrations/alibi-papers-approved.json) |
| Alibi Wallet Balance | `WALLET_BALANCE_CHECK_GENERAL` | 7801 | approved | 0 of 20 new inputs | not measured | 563 | [proof](evidence/registrations/alibi-balance-approved.json) |
| Alibi Filing Monitor | `REGULATORY_FILING_MONITOR_GENERAL` | 7849 | approved | 0 of 20 new inputs | not measured | 1170 | [proof](evidence/registrations/alibi-filings-approved.json) |
| Alibi Company Registry | `CORPORATE_REGISTRY_LOOKUP_GENERAL` | 7847 | approved | 0 of 20 new inputs | not measured | 2637 | [proof](evidence/registrations/alibi-registry-approved.json) |
| Alibi Transaction Lookup | `ONCHAIN_TX_LOOKUP_GENERAL` | 7844 | approved | 0 of 20 new inputs | not measured | 1396 | [proof](evidence/registrations/alibi-tx-approved.json) |
| Alibi Vulnerability Triage | `VULNERABILITY_TRIAGE_GENERAL` | 7895 | registered, not tested yet | 0 of 20 new inputs | not measured | 818 | [proof](evidence/quality/triage-fresh-live-2.json) |
| Alibi Blocklist Count | `URL_SAFE_GENERAL` | 7846 | rejected | 0 of 20 new inputs | not measured | 2580 | [proof](evidence/registrations/alibi-blocklists-rejection-3.json) |
| Alibi File Hash | `MALWARE_DETECTION_HASH` | 7845 | approved | 0 of 20 new inputs | not measured | 221 | [proof](evidence/registrations/alibi-hash-approved.json) |
| Alibi Uptime Check | `SERVER_UPTIME_MONITOR_GENERAL` | 7848 | approved | 0 of 20 new inputs | not measured | 679 | [proof](evidence/registrations/alibi-uptime-approved.json) |
| Alibi Transaction Risk | `TRANSACTION_RISK_GENERAL` | 7873 | rejected | 0 of 20 new inputs graded LOW when risky; 19 of 20 right | not measured | 234 | [proof](evidence/registrations/alibi-txrisk-rejection-2.json) |
| Alibi VAT Check | `VENDOR_VERIFY_GENERAL` | 7872 | active and routable, not graded (inconclusive) | 0 of 20 new inputs | not measured | 2626 | [proof](evidence/quality/vat-fresh-live-2.json) |
| Alibi Mail Security | `EMAIL_SECURITY_GENERAL` | 7850 | rejected | 0 of 20 new inputs | not measured | 277 | [proof](evidence/registrations/alibi-mail-rejection-2.json) |
| Alibi IP Reputation | `THREAT_IP_REPUTATION_GENERAL` | 7890 | rejected three times, stopped | 0 of 20 new inputs | not measured | 181 | [proof](evidence/quality/ip-fresh-6-live.json) |
| Alibi Transfer Proof | `CRYPTO_TRANSFER_VERIFY_GENERAL` | 7888 | approved on the third try (2 of 3 graded), activation pending | 0 of 20 new inputs | not measured | 2448 | [proof](evidence/quality/transfer-fresh-5-live.json) |
| Alibi Package Review | `SECURITY_REVIEW_GENERAL` | 7851 | approved | 0 of 20 new inputs | not measured | 837 | [proof](evidence/registrations/alibi-packages-approved.json) |
| Alibi Storm Alert | `STORM_ALERT_GENERAL` | 7874 | approved | 0 of 20 new inputs | not measured | 2266 | [proof](evidence/registrations/alibi-storm-approved.json) |

## Points lost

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
- 5 of the 22 planned miners are not built yet.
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

## Check the score yourself

```bash
git clone https://github.com/linoxbt/Alibi && cd Alibi && npm ci
npm test
npm run evidence
```

Method and design: [docs/SPEC.md](docs/SPEC.md). Sources and licences: [evidence/sources.json](evidence/sources.json).
