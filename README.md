# Alibi

**Every "clear" needs an alibi.** 0 of 22 checks live on Telegraph. 0 of 9 targets met. Updated not yet.

## Score

| Measure | Result | Target | Pass | Proof |
| --- | --- | --- | --- | --- |
| Miners past the network's entry test | not measured | 18 or more | - | - |
| Listed entries cleared by mistake, all miners | not measured | 0 | - | - |
| Same test on other live sanctions miners | not measured | reported, not scored | - | - |
| Broken matcher refused to clear | not measured | every run | - | - |
| Ordinary companies refused by mistake | not measured | under 0.5% | - | - |
| Uptime since launch, checked every 5 minutes | not measured | 99.5% | - | - |
| Slowest miner, 95th percentile | not measured | under 5 s | - | - |
| Distinct questions asked through Telegraph MCP | not measured | 3 or more, on 2 dates | - | - |
| Hosting cost per day | not measured | under $1 | - | - |

## Miners

| Miner | Intent | Id | Entry test | False clears | Refusals | p95 ms | Proof |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Alibi CVE Score | `CVE_LOOKUP_CVSS` | not measured | not measured | not measured | not measured | not measured | - |
| Alibi TLS Certificate | `SSL_VERIFICATION_CERT` | not measured | not measured | not measured | not measured | not measured | - |
| Alibi Live URL Check | `URL_SCAN_VERDICT` | not measured | not measured | not measured | not measured | not measured | - |
| Alibi Threat Indicator | `THREAT_INTELLIGENCE_INDICATOR` | not measured | not measured | not measured | not measured | not measured | - |
| Alibi DNS Record | `DNS_RECORD_LOOKUP_GENERAL` | not measured | not measured | not measured | not measured | not measured | - |
| Alibi Sanctions Screen | `SANCTIONS_SCREENING_MATCH_GENERAL` | not measured | not measured | not measured | not measured | not measured | - |
| Alibi Paper Finder | `ACADEMIC_SEARCH_GENERAL` | not measured | not measured | not measured | not measured | not measured | - |
| Alibi Wallet Balance | `WALLET_BALANCE_CHECK_GENERAL` | not measured | not measured | not measured | not measured | not measured | - |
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

- Nothing measured yet.

## Check the score yourself

```bash
git clone https://github.com/YOUR_GITHUB/alibi && cd alibi && npm ci
npm test
npm run evidence
```

Method and design: [docs/SPEC.md](docs/SPEC.md). Sources and licences: [evidence/sources.json](evidence/sources.json).
