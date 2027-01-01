# Writes evidence/submission/<slug>.json for each approved miner, from miners.json,
# the scorecard and the saved proofs. Every link points at one fixed commit.
#   python3 scripts/submission-text.py <commit>
import json, glob, os, sys, urllib.parse
C = sys.argv[1]
BASE = "https://alibi-sanctions-production.up.railway.app"
GH = f"https://github.com/linoxbt/Alibi/blob/{C}/"
ms = {m["slug"]: m for m in json.load(open("miners.json"))}
sc = json.load(open("evidence/scorecard.json"))["miners"]
EX = {"alibi-sanctions": {"name": "Acme Trading Ltd"}, "alibi-registry": {"company": "Equinor ASA", "jurisdiction": "Norway"},
  "alibi-filings": {"entity": "Boeing", "period": "last 12 months"}, "alibi-dns": {"name": "github.com", "record_type": "MX"},
  "alibi-tls": {"host": "github.com"}, "alibi-uptime": {"target": "https://www.debian.org"}, "alibi-url-live": {"url": "https://www.python.org"},
  "alibi-indicator": {"indicator": "1.1.1.1"}, "alibi-hash": {"indicator": "275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f"},
  "alibi-cve": {"cve_id": "CVE-2024-3094"}, "alibi-triage": {"cve_id": "CVE-2023-4863"}, "alibi-packages": {"target": "npm:lodash@4.17.15"},
  "alibi-balance": {"address": "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2", "chain": "ethereum"},
  "alibi-tx": {"tx_hash": "0x80a10b8155245b2f931c635625f0bb13d5c0518511b78e10a59c64896416fbd1", "chain": "base"},
  "alibi-transfer": {"tx_hash": "0x80a10b8155245b2f931c635625f0bb13d5c0518511b78e10a59c64896416fbd1", "chain": "base"},
  "alibi-papers": {"query": "retrieval augmented generation evaluation"}, "alibi-storm": {"location": "Miami, Florida", "window_hours": "72"}}
QDIR = {"alibi-url-live": "urlscan"}
MCP = ("Four questions were asked through Telegraph MCP by our own client (scripts/mcp-ask.mjs, Node 22) against the Telegraph MCP server version 2.4.5 "
  "on the Telegraph network, paid from our Anjoman account balance in USDC through the escrow rail. Each run saves the account balance before and after.\n"
  "1. 31 December: 'What is the current price of bitcoin in US dollars?' Answered by miner 7316 (Argus Crypto Spot Price), about $50,800. Record: " + GH + "evidence/raw/mcp/02.txt\n"
  "2. 31 December: 'What is the CVSS v3 base score of CVE-2021-44228, and is it on the CISA known exploited list?' Answered by miner 6495 (cve-brief) for $0.01. "
  "This is the same question class as alibi-cve. Record: " + GH + "evidence/raw/mcp/03.txt\n"
  "3. 31 December: a weather forecast for Lagos, in the same run. Record: " + GH + "evidence/raw/mcp/03.txt\n"
  "4. 1 January: 'What is the current price of ether in US dollars?' Answered by miner 6599 from Coinbase's API, about $1,605, for $0.01. "
  "Spendable balance went from $14.96 to $14.95. Record: " + GH + "evidence/raw/mcp/04.txt\n"
  "Summary files with command, time, commit and output fingerprint: " + GH + "evidence/mcp/03.json and " + GH + "evidence/mcp/04.json")
def latest(s, kind):
    d = QDIR.get(s, s[6:]); f = sorted(glob.glob(f"evidence/quality/{d}-{kind}*.json"), key=os.path.getmtime)
    return f[-1] if f else None
out = []
for s, v in sc.items():
    if "approved" not in str(v.get("state")): continue
    m = ms[s]; ex = EX[s]; url = f"{BASE}{m['path']}?{urllib.parse.urlencode(ex)}"
    ver = f"evidence/registrations/{s}-approved.json"
    if not os.path.exists(ver): ver = f"evidence/registrations/{s}-verdict-1.json"
    verdict = json.load(open(ver))["claim"]
    params = "; ".join(f"{p['name']} ({'required' if p.get('required') else 'optional'}): {p.get('description','')}" for p in m["params"])
    links = [("Network verdict", ver), ("Registration", f"evidence/registrations/{s}.json"),
             ("Controls run against the live source", latest(s, "controls")), ("20 new inputs", latest(s, "fresh")),
             ("Sources and their terms", "evidence/sources.json"), ("Scorecard, with points lost", "evidence/scorecard.json"), ("Demo video", "demo/alibi-demo.mp4")]
    ev = "\n".join(f"{a}: {GH}{b}" for a, b in links if b) + ("\nCost: the hosting is one Railway service shared by all 22 routes; the sources are free public feeds. "
         "Limits: each source's call limits are listed in evidence/sources.json.")
    fc = v.get("false_clears", "not measured"); p95 = v.get("p95_ms")
    pairs = (f"Miner {s}, registration {v['id']}, intent {m['intent']}, route GET {BASE}{m['path']}.\n"
      f"Quality: {verdict}. False clears: {fc}. 95th percentile answer time: {p95} ms" + (f". {v['note']}" if v.get("note") else "") + ".\n"
      f"Availability: hosted on Railway, health at {BASE}/health. Uptime over time: not measured. Sources: {m['sources']}. "
      f"If a source fails, the answer is status cannot_clear with a reason, never a false no.\n"
      "Serving terms: free, no key, HTTP 200 for every question the route understood, 400 only for input that makes no sense.")
    text = {"slug": s, "registration_id": v["id"], "missions": m["missions"],
      "howToRun": (f"Call it over HTTP: GET {url}\nParameters: {params}\n"
        "Every reply has the intent's fields, status (found, clear or cannot_clear), a one-sentence summary, and an alibi block: source, source date, "
        "the 3 planted controls and whether each was caught, the harmless control, the seed and the time taken.\n"
        "Run it yourself: git clone https://github.com/linoxbt/Alibi && cd Alibi && npm ci && npm start, then open http://localhost:8787. "
        "Tests: npm test. The page at the base address runs every check in a browser."),
      "evidence": ev,
      "publicSummary": (m["does"] + " It says clear only after the same run catches 3 planted entries known to exist and leaves 1 harmless entry alone; "
        "otherwise it answers cannot_clear."),
      "mcp": MCP, "pairs": pairs,
      "consumption": ("Use so far is our own: the 20-input runs and control runs linked in the evidence, and the network's graded questions. "
        "Independent consumers, repeat use and ranked routes: not measured.")}
    for k in ["howToRun", "evidence", "publicSummary", "mcp", "pairs", "consumption"]:
        assert 0 < len(text[k]) <= 4000, (s, k, len(text[k]))
    json.dump(text, open(f"evidence/submission/{s}.json", "w"), indent=2, ensure_ascii=False); open(f"evidence/submission/{s}.json", "a").write("\n")
    out.append(s)
print(len(out), "entries:", " ".join(out))
