const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
function rpc(ws){let id=0;const w=new Map();const errs=[];
 ws.addEventListener("message",e=>{const m=JSON.parse(e.data);if(m.method==="Runtime.exceptionThrown")errs.push(m.params.exceptionDetails.text);if(m.id&&w.has(m.id)){w.get(m.id)(m);w.delete(m.id);}});
 return {send:(method,params={})=>new Promise(res=>{const i=++id;w.set(i,res);ws.send(JSON.stringify({id:i,method,params}));}),errs};}
const R=[]; function ok(n,p,d){R.push([n,p]);console.log((p?"  ✓ ":"  ✗ ")+n+(d?"  ["+String(d).slice(0,70)+"]":""));}
(async()=>{
 const list=await (await fetch("http://127.0.0.1:9335/json/list")).json();
 const page=list.find(p=>(p.url||"").indexOf("127.0.0.1:8761")>=0)||list[0];
 const ws=new WebSocket(page.webSocketDebuggerUrl);
 await new Promise(r=>ws.addEventListener("open",r));
 const {send,errs}=rpc(ws); await send("Runtime.enable"); await sleep(1200);
 const ev=async(e)=>(await send("Runtime.evaluate",{expression:e,returnByValue:true})).result.result.value;
 const LONG="（擦着桌子）水开了，我把火关了，又把杯子摆正，问你一句不相干的：外面还下雨吗？这一句有一百二十多字，用来做篇幅样例，动作、细节、环境都在里面，你可以照这个密度写。还要再多一点，确保它明显超过八十个字，这样篇幅锚才认得出来。";
 await ev(`(function(){ D=load(); D.cards=[{id:"c1",name:"小满",description:"",personality:"",scenario:"",first_mes:"",mes_example:"",tags:[]}];
   D.sessions=[{id:"s1",cardId:"c1",turns:20,msgs:[],created:1,updated:1}];
   D.groups=[]; D.books=[]; D.memories={}; D.pins={}; D.notes={}; D.scenes={}; D.regex=[]; D.vars={};
   D.settings={userName:"沈迟",userDesc:"",temp:0.8,maxTok:300,hist:40,scanDepth:3,wiBudget:2000,autoSum:0,autoTidy:false,langFollow:true,recall:0,autoScene:0,dedup:true,
     main:"Write {{char}}'s next reply in a fictional chat between {{char}} and {{user}}."};
   D.api={base:"https://x/v1",key:"k",model:"m"}; save(D);
   window.__calls=0;
   window.callApi=async function(m){
     window.__calls++;
     var last=m[m.length-1]||{};
     if(String(last.content||"").indexOf("重写一句")>=0 || String(last.content||"").indexOf("开头")>=0) return "（把抹布搭在肩上）雨停了，风还在。（往门外看了一眼）你这车，明天再来取也行。";
     return ${JSON.stringify(LONG)};
   };
   openSession("s1");
   // 前面 10 条长的（供篇幅锚），最近 5 条也长（供防重）
   for(var i=0;i<10;i++){ CHAT.push({role:"user",content:"早"+i}); CHAT.push({role:"assistant",content:${JSON.stringify(LONG)}}); }
   for(var j=0;j<5;j++){ CHAT.push({role:"user",content:"晚"+j}); CHAT.push({role:"assistant",content:${JSON.stringify(LONG)}}); }
   SESSION.msgs=CHAT; saveSession(); renderChat();
 })()`);
 await sleep(400);
 await ev(`(function(){ $("say").value="后来呢"; send(); })()`);
 for(let i=0;i<60;i++){ await sleep(300); if(!(await ev(`BUSY`))) break; }
 await sleep(300);
 ok("重说过", (await ev(`window.__calls`)) >= 2, "调用 " + await ev(`window.__calls`));
 ok("最终不是重复句", String(await ev(`CHAT[CHAT.length-1].content`)).indexOf("把杯子摆正") < 0, String(await ev(`CHAT[CHAT.length-1].content`)).slice(0,40));
 ok("提示说了重说", (await ev(`document.getElementById("chatHint").textContent`)).indexOf("重说") >= 0, "");
 // 篇幅锚：把最近 10 条压成短句
 await ev(`(function(){ var d=load(); var msgs=d.sessions[0].msgs; for(var i=msgs.length-10;i<msgs.length;i++){ msgs[i].content="（点头）嗯。"; } save(d); SESSION=load().sessions[0]; CHAT=SESSION.msgs; })()`);
 await sleep(300);
 const sys = await ev(`JSON.stringify(buildMessages(""))`);
 ok("篇幅锚带原话", sys.indexOf("前段有一句是这样写的") >= 0, "");
 ok("无异常", errs.length===0, errs.slice(0,1).join(""));
 console.log("\n  汇总: "+R.filter(x=>x[1]).length+"/"+R.length);
 ws.close();
})();
