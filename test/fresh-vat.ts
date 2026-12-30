// 20 inputs not used while building alibi-vat, picked live: 8 VAT-registered companies with their own names (public companies,
// unlike the private companies the controls come from), 8 that must not be valid, and 4 odd inputs.  BASE=http://localhost:8787 npx tsx test/fresh-vat.ts
import { fiCheck, noCheck } from "../src/miners/vat.js";
const BASE = process.env.BASE ?? "http://localhost:8787", ua = { accept: "application/json", "user-agent": "Alibi https://github.com/linoxbt/Alibi" };
const j = async (u: string) => (await fetch(u, { headers: ua })).json() as Promise<any>;
const pick = <T>(xs: T[], k: number) => xs.sort(() => Math.random() - 0.5).slice(0, k);
const prh = (await j("https://avoindata.prh.fi/opendata-ytj-api/v3/companies?companyForm=OYJ&page=1")).companies as any[];
const fiName = (c: any) => (c.names.find((n: any) => !n.endDate && n.type === "1") ?? c.names[0]).name, fiVat = (c: any) => c.registeredEntries.some((e: any) => e.register === "6" && !e.endDate) && c.status === "2" && !c.companySituations?.length;
const fiOk = pick(prh.filter(fiVat), 4), fiNo = pick(prh.filter(c => !fiVat(c)), 1);
const nob = (await j(`https://data.brreg.no/enhetsregisteret/api/enheter?organisasjonsform=ASA&registrertIMvaregisteret=true&konkurs=false&underAvvikling=false&size=100`))._embedded.enheter as any[];
const noOk = pick(nob, 4), noNot = pick((await j(`https://data.brreg.no/enhetsregisteret/api/enheter?organisasjonsform=AS&registrertIMvaregisteret=false&konkurs=false&size=50&page=${20 + Math.floor(Math.random() * 50)}`))._embedded.enheter, 2);
const noGone = pick((await j(`https://data.brreg.no/enhetsregisteret/api/enheter?konkurs=true&size=50&page=${Math.floor(Math.random() * 40)}`))._embedded.enheter, 1);
const fiFree = () => { for (;;) { const b = String(3990000 + Math.floor(Math.random() * 9999)), c = fiCheck(b); if (c !== null) return `FI${b}${c}`; } };
const noFree = () => { for (;;) { const b = String(80000000 + Math.floor(Math.random() * 99999)), c = noCheck(b); if (c !== null) return `NO${b}${c}MVA`; } };
type Case = { vendor: string; vat: string; want: "valid" | "invalid" | "cannot" | "bad"; note: string };
const cases: Case[] = [
  ...fiOk.map((c: any) => ({ vendor: fiName(c), vat: `FI${c.businessId.value.replace("-", "")}`, want: "valid" as const, note: "Finnish public company, VAT-registered" })),
  ...noOk.map((e: any) => ({ vendor: e.navn, vat: `NO${e.organisasjonsnummer}MVA`, want: "valid" as const, note: "Norwegian ASA, VAT-registered" })),
  ...fiNo.map((c: any) => ({ vendor: fiName(c), vat: `FI${c.businessId.value.replace("-", "")}`, want: "invalid" as const, note: "Finnish public company, not VAT-registered or not active" })),
  ...noNot.map((e: any) => ({ vendor: e.navn, vat: `NO${e.organisasjonsnummer}MVA`, want: "invalid" as const, note: "Norwegian AS, not VAT-registered" })),
  ...noGone.map((e: any) => ({ vendor: e.navn, vat: `NO${e.organisasjonsnummer}MVA`, want: "invalid" as const, note: "Norwegian entity, bankrupt" })),
  { vendor: "Acme Supplies", vat: fiFree(), want: "invalid", note: "a Finnish number nobody holds" },
  { vendor: "Nordic Trading AS", vat: noFree(), want: "invalid", note: "a Norwegian number nobody holds" },
  { vendor: fiName(fiOk[1]), vat: `FI${noOk[0].organisasjonsnummer.slice(0, 7)}${(fiCheck(noOk[0].organisasjonsnummer.slice(0, 7)) ?? 0) === 9 ? 0 : (fiCheck(noOk[0].organisasjonsnummer.slice(0, 7)) ?? 0) + 1}`, want: "invalid", note: "a Finnish number with a wrong check digit" },
  { vendor: noOk[1].navn, vat: `NO${noOk[2].organisasjonsnummer}MVA`, want: "invalid", note: "a real number given by the wrong company" },
  { vendor: fiName(fiOk[0]), vat: `FI${fiOk[0].businessId.value.replace("-", "")}`.toLowerCase().replace(/^fi(\d{4})/, "fi $1 "), want: "valid", note: "odd: lower case with a space" },
  { vendor: noOk[3].navn.toLowerCase(), vat: `${noOk[3].organisasjonsnummer.replace(/(\d{3})(\d{3})(\d{3})/, "$1 $2 $3")} MVA`, want: "valid", note: "odd: no prefix, MVA suffix, name in lower case" },
  { vendor: "Siemens AG", vat: "DE129274202", want: "cannot", note: "odd: a German number, not covered" },
  { vendor: "Someone", vat: "not a number", want: "bad", note: "odd: makes no sense, must answer 400" },
];
let right = 0, wrongValid = 0; const ms: number[] = [];
for (const c of cases) {
  const t = Date.now(), r = await fetch(`${BASE}/vat?${new URLSearchParams({ vendor: c.vendor, vat_number: c.vat })}`), b = await r.json() as Record<string, any>; ms.push(Date.now() - t);
  const ok = c.want === "bad" ? r.status === 400 : r.status === 200 && (c.want === "valid" ? b.valid === true : c.want === "invalid" ? b.valid === false && b.status === "found" || b.valid === false && b.status === "clear" : b.valid === null && b.status === "cannot_clear");
  if (c.want === "invalid" && b.valid === true) wrongValid++; if (ok) right++;
  console.log(`${ok ? "ok  " : "MISS"} HTTP ${r.status} ${String(b.status).padEnd(12)} valid=${String(b.valid).padEnd(5)} ${c.note.padEnd(52)} | ${String(b.summary).slice(0, 150)}`);
}
ms.sort((a, b) => a - b);
console.log(`\n${right} of ${cases.length} right. Invalid numbers called valid: ${wrongValid}. Slowest reply ${ms.at(-1)} ms, 95th percentile ${ms[Math.ceil(ms.length * 0.95) - 1]} ms.`);
process.exit(right >= 18 && wrongValid === 0 ? 0 : 1);
