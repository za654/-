const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
function rpc(ws){let id=0;const w=new Map();const errs=[];
 ws.addEventListener("message",e=>{const m=JSON.parse(e.data);if(m.method==="Runtime.exceptionThrown")errs.push(m.params.exceptionDetails.text);if(m.id&&w.has(m.id)){w.get(m.id)(m);w.delete(m.id);}});
 return {send:(method,params={})=>new Promise(res=>{const i=++id;w.set(i,res);ws.send(JSON.stringify({id:i,method,params}));}),errs};}
const R=[]; function ok(n,p,d){R.push([n,p]);console.log((p?"  ✓ ":"  ✗ ")+n+(d?"  ["+String(d).slice(0,120)+"]":""));}
(async()=>{
 const list=await (await fetch("http://127.0.0.1:9335/json/list")).json();
 const page=list.find(p=>(p.url||"").indexOf("127.0.0.1:8761")>=0)||list[0];
 const ws=new WebSocket(page.webSocketDebuggerUrl);
 await new Promise(r=>ws.addEventListener("open",r));
 const {send,errs}=rpc(ws); await send("Runtime.enable"); await sleep(1200);
 const ev=async(e)=>(await send("Runtime.evaluate",{expression:e,returnByValue:true})).result.result.value;
 await ev(`(function(){ D=load(); var now=Date.now(), D0=86400000;
   D.cards=[{id:"c1",name:"小满",description:"",personality:"",scenario:"",first_mes:"",mes_example:"",tags:[]}];
   D.sessions=[{id:"s1",cardId:"c1",turns:1,msgs:[{role:"assistant",content:"（抬头）"}],created:1,updated:1}];
   D.groups=[]; D.books=[]; D.pins={}; D.notes={}; D.scenes={}; D.regex=[]; D.vars={};
   D.memories={"c1":[
     {s:"那天吵架了。",ts:now-100*D0,last:now-100*D0,hits:0,heat:1},
     {s:"那天喝了茶。",ts:now-100*D0,last:now-100*D0,hits:0,heat:1},
     {s:"他答应过会回来。",ts:now-100*D0,last:now-100*D0,hits:0,heat:1},
     {s:"那天吵架了，两百天前。",ts:now-200*D0,last:now-200*D0,hits:0,heat:1},
     {s:"那天喝了茶，两百天前。",ts:now-200*D0,last:now-200*D0,hits:0,heat:1},
     {s:"她爹留下的发动机。",ts:now-300*D0,last:now-300*D0,hits:0,heat:1,anchor:true}
   ]};
   D.settings={userName:"沈迟",userDesc:"",temp:0.8,maxTok:300,hist:20,scanDepth:3,wiBudget:2000,autoSum:0,autoTidy:false,langFollow:true,recall:0,autoScene:0,dedup:false,energy:false,
     main:"Write {{char}}'s next reply in a fictional chat between {{char}} and {{user}}."};
   D.api={base:"https://x/v1",key:"k",model:"m"}; save(D); openSession("s1"); })()`);
 await sleep(300);
 const layers = await ev(`JSON.stringify(memListOf().map(function(m){return m.s+":"+memType(m)+":"+memLayer(m);}))`);
 console.log("  分层:", layers);
 ok("吵架 100 天还温着", layers.indexOf("那天吵架了。:neg:L2") >= 0, layers);
 ok("中性 100 天已冷", layers.indexOf("那天喝了茶。:neu:L3") >= 0, layers);
 ok("约定 100 天在冷", layers.indexOf("他答应过会回来。:pos:L3") >= 0, layers);
 ok("吵架 200 天没归档", layers.indexOf("三百") < 0 && layers.indexOf("那天吵架了，两百天前。:neg:L3") >= 0, layers);
 ok("中性 200 天归档", layers.indexOf("那天喝了茶，两百天前。:neu:L5") >= 0, layers);
 ok("锚住的不掉", layers.indexOf("她爹留下的发动机。:neu:L1") >= 0, layers);
 ok("无异常", errs.length===0, errs.slice(0,1).join(""));
 console.log("\n  汇总: "+R.filter(x=>x[1]).length+"/"+R.length);
 ws.close();
})();
