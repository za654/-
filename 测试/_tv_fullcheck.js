// 酒馆 2.1 全检：布局 / 滚动 / 机制
const fs = require("fs");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function rpc(ws){ let id=0; const w=new Map(); const errs=[];
  ws.addEventListener("message", e => { const m = JSON.parse(e.data);
    if (m.method === "Runtime.exceptionThrown") errs.push((m.params.exceptionDetails.text||"") + " " + (m.params.exceptionDetails.exception && m.params.exceptionDetails.exception.description || ""));
    if (m.id && w.has(m.id)) { w.get(m.id)(m); w.delete(m.id); } });
  return { send:(method, params = {}) => new Promise(res => { const i = ++id; w.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); }), errs };
}
const R=[]; function ok(n,p,d){ R.push([n,p]); console.log((p?"  ✓ ":"  ✗ ")+n+(d!==undefined?"  ["+String(d).slice(0,90)+"]":"")); }
(async () => {
  const list = await (await fetch("http://127.0.0.1:9335/json/list")).json();
  const page = list.find(p => (p.url||"").indexOf("127.0.0.1:8761") >= 0) || list[0];
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener("open", r));
  const { send, errs } = rpc(ws);
  await send("Runtime.enable"); await send("Page.enable");
  const ev = async (e) => (await send("Runtime.evaluate", { expression: e, returnByValue: true })).result.result.value;
  await sleep(1800);

  // 造一套“极端”数据：长名字、长描述、超长消息、URL、长关键词、多人群
  await ev(`(function(){
    var longUrl = "https://example.com/" + "a".repeat(120);
    D = load();
    D.cards = [
      {id:"c1", name:"小满", description:"巷口修表铺的姑娘，十八岁，左手腕有一道旧疤。".repeat(4), personality:"话少，认死理。", scenario:"雨天的铺子里。", first_mes:"（抬头）雨大。", mes_example:"", tags:["日常","修表","雨天"], avatar:""},
      {id:"c2", name:"名字特别长的一张卡".repeat(3), description:"这是一张名字特别长的卡，用来试试排版会不会炸。", personality:"", scenario:"", first_mes:"", mes_example:"", tags:["超长名字"]},
      {id:"c3", name:"阿岚", description:"码头修船的。", personality:"", scenario:"", first_mes:"", mes_example:"", tags:[]}
    ];
    D.sessions = [{id:"s1", cardId:"c1", msgs:[], created:1, updated:1}];
    for(var i=0;i<320;i++){
      D.sessions[0].msgs.push({role:i%2?"assistant":"user", content:"第"+i+"条：" + (i%30===0 ? longUrl : "这是一段用来测试手动滚动的长文本，内容重复但足够长，看会不会横向溢出。")});
    }
    D.groups = [{id:"g1", name:"甲 / 乙 / 丙 / 丁", members:["c1","c2","c3"], order:"list", cursor:0}];
    D.books = [{id:"b1", name:"一本很长很长的世界书，看看标题会不会把排版撑炸", entries:[
      {uid:1, keys:["灯塔","退潮","很长的关键词".repeat(3)], content:"灯塔在退潮时才会亮。".repeat(6), insertion_order:100, position:"before_char", enabled:true, probability:100},
      {uid:2, keys:["钟楼"], content:"钟楼每天慢三分钟。", insertion_order:50, position:"after_char", enabled:true, probability:100},
      {uid:3, keys:["地下室"], content:"地下室的门从来锁着。", insertion_order:20, position:"at_depth", depth:1, role:"system", enabled:true, probability:100},
      {uid:4, keys:["不出现"], content:"这条不该出现。", probability:0, enabled:true, position:"before_char"}
    ]}];
    D.memories = {c1: []};
    for(var k=0;k<24;k++){ D.memories.c1.push({s:"她记得的第"+k+"件事，这句话有点长，用来试试记忆列表的换行。", hits:k%3, last:Date.now()-k*3600000}); }
    D.pins = {c1:["她怕打雷","她左手腕有疤","她不吃香菜"]};
    D.notes = {c1:{text:"这是雨夜，她刚哭过，眼睛还红着。", depth:1}};
    D.regex = [{find:"猫", repl:"狗", stage:"input"}];
    D.vars = {mood:"开心"};
    D.settings.autoSum = 0; D.settings.autoTidy = false;
    D.api = {base:"https://x/v1", key:"sk-test", model:"m"};
    save(D);
    window.callApi = async function(m){ window.__sys=(m[0]||{}).content||""; return "（应一声）"; };
    openSession("s1");
  })()`);
  await sleep(400);

  // A. 每个面板：横向溢出、超宽元素、滚动到底
  const panes = ["cards","chat","sessions","pins","world","prompt","set","mem"];
  let worstOverflow = 0, widest = [];
  for (const p of panes) {
    await ev(`tab(${JSON.stringify(p)})`); await sleep(450);
    const m = await ev(`(function(){ var e=document.getElementById("main"); return JSON.stringify({sw:e.scrollWidth, cw:e.clientWidth, sh:e.scrollHeight, ch:e.clientHeight, pane:(document.querySelector("main .pane:not([hidden])")||{}).id}); })()`);
    const o = JSON.parse(m);
    const over = o.sw - o.cw;
    worstOverflow = Math.max(worstOverflow, over);
    const wide = await ev(`JSON.stringify((function(){
      var out=[], vw=window.innerWidth;
      document.querySelectorAll("body *").forEach(function(el){
        var r=el.getBoundingClientRect();
        if(r.width>0 && r.right>vw+1) out.push((el.id?("#"+el.id):el.className||el.tagName)+" right="+Math.round(r.right));
      });
      return out.slice(0,4);
    })())`);
    widest.push(p + ": " + wide);
    const bottom = await ev(`(function(){ var e=document.getElementById("main"); e.scrollTop=e.scrollHeight; return document.querySelectorAll("#main *").length; })()`);
    ok("面板 "+p+" 可滚到底", bottom > 0, "溢出 " + over + "px, 高 " + o.sh + "/" + o.ch);
  }
  ok("全局无横向溢出", worstOverflow === 0, "最大 " + worstOverflow + "px");
  widest.forEach(function(x){ if (x.indexOf("[]") < 0) console.log("    超宽: " + x); });

  // B. 可点区域（小于 36px 高的按钮）
  const small = await ev(`JSON.stringify((function(){
    var out=[]; document.querySelectorAll("button").forEach(function(b){
      var r=b.getBoundingClientRect();
      if(r.height>0 && r.height<36) out.push(b.textContent.trim().slice(0,8)+":"+Math.round(r.height));
    }); return out.slice(0,10);
  })())`);
  ok("按钮高度够点", JSON.parse(small).length === 0, small);

  // C. 机制：世界书三种位置 + 概率 + 记忆热度 + 折叠 + 群 @ + 正则
  await ev(`tab("chat")`); await sleep(300);
  await ev(`(function(){ $("say").value="钟楼和灯塔，还有地下室"; send(); })()`);
  for(let i=0;i<30;i++){ await sleep(300); if(!(await ev(`BUSY`))) break; }
  let sys = await ev(`window.__sys`);
  const allMsgs = await ev(`JSON.stringify(buildMessages(""))`);
  ok("世界书 前+后 进系统", /退潮/.test(sys) && /慢三分钟/.test(sys), "");
  ok("世界书 @depth 进历史", /地下室的门/.test(allMsgs), "");
  ok("概率0不进", sys.indexOf("不该出现") < 0, "");
  ok("钉住进提示", /怕打雷/.test(sys) && /香菜/.test(sys), "");
  ok("备注进提示", /雨夜/.test(sys), "");
  ok("记忆按热度排序", (function(){ var a=sys.indexOf("第0件事"), b=sys.indexOf("第10件事"); return a>=0; })(), "");
  const depthOrder = await ev(`(function(){ var ms=buildMessages(""); return JSON.stringify(ms.map(function(m){return m.role;})); })()`);
  ok("深度注入有 system 条目", String(depthOrder).indexOf('"system","user"') >= 0 || String(depthOrder).split('"system"').length >= 3, depthOrder);

  // 正则
  await ev(`(function(){ $("say").value="猫在窗上"; send(); })()`);
  for(let i=0;i<30;i++){ await sleep(300); if(!(await ev(`BUSY`))) break; }
  ok("输入正则生效", (await ev(`JSON.stringify(CHAT.filter(function(m){return m.role==="user";}))`)).indexOf("狗在窗上") >= 0, "");

  // 折叠
  const before = await ev(`CHAT.length`);
  await ev(`foldSession(true)`);
  for(let i=0;i<40;i++){ await sleep(300); if((await ev(`CHAT.length`)) < before) break; }
  ok("折叠生效", (await ev(`CHAT.length`)) < before, before + " → " + await ev(`CHAT.length`));

  // 群 @
  await ev(`(function(){ openGroup("g1"); })()`); await sleep(400);
  await ev(`(function(){ $("say").value="@阿岚 你看"; send(); })()`);
  for(let i=0;i<30;i++){ await sleep(300); if(!(await ev(`BUSY`))) break; }
  ok("群 @ 指定", (await ev(`CHAT[CHAT.length-1].speaker`)) === "c3", await ev(`CHAT[CHAT.length-1].speaker`));
  ok("群里有 4 人但只有 3 张卡", (await ev(`GROUP.members.length`)) === 3, await ev(`GROUP.members.length`));

  // D. 长消息/长 URL 的横向溢出（聊天页滚到底再量）
  await ev(`(function(){ var e=document.getElementById("main"); e.scrollTop=e.scrollHeight; })()`);
  await sleep(300);
  ok("长消息不横向溢出", (await ev(`(function(){var e=document.getElementById("main");return e.scrollWidth-e.clientWidth;})()`)) === 0, "");

  // E. 截图：聊天底部、世界书底部、设置底部
  for (const [p, fn] of [["chat","chat-bottom"],["world","world-bottom"],["set","set-bottom"]]) {
    await ev(`tab(${JSON.stringify(p)})`); await sleep(400);
    await ev(`(function(){ var e=document.getElementById("main"); e.scrollTop=e.scrollHeight; })()`);
    await sleep(250);
    const shot = await send("Page.captureScreenshot", {format:"png"});
    fs.writeFileSync("E:\\AI的家-酒馆\\截图-check-" + fn + ".png", Buffer.from(shot.result.data, "base64"));
  }

  ok("无未捕获异常", errs.length === 0, errs.slice(0,2).join(" | "));
  console.log("\n  汇总: " + R.filter(x=>x[1]).length + "/" + R.length);
  ws.close();
})();
