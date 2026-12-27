// Registers one miner. Dry run by default. A person runs it with --send.
//   YAML_BASE=https://raw.githubusercontent.com/<you>/alibi/<commit>/yaml node --env-file=.env.local scripts/register.mjs alibi-dns [--send] [--update <id>]
import { readFileSync, writeFileSync, mkdirSync } from "node:fs"; import { createHash } from "node:crypto";
import { createPublicClient, createWalletClient, http, parseAbi, parseEventLogs, isAddress } from "viem"; import { privateKeyToAccount } from "viem/accounts"; import { sepolia } from "viem/chains";
const NODE = "https://devnode.telegraphprotocol.com", DIAMOND = "0x72a70e949362670Bf8bceAd24eFC5b8f950aa08b", USDC = "0xcc194e1a843B658526D0D5C431f670028582Ae17";
const abi = parseAbi(["function isCanonicalIntent(string) view returns (bool)", "function minerBondOf(address) view returns (uint256,uint256,uint256)", "function quoteMinerBond(uint256) view returns (uint256,uint256)",
  "function registerMiner(string,bytes32,address,uint256,string[]) returns (uint256)", "function updateMiner(uint256,string,bytes32,address,uint256,string[]) returns (uint256)",
  "event MinerRegistered(uint256 indexed registrationId, address indexed miner, string yamlUrl, bytes32 yamlHash, address feeAddress, uint256 minPriceUsdc, string[] supportedIntents)"]);
const erc20 = parseAbi(["function approve(address,uint256) returns (bool)", "function allowance(address,address) view returns (uint256)", "function balanceOf(address) view returns (uint256)"]);
const [slug] = process.argv.slice(2), send = process.argv.includes("--send"), up = process.argv.indexOf("--update"), oldId = up > 0 ? BigInt(process.argv[up + 1]) : null;
const m = JSON.parse(readFileSync("miners.json", "utf8")).find(x => x.slug === slug); if (!m) throw new Error(`${slug} is not in miners.json`);
const rpc = http(process.env.SEPOLIA_RPC ?? "https://ethereum-sepolia-rpc.publicnode.com"), pub = createPublicClient({ chain: sepolia, transport: rpc });
const acct = process.env.MINER_PRIVATE_KEY ? privateKeyToAccount(process.env.MINER_PRIVATE_KEY) : null, me = acct?.address ?? process.env.MINER_ADDRESS, fee = process.env.FEE_ADDRESS ?? me; if (!isAddress(me ?? "")) throw new Error("Set MINER_PRIVATE_KEY, or MINER_ADDRESS for a dry run");
const url = `${process.env.YAML_BASE}/${slug}.yaml`, hash = b => "0x" + createHash("sha256").update(b).digest("hex"), local = readFileSync(`yaml/${slug}.yaml`);
const hosted = await fetch(url); if (!hosted.ok) throw new Error(`${url} answered ${hosted.status}`); const h = hash(Buffer.from(await hosted.arrayBuffer()));
const say = (ok, t) => { console.log(ok ? "ok  " : "STOP", t); if (!ok) process.exit(1); };
say(h === hash(local), `hosted YAML matches the local file (${h.slice(0, 14)}…)`);
say(await pub.readContract({ address: DIAMOND, abi, functionName: "isCanonicalIntent", args: [m.intent] }), `${m.intent} is a real intent`);
if (!oldId) say((await (await fetch(`${NODE}/engine/validator/v1/miners/${slug}`)).json()).error === "miner not found", `slug ${slug} is unused`);
const [n, usd] = await pub.readContract({ address: DIAMOND, abi, functionName: "minerBondOf", args: [me] }), [, need] = await pub.readContract({ address: DIAMOND, abi, functionName: "quoteMinerBond", args: [n + (oldId ? 0n : 1n)] }), due = need > usd ? need - usd : 0n;
const [bal, allow] = await Promise.all(["balanceOf", "allowance"].map(f => pub.readContract({ address: USDC, abi: erc20, functionName: f, args: f === "allowance" ? [me, DIAMOND] : [me] })));
console.log(`     bond due ${Number(due) / 1e6} test USDC, wallet holds ${Number(bal) / 1e6}, approved ${Number(allow) / 1e6}`); if (!send) console.log("     dry run: nothing was sent");
if (bal < due) say(false, "not enough test USDC for the bond"); if (!send && allow < due) process.exit(0);
const w = acct && createWalletClient({ account: acct, chain: sepolia, transport: rpc });
if (send && allow < due) { const t = await w.writeContract({ address: USDC, abi: erc20, functionName: "approve", args: [DIAMOND, due] }); await pub.waitForTransactionReceipt({ hash: t, confirmations: 2 }); }
const call = { address: DIAMOND, abi, account: acct ?? me, functionName: oldId ? "updateMiner" : "registerMiner", args: [...(oldId ? [oldId] : []), url, h, fee, 10000n, [m.intent]] };
const sim = await pub.simulateContract(call); say(true, `the contract accepts it, miner id would be ${sim.result}`); if (!send) process.exit(0);
const tx = await w.writeContract(sim.request), rc = await pub.waitForTransactionReceipt({ hash: tx }), id = parseEventLogs({ abi, logs: rc.logs, eventName: "MinerRegistered" })[0]?.args.registrationId ?? sim.result;
mkdirSync("evidence/registrations", { recursive: true }); writeFileSync(`evidence/registrations/${slug}.json`, JSON.stringify({ slug, intent: m.intent, registration_id: String(id), tx, block: Number(rc.blockNumber), yaml_url: url, yaml_sha256: h, network: "Ethereum Sepolia", sent_at: new Date().toISOString() }, null, 2));
console.log(`sent ${tx}\nminer id ${id}. Watch ${NODE}/api/miners/${id}/validation`);
