const MAXHP=100;
const $=id=>document.getElementById(id);
const KEY="adventure-save", TOTAL=Object.values(P).filter(p=>p.item).length;
let ctx,speak=false,here="home",last="",bag=[],quest=0,resetAsked=false;
// quest: 0 ยังไม่เจอยาย, 1 กำลังหา, 2 เจอหวีแล้ว, 3 คืนแล้ว

/* ---------- เสียง (ยกเลิกได้) ---------- */
const sources=new Set(), timers=new Set();
function later(fn,ms){const t=setTimeout(()=>{timers.delete(t);fn()},ms);timers.add(t)}
function stopAll(){
  timers.forEach(clearTimeout);timers.clear();
  sources.forEach(s=>{try{s.stop()}catch(e){}});sources.clear();
}
function track(s){sources.add(s);s.onended=()=>sources.delete(s)}
function tone(f,d,at=0,vol=.2,to){
  if(!ctx)return;
  const t=ctx.currentTime+at,o=ctx.createOscillator(),g=ctx.createGain();
  o.frequency.setValueAtTime(f,t);if(to)o.frequency.exponentialRampToValueAtTime(to,t+d);
  g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(vol,t+.02);g.gain.exponentialRampToValueAtTime(.001,t+d);
  o.connect(g).connect(ctx.destination);track(o);o.start(t);o.stop(t+d+.05);
}
function noise(freq,d,vol,at=0){
  const b=ctx.createBuffer(1,ctx.sampleRate*d,ctx.sampleRate),a=b.getChannelData(0);
  for(let i=0;i<a.length;i++)a[i]=(Math.random()*2-1)*Math.sin(Math.PI*i/a.length);
  const s=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain();
  s.buffer=b;f.type="lowpass";f.frequency.value=freq;g.gain.value=vol;
  s.connect(f).connect(g).connect(ctx.destination);track(s);s.start(ctx.currentTime+at);
}
const S={
  home:()=>[0,.5].forEach(a=>tone(520,.4,a,.15)),
  bird:()=>[0,.2,.4].forEach(a=>tone(2000,.12,a,.07,3200)),
  cricket:()=>[0,.08,.16,.6,.68,.76].forEach(a=>tone(4200,.05,a,.04)),
  water:()=>{noise(1800,2.5,.07);for(let i=0;i<18;i++){const f=600+Math.random()*900;tone(f,.07,i*.13+Math.random()*.06,.12,f*1.8)}},
  drip:()=>[0,.8,1.3].forEach(a=>tone(1400,.15,a,.15,500)),
  wind:()=>{noise(400,3.2,.15);tone(450,1.6,0,.09,900);tone(900,1.6,1.5,.09,400)},
  wave:()=>{[0,2.3].forEach(a=>noise(700,2,.45,a));[1.6,2].forEach(a=>tone(1800,.3,a,.07,1100))}
};
const sound=k=>S[P[k].s||"home"]();

/* ---------- เหตุการณ์สุ่ม ---------- */
const EVENTS=[
  {t:"ฝนปรอย ๆ เริ่มตก เย็นสบายดี",play:()=>noise(3500,2,.2)},
  {t:"มีแมวตัวหนึ่งเดินมาคลอเคลียที่ขาคุณ",play:()=>[0,.7].forEach(a=>tone(700,.45,a,.15,450))},
  {t:"มีคนเป่าขลุ่ยอยู่ไกล ๆ",play:()=>[587,659,880,784,659].forEach((f,i)=>tone(f,.45,i*.45,.12))}
];

/* ---------- พูด ---------- */
let liveTimer;
function say(text){
  last=text;$("msg").textContent=text;
  if(speak){speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.lang="th-TH";u.rate=.95;speechSynthesis.speak(u)}
  else{clearTimeout(liveTimer);$("live").textContent="";liveTimer=setTimeout(()=>$("live").textContent=text,100)}
}
// รอให้อ่านข้อความจบก่อนเล่นเสียง (ประมาณจากความยาว)
const readTime=t=>Math.min(9000,1000+t.length*75);

/* ---------- บันทึก ---------- */
function save(){if(dead)return;try{localStorage.setItem(KEY,JSON.stringify({pend,gmin,bottle,st,here,bag,quest,loot,buff,deco,hp,plots,dirt,tired,visitor,orders,speed,weapon,armor,flags,npcq,coins,cut,dayLen,fire}))}catch(e){}}
function load(){
  try{
    const d=JSON.parse(localStorage.getItem(KEY));
    if(d&&P[d.here]&&Array.isArray(d.bag)){here=d.here;bag=d.bag;quest=d.quest||0;bottle=d.bottle||0;gmin=d.gmin??480;pend=d.pend||{};loot=d.loot||{};buff=d.buff||0;deco=d.deco||{};hp=d.hp||MAXHP;plots=(d.plots||[{g:d.grow??-1}]).map(q=>({g:q.g,t:q.t??q.g>=0,w:!!q.w,f:!!q.f}));dirt=d.dirt||0;tired=d.tired||0;visitor=d.visitor||null;orders=d.orders||[];speed=d.speed??1;weapon=d.weapon||"";armor=d.armor||"";flags=d.flags||flags;npcq=d.npcq||{};coins=d.coins??20;cut=d.cut||{};dayLen=d.dayLen||2.5;fire=d.fire||null;st={...newStats(),...d.st};if(!d.st){hp=MAXHP;tired=Math.min(100,tired*30)}return true}
  }catch(e){}
  return false;
}

/* ---------- สถานะผู้เล่น (เต็ม 100) เปลี่ยนตามการกระทำ และเปลี่ยนเองตามเวลาทีละ 1 ---------- */
const newStats=()=>({food:100,water:100,energy:100,weary:0,sleepy:0});
let st=newStats();
function adj(change){for(const k in change)pend[k]=(pend[k]||0)+change[k]}
const ate=()=>adj({food:40,energy:30,water:10});
const STATS=()=>[["เลือด",hp],["พลัง",st.energy],["ความอิ่ม",st.food],["น้ำในตัว",st.water],["ความเหนื่อย",tired],["ความล้า",st.weary],["ความง่วง",st.sleepy]];
function needs(){
  const a=[];
  if(st.food<=20)a.push("หิวแล้ว หาอะไรกินหน่อย");
  if(st.water<=20)a.push("คอแห้ง ไปดื่มน้ำหน่อย");
  if(st.energy<=20)a.push("พลังเหลือน้อย กินอาหารหรือนั่งพัก");
  if(st.weary>=80)a.push("ขาล้า เดินได้ช้าลง ไปอาบน้ำหรือนอนพัก");
  if(st.sleepy>=80)a.push("ง่วงมาก ไปนอนได้แล้ว");
  return a.join(" ");
}
// หมดแรงแล้วทำงานและเริ่มต่อสู้ไม่ได้ แต่ยังเดินและเก็บของได้เสมอ
function weak(){return st.food<=0?"คุณหิวมาก กินอะไรก่อนนะ":st.water<=0?"คุณกระหายน้ำมาก ดื่มน้ำก่อนนะ":st.energy<=0?"คุณหมดพลัง กินอาหารหรือนั่งพักก่อนนะ":st.sleepy>=100?"คุณง่วงมาก ไปนอนก่อนนะ":""}
const statusText=()=>"สถานะของคุณ เต็ม 100 "+STATS().map(([n,v])=>n+" "+v).join(" ")+" "+needs();
const WATER=["home","kitchen","dining","bath","creek","town"],RICE=["home","kitchen","dining"];
// ทุก REGEN_MS: เลือด พลัง ง่วง +1 ความอิ่ม น้ำ เหนื่อย ล้า -1 (หยุดตอนต่อสู้และตอนพับหน้าจอ) ไม่พูดแทรก
const REGEN_MS=10000;
const statLabel=i=>{const [n,v]=STATS()[i];return n+" "+v+"%"};
let regenTimer;
function regen(){
  if(fight||document.hidden)return;
  save();
  [...$("stats").children].slice(0,STATS().length).forEach((b,i)=>{
    if(b!==document.activeElement)b.textContent=statLabel(i);
  });
}
function renderStatus(fk){
  const btns=STATS().map((_,i)=>mkBtn(statLabel(i),()=>say(statLabel(i)),i));
  btns.push(mkBtn("อ่านสถานะทั้งหมด",()=>say(statusText()),"all"));
  $("stats").replaceChildren(...btns);focusKey(btns,fk);
}

/* ---------- กิจกรรม ---------- */
let loot={},fishing=0,fishTimer,digs=0;
const DO={forest:"ขุดหน่อไม้",field:"เก็บดอกไม้",creek:"ตกปลา",road2:"ตกปลาจากสะพาน",cave:"เก็บเห็ด",hill:"เก็บแร่",sea:"เก็บหอย"};
// [จำนวนครั้งที่กด, เสียงระหว่างทำ, ข้อความระหว่างทำ, ข้อความตอนได้]
const STEPS={
  home:[2,()=>noise(2500,.3,.3),"ใบผักดังสวบสาบ","คุณเด็ดผักได้แล้ว"],
  forest:[3,()=>tone(220,.15,0,.4,90),"ฉึก ดินเริ่มร่วน","หน่อไม้โผล่ขึ้นมาแล้ว"],
  field:[2,()=>noise(5000,.3,.2),"ปลายนิ้วแตะกลีบดอกนุ่ม ๆ","คุณเด็ดดอกไม้เบา ๆ"],
  cave:[2,()=>tone(1400,.15,0,.2,500),"ติ๋ง คุณคลำไปตามพื้นชื้น ๆ","คุณเจอเห็ดดอกเล็ก ๆ"],
  hill:[3,()=>tone(180,.15,0,.4,80),"ก๊อก หินเริ่มขยับ","หินหลุดออกมาแล้ว"],
  sea:[2,()=>noise(800,1,.3),"ทรายไหลผ่านนิ้วมือ","คุณเจอของในทราย"]
};
const FINDS={home:["ผักบุ้ง","ใบกะเพรา","พริกขี้หนู","มะเขือเปราะ"],forest:["หน่อไม้","หน่อไม้อวบ ๆ"],field:["ดอกดาวกระจาย","ดอกหญ้าฟู","ดอกบานชื่น"],cave:["เห็ดขาว","เห็ดหอม","เห็ดหูหนู"],sea:["หอยพัด","หอยสังข์","หอยเบี้ย","แก้วทะเล"],creek:["ปลาตะเพียน","ปลานิล","ปลาดุก","ปลาช่อน","รองเท้าแตะหนึ่งข้าง"],hill:["หินควอตซ์","แร่เหล็ก","หินลายทาง","แร่ไมกาวิบวับ"]};
function resetDo(){clearTimeout(fishTimer);fishing=0;digs=0;$("do").hidden=!DO[here];$("do").textContent=DO[here]||"";renderX()}
function gain(a=FINDS[here]){dirt++;adj({energy:-3,water:-2});const x=a[Math.random()*a.length|0];loot[x]=(loot[x]||0)+1;save();[523,784].forEach((f,i)=>tone(f,.3,i*.15));return x}
function bite(){
  fishing=2;[0,.3,.6].forEach(a=>tone(1320,.4,a,.3));
  say("กริ๊ง ปลาติดเบ็ดแล้ว กดดึงเบ็ดได้เลย ไม่ต้องรีบ");
  fishTimer=setTimeout(function ring(){[0,.3].forEach(a=>tone(1320,.4,a,.3));fishTimer=setTimeout(ring,5000)},6000);
}
$("do").onclick=()=>{
  stopAll();
  if(!FISH.includes(here)){
    const [n,play,during,done]=STEPS[here];play();
    if(!buff&&++digs<n)return say(during+" กดอีก "+(n-digs)+" ครั้ง");
    if(buff)buff--;digs=0;return say(done+" ได้"+gain());
  }
  if(fishing===0){fishing=1;$("do").textContent="ดึงเบ็ด";noise(900,.4,.4);say("จ๋อม เบ็ดลงน้ำแล้ว รอฟังเสียงกระดิ่ง");fishTimer=setTimeout(bite,biteWait())}
  else if(fishing===1)say("ปลายังไม่มา ใจเย็น ๆ");
  else{clearTimeout(fishTimer);fishing=0;$("do").textContent=DO[here];say("คุณได้"+fishCatch()+" เก็บใส่กระเป๋าแล้ว")}
};

/* ---------- เดินทาง ---------- */
const paths=()=>[...document.querySelectorAll(".p")];
function arrive(intro="",walked=false){
  stopAll();resetAsked=false;fight=null;$("guess").hidden=true;
  const moved=walked&&!(IN.includes(prev)&&IN.includes(here));
  if(moved){adj({food:-1,water:-2,weary:3,sleepy:1});for(let i=0;i<WALKMIN;i++)step();growTick();regrow();dfloor=0;if(here==="home"&&!visitor&&Math.random()<.5)visitor=GUESTS[Math.random()*GUESTS.length|0];const dc=deathCause();if(dc)return die(dc)}
  const p=P[here];
  clearTimeout(walkTimer);walking=false;
  paths().forEach((b,i)=>{const k=p.to[i];b.hidden=!k;b.disabled=false;if(k){b.textContent="ไป"+P[k].n;b.onclick=()=>{prev=here;if(k==="dungeon"&&!(flags.map>=3&&flags.lamp)){stopAll();return say("ประตูวิหารปิดสนิท ต้องมีชิ้นส่วนแผนที่ครบ 3 ชิ้น และตะเกียงของคุณยายบัว ตอนนี้มีแผนที่ "+flags.map+" ชิ้น "+(flags.lamp?"มีตะเกียงแล้ว":"ยังไม่มีตะเกียง"))}go2(k)}}});
  plotSel=null;studyMode=null;$("study").hidden=here!=="study";renderStudy();$("garden").hidden=here!=="home";renderGarden();
  $("cook").hidden=here!=="kitchen";if(here==="kitchen")renderCraft();
  $("craft").hidden=here!=="living";if(here==="living")renderCraft();
  $("shop").hidden=!SHOPS[here];shopMode=null;renderShop();
  $("look").textContent=LOOKS[here]?LOOKS[here][0]:"สำรวจรอบ ๆ";
  $("talk").hidden=!(here==="creek"||NPC[here]);$("talk").textContent="คุยกับ"+(here==="creek"?"คุณยายบัว":NPC[here]?NPC[here].n:"");
  resetDo();renderGround();
  if(document.activeElement&&document.activeElement.hidden)paths()[0].focus();
  renderClock();let t=intro+(isNight()?"ตอนนี้กลางคืน ":"ตอนนี้กลางวัน ")+"คุณอยู่ที่"+p.n+" "+p.d+" ";
  if(here==="creek")t+="มีคุณยายบัวนั่งอยู่ริมน้ำ ";
  const ev=walked&&!IN.includes(here)&&Math.random()<.35?EVENTS[Math.random()*EVENTS.length|0]:null;
  if(ev)t+=ev.t+" ";
  if(here==="home"&&bag.length===TOTAL&&quest===3)t+="คุณกลับบ้านพร้อมของครบและได้ช่วยคุณยายแล้ว การผจญภัยสำเร็จ ยินดีด้วย ";
  if(here==="living"&&Object.keys(deco).length)t+="ในห้องนั่งเล่นมี"+Object.keys(deco).join("และ")+"แขวนอยู่ ";
  t+=homeNotes();if(lit())t+="กองไฟของคุณยังลุกอยู่ที่นี่ ";
  if(needs())t+=needs()+" ";
  if(SHOPS[here]&&closed())t+="ร้านปิดแล้วเพราะเป็นเวลากลางคืน เปิดตอนหกโมงเช้า ";else if(SHOPS[here])t+="คุณมี "+coins+" เหรียญ ซื้อขายของได้ที่แท็บกระทำ มีเมนูซื้อและเมนูขายแยกกัน "+(here==="smith"?"และมีเมนูตีอาวุธและเกราะ ":"");
  t+="ไปต่อได้ "+p.to.map(k=>P[k].n).join(" หรือ ");
  say(t);save();
  if(walked)[0,.25,.5].forEach(a=>tone(140,.12,a,.4,60));
  if(p.s)later(()=>sound(here),900);
  if(lit())later(S.fire,2600);
  if(ev)later(ev.play,3500);
}

/* ---------- ใช้ของ / คราฟต์ ---------- */
let buff=0,deco={};
const SEA=["ปลาทู","ปลากะพง","ปลาหมึก","กุ้งทะเล","ปูม้า"];
const CAT={"หญ้า":["หญ้า"],"น้ำ":["น้ำ"],"ดิน":["ดิน"],"กรวด":["กรวด"],"ปลา":[...FINDS.creek.slice(0,4),...SEA],"เนื้อ":["เนื้อหมูป่า","เนื้อไก่ป่า"],"ผัก":FINDS.home,"เห็ด":FINDS.cave,"หน่อไม้":FINDS.forest,"ดอกไม้":FINDS.field,"หอย":FINDS.sea.slice(0,3),"หิน":FINDS.hill,"แร่":["แร่เหล็ก","แร่ไมกาวิบวับ"],"ขน":["ขนแพะ","ขนห่าน"],"เกล็ด":["เกล็ดงู"],"หนัง":["หนังเสือ"],"ผลึก":["ผลึกเรืองแสง"],"ปุ๋ย":["ปุ๋ยคอก","ปุ๋ยหมัก"],"เหรียญ":["เหรียญโบราณ"],"กล้วย":["กล้วยป่า"],"แก้ว":["แก้วทะเล"],"ทะเล":SEA.slice(1),"ท่อนไม้":["ท่อนไม้"],"กิ่งไม้":["กิ่งไม้"],"ใบไม้":["ใบไม้"]};
const RECIPES={"ตุ๊กตาหญ้า":{"หญ้า":3},"กระถางดิน":{"ดิน":2,"น้ำ":1},"โหลกรวด":{"กรวด":3},"ปุ๋ยหมัก":{"ผัก":2},"โคมผลึก":{"ผลึก":2},"เครื่องรางโบราณ":{"เหรียญ":3},"ไม้เท้าไผ่":{"หน่อไม้":2},"หอกหิน":{"หน่อไม้":1,"หิน":2},"ดาบแร่เหล็ก":{"แร่":3,"หน่อไม้":1,"ขน":1},"เกราะเกล็ดงู":{"เกล็ด":2,"ขน":1},"เกราะหนังเสือ":{"หนัง":1,"ขน":1},"กล้วยปิ้ง":{"กล้วย":1},"ซีฟู้ดย่าง":{"ทะเล":2,"ผัก":1},"ผัดผักรวม":{"ผัก":3},"สร้อยแก้วทะเล":{"แก้ว":1,"หอย":1},"เนื้อย่าง":{"เนื้อ":1,"ผัก":1},"แกงปลา":{"ปลา":1,"ผัก":1},"ต้มเห็ด":{"เห็ด":2,"ผัก":1},"แกงหน่อไม้":{"หน่อไม้":1,"ผัก":1},"พวงมาลัย":{"ดอกไม้":3},"โมบายหอย":{"หอย":2,"หิน":1},"พวงใบไม้":{"ใบไม้":3,"กิ่งไม้":1},"ตุ๊กตาไม้":{"ท่อนไม้":1,"กิ่งไม้":1},"กระบองไม้":{"ท่อนไม้":2},"โล่ไม้":{"ท่อนไม้":2,"กิ่งไม้":1},"มีด":{"แร่":1,"ท่อนไม้":1},"ขวาน":{"แร่":2,"ท่อนไม้":1},"ถุงนอน":{"ขน":2,"ใบไม้":4}};
const FOOD=["ยาชูกำลัง","กล้วยปิ้ง","ซีฟู้ดย่าง","ผัดผักรวม","เนื้อย่าง","แกงปลา","ต้มเห็ด","แกงหน่อไม้"];
const have=c=>CAT[c].reduce((s,x)=>s+(loot[x]||0),0);
function take(x){if(--loot[x]<1)delete loot[x]}
function craft(name){
  const need=Object.entries(RECIPES[name]);
  const miss=need.filter(([c,n])=>have(c)<n).map(([c,n])=>c+"อีก "+(n-have(c)));
  const fee=FEE[name]||0;
  if(coins<fee)miss.push("เหรียญอีก "+(fee-coins));
  if(miss.length)return say("ยังทำ"+name+"ไม่ได้ ต้องหา"+miss.join(" และ "));
  need.forEach(([c,n])=>{while(n--)take(CAT[c].find(x=>loot[x]))});
  coins-=fee;loot[name]=(loot[name]||0)+1;save();noise(2000,1,.25);later(()=>tone(784,.5),1000);
  say("ทำ"+name+"สำเร็จ เก็บใส่กระเป๋าแล้ว"+(fee?" จ่ายค่าตี "+fee+" เหรียญ เหลือ "+coins+" เหรียญ":""));
}
// ค่าตีอาวุธและเกราะที่ร้านตีเหล็ก
const FEE={"ไม้เท้าไผ่":5,"หอกหิน":10,"ดาบแร่เหล็ก":30,"เกราะเกล็ดงู":15,"เกราะหนังเสือ":25,"เครื่องรางโบราณ":40,"กระบองไม้":5,"โล่ไม้":8,"มีด":8,"ขวาน":12};
const recipeText=name=>{
  const need=Object.entries(RECIPES[name]),fee=FEE[name]||0;
  return name+" ใช้"+need.map(([c,n])=>c+" "+n).join(" ")+(fee?" ค่าตี "+fee+" เหรียญ":"")+(need.every(([c,n])=>have(c)>=n)&&coins>=fee?" (ทำได้)":" (ยังขาด)");
};
const COOK=["แกงปลา","ต้มเห็ด","แกงหน่อไม้","เนื้อย่าง","กล้วยปิ้ง","ซีฟู้ดย่าง","ผัดผักรวม"];
const craftButtons=Object.keys(RECIPES).map(name=>{
  const b=document.createElement("button");
  b.onclick=()=>{stopAll();craft(name);renderCraft()};return [name,b];
});
$("craft").replaceChildren(...craftButtons.filter(x=>!COOK.includes(x[0])&&!FEE[x[0]]&&x[0]!=="ปุ๋ยหมัก").map(x=>x[1]));
$("cook").replaceChildren(...craftButtons.filter(x=>COOK.includes(x[0])).map(x=>x[1]));
function renderCraft(){
  craftButtons.forEach(([name,b])=>b.textContent=recipeText(name));
}
function use(x){
  const atGran=here==="creek";
  if(x==="กระบอกน้ำ"){if(bottle<=0){bottle=0;return say("น้ำในกระบอกหมดแล้ว ดื่มไม่ได้ ไปตักน้ำที่ลำธาร ทะเล หรือสะพานไม้ แล้วกดเติมน้ำใส่กระบอกที่แท็บกระทำ")}bottle--;adj({water:SIPW});noise(1800,.6,.2);save();return say(bottle>0?"คุณดื่มน้ำจากกระบอก 1 อึก เหลือน้ำอีก "+bottle+" อึก":"คุณดื่มอึกสุดท้าย น้ำในกระบอกหมดแล้ว")}
  if(x==="น้ำ"){take(x);adj({water:20});noise(1800,.6,.2);save();return say("คุณดื่มน้ำที่ตักมา ชื่นใจขึ้น")}
  if(["ใบไม้","กิ่งไม้","ท่อนไม้"].includes(x))return say("คุณมี"+x+" "+loot[x]+" ขายไม่ได้ เอาไปคราฟต์ได้ ท่อนไม้ทำกระบองไม้ โล่ไม้ มีด ขวานที่ร้านตีเหล็ก ใบไม้กับกิ่งไม้ทำของตกแต่งที่ห้องนั่งเล่น");
  if(x==="ถุงนอน")return sleepBag();
  if(TOOLS.includes(x))return say(TOOLTIP[x]);
  if(WEAPONS[x]){weapon=x;save();return say("คุณถือ"+x+" พลังโจมตีเพิ่ม "+WEAPONS[x]+(x==="มีด"?" ใช้สกิลแทงเร็วได้ตอนต่อสู้ และใช้หักกิ่งไม้ได้เร็วขึ้น":""))}
  if(ARMORS[x]){armor=x;save();return say("คุณสวม"+x+" ลดความเสียหายลง "+ARMORS[x])}
  if(x==="สร้อยแก้วทะเล"){if(!atGran)return say("เอาไปให้คุณยายที่ลำธาร");take(x);buff+=6;save();return say("คุณยายสวมสร้อยแล้วยิ้มแก้มปริ ให้พรให้มือเบา กิจกรรมเก็บของ "+buff+" ครั้งต่อไป กดครั้งเดียวได้เลย")}
  if(FOOD.includes(x)){
    take(x);adj({hp:100});if(!atGran)ate();
    if(atGran){say("คุณแบ่ง"+x+"ให้คุณยาย ยายชมว่าอร่อย แล้วให้พรให้มือเบา");buff+=5}
    else{say("คุณกิน"+x+" อิ่มอร่อย มีแรง");buff+=3}
    say(last+" กิจกรรมเก็บของ "+buff+" ครั้งต่อไป กดครั้งเดียวได้เลย");
  }else if(x==="พวงมาลัย"&&atGran){take(x);buff+=3;say("คุณยายดมพวงมาลัยแล้วยิ้ม ให้พรให้มือเบา กิจกรรมเก็บของ "+buff+" ครั้งต่อไป กดครั้งเดียวได้เลย")}
  else if(x==="มงกุฎโบราณ")say("คุณสวมมงกุฎโบราณ ดูสง่าที่สุดในหมู่บ้าน")
  else if(["พวงมาลัย",...HANG].includes(x)&&here==="living"){take(x);deco[x]=1;say("คุณแขวน"+x+"ไว้ที่บ้าน ห้องนั่งเล่นจะดูน่าอยู่ขึ้น");S.home()}
  else if(x==="พวงมาลัย")say("เอาไปให้คุณยายที่ลำธาร หรือแขวนที่ห้องนั่งเล่นได้");
  else if(HANG.includes(x))say("เอาไปแขวนที่ห้องนั่งเล่นได้");
  else if(CAT["ดอกไม้"].includes(x))say("คุณดม"+x+" หอมชื่นใจ เก็บไว้ร้อยพวงมาลัยได้");
  else if(x==="รองเท้าแตะหนึ่งข้าง"){take(x);say("คุณลองใส่รองเท้าแตะข้างเดียว เดินแปะ ๆ สักพัก แล้วเอาไปทิ้งลงถังอย่างเรียบร้อย")}
  else if(x==="เมล็ดผัก")say("เอาไปปลูกที่แปลงผักหน้าบ้าน");
  else if(CAT["ปุ๋ย"].includes(x))say("เอาไปใส่ปุ๋ยที่แปลงผักหน้าบ้านได้");
  else say(x+" เอาไว้ทำของได้ที่ห้องครัว ห้องนั่งเล่น แปลงผัก หรือร้านตีเหล็ก");
  save();
}

/* ---------- แท็บ ---------- */
const bagText=()=>{
  let t=bag.length?"ในกระเป๋ามี "+bag.join(", "):"ยังไม่มีของที่ระลึก";
  if(quest===1)t+=" ภารกิจคือหาหวีไม้ให้คุณยาย";
  if(quest===2)t+=" และมีหวีไม้ รอคืนคุณยายที่ลำธาร";
  t+=" เหรียญ "+coins;
  const extra=Object.entries(loot).map(([n,c])=>n+" "+c);
  if(extra.length)t+=" และจากกิจกรรม "+extra.join(", ");
  return t;
};
const HELP="ตอนต่อสู้มีปุ่มสกิลใต้ปุ่มโจมตี สัตว์และโจรมีท่าพิเศษของมันเอง ที่ป่าไผ่ ทุ่งหญ้า ยอดเขา ทางลูกรัง และหน้าบ้านมีต้นไม้ กดมองหาต้นไม้ แล้วเดินไปหา ตัดด้วยขวานได้ท่อนไม้ กิ่งไม้ ใบไม้ ซึ่งขายไม่ได้แต่เอาไปคราฟต์ได้ ซื้อหรือตีขวานและมีดได้ที่ร้านตีเหล็ก กดปุ่มไป เพื่อเดินทาง กดสำรวจเพื่อหาของ ทำกิจกรรมได้ที่แท็บกระทำ ทำอาหารที่ห้องครัว ทำของตกแต่งที่ห้องนั่งเล่น ทำปุ๋ยหมักที่แปลงผักหน้าบ้าน ใช้ของได้ที่แท็บกระเป๋า คุยกับชาวบ้านเพื่อหาแผนที่เข้าวิหารบนยอดเขา เดินทางไปเมืองเพื่อซื้อขายของ ที่บ้านมีห้องต่าง ๆ ให้ใช้ชีวิต การเดินใช้เวลาตามระยะทาง ปรับความเร็วได้ที่ตัวเลือก ทางไปเมืองมีพ่อค้าเร่ ตกปลาจากสะพาน และโจรกระจอก ลานเมืองมีงานรับจ้าง ห้องทำงานมีงานประจำ งานสั่งทำ และสมุดภารกิจ หนึ่งวันในเกมยาว {D} นาที กลางวัน {H} นาที กลางคืน {H} นาที ปรับความยาววันได้ที่ตัวเลือก กดปุ่มนาฬิกาเพื่อฟังวันและเวลา ซื้อฝักบัวรดน้ำ จอบ คันเบ็ด กระบอกน้ำ พลั่ว และเคียวได้ที่ร้าน เก็บหญ้า น้ำ ดิน กรวด ได้ที่แท็บกระทำ ปลูกผักต้องพรวนดิน ซื้อเมล็ดจากตลาด รดน้ำ และใส่ปุ๋ย ตีอาวุธและเกราะที่ร้านตีเหล็กโดยเสียค่าตี แล้วกดใช้ที่แท็บกระเป๋าเพื่อสวมใส่ เก็บให้ครบและช่วยคุณยายที่ลำธาร แล้วกลับบ้าน ดูสถานะได้ที่แท็บสถานะ สถานะลดลงตามเวลาในเกมเหมือนชีวิตจริง ต้องกินอาหารที่ทำเอง ตักน้ำมาดื่มจากแท็บกระเป๋า และนอนพัก ถ้าหิว กระหายน้ำ หมดพลัง ง่วงหรือล้าจนสุด เลือดจะค่อย ๆ ลดลง ถ้าเลือดหมดจะตายและฟื้นขึ้นมาที่ห้องนอน ถ้าต้องค้างคืนข้างนอกบ้าน ใช้ถุงนอนที่แท็บกระเป๋า ซื้อได้ที่ตลาดหรือพ่อค้าเร่ หรือทำที่ห้องนั่งเล่น นอนถุงนอนฟื้นได้ครึ่งหนึ่งของเตียง และในที่รกร้างอาจถูกปลุกก่อนเวลา ที่แหล่งน้ำและในบ้านมีปุ่มดื่มน้ำเลย ข้างนอกบ้านมีปุ่มนั่งพัก 30 นาทีและก่อกองไฟ กองไฟใช้ท่อนไม้ 2 กิ่งไม้ 1 ลุกได้ราว 6 ชั่วโมงในเกม ผิงไฟพักได้ดีขึ้น นอนข้างกองไฟแทบไม่ถูกปลุก และใช้ทำอาหารได้ กลางคืนร้านในเมืองปิด สัตว์และโจรดุขึ้นแต่ได้เหรียญรางวัลเพิ่ม ที่เตียงเลือกนอนถึงเช้า งีบ 2 ชั่วโมง หรือนอน 8 ชั่วโมงได้ แตะแท็บสถานะเพื่อฟังสรุปสั้น ๆ";
let bagCat=null,shopMode=null;
const CATS=["อุปกรณ์","ของที่ระลึก","ของสำคัญ","วัตถุดิบ","อาหารและยา","อาวุธและเกราะ","ของตกแต่ง"];
const catOf=n=>TOOLS.includes(n)?"อุปกรณ์":n==="มงกุฎโบราณ"?"ของสำคัญ":GEAR.includes(n)?"อาวุธและเกราะ":DECOR.includes(n)?"ของตกแต่ง":(FOODS.includes(n)||n==="ยาชูกำลัง")?"อาหารและยา":"วัตถุดิบ";
function mkBtn(t,f,key){const b=document.createElement("button");b.textContent=t;b.key=key;b.onclick=()=>{stopAll();f()};return b}
function focusKey(btns,fk){if(fk===undefined||!btns.length)return;(btns.find(b=>b.key===fk)||btns[0]).focus()}
function bagEntries(){
  const E=[];
  bag.forEach(item=>{const k=Object.keys(P).find(k=>P[k].item===item);E.push([item,()=>{say(item+" ได้มาจาก"+P[k].n);later(()=>sound(k),2500)},"ของที่ระลึก",item])});
  if(flags.map||flags.lamp)E.push(["แผนที่ "+flags.map+" ชิ้น"+(flags.lamp?" และตะเกียง":""),()=>say("ต้องมีแผนที่ 3 ชิ้นและตะเกียง จึงเข้าวิหารโบราณบนยอดเขาได้"),"ของสำคัญ","map"]);
  if(quest===2)E.push(["ใช้ หวีไม้ของคุณยาย",()=>{if(here!=="creek")return say("เอาไปคืนคุณยายที่ลำธารก่อนนะ");$("talk").onclick()},"ของสำคัญ","comb"]);
  Object.entries(loot).forEach(([n,c])=>E.push(["ใช้ "+n+" มี "+c+(weapon===n||armor===n?" (สวมใส่อยู่)":""),()=>use(n),catOf(n),n]));
  return E;
}
function renderBag(fk){
  const E=bagEntries();let btns;
  if(bagCat===null){
    btns=[mkBtn("เหรียญ "+coins+" เหรียญ",()=>say("คุณมี "+coins+" เหรียญในกระเป๋า"),"coin")];
    CATS.forEach(c=>{const n=E.filter(e=>e[2]===c).length;if(n)btns.push(mkBtn("หมวด"+c+" "+n+" รายการ",()=>{bagCat=c;renderBag("back");say("หมวด"+c+" มี "+n+" รายการ")},c))});
  }else{
    const rows=E.filter(e=>e[2]===bagCat);
    if(!rows.length){bagCat=null;return renderBag("coin")}
    btns=[mkBtn("กลับไปเลือกหมวดหมู่",()=>{const c=bagCat;bagCat=null;renderBag(c);say("กลับมาที่หมวดหมู่")},"back")];
    rows.forEach(([t,f,c,k])=>btns.push(mkBtn(t,()=>{f();renderBag(k)},k)));
  }
  $("items").replaceChildren(...btns);focusKey(btns,fk);
}
function show(n){
  bagCat=null;stopAll();resetAsked=false;resetDo();
  [0,1,2,3,4].forEach(i=>{const t=$("t"+i);t.setAttribute("aria-selected",i===n);t.tabIndex=i===n?0:-1;$("p"+i).hidden=i!==n});
  renderBag();renderCraft();renderStatus();
}
const ORDER=[0,3,1,4,2];
ORDER.forEach((i,pos)=>{
  $("t"+i).onclick=()=>{show(i);say([ "หน้าผจญภัย คุณอยู่ที่"+P[here].n, bagText(), "หน้าตัวเลือก มีปุ่มวิธีเล่น และเริ่มใหม่", "หน้ากระทำ มีสิ่งให้ทำที่"+P[here].n, brief() ][i])};
  $("t"+i).onkeydown=e=>{
    const d={ArrowRight:1,ArrowLeft:4}[e.key];
    if(d){e.preventDefault();const b=$("t"+ORDER[(pos+d)%5]);b.focus();b.onclick()}
  };
});
$("help").onclick=()=>{stopAll();say(HELP.replace("{D}",24*dayLen).replaceAll("{H}",12*dayLen))};

/* ---------- ปุ่ม ---------- */
function start(useTts){
  clearInterval(regenTimer);regenTimer=setInterval(regen,REGEN_MS);
  clearInterval(clockTimer);clockTimer=setInterval(tick,1000);$("clock").hidden=false;
  ctx=new (window.AudioContext||window.webkitAudioContext)();
  const v=window.speechSynthesis?speechSynthesis.getVoices():null;
  speak=useTts&&!!v&&(!v.length||v.some(x=>x.lang.startsWith("th")));
  $("tts").hidden=$("sr").hidden=true;
  ["tabs","listen","look","again","bag","reset"].forEach(i=>$(i).hidden=false);
  show(0);
  const loaded=load();fillOrders();updateSpeed();updateDayLen();
  let intro=loaded?"ยินดีต้อนรับกลับมา ":"";
  if(useTts&&!speak)intro="เครื่องนี้ไม่มีเสียงพูดภาษาไทย กรุณาเปิดโปรแกรมอ่านหน้าจอ "+intro;
  arrive(intro);
  paths()[0].focus();
}
$("tts").onclick=()=>start(true);
$("sr").onclick=()=>start(false);
$("listen").onclick=()=>{
  stopAll();
  const to=P[here].to;
  const t="ฟังทางข้างหน้า จำนวนเสียงติ๊ดบอกลำดับทาง "+to.map((k,i)=>"ติ๊ด "+(i+1)+" ครั้ง ไป"+P[k].n).join(" ");
  say(t);
  to.forEach((k,i)=>later(()=>{
    for(let n=0;n<=i;n++)tone(990,.1,n*.2,.2);
    later(()=>sound(k),800);
  },readTime(t)+i*5000));
};
$("talk").onclick=()=>{
  stopAll();
  if(quest===0){quest=1;say("คุณยายบัวบอกว่า หลานเอ๊ย ยายทำหวีไม้หาย ยายเดินผ่านป่าไผ่ไปนั่งพักในที่เย็น ๆ ที่มีน้ำหยดติ๋ง ๆ ช่วยหาให้ยายหน่อยนะ")}
  else if(quest===1)say("คุณยายบอกว่า ลองฟังหาเสียงน้ำหยดดูนะหลาน ไม่ต้องรีบ");
  else if(quest===2){quest=3;say("คุณยายยิ้มกว้าง ขอบใจมากหลาน นี่หวีที่ตาให้ยายตั้งแต่ยังสาว แล้วยายก็ยื่นกล้วยปิ้งอุ่น ๆ ให้คุณ"+(bag.length===TOTAL?" กลับบ้านกันได้แล้ว":" ยังมีของที่ระลึกรอให้หาอยู่นะ"))}
  else say("คุณยายกำลังหวีผมอย่างสบายใจ และโบกมือให้คุณ");
  save();
};
$("look").onclick=()=>{
  stopAll();
  const p=P[here],chime=()=>[523,659,784].forEach((f,i)=>tone(f,.3,i*.15));
  if(here==="cave"&&quest===1){quest=2;chime();say("คุณคลำเจอหวีไม้ของคุณยาย เอากลับไปคืนที่ลำธารกัน");save();return}
  if(!p.item)return say(LOOKS[here]&&LOOKS[here][1]||"ที่นี่ไม่มีอะไรให้เก็บแล้ว");
  if(bag.includes(p.item))return say("ที่นี่คุณเก็บ"+p.item+"ไปแล้ว ลองไปที่อื่นต่อ");
  bag.push(p.item);chime();save();
  say(p.f+" ได้"+p.item+" ตอนนี้มี "+bag.length+" จาก "+TOTAL+" ชิ้น"+(bag.length===TOTAL?(quest===3?" ครบแล้ว เดินกลับบ้านกัน":" ครบแล้ว อย่าลืมช่วยคุณยายที่ลำธารด้วย"):""));
};
$("again").onclick=()=>{stopAll();say(last);later(()=>sound(here),readTime(last))};
$("bag").onclick=()=>{stopAll();say(bagText())};
$("reset").onclick=()=>{
  if(!resetAsked){resetAsked=true;return say("ถ้าจะลบของทั้งหมดแล้วเริ่มใหม่ ให้กดปุ่มเริ่มใหม่อีกครั้ง")}
  here="home";bottle=0;gmin=480;pend={};st=newStats();bag=[];quest=0;loot={};buff=0;deco={};hp=MAXHP;plots=[{g:-1,t:false,w:false,f:false}];dirt=0;tired=0;visitor=null;orders=[];weapon="";armor="";flags={map:0,lamp:0,crown:0};npcq={};cut={};fire=null;tPlace="";gpPlace="";coins=20;fillOrders();show(0);$("t0").focus();arrive("เริ่มการผจญภัยใหม่แล้ว ");
};
if(window.speechSynthesis)speechSynthesis.getVoices();

/* ---------- ปลูก นอน ต่อสู้ ล่าสัตว์ ---------- */
let hp=MAXHP,fight=null,side=0,weapon="",armor="",plots=[{g:-1,t:false,w:false,f:false}],plotSel=null,dirt=0,tired=0,visitor=null,prev="home";
const WEAPONS={"ไม้เท้าไผ่":1,"หอกหิน":2,"ดาบแร่เหล็ก":3},ARMORS={"เกราะเกล็ดงู":1,"เกราะหนังเสือ":2,"เครื่องรางโบราณ":3};
const FOES={
  forest:[["ลิงจอมซน",14,"กล้วยป่า",[1,3]],["งูเขียว",12,"เกล็ดงู",[2,4]]],
  field:[["แพะหัวดื้อ",16,"ขนแพะ",[1,3]],["ห่านขี้โมโห",12,"ขนห่าน",[2,3]]],
  cave:[["หมูป่า",20,"เนื้อหมูป่า",[2,4]]],
  hill:[["ไก่ป่า",12,"เนื้อไก่ป่า",[1,3]],["เสือภูเขา",24,"หนังเสือ",[3,5]]]
};
const hunting=()=>here==="cave"||here==="hill";
function renderX(){
  const set=(id,t)=>{$(id).hidden=!t;$(id).textContent=t||""};
  let a="",b="",c="";
  if(ROOMS[here]){a=ROOMS[here][0]||"";b=ROOMS[here][1]||"";c=ROOMS[here][2]||""}
  else if(here==="sea")a=fishing?"ดึงเบ็ดทะเล":"ตกปลาทะเล";
  else if(here==="town"){a="ช่วยแบกของให้พ่อค้า";b="แจกใบปลิวให้ร้านค้า";c="ร้องเพลงเปิดหมวก"}
  else if(here==="dungeon"){a=fight?"โจมตี":dfloor?"เดินลึกต่อ":"เดินเข้าไป";b=fight?"ป้องกัน":""}
  else if(FOES[here]){
    a=fight?"โจมตี":here==="road3"?"ท้าสู้โจรกระจอก":hunting()?"ล่าสัตว์":"ท้าสู้สัตว์";b=fight?"ป้องกัน":"";
    c=here==="cave"?"ฟังเสียงหาสมบัติ":here==="hill"?"ตะโกนฟังเสียงก้อง":"";
  }
  set("x1",a);set("x2",b);set("x3",c);renderSkills();
}
const ESK={
"ลิงจอมซน":[["rush","กระโดดตะกุย"]],"งูเขียว":[["poison","กัดพิษ"]],"แพะหัวดื้อ":[["heavy","พุ่งชน"]],"ห่านขี้โมโห":[["rush","จิกรัว"]],
"หมูป่า":[["heavy","พุ่งงาแทง"]],"ไก่ป่า":[["rush","จิกเร็ว"]],"เสือภูเขา":[["heavy","ตะปบ"]],
"โจรกระจอก":[["steal","ล้วงกระเป๋า"]],"โจรหนวดเฟิ้ม":[["heavy","ฟันดาบ"],["steal","ล้วงกระเป๋า"]],
"ค้างคาวยักษ์":[["poison","กัดดูดเลือด"]],"หุ่นหินน้อย":[["heavy","ทุบหนัก"]],"ยักษ์หินเฝ้าวิหาร":[["heavy","กระทืบพื้น"],["heal","สมานรอยร้าว"]]};
const skillHint=n=>ESK[n]?" ท่าพิเศษของมันคือ "+ESK[n].map(x=>x[1]).join(" และ "):"";
function foeHit(guard,dodge){
  const f=fight,[lo,hi]=f.a;let t="";
  if(f.psn>0){f.psn--;hp-=5;t+="พิษกำเริบ คุณเสียพลัง 5 เหลือ "+hp+" "}
  if(hp<=0)return t;
  const roll=()=>lo+Math.random()*(hi-lo+1)-(ARMORS[armor]||0);
  const hit=(m=1)=>{let d=Math.floor(roll());if(guard)d>>=1;d=Math.max(guard?0:1,d);d=Math.round(d*6*m);hp-=d;return d};
  const sk=ESK[f.name];let pick=sk&&Math.random()<.35?sk[Math.random()*sk.length|0]:null;
  if(pick&&pick[0]==="heal"&&(f.heals||0)>=2)pick=null;
  if(dodge)return t+f.name+(pick?"ใช้"+pick[1]:"โจมตีมา")+" แต่คุณหลบพ้นได้ทัน";
  if(!pick){
    if(Math.random()>.6)return t+"มันพลาด คุณไม่เจ็บเลย";
    const d=hit();return t+(d?"มันสวนกลับ คุณเสียพลัง "+d+" เหลือ "+hp:"คุณรับไว้ได้ ไม่เจ็บเลย");
  }
  const [k,label]=pick;tone(220,.2,0,.4,100);
  if(k==="heavy"){const d=hit(1.8);return t+f.name+"ใช้"+label+" แรงมาก"+(d?" คุณเสียพลัง "+d+" เหลือ "+hp:" แต่คุณรับไว้ได้")}
  if(k==="rush"){const d1=hit(.7),d2=hit(.7);return t+f.name+"ใช้"+label+" โจมตีสองครั้งติด"+(d1+d2?" คุณเสียพลัง "+(d1+d2)+" เหลือ "+hp:" แต่คุณรับไว้ได้")}
  if(k==="poison"){const d=hit(.8);if(!guard||d>0)f.psn=3;return t+f.name+"ใช้"+label+" คุณติดพิษ จะเสียพลังทุกรอบอีก 3 รอบ"+(d?" และเสียพลัง "+d+" เหลือ "+hp:"")}
  if(k==="steal"){
    const n=Math.min(coins,3+Math.random()*6|0);coins-=n;f.stolen=(f.stolen||0)+n;const d=hit(.5);
    return t+f.name+"ใช้"+label+(n?" ขโมยเหรียญไป "+n+" เหรียญ ชนะมันแล้วจะได้คืน":" แต่ไม่มีเหรียญให้ขโมย")+(d?" และคุณเสียพลัง "+d+" เหลือ "+hp:"")}
  if(k==="heal"){f.heals=(f.heals||0)+1;f.hp+=6;return t+f.name+"ใช้"+label+" ฟื้นพลังกลับมา 6 เหลือ "+f.hp}
  return t;
}
const SKCOST={atk:0,guard:0,heavy:8,dodge:4,rally:10,quick:4};
function turn(act){
  if(act===false)act="atk";if(act===true)act="guard";
  stopAll();
  if(act==="quick"&&weapon!=="มีด")return say("ต้องถือมีดก่อนถึงจะแทงเร็วได้ ไปที่แท็บกระเป๋าแล้วกดใช้มีด");
  const cost=SKCOST[act]||0,en=st.energy+(pend.energy||0);
  if(en<cost)return say("พลังไม่พอใช้ท่านี้ ต้องมีพลัง "+cost+" คุณมี "+Math.max(0,Math.floor(en))+" ลองโจมตีธรรมดาหรือป้องกัน");
  adj({energy:-3-cost});let t="";
  const guard=act==="guard",dodge=act==="dodge";
  const base=()=>(1+Math.random()*3|0)+(WEAPONS[weapon]||0);
  let d=0;
  if(guard){fight.boost=true;tone(300,.2,0,.3);t="คุณตั้งการ์ดรับไว้ ครั้งหน้าจะโจมตีแรงสองเท่า "}
  else if(dodge){tone(500,.15,0,.3,800);t="คุณก้าวหลบเตรียมตัว "}
  else if(act==="rally"){hp=Math.min(MAXHP,hp+20);[392,523].forEach((f,i)=>tone(f,.25,i*.12,.3));t="คุณสูดลมหายใจลึก ฮึดสู้ ฟื้นพลังเลือด 20 เหลือ "+hp+" "}
  else{
    const m=fight.boost?2:1;fight.boost=false;
    if(act==="heavy"){
      if(Math.random()<.3){t="ฟันหนักแต่พลาดเป้า "}
      else{d=Math.round(base()*2.5*m);t="ฟันหนักโดนเต็ม ๆ "+d+" แต้ม "}
    }else if(act==="quick"){
      const a1=Math.round(base()*.8*m),a2=Math.round(base()*.8*m);d=a1+a2;t="แทงเร็วสองที รวม "+d+" แต้ม "
    }else{d=base()*m;t="โจมตีโดน "+d+" แต้ม "}
    if(d>0){fight.hp-=d;tone(160,.15,0,.4,70)}
    if(fight.hp<=0){
      const x=fight.drop,nm=fight.name,boss=fight.boss,back=fight.stolen||0,bn=fight.night?3:0;
      dirt+=2;loot[x]=(loot[x]||0)+1;coins+=back+bn;if(boss){flags.crown=1;dfloor=0}fight=null;[523,659,784].forEach((f,i)=>tone(f,.3,i*.15));
      save();renderX();say("คุณชนะ "+nm+"ยอมแพ้ ได้"+x+(back?" และได้เหรียญที่ถูกขโมยคืน "+back+" เหรียญ":"")+(bn?" และเหรียญรางวัลที่กล้าสู้ตอนกลางคืน "+bn+" เหรียญ":"")+(boss?" วิหารสั่นสะเทือนแล้วสงบลง คุณทำภารกิจใหญ่สำเร็จ ยินดีด้วย":""));return $("x1").focus();
    }
    if(d>0)t+="ศัตรูเหลือพลัง "+fight.hp+" ";
  }
  t+=foeHit(guard,dodge);
  if(hp<=0)return die("บาดเจ็บสาหัสจากการต่อสู้");
  save();renderX();say(t);
}
function renderSkills(){
  const box=$("skills"),ak=box.contains(document.activeElement)?document.activeElement.key:undefined,L=[];
  if(fight){
    L.push(["ฟันหนัก ใช้พลัง 8 แรงกว่าแต่อาจพลาด","heavy"]);
    if(weapon==="มีด")L.push(["แทงเร็วด้วยมีด ใช้พลัง 4 แทงสองที","quick"]);
    L.push(["หลบหลีก ใช้พลัง 4 หลบการโจมตีรอบนี้","dodge"],["ฮึดสู้ ใช้พลัง 10 ฟื้นเลือด 20","rally"]);
  }
  const btns=L.map(([t,k])=>mkBtn(t,()=>turn(k),k));
  box.hidden=!btns.length;box.replaceChildren(...btns);
  if(ak!==undefined&&btns.length)focusKey(btns,ak);
}
$("x1").onclick=()=>{
  stopAll();
  if(ROOMS[here]){roomAct(1);return}
  if(here==="sea"){
    if(!fishing){fishing=1;noise(900,.4,.4);say("จ๋อม เบ็ดลงทะเลแล้ว รอฟังเสียงกระดิ่ง");fishTimer=setTimeout(bite,biteWait())}
    else if(fishing===1)say("ปลายังไม่มา ใจเย็น ๆ");
    else{clearTimeout(fishTimer);fishing=0;say("คุณได้"+fishCatch(SEA))}
  }else if(here==="town")townJob(1);
  else if(!fight&&weak())return say(weak());
  else if(here==="dungeon"&&!fight)dungeonStep();
  else if(fight)return turn(false);
  else{
    const l=FOES[here],[name,h0,drop,at0]=l[Math.random()*l.length|0],nt=isNight(),h=nt?Math.round(h0*1.3):h0,at=nt?[at0[0]+1,at0[1]+1]:at0;fight={name,hp:h,drop,a:at,night:nt};
    say((hunting()?"คุณแกะรอยจนเจอ":"มี")+name+(hunting()?"":"มาขวางทาง")+(nt?" กลางคืนมันดุกว่าปกติ":"")+" พลังของมัน "+h+" พลังของคุณ "+hp+skillHint(name)+" เลือกโจมตี ป้องกัน หรือใช้สกิล ถ้าไม่ไหวเดินหนีได้");
  }
  save();renderX();
};
$("x2").onclick=()=>{if(here==="town")return townJob(2);if(ROOMS[here])return roomAct(2);return turn(true)};
function ping(f,pan){
  const o=ctx.createOscillator(),g=ctx.createGain(),p=ctx.createStereoPanner();
  o.frequency.value=f;g.gain.value=.2;p.pan.value=pan;o.connect(g).connect(p).connect(ctx.destination);
  track(o);o.start();o.stop(ctx.currentTime+.4);
}
$("x3").onclick=()=>{
  stopAll();if(ROOMS[here])return roomAct(3);if(here==="town")return townJob(3);
  if(here==="hill"){say("คุณตะโกนว่า ฮัลโหล");later(()=>[0,.6,1.2].forEach((a,i)=>tone(400,.4,a,.3/(i+1),300)),1800);return}
  side=Math.random()<.5?-1:1;$("guess").hidden=false;
  say("ฟังเสียงกริ๊ง แล้วเลือกว่าดังจากข้างซ้ายหรือขวา");later(()=>ping(1500,side),3500);
};
[["left",-1],["right",1]].forEach(([id,v])=>$(id).onclick=()=>{
  stopAll();$("guess").hidden=true;$("x3").focus();
  if(v!==side)return say("ยังไม่ใช่ ลองฟังใหม่ได้เสมอ");
  say("ถูกต้อง คุณเจอ"+gain(FINDS.hill));
});

/* ---------- เควสต์ชาวบ้าน และวิหารโบราณ ---------- */
let flags={map:0,lamp:0,crown:0},npcq={},dfloor=0;
const NPC={
  field:{n:"ลุงทอง",ask:"ลุงทองบอกว่าท้องหิวจนไม่มีแรงเกี่ยวหญ้า ขอผัดผักรวมสักจานได้ไหม",need:[["ผัดผักรวม",1]],done:"ลุงทองกินจนหมดจาน ชมว่าอร่อยที่สุด แล้วให้ชิ้นส่วนแผนที่เก่าแก่หนึ่งชิ้น"},
  sea:{n:"ป้าแดง",ask:"ป้าแดงอยากกินอาหารทะเลย่างหอม ๆ ขอซีฟู้ดย่างสักจานได้ไหม",need:[["ซีฟู้ดย่าง",1]],done:"ป้าแดงยิ้มกว้าง แล้วให้ชิ้นส่วนแผนที่เก่าแก่หนึ่งชิ้นที่เก็บไว้ในลังเก่า"},
  forest:{n:"หมอยาป่า",ask:"หมอยาป่าขอเห็ดสองดอกไปทำยาแก้ไอ",need:[["เห็ด",2]],done:"หมอยาป่าดมเห็ดแล้วพยักหน้า แล้วให้ชิ้นส่วนแผนที่เก่าแก่หนึ่งชิ้นตอบแทน"}
};
const cnt=x=>CAT[x]?have(x):(loot[x]||0);
function pay(x,n){while(n--)take(CAT[x]?CAT[x].find(i=>loot[i]):x)}
const oldTalk=$("talk").onclick;
$("talk").onclick=()=>{
  if(here==="creek"){
    if(quest===3&&!flags.lamp){stopAll();flags.lamp=1;save();return say("คุณยายยื่นตะเกียงเก่าให้ และเล่าว่าบนยอดเขามีวิหารโบราณ ต้องใช้แผนที่สามชิ้นถึงจะเปิดประตูได้ ลองถามลุงทอง ป้าแดง และหมอยาป่าดู ได้ตะเกียงแล้ว")}
    return oldTalk();
  }
  stopAll();const q=NPC[here],s=npcq[here]||0;
  if(s===2)return say(q.n+"ยิ้มทักทายคุณอย่างอบอุ่น");
  if(s===0){npcq[here]=1;save();return say(q.ask)}
  if(!q.need.every(([x,n])=>cnt(x)>=n))return say(q.n+"บอกว่า ไม่ต้องรีบ เตรียมให้พร้อมแล้วค่อยมานะ ต้องการ "+q.need.map(([x,n])=>x+" "+n).join(" "));
  q.need.forEach(([x,n])=>pay(x,n));npcq[here]=2;flags.map++;save();[523,659,784].forEach((f,i)=>tone(f,.3,i*.15));
  say(q.done+" ตอนนี้มีแผนที่ "+flags.map+" จาก 3 ชิ้น");
};
const DFOES=[["ค้างคาวยักษ์",16,"ผลึกเรืองแสง",[2,4]],["หุ่นหินน้อย",20,"เหรียญโบราณ",[3,4]]];
function dungeonStep(){
  stopAll();dfloor++;
  if(dfloor>=3){fight={name:"ยักษ์หินเฝ้าวิหาร",hp:40,drop:"มงกุฎโบราณ",a:[3,6],boss:true};renderX();return say("ห้องสุดท้าย ยักษ์หินลุกขึ้นมาขวางทาง พลังของมัน 40 พลังของคุณ "+hp+skillHint("ยักษ์หินเฝ้าวิหาร")+" เลือกโจมตี ป้องกัน หรือใช้สกิล ถ้าไม่ไหวเดินถอยกลับได้")}
  if(Math.random()<.55){const [name,h,drop,at]=DFOES[Math.random()*2|0];fight={name,hp:h,drop,a:at};renderX();return say("ชั้น "+dfloor+" มี"+name+"ขวางทาง พลังของมัน "+h+" พลังของคุณ "+hp+skillHint(name))}
  const x=gain(["ผลึกเรืองแสง","เหรียญโบราณ"]);renderX();say("ชั้น "+dfloor+" คุณคลำเจอหีบเก่า ได้"+x+" เดินลึกต่อได้");
}

/* ---------- เมืองและร้านค้า ---------- */
let coins=20;
Object.assign(S,{
  cart:()=>[0,.35,.7,1.05,1.4].forEach(a=>tone(150+Math.random()*30,.12,a,.2,100)),
  crowd:()=>{noise(1500,2.5,.1);for(let i=0;i<6;i++)tone(300+Math.random()*250,.15,i*.4,.05)},
  hammer:()=>[0,.5,1,1.5].forEach(a=>tone(900,.12,a,.25,500)),
  bell:()=>[0,.25].forEach(a=>tone(2000,.5,a,.2))
});
const PRICE={};
const pr=(a,v)=>a.forEach(x=>PRICE[x]=v);
pr(FINDS.home,2);pr(FINDS.forest,3);pr(FINDS.field,2);pr(FINDS.cave,4);pr(FINDS.creek.slice(0,4),5);pr(FINDS.sea.slice(0,3),3);
pr(SEA,6);pr(["เนื้อหมูป่า","เนื้อไก่ป่า"],8);pr(["ขนแพะ","ขนห่าน"],4);pr(["แร่เหล็ก","แร่ไมกาวิบวับ"],7);pr(["หินควอตซ์","หินลายทาง"],4);
Object.assign(PRICE,{"รองเท้าแตะหนึ่งข้าง":1,"กล้วยป่า":3,"แก้วทะเล":6,"เกล็ดงู":6,"หนังเสือ":20,"ผลึกเรืองแสง":12,"เหรียญโบราณ":15,
"ไม้เท้าไผ่":10,"หอกหิน":25,"ดาบแร่เหล็ก":70,"เกราะเกล็ดงู":30,"เกราะหนังเสือ":60,"เครื่องรางโบราณ":100,
"กล้วยปิ้ง":6,"ซีฟู้ดย่าง":14,"ผัดผักรวม":8,"แกงปลา":12,"ต้มเห็ด":12,"แกงหน่อไม้":12,"เนื้อย่าง":14,
"พวงมาลัย":12,"โมบายหอย":15,"โคมผลึก":35,"สร้อยแก้วทะเล":25,"ยาชูกำลัง":10,"กระดิ่งลม":8,"เมล็ดผัก":3,"ปุ๋ยคอก":3,"ปุ๋ยหมัก":3,"แปลงผักใหม่":20});
const GEAR=["ไม้เท้าไผ่","หอกหิน","ดาบแร่เหล็ก","เกราะเกล็ดงู","เกราะหนังเสือ","เครื่องรางโบราณ"];
const DECOR=["พวงมาลัย","โมบายหอย","โคมผลึก","สร้อยแก้วทะเล","กระดิ่งลม","ตุ๊กตาหญ้า","กระถางดิน","โหลกรวด"];
const FOODS=["แกงปลา","ต้มเห็ด","แกงหน่อไม้","เนื้อย่าง","กล้วยปิ้ง","ซีฟู้ดย่าง","ผัดผักรวม"];
const MATS=[...FINDS.hill,"เกล็ดงู","หนังเสือ","ขนแพะ","ขนห่าน","ผลึกเรืองแสง","เหรียญโบราณ"];
const FOODMAT=[...FINDS.home,...FINDS.forest,...FINDS.cave,...FINDS.creek.slice(0,4),...FINDS.sea.slice(0,3),...SEA,"เนื้อหมูป่า","เนื้อไก่ป่า","กล้วยป่า","รองเท้าแตะหนึ่งข้าง"];
const SHOPS={
  market:{buys:[...FOODMAT,...FOODS],sells:["เมล็ดผัก","ปุ๋ยคอก","ผักบุ้ง","ใบกะเพรา","หน่อไม้","ปลานิล","ปลาทู","เห็ดขาว","กล้วยป่า"]},
  smith:{buys:[...GEAR,...MATS],sells:["ไม้เท้าไผ่","หอกหิน","ดาบแร่เหล็ก","เกราะเกล็ดงู","แร่เหล็ก"]},
  shop:{buys:[...DECOR,...FINDS.field,...FINDS.sea.slice(0,3),"แก้วทะเล","ผลึกเรืองแสง"],sells:["แปลงผักใหม่","ยาชูกำลัง","กระดิ่งลม","ดอกดาวกระจาย"]}
};
const buyPrice=n=>PRICE[n]*2;
function renderShop(fk){
  const sh=SHOPS[here],box=$("shop");
  if(!sh)return box.replaceChildren();
  if(closed()){box.replaceChildren(mkBtn("ร้านปิดแล้ว เปิดตอนหกโมงเช้า",()=>say("ร้านปิดตอนกลางคืน ตอนนี้ "+timeText()+" ไปพักที่บ้านหรือรอจนเช้า ร้านจะเปิดตอนหกโมง"),"closed"));return}
  const buyL=sh.sells.map(n=>["ซื้อ "+n+" ราคา "+buyPrice(n)+" เหรียญ"+(TOOLS.includes(n)?" มี "+(loot[n]||0):""),()=>{
    if(n==="แปลงผักใหม่"&&plots.length>=4)return say("แปลงผักที่บ้านครบ 4 แปลงแล้ว");
    if(coins<buyPrice(n))return say("เหรียญไม่พอ ต้องใช้ "+buyPrice(n)+" คุณมี "+coins);
    coins-=buyPrice(n);if(n==="แปลงผักใหม่"){plots.push({g:-1,t:false,w:false,f:false});save();return say("ซื้อแปลงผักใหม่แล้ว ตอนนี้ที่บ้านมี "+plots.length+" แปลง เหลือ "+coins+" เหรียญ")}loot[n]=(loot[n]||0)+1;save();[1200,1600].forEach((f,i)=>tone(f,.1,i*.1,.2));
    say("ซื้อ"+n+"แล้ว จ่าย "+buyPrice(n)+" เหรียญ ใส่กระเป๋าแล้ว เหลือ "+coins+" เหรียญ");
  },n]);
  const sellL=Object.entries(loot).filter(([n])=>sh.buys.includes(n)).map(([n,c])=>["ขาย "+n+" มี "+c+" ได้ "+PRICE[n]+" เหรียญ",()=>{
    take(n);if(!loot[n]){if(weapon===n)weapon="";if(armor===n)armor=""}
    coins+=PRICE[n];save();[1600,1200].forEach((f,i)=>tone(f,.1,i*.1,.2));
    say("ขาย"+n+"แล้ว ได้ "+PRICE[n]+" เหรียญ เก็บใส่กระเป๋าแล้ว ตอนนี้มี "+coins+" เหรียญ");
  },n]);
  let btns;
  if(shopMode===null){
    btns=[mkBtn("เมนูซื้อ "+buyL.length+" รายการ",()=>{shopMode="buy";renderShop("back");say("เมนูซื้อของ"+(SHOPS[here].name||P[here].n)+" คุณมี "+coins+" เหรียญ")},"buy"),
          mkBtn("เมนูขาย "+sellL.length+" รายการ",()=>{shopMode="sell";renderShop("back");say(sellL.length?"เมนูขายของ"+(SHOPS[here].name||P[here].n)+" คุณมี "+coins+" เหรียญ":"ตอนนี้คุณไม่มีของที่ร้านนี้รับซื้อ")},"sell")];
    if(here==="smith"){const n=Object.keys(FEE).length;btns.push(mkBtn("เมนูตีอาวุธและเกราะ "+n+" รายการ",()=>{shopMode="forge";renderShop("back");say("เมนูตีอาวุธและเกราะ คุณมี "+coins+" เหรียญ")},"forge"))}
  }else{
    btns=[mkBtn("กลับไปเลือกเมนู",()=>{const m=shopMode;shopMode=null;renderShop(m);say("กลับมาที่เมนูร้าน")},"back")];
    (shopMode==="forge"?Object.keys(FEE).map(n=>[recipeText(n),()=>craft(n),n]):shopMode==="buy"?buyL:sellL).forEach(([t,f,k])=>btns.push(mkBtn(t,()=>{f();renderShop(k)},k)));
  }
  box.replaceChildren(...btns);focusKey(btns,fk);
}
const LOOKS={
  home:["ดูรอบสวน","คุณมองแปลงผักและลานหน้าบ้าน ทุกอย่างเรียบร้อยดี ลองออกไปสำรวจที่อื่นดูนะ"],
  hall:["ดูรอบห้องโถง","ห้องโถงสะอาดเรียบร้อย มีประตูไปยังห้องต่าง ๆ รอบตัว"],
  bedroom:["ดูรอบห้องนอน","เตียงนุ่มรอคุณอยู่ นอนหลับให้สบายนะ"],kitchen:["ดูรอบห้องครัว","เตาอุ่น ๆ พร้อมทำอาหารเมื่อคุณมีวัตถุดิบ"],
  dining:["ดูโต๊ะอาหาร","โต๊ะยาวสะอาดตา ถ้ามีอาหารที่ทำไว้ก็นั่งกินได้เลย"],living:["ดูรอบห้องนั่งเล่น","โซฟานุ่มชวนให้นั่งพัก ของตกแต่งที่คุณแขวนไว้ก็อยู่ที่นี่ และทำของตกแต่งได้ที่แท็บกระทำ"],
  guest:["ดูรอบห้องรับแขก","ชุดรับแขกพร้อมต้อนรับเสมอ"],bath:["ดูรอบห้องน้ำ","น้ำในโอ่งเย็นใส ลองอาบให้สบายตัว"],study:["ดูโต๊ะทำงาน","กองงานรอคุณอยู่ ทำงานแล้วได้เหรียญ แต่อย่าหักโหมนะ"],
  forest:["ค้นกองใบไม้"],field:["คลำหาในพงหญ้า"],creek:["ควานหาใต้น้ำ"],cave:["คลำผนังถ้ำ"],hill:["ค้นหาบนกิ่งไม้"],sea:["เดินเลียบชายหาด"],
  road1:["มองดูข้างทาง","ข้างทางมีทุ่งโล่ง ลมพัดเบา ๆ เดินต่อไปอีกหน่อยนะ"],
  road2:["ชะโงกดูใต้สะพาน","น้ำใต้สะพานใสจนเห็นก้อนกรวด แต่ไม่มีอะไรให้เก็บ"],
  road3:["มองดูข้างทาง","ข้างทางมีป้ายไม้เก่า ๆ ชี้ไปทางเมือง เดินต่อได้เลย"],
  town:["เดินชมลานเมือง","เด็ก ๆ วิ่งเล่นรอบน้ำพุ ผู้คนยิ้มแย้ม ลองแวะตลาดหรือร้านตีเหล็กดูนะ"],
  market:["เดินชมตลาด","แม่ค้าเรียกชวนให้ซื้อของ ลองดูที่เมนูซื้อและเมนูขายด้านล่างได้"],
  smith:["ดูเตาเหล็ก","เตาเหล็กร้อนระอุ ช่างตีเหล็กพยักหน้าให้คุณ ลองดูเมนูซื้อ เมนูขาย และเมนูตีอาวุธได้"],
  shop:["ดูชั้นวางของ","ชั้นวางเต็มไปด้วยขวดยาและของจุกจิก ลองดูเมนูซื้อและเมนูขายได้"],
  dungeon:["ส่องดูรอบห้อง","ผนังหินเย็นเฉียบ มีรอยสลักเก่า ๆ ลองเดินลึกเข้าไปดู"]
};

/* ---------- บ้าน: สวน และห้องต่าง ๆ ---------- */
const IN=["hall","bedroom","kitchen","dining","living","guest","bath","study"];
const GUESTS=["ลุงทอง","ป้าแดง","หมอยาป่า","คุณยายบัว"];
const ROOMS={bedroom:["นอนถึงเช้า","งีบหลับ 2 ชั่วโมง","นอน 8 ชั่วโมง"],kitchen:["ดูอาหารที่ทำได้"],dining:["กินข้าว"],living:["นั่งผ่อนคลาย"],guest:["ต้อนรับแขก","เสิร์ฟอาหารให้แขก"],bath:["อาบน้ำ"],study:[]};
S.sizzle=()=>noise(4000,1.5,.12);
function homeNotes(){
  let s="";
  if(here==="home"){const n=plots.filter(q=>q.g===0).length;if(n)s+="มีผักพร้อมเก็บ "+n+" แปลง "}
  if(here==="hall"&&visitor){s+="มีเสียงเคาะประตู "+visitor+"มาเยี่ยม รออยู่ที่ห้องรับแขก ";later(()=>[0,.3].forEach(a=>tone(250,.1,a,.4,150)),1500)}
  if((IN.includes(here)||here==="home")&&dirt>=4)s+="ตัวคุณเลอะเทอะ ไปอาบน้ำที่ห้องน้ำได้ ";
  return s;
}
function growTick(){plots.forEach(q=>{if(q.g>0&&q.w){q.g--;q.w=false}})}
const desc=q=>q.g<0?(q.t?"ว่าง พรวนดินแล้ว":"ว่าง ยังไม่พรวนดิน"):q.g>0?"กำลังโต อีก "+q.g+" ครั้ง "+(q.w?"รดน้ำแล้ว":"ยังไม่รดน้ำ")+(q.f?" ใส่ปุ๋ยแล้ว":""):"พร้อมเก็บ";
function renderGarden(fk){
  const box=$("garden");if(here!=="home")return box.replaceChildren();
  let btns;
  if(plotSel===null){
    btns=plots.map((q,i)=>mkBtn("แปลงที่ "+(i+1)+" "+desc(q),()=>{plotSel=i;renderGarden("back");say("แปลงที่ "+(i+1)+" "+desc(q))},i));
    btns.push(mkBtn(recipeText("ปุ๋ยหมัก"),()=>{craft("ปุ๋ยหมัก");renderGarden("compost")},"compost"));
  }else{
    const i=plotSel,q=plots[i],n=i+1,A=[];
    const done=(k,msg)=>{save();say(msg);renderGarden(k)};
    A.push(["กลับไปเลือกแปลง",()=>{plotSel=null;renderGarden(i);say("กลับมาเลือกแปลง")},"back"]);
    if(q.g<0&&!q.t)A.push([loot["จอบ"]?"พรวนดินด้วยจอบ":"พรวนดินด้วยมือ",()=>{
      if(!loot["จอบ"]&&(q.hand=(q.hand||0)+1)<3){tone(180,.15,0,.3,90);return say("ดินเริ่มร่วน กดอีก "+(3-q.hand)+" ครั้ง")}
      q.hand=0;q.t=true;dirt++;tone(180,.15,0,.3,90);done("p","พรวนดินแปลงที่ "+n+" แล้ว ดินร่วนซุย พร้อมปลูก")},"t"]);
    if(q.g<0&&q.t)A.push(["ปลูกผัก (ใช้เมล็ด 1)",()=>{
      if(!loot["เมล็ดผัก"])return say("ยังไม่มีเมล็ดผัก ไปซื้อที่ตลาดในเมืองก่อนนะ");
      take("เมล็ดผัก");q.g=3;q.w=false;q.f=false;done("w","หยอดเมล็ดลงดินแล้ว ต่อไปรดน้ำ และใส่ปุ๋ยได้ ผักจะโตเมื่อรดน้ำแล้วเดินทางหรือนอนหลับ")},"p"]);
    if(q.g>0&&!q.w)A.push([loot["ฝักบัวรดน้ำ"]?"รดน้ำด้วยฝักบัว":"วักน้ำรดด้วยมือ",()=>{
      if(!loot["ฝักบัวรดน้ำ"]&&(q.pour=(q.pour||0)+1)<3){noise(2500,.3,.2);return say("ดินเริ่มชุ่ม กดอีก "+(3-q.pour)+" ครั้ง")}
      q.pour=0;q.w=true;noise(2500,.8,.25);done("f","รดน้ำแปลงที่ "+n+" แล้ว ผักจะโตตอนเดินทางอีกครั้งหรือนอนหลับ")},"w"]);
    if(q.g>0&&!q.f)A.push(["ใส่ปุ๋ย (ใช้ปุ๋ย 1)",()=>{
      if(!have("ปุ๋ย"))return say("ยังไม่มีปุ๋ย ซื้อปุ๋ยคอกที่ตลาด หรือทำปุ๋ยหมักจากผักที่เมนูแปลงผัก");
      pay("ปุ๋ย",1);q.f=true;q.g=Math.max(1,q.g-1);done("f","ใส่ปุ๋ยแล้ว ผักโตเร็วขึ้น และจะได้ผักเพิ่มตอนเก็บ")},"f"]);
    if(q.g===0)A.push(["เก็บผัก",()=>{
      const x=Array.from({length:q.f?5:3},()=>gain(FINDS.home));q.g=-1;q.t=false;q.w=false;q.f=false;
      done("back","เก็บผักจากแปลงที่ "+n+" ได้ "+x.join(" ")+" ดินแปลงนี้ต้องพรวนใหม่ก่อนปลูกรอบหน้า")},"h"]);
    A.push(["ดูสถานะแปลง",()=>say("แปลงที่ "+n+" "+desc(q)),"s"]);
    btns=A.map(([t,f,k])=>mkBtn(t,f,k));
  }
  box.replaceChildren(...btns);focusKey(btns,fk);
}
function roomAct(i){
  stopAll();const ok=(f=[523,659,784])=>f.forEach((x,k)=>tone(x,.3,k*.15,.15));
  if(here==="bedroom"){let n=480;if(i===1){n=(360-gmin%1440+1440)%1440;if(n>720)return say("ตอนนี้ยังเป็นเวลากลางวัน ถ้านอนถึงเช้าจะนานเกินไป ลองงีบ 2 ชั่วโมง หรือนอน 8 ชั่วโมงแทน");if(n<10)return say("เช้าแล้ว ตื่นเต็มตา ไม่ง่วงแล้ว")}else if(i===2)n=120;growTick();sleepRun(n);save();[523,440,392].forEach((f,k)=>tone(f,.8,k*.6,.1));
    return say((i===2?"คุณงีบหลับสบาย ผ่านไป 2 ชั่วโมง ":"คุณนอนหลับสบาย นอนไป "+Math.round(n/60)+" ชั่วโมง ")+"ตื่นมาพลังฟื้น หายเหนื่อย หิวและกระหายขึ้นนิดหน่อย ตอนนี้ "+timeText()+""+(plots.some(q=>q.g===0)?" ผักบางแปลงโตพร้อมเก็บแล้ว":plots.some(q=>q.g>0)?" ผักที่รดน้ำไว้โตขึ้นนิดหน่อย":""))}
  if(here==="kitchen"){S.sizzle();const can=Object.keys(RECIPES).filter(n=>FOODS.includes(n)&&Object.entries(RECIPES[n]).every(([c,m])=>have(c)>=m));
    return say(can.length?"ตอนนี้ทำได้ "+can.join(" ")+" กดปุ่มของอาหารด้านล่างเพื่อทำได้เลย":"ยังทำอาหารอะไรไม่ได้ ลองเก็บผัก ปลา เห็ด หรือเนื้อมาก่อน")}
  if(here==="dining"){const f=FOODS.find(x=>loot[x]);if(!f)return say("ยังไม่มีอาหารที่ทำไว้ ไปทำที่ห้องครัวก่อนนะ");
    take(f);adj({hp:100,tired:-100});ate();buff+=5;save();ok();return say("คุณนั่งกิน"+f+"ที่โต๊ะอาหารอย่างเอร็ดอร่อย พลังเต็ม กิจกรรมเก็บของ "+buff+" ครั้งต่อไป กดครั้งเดียวได้เลย")}
  if(here==="living"){adj({tired:-100,hp:15,energy:30,weary:-30});[587,659,880,784,659].forEach((f,k)=>tone(f,.45,k*.45,.1));save();
    const d=Object.keys(deco);return say("คุณนั่งพักบนโซฟานุ่ม ๆ หายเหนื่อย"+(d.length?" มี"+d.join(" ")+"แกว่งไกวเบา ๆ ให้ฟัง":" ลองซื้อของตกแต่งมาแขวนไว้ที่นี่สิ"))}
  if(here==="bath"){dirt=0;adj({hp:20,weary:-100});S.water();save();return say("คุณอาบน้ำเย็นสบาย ตัวสะอาดสดชื่น")}
  if(here==="study"){if(tired>=90)return say("คุณเหนื่อยเกินไปแล้ว ไปพักที่ห้องนั่งเล่น หรือนอนก่อนนะ");
    tired++;const pay=4+Math.random()*5|0;coins+=pay;save();[0,.12,.24].forEach(a=>tone(1800,.05,a,.15));
    return say("คุณนั่งทำงานที่โต๊ะ ได้ค่าจ้าง "+pay+" เหรียญ ใส่กระเป๋าแล้ว มีทั้งหมด "+coins+(tired>=90?" เริ่มเหนื่อยแล้ว พักสักหน่อยนะ":""))}
  if(here==="guest"){
    if(!visitor)return say("ตอนนี้ยังไม่มีแขกมาเยี่ยม ลองออกไปเดินเล่นแล้วกลับมาใหม่");
    if(dirt>=3)return say("ตัวคุณเลอะเทอะเกินไป ไปอาบน้ำที่ห้องน้ำก่อนนะ");
    const n=Object.keys(deco).length,who=visitor;let pay,extra="";
    if(i===2){const f=FOODS.find(x=>loot[x]);if(!f)return say("ไม่มีอาหารให้เสิร์ฟ ไปทำที่ห้องครัวก่อนนะ");take(f);pay=12+n*4;const g=FINDS.home[Math.random()*4|0];loot[g]=(loot[g]||0)+2;extra=" และให้"+g+" 2 ชิ้นเป็นของฝาก"}
    else pay=4+n*3;
    coins+=pay;visitor=null;save();ok();
    return say("คุณต้อนรับ"+who+"อย่างอบอุ่น"+(i===2?" เสิร์ฟอาหารให้ด้วย":"")+" "+who+"ให้เหรียญ "+pay+" เหรียญใส่กระเป๋า"+extra+(n?" ห้องที่ตกแต่งไว้สวยทำให้แขกประทับใจ":""));
  }
}

/* ---------- ห้องทำงาน ---------- */
let orders=[],studyMode=null;
const ORD=["พวงมาลัย","โมบายหอย","ผัดผักรวม","แกงปลา","กล้วยปิ้ง","ไม้เท้าไผ่","เนื้อย่าง","ต้มเห็ด","หอกหิน","โคมผลึก","ปุ๋ยหมัก"];
const pick=a=>a[Math.random()*a.length|0];
function newOrder(){const item=pick(ORD),n=Math.random()<.4?2:1;return{c:pick(GUESTS),item,n,reward:Math.round(PRICE[item]*n*2.2)}}
function fillOrders(){while(orders.length<3)orders.push(newOrder())}
const JOBS=[
  {n:"เขียนจดหมายให้ชาวบ้าน",lo:5,hi:7,msg:"คุณเขียนจดหมายถึงญาติของชาวบ้านจนเสร็จ"},
  {n:"ทำบัญชีให้ร้านค้า",lo:6,hi:9,msg:"คุณรวมตัวเลขในสมุดบัญชีจนลงตัว"},
  {n:"ถักตะกร้าไม้ไผ่ (ใช้หน่อไม้ 1)",lo:10,hi:14,cat:"หน่อไม้",msg:"คุณจักตอกไม้ไผ่ถักเป็นตะกร้าใบสวย"}
];
function work(j){
  if(weak())return say(weak());
  if(tired>=90)return say("คุณเหนื่อยเกินไปแล้ว ไปพักที่ห้องนั่งเล่น กินข้าว หรือนอนก่อนนะ");
  if(j.cat&&!have(j.cat))return say("งานนี้ต้องใช้หน่อไม้ 1 ชิ้น คุณยังไม่มี");
  if(j.cat)pay(j.cat,1);
  tired+=30;adj({energy:-10,food:-5,sleepy:5});const p=j.lo+Math.random()*(j.hi-j.lo+1)|0;coins+=p;save();[0,.12,.24].forEach(a=>tone(1800,.05,a,.15));
  say(j.msg+" ได้ค่าจ้าง "+p+" เหรียญ ใส่กระเป๋าแล้ว มีทั้งหมด "+coins+" เหรียญ"+(tired>=90?" เริ่มเหนื่อยแล้ว พักสักหน่อยนะ":""));
}
function deliver(i){
  const o=orders[i],have_=loot[o.item]||0;
  if(have_<o.n)return say("ยังส่งไม่ได้ "+o.c+"สั่ง"+o.item+" "+o.n+" ชิ้น คุณมี "+have_+" ชิ้น");
  for(let k=0;k<o.n;k++)take(o.item);
  if(!loot[o.item]){if(weapon===o.item)weapon="";if(armor===o.item)armor=""}
  coins+=o.reward;orders[i]=newOrder();save();[523,659,784].forEach((f,k)=>tone(f,.3,k*.15,.15));
  say("คุณส่ง"+o.item+"ให้"+o.c+" ได้ค่าตอบแทน "+o.reward+" เหรียญ ใส่กระเป๋าแล้ว มีทั้งหมด "+coins+" เหรียญ มีออเดอร์ใหม่เข้ามาแล้ว");
}
function questList(){
  const L=[];
  const gq=quest===0?["ยังไม่ได้เจอคุณยาย","ไปที่ลำธารแล้วกดคุยกับคุณยายบัว"]:quest===1?["ตามหาหวีไม้","คุณยายบอกว่าอยู่ในที่เย็น ๆ ที่มีน้ำหยด ลองกดสำรวจที่ถ้ำ"]:quest===2?["ได้หวีไม้แล้ว","เอาไปคืนคุณยายที่ลำธาร"]:!flags.lamp?["คืนหวีแล้ว","คุยกับคุณยายอีกครั้งเพื่อรับตะเกียง"]:["สำเร็จแล้ว",""];
  L.push(["คุณยายบัว ที่ลำธาร",...gq]);
  Object.keys(NPC).forEach(k=>{const q=NPC[k],s=npcq[k]||0;
    L.push([q.n+" ที่"+P[k].n,s===0?"ยังไม่ได้คุยด้วย":s===1?"ต้องการ "+q.need.map(([x,n])=>x+" "+n+" คุณมี "+(CAT[x]?have(x):(loot[x]||0))).join(" "):"สำเร็จแล้ว",s===0?"ไปที่"+P[k].n+"แล้วกดคุย":s===1?"เตรียมให้ครบแล้วไปส่งที่"+P[k].n:""])});
  L.push(["แผนที่และวิหารโบราณ",flags.crown?"สำเร็จแล้ว ได้มงกุฎโบราณ":"แผนที่ "+flags.map+" จาก 3 ชิ้น "+(flags.lamp?"มีตะเกียงแล้ว":"ยังไม่มีตะเกียง"),flags.crown?"":flags.map>=3&&flags.lamp?"เปิดประตูวิหารบนยอดเขาได้แล้ว สู้ยักษ์หินที่ชั้น 3":"รวบรวมแผนที่จากลุงทอง ป้าแดง หมอยาป่า และขอตะเกียงจากคุณยายบัว"]);
  L.push(["ของที่ระลึก",bag.length+" จาก "+TOTAL+" ชิ้น",bag.length<TOTAL?"กดสำรวจตามสถานที่ต่าง ๆ":quest===3?"กลับไปหน้าบ้านเพื่อจบการผจญภัย":"อย่าลืมช่วยคุณยายที่ลำธารด้วย"]);
  return L;
}
function renderStudy(fk){
  const box=$("study");if(here!=="study")return box.replaceChildren();
  let btns;
  if(studyMode===null){
    btns=[mkBtn("งานประจำ เหนื่อย "+tired+" จาก 100",()=>{studyMode="job";renderStudy("back");say("งานประจำ เลือกงานที่อยากทำ เหนื่อย "+tired+" จาก 100")},"job"),
      mkBtn("งานสั่งทำ "+orders.length+" รายการ",()=>{studyMode="order";renderStudy("back");say("งานสั่งทำ ส่งของที่ชาวบ้านสั่งเพื่อรับค่าตอบแทนสูงกว่าขายเอง")},"order"),
      mkBtn("สมุดภารกิจ",()=>{studyMode="board";renderStudy("back");say("สมุดภารกิจ เลือกดูทีละเรื่อง")},"board")];
  }else{
    btns=[mkBtn("กลับไปเลือกเมนู",()=>{const m=studyMode;studyMode=null;renderStudy(m);say("กลับมาที่เมนูห้องทำงาน")},"back")];
    if(studyMode==="job")JOBS.forEach((j,i)=>btns.push(mkBtn(j.n+" ได้ "+j.lo+" ถึง "+j.hi+" เหรียญ",()=>{work(j);renderStudy(i)},i)));
    if(studyMode==="order")orders.forEach((o,i)=>btns.push(mkBtn(o.c+"สั่ง"+o.item+" "+o.n+" ชิ้น ค่าตอบแทน "+o.reward+" เหรียญ "+((loot[o.item]||0)>=o.n?"ส่งได้":"ยังขาด"),()=>{deliver(i);renderStudy("o"+i)},"o"+i)));
    if(studyMode==="board")questList().forEach(([t,s,hint],i)=>btns.push(mkBtn(t+" "+s,()=>say(t+" "+s+" "+hint),i)));
  }
  box.replaceChildren(...btns);focusKey(btns,fk);
}

/* ---------- ทางไปเมือง และงานรับจ้างในลานเมือง ---------- */
const FISH=["creek","road2"];
FINDS.road2=FINDS.creek;
FOES.road3=[["โจรกระจอก",14,"เหรียญโบราณ",[1,3]],["โจรหนวดเฟิ้ม",18,"แร่เหล็ก",[2,3]]];
SHOPS.road1={name:"พ่อค้าเร่",buys:[...FOODMAT,...FINDS.field,...FINDS.sea.slice(0,3)],sells:["ยาชูกำลัง","เมล็ดผัก","ปุ๋ยคอก","ใบกะเพรา","ถุงนอน"]};
function townJob(i){
  if(weak())return say(weak());
  if(tired>=90)return say("คุณเหนื่อยเกินไปแล้ว กลับไปพักที่บ้านหรือกินอะไรสักหน่อยนะ");
  tired+=30;adj({energy:-10,food:-5,sleepy:5});let p,t,extra="";
  if(i===1){p=5+Math.random()*4|0;[0,.35,.7].forEach(a=>tone(120,.15,a,.4,80));t="คุณช่วยแบกกระสอบจากเกวียนเข้าร้านจนหมด"}
  else if(i===2){p=4+Math.random()*4|0;noise(3000,.5,.2);t="คุณเดินแจกใบปลิวให้ผู้คนในลาน";
    if(Math.random()<.3){loot["เมล็ดผัก"]=(loot["เมล็ดผัก"]||0)+1;extra=" เจ้าของร้านให้เมล็ดผักหนึ่งห่อเป็นของขวัญ"}}
  else{p=2+Math.random()*13|0;[523,659,784,659,523].forEach((f,k)=>tone(f,.3,k*.3,.15));t="คุณร้องเพลงกลางลาน "+(p>9?"ผู้คนปรบมือกันยกใหญ่":p>5?"มีคนหยุดฟังและโยนเหรียญให้":"มีคนโยนเหรียญให้ไม่กี่คน แต่ก็สนุกดี")}
  coins+=p;save();
  say(t+" ได้ "+p+" เหรียญ ใส่กระเป๋าแล้ว มีทั้งหมด "+coins+extra+(tired>=90?" เริ่มเหนื่อยแล้ว":""));
}

/* ---------- เวลาเดินระหว่างสถานที่ ---------- */
let speed=1,walking=false,walkTimer;
const ROADS=["road1","road2","road3"],TOWN=["town","market","smith","shop"];
function travelTime(a,b){
  const ia=IN.includes(a),ib=IN.includes(b);
  if(ia&&ib)return 1.5;if(ia||ib)return 2;
  if(a==="dungeon"||b==="dungeon")return 4;
  if(ROADS.includes(a)||ROADS.includes(b))return 6;
  if(TOWN.includes(a)&&TOWN.includes(b))return 2.5;
  return 4;
}
function go2(k){
  if(walking)return;
  const secs=travelTime(here,k)*speed*(st.weary>=80?1.3:1);
  if(secs<.5){here=k;arrive("",true);return}
  walking=true;paths().forEach(b=>b.disabled=true);stopAll();
  say("กำลังเดินไป"+P[k].n+" ใช้เวลาประมาณ "+Math.round(secs)+" วินาที");
  for(let t=2;t<secs*2;t++)tone(t%2?150:130,.12,t*.5,.22,90);
  walkTimer=setTimeout(()=>{walking=false;here=k;arrive("",true)},secs*1000);
}
const SPEEDS=[[1,"ปกติ"],[.4,"เร็ว"],[0,"ข้ามการเดิน"]];
function updateSpeed(){$("speed").textContent="ความเร็วการเดิน: "+(SPEEDS.find(s=>s[0]===speed)||SPEEDS[0])[1]}
$("speed").onclick=()=>{
  stopAll();const i=SPEEDS.findIndex(s=>s[0]===speed);speed=SPEEDS[(i+1)%SPEEDS.length][0];save();updateSpeed();
  say("ความเร็วการเดิน "+SPEEDS.find(s=>s[0]===speed)[1]+(speed===1?" ทางไปเมืองรวมประมาณ 24 วินาที":speed?" เดินเร็วขึ้นกว่าครึ่ง":" ไปถึงทันที"));
};

/* ---------- อุปกรณ์ และของจากพื้น ---------- */
var bottle=0;const SIPS=10,SIPW=10;
const HANG=["โมบายหอย","โคมผลึก","กระดิ่งลม","ตุ๊กตาหญ้า","กระถางดิน","โหลกรวด"];
const TOOLTIP={"ขวาน":"มีขวาน ตัดต้นไม้ได้ที่ป่าไผ่ ทุ่งหญ้า ยอดเขา ทางลูกรัง และหน้าบ้าน ใช้ที่ปุ่มตัดต้นไม้เมื่อเดินไปถึงต้นไม้แล้ว","ฝักบัวรดน้ำ":"ฝักบัวรดน้ำแปลงผักเสร็จในครั้งเดียว ใช้ที่แปลงผักหน้าบ้าน","จอบ":"จอบช่วยพรวนดินเสร็จในครั้งเดียว ใช้ที่แปลงผักหน้าบ้าน","คันเบ็ด":"มีคันเบ็ดแล้ว ปลาติดเร็วขึ้น และได้ปลาครั้งละ 2","กระบอกน้ำ":"","พลั่ว":"มีพลั่ว ขุดดินและเก็บกรวดได้โดยไม่เสียพลัง","เคียว":"มีเคียว เกี่ยวหญ้าได้โดยไม่เสียพลัง","ถุงนอน":"ถุงนอน กดใช้ตอนอยู่ข้างนอกบ้านเพื่อนอนพัก"};
const TOOLS=Object.keys(TOOLTIP);
Object.assign(PRICE,{"ฝักบัวรดน้ำ":6,"จอบ":6,"คันเบ็ด":8,"กระบอกน้ำ":4,"ขวาน":14,"มีด":12,"กระบองไม้":14,"โล่ไม้":18,"พวงใบไม้":9,"ตุ๊กตาไม้":12,"พลั่ว":6,"เคียว":5,"ถุงนอน":12,"ตุ๊กตาหญ้า":8,"กระถางดิน":10,"โหลกรวด":8});
["market","shop","road1"].forEach(k=>{if(k!=="road1")SHOPS[k].sells.push(...TOOLS);SHOPS[k].buys.push("ตุ๊กตาหญ้า","กระถางดิน","โหลกรวด")});
const biteWait=()=>loot["คันเบ็ด"]?2000+Math.random()*2000:5000+Math.random()*4000;
function fishCatch(list){const a=gain(list);return loot["คันเบ็ด"]?a+" และ"+gain(list):a}
// [ชื่อปุ่ม, อุปกรณ์ที่ได้ 2 เท่า, สถานที่, เสียง]
const GROUND={
  "หญ้า":["เก็บหญ้า","เคียว",["home","field","forest","hill","road1"],()=>noise(5000,.3,.2)],
  "น้ำ":["ตักน้ำ","กระบอกน้ำ",["creek","sea","road2"],()=>noise(1800,.6,.2)],
  "ดิน":["ขุดดิน","พลั่ว",["home","forest","field","road1","cave"],()=>tone(180,.15,0,.3,90)],
  "กรวด":["เก็บกรวด","พลั่ว",["creek","hill","sea","road1","road2","road3","cave"],()=>noise(2500,.3,.3)]
};
var gp={},gpPlace="";
const rnd=(a,b)=>a+Math.floor(Math.random()*(b-a+1));
function renderGround(fk){
  if(gpPlace!==here){gp={};gpPlace=here}
  if(tPlace!==here){tPlace=here;tTarget=null;atTree=false}
  const btns=Object.entries(GROUND).filter(([,v])=>v[4]?atTree:v[2].includes(here)).map(([x,[label,tool,,play]])=>mkBtn(label,()=>{
    const has=!!(tool&&loot[tool]);
    if(!gp[x])gp[x]={left:has?rnd(1,3):rnd(7,10)};
    const g=gp[x];g.left--;play();
    if(g.left>0){return say((has?"ใช้"+tool:"ใช้มือเปล่า")+" "+label+" กดอีก "+g.left+" ครั้ง")}
    delete gp[x];
    loot[x]=(loot[x]||0)+1;if(!has)adj({energy:-1});save();
    say("ได้"+x+" 1 ตอนนี้มี"+x+" "+loot[x]);renderGround(x);
  },x));
  if(GROUND["น้ำ"][2].includes(here))btns.push(mkBtn("เติมน้ำใส่กระบอก",()=>{
    if(!loot["กระบอกน้ำ"])return say("ยังไม่มีกระบอกน้ำ ซื้อได้ที่ร้านค้า");
    bottle=SIPS*loot["กระบอกน้ำ"];GROUND["น้ำ"][3]();save();say("เติมน้ำเต็มกระบอกแล้ว ดื่มได้ "+bottle+" อึก กดใช้กระบอกน้ำที่แท็บกระเป๋า");
  },"fill"));
  btns.push(...extraGround());
  $("ground").hidden=!btns.length;$("ground").replaceChildren(...btns);focusKey(btns,fk);renderTrees();
}

/* ---------- ต้นไม้ ตัดไม้ มีด ---------- */
var cut={},tTarget=null,atTree=false,tPlace="";
const TREEN={home:2,forest:6,field:2,hill:2,road1:3,creek:2};
Object.assign(WEAPONS,{"มีด":1});GEAR.push("มีด");
GROUND["ใบไม้"]=["เก็บใบไม้","เคียว",[],()=>noise(4500,.3,.2),true];
GROUND["กิ่งไม้"]=["หักกิ่งไม้","มีด",[],()=>tone(260,.1,0,.3,140),true];
SHOPS.smith.sells.push("ขวาน","มีด");SHOPS.smith.buys.push("กระบองไม้","โล่ไม้","มีด");
SHOPS.market.sells.push("มีด");
Object.assign(WEAPONS,{"กระบองไม้":2});Object.assign(ARMORS,{"โล่ไม้":1});GEAR.push("กระบองไม้","โล่ไม้");
DECOR.push("พวงใบไม้","ตุ๊กตาไม้");HANG.push("พวงใบไม้","ตุ๊กตาไม้");SHOPS.shop.buys.push("พวงใบไม้","ตุ๊กตาไม้");
const sideName=v=>v<0?"ด้านซ้าย":v>0?"ด้านขวา":"ข้างหน้า";
const treesLeft=()=>Math.max(0,(TREEN[here]||0)-(cut[here]||0));
function regrow(){for(const k in cut){if(cut[k]>0&&Math.random()<.15)cut[k]--;if(cut[k]<=0)delete cut[k]}}
function treeLook(){
  const n=treesLeft();
  if(!n)return say("ที่นี่ไม่มีต้นไม้เหลือให้ตัดแล้ว รอสักพักต้นใหม่จะค่อย ๆ โตขึ้น");
  tTarget={side:[-1,0,1][Math.random()*3|0],dist:4+Math.random()*5|0};
  say("ที่นี่มีต้นไม้ "+n+" ต้น ต้นที่ใกล้ที่สุดอยู่"+sideName(tTarget.side)+" ห่างไปประมาณ "+tTarget.dist+" ก้าว กดเดินไปหาต้นไม้ได้เลย");
  later(()=>ping(660,tTarget.side*.8),1200);renderGround();
}
function treeWalk(){
  const t=tTarget;if(!t)return;
  const n=Math.min(2,t.dist);t.dist-=n;[0,.25].slice(0,n).forEach(a=>tone(110,.08,a,.3,70));
  if(t.dist>0){say("เดินต่อไปอีก ต้นไม้อยู่"+sideName(t.side)+" เหลืออีก "+t.dist+" ก้าว");later(()=>ping(660,t.side*.8*Math.min(1,t.dist/4)),900);renderTrees();return}
  tTarget=null;atTree=true;
  say("ถึงต้นไม้แล้ว เปลือกไม้หยาบใต้ฝ่ามือ ใบไม้ไหวอยู่เหนือหัว เก็บใบไม้หรือหักกิ่งไม้ได้เลย"+(loot["ขวาน"]?" หรือตัดต้นไม้เอาท่อนไม้":" ถ้าอยากได้ท่อนไม้ต้องมีขวาน ซื้อได้ที่ร้านตีเหล็กหรือตลาดในเมือง"));
  renderGround();
}
function treeChop(){
  if(!loot["ขวาน"])return say("ต้องมีขวานถึงจะตัดต้นไม้ได้ ซื้อขวานได้ที่ร้านตีเหล็กหรือตลาดในเมือง");
  if(weak())return say(weak());
  if(!gp.tree)gp.tree={left:3+Math.random()*3|0};
  const g=gp.tree;g.left--;adj({energy:-2});tone(150,.12,0,.4,70);noise(900,.15,.3);
  if(g.left>0){save();return say("ฟันขวานลงไป ฉึก เหลืออีก "+g.left+" ครั้งต้นไม้จะล้ม")}
  delete gp.tree;
  const r=(a,b)=>a+Math.floor(Math.random()*(b-a+1)),lg=r(2,3),br=r(1,3),lf=r(2,4);
  loot["ท่อนไม้"]=(loot["ท่อนไม้"]||0)+lg;loot["กิ่งไม้"]=(loot["กิ่งไม้"]||0)+br;loot["ใบไม้"]=(loot["ใบไม้"]||0)+lf;
  cut[here]=(cut[here]||0)+1;atTree=false;tTarget=null;dirt++;save();
  [0,.15,.3].forEach(a=>tone(90-a*100,.3,a,.4,40));noise(700,.8,.35);
  say("ครืน ต้นไม้ล้มลงแล้ว คุณได้ท่อนไม้ "+lg+" กิ่งไม้ "+br+" ใบไม้ "+lf+" เก็บใส่กระเป๋าแล้ว ที่นี่เหลือต้นไม้อีก "+treesLeft()+" ต้น");
  renderGround();
}
function renderTrees(){
  const box=$("trees"),ak=box.contains(document.activeElement)?document.activeElement.key:undefined,L=[];
  if(TREEN[here]){
    if(atTree){L.push(["ตัดต้นไม้"+(loot["ขวาน"]?"":" ต้องมีขวาน"),treeChop,"chop"],["เดินออกจากต้นไม้",()=>{atTree=false;tTarget=null;say("คุณเดินกลับออกมา");renderGround()},"leave"])}
    else if(tTarget){L.push(["เดินไปหาต้นไม้ เหลือ "+tTarget.dist+" ก้าว",treeWalk,"walk"],["ฟังทิศทางต้นไม้อีกครั้ง",()=>{say("ต้นไม้อยู่"+sideName(tTarget.side)+" เหลืออีก "+tTarget.dist+" ก้าว");later(()=>ping(660,tTarget.side*.8),1000)},"again"])}
    else L.push(["มองหาต้นไม้",treeLook,"look"]);
  }
  const btns=L.map(([t,f,k])=>mkBtn(t,f,k));
  box.hidden=!btns.length;box.replaceChildren(...btns);
  if(ak!==undefined&&btns.length)focusKey(btns,ak);
}

/* ---------- เวลา วันที่ กลางวันกลางคืน (ปรับความยาววันได้ที่ตัวเลือก) ---------- */
var gmin=480,clockTimer;
const MONTHS=["มกราคม","กุมภาพันธ์","มีนาคม","เมษายน","พฤษภาคม","มิถุนายน","กรกฎาคม","สิงหาคม","กันยายน","ตุลาคม","พฤศจิกายน","ธันวาคม"];
function isNight(){const h=Math.floor(gmin/60)%24;return h<6||h>=18}
function timeText(){
  const d=new Date(Date.UTC(2027,0,1)+gmin*60000),two=n=>String(n).padStart(2,"0");
  return "วันที่ "+d.getUTCDate()+" "+MONTHS[d.getUTCMonth()]+" พ.ศ. "+(d.getUTCFullYear()+543)+" เวลา "+two(d.getUTCHours())+":"+two(d.getUTCMinutes())+" น. "+(isNight()?"กลางคืน":"กลางวัน");
}
function renderClock(){
  $("clock").textContent=timeText();
  document.documentElement.style.setProperty("--bg",isNight()?"#0d1530":"#1f3a2a");
}
$("clock").onclick=()=>{stopAll();say(timeText())};

/* ---------- ชีวิตจริง: สถานะเปลี่ยนตามเวลา และความตาย ---------- */
var dead=false;
function danger(){
  const a=[];
  if(st.food<=0)a.push("หิวจนเสียเลือดอยู่ รีบกินอะไรก่อน");else if(st.food<=10)a.push("หิวจัด ใกล้เสียเลือด");
  if(st.water<=0)a.push("กระหายจนเสียเลือดอยู่ รีบดื่มน้ำ");else if(st.water<=10)a.push("กระหายจัด ใกล้เสียเลือด");
  if(st.energy<=0)a.push("หมดพลังจนเสียเลือดอยู่ กินอาหารหรือพัก");else if(st.energy<=10)a.push("พลังใกล้หมด");
  if(st.sleepy>=100)a.push("ง่วงจนเสียเลือดอยู่ รีบนอน");else if(st.sleepy>=90)a.push("ง่วงจัด ใกล้หลับสนิท");
  if(st.weary>=100)a.push("ล้าจนเสียเลือดอยู่ รีบพัก");else if(st.weary>=90)a.push("ล้าจัด ขาจะไม่ไหว");
  if(tired>=95)a.push("เหนื่อยเกินไป ทำงานไม่ได้ไปพักก่อน");
  if(hp<=30)a.push("เลือดเหลือ "+hp);
  return a.join(" ");
}
function deathCause(){
  if(hp>0)return "";
  return st.food<=0?"อดอาหารจนหมดแรง":st.water<=0?"ขาดน้ำ":st.energy<=0?"หมดพลัง":st.sleepy>=100?"อดนอนจนหมดสติ":st.weary>=100?"ล้าจนร่างกายทนไม่ไหว":"เลือดหมด";
}
function die(cause){
  if(dead)return;dead=true;stopAll();clearTimeout(walkTimer);clearTimeout(fishTimer);walking=false;fight=null;clearInterval(regenTimer);clearInterval(clockTimer);
  [0,1,2,3,4].forEach(i=>$("p"+i).hidden=true);$("tabs").hidden=true;$("revive").hidden=false;
  [440,370,300,220].forEach((f,i)=>tone(f,.6,i*.5,.2));
  say("คุณตายแล้ว เพราะ"+cause+" "+timeText()+" การผจญภัยจบลง กดปุ่มเพื่อฟื้นขึ้นมาที่ห้องนอน ของและเหรียญยังอยู่ครบ");
  $("revive").focus();
}

/* ---------- สถานะขยับทีละ 1% ทุกนาทีในเกม ---------- */
var pend={};
const getS=k=>k==="hp"?hp:k==="tired"?tired:st[k];
function setS(k,v){
  const hi=k==="hp"?MAXHP:100;
  const c=Math.max(k==="hp"?-99:0,Math.min(hi,v));
  if(c!==v)pend[k]=0;
  if(k==="hp")hp=c;else if(k==="tired")tired=c;else st[k]=c;
}
function bump(k,d){setS(k,getS(k)+d)}
function pendStep(){for(const k in pend){const v=pend[k];if(!v)continue;const d=v>0?1:-1;pend[k]-=d;bump(k,d)}}
function decay(sl){
  const m=gmin;
  if(sl){
    if(m%40===0)bump("food",-1);if(m%24===0)bump("water",-1);if(m%8===0)bump("energy",1);
    if(m%(sl===2?10:5)===0){bump("sleepy",-1);bump("weary",-1);bump("tired",-1)}
    if(m%12===0)bump("hp",1);return;
  }
  if(m%20===0)bump("food",-1);if(m%12===0)bump("water",-1);if(m%30===0){bump("energy",-1);bump("weary",-1)}
  if(m%15===0)bump("sleepy",1);if(m%12===0)bump("tired",-1);
  if(m%30===0&&st.food>30&&st.water>30)bump("hp",1);
}
const WALKMIN=10,STARVE_MIN=6;
// ตัวชี้วัดที่หมดแล้ว (หิว/กระหาย/หมดพลัง/ง่วง/ล้า) จะกัดเลือดช้า ๆ ทีละ 1 ต่อตัวชี้วัด ทุก STARVE_MIN นาทีในเกม ตายเมื่อเลือดหมดเท่านั้น
function starve(floor){
  if(gmin%STARVE_MIN)return;
  const n=(st.food<=0)+(st.water<=0)+(st.energy<=0)+(st.sleepy>=100)+(st.weary>=100);
  const d=Math.min(n,hp-floor);
  if(d>0)bump("hp",-d);
}
function step(){gmin++;pendStep();decay(false);starve(0)}
function sleepRun(n=480,light=false){for(let i=0;i<n;i++){gmin++;pendStep();decay(light?2:true);starve(1)}acc=0;renderClock()}
// ถุงนอน: นอนข้างนอกบ้านได้ ฟื้นความง่วง/ล้าได้ครึ่งหนึ่งของเตียง ในที่รกร้างมีโอกาส 25% ถูกปลุกก่อนเวลา (นอนได้แค่ 4 ชั่วโมง)
const WILD=["forest","cave","hill","creek","road1","road2","road3"];
function sleepBag(){
  if(walking)return;
  if(fight)return say("กำลังต่อสู้อยู่ นอนไม่ได้");
  if(IN.includes(here))return say("คุณอยู่ในบ้านแล้ว ไปนอนที่เตียงในห้องนอนจะสบายกว่า ถุงนอนไว้ใช้นอนข้างนอกบ้าน");
  if(here==="dungeon")return say("พื้นวิหารเย็นเฉียบและอันตราย นอนตรงนี้ไม่ได้ ออกไปข้างนอกก่อนนะ");
  const f=lit(),woken=WILD.includes(here)&&Math.random()<(f?.04:.25),n=woken?240:480;
  growTick();sleepRun(n,true);dirt++;save();renderShop();
  [523,440,392].forEach((f,k)=>tone(f,.8,k*.6,.1));
  if(woken)later(()=>[0,.4].forEach(a=>tone(200,.3,a,.3,120)),2500);
  say("คุณกางถุงนอนที่"+P[here].n+(f?" ข้างกองไฟ":"")+" แล้วหลับไป"+(woken?" แต่มีเสียงดังรบกวนจนต้องตื่นก่อนเวลา นอนไปได้แค่ 4 ชั่วโมง":" 8 ชั่วโมง")+" ตื่นมาหายง่วงและหายล้าไปบ้างแต่ไม่เท่านอนบนเตียง ตัวเลอะนิดหน่อย ตอนนี้ "+timeText()+(needs()?" "+needs():""));
}
// 1 นาทีในเกม = dayLen วินาทีจริง (ค่าเริ่มต้น 2.5 วินาที: 1 วัน = 60 นาที กลางวัน 30 นาที กลางคืน 30 นาที)
// ผลของการกิน/อาบน้ำ ฯลฯ (pend) ยังค่อย ๆ เข้าทุก 1 วินาทีจริงเหมือนเดิม
var dayLen=2.5,acc=0;
const DAYLENS=[[2.5,"ยาว"],[4,"ยาวมาก"],[1,"สั้นแบบเดิม"]];
const dayName=()=>(DAYLENS.find(x=>x[0]===dayLen)||DAYLENS[0])[1];
function updateDayLen(){$("daylen").textContent="ความยาววัน: "+dayName()}
$("daylen").onclick=()=>{
  stopAll();const i=DAYLENS.findIndex(x=>x[0]===dayLen);dayLen=DAYLENS[(i+1)%DAYLENS.length][0];acc=0;save();updateDayLen();
  say("ความยาววัน "+dayName()+" หนึ่งวันในเกมยาวประมาณ "+Math.round(24*dayLen)+" นาที กลางวันประมาณ "+Math.round(12*dayLen)+" นาที กลางคืนประมาณ "+Math.round(12*dayLen)+" นาที");
};
function tick(){
  if(document.hidden||dead||fight)return;
  pendStep();
  if(++acc>=dayLen){
    acc-=dayLen;
    const was=isNight();gmin++;decay(false);starve(0);renderClock();
    const crit=st.food<=0||st.water<=0||st.energy<=0||st.sleepy>=100||st.weary>=100;
    if(gmin%(crit?20:60)===0){const w=danger();if(w){say("อันตราย "+w);[0,.3,.6].forEach(a=>tone(300,.25,a,.3))}}
    if(!deathCause()&&was!==isNight()){isNight()?S.cricket():S.bird();renderShop();if(SHUT.includes(here))say(isNight()?"ตอนนี้ค่ำแล้ว ร้านปิดแล้ว เปิดอีกทีตอนหกโมงเช้า":"เช้าแล้ว ร้านเปิดแล้ว")}
  }
  if(isNight()&&!IN.includes(here)&&!walking&&ctx&&++nightAmb>=25){nightAmb=0;(Math.random()<.5?S.cricket:S.owl)()}
  const c=deathCause();if(c)die(c);
}
$("revive").onclick=()=>{
  dead=false;acc=0;walking=false;$("revive").hidden=true;$("tabs").hidden=false;
  regenTimer=setInterval(regen,REGEN_MS);clockTimer=setInterval(tick,1000);
  here="bedroom";hp=50;st={food:50,water:50,energy:50,weary:0,sleepy:0};tired=0;pend={};dirt=0;gmin+=480;
  show(0);arrive("คุณลืมตาตื่นขึ้นมาบนเตียงในห้องนอน ผ่านไปหลายชั่วโมงแล้ว ของและเหรียญยังอยู่ครบ ");save();
};


/* ---------- เพิ่มเติม: ดื่มน้ำ นั่งพัก กองไฟ กลางคืน สถานะย่อ ---------- */
var fire=null,nightAmb=0;
const SHUT=["market","smith","shop"],closed=()=>isNight()&&SHUT.includes(here);
const lit=()=>!!fire&&fire.at===here&&gmin<fire.until;
const DRINK=["home","kitchen","dining","bath","creek","sea","road2","town"];
S.owl=()=>{[0,.55].forEach(a=>tone(340,.4,a,.1,270));tone(300,.5,1.4,.1,230)};
S.fire=()=>{noise(3000,1.5,.12);[0,.4,.9,1.2].forEach(a=>tone(900+Math.random()*600,.04,a,.1))};
function brief(){
  const a=[];
  if(hp<=50)a.push("เลือด "+hp);
  if(st.food<=40)a.push("ความอิ่ม "+st.food);
  if(st.water<=40)a.push("น้ำในตัว "+st.water);
  if(st.energy<=40)a.push("พลัง "+st.energy);
  if(st.weary>=60)a.push("ความล้า "+st.weary);
  if(st.sleepy>=60)a.push("ความง่วง "+st.sleepy);
  if(tired>=60)a.push("ความเหนื่อย "+tired);
  return a.length?"ที่ต้องดูแลตอนนี้ "+a.join(" ")+" "+needs():"สถานะดีทุกอย่าง เลือด "+hp+" ความอิ่ม "+st.food+" น้ำในตัว "+st.water+" พลัง "+st.energy;
}
function drinkHere(){
  if(st.water+(pend.water||0)>=100)return say("คุณอิ่มน้ำแล้ว ไม่กระหายเลย");
  adj({water:15});noise(1800,.6,.2);save();
  say((here==="sea"?"คุณเดินไปดื่มน้ำจืดจากลำธารสายเล็กที่ไหลลงหาด ชื่นใจ น้ำทะเลเค็มดื่มไม่ได้":"คุณดื่มน้ำ ชื่นใจ")+" น้ำในตัวประมาณ "+Math.min(100,Math.round(st.water+(pend.water||0)))+" เปอร์เซ็นต์");
}
function sitRest(){
  if(fight)return say("กำลังต่อสู้อยู่ พักไม่ได้");
  if(walking)return;
  const f=lit();
  adj({energy:8+(f?4:0),weary:-10-(f?5:0),tired:-15,hp:3});
  for(let i=0;i<30;i++)step();
  const dc=deathCause();if(dc)return die(dc);
  noise(1500,1,.1);save();renderClock();renderShop();
  say("คุณนั่งพัก"+(f?"ผิงไฟ อุ่นสบาย":"ใต้ร่มไม้ ฟังเสียงรอบตัว")+" ผ่านไป 30 นาที ตอนนี้ "+timeText()+" พลังกับความล้าดีขึ้นนิดหน่อย");
}
function makeFire(){
  if(fight)return say("กำลังต่อสู้อยู่ ก่อไฟไม่ได้");
  const lg=loot["ท่อนไม้"]||0,br=loot["กิ่งไม้"]||0;
  if(lg<2||br<1)return say("ยังก่อไฟไม่ได้ ต้องมีท่อนไม้ 2 และกิ่งไม้ 1 คุณมีท่อนไม้ "+lg+" กิ่งไม้ "+br+" ตัดต้นไม้หรือหักกิ่งไม้ได้ที่ป่าไผ่ ทุ่งหญ้า ยอดเขา ทางลูกรัง และหน้าบ้าน");
  take("ท่อนไม้");take("ท่อนไม้");take("กิ่งไม้");
  fire={at:here,until:gmin+360};save();S.fire();
  say("คุณเรียงท่อนไม้ จุดไฟติดแล้ว เปลวไฟแตกเปรี๊ยะ อุ่นสบาย ไฟจะลุกอยู่ราว 6 ชั่วโมงในเกม นั่งพักข้างกองไฟ นอนถุงนอน หรือย่างอาหารได้");
  renderGround("fireinfo");
}
function extraGround(){
  const L=[];
  if(DRINK.includes(here))L.push(mkBtn("ดื่มน้ำเลย",drinkHere,"drink"));
  if(!IN.includes(here)&&here!=="dungeon"){
    L.push(mkBtn("นั่งพัก 30 นาที",sitRest,"rest"));
    if(lit()){
      L.push(mkBtn("ฟังกองไฟ",()=>{S.fire();say("กองไฟลุกอยู่ ไฟจะอยู่อีกประมาณ "+Math.max(1,Math.ceil((fire.until-gmin)/60))+" ชั่วโมงในเกม นอนข้างกองไฟแล้วแทบไม่ถูกรบกวน")},"fireinfo"));
      COOK.filter(n=>Object.entries(RECIPES[n]).every(([c,m])=>have(c)>=m)).forEach(n=>L.push(mkBtn("ย่างที่กองไฟ "+n,()=>{craft(n);renderGround("c"+n)},"c"+n)));
    }else L.push(mkBtn("ก่อกองไฟ ใช้ท่อนไม้ 2 กิ่งไม้ 1"+((loot["ท่อนไม้"]||0)>=2&&(loot["กิ่งไม้"]||0)>=1?"":" ยังขาด"),makeFire,"fireinfo"));
  }
  return L;
}
