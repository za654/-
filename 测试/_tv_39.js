const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
function rpc(ws){let id=0;const w=new Map();const errs=[];
 ws.addEventListener("message",e=>{const m=JSON.parse(e.data);if(m.method==="Runtime.exceptionThrown")errs.push(m.params.exceptionDetails.text);if(m.id&&w.has(m.id)){w.get(m.id)(m);w.delete(m.id);}});
 return {send:(method,params={})=>new Promise(res=>{const i=++id;w.set(i,res);ws.send(JSON.stringify({id:i,method,params}));}),errs};}
const R=[]; function ok(n,p,d){R.push([n,p]);console.log((p?"  ✓ ":"  ✗ ")+n+(d?"  ["+String(d).slice(0,80)+"]":""));}
(async()=>{
 const list=await (await fetch("http://127.0.0.1:9335/json/list")).json();
 const page=list.find(p=>(p.url||"").indexOf("127.0.0.1:8761")>=0)||list[0];
 const ws=new WebSocket(page.webSocketDebuggerUrl);
 await new Promise(r=>ws.addEventListener("open",r));
 const {send,errs}=rpc(ws); await send("Runtime.enable"); await sleep(1200);
 const ev=async(e)=>(await send("Runtime.evaluate",{expression:e,returnByValue:true})).result.result.value;
 await ev(`(function(){ D=load(); D.cards=[{id:"c1",name:"小满",description:"",personality:"",scenario:"",first_mes:"",mes_example:"",tags:[]}];
   D.sessions=[{id:"s1",cardId:"c1",turns:20,energy:30,lastTs:Date.now()-3600000,msgs:[],created:1,updated:1}];
   D.groups=[]; D.books=[]; D.memories={}; D.pins={}; D.notes={}; D.scenes={}; D.regex=[]; D.vars={};
   D.settings={userName:"沈迟",userDesc:"",temp:0.8,maxTok:300,hist:20,scanDepth:3,wiBudget:2000,autoSum:0,autoTidy:false,langFollow:true,recall:0,autoScene:0,dedup:false,energy:true,
     main:"Write {{char}}'s next reply in a fictional chat between {{char}} and {{user}}."};
   D.api={base:"https://x/v1",key:"k",model:"m"}; save(D);
   window.__sys=""; window.callApi=async function(m){ window.__sys=String((m[0]||{}).content||""); return "（应一声）"; };
   openSession("s1");
   for(var i=0;i<6;i++){ CHAT.push({role:"user",content:"闲"+i}); CHAT.push({role:"assistant",content:"（点头）嗯。"}); }
   SESSION.msgs=CHAT; saveSession(); renderChat();
 })()`);
 await sleep(300);
 await ev(`(function(){ $("say").value="再聊会儿"; send(); })()`);
 for(let i=0;i<40;i++){ await sleep(300); if(!(await ev(`BUSY`))) break; }
 await sleep(300);
 const sys = String(await ev(`window.__sys`));
 ok("电量进提示", sys.indexOf("电量") >= 0, (sys.match(/电量[^）]*/)||[])[0] || "");
 ok("低电量有语气", sys.indexOf("不太想说话") >= 0, sys.slice(sys.indexOf("电量"), sys.indexOf("电量")+60));
 ok("电量结算了", (await ev(`SESSION.energy`)) <= 33, await ev(`SESSION.energy`));
 await ev(`(function(){ D=load(); D.settings.energy=false; save(D); })()`);
 await ev(`(function(){ $("say").value="关了"; send(); })()`);
 for(let i=0;i<40;i++){ await sleep(300); if(!(await ev(`BUSY`))) break; }
 ok("关掉就不带", String(await ev(`window.__sys`)).indexOf("电量") < 0, "");
 ok("无异常", errs.length===0, errs.slice(0,1).join(""));
 console.log("\n  汇总: "+R.filter(x=>x[1]).length+"/"+R.length);
 ws.close();
})();
