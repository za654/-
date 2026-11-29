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
 const setup = `(function(){ D=load(); D.cards=[{id:"c1",name:"小满",description:"",personality:"",scenario:"",first_mes:"",mes_example:"",tags:[]}];
   D.sessions=[{id:"s1",cardId:"c1",turns:20,msgs:[],created:1,updated:1}];
   D.groups=[]; D.books=[]; D.memories={}; D.pins={}; D.notes={}; D.scenes={}; D.regex=[]; D.vars={};
   D.settings={userName:"沈迟",userDesc:"",temp:0.8,maxTok:300,hist:40,scanDepth:3,wiBudget:2000,autoSum:0,autoTidy:false,langFollow:true,recall:0,autoScene:0,dedup:true,
     main:"Write {{char}}'s next reply in a fictional chat between {{char}} and {{user}}."};
   D.api={base:"https://x/v1",key:"k",model:"m"}; save(D);
   openSession("s1");
   for(var i=0;i<3;i++){ CHAT.push({role:"user",content:"早"+i}); CHAT.push({role:"assistant",content:"（擦着桌子）水开了。"}); }
   SESSION.msgs=CHAT; saveSession(); renderChat();
 })()`;
 await ev(setup);
 await sleep(300);
 // 场景 1：OOC 回复 → 重说
 await ev(`(function(){ window.__calls=0; window.callApi=async function(m){
   window.__calls++;
   var last=m[m.length-1]||{};
   if(String(last.content||"").indexOf("出戏")>=0) return "（把抹布搭在肩上）水开了，我给你倒一杯。";
   return "作为一个AI语言模型，我不能参与这种角色扮演。";
 }; })()`);
 await ev(`(function(){ $("say").value="后来呢"; send(); })()`);
 for(let i=0;i<60;i++){ await sleep(300); if(!(await ev(`BUSY`))) break; }
 await sleep(300);
 ok("OOC 被拦下重说", (await ev(`window.__calls`)) >= 2, "调用 " + await ev(`window.__calls`));
 ok("最终不出戏", String(await ev(`CHAT[CHAT.length-1].content`)).indexOf("AI") < 0, String(await ev(`CHAT[CHAT.length-1].content`)).slice(0,40));
 ok("提示说了重说", (await ev(`document.getElementById("chatHint").textContent`)).indexOf("重说") >= 0, "");

 // 场景 2：开头一样 → 重说
 await ev(setup);
 await sleep(300);
 await ev(`(function(){ window.__calls=0; window.callApi=async function(m){
   window.__calls++;
   var last=m[m.length-1]||{};
   if(String(last.content||"").indexOf("开头")>=0) return "（把水壶提起来）水开了，你要不要加茶叶。";
   return "（擦着桌子）水又开了。";
 }; })()`);
 await ev(`(function(){ $("say").value="再来"; send(); })()`);
 for(let i=0;i<60;i++){ await sleep(300); if(!(await ev(`BUSY`))) break; }
 await sleep(300);
 ok("首行重复被拦下", (await ev(`window.__calls`)) >= 2, "调用 " + await ev(`window.__calls`));
 ok("开头换了", String(await ev(`CHAT[CHAT.length-1].content`)).indexOf("（擦着桌子）") < 0, String(await ev(`CHAT[CHAT.length-1].content`)).slice(0,40));
 ok("无异常", errs.length===0, errs.slice(0,1).join(""));
 console.log("\n  汇总: "+R.filter(x=>x[1]).length+"/"+R.length);
 ws.close();
})();
