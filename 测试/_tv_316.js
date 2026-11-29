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
 await ev(`(function(){ D=load();
   D.cards=[{id:"c1",name:"小满",description:"修表铺。",personality:"话少。",scenario:"雨天。",
     first_mes:"开场一。", alternate_greetings:["开场二。","开场三。"],
     system_prompt:"这是卡内系统提示。", post_history_instructions:"这是后置指令。",
     depth_prompt:{prompt:"这是卡内深度提示。", depth:2, role:"system"},
     mes_example:"", tags:[]}];
   D.sessions=[]; D.groups=[]; D.books=[]; D.pins={}; D.notes={}; D.scenes={}; D.memories={}; D.regex=[]; D.vars={}; D.archive=[];
   D.settings={userName:"沈迟",userDesc:"",temp:0.8,maxTok:300,hist:20,scanDepth:3,wiBudget:2000,autoSum:0,autoTidy:false,langFollow:true,recall:0,autoScene:0,dedup:false,energy:false,plotN:0,echoN:0,
     main:"Write {{char}}'s next reply in a fictional chat between {{char}} and {{user}}."};
   D.api={base:"https://x/v1",key:"k",model:"m"}; save(D); openCard("c1"); })()`);
 await sleep(400);
 const first = await ev(`CHAT[0].content`);
 ok("开场一", first === "开场一。", first);
 await ev(`newChat()`); await sleep(200);
 ok("开场二", (await ev(`CHAT[0].content`)) === "开场二。", await ev(`CHAT[0].content`));
 await ev(`newChat()`); await sleep(200);
 ok("开场三", (await ev(`CHAT[0].content`)) === "开场三。", await ev(`CHAT[0].content`));
 const sys = await ev(`JSON.stringify(buildMessages(""))`);
 ok("卡内系统提示进", sys.indexOf("这是卡内系统提示") >= 0, "");
 ok("卡内深度提示进", sys.indexOf("这是卡内深度提示") >= 0, "");
 const segs = await ev(`JSON.stringify(segs(CHAT||[]).map(function(s){return s.k;}))`);
 ok("骨架显示两段", segs.indexOf("card_sys") >= 0 && segs.indexOf("card_depth") >= 0, segs);
 ok("无异常", errs.length===0, errs.slice(0,1).join(""));
 console.log("\n  汇总: "+R.filter(x=>x[1]).length+"/"+R.length);
 ws.close();
})();
