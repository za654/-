const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
function rpc(ws){let id=0;const w=new Map();const errs=[];
 ws.addEventListener("message",e=>{const m=JSON.parse(e.data);if(m.method==="Runtime.exceptionThrown")errs.push(m.params.exceptionDetails.text);if(m.id&&w.has(m.id)){w.get(m.id)(m);w.delete(m.id);}});
 return {send:(method,params={})=>new Promise(res=>{const i=++id;w.set(i,res);ws.send(JSON.stringify({id:i,method,params}));}),errs};}
const R=[]; function ok(n,p,d){R.push([n,p]);console.log((p?"  ✓ ":"  ✗ ")+n+(d?"  ["+String(d).slice(0,110)+"]":""));}
(async()=>{
 const list=await (await fetch("http://127.0.0.1:9335/json/list")).json();
 const page=list.find(p=>(p.url||"").indexOf("127.0.0.1:8761")>=0)||list[0];
 const ws=new WebSocket(page.webSocketDebuggerUrl);
 await new Promise(r=>ws.addEventListener("open",r));
 const {send,errs}=rpc(ws); await send("Runtime.enable"); await sleep(1200);
 const ev=async(e)=>(await send("Runtime.evaluate",{expression:e,returnByValue:true})).result.result.value;
 await ev(`(function(){ D=load(); var now=Date.now();
   D.cards=[{id:"c1",name:"小满",description:"修表铺。",personality:"话少。",scenario:"雨天。",first_mes:"",mes_example:"",tags:[]},
            {id:"c2",name:"阿岚",description:"隔壁茶馆。",personality:"爱笑。",scenario:"同一条街。",first_mes:"",mes_example:"",tags:[]}];
   D.groups=[{id:"g1",name:"小满 / 阿岚",members:["c1","c2"],order:"list",cursor:0}];
   D.sessions=[{id:"s1",cardId:null,groupId:"g1",turns:6,energy:30,msgs:[],created:1,updated:1}];
   D.books=[]; D.pins={"g:g1":["这条街晚上十点熄灯。"]}; D.notes={}; D.regex=[]; D.vars={};
   D.scenes={"g:g1":{time:"晚上九点",place:"修表铺",who:"小满、阿岚",doing:"喝茶"}};
   D.memories={"g:g1":[{s:"小满怕黑。",ts:now,last:now,hits:1,heat:3},{s:"阿岚欠小满一把伞。",ts:now-100*86400000,last:now-100*86400000,hits:0,heat:1}]};
   D.pendingRecall={"s1":{q:"伞",lines:["第3条 小满：伞还在你那儿。"],ts:now}};
   D.archive=[];
   D.settings={userName:"沈迟",userDesc:"",temp:0.8,maxTok:300,hist:20,scanDepth:3,wiBudget:2000,autoSum:0,autoTidy:false,langFollow:true,recall:3,autoScene:0,dedup:true,energy:true,plotN:3,echoN:3,
     main:"Write {{char}}'s next reply in a fictional chat between {{char}} and {{user}}."};
   D.api={base:"https://x/v1",key:"k",model:"m"}; save(D); })()`);
 await sleep(300);
 await ev(`openGroup("g1")`);
 await sleep(300);
 // 塞点历史
 await ev(`(function(){ for(var i=0;i<10;i++){ CHAT.push({role:i%2?"assistant":"user", speaker:i%2?"c1":undefined, content:"旧话"+i}); } SESSION.msgs=CHAT; saveSession(); })()`);
 const sys = await ev(`groupSystem(groupMembers()[0], "旧话")`);
 console.log("  系统头:", sys.slice(0,120));
 ok("场记进群", sys.indexOf("场记") >= 0, "");
 ok("电量进群", sys.indexOf("电量") >= 0, "");
 ok("待查进群", sys.indexOf("她查到的旧话") >= 0, "");
 ok("回想进群", sys.indexOf("她想起的旧话") >= 0, "");
 ok("推进进群", sys.indexOf("这一幕聊了一阵") >= 0, "");
 ok("回声进群", sys.indexOf("忽然想起一件旧事") >= 0, "");
 ok("五档挑记忆", sys.indexOf("小满怕黑") >= 0, "");
 // 群回复：先出戏，再重说
 await ev(`(function(){ window.__calls=0; window.callApi=async function(m){
   window.__calls++;
   var last=m[m.length-1]||{};
   if(String(last.content||"").indexOf("出戏")>=0) return "（放下茶杯）这条街九点就静了，你们俩小点声。";
   return "作为一个AI语言模型，我不能参与群聊。";
 }; })()`);
 await ev(`(function(){ sendGroup("你们俩别吵了"); })()`);
 for(let i=0;i<80;i++){ await sleep(300); if(!(await ev(`BUSY`))) break; }
 await sleep(500);
 const last = String(await ev(`CHAT[CHAT.length-1].content`));
 console.log("  群回复:", last);
 ok("群聊也重说", (await ev(`window.__calls`)) >= 2, "调用 " + await ev(`window.__calls`));
 ok("群聊不出戏", last.indexOf("AI") < 0, last);
 ok("群待查清掉", (await ev(`JSON.stringify(load().pendingRecall||{})`)) === "{}", "");
 ok("群轮数+1", (await ev(`SESSION.turns`)) === 7, await ev(`SESSION.turns`));
 ok("无异常", errs.length===0, errs.slice(0,1).join(""));
 console.log("\n  汇总: "+R.filter(x=>x[1]).length+"/"+R.length);
 ws.close();
})();
