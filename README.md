# Alibi

**Every "clear" needs an alibi.** 6 of 22 checks live on Telegraph. 3 of 9 targets met. Updated 30 December 2026.

## Score

| Measure | Result | Target | Pass | Proof |
| --- | --- | --- | --- | --- |
| Miners past the network's entry test | 6 of 22 | 18 or more | FAIL | [proof](evidence/registrations/) |
| Listed entries cleared by mistake, all miners | not measured | 0 | - | - |
| Same test on other live sanctions miners | not measured | reported, not scored | - | - |
| Broken matcher refused to clear | 4 of 4 runs | every run | pass | [proof](evidence/quality/sanctions.json) |
| Ordinary companies refused by mistake | 0 of 7,940 | under 0.5% | pass | [proof](evidence/quality/sanctions.json) |
| Uptime since launch, checked every 5 minutes | not measured | 99.5% | - | - |
| Slowest miner, 95th percentile | 4.7 s (alibi-papers) | under 5 s | pass | [proof](evidence/quality/papers-fresh-live-2.json) |
| Distinct questions asked through Telegraph MCP | not measured | 3 or more, on 2 dates | - | - |
| Hosting cost per day | not measured | under $1 | - | - |

## Miners

| Miner | Intent | Id | Entry test | False clears | Refusals | p95 ms | Proof |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Alibi CVE Score | `CVE_LOOKUP_CVSS` | 7806 | approved | 0 of 20 new inputs | not measured | 3836 | [proof](evidence/registrations/alibi-cve-approved.json) |
| Alibi TLS Certificate | `SSL_VERIFICATION_CERT` | 7802 | approved | 0 of 20 new inputs | not measured | 615 | [proof](evidence/registrations/alibi-tls-approved.json) |
| Alibi Live URL Check | `URL_SCAN_VERDICT` | 7804 | queued | 0 of 20 new inputs | not measured | 1016 | [proof](evidence/registrations/alibi-url-live.json) |
| Alibi Threat Indicator | `THREAT_INTELLIGENCE_INDICATOR` | 7803 | queued | 0 of 20 new inputs | not measured | 229 | [proof](evidence/registrations/alibi-indicator.json) |
| Alibi DNS Record | `DNS_RECORD_LOOKUP_GENERAL` | 7807 | approved | 0 of 20 new inputs | not measured | 750 | [proof](evidence/registrations/alibi-dns-approved.json) |
| Alibi Sanctions Screen | `SANCTIONS_SCREENING_MATCH_GENERAL` | 7579 | approved | 0 of 40 new inputs | 0 of 7,940 ordinary companies | 153 | [proof](evidence/registrations/alibi-sanctions-approved.json) |
| Alibi Paper Finder | `ACADEMIC_SEARCH_GENERAL` | 7805 | approved | 0 of 20 new inputs | not measured | 4687 | [proof](evidence/registrations/alibi-papers-approved.json) |
| Alibi Wallet Balance | `WALLET_BALANCE_CHECK_GENERAL` | 7801 | approved | 0 of 20 new inputs | not measured | 563 | [proof](evidence/registrations/alibi-balance-approved.json) |
| Alibi Filing Monitor | `REGULATORY_FILING_MONITOR_GENERAL` | not measured | not measured | not measured | not measured | not measured | - |
| Alibi Company Registry | `CORPORATE_REGISTRY_LOOKUP_GENERAL` | not measured | not measured | not measured | not measured | not measured | - |
| Alibi Transaction Lookup | `ONCHAIN_TX_LOOKUP_GENERAL` | not measured | not measured | not measured | not measured | not measured | - |
| Alibi Vulnerability Triage | `VULNERABILITY_TRIAGE_GENERAL` | not measured | not measured | not measured | not measured | not measured | - |
| Alibi Blocklist Count | `URL_SAFE_GENERAL` | not measured | not measured | not measured | not measured | not measured | - |
| Alibi File Hash | `MALWARE_DETECTION_HASH` | not measured | not measured | not measured | not measured | not measured | - |
| Alibi Uptime Check | `SERVER_UPTIME_MONITOR_GENERAL` | not measured | not measured | not measured | not measured | not measured | - |
| Alibi Transaction Risk | `TRANSACTION_RISK_GENERAL` | not measured | not measured | not measured | not measured | not measured | - |
| Alibi VAT Check | `VENDOR_VERIFY_GENERAL` | not measured | not measured | not measured | not measured | not measured | - |
| Alibi Mail Security | `EMAIL_SECURITY_GENERAL` | not measured | not measured | not measured | not measured | not measured | - |
| Alibi IP Reputation | `THREAT_IP_REPUTATION_GENERAL` | not measured | not measured | not measured | not measured | not measured | - |
| Alibi Transfer Proof | `CRYPTO_TRANSFER_VERIFY_GENERAL` | not measured | not measured | not measured | not measured | not measured | - |
| Alibi Package Review | `SECURITY_REVIEW_GENERAL` | not measured | not measured | not measured | not measured | not measured | - |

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
- 15 of the 22 planned miners are not built yet.

## Check the score yourself

```bash
git clone https://github.com/linoxbt/Alibi && cd Alibi && npm ci
npm test
npm run evidence
```

Method and design: [docs/SPEC.md](docs/SPEC.md). Sources and licences: [evidence/sources.json](evidence/sources.json).
