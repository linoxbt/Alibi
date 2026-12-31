// Talks to Telegraph MCP over stdio, as an MCP client would, and prints every reply in full.
// Usage: node scripts/mcp-ask.mjs '<json list of [tool, args] calls>'
// The API key is never read here: TELEGRAPH_API_KEY is a placeholder, and the network proxy puts the real key on each request.
// NODE_USE_ENV_PROXY=1 makes Node's fetch go through that proxy; without it the placeholder reached the network and was refused (401).
import { spawn } from "node:child_process";
const VERSION = "2.4.5", calls = JSON.parse(process.argv[2] ?? "[]");
const p = spawn("npx", ["-y", `@telegraphprotocol/telegraph-protocol-mcp@${VERSION}`], { env: { ...process.env, NODE_USE_ENV_PROXY: "1", TELEGRAPH_API_KEY: "tgk_placeholder_set_by_the_proxy_0000" }, stdio: ["pipe", "pipe", "inherit"] });
let buf = "", id = 0; const waiting = new Map();
p.stdout.on("data", d => { buf += d; let i; while ((i = buf.indexOf("\n")) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 1); if (!line.trim()) continue;
  const m = JSON.parse(line); if (m.id != null && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } } });
const rpc = (method, params) => new Promise((res, rej) => { const n = ++id; waiting.set(n, res); p.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: n, method, params }) + "\n"); setTimeout(() => rej(new Error(`${method} timed out`)), 180_000).unref(); });
const init = await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "alibi-evidence", version: "1.0.0" } });
p.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
console.log(JSON.stringify({ when_utc: new Date().toISOString(), client: { name: "alibi-evidence (scripts/mcp-ask.mjs)", node: process.version }, server: init.result?.serverInfo, telegraph_mcp_version: VERSION }, null, 1));
for (const [tool, args] of calls) {
  const r = tool === "tools/list" ? await rpc("tools/list", {}) : await rpc("tools/call", { name: tool, arguments: args ?? {} });
  console.log(`\n=== ${tool} ${JSON.stringify(args ?? {})}`);
  if (tool === "tools/list") console.log(r.result.tools.map(t => `${t.name}: ${JSON.stringify(t.inputSchema?.properties ?? {})}`.slice(0, 600)).join("\n"));
  else console.log(JSON.stringify(r.result ?? r.error, null, 1));
}
p.kill(); process.exit(0);
