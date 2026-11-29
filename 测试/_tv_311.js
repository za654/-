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
   D.sessions=[{id:"s1",cardId:"c1",turns:30,msgs:[],created:1,updated:1}];
   D.groups=[]; D.books=[]; D.memories={}; D.pins={}; D.notes={}; D.scenes={}; D.regex=[]; D.vars={};
   D.settings={userName:"沈迟",userDesc:"",temp:0.8,maxTok:300,hist:20,scanDepth:3,wiBudget:2000,autoSum:0,autoTidy:false,langFollow:true,recall:3,autoScene:0,dedup:false,energy:false,
     main:"Write {{char}}'s next reply in a fictional chat between {{char}} and {{user}}."};
   D.api={base:"https://x/v1",key:"k",model:"m"}; save(D); openSession("s1");
   var facts=[
     ["我的车是滤芯堵了，油路结了一层黑泥。","（接过去看了看）滤芯堵了还好说，油路得洗。"],
     ["店里那台旧发动机是她爹留下的。","（她擦了擦发动机）我爹的。别乱动。"],
     ["我说过下次带茶来。","（点头）茶别太烫。"]
   ];
   facts.forEach(function(p){ CHAT.push({role:"user",content:p[0]}); CHAT.push({role:"assistant",content:p[1]}); });
   for(var i=0;i<30;i++){ CHAT.push({role:"user",content:"闲话"+i+"，今天天气不错，路上没什么人，店里也安静。"}); CHAT.push({role:"assistant",content:"（点头）嗯。"}); }
   SESSION.msgs=CHAT; saveSession(); renderChat();
 })()`);
 await sleep(400);
 const q1 = await ev(`JSON.stringify(recallLines("我这车什么毛病来着"))`);
 console.log("  什么毛病:", q1);
 ok("同义也能翻到滤芯", q1.indexOf("滤芯") >= 0, q1);
 const q2 = await ev(`JSON.stringify(recallLines("那台旧发动机是谁的"))`);
 console.log("  发动机:", q2);
 ok("归属能翻到", q2.indexOf("爹") >= 0 || q2.indexOf("发动机") >= 0, q2);
 // 性能：1000 条
 await ev(`(function(){ for(var i=0;i<800;i++){ CHAT.push({role:i%2?"assistant":"user",content:"压测对话第"+i+"条，一些普通内容。"}); } SESSION.msgs=CHAT; })()`);
 await ev(`(function(){ CHAT.push({role:"user",content:"最后再说一次，我的车滤芯堵了。"}); CHAT.push({role:"assistant",content:"（点头）滤芯，我记住了。"}); for(var j=0;j<50;j++){ CHAT.push({role:"user",content:"之后又聊了"+j+"句。"}); CHAT.push({role:"assistant",content:"（点头）嗯。"}); } })()`);
 const perf = await ev(`(function(){ var t0=performance.now(); var r=recallLines("滤芯堵了怎么修"); return Math.round(performance.now()-t0)+"ms 命中"+r.length; })()`);
 console.log("  1000 条耗时:", perf);
 ok("千条内不慢", parseInt(perf) < 60, perf);
 ok("无异常", errs.length===0, errs.slice(0,1).join(""));
 console.log("\n  汇总: "+R.filter(x=>x[1]).length+"/"+R.length);
 ws.close();
})();
