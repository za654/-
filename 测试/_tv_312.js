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
 await ev(`(function(){ D=load(); D.cards=[{id:"c1",name:"小满",description:"",personality:"",scenario:"",first_mes:"",mes_example:"",tags:[]}];
   var now=Date.now();
   D.sessions=[{id:"s1",cardId:"c1",turns:30,msgs:[{role:"assistant",content:"（抬头）"}],created:1,updated:1}];
   D.groups=[]; D.books=[]; D.pins={}; D.notes={}; D.scenes={}; D.regex=[]; D.vars={};
   D.memories={"c1":[{s:"沈迟的车是滤芯堵了。",ts:now,last:now,hits:1,heat:3},{s:"她爹留下了一台旧发动机。",ts:now-100*86400000,last:now-100*86400000,hits:0,heat:1}]};
   D.settings={userName:"沈迟",userDesc:"",temp:0.8,maxTok:300,hist:20,scanDepth:3,wiBudget:2000,autoSum:0,autoTidy:false,langFollow:true,recall:0,autoScene:0,dedup:false,energy:false,plotN:10,echoN:15,
     main:"Write {{char}}'s next reply in a fictional chat between {{char}} and {{user}}."};
   D.api={base:"https://x/v1",key:"k",model:"m"}; save(D); openSession("s1"); })()`);
 await sleep(300);
 // 第 30 轮：同时是 10 和 15 的倍数
 const sys = await ev(`JSON.stringify(buildMessages(""))`);
 ok("剧情推进出现", sys.indexOf("这一幕聊了一阵") >= 0, "");
 ok("旧事回声出现", sys.indexOf("忽然想起一件旧事") >= 0, "");
 ok("回声挑的是冷的", sys.indexOf("旧发动机") >= 0, "");
 // 关掉
 await ev(`(function(){ var d=load(); d.settings.plotN=0; d.settings.echoN=0; save(d); })()`);
 ok("关掉都没有", (await ev(`JSON.stringify(buildMessages(""))`)).indexOf("这一幕聊了一阵") < 0, "");
 // 非倍数不出现
 await ev(`(function(){ var d=load(); d.settings.plotN=10; d.settings.echoN=15; d.sessions[0].turns=7; save(d); SESSION=load().sessions[0]; })()`);
 ok("非倍数不推", (await ev(`JSON.stringify(buildMessages(""))`)).indexOf("这一幕聊了一阵") < 0, "");
 ok("无异常", errs.length===0, errs.slice(0,1).join(""));
 console.log("\n  汇总: "+R.filter(x=>x[1]).length+"/"+R.length);
 ws.close();
})();
