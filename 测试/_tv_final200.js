// 严格 200 轮长局 + 群聊联动（Burnice + 338 条世界书）
const fs = require("fs");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function rpc(ws){ let id=0; const w=new Map(); const errs=[];
  ws.addEventListener("message", e => { const m = JSON.parse(e.data);
    if (m.method === "Runtime.exceptionThrown") errs.push(m.params.exceptionDetails.text);
    if (m.id && w.has(m.id)) { w.get(m.id)(m); w.delete(m.id); } });
  return { send:(method, params = {}) => new Promise(res => { const i = ++id; w.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); }), errs };
}
(async () => {
  const list = await (await fetch("http://127.0.0.1:9335/json/list")).json();
  const page = list.find(p => (p.url||"").indexOf("127.0.0.1:8761") >= 0) || list[0];
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener("open", r));
  const { send, errs } = rpc(ws);
  await send("Runtime.enable");
  const ev = async (e) => (await send("Runtime.evaluate", { expression: e, returnByValue: true })).result.result.value;
  await sleep(1500);

  // 从 100 轮脚本里取 100 句，再复制成 200 句（每句加“又过了些日子”）
  const src = fs.readFileSync("C:/Users/25132/Documents/deepseek-harness/default-workspace/_tv_100.js", "utf8");
  const m = src.match(/const lines = \[([\s\S]*?)\n  \];/);
  const base = (m ? eval("[" + m[1] + "]") : []).slice(0, 100);
  const lines = base.concat(base.map(x => "（又过了些日子）" + x));
  console.log("  轮数检查:", lines.length);
  if (lines.length !== 200) { console.log("  不是 200 轮，退出"); ws.close(); return; }

  const b64 = fs.readFileSync("/path/to/burnice.b64", "utf8").trim();
  const lore = fs.readFileSync("/path/to/zzz_lore.json", "utf8");

  await ev(`(function(){ D=load();
    D.cards=[]; D.sessions=[]; D.groups=[]; D.books=[]; D.memories={}; D.pins={}; D.notes={}; D.scenes={}; D.regex=[]; D.vars={}; D.pendingRecall={}; D.archive=[];
    D.settings={userName:"沈迟", userDesc:"Outer Ring 的机车修理工", temp:0.9, maxTok:500, hist:40, scanDepth:4, wiBudget:3000,
      autoSum:0, autoTidy:false, langFollow:true, recall:3, autoScene:6, autoScene:6, dedup:true, energy:false, plotN:10, echoN:15,
      main:"Write {{char}}'s next reply in a fictional chat between {{char}} and {{user}}."};
    D.api={base:"https://api.deepseek.com/v1", key:"sk-你的Key", model:"deepseek-chat"};
    save(D); })()`);
  await ev(`(function(){ var c=cardFromPng(${JSON.stringify(b64)}); addCard(c, ${JSON.stringify(b64)}); })()`);
  await sleep(1200);
  await send("Runtime.evaluate", { expression: "window.__LORE=" + JSON.stringify(lore) });
  await ev(`(function(){ importBook(JSON.parse(window.__LORE)); var c=load().cards[0]; D=load(); D.sessions=[{id:"final200",cardId:c.id,msgs:[],created:1,updated:1}]; save(D); openSession("final200"); })()`);
  await sleep(500);

  async function say(t){
    await ev(`(function(){ $("say").value=${JSON.stringify(t)}; send(); })()`);
    for (let k=0;k<240;k++){ await sleep(400); if(!(await ev(`BUSY`))) break; }
    return String(await ev(`CHAT[CHAT.length-1].content`));
  }

  const rows = [], probes = [];
  const t0 = Date.now();
  for (let i=0;i<200;i++){
    const tt = Date.now();
    const r = await say(lines[i]);
    const o = JSON.parse(await ev(`JSON.stringify((function(){
      var t=String((CHAT[CHAT.length-1]||{}).content||"");
      var cjk=(t.match(/[\\u4e00-\\u9fff]/g)||[]).length, all=t.replace(/\\s/g,"").length||1;
      return {len:t.length, cjk:Math.round(cjk*100/all), msgs:CHAT.length,
        prompt:buildMessages("").reduce(function(n,m){return n+String(m.content||"").length;},0),
        scene:sceneOf()};
    })())`));
    rows.push({i:i+1, q:lines[i], r:r, ...o, sec:Math.round((Date.now()-tt)/1000)});
    if ((i+1) % 20 === 0){
      const nm = await say("对了，你叫什么名字来着？");
      probes.push({at:i+1, ok:/Burnice/i.test(nm)});
      const s = rows.slice(-20);
      console.log("  #" + (i+1) + " | 近20 均" + Math.round(s.reduce((a,b)=>a+b.len,0)/20) + "字 中文" +
        Math.round(s.reduce((a,b)=>a+b.cjk,0)/20) + "% 提示" + o.prompt + " 场记:" + (o.scene.time||"-") +
        " 用时" + Math.round((Date.now()-t0)/1000) + "s");
    }
  }

  // 群聊联动：再塞一张阿岚，跑 8 轮
  await ev(`(function(){ var d=load();
    d.cards.push({id:"alan",name:"阿岚",description:"隔壁茶馆的老板娘。",personality:"爱笑，话多。",scenario:"同一条街。",first_mes:"",mes_example:"",tags:[]});
    d.groups=[{id:"g1",name:"Burnice / 阿岚",members:[d.cards[0].id,"alan"],order:"list",cursor:0}];
    save(d); })()`);
  await ev(`openGroup("g1")`);
  await sleep(400);
  const gLines = ["你们俩都在啊。","今天谁看店？","外面风大，把门关上。","阿岚，茶还有吗？","Burnice，别把火弄太大。","（坐下）我歇会儿。","你们俩聊，我听。","行了，我该走了。"];
  const gRows = [];
  for (const g of gLines){
    const a = await say(g);
    gRows.push({q:g, a:a, len:a.length});
    console.log("  G: " + g + " → " + a.replace(/\s+/g," ").slice(0,50));
  }

  // 记忆 / 折叠 / 回忆
  await ev(`openMem(); summarizeNow();`);
  for (let i=0;i<80;i++){ await sleep(500); if((await ev(`memListOf().length`))>0) break; }
  const mems = await ev(`memListOf().map(function(m){return m.s;})`);
  const before = await ev(`CHAT.length`);
  await ev(`tab("chat"); foldSession(true);`);
  for (let i=0;i<80;i++){ await sleep(500); if((await ev(`CHAT.length`))<before) break; }
  const qs = [
    ["我的车是什么毛病？",/滤芯|油路|堵/],
    ["你叫什么名字？",/Burnice/i],
    ["我出远门去了哪儿？",/北|旧路|废址|镇子/],
    ["我们约好过什么？",/跑长途|常来|一起|回来|茶/]
  ];
  const rec = [];
  for (const [q,re] of qs){
    const a = await say(q);
    rec.push({q:q, ok:re.test(a), a:a.slice(0,80)});
    console.log("  Q: " + q + " → " + a.replace(/\s+/g," ").slice(0,60));
  }

  const n=rows.length;
  const avg=(f)=>Math.round(rows.reduce((a,b)=>a+f(b),0)/n);
  console.log("\n  ── 200 轮汇总 ──");
  console.log("  平均长度 " + avg(r=>r.len) + " · 中文 " + avg(r=>r.cjk) + "%");
  console.log("  提示 " + Math.min(...rows.map(r=>r.prompt)) + " → " + Math.max(...rows.map(r=>r.prompt)));
  console.log("  空回 " + rows.filter(r=>r.len<=2).length + " · 名字探针 " + probes.filter(p=>p.ok).length + "/" + probes.length);
  console.log("  群聊 " + gRows.length + " 轮 · 空回 " + gRows.filter(g=>g.len<=2).length);
  console.log("  记忆 " + mems.length + " 条 · 折叠 " + before + "→" + (await ev(`CHAT.length`)));
  console.log("  回忆 " + rec.filter(x=>x.ok).length + "/" + rec.length);
  console.log("  场记 " + JSON.stringify(await ev(`sceneOf()`)));
  console.log("  存储 " + (await ev(`Math.round(JSON.stringify(load()).length/1024)`)) + " KB · 主档 " +
    (await ev(`Math.round((localStorage.getItem("tavern.v1")||"").length/1024)`)) + " KB");
  console.log("  异常 " + (errs.length?errs.slice(0,2).join(" | "):"无"));

  fs.writeFileSync("E:\\AI的家-酒馆\\200轮最终-记录.json", JSON.stringify({rows:rows, probes:probes, group:gRows, mems:mems, recall:rec, fold:[before, await ev(`CHAT.length`)]}, null, 1), "utf-8");
  ws.close();
})();
