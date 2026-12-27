// Files one competition entry for one miner. Dry run by default. A person runs it with --send.
//   node --env-file=.env.local scripts/submit.mjs alibi-dns [--send]
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs"; import { privateKeyToAccount } from "viem/accounts";
const [slug] = process.argv.slice(2), send = process.argv.includes("--send"), json = f => JSON.parse(readFileSync(f, "utf8")), need = k => { if (!process.env[k]) throw new Error(`Set ${k} in .env.local`); return process.env[k]; };
const m = json("miners.json").find(x => x.slug === slug), reg = json(`evidence/registrations/${slug}.json`), text = json(`evidence/submission/${slug}.json`);
for (const k of ["howToRun", "evidence", "publicSummary", "mcp", "pairs", "consumption"]) if (typeof text[k] !== "string" || !text[k].trim() || text[k].length > 4000) throw new Error(`evidence/submission/${slug}.json: ${k} must be 1 to 4,000 characters`);
const acct = privateKeyToAccount(need("MINER_PRIVATE_KEY"));
const message = ["Telegraph Hackathon S2P2", "Action: submit", "Track: MINER", `Item: ${reg.registration_id}`, `Account: ${need("ANJOMAN_ACCOUNT_WALLET")}`, `Issued: ${new Date().toISOString().replace(/\.\d+Z$/, "Z")}`].join("\n");
const body = { message, signature: await acct.signMessage({ message }), contactName: need("CONTACT_NAME"), contactEmail: need("CONTACT_EMAIL"), discordUsername: need("DISCORD_USERNAME"), projectName: m.name, githubUrl: need("REPO_URL"), accessUrl: `${need("BASE_URL")}${m.path}`, liveUrl: need("BASE_URL"), demoUrl: need("DEMO_URL"), missions: m.missions,
  howToRun: text.howToRun, evidence: text.evidence, publicSummary: text.publicSummary, details: { pairs: text.pairs, mcp: text.mcp, consumption: text.consumption } };
if (!send) { console.log("dry run: nothing was sent\n" + message + "\n" + JSON.stringify({ ...body, message: "(above)", signature: "(hidden)" }, null, 2)); process.exit(0); }
const r = await fetch("https://backend.telegraphprotocol.com/hackathon/signed/submissions", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }), out = await r.json().catch(() => ({}));
mkdirSync("evidence/submission/receipts", { recursive: true }); writeFileSync(`evidence/submission/receipts/${slug}.json`, JSON.stringify({ status: r.status, id: out.id ?? null, error: r.ok ? null : out, sent_at: new Date().toISOString() }, null, 2));
console.log(r.status, r.ok ? `entry ${out.id}` : JSON.stringify(out)); process.exit(r.ok ? 0 : 1);
