const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
function rpc(ws){let id=0;const w=new Map();const errs=[];
 ws.addEventListener("message",e=>{const m=JSON.parse(e.data);if(m.method==="Runtime.exceptionThrown")errs.push(m.params.exceptionDetails.text);if(m.id&&w.has(m.id)){w.get(m.id)(m);w.delete(m.id);}});
 return {send:(method,params={})=>new Promise(res=>{const i=++id;w.set(i,res);ws.send(JSON.stringify({id:i,method,params}));}),errs};}
const R=[]; function ok(n,p,d){R.push([n,p]);console.log((p?"  ✓ ":"  ✗ ")+n+(d?"  ["+String(d).slice(0,90)+"]":""));}
(async()=>{
 const list=await (await fetch("http://127.0.0.1:9335/json/list")).json();
 const page=list.find(p=>(p.url||"").indexOf("127.0.0.1:8761")>=0)||list[0];
 const ws=new WebSocket(page.webSocketDebuggerUrl);
 await new Promise(r=>ws.addEventListener("open",r));
 const {send,errs}=rpc(ws); await send("Runtime.enable"); await sleep(1200);
 const ev=async(e)=>(await send("Runtime.evaluate",{expression:e,returnByValue:true})).result.result.value;
 const DAY=86400000;
 await ev(`(function(){ D=load(); D.cards=[{id:"c1",name:"小满",description:"",personality:"",scenario:"",first_mes:"",mes_example:"",tags:[]}];
   D.sessions=[{id:"s1",cardId:"c1",turns:1,msgs:[{role:"assistant",content:"（抬头）"}],created:1,updated:1}];
   D.groups=[]; D.books=[]; D.pins={}; D.notes={}; D.scenes={}; D.regex=[]; D.vars={};
   D.settings={userName:"沈迟",userDesc:"",temp:0.8,maxTok:300,hist:20,scanDepth:3,wiBudget:2000,autoSum:0,autoTidy:false,langFollow:true,recall:0,autoScene:0,dedup:false,energy:false,memN:3,
     main:"Write {{char}}'s next reply in a fictional chat between {{char}} and {{user}}."};
   D.api={base:"https://x/v1",key:"k",model:"m"}; save(D); openSession("s1"); })()`);
 await sleep(300);
 // 造记忆：今天的、30 天前、100 天前、200 天前
 await ev(`(function(){ var now=Date.now(); var d=load(); d.memories={"c1":[
   {s:"今天的事", t:"今天", ts:now, hits:0, last:now, heat:1},
   {s:"三十天前的事", t:"30天", ts:now-30*86400000, hits:0, last:now-30*86400000, heat:1},
   {s:"一百天前的事", t:"100天", ts:now-100*86400000, hits:0, last:now-100*86400000, heat:1},
   {s:"两百天前的事", t:"200天", ts:now-200*86400000, hits:0, last:now-200*86400000, heat:1}
 ]}; save(d); })()`);
 const layers = await ev(`JSON.stringify(memListOf().map(function(m){return m.s+":"+memLayer(m);}))`);
 console.log("  分层:", layers);
 ok("按时间分档", layers.indexOf("今天的事:L1")>=0 && layers.indexOf("三十天前的事:L2")>=0 && layers.indexOf("一百天前的事:L3")>=0 && layers.indexOf("两百天前的事:L5")>=0, layers);
 // 想起一次升温
 await ev(`(function(){ var d=load(); d.memories["c1"][3].heat=6; save(d); })()`);
 ok("想起多了回热", (await ev(`memLayer(memListOf()[3])`)) === "L1", await ev(`memLayer(memListOf()[3])`));
 // 配额：45 条热 → 5 条下放温
 await ev(`(function(){ var now=Date.now(); var list=[]; for(var i=0;i<45;i++){ list.push({s:"热记忆"+i, t:"今天", ts:now-i, hits:0, last:now, heat:1}); } var d=load(); d.memories["c1"]=list; save(d); })()`);
 const capped = await ev(`JSON.stringify((function(){ var l=memCap(memListOf()); var c={L1:0,L2:0,L3:0,L5:0}; l.forEach(function(m){c[m.layer]++;}); return c; })())`);
 console.log("  配额:", capped);
 ok("热最多 40", JSON.parse(capped).L1 === 40, capped);
 ok("多的下放温", JSON.parse(capped).L2 === 5, capped);
 // memPick 带一条冷的
 await ev(`(function(){ var now=Date.now(); var d=load(); d.memories["c1"]=[
   {s:"热一",ts:now,hits:0,last:now,heat:1},{s:"热二",ts:now-1,hits:0,last:now,heat:1},
   {s:"热三",ts:now-2,hits:0,last:now,heat:1},{s:"冷的",ts:now-100*86400000,hits:0,last:now-100*86400000,heat:1}
 ]; save(d); })()`);
 const pick = await ev(`JSON.stringify(memPick(3).map(function(m){return m.s+":"+m.layer;}))`);
 console.log("  memPick:", pick);
 ok("三条里带一条冷", JSON.parse(pick).some(function(x){return x.indexOf("冷的:L3")>=0;}), pick);
 // 面板统计
 await ev(`tab("mem")`);
 ok("面板显示档位", (await ev(`document.getElementById("memInfo").textContent`)).indexOf("热") >= 0, await ev(`document.getElementById("memInfo").textContent`));
 ok("无异常", errs.length===0, errs.slice(0,1).join(""));
 console.log("\n  汇总: "+R.filter(x=>x[1]).length+"/"+R.length);
 ws.close();
})();
