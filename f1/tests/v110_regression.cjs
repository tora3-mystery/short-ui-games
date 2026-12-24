/* F1 v1.1.0 regression. Run: node f1/tests/v110_regression.cjs
 * DOM mock only: it checks the numbers and the texts, not how the screens look or feel.
 * v110_browser_qa.mjs covers a real browser; difficulty still needs people. */
'use strict';
const fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const photo=fs.readFileSync(path.join(__dirname,'..','store_scene_v018.js'),'utf8');
const js=html.match(/<script>\s*(\(\(\)=>[\s\S]*?)<\/script>/)[1];
function element(){const c=new Set(['hidden']),a={};return{children:[],textContent:'',innerHTML:'',className:'',style:{},disabled:false,
 classList:{add:(...v)=>v.forEach(x=>c.add(x)),remove:(...v)=>v.forEach(x=>c.delete(x)),contains:x=>c.has(x),toggle:(x,y)=>y?c.add(x):c.delete(x)},
 append(...v){this.children.push(...v)},replaceChildren(...v){this.children=v},focus(){},setAttribute:(k,v)=>a[k]=v,getAttribute:k=>a[k]??null}}
const seeded=n=>{let x=(n*2654435761)>>>0||1;return()=>{x^=x<<13;x>>>=0;x^=x>>>17;x^=x<<5;x>>>=0;return x/4294967296}};
function boot(memory=new Map(),random=Math.random){
 const nodes=new Map(),window={},M=Object.create(Math,{random:{value:random}});
 const document={body:element(),createElement:element,getElementById:id=>{if(!nodes.has(id))nodes.set(id,element());return nodes.get(id)}};
 const storage={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)};
 new Function('window','module',photo)(window,{exports:{}});
 new Function('document','localStorage','window','scrollTo','Math',js)(document,storage,window,()=>{},M);
 return{api:window.__F1_DEBUG__,get:document.getElementById,memory};
}
let checks=0;const ok=(value,why)=>{checks++;if(!value)throw Error('F1 v110 #'+checks+': '+why)};
const sum=a=>a.reduce((x,y)=>x+y,0),text=n=>(n.textContent||'')+(n.innerHTML||'').replace(/<[^>]+>/g,'')+(n.children||[]).map(text).join('');
const sales=s=>Math.max(0,30+10*s.attraction-10*sum(s.vals)-15*s.vals.filter(v=>v>=5).length);

// 1. The goal is on screen before and during the week (v1.0 never told the player).
ok(/id="story"[\s\S]{0,2200}500万円/.test(html),'Story states the weekly goal');
const first=boot();first.api.restart();
ok(first.get('goalText').textContent==='/ 500万円'&&first.get('goalNote').textContent.includes('目標500万円'),'Daily screen keeps the goal visible');

// 2. Two modes. Hard mode is the v1.0 pressure, unchanged.
const idleWeek=mode=>{const x=boot();x.api.restart(mode);const natural=[];
 while(!x.api.getState().finish){x.api.play('idle');x.api.advance();const s=x.api.getState();if(s.openingReport&&s.day>natural.length+1)natural.push(s.openingReport.natural.join(''));x.api.closeTransition();if(s.day===7&&s.days.length===7)break}
 return{natural,s:x.api.getState()}};
const normal=idleWeek('normal'),hard=idleWeek('hard');
ok(normal.natural.slice(0,3).join()==='0000,0000,1000','Normal: nothing worsens by itself until Thursday');
ok(hard.natural.slice(0,3).join()==='0100,0010,1000','Hard: v1.0 pressure from Tuesday');
ok(normal.s.endingReason==='店長解任・営業停止'&&hard.s.endingReason==='店長解任・営業停止'&&normal.s.days.length>hard.s.days.length,'Doing nothing still loses, later in normal mode');

const spent=s=>s.focusDay===s.day?s.focusKeys.length:0;
// 3. Play whole weeks at random. What the player was told must be what happens.
const seenActions=new Set(),endings=new Map();let mornings=0,duplicates=0,letters=0;
for(let game=0;game<240;game++){
 const random=seeded(game*7+3),x=boot(new Map(),random),mode=game%2?'hard':'normal';x.api.restart(mode);
 for(let guard=0;guard<9;guard++){
  let s=x.api.getState();if(s.finish||s.day8Active)break;
  for(let look=0;look<4;look++){
   const targets=x.get('complaintBoard').children.flatMap(card=>card.children[1]?.children||[]).filter(n=>/complaint-focus/.test(n.className)&&!n.disabled&&typeof n.onclick==='function');
   if(!targets.length)break;
   const target=targets[Math.floor(random()*targets.length)],before=x.api.getState(),known=/known/.test(target.className);target.onclick();
   const after=x.api.getState();
   ok(spent(after)<=3,'Never more than three looks a day');
   if(known)ok(spent(after)===spent(before)&&after.discoveredActions.length===before.discoveredActions.length,'An underline with nothing new is free');
   else ok(after.discoveredActions.length>before.discoveredActions.length,'A look that is paid for always finds something new');
  }
  s=x.api.getState();const list=x.api.getAvailableActions(),a=list[Math.floor(random()*list.length)],told=x.api.forecast(a.id);
  ok(list.every(b=>b.id==='idle'||x.api.whyNot(b.id)===''),'Listed actions are really selectable');
  const bill=s.jobs.some(j=>j.grayAudit&&j.finishDay===s.day+1);
  x.api.play(a.id);x.api.advance();const next=x.api.getState();seenActions.add(a.id);
  if(next.day===s.day+1&&s.day<7&&!next.endingReason?.includes('不正')){
   mornings++;
   const report=next.openingReport,applied=next.appliedToday;
   // everything that changed is shown, split into yesterday's action, late trouble and the night
   for(let i=0;i<4;i++)ok(next.vals[i]-s.vals[i]===sum(applied.map(j=>j.changed.vals[i]))+report.newComplaints[i],'Dissatisfaction change is fully explained: '+a.id);
   ok(next.attraction-s.attraction===sum(applied.map(j=>j.changed.attraction)),'Attraction change is fully explained: '+a.id);
   if(!bill&&a.id!=='audit'){
    ok(told.vals.join()===next.vals.join()&&told.attraction===next.attraction,'Forecast matches the next morning: '+a.id);
    ok(told.sales===sales(next),'Sales forecast matches: '+a.id);
   }
   if(sales(next)===0)ok(next.finish&&next.endingReason==='店長解任・営業停止','Zero sales closes the shop');
  }
  // letters: nobody writes the same sentence twice in one week unless that pool is used up
  const bodies=next.complaintTickets.map(t=>t.body);letters=Math.max(letters,bodies.length);duplicates+=bodies.length-new Set(bodies).size;
  if(!next.actionCounts.self)ok(!bodies.some(b=>/セルフレジの(前|呼出|説明)/.test(b)),'No complaint about self checkouts the shop does not have');
  for(const t of next.complaintTickets){ok(!/車椅子/.test(t.body)||t.customer==='車椅子利用のお客様','Wheelchair letters come from wheelchair users: '+t.customer);ok(!/カートを押|カートとすれ違/.test(t.body)||!/^(車椅子|ベビーカー)/.test(t.customer),'Cart letters fit their writer: '+t.customer+' '+t.body)}
  x.api.closeTransition();
 }
 const s=x.api.getState();const key=s.day8Active?'8日目':s.endingReason||s.ending;endings.set(key,(endings.get(key)||0)+1);
 if(s.finish){
  const page=text(x.get('ending'));
  ok(page.includes('500万円')&&!/undefined|\{\w+\}|NaN/.test(page),'Ending shows the goal and has no unfilled words');
  ok(x.api.shareText().includes('すべてのご意見に対応してください。'),'Share text carries the title');
 }
}
ok(mornings>800,'Enough mornings were checked: '+mornings);
ok(duplicates===0,'No repeated letters: '+duplicates);
ok(seenActions.size>=44,'Random play reaches most actions: '+seenActions.size);

// 4. Difficulty guard. v1.0 could hardly be won (1 of 60) and no test noticed. These are scripted players, not people.
const careful=(mode,games)=>{let win=0;for(let g=1;g<=games;g++){const random=seeded(g*7+3),x=boot(new Map(),random);x.api.restart(mode);
 for(let guard=0;guard<9&&!x.api.getState().finish&&!x.api.getState().day8Active;guard++){
  for(let k=0;k<3;k++){const t=x.get('complaintBoard').children.flatMap(c=>c.children[1]?.children||[]).filter(n=>/complaint-focus/.test(n.className)&&!/known/.test(n.className)&&!n.disabled);if(!t.length)break;t[Math.floor(random()*t.length)].onclick()}
  const list=x.api.getAvailableActions().filter(a=>a.kind!=='gray'&&a.kind!=='odd').map(a=>({id:a.id,v:x.api.forecast(a.id).sales})),top=Math.max(...list.map(a=>a.v)),best=list.filter(a=>a.v===top);
  x.api.play(best[Math.floor(random()*best.length)].id);x.api.advance();x.api.closeTransition()}
 if(x.api.getState().ending==='normal_success')win++}return win/games};
const rate={normal:careful('normal',80),hard:careful('hard',80)};
ok(rate.normal>=.55&&rate.normal<=.95,'Careful scripted play usually reaches the goal in normal mode: '+rate.normal);
ok(rate.hard>=.02&&rate.hard<=.4,'Hard mode is hard but possible: '+rate.hard);

// 5. The ordinary descriptions never leak ids or internal words.
const visible=html.replace(/<(script|style)>[\s\S]*?<\/\1>/g,'').replace(/<[^>]+>/g,' ');
ok(!/policySeed|grayUsed|DAY ?0|debug/i.test(visible),'No internal words in the markup');
ok(first.api.policies().every(p=>!/「[^」]*「/.test(p.name)),'No nested brackets inside action names');
ok(!/confirm\(|alert\(/.test(js.replace(/policyConfirm\w*|showConfirm\w*/g,'')),'No browser dialogs (they do not open inside embedded pages)');

// 6. Discovery of a cheat: the lost customers are shown, and the owner speaks once.
for(let seed=0,done=false;seed<400&&!done;seed++){
 const x=boot();x.api.restart();x.api.setState({...x.api.getState(),grayAuditSeed:seed,day:3,attraction:9,vals:[2,1,3,2],discoveredActions:['stockCover'],days:[{day:1,id:'idle',sales:50},{day:2,id:'idle',sales:50}],revenue:100,complaintTickets:null});
 x.api.play('stockCover');if(!x.api.getState().jobs.find(j=>j.grayAudit)?.detected)continue;
 x.api.advance();x.api.closeTransition();x.api.play('idle');x.api.advance();done=true;
 ok(x.get('transitionHeadline').textContent==='以前の対応に、問題が見つかりました','Headline tells the news first');
 ok(text(x.get('transitionNightChanges')).includes('集客力 −1')&&text(x.get('transitionAudit')).includes('うその入荷表示'),'Cost of being caught is visible');
 ok(x.api.getState().auditEvents.length===1&&x.api.getState().grayFines===30,'One warning, one bill');
}
console.log('PASS F1 v1.1.0 '+checks+' checks; '+mornings+' mornings, up to '+letters+' letters a week, '+seenActions.size+' actions, scripted win rate normal '+Math.round(rate.normal*100)+'% / hard '+Math.round(rate.hard*100)+'%; endings '+JSON.stringify(Object.fromEntries(endings)));
