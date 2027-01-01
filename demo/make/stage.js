"use strict";
// Deterministic motion stage: render(t) draws the frame at time t (seconds). window.CUES lists every sound effect time.
const $ = id => document.getElementById(id);
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const E = {
  lin: t => t, out: t => 1 - Math.pow(1 - t, 3), out5: t => 1 - Math.pow(1 - t, 5), in: t => t * t * t,
  inOut: t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2,
  back: t => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
  expo: t => t >= 1 ? 1 : 1 - Math.pow(2, -10 * t),
};
const P = (t, a, d, e = E.out) => e(cl((t - a) / d));
const lerp = (a, b, k) => a + (b - a) * k;
function S(el, o) {
  let tr = "";
  if (o.c) tr += "translate(-50%,-50%) "; else if (o.cx) tr += "translate(-50%,0) ";
  if (o.persp) tr += `perspective(${o.persp}px) `;
  tr += `translate3d(${(o.x || 0).toFixed(2)}px,${(o.y || 0).toFixed(2)}px,0) `;
  if (o.ry) tr += `rotateY(${o.ry}deg) `; if (o.rx) tr += `rotateX(${o.rx}deg) `; if (o.r) tr += `rotate(${o.r}deg) `;
  const s = o.s ?? 1; tr += `scale(${o.sx ?? s},${o.sy ?? s})`;
  el.style.transform = tr; el.style.opacity = (o.o ?? 1).toFixed(3);
  el.style.filter = o.blur > 0.05 ? `blur(${o.blur.toFixed(2)}px)` : "";
}
const SC = {}; TL.scenes.forEach(s => SC[s.id] = s);
const L = (id, i) => SC[id].lines[i].start, Le = (id, i) => SC[id].lines[i].end, Lm = (id, i, f) => L(id, i) + (Le(id, i) - L(id, i)) * f;
const ST = id => SC[id].start, EN = id => SC[id].end;
const CUES = []; const cue = (t, type, gain = 1) => CUES.push({ t: +t.toFixed(3), type, gain });

// ---------- shared cue times (used by both the drawing and the sound list) ----------
const K = {};
function times() {
  K.hookChat = L("hook", 0) - 0.8; K.hookType = L("hook", 1) - 0.05; K.hookTypeD = 1.6;
  K.hookDots = L("hook", 2) - 0.55; K.hookA = L("hook", 2) + 0.35; K.hookBlur = L("hook", 3); K.hookB1 = L("hook", 4); K.hookB2 = Lm("hook", 4, 0.44);
  const T = ST("title"); K.T = T; K.tick = T + 0.05; K.d1 = T + 0.3; K.d2 = T + 0.62; K.d3 = T + 0.94; K.ring = T + 1.3; K.word = T + 1.05; K.wdot = T + 1.7; K.wring = T + 1.95; K.tag = T + 2.35; K.shine = T + 2.7;
  K.pbMoney = L("problem", 0) + 0.3; K.pbMoneyD = Le("problem", 0) - L("problem", 0) - 0.5; K.pbA = L("problem", 2); K.pbB = L("problem", 3); K.pbLink = L("problem", 4); K.pbStamp = Lm("problem", 4, 0.78); K.pbEnd = L("problem", 5);
  K.idNum = L("idea", 0) + 0.2; K.idPills = L("idea", 1); K.idPillsD = Le("idea", 1) - L("idea", 1); K.idOne = L("idea", 2); K.idRule = L("idea", 3); K.idUl = Lm("idea", 3, 0.5);
  K.ruL = L("rule", 0) + 0.3; K.ruABC = L("rule", 1) + 0.5; K.ruD = L("rule", 2) + 0.15; K.ruY = L("rule", 3); K.ruMask = L("rule", 3) + 0.9; K.ruShuf = L("rule", 3) + 1.1; K.ruIn = L("rule", 3) + 2.5;
  K.ruRes = L("rule", 5) + 0.2; K.ruClear = Lm("rule", 5, 0.72); K.ruMiss = L("rule", 6) + 0.35; K.ruCannot = L("rule", 6) + 0.75; K.ruWhy = L("rule", 6) + 1.2; K.ruCode = L("rule", 7) - 0.2; K.ruStrike = L("rule", 7) + 0.7; K.ruNew = L("rule", 7) + 1.0;
  K.apWin = ST("app") - 0.4; K.apUrl = L("app", 0) + 0.2; K.apCur = L("app", 1) - 0.2; K.apClick = L("app", 1) + 0.75; K.apMenu = L("app", 1) + 0.9; K.apZoom = L("app", 1) + 1.3; K.apPage = L("app", 2) + 0.1; K.apHl = L("app", 2) + 1.2;
  K.saCur = L("sanctions", 0) + 0.2; K.saClick = Le("sanctions", 0) + 0.1; K.saLists = L("sanctions", 1); K.saVerdict = L("sanctions", 2) - 0.1; K.saPan = Lm("sanctions", 2, 0.62);
  K.saEx = [0, 1, 2].map(i => L("sanctions", 3) + 0.35 + i * 0.62); K.saEx.push(Lm("sanctions", 3, 0.74));
  K.saK = L("sanctions", 4); K.saKClick = L("sanctions", 5) + 0.2; K.saKVerdict = L("sanctions", 5) + 0.6; K.saSide = L("sanctions", 6) - 0.1; K.saC3 = Lm("sanctions", 6, 0.62);
  K.moRow = L("more", 0); K.mo = [L("more", 1) - 0.2, L("more", 2) - 0.2, L("more", 3) - 0.2];
  K.reCode = ST("reply") - 0.1; K.reN1 = L("reply", 1); K.reN2 = Lm("reply", 1, 0.3); K.reN3 = Lm("reply", 1, 0.62); K.reN4 = L("reply", 2); K.reEnd = L("reply", 3) - 0.2;
  K.pr = [0, 1, 2, 3].map(i => L("proof", i) + 0.1); K.prTree = L("proof", 4) - 0.1;
  K.clLine = L("close", 0) - 0.2; K.clLogo = L("close", 1) - 0.6; K.clTag = L("close", 1) + 1.3; K.clUrl = L("close", 1) + 2.0; K.clSmall = L("close", 1) + 2.6; K.fade = TL.total - 1.4;
}
function buildCues() {
  // scene transitions
  for (const s of TL.scenes.slice(1)) cue(s.start - 0.3, "whoosh", s.id === "title" ? 0.9 : 0.7);
  cue(0.2, "riser_long", 0.6);
  cue(K.hookChat + 0.2, "pop", 0.5);
  for (let i = 0; i < 38; i++) cue(K.hookType + i * (K.hookTypeD / 38), "key", 0.35 + 0.15 * ((i * 7) % 3) / 2);
  cue(K.hookA, "pop", 0.8); cue(K.hookBlur, "down", 0.6); cue(K.hookB1, "hit_soft", 0.8); cue(K.hookB2, "hit_soft", 0.7);
  cue(K.T - 1.2, "riser", 0.7); cue(K.tick, "swish", 0.7); cue(K.d1, "dot", 0.9); cue(K.d2, "dot", 0.9); cue(K.d3, "dot", 0.9); cue(K.ring, "chime", 0.8); cue(K.d3 + 0.05, "impact", 0.8); cue(K.wdot, "dot", 0.6); cue(K.tag, "shimmer", 0.6);
  for (let i = 0; i < 24; i++) cue(K.pbMoney + i * (K.pbMoneyD / 24) * Math.pow(i / 24, .6), "tick", 0.25);
  cue(K.pbA, "slide", 0.7); cue(K.pbB, "slide", 0.7); cue(K.pbLink, "glitch", 0.5); cue(K.pbStamp, "stamp", 1.0); cue(K.pbEnd, "down", 0.6);
  cue(K.idNum, "hit_soft", 0.7); for (let i = 0; i < 22; i++) cue(K.idPills + i * (K.idPillsD / 22), "blip", 0.28); cue(K.idOne, "impact", 0.6); cue(K.idUl, "swish", 0.6);
  cue(K.ruL, "pop", 0.5); for (let i = 0; i < 3; i++) cue(K.ruABC + i * 0.35, "pop", 0.6); cue(K.ruD, "pop", 0.5); cue(K.ruY, "slide", 0.6); cue(K.ruShuf, "shuffle", 0.8);
  for (let i = 0; i < 5; i++) cue(K.ruIn + i * 0.3, "suck", 0.45);
  for (let i = 0; i < 4; i++) cue(K.ruRes + i * 0.45, "tick_ok", 0.7); cue(K.ruClear, "success", 0.9); cue(K.ruMiss, "error", 0.8); cue(K.ruCannot, "impact", 0.7); cue(K.ruStrike, "swish", 0.7); cue(K.ruNew, "pop", 0.6);
  cue(K.apUrl, "type_burst", 0.5); cue(K.apClick, "click", 0.9); cue(K.apZoom, "zoom", 0.5); cue(K.apPage, "swish", 0.5); cue(K.apHl, "blip", 0.5);
  cue(K.saClick, "click", 0.9); for (let i = 0; i < 5; i++) cue(K.saLists + 0.2 + i * 0.28, "blip", 0.4); cue(K.saVerdict + 0.35, "success", 0.7); cue(K.saPan, "zoom", 0.4);
  K.saEx.forEach((t, i) => cue(t, "tick_ok", i === 3 ? 0.6 : 0.7)); cue(K.saKClick, "click", 0.9); cue(K.saKVerdict + 0.3, "impact", 0.8); cue(K.saSide, "slide", 0.6); cue(K.saC3, "success", 0.8);
  cue(K.moRow, "shuffle", 0.5); K.mo.forEach(t => cue(t, "zoom", 0.6));
  cue(K.reCode, "pop", 0.4); for (const t of [K.reN1, K.reN2, K.reN3, K.reN4]) cue(t, "blip", 0.5); cue(K.reEnd, "impact", 0.6);
  K.pr.forEach(t => { cue(t, "hit_soft", 0.7); for (let i = 0; i < 10; i++) cue(t + 0.1 + i * 0.11, "tick", 0.18); }); cue(K.prTree, "swish", 0.6);
  cue(K.clLogo - 0.9, "riser", 0.6); cue(K.clLogo + 0.25, "impact", 0.9); cue(K.clLogo + 0.35, "chime", 0.7); cue(K.clUrl, "shimmer", 0.5);
  CUES.sort((a, b) => a.t - b.t);
}

// ---------- logo ----------
function mountLogo(wrap, w) {
  wrap.innerHTML = LOGO; const svg = wrap.querySelector("svg"); svg.setAttribute("width", w); svg.removeAttribute("height"); svg.style.overflow = "visible";
  const [gs, gw] = svg.children; const tick = gs.querySelector("path"), cs = gs.querySelectorAll("circle");
  const letters = gw.querySelector("g"), wc = gw.querySelectorAll(":scope > circle");
  for (const c of [...cs, ...wc]) { c.style.transformBox = "fill-box"; c.style.transformOrigin = "center"; }
  const len = tick.getTotalLength(); tick.style.strokeDasharray = len;
  const ringLen = 2 * Math.PI * 29; cs[3].style.strokeDasharray = ringLen;
  const wrLen = 2 * Math.PI * 11.04; wc[1].style.strokeDasharray = wrLen;
  return { svg, tick, len, dots: [cs[0], cs[1], cs[2]], ring: cs[3], ringLen, letters, wdot: wc[0], wring: wc[1], wrLen };
}
function drawLogo(g, t, o) { // o: times
  g.tick.style.strokeDashoffset = g.len * (1 - P(t, o.tick, 0.85, E.inOut));
  g.tick.style.opacity = t > o.tick ? 1 : 0;
  [o.d1, o.d2, o.d3].forEach((d, i) => { const k = P(t, d, 0.42, E.back); g.dots[i].style.transform = `scale(${k})`; g.dots[i].style.opacity = cl((t - d) * 8); });
  g.ring.style.strokeDashoffset = g.ringLen * (1 - P(t, o.ring, 0.6, E.inOut)); g.ring.style.opacity = t > o.ring ? 1 : 0;
  const w = P(t, o.word, 0.75); g.letters.style.transform = `translateX(${lerp(-40, 0, w)}px)`; g.letters.style.opacity = w;
  const k = P(t, o.wdot, 0.4, E.back); g.wdot.style.transform = `scale(${k})`; g.wdot.style.opacity = cl((t - o.wdot) * 8);
  g.wring.style.strokeDashoffset = g.wrLen * (1 - P(t, o.wring, 0.5, E.inOut)); g.wring.style.opacity = t > o.wring ? 1 : 0;
}

// ---------- camera for screenshots inside a window ----------
function cam(el, W, H, s, cx, cy, IW, IH) { // keep (cx,cy) of the image at the view centre, clamped to the image
  let tx = W / 2 - cx * s, ty = H / 2 - cy * s;
  tx = cl(tx, W - IW * s, 0); ty = cl(ty, Math.min(0, H - IH * s), 0);
  el.style.transform = `translate(${tx.toFixed(2)}px,${ty.toFixed(2)}px) scale(${s.toFixed(4)})`;
}
const camMix = (a, b, k) => ({ s: lerp(a.s, b.s, k), x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k) });
function box(el, b, IW, IH, pad = 10) { el.style.left = (b[0] * IW - pad) + "px"; el.style.top = (b[1] * IH - pad) + "px"; el.style.width = (b[2] * IW + 2 * pad) + "px"; el.style.height = (b[3] * IH + 2 * pad) + "px"; }
const ctr = (b, IW, IH) => ({ x: (b[0] + b[2] / 2) * IW, y: (b[1] + b[3] / 2) * IH });

// ---------- captions: spoken words written as a person would read them ----------
const WRITE = [
  [/four hundred and sixty six thousand, nine hundred and twelve dollars/, "$466,912"], [/S I S, D dot O dot O/, "SIS d.o.o."], [/S I S, D O O/, "SIS DOO"],
  [/Karner D O O/, "Karner doo"], [/alibi dot lino x b t dot tech/, "alibi.linoxbt.tech"], [/github dot com/, "github.com"],
  [/D N S/g, "DNS"], [/T L S/g, "TLS"], [/C V E/g, "CVE"], [/the U N, the U K and the E U/, "the UN, the UK and the EU"],
  [/twenty two/g, "22"], [/Sixteen/, "16"], [/all sixteen/, "all 16"], [/three hundred and twenty/, "320"], [/three hundred and fifteen/, "315"],
  [/Five hundred and six of five hundred and six/, "506 of 506"], [/One hundred and forty two/, "142"], [/ten out of ten/, "10 out of 10"],
  [/turns, I could not check, into false/, "turns \u201cI could not check\u201d into false"], [/three of three/g, "3 of 3"], [/Three of three/g, "3 of 3"],
];
const written = s => WRITE.reduce((a, [re, to]) => a.replace(re, to), s);
const ALL_LINES = TL.scenes.flatMap(s => s.lines.map(l => ({ ...l, w: written(l.text) })));

// ---------- scenes ----------
const GROUPS = [["#8C6BFF", ["Sanctions Screen", "Company Registry", "VAT Check", "Filing Monitor"]], ["#3D8BF5", ["DNS Record", "Mail Security", "TLS Certificate", "Uptime Check", "Live URL Check", "Blocklist Count"]],
  ["#F2773A", ["IP Reputation", "Threat Indicator", "File Hash", "CVE Score", "Vulnerability Triage", "Package Review"]], ["#22B07D", ["Wallet Balance", "Transaction Lookup", "Transfer Proof", "Transaction Risk"]], ["#E6B422", ["Paper Finder", "Storm Alert"]]];
const REPLY = [
  ['{', 'p'],
  ['  <k>"name"</k>: <s>"Acme Trading Ltd"</s>,'], ['  <k>"matched"</k>: <b>false</b>,'],
  ['  <k>"lists"</k>: [<s>"US OFAC SDN"</s>, <s>"US OFAC non-SDN"</s>,'], ['            <s>"UN Security Council"</s>, <s>"UK Sanctions List"</s>,'], ['            <s>"EU Financial Sanctions"</s>],'],
  ['  <k>"match_score"</k>: <n>0</n>,'],
  ['  <k>"status"</k>: <s>"clear"</s>,'],
  ['  <k>"summary"</k>: <s>"Not found. The same check caught</s>'], ['              <s>3 of 3 known entries tested the same way."</s>,'],
  ['  <k>"alibi"</k>: {'], ['    <k>"source"</k>: <s>"US OFAC SDN, ... EU Financial Sanctions"</s>,'], ['    <k>"as_of"</k>: <s>"Wed, 16 Dec 2026 17:00:58 GMT"</s>,'],
  ['    <k>"planted"</k>: <n>3</n>, <k>"caught"</k>: <n>3</n>, <k>"dud_ignored"</k>: <b>true</b>,'],
  ['    <k>"controls"</k>: [<s>"Evy Blue Ltd Acme Trading Ltd"</s>,'], ['                 <s>"Lett Group Limited"</s>, <s>"Pkt Mungmee Co, Ltd"</s>],'],
  ['    <k>"seed"</k>: <n>4286083176</n>, <k>"ms"</k>: <n>8</n>'], ['  }'], ['}'],
];
const TREE = ["evidence/", "  scorecard.json", "  sources.json", "  availability/", "    uptime-2027-01-01.json", "  quality/", "    sanctions.json", "    live-all-2027-01-01.json", "    live-all-2027-01-01-after-fix.json", "    console-menu-pages.json",
  "    dns-fresh-live.json", "    cve-fresh-live.json", "    storm-fresh-live.json", "  registrations/", "    alibi-sanctions-approved.json", "    alibi-dns-approved.json", "    alibi-cve-approved.json", "    alibi-storm-approved.json", "    alibi-transfer-approved.json",
  "  submission/", "    receipts/", "  raw/", "    quality/", "    availability/", "  mcp/", "    01.json", "  validation/", "  setup/", "    gate-0.json"];

let G1, G2; const D = {};
function init() {
  times(); buildCues();
  G1 = mountLogo($("logo-wrap"), 760); G2 = mountLogo($("close-logo"), 600);
  const pills = $("id-pills"); let n = 0;
  for (const [c, names] of GROUPS) for (const nm of names) { const p = document.createElement("div"); p.className = "pill"; p.innerHTML = `<i style="background:${c};box-shadow:0 0 12px ${c}"></i>${nm}`; p.dataset.i = n++; pills.append(p); }
  const code = $("re-code"); code.innerHTML = REPLY.map(([l]) => `<span class="ln">${l.replace(/<(\/?)([ksnb])>/g, (m, sl, k) => sl ? "</span>" : `<span class="${k}">`)}</span>`).join("");
  $("pr-treein").innerHTML = TREE.map(l => `<div class="${l.trim().endsWith("/") ? "d" : ""}">${l.replace(/ /g, "&nbsp;")}</div>`).join("");
  const lists = ["US OFAC SDN", "US OFAC non-SDN", "UN Security Council", "UK Sanctions List", "EU Financial Sanctions"], pos = [[250, 250], [1300, 200], [160, 640], [1350, 700], [760, 160]];
  lists.forEach((nm, i) => { const d = document.createElement("div"); d.className = "floatchip"; d.id = `sa-l${i}`; d.innerHTML = `<i></i>${nm}`; d.style.left = pos[i][0] + "px"; d.style.top = pos[i][1] + "px"; $("sa-lists").append(d); });
  // rule diagram slots
  D.slot = i => ({ x: 130, y: 190 + i * 150 }); D.box = { x: 750, y: 350 }; D.res = i => ({ x: 1380, y: 380 + i * 96 });
  for (const id of ["ru-A", "ru-B", "ru-C", "ru-D", "ru-Y"]) { $(id).style.left = "0px"; $(id).style.top = "0px"; $(id).style.height = "130px"; $(id).style.padding = "18px 24px"; }
  S($("ru-L"), {}); $("ru-L").style.left = D.box.x + "px"; $("ru-L").style.top = D.box.y + "px";
  ["ru-rA", "ru-rB", "ru-rC", "ru-rD"].forEach(id => { $(id).style.left = "0px"; $(id).style.top = "0px"; });
  $("ru-clear").style.left = "1380px"; $("ru-clear").style.top = "230px"; $("ru-cannot").style.left = "1380px"; $("ru-cannot").style.top = "230px";
  $("ru-why").style.left = "1380px"; $("ru-why").style.top = "780px"; $("ru-why").style.width = "470px"; $("ru-why").style.fontSize = "26px";
  for (const id of ["mo-w1", "mo-w2", "mo-w3", "app-win", "sa-win"]) $(id).style.transformOrigin = "0 0";
  for (const id of ["mo-w1", "mo-w2", "mo-w3"]) { $(id).style.left = "0px"; $(id).style.top = "0px"; }
  // notes beside the reply code
  const top = 90 + 36, lh = 27 * 1.55; D.lh = lh; D.codeTop = top;
  [["re-n1", 1, 6], ["re-n2", 7, 7], ["re-n3", 8, 9], ["re-n4", 10, 17]].forEach(([id, a, b]) => { const y = top + ((a + b + 1) / 2) * lh - 20; $(id).style.left = "1170px"; $(id).style.top = y + "px"; D[id] = [a, b]; });
  window.CUES = CUES; window.READY = true;
}

function sceneAlpha(id, t) { const a = ST(id), b = EN(id); return P(t, a - 0.45, 0.6, E.inOut) * (1 - P(t, b - 0.2, 0.55, E.inOut)); }

function bg(t) {
  S($("o1"), { x: 300 + 380 * Math.sin(t * 0.11), y: -200 + 160 * Math.cos(t * 0.09), o: .2 });
  S($("o2"), { x: 1100 + 300 * Math.cos(t * 0.07), y: 500 + 200 * Math.sin(t * 0.1), o: .1 });
  S($("o3"), { x: 900 + 500 * Math.sin(t * 0.05 + 2), y: 100 + 300 * Math.cos(t * 0.06), o: .09 });
  $("grid").style.transform = `translate(${(-t * 6) % 80}px, ${(-t * 3) % 80}px)`;
  // wipe at each scene change
  let w = 0, wx = -300;
  for (const s of TL.scenes.slice(1)) { const k = (t - (s.start - 0.55)) / 0.7; if (k > 0 && k < 1) { w = Math.sin(k * Math.PI) * 0.8; wx = lerp(-200, 2120, E.inOut(k)); } }
  $("wipe").style.opacity = w; $("wipe").style.left = wx + "px";
  let f = 0; for (const ft of [K.d3 + 0.05, K.pbStamp + 0.02, K.clLogo + 0.25]) { const k = (t - ft) / 0.35; if (k > 0 && k < 1) f = Math.max(f, (1 - k) * 0.5); }
  $("flash").style.opacity = f;
  // captions
  const l = ALL_LINES.find(l => t >= l.start - 0.1 && t <= l.end + 0.25), cap = $("cap");
  if (l) { if (cap.textContent !== l.w) cap.textContent = l.w; cap.style.opacity = Math.min(cl((t - l.start + 0.1) / 0.15), cl((l.end + 0.25 - t) / 0.15)); } else cap.style.opacity = 0;
  $("fade").style.opacity = P(t, K.fade, 1.4, E.inOut);
}

function hook(t) {
  const a = P(t, K.hookChat, 1.0), bl = P(t, K.hookBlur, 0.9, E.inOut);
  S($("hook-chat"), { c: 1, y: lerp(50, 0, a) - 40 * bl, s: lerp(.95, 1, a) * lerp(1, .9, bl), o: a * lerp(1, .28, bl), blur: 10 * bl });
  const q = "Is Acme Trading Ltd on a sanctions list?", n = Math.floor(cl((t - K.hookType) / K.hookTypeD) * q.length);
  $("hook-qt").textContent = q.slice(0, n); S($("hook-q"), { o: P(t, L("hook", 0) + 0.2, 0.4) });
  $("hook-caret").style.opacity = n >= q.length ? 0 : (Math.floor(t * 3) % 2 ? 1 : .2);
  const dv = t > K.hookDots && t < K.hookA ? 1 : 0; $("hook-typing").style.display = dv ? "inline-flex" : "none";
  [...$("hook-typing").children].forEach((d, i) => d.style.transform = `translateY(${-6 * Math.max(0, Math.sin(t * 9 - i * .8))}px)`);
  const ak = P(t, K.hookA, 0.5, E.back); $("hook-a").style.display = t >= K.hookA ? "inline-flex" : "none"; S($("hook-a"), { s: lerp(.6, 1, ak), o: cl((t - K.hookA) * 6) });
  $("hook-a").style.transformOrigin = "0 100%";
  const b1 = P(t, K.hookB1, 0.7), b2 = P(t, K.hookB2, 0.7);
  S($("hook-b1"), { c: 1, y: lerp(40, 0, b1) - 80 * b2, o: b1 }); S($("hook-b2"), { c: 1, y: lerp(40, 0, b2) + 80, o: b2 });
}

function title(t) {
  drawLogo(G1, t, K);
  const a = P(t, K.T - 0.3, 3.5, E.out); S($("logo-wrap"), { s: lerp(.9, 1, a), y: -20 * P(t, K.tag, 0.8) });
  S($("title-tag"), { y: lerp(30, 0, P(t, K.tag, 0.8)), o: P(t, K.tag, 0.8) });
  const sh = (t - K.shine) / 0.9; $("title-shine").style.opacity = sh > 0 && sh < 1 ? Math.sin(sh * Math.PI) : 0; $("title-shine").style.left = lerp(520, 1450, sh) + "px";
}

function problem(t) {
  const up = P(t, K.pbA - 0.4, 0.6, E.inOut);
  S($("pb-chip"), { o: P(t, ST("problem"), 0.6) * (1 - P(t, K.pbEnd - 0.2, 0.5)) });
  const mk = P(t, K.pbMoney, K.pbMoneyD, E.out5); $("pb-money").textContent = "$" + Math.round(466912 * mk).toLocaleString("en-US");
  S($("pb-money"), { o: P(t, K.pbMoney - 0.2, 0.4) * (1 - up), y: -70 * up, s: lerp(1, .9, up) });
  $("pb-money").style.transformOrigin = "0 50%";
  S($("pb-sub"), { o: P(t, L("problem", 0) + 1.2, 0.6) * (1 - up), y: lerp(20, 0, P(t, L("problem", 0) + 1.2, 0.6)) - 70 * up });
  S($("pb-sub2"), { o: P(t, L("problem", 1) + 0.1, 0.6) * (1 - up), y: lerp(20, 0, P(t, L("problem", 1) + 0.1, 0.6)) - 70 * up });
  const endk = P(t, K.pbEnd - 0.2, 0.6, E.inOut), dim = { o: 1 - endk, blur: 12 * endk };
  const ca = P(t, K.pbA, 0.7), cb = P(t, K.pbB, 0.7);
  S($("pb-a"), { x: lerp(-120, 0, ca), o: ca * dim.o, blur: dim.blur, r: lerp(-4, 0, ca) }); S($("pb-b"), { x: lerp(120, 0, cb), o: cb * dim.o, blur: dim.blur, r: lerp(4, 0, cb) });
  const lk = P(t, K.pbLink, 0.5); $("pb-linkp").style.strokeDashoffset = 220 * (1 - lk); $("pb-link").style.opacity = (lk > 0 ? 1 : 0) * dim.o;
  S($("pb-neq"), { o: P(t, K.pbLink + 0.35, 0.4) * dim.o, y: lerp(14, 0, P(t, K.pbLink + 0.35, 0.4)) });
  const sk = P(t, K.pbStamp, 0.2, E.in); const shake = t > K.pbStamp + 0.2 && t < K.pbStamp + 0.55 ? Math.sin(t * 90) * 10 * (1 - (t - K.pbStamp - 0.2) / 0.35) : 0;
  S($("pb-stamp"), { cx: 1, s: lerp(2.6, 1, sk), r: -8, o: (t > K.pbStamp ? cl((t - K.pbStamp) * 10) : 0) * dim.o, blur: dim.blur + (1 - sk) * 4 });
  $("s-problem").style.marginLeft = shake + "px";
  const e1 = P(t, K.pbEnd + 0.1, 0.8), e2 = P(t, K.pbEnd + 2.6, 0.8);
  S($("pb-end"), { o: e1, y: lerp(30, 0, e1) }); $("pb-end").lastElementChild.style.opacity = e2;
  S($("pb-src"), { o: P(t, L("problem", 0) + 1.5, 0.6) * (1 - endk) * 0.9 });
}

function idea(t) {
  const h = P(t, ST("idea") - 0.2, 0.7), out = P(t, K.idPills - 0.3, 0.5, E.inOut);
  S($("id-head"), { o: h * (1 - out), y: lerp(30, 0, h) - 60 * out, s: lerp(1, .9, out) });
  $("id-num").textContent = Math.round(22 * P(t, K.idNum, 1.3, E.out));
  const po = P(t, K.idOne - 0.2, 0.6, E.inOut);
  [...$("id-pills").children].forEach(p => { const i = +p.dataset.i, k = P(t, K.idPills + i * (K.idPillsD / 22), 0.45, E.back);
    S(p, { s: lerp(.5, 1, k) * lerp(1, .85, po), o: cl((t - K.idPills - i * (K.idPillsD / 22)) * 5) * (1 - po), y: lerp(20, 0, k) + 30 * po, blur: 8 * po }); });
  const o1 = P(t, K.idOne, 0.6), r = P(t, K.idRule, 0.8);
  S($("id-one"), { c: 1, o: o1, y: lerp(30, 0, o1) - 90 * r });
  S($("id-rule"), { c: 1, o: r, y: lerp(40, 0, r) });
  $("id-ul").style.transform = `scaleX(${P(t, K.idUl, 0.6, E.inOut)})`; $("id-ul").style.width = "100%";
}

function rule(t) {
  const endk = P(t, K.ruCode - 0.3, 0.45, E.inOut), keep = 1 - endk;
  S($("ru-title"), { o: P(t, ST("rule"), 0.6) * keep });
  const lk = P(t, K.ruL, 0.7, E.back), pulse = t > L("rule", 4) && t < Le("rule", 4) + 0.3 ? 1 + 0.04 * Math.sin((t - L("rule", 4)) * 7) : 1;
  S($("ru-L"), { s: lerp(.7, 1, lk) * pulse, o: cl((t - K.ruL) * 4) * keep });
  $("ru-Lq").style.opacity = P(t, L("rule", 4) - 0.2, 0.5);
  const ids = ["ru-A", "ru-B", "ru-C", "ru-D", "ru-Y"], start = [0, 1, 2, 3, 4], perm = [3, 0, 4, 1, 2];
  const enter = [K.ruABC, K.ruABC + 0.35, K.ruABC + 0.7, K.ruD, K.ruY];
  const shuf = P(t, K.ruShuf, 1.1, E.inOut), mask = P(t, K.ruMask, 0.5);
  ids.forEach((id, i) => {
    const e = P(t, enter[i], 0.55, i < 3 ? E.back : E.out), a = D.slot(start[i]), b = D.slot(perm[i]);
    let x = lerp(a.x, b.x, shuf) + (i === 4 ? lerp(-260, 0, e) : 0) + Math.sin(shuf * Math.PI) * (i % 2 ? 90 : -40), y = lerp(a.y, b.y, shuf) + (i < 3 ? lerp(-120, 0, e) : 0);
    const order = perm[i], ik = P(t, K.ruIn + order * 0.3, 0.45, E.in);
    x = lerp(x, D.box.x + 60, ik); y = lerp(y, D.box.y + 145, ik);
    S($(id), { x, y, s: lerp(1, .45, ik), o: cl((t - enter[i]) * (i === 3 ? 3 : 6)) * (1 - ik) * keep });
    $(id).querySelector(".mask").style.opacity = mask;
  });
  const miss = t >= K.ruMiss;
  $("ru-rBv").textContent = miss ? "Missed" : "Caught"; $("ru-rBv").className = miss ? "bad" : "ok";
  ["ru-rA", "ru-rB", "ru-rC", "ru-rD"].forEach((id, i) => { const k = P(t, K.ruRes + i * 0.45, 0.5), p = D.res(i);
    const flash = id === "ru-rB" && miss ? 1 + 0.06 * Math.max(0, 1 - (t - K.ruMiss) * 3) : 1;
    S($(id), { x: lerp(960, p.x, k), y: p.y, o: k * keep, s: lerp(.8, 1, k) * flash });
    $(id).style.borderColor = id === "ru-rB" && miss ? "rgba(255,90,78,.7)" : "rgba(255,255,255,.12)"; });
  const ck = P(t, K.ruClear, 0.45, E.back), gone = P(t, K.ruMiss, 0.3);
  S($("ru-clear"), { s: lerp(.6, 1, ck), o: cl((t - K.ruClear) * 5) * (1 - gone) * keep });
  const nk = P(t, K.ruCannot, 0.45, E.back); S($("ru-cannot"), { s: lerp(.6, 1, nk), o: cl((t - K.ruCannot) * 5) * keep });
  S($("ru-why"), { o: P(t, K.ruWhy, 0.6) * keep, y: lerp(16, 0, P(t, K.ruWhy, 0.6)) });
  const c = P(t, K.ruCode, 0.6);
  S($("ru-c1"), { o: c, y: lerp(20, 0, c) }); $("ru-strike").style.transform = `scaleX(${P(t, K.ruStrike, 0.4, E.inOut)})`;
  S($("ru-c2"), { o: P(t, K.ruNew, 0.5), y: lerp(20, 0, P(t, K.ruNew, 0.5)) }); S($("ru-c3"), { o: P(t, K.ruNew + 0.25, 0.5), y: lerp(20, 0, P(t, K.ruNew + 0.25, 0.5)) });
  S($("ru-c4"), { o: P(t, K.ruNew + 0.9, 0.6) });
}

const IW = 1500, IH = 937.5, VW = 1500, VH = 883;
function cursor(el, rip, t, path) { // path: [[time, x, y], ...], clicks: times in path marked c
  let x = path[0][1], y = path[0][2], o = 0;
  for (let i = 0; i < path.length - 1; i++) { const [t0, x0, y0] = path[i], [t1, x1, y1] = path[i + 1]; if (t >= t0) { const k = E.inOut(cl((t - t0) / (t1 - t0))); x = lerp(x0, x1, k); y = lerp(y0, y1, k); } }
  o = cl((t - path[0][0] + 0.3) * 4) * (1 - cl((t - path[path.length - 1][0] - 0.1) * 5));
  const click = path.find(p => p[3]); const ck = click ? (t - click[0]) : -1;
  S(el, { x: x - 6, y: y - 4, o, s: ck > 0 && ck < 0.15 ? .85 : 1 }); el.style.left = "0px"; el.style.top = "0px";
  if (click) { const k = cl(ck / 0.5); rip.style.left = click[1] + "px"; rip.style.top = click[2] + "px"; S(rip, { s: 1 + k * 4, o: ck > 0 && ck < 0.5 ? 1 - k : 0 }); }
}

const BX = window.BOXES;
function app(t) {
  const w = P(t, K.apWin, 1.0);
  S($("app-win"), { persp: 1600, rx: lerp(10, 0, w), y: lerp(80, 0, w), o: 1 });
  const url = "alibi.linoxbt.tech"; $("app-url").textContent = t >= K.apPage ? "alibi.linoxbt.tech/#/check/alibi-sanctions" : url.slice(0, Math.floor(P(t, K.apUrl, 0.9, E.lin) * url.length));
  const m = P(t, K.apMenu, 0.3), pg = P(t, K.apPage, 0.35);
  $("app-i2").style.opacity = m; $("app-i3").style.opacity = pg;
  const bur = ctr(BX.landing.burger, IW, IH), dr = { x: 0.88 * IW, y: 0.42 * IH }, fa = ctr(BX["acme-form"].facts, IW, IH);
  let c = camMix({ s: 1, x: 750, y: 440 }, { s: 1.04, x: 750, y: 440 }, P(t, L("app", 0), 3, E.lin));
  c = camMix(c, { s: 1.6, x: dr.x, y: dr.y }, P(t, K.apZoom, 1.2, E.inOut));
  c = camMix(c, { s: 1, x: 750, y: 440 }, P(t, K.apPage - 0.1, 0.4, E.inOut));
  c = camMix(c, { s: 1.5, x: fa.x - 60, y: fa.y + 10 }, P(t, K.apPage + 0.5, 1.1, E.inOut));
  cam($("app-cam"), VW, VH, c.s, c.x, c.y, IW, IH);
  box($("app-hl"), BX["acme-form"].facts, IW, IH, 12); S($("app-hl"), { o: P(t, K.apHl, 0.5) });
  cursor($("app-cur"), $("app-rip"), t, [[K.apCur, 1000, 640], [K.apClick, bur.x, bur.y, 1], [K.apClick + 0.5, bur.x, bur.y]]);
}

function sanctions(t) {
  const side = P(t, K.saSide, 0.9, E.inOut);
  S($("sa-win"), { x: -150 * side, y: 150 * side, s: lerp(1, .66, side) });
  const v = P(t, K.saVerdict, 0.3), k3 = P(t, K.saK, 0.3), k4 = P(t, K.saKVerdict, 0.3);
  $("sa-i2").style.opacity = v; $("sa-i3").style.opacity = k3; $("sa-i4").style.opacity = k4;
  const F = BX["acme-form"], V = BX["acme-verdict"], KV = BX["karner-verdict"];
  const inp = ctr(F.input, IW, IH), run = ctr(F.run, IW, IH), wd = ctr(V.word, IW, IH), exs = V.exhibits;
  const exc = { x: 0.5 * IW, y: (exs[0][1] + exs[0][3] / 2) * IH };
  let c = { s: 1.45, x: inp.x, y: inp.y + 40 };
  c = camMix(c, { s: 1.5, x: wd.x + 330, y: wd.y + 40 }, P(t, K.saVerdict, 0.6, E.inOut));
  c = camMix(c, { s: 1.22, x: exc.x, y: exc.y }, P(t, K.saPan, 1.0, E.inOut));
  c = camMix(c, { s: 1.45, x: inp.x, y: inp.y + 40 }, P(t, K.saK, 0.6, E.inOut));
  const kw = ctr(KV.word, IW, IH); c = camMix(c, { s: 1.45, x: kw.x + 330, y: kw.y + 20 }, P(t, K.saKVerdict, 0.6, E.inOut));
  c = camMix(c, { s: 1.15, x: kw.x + 420, y: kw.y + 140 }, side);
  cam($("sa-cam"), VW, VH, c.s, c.x, c.y, IW, IH);
  box($("sa-hl"), t < K.saK ? V.word : KV.word, IW, IH, 8);
  const hv = t < K.saK ? P(t, K.saVerdict + 0.35, 0.4) * (1 - P(t, K.saPan, 0.4)) : P(t, K.saKVerdict + 0.35, 0.4) * (1 - side);
  S($("sa-hl"), { o: hv });
  ["sa-hl2", "sa-hl3", "sa-hl4", "sa-hl5"].forEach((id, i) => { box($(id), exs[i], IW, IH, 6); const k = P(t, K.saEx[i], 0.3); S($(id), { o: k * (1 - P(t, K.saK - 0.3, 0.3)) }); $(id).style.borderColor = i === 3 ? "#1FB487" : "#5B2EE6"; });
  cursor($("sa-cur"), $("sa-rip"), t, t < K.saK ? [[K.saCur, 900, 700], [K.saClick, run.x, run.y, 1], [K.saClick + 0.4, run.x, run.y]] : [[K.saK + 0.3, 900, 700], [K.saKClick, run.x, run.y, 1], [K.saKClick + 0.4, run.x, run.y]]);
  for (let i = 0; i < 5; i++) { const k = P(t, K.saLists + 0.2 + i * 0.28, 0.5, E.back), o = cl((t - K.saLists - 0.2 - i * 0.28) * 5) * (1 - P(t, K.saVerdict - 0.2, 0.4));
    S($(`sa-l${i}`), { s: lerp(.5, 1, k), o, y: 8 * Math.sin(t * 2 + i) }); }
  const c1 = P(t, K.saSide + 0.4, 0.6), c2 = P(t, K.saSide + 0.8, 0.6), c3 = P(t, K.saC3, 0.5, E.back);
  S($("sa-c1"), { x: lerp(80, 0, c1), o: c1 }); S($("sa-c2"), { x: lerp(80, 0, c2), o: c2 }); S($("sa-c3"), { s: lerp(.6, 1, c3), o: cl((t - K.saC3) * 5) });
  for (const id of ["sa-c1", "sa-c2", "sa-c3"]) $(id).style.left = "1130px";
}

function more(t) {
  S($("mo-title"), { o: P(t, ST("more"), 0.6) });
  const ws = ["mo-w1", "mo-w2", "mo-w3"], names = ["dns-verdict", "cve-verdict", "storm-verdict"], caps = ["mo-t1", "mo-t2", "mo-t3"];
  const row = i => ({ x: 110 + i * 570, y: 300, s: .5 }), focus = { x: (1920 - 1120 * .9) / 2, y: 120, s: .9 };
  ws.forEach((id, i) => {
    const e = P(t, K.moRow + i * 0.18, 0.7, E.back), f = P(t, K.mo[i], 0.8, E.inOut) * (1 - (i < 2 ? P(t, K.mo[i + 1], 0.7, E.inOut) : 0));
    const anyF = K.mo.some((m, j) => j !== i && t > m && (j === 2 || t < K.mo[j + 1])) ? 1 : 0;
    const r = row(i), pos = { x: lerp(r.x, focus.x, f), y: lerp(r.y, focus.y, f) + lerp(60, 0, e), s: lerp(r.s, focus.s, f) };
    const back = anyF * (1 - f);
    S($(id), { x: pos.x, y: pos.y + 200 * back, s: pos.s * lerp(1, .8, back), o: cl((t - K.moRow - i * 0.18) * 4) * lerp(1, .0, back), blur: 6 * back });
    $(id).style.zIndex = f > 0.01 ? 3 : 1;
    const b = BX[names[i]], cw = 1120, chh = 700, sc = ctr(b.summary || b.word, cw, chh), wd = ctr(b.word, cw, chh);
    const z = P(t, K.mo[i] + 0.6, 1.0, E.inOut);
    cam($("mo-c" + (i + 1)), 1120, 646, lerp(1, 1.5, z), lerp(560, (wd.x + sc.x) / 2 + 160, z), lerp(323, (wd.y + sc.y) / 2 + 30, z), cw, chh);
    const ck = P(t, K.mo[i] + 0.5, 0.6) * (1 - (i < 2 ? P(t, K.mo[i + 1] - 0.1, 0.35) : 0));
    S($(caps[i]), { o: ck, y: lerp(20, 0, ck) }); $(caps[i]).style.top = "790px";
  });
}

function reply(t) {
  const endk = P(t, K.reEnd, 0.6, E.inOut);
  S($("re-code"), { o: P(t, K.reCode, 0.5) * (1 - endk), blur: 10 * endk, s: lerp(1, .94, endk), y: lerp(20, 0, P(t, K.reCode, 0.5)) });
  [...$("re-code").children].forEach((ln, i) => { const k = P(t, K.reCode + 0.2 + i * 0.08, 0.3); ln.style.opacity = k; ln.style.transform = `translateX(${lerp(-14, 0, k)}px)`; });
  [["re-n1", K.reN1], ["re-n2", K.reN2], ["re-n3", K.reN3], ["re-n4", K.reN4]].forEach(([id, tt]) => { const k = P(t, tt, 0.5); S($(id), { x: lerp(30, 0, k), o: k * (1 - endk) }); });
  // highlight bands, drawn as backgrounds of the lines
  const bands = [[K.reN1, 1, 6], [K.reN2, 7, 7], [K.reN3, 8, 9], [K.reN4, 10, 17]];
  const kids = [...$("re-code").children];
  kids.forEach((ln, i) => { let a = 0; for (const [tt, s, e] of bands) if (i >= s && i <= e) a = Math.max(a, P(t, tt, 0.4)); ln.style.background = a ? `rgba(140,107,255,${(0.16 * a).toFixed(3)})` : ""; ln.style.boxShadow = a ? `inset 5px 0 0 rgba(140,107,255,${a.toFixed(2)})` : ""; });
  const e = P(t, K.reEnd + 0.3, 0.8); S($("re-end"), { c: 1, o: e, y: lerp(30, 0, e) });
}

function proof(t) {
  const endk = P(t, K.prTree - 0.2, 0.6, E.inOut);
  S($("pr-title"), { o: P(t, ST("proof"), 0.6) });
  const nums = [16, 315, 506, 142];
  [1, 2, 3, 4].forEach(i => { const k = P(t, K.pr[i - 1], 0.6); S($(`pr-${i}`), { o: k * (1 - endk), y: lerp(40, 0, k), s: lerp(.96, 1, k) * lerp(1, .9, endk), blur: 8 * endk });
    $(`pr-n${i}`).textContent = Math.round(nums[i - 1] * P(t, K.pr[i - 1] + 0.1, 1.2, E.out)); });
  const tk = P(t, K.prTree + 0.2, 0.7); S($("pr-tree"), { o: tk, x: lerp(-40, 0, tk) });
  $("pr-treein").style.transform = `translateY(${-Math.max(0, t - K.prTree - 0.8) * 30}px)`;
  const lk = P(t, K.prTree + 0.6, 0.7); S($("pr-lost"), { o: lk, x: lerp(40, 0, lk) });
  [...$("pr-lost").querySelectorAll("li")].forEach((li, i) => { const k = P(t, K.prTree + 1.1 + i * 0.35, 0.5); li.style.opacity = k; li.style.transform = `translateX(${lerp(20, 0, k)}px)`; });
}

function close_(t) {
  const l = P(t, K.clLine, 0.7), lo = P(t, K.clLogo - 0.5, 0.6);
  S($("close-line"), { o: l * (1 - P(t, K.clLogo - 0.3, 0.5)), y: lerp(30, 0, l) + 60 * lo });
  drawLogo(G2, t, { tick: K.clLogo - 0.5, d1: K.clLogo - 0.25, d2: K.clLogo, d3: K.clLogo + 0.25, ring: K.clLogo + 0.35, word: K.clLogo + 0.1, wdot: K.clLogo + 0.6, wring: K.clLogo + 0.8 });
  S($("close-logo"), { s: lerp(.94, 1, P(t, K.clLogo - 0.5, 3)) });
  S($("close-tag"), { o: P(t, K.clTag, 0.7), y: lerp(24, 0, P(t, K.clTag, 0.7)) });
  const u1 = $("close-u1"), u2 = $("close-u2"), gap = 30, tw = u1.offsetWidth + u2.offsetWidth + gap; u1.style.left = (960 - tw / 2) + "px"; u2.style.left = (960 - tw / 2 + u1.offsetWidth + gap) + "px";
  S(u1, { o: P(t, K.clUrl, 0.6), y: lerp(20, 0, P(t, K.clUrl, 0.6)) }); S(u2, { o: P(t, K.clUrl + 0.2, 0.6), y: lerp(20, 0, P(t, K.clUrl + 0.2, 0.6)) });
  S($("close-small"), { o: P(t, K.clSmall, 0.8) });
}

const DRAW = { hook, title, problem, idea, rule, app, sanctions, more, reply, proof, close: close_ };
window.render = function (t) {
  bg(t);
  for (const s of TL.scenes) { const el = $(`s-${s.id}`), a = sceneAlpha(s.id, t);
    el.style.opacity = a.toFixed(3); el.style.visibility = a > 0.001 ? "visible" : "hidden";
    if (a > 0.001) { const enter = 1 - P(t, s.start - 0.45, 0.8, E.out); el.style.transform = `scale(${(1 + 0.03 * enter).toFixed(4)})`; DRAW[s.id](t); } }
};
init();
