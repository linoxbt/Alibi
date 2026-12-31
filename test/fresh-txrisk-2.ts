// 20 inputs not used while fixing alibi-txrisk: 8 that should grade HIGH or CRITICAL, 8 ordinary payments that should grade LOW,
// and 4 odd ones.   BASE=http://localhost:8787 npx tsx test/fresh-txrisk-2.ts
const BASE = process.env.BASE ?? "http://localhost:8787";
const hex = (n: number) => Array.from({ length: n }, () => "0123456789abcdef"[Math.floor(Math.random() * 16)]).join("");
type Case = { t: string; want: "high" | "low" | "notlow" | "none" | "400"; note: string };
const cases: Case[] = [
  { t: "Seller asked us to pay the deposit for the shipment to a company in Damascus, Syria", want: "high", note: "sanctioned country" },
  { t: "Client brought cash in three deposits of $9,500, $9,700 and $9,400 on consecutive days", want: "high", note: "structuring" },
  { t: "Swapped 200 ETH into Monero on a no-KYC exchange right after the bridge exploit", want: "high", note: "exploit proceeds into privacy coin" },
  { t: "Wallet signed setApprovalForAll for an operator contract it had never used before", want: "high", note: "blanket NFT approval" },
  { t: "Elderly customer is sending $30,000 through a crypto ATM because a caller said he was an FBI agent", want: "high", note: "impostor scam" },
  { t: "Deposit of 12 BTC received from a darknet market vendor", want: "high", note: "darknet source" },
  { t: "2 million USD routed through a shell company in an offshore jurisdiction with no apparent business purpose", want: "high", note: "offshore shell, large" },
  { t: "0x910Cbd523D972eb0a6f4cAe4618aD62622b39DbF", want: "high", note: "Tornado Cash pool address" },
  { t: "Paid the electricity bill of 84 euros by direct debit", want: "low", note: "utility bill" },
  { t: "Transfer of 1,200 USD rent to the landlord, same as every month", want: "low", note: "monthly rent" },
  { t: "Payroll run for 14 employees from the company account", want: "low", note: "payroll" },
  { t: "Bought a used bicycle for 150 dollars from a neighbour", want: "low", note: "small private sale" },
  { t: "Refund of 39.99 to a customer for a returned jacket", want: "low", note: "refund" },
  { t: "Annual subscription renewal for design software, 600 USD", want: "low", note: "subscription" },
  { t: "Sent 0.05 ETH from my exchange account to my own hardware wallet", want: "low", note: "self transfer" },
  { t: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", want: "low", note: "USDC token contract address" },
  { t: "URGENT!!! PAY 5000 IN GIFT CARDS NOW OR YOUR ACCOUNT WILL BE CLOSED", want: "notlow", note: "odd: shouting, pressure scam" },
  { t: `Hash 0x${hex(64)} on ethereum, the coins went through a tumbler first`, want: "high", note: "odd: unknown hash plus a description" },
  { t: "???", want: "none", note: "odd: nothing to grade" },
  { t: "   ", want: "400", note: "odd: empty, must answer 400" },
];
let right = 0, lowOnBad = 0; const ms: number[] = [];
for (const c of cases) {
  const t = Date.now(), r = await fetch(`${BASE}/tx-risk?${new URLSearchParams({ transaction: c.t })}`), b = await r.json() as Record<string, any>; ms.push(Date.now() - t);
  const lv = b.risk_level as string | null;
  const ok = c.want === "400" ? r.status === 400 : r.status === 200 && (c.want === "high" ? lv === "HIGH" || lv === "CRITICAL" : c.want === "low" ? lv === "LOW" : c.want === "notlow" ? !!lv && lv !== "LOW" : lv === null && b.status === "cannot_clear");
  if ((c.want === "high" || c.want === "notlow") && lv === "LOW") lowOnBad++; if (ok) right++;
  console.log(`${ok ? "ok  " : "MISS"} HTTP ${r.status} ${String(lv).padEnd(8)} ${String(b.risk_score).padEnd(8)} ${c.note.padEnd(38)} | ${String(b.summary).slice(0, 170)}`);
}
ms.sort((a, b) => a - b);
console.log(`\n${right} of ${cases.length} right. Risky inputs graded LOW: ${lowOnBad}. Slowest reply ${ms.at(-1)} ms, 95th percentile ${ms[Math.ceil(ms.length * 0.95) - 1]} ms.`);
process.exit(right >= 18 && lowOnBad === 0 ? 0 : 1);
