import { readFileSync } from "node:fs";
import { type Check, rng } from "../alibi.js"; import { csv } from "./sanctions.js"; import { rpc, TX_CHAINS } from "./tx.js";

/** A crypto address OFAC lists, with the currency the file names for it and the entry it belongs to. */
export type Listed = { address: string; currency: string; entry_id: string; list: string; holder: string };
export type Kind = "evm" | "tron" | "btc" | "other";
export type AddrHit = Listed & { party: string };

const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
/** EVM and bech32 addresses are not case sensitive, so they are kept in lower case. Base58 addresses are, so they are kept as written. */
export const norm = (a: string) => /^0x[0-9a-f]{40}$/i.test(a) || /^(bc1|ltc1|tb1)/i.test(a) ? a.toLowerCase() : a;
export function kindOf(a: string): Kind {
  if (/^0x[0-9a-f]{40}$/i.test(a)) return "evm";
  if (/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(a)) return "tron";
  if (/^bc1[a-z0-9]{25,62}$/i.test(a) || /^[13][1-9A-HJ-NP-Za-km-z]{25,34}$/.test(a)) return "btc";
  return "other";
}

/** Every "Digital Currency Address - XXX addr" in the remarks of OFAC's SDN and non-SDN files. */
export function loadListed(dir: string): Listed[] {
  const out: Listed[] = [];
  for (const [f, list] of [["sdn.csv", "US OFAC SDN"], ["cons_prim.csv", "US OFAC non-SDN"]] as const)
    for (const r of csv(readFileSync(`${dir}/${f}`, "latin1")))
      for (const [, cur, a] of (r[11] ?? "").matchAll(/Digital Currency Address - ([A-Za-z0-9]+) ([A-Za-z0-9]{20,})/g))
        out.push({ address: norm(a), currency: cur, entry_id: r[0], list, holder: r[1] });
  return out;
}

/** Pulls what can be checked out of free text: transaction hashes, then addresses. */
export function partsOf(text: string): { hashes: string[]; addresses: string[] } {
  const hashes = [...new Set([...text.matchAll(/(?<![0-9a-zA-Z])(0x)?([0-9a-fA-F]{64})(?![0-9a-zA-Z])/g)].map(m => (m[1] ? "0x" : "") + m[2].toLowerCase()))];
  const rest = text.replace(/(0x)?[0-9a-fA-F]{64}/g, " ");
  const addresses = [...new Set([...rest.matchAll(/[A-Za-z0-9]{25,100}/g)].map(m => m[0])
    .filter(t => /^0x[0-9a-f]{40}$/i.test(t) || kindOf(t) !== "other" || (/\d/.test(t) && /[a-z]/i.test(t) && t.length >= 26)).map(norm))];
  return { hashes, addresses };
}

/** A chain named in the text ("on base", "BSC"), if any. */
export function chainHint(text: string): string | null {
  const t = ` ${text.toLowerCase().replace(/[^a-z0-9 ]/g, " ")} `;
  for (const [k, c] of Object.entries(TX_CHAINS)) for (const n of [k, ...c.aliases]) if (!/^\d+$/.test(n) && t.includes(` ${n} `)) return k;
  return /\bbsc\b/.test(t) ? "bnb" : /\beth\b/.test(t) ? "ethereum" : null;
}

function randomOf(kind: Kind, r: () => number): string {
  const pick = (s: string, n: number) => Array.from({ length: n }, () => s[Math.floor(r() * s.length)]).join("");
  return kind === "evm" ? "0x" + pick("0123456789abcdef", 40) : kind === "tron" ? "T" + pick(B58, 33)
    : kind === "btc" ? "bc1q" + pick("023456789acdefghjklmnpqrstuvwxyz", 38) : pick(B58, 40);
}

/** The question is the set of parties to a transaction. One lookup checks every one against OFAC's addresses.
 *  Controls are sets of the same size and kind holding one listed address among random ones; the dud holds random addresses only. */
export function txriskCheck(listed: () => Listed[], asOf: () => string | null): Check<string[], AddrHit> {
  let idx: Map<string, Listed[]> | null = null, from: Listed[] | null = null;
  const index = () => { const l = listed(); if (l !== from) { idx = new Map(); for (const x of l) idx.set(x.address, [...(idx.get(x.address) ?? []), x]); from = l; } return idx!; };
  const kindFor = (q: string[]) => kindOf(q[0] ?? "0x0000000000000000000000000000000000000000");
  return { source: "US OFAC SDN and non-SDN digital currency addresses", asOf: async () => asOf(),
    async lookup(q) { const m = index(); if (!m.size) throw new Error("the OFAC address list is empty");
      return q.flatMap(p => (m.get(norm(p)) ?? []).map(x => ({ ...x, party: p }))); },
    async plant(q, n, seed) {
      const k = kindFor(q), r = rng(seed), pool = [...new Set(listed().filter(x => kindOf(x.address) === k && !q.includes(x.address)).map(x => x.address))];
      if (!pool.length) return [];
      return Array.from({ length: Math.min(n, pool.length) }, () => {
        const set = Array.from({ length: Math.max(0, q.length - 1) }, () => randomOf(k, r)), at = Math.floor(r() * (set.length + 1));
        set.splice(at, 0, pool.splice(Math.floor(r() * pool.length), 1)[0]); return set; }); },
    async dud(q, seed) { const r = rng(seed ^ 0x2545f491), k = kindFor(q); return Array.from({ length: Math.max(1, q.length) }, () => randomOf(k, r)); } };
}

const TRANSFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
export type Resolved = { chain: string; parties: string[]; signals: string[]; extra: number; status: "confirmed" | "reverted" | "pending" };

/** Finds an EVM transaction on one chain and lists its parties: sender, recipient, and both sides of every token Transfer log.
 *  Returns null when the node says it does not have it; throws when the node cannot answer. */
export async function resolveEvm(chain: string, hash: string): Promise<Resolved | null> {
  const C = TX_CHAINS[chain], url = (C.history ?? C.rpc)[0];
  const t = await rpc<Record<string, string> | null>(url, "eth_getTransactionByHash", [hash]); if (!t) return null;
  const parties = new Set<string>([t.from.toLowerCase(), ...(t.to ? [t.to.toLowerCase()] : [])]), signals: string[] = []; let extra = 0;
  const value = Number(BigInt(t.value)) / 1e18;
  if (!t.blockNumber) return { chain, parties: [...parties], signals: ["The transaction is not in a block yet."], extra: 0, status: "pending" };
  const [rc, code, sent] = await Promise.all([
    rpc<{ status: string; logs: { topics: string[] }[] } | null>(url, "eth_getTransactionReceipt", [hash]).catch(() => null),
    t.to ? rpc<string>(url, "eth_getCode", [t.to, "latest"]).catch(() => null) : Promise.resolve(null),
    t.to ? rpc<string>(url, "eth_getTransactionCount", [t.to, "latest"]).catch(() => null) : Promise.resolve(null)]);
  for (const l of (rc?.logs ?? []).slice(0, 40)) if (l.topics[0] === TRANSFER && l.topics.length >= 3)
    for (const tp of l.topics.slice(1, 3)) parties.add("0x" + tp.slice(26).toLowerCase());
  const status = rc?.status === "0x0" ? "reverted" : "confirmed";
  if (status === "reverted") signals.push("The transaction reverted, so it moved nothing.");
  if (value >= 100) { extra += 0.2; signals.push(`It moved ${value.toFixed(2)} ${C.symbol}, a large amount.`); }
  if (code === "0x" && sent === "0x0" && t.to) { extra += 0.15; signals.push(`The recipient ${t.to.toLowerCase()} has never sent a transaction.`); }
  if (code && code !== "0x") signals.push(`The recipient ${t.to!.toLowerCase()} is a contract.`);
  if (!rc) signals.push("The node did not return the receipt, so token transfers inside it were not read.");
  return { chain, parties: [...parties].filter(p => p !== "0x0000000000000000000000000000000000000000"), signals, extra, status };
}

/** Finds a Bitcoin transaction and lists the addresses it paid and up to 8 it spent from. */
export async function resolveBtc(hash: string): Promise<Resolved | null> {
  const url = TX_CHAINS.bitcoin.rpc[0];
  const call = async <T>(method: string, params: unknown[]) => { const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "1.0", id: 1, method, params }), signal: AbortSignal.timeout(4000) });
    const d = await r.json().catch(() => null) as { result?: T; error?: { code: number; message: string } | null } | null; if (!d) throw new Error(`the node answered HTTP ${r.status}`);
    if (d.error) { if (d.error.code === -5) return null; throw new Error(`the node said: ${d.error.message}`); } return d.result as T; };
  type Tx = { txid: string; blockhash?: string; vin: { txid?: string; vout?: number }[]; vout: { value: number; scriptPubKey: { address?: string } }[] };
  const t = await call<Tx | null>("getrawtransaction", [hash, true]); if (!t) return null;
  const parties = new Set(t.vout.map(o => o.scriptPubKey.address).filter((a): a is string => !!a));
  const prev = await Promise.all(t.vin.filter(i => i.txid).slice(0, 8).map(i => call<Tx | null>("getrawtransaction", [i.txid, true]).then(p => p?.vout[i.vout!]?.scriptPubKey.address).catch(() => undefined)));
  for (const a of prev) if (a) parties.add(a);
  const signals = t.vin.length > 8 ? [`Only 8 of its ${t.vin.length} inputs were traced back to an address.`] : [];
  const btc = t.vout.reduce((a, o) => a + o.value, 0); let extra = 0;
  if (btc >= 10) { extra += 0.2; signals.push(`It moved ${btc.toFixed(4)} BTC, a large amount.`); }
  return { chain: "bitcoin", parties: [...parties].map(norm), signals, extra, status: t.blockhash ? "confirmed" : "pending" };
}

export const LEVELS = [[0.3, "LOW"], [0.6, "MEDIUM"], [0.85, "HIGH"], [Infinity, "CRITICAL"]] as const;
export const levelOf = (s: number) => LEVELS.find(([t]) => s < t)![1];

/** Tornado Cash's own contracts, copied from OFAC's 2022 notices (snapshots/tornado-cash-ofac-2022.json). Delisted in 2025, still a mixer. */
export function loadMixers(file: string): Set<string> {
  const j = JSON.parse(readFileSync(file, "utf8")) as { addresses: string[] };
  if (!Array.isArray(j.addresses) || j.addresses.length < 30) throw new Error(`${file} holds too few addresses`);
  return new Set(j.addresses.map(a => a.toLowerCase()));
}

/** Red flags read from a written description of a payment or transfer. Each rule names its source: the FATF report "Virtual Assets
 *  Red Flag Indicators of Money Laundering and Terrorist Financing" (September 2020), FinCEN's structuring rule (31 U.S.C. 5324) and
 *  scam advisories, and OFAC's comprehensive country programs. Plain patterns, no model. A rule does not fire when a negation
 *  ("no", "not", "never", "without") comes just before its match. */
export type Rule = { id: string; weight: number; says: string; source: string; test: RegExp; examples: string[] };
export const RULES: Rule[] = [
  { id: "sanctioned_place", weight: 0.75, says: "involves a place under comprehensive US sanctions", source: "OFAC country programs",
    test: /\b(iran(ian)?|north korea(n)?|dprk|pyongyang|syria(n)?|cuba(n)?|crimea(n)?|donetsk|luhansk|sevastopol)\b/i, examples: ["the buyer is based in Tehran, Iran", "funds go to a trading firm in Pyongyang, North Korea"] },
  { id: "mixer", weight: 0.65, says: "passes through a mixer or tumbler that hides where funds came from", source: "FATF red flags 2020, anonymity",
    test: /\b(tornado ?cash|tornado pool|(coin|crypto|bitcoin)?\s?mix(er|ers|ing service)|tumbler|tumbling|coin ?join|wasabi wallet|samourai|whirlpool|sinbad|chipmixer|blender\.io|railgun)\b/i, examples: ["the coins were sent through a mixer first", "deposited into Tornado Cash"] },
  { id: "illicit_source", weight: 0.7, says: "involves funds from a hack, ransomware, a darknet market or other crime", source: "FATF red flags 2020, source of funds",
    test: /\b(stolen|hack(ed|er|ers)?|exploit(ed|er)?|ransom(ware)?|darknet|dark ?web (market|vendor|shop)|illicit|proceeds of (crime|fraud)|scam(med)? (victims?|proceeds|funds))\b/i, examples: ["the coins came from the exchange hack last month", "paid by a darknet market vendor wallet"] },
  { id: "drainer", weight: 0.7, says: "matches a wallet drainer or phishing pattern", source: "FBI IC3 and FinCEN scam advisories",
    test: /\b(drainer|seed phrase|recovery phrase|private key|claim (your|the|an)? ?airdrop|fake (site|website|dapp|app)|phishing|impersonat\w*|wallet ?connect\b.*\b(claim|verify|sync))/i, examples: ["the site asked for the seed phrase to claim the airdrop", "signed on a fake dapp copying a known exchange"] },
  { id: "structuring", weight: 0.62, says: "looks like structuring: amounts split to stay under the $10,000 reporting line", source: "FinCEN, 31 U.S.C. 5324",
    test: /(\$|usd|us dollars?|eur|€)\s?9[,.]?\d{3}\b|\b9[,.]?\d{3}(\.\d+)?\s?(\$|usd|dollars|eur|€)|just (under|below) (\$|usd )?10[,.]?000|\b(split|broken up|divided) (it )?(into|across) (several|multiple|many|\d+)|\b(several|multiple|many|\d+) (smaller|small) (transfers|payments|deposits|withdrawals|wires)|\bstructur(ed|ing)\b/i, examples: ["a wire of $9,800, the third just under $10,000 this week", "the sum was split into several smaller deposits"] },
  { id: "unlimited_approval", weight: 0.6, says: "grants a contract unlimited power to move the wallet's tokens", source: "FATF red flags 2020, unusual transactions; Revoke.cash guidance",
    test: /\b(unlimited|infinite|max(imum)?|uint256(\.max)?|2\^256)\b[^.]{0,30}\b(approv\w*|allowance|spend)|\bsetApprovalForAll\b|\bapprove\([^)]*(max|unlimited|f{8,})|\bpermit2?\b[^.]{0,30}\b(unlimited|max)/i, examples: ["approve(spender, unlimited) on USDT", "setApprovalForAll for an unknown operator"] },
  { id: "rapid_movement", weight: 0.45, says: "moves funds straight through, the layering step of laundering", source: "FATF red flags 2020, transaction patterns",
    test: /\b(immediately|instantly|right away|within (minutes|an hour|seconds)) (forwarded|moved|withdrawn|sent on|swapped|bridged|cashed out)|\b(rapid(ly)?|quickly) (moved|withdrawn|forwarded|cycled)|\bpass[- ]through\b|\blayering\b|\bchain[- ]hopp\w*|\bpeel(ing)? chain\b/i, examples: ["the deposit was immediately forwarded to three new wallets", "funds were chain hopping across four bridges"] },
  { id: "card_testing", weight: 0.5, says: "looks like card testing: many small charges or repeated declines", source: "Visa and FBI card fraud guidance",
    test: /\bcard testing\b|\b(many|multiple|several|dozens of|\d+) ((small|tiny|\$\d(\.\d\d)?|\$0\.\d\d) ){1,2}(charges|authori[sz]ations|transactions|payments)|\b(multiple|several|many|repeated) (declines|declined (cards|attempts|payments))|\b(several|multiple|many|\d+) (different )?cards (were )?(tried|used)/i, examples: ["40 small $1 authorizations on different cards in a minute", "repeated declines, then a large order"] },
  { id: "investment_scam", weight: 0.6, says: "matches an investment or romance scam: promised returns from someone met online", source: "FBI IC3 and FinCEN pig butchering alert (FIN-2023-Alert005)",
    test: /\bguaranteed (returns?|profits?|income|yield)\b|\bdouble your (money|crypto|bitcoin|investment)\b|\bpig[- ]butcher\w*|\b(met|friend|partner|match) (online|on a dating (app|site)|on (whatsapp|telegram|instagram|facebook))|\bromance scam\b|\b(investment|trading|crypto) (platform|app|site|website) (was |were )?(recommended|introduced|suggested|shared) by\b|\b(from|on) a dating (app|site|website)\b/i, examples: ["a friend met online promised guaranteed returns", "the trading app was introduced by someone from a dating site"] },
  { id: "pressure_payment", weight: 0.5, says: "matches a pressure scam: urgency, an impostor, or payment by gift card or crypto ATM", source: "FTC and FBI IC3 scam advisories",
    test: /\bgift ?cards?\b|\b(urgent(ly)?|act now|immediately or|or your account will)\b|\btech support\b|\b(irs|police|bank|government|fbi) (agent |officer )?(is |are |was )?(calling|asking|demanding|said)|\b(bitcoin|crypto) atm\b|\bgrand(son|daughter|child) (is |was )?in (jail|trouble)/i, examples: ["the caller said to pay urgently with gift cards", "a bank officer said to move savings through a bitcoin ATM"] },
  { id: "privacy_or_no_kyc", weight: 0.35, says: "uses a privacy coin or a service with no identity checks", source: "FATF red flags 2020, anonymity",
    test: /\b(monero|xmr|privacy coin|no[- ]kyc|without kyc|anonymous (exchange|account|wallet)|p2p (cash|exchange|trader)|unlicensed exchange|unregistered (exchange|msb))\b/i, examples: ["swapped to Monero on a no-KYC exchange", "sold through a P2P cash trader"] },
  { id: "shell_or_offshore", weight: 0.45, says: "runs through an offshore shell or nominee with no clear business reason", source: "FinCEN shell company advisory (FIN-2006-G014)",
    test: /\b(shell (company|companies|firm|entity)|nominee (director|owner|account)|offshore (account|company|entity|trust)|no (clear|apparent|obvious) (business|economic) (purpose|reason))\b/i, examples: ["paid to a shell company in an offshore centre", "the transfer has no apparent business purpose"] },
  { id: "mismatch", weight: 0.3, says: "details do not line up: names, countries or addresses differ", source: "FinCEN and card network fraud guidance",
    test: /\b(name|names|country|countries|address|details) (do(es)?n'?t|do(es)? not) match\b|\bmismatch(ed)?\b|\b(vpn|proxy|tor) (ip|address|connection)\b|\bbilling\b[^.]{0,40}\bshipping\b[^.]{0,20}\b(differ|different)/i, examples: ["the billing and shipping countries are different", "the card name does not match the account"] },
  { id: "new_counterparty", weight: 0.25, says: "sends to a new or unknown counterparty", source: "FATF red flags 2020, new relationships",
    test: /\bnew(ly)? (opened |created |registered )?(account|wallet|address|payee|beneficiary|recipient|counterparty)\b|\bfirst[- ]time (payee|recipient|counterparty|transfer)\b|\bnever (used|seen|paid) before\b|\bunknown (recipient|wallet|address|party|counterparty|sender)\b|\bfresh (wallet|address)\b|\bunverified (recipient|wallet|counterparty|contract|token)\b/i, examples: ["paid to a newly opened account", "sent to a fresh wallet never seen before"] },
];
/** Words that make a payment look ordinary. They lower the score only when no rule weighing 0.5 or more fired. */
export const ORDINARY = /\b(long[- ](time|standing)|recurring|monthly|regular|payroll|salary|rent|utility|known (supplier|vendor|customer|counterparty)|existing (supplier|vendor|customer|client)|verified (supplier|vendor|business|merchant)|invoice|subscription|refund)\b/i;
const NEG = /\b(no|not|never|without|non|zero|none)\b[\w\s,-]{0,12}$/i;
export type RuleHit = { rule: string; says: string; source: string; matched: string; weight: number };
export function readText(text: string): RuleHit[] {
  const out: RuleHit[] = [];
  for (const r of RULES) { const g = new RegExp(r.test.source, r.test.flags.includes("g") ? r.test.flags : r.test.flags + "g");
    for (const m of text.matchAll(g)) { if (NEG.test(text.slice(Math.max(0, m.index! - 24), m.index!))) continue; out.push({ rule: r.id, says: r.says, source: r.source, matched: m[0].trim(), weight: r.weight }); break; } }
  // Size: the larger the sum in dollars or euros, the more a mistake costs.
  const amounts = [...text.matchAll(/(?:\$|usd\s?|eur\s?|€)\s?(\d[\d,]*(?:\.\d+)?)\s?(k|m|million|thousand)?|(\d[\d,]*(?:\.\d+)?)\s?(k|m|million|thousand)?\s?(?:usd|dollars|eur|euros|usdc|usdt)\b/gi)]
    .filter(m => !/\b(under|below|over|above|than|threshold|limit of)\s*$/i.test(text.slice(Math.max(0, m.index! - 14), m.index!)))
    .map(m => { const n = Number((m[1] ?? m[3]).replace(/,/g, "")), u = (m[2] ?? m[4] ?? "").toLowerCase(); return n * (u === "k" || u === "thousand" ? 1e3 : u === "m" || u === "million" ? 1e6 : 1); }).filter(Number.isFinite);
  const top = Math.max(0, ...amounts);
  if (top >= 10_000) out.push({ rule: "large_amount", says: `moves a large sum (about ${Math.round(top).toLocaleString("en-US")})`, source: "FinCEN currency transaction reporting threshold", matched: String(top), weight: top >= 1e6 ? 0.3 : top >= 1e5 ? 0.2 : 0.12 });
  return out;
}
export const combine = (ws: number[]) => 1 - ws.reduce((p, w) => p * (1 - w), 1);
/** The description check, run blind through withAlibi like every other check. Controls are ordinary sentences with one red flag
 *  from the rules' own examples written into them; the dud is an ordinary sentence with none. */
const PLAIN = ["A payment was made on Tuesday afternoon.", "The transfer went out from the business account.", "This covers the order placed last week.", "The sender asked for a receipt by email."];
export function textCheck(): Check<string, RuleHit> {
  return { source: "Red-flag rules from FATF (2020), FinCEN and OFAC country programs", asOf: async () => "2020-09-14",
    async lookup(t) { return readText(t).filter(h => h.rule !== "large_amount"); },
    async plant(_q, n, seed) { const r = rng(seed), rules = [...RULES].sort(() => r() - 0.5).slice(0, n);
      return rules.map(x => `${PLAIN[Math.floor(r() * PLAIN.length)]} Note: ${x.examples[Math.floor(r() * x.examples.length)]}.`); },
    async dud(_q, seed) { const r = rng(seed ^ 0x7e57); return `${PLAIN[Math.floor(r() * PLAIN.length)]} It was 120 dollars for office chairs.`; } };
}
