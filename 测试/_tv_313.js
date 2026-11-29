const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
function rpc(ws){let id=0;const w=new Map();const errs=[];
 ws.addEventListener("message",e=>{const m=JSON.parse(e.data);if(m.method==="Runtime.exceptionThrown")errs.push(m.params.exceptionDetails.text);if(m.id&&w.has(m.id)){w.get(m.id)(m);w.delete(m.id);}});
 return {send:(method,params={})=>new Promise(res=>{const i=++id;w.set(i,res);ws.send(JSON.stringify({id:i,method,params}));}),errs};}
const R=[]; function ok(n,p,d){R.push([n,p]);console.log((p?"  ✓ ":"  ✗ ")+n+(d?"  ["+String(d).slice(0,100)+"]":""));}
(async()=>{
 const list=await (await fetch("http://127.0.0.1:9335/json/list")).json();
 const page=list.find(p=>(p.url||"").indexOf("127.0.0.1:8761")>=0)||list[0];
 const ws=new WebSocket(page.webSocketDebuggerUrl);
 await new Promise(r=>ws.addEventListener("open",r));
 const {send,errs}=rpc(ws); await send("Runtime.enable"); await sleep(1200);
 const ev=async(e)=>(await send("Runtime.evaluate",{expression:e,returnByValue:true})).result.result.value;
 await ev(`(function(){ D=load(); D.cards=[{id:"c1",name:"小满",description:"",personality:"",scenario:"",first_mes:"",mes_example:"",tags:[]}];
   D.sessions=[{id:"s1",cardId:"c1",turns:20,msgs:[],created:1,updated:1}];
   D.groups=[]; D.books=[]; D.pins={}; D.notes={}; D.scenes={}; D.regex=[]; D.vars={};
   D.memories={"c1":[]};
   D.archive=[{t:"很久以前",s:"她爹留下了一台旧发动机。",ts:Date.now()-300*86400000,tags:[],key:"c1"},
              {t:"别人的",s:"不相干的旧事。",ts:Date.now()-300*86400000,tags:[],key:"other"}];
   D.settings={userName:"沈迟",userDesc:"",temp:0.8,maxTok:300,hist:20,scanDepth:3,wiBudget:2000,autoSum:0,autoTidy:false,langFollow:true,recall:3,autoScene:0,dedup:false,energy:false,plotN:0,echoN:0,
     main:"Write {{char}}'s next reply in a fictional chat between {{char}} and {{user}}."};
   D.api={base:"https://x/v1",key:"k",model:"m"}; save(D); openSession("s1");
   for(var i=0;i<10;i++){ CHAT.push({role:i%2?"assistant":"user",content:"闲话"+i}); }
   SESSION.msgs=CHAT; saveSession(); })()`);
 await sleep(300);
 const lines = await ev(`JSON.stringify(recallLines("那台旧发动机是谁留下的"))`);
 console.log("  唤醒结果:", lines);
 ok("沉睡的被想起来", lines.indexOf("沉睡的旧事被想起来了") >= 0, lines);
 ok("归档少了一条", (await ev(`(load().archive||[]).length`)) === 1, await ev(`(load().archive||[]).length`));
 const mem = await ev(`JSON.stringify(memListOf().map(function(m){return m.s+":"+m.layer+":heat"+m.heat;}))`);
 console.log("  回到记忆:", mem);
 ok("回到记忆且热 4", /:[L][12]:heat4/.test(mem), mem);
 // 不匹配不唤醒
 await ev(`(function(){ var d=load(); d.memories["c1"]=[]; d.archive=[{s:"她爹留下了一台旧发动机。",ts:Date.now(),key:"c1"}]; save(d); })()`);
 const no = await ev(`JSON.stringify(recallLines("今天天气怎么样"))`);
 ok("不匹配不打扰", no.indexOf("沉睡") < 0, no);
 ok("无异常", errs.length===0, errs.slice(0,1).join(""));
 console.log("\n  汇总: "+R.filter(x=>x[1]).length+"/"+R.length);
 ws.close();
})();
