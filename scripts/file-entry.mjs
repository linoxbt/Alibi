// Files one entry through Telegraph's signed submission API, for a wallet that signs elsewhere (PayBox).
//   node scripts/file-entry.mjs message <slug> <accountWallet> <dir>   writes the text to sign into <dir>
//   node scripts/file-entry.mjs send <slug> <dir> <signature>          sends it within its 10 minutes, saves the receipt
// Contact details come from CONTACT_NAME, CONTACT_EMAIL and DISCORD_USERNAME. The signed message stays in <dir>, outside the repo.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const [mode, slug, a, b] = process.argv.slice(2), BASE = "https://alibi-sanctions-production.up.railway.app";
const m = JSON.parse(readFileSync("miners.json", "utf8")).find(x => x.slug === slug), t = JSON.parse(readFileSync(`evidence/submission/${slug}.json`, "utf8"));
if (mode === "message") {
  const message = ["Telegraph Hackathon S2P2", "Action: submit", "Track: MINER", `Item: ${t.registration_id}`, `Account: ${a}`, `Issued: ${new Date().toISOString().replace(/\.\d+Z$/, "Z")}`].join("\n");
  writeFileSync(`${b}/${slug}.msg`, message); console.log(message); process.exit(0);
}
const need = k => { if (!process.env[k]) throw new Error(`Set ${k}`); return process.env[k]; };
const message = readFileSync(`${a}/${slug}.msg`, "utf8");
const body = { message, signature: b, contactName: need("CONTACT_NAME"), contactEmail: need("CONTACT_EMAIL"), discordUsername: need("DISCORD_USERNAME"),
  projectName: m.name, githubUrl: "https://github.com/linoxbt/Alibi", accessUrl: `${BASE}${m.path}`, liveUrl: "https://alibi.linoxbt.tech",
  demoUrl: "https://youtu.be/j5O_9TqUGYw", missions: t.missions, contentLinks: t.contentLinks ?? [],
  howToRun: t.howToRun, evidence: t.evidence, publicSummary: t.publicSummary, details: { pairs: t.pairs, mcp: t.mcp, consumption: t.consumption } };
const r = await fetch("https://backend.telegraphprotocol.com/hackathon/signed/submissions", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const out = await r.json().catch(() => ({}));
mkdirSync("evidence/submission/receipts", { recursive: true });
writeFileSync(`evidence/submission/receipts/${slug}.json`, JSON.stringify({ slug, registration_id: t.registration_id, status: r.status, id: out.id ?? null, error: r.ok ? null : out, sent_at: new Date().toISOString() }, null, 2) + "\n");
console.log(r.status, r.ok ? `entry ${out.id}` : JSON.stringify(out)); process.exit(r.ok ? 0 : 1);
