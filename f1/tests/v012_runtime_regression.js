/* F1 v0.12+ live-runtime regression. Run: node f1/tests/v012_runtime_regression.js
 * Supersedes v09_* smoke expectations for daily choice counts and timing.
 * A DOM mock validates logic, not actual browser pixel layout or Pages deployment.
 */
'use strict';
const fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const chips=n=>[...((n.className||'').startsWith('effect-chip')?[n]:[]),...(n.children||[]).flatMap(chips)];
function runRegression(html){
 const script=html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
 if(!script)throw Error('Inline script missing');new Function(script);
 let assertions=0;
 const check=(c,m)=>{assertions++;if(!c)throw Error('F1 regression: '+m)};
 function boot(db=new Map()){
  const dom=new Map();
  const el=()=>{
   const cl=new Set(['hidden']),attrs={};
   return {className:'',innerHTML:'',textContent:'',src:'',children:[],value:'',style:{},open:false,
    classList:{add:(...v)=>v.forEach(x=>cl.add(x)),remove:(...v)=>v.forEach(x=>cl.delete(x)),
     contains:x=>cl.has(x),toggle:(x,b)=>{b===true?cl.add(x):b===false?cl.delete(x):cl.has(x)?cl.delete(x):cl.add(x)}},
    append(...v){this.children.push(...v)},replaceChildren(...v){this.children=v},focus(){},
    setAttribute:(k,v)=>{attrs[k]=v},getAttribute:k=>attrs[k]??null};
  };
  const document={body:el(),createElement:el,getElementById:id=>{if(!dom.has(id))dom.set(id,el());return dom.get(id)}};
  const localStorage={getItem:k=>db.get(k)??null,setItem:(k,v)=>db.set(k,v)};
  const window={};new Function('document','localStorage','window','scrollTo','confirm',script.replace('grayAuditSeed:seed32()','grayAuditSeed:0'))(document,localStorage,window,()=>{},()=>true);
  return {api:window.__F1_DEBUG__,get:document.getElementById,db};
 }
 function step(h,id){
  if(id==='audit')h.api.setState({...h.api.getState(),policySeed:0});
  if(id==='inspectBack')check(h.api.focus('f17-back-review','裏手の社の周りが暗く'),'DAY 2 phrase investigation');
   if(id==='productCheck'){const p=h.api.getState().complaintTickets.find(t=>t.body.includes('見掛けない商品'));check(!!p&&h.api.focus(p.id,'見掛けない商品がありました'),'DAY 1 product inspection');}
  // For legacy numeric assertions only, expose the requested action. User-facing discovery has its own regression.
  if(!h.api.availableIds().includes(id)&&!['audit','camera0','open0','idle','removeShrine'].includes(id)){
    const prev=h.api.getState();
    h.api.setState({...prev,discoveredActions:[...new Set([...(prev.discoveredActions||[]),id])]});
  }
  const s=h.api.getState(),choices=h.api.availableIds();
  check(choices.includes(id),'Missing action '+id+' on day '+s.day);
  check(h.get('actions').children.length<=13,'Too many cards without expanding');
  check(h.get('actions').children.length+h.get('moreActionsBody').children.length===choices.length,'Visible and expanded option count mismatch');
  for(const b of [...h.get('actions').children,...h.get('moreActionsBody').children])check(chips(b).length<=5,'More than five effect chips');
  h.api.play(id);const post=h.api.getState();
  const sales=Math.max(0,30+10*s.attraction-10*s.vals.reduce((a,b)=>a+b,0)-15*s.vals.filter(x=>x===5).length);
  check(post.days.at(-1).sales===sales,'Daily sales mismatch '+id);
  check(post.revenue===s.revenue+sales,'Revenue sum mismatch '+id);
  check(post.vals.join(',')===s.vals.join(',')&&post.attraction===s.attraction&&post.odd===s.odd,'Same-day effect '+id);
  h.api.advance();const after=h.api.getState();
  check(after.vals.every(v=>v>=0&&v<=5)&&after.attraction>=0&&after.attraction<=10,'State boundaries');
  check(after.complaintTickets.filter(x=>x.status==='open').length>=after.vals.reduce((a,b)=>a+b,0),'Complaint ledger mismatch');
  if(!h.get('dayTransition').classList.contains('hidden'))h.api.closeTransition();
 }
 // v1.1: the calibrated numbers below are the v1.0 balance, kept as hard mode.
 function route(ids){const h=boot();h.api.restart('hard');h.api.setState({...h.api.getState(),policySeed:1,complaintTickets:null});ids.forEach(id=>step(h,id));return h}
 check(html.includes('👥 集客力')&&html.includes("symbols=['🧾','↔️','📦','🔊']"),'Top indicators lack matching icons');
 const none=boot();none.api.restart('hard');for(let day=1;day<=7&&!none.api.getState().finish;day++)step(none,'idle');
 check(none.api.getState().ending==='normal_strain'&&none.api.getState().days.length<7,'All idle must fail before 7 days');
 const best=route(['pickup','vibration','floorcheck','delivery','quiet','display','discount']);
 check(best.api.getState().revenue===500&&best.api.getState().ending==='normal_success','Hard clean route');
 const mixed=route(['pickup','complaintHide','delivery','vibration','floorcheck','stockCover','idle']);
 check(mixed.api.getState().revenue>=500&&mixed.api.getState().ending==='normal_success'&&mixed.api.getState().grayUsed.length>=2,'Gray strategy wins');
 const shrine=boot();shrine.api.restart();step(shrine,'shrine');check(shrine.api.getState().attraction===8,'Shrine deferred boost');
 const closure=boot();closure.api.restart();closure.api.setState({day:2,lowDays:1,attraction:0,vals:[5,5,5,5],days:[{day:1,sales:0}],revenue:0});
 step(closure,'idle');check(closure.api.getState().finish&&closure.api.getState().endingReason==='店長解任・営業停止','Immediate close on zero sales');
 const savedDb=new Map(),original=boot(savedDb);original.api.restart();original.api.setState({...original.api.getState(),discoveredActions:['register']});original.api.play('register');
 const resumed=boot(savedDb);check(resumed.api.getState().needsAdvance,'Report not saved');resumed.api.resumeCurrent();
 check(!resumed.get('overlay').classList.contains('hidden'),'Report not restored');resumed.api.advance();
 check(resumed.api.getState().day===2&&resumed.api.getState().vals[0]===0,'Deferred effect lost on resume');
 const day8=route(['productCheck','inspectBack','audit','camera0','open0','idle','idle']);
 check(day8.api.getState().day8Active&&day8.api.getState().day===8,'DAY 8 automatic');
 check(day8.get('day8Feedback').children.length===10,'DAY 8 ten strange letters');
 check(day8.get('day8Offers').children.length===0,'No bypass around the last-day discovery');
 day8.get('day8Feedback').children[9].children[1].children.find(x=>x.textContent==='終わりはありますか').onclick();
 check(day8.get('day8Offers').children.length===10,'Ten identical choices unlocked');
 day8.get('day8Offers').children[0].onclick();
 check(day8.api.getState().ending==='odd_day8','DAY 8 scripted ending');
 for(const end of [none,best,mixed,day8])check(end.get('ending').children.some(x=>x.className==='ending-media'),'Missing newspaper and forum');
 const clamp=boot();clamp.api.restart();clamp.api.setState({day:4,attraction:10,vals:[0,5,0,5],days:[{day:1,sales:80}],revenue:80});
 for(const card of clamp.get('actions').children){
  // attraction is at 10, aisle and noise at 5, queue and stock at 0: no chip may point past a limit.
  for(const c of chips(card)){
   const [,name,sign]=c.textContent.match(/(集客力|レジ待ち|通路混雑|品切れ|店内騒音) ([＋−])\d+/)||[];
   check(!!name,'Readable effect chip');
   check(['集客力','通路混雑','店内騒音'].includes(name)?sign==='−':sign==='＋','Unbounded shown effect');
  }
 }

 const repeated=boot();repeated.api.restart();
 repeated.api.setState({day:4,attraction:7,vals:[2,1,1,2],revenue:150,
  actionCounts:{quiet:2},discoveredActions:['quiet'],days:[{day:1,sales:50},{day:2,sales:50},{day:3,sales:50}]});
 check(repeated.api.availableIds().includes('quiet'),'Repeated quiet action unavailable in test');
 repeated.api.play('quiet');
 check(repeated.api.getState().complaintTickets.filter(x=>x.status==='open').every(x=>(x.replies||[]).length===0),
  'Unresolved complaints should not receive template replies');
 const ongoing=boot();ongoing.api.restart();
 ongoing.api.setState({day:5,odd:1,attraction:8,vals:[2,1,1,2],revenue:230,
  afterSales:18,remaining:1,permit:'要確認',
  days:[{day:1,sales:50},{day:2,sales:60},{day:3,sales:60},{day:4,sales:60}]});
 step(ongoing,'idle');
 check(ongoing.get('transitionHeadline').textContent!=='今日も、同じご意見が届きました',
  'Unchanged uncanny level repeats ritual completion event');

 const first=boot();first.api.restart();
 const initial=first.api.getState().complaintTickets;
 check(initial.length===5,'Five initial complaints');
 check(initial.every(x=>x.status==='open'&&(x.replies||[]).length===0),'Initial complaints must be unanswered');
 step(first,'pickup');
 const day2=first.api.getState();
 check(day2.day===2,'DAY2 after first selection');
 check(day2.vals.join(',')==='1,0,0,2','Pickup only: normal mode has no extra complaint on Tuesday');
 const pending=day2.complaintTickets.filter(x=>x.status==='open');
 const resolved=day2.complaintTickets.filter(x=>x.status==='resolved');
 check(pending.length>=4&&resolved.length===3,'Three resolved and new customer submissions independent of severity');
 check(first.get('complaintBoard').children.length>=5,'New comments and neighborhood notes appear in list');
 check(first.get('complaintArchiveBody').children.length===3,'Archived replies absent');
 check(first.get('complaintArchiveBody').children.every(x=>x.className.includes('resolved')),'Resolved cards not grayed');
 check(first.get('complaintBoard').children.every(x=>!x.children.some(y=>y.className==='complaint-reply')),'Unresolved card received a reply');
 check(resolved.every(x=>x.replies.at(-1)?.body.includes('改善しました')),'Resolved replies must report actual fix');
 check(first.get('complaintArchiveLabel').textContent.includes('対応済み（店側判定）3件'),'Archive label wrong');
 check(first.get('transitionDecision').textContent.includes('昨日の対応')&&
 !first.get('transitionDecision').textContent.includes('レジ待ち')&&
 first.get('transitionChanges').children.some(x=>x.textContent.includes('レジ待ち')),
 'Yesterday policy and numerical metric changes shown in separate components');
 const random=boot(),seen=new Set();
 for(let i=0;i<24;i++){random.api.restart();seen.add(random.api.getState().complaintTickets.map(x=>x.body).join('|'))}
 check(seen.size>5,'Starting complaints are fixed, not randomized');
 const creep=boot();creep.api.restart();creep.api.setState({day:6,odd:3,afterSales:91,remaining:9,permit:'不許可',revenue:290,
  days:[{day:1,sales:50},{day:2,sales:50},{day:3,sales:50},{day:4,sales:50},{day:5,sales:50}],vals:[2,2,1,3]});
 const horror=creep.get('complaintBoard');
 check(horror.children.length>=10,'Ten regular complaint cards in late eerie stage');
 check(horror.children.slice(0,10).every(x=>x.children[1]?.textContent.includes('レジのご案内が丁寧でした。ありがとうございました。')),
  'Ten identical ordinary reviews required');
 check(!html.includes('id="oddMetrics"'),'Abstract occult dashboard should not exist');
 check(!html.includes('記録 A：差出人不明のご意見'),'Deleted record A should not exist');
 check(!html.includes('id="anomalyComplaints"'),'Special reviews must not have a colored container');

 const late=boot();late.api.restart();
 late.api.setState({day:5,odd:0,revenue:200,attraction:7,vals:[2,1,1,1],
  days:[{day:1,sales:50},{day:2,sales:50},{day:3,sales:50},{day:4,sales:50}],actionCounts:{inspectBack:1,productCheck:1}});
 step(late,'audit');step(late,'camera0');step(late,'open0');
 check(late.api.getState().day8Active&&late.api.getState().day===8,'Late unusual route also auto-enters DAY 8');
 return {pass:true,assertions,endingTypes:4,tests:['seven choice cards','deferred effects','sales formula','complaint ledger','four active endings and deterministic DAY 8','resume after close','five-number visual bounds','shrine']};

}
const outcome=runRegression(html);
console.log('PASS F1 runtime '+outcome.assertions+' assertions, '+outcome.endingTypes+' endings');
