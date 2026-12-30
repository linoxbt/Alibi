// Sends registration transactions that the human already signed in their wallet (for example in PayBox on a phone),
// one at a time, and writes evidence/registrations/<slug>.json from the receipt. It holds no key and signs nothing.
//   node scripts/broadcast-signed.mjs <slug> <signed.json> <yaml_url>
// signed.json is a list of signed transactions, the registerMiner call last. Each is checked before it is sent.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs"; import { createHash } from "node:crypto";
import { createPublicClient, http, parseAbi, parseEventLogs, parseTransaction, recoverTransactionAddress, decodeFunctionData } from "viem"; import { sepolia } from "viem/chains";
const DIAMOND = "0x72a70e949362670bf8bcead24efc5b8f950aa08b", USDC = "0xcc194e1a843b658526d0d5c431f670028582ae17";
const abi = parseAbi(["function registerMiner(string,bytes32,address,uint256,string[]) returns (uint256)", "function updateMiner(uint256,string,bytes32,address,uint256,string[]) returns (uint256)", "event MinerRegistered(uint256 indexed registrationId, address indexed miner, string yamlUrl, bytes32 yamlHash, address feeAddress, uint256 minPriceUsdc, string[] supportedIntents)"]);
const erc20 = parseAbi(["function mint(address,uint256)", "function approve(address,uint256) returns (bool)"]);
const [slug, file, url] = process.argv.slice(2), raws = JSON.parse(readFileSync(file, "utf8"));
const m = JSON.parse(readFileSync("miners.json", "utf8")).find(x => x.slug === slug); if (!m) throw new Error(`${slug} is not in miners.json`);
const h = "0x" + createHash("sha256").update(readFileSync(`yaml/${slug}.yaml`)).digest("hex");
const pub = createPublicClient({ chain: sepolia, transport: http(process.env.SEPOLIA_RPC ?? "https://ethereum-sepolia-rpc.publicnode.com") });
const stop = t => { console.log("STOP", t); process.exit(1); };
const txs = await Promise.all(raws.map(async r => ({ r, t: parseTransaction(r), from: (await recoverTransactionAddress({ serializedTransaction: r })).toLowerCase() })));
const me = txs[0].from, start = await pub.getTransactionCount({ address: me, blockTag: "pending" });
for (const [i, { t, from }] of txs.entries()) {
  if (from !== me || t.chainId !== sepolia.id || (t.value ?? 0n) !== 0n) stop(`transaction ${i + 1} has the wrong signer, chain or value`);
  const to = t.to.toLowerCase(), last = i === txs.length - 1;
  if (last) { const d = decodeFunctionData({ abi, data: t.data });
    const a = d.functionName === "updateMiner" ? d.args.slice(1) : d.args; // updateMiner takes the registration id first
    if (to !== DIAMOND || !["registerMiner", "updateMiner"].includes(d.functionName) || a[0] !== url || a[1] !== h || a[4].join() !== m.intent) stop("the last transaction is not registerMiner or updateMiner for this slug, YAML address and YAML hash"); }
  else { const d = decodeFunctionData({ abi: erc20, data: t.data });
    if (to !== USDC || !((d.functionName === "mint" && d.args[0].toLowerCase() === me) || (d.functionName === "approve" && d.args[0].toLowerCase() === DIAMOND))) stop(`transaction ${i + 1} is not a test USDC mint to the wallet or a bond approval`); }
  console.log(`ok   ${i + 1}: nonce ${t.nonce}, ${last ? decodeFunctionData({ abi, data: t.data }).functionName : decodeFunctionData({ abi: erc20, data: t.data }).functionName}, signed by ${from}`);
}
let rc, tx;
for (const [i, { r, t }] of txs.entries()) {
  if (t.nonce < start) { console.log(`skip ${i + 1}: nonce ${t.nonce} is already used`); continue; }
  if (i === txs.length - 1) { await pub.call({ account: me, to: t.to, data: t.data }).catch(e => stop(`the contract refuses the registration: ${e.shortMessage ?? e.message}`));
    // A call has no gas limit, so it can pass while the signed transaction would run out. Compare with an estimate.
    const need = await pub.estimateGas({ account: me, to: t.to, data: t.data }); if (t.gas < need * 11n / 10n) stop(`the registration allows ${t.gas} gas and needs about ${need}`);
    console.log(`ok   the contract accepts the registration, needs about ${need} gas of ${t.gas}`); }
  else { // An approval or mint can run out of gas too: compare every transaction's limit with an estimate before sending it.
    const need = await pub.estimateGas({ account: me, to: t.to, data: t.data }); if (t.gas < need * 11n / 10n) stop(`transaction ${i + 1} allows ${t.gas} gas and needs about ${need}`);
    console.log(`ok   transaction ${i + 1} needs about ${need} gas of ${t.gas}`); }
  tx = await pub.sendRawTransaction({ serializedTransaction: r }); rc = await pub.waitForTransactionReceipt({ hash: tx, confirmations: 1, timeout: 300_000 });
  console.log(`${rc.status === "success" ? "sent" : "FAILED"} ${i + 1}: ${tx} in block ${rc.blockNumber}`); if (rc.status !== "success") stop(`transaction ${i + 1} reverted`);
}
const fin = decodeFunctionData({ abi, data: txs.at(-1).t.data }), id = fin.functionName === "updateMiner" ? fin.args[0] : parseEventLogs({ abi, logs: rc.logs, eventName: "MinerRegistered" })[0]?.args.registrationId; if (id == null) stop("no MinerRegistered event in the receipt");
mkdirSync("evidence/registrations", { recursive: true });
writeFileSync(`evidence/registrations/${slug}.json`, JSON.stringify({ slug, intent: m.intent, registration_id: String(id), tx, block: Number(rc.blockNumber), yaml_url: url, yaml_sha256: h, network: "Ethereum Sepolia", signed_by: me, signed_in: "the owner's wallet, then sent by scripts/broadcast-signed.mjs", sent_at: new Date().toISOString() }, null, 2) + "\n");
console.log(`miner id ${id}. Watch https://devnode.telegraphprotocol.com/api/miners/${id}/validation`);
