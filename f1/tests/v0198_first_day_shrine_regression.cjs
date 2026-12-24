/* F1 v0.19.8 DAY1 and shrine seeded regression. DOM model, no physical browser. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8'),photo=fs.readFileSync(path.join(__dirname,'..','store_scene_v018.js'),'utf8'),js=html.match(/<script>([\s\S]*?)<\/script>/)[1];
function el(){const c=new Set(['hidden']);return {children:[],style:{},textContent:'',innerHTML:'',className:'',classList:{contains:x=>c.has(x),add:(...xs)=>xs.forEach(x=>c.add(x)),remove:(...xs)=>xs.forEach(x=>c.delete(x)),toggle:(x,y)=>y?c.add(x):c.delete(x)},append(...xs){this.children.push(...xs)},replaceChildren(...xs){this.children=xs},focus(){},setAttribute(){},getAttribute(){return null}}}
function boot(db=new Map()){const nodes=new Map(),window={},document={body:el(),createElement:el,getElementById:id=>{if(!nodes.has(id))nodes.set(id,el());return nodes.get(id)}},storage={getItem:k=>db.get(k)??null,setItem:(k,v)=>db.set(k,v)};new Function('window','module',photo)(window,{exports:{}});new Function('document','localStorage','window','scrollTo','confirm',js)(document,storage,window,()=>{},()=>true);return{api:window.__F1_DEBUG__,get:document.getElementById,db}}
let checks=0;const ok=(x,m)=>{checks++;if(!x)throw Error('v0198 '+checks+' '+m)},seed=i=>Math.imul(i+1,2654435761)>>>0;
const p=boot();p.api.startPractice();ok(p.get('day0Meters').children.length===4&&p.get('day0Meters').children[0].innerHTML.includes('3/5'),'DAY0 complete metrics');const line0=p.get('day0Coach').textContent;ok(line0.includes('下線'),'First speech visible');
p.get('day0Investigate').onclick();const line1=p.get('day0Coach').textContent;ok(line1!==line0,'Second speech distinct');
p.get('day0Apply').onclick();ok(p.get('day0Meters').children[0].innerHTML.includes('2/5')&&p.get('day0Meters').children[3].innerHTML.includes('1/5'),'Practice shows one improvement and one side effect');
p.get('day0Finish').onclick();ok(p.get('day0Panel').classList.contains('hidden')&&p.api.getState().day===1,'Practice hands over to Monday');
ok(!html.includes('負担度')&&html.includes('.action.odd-action{')&&html.includes('.action.odd-action.odd-tier-3{'),'Terminology and pale shrine CSS');
const bodies=new Set(),orders=new Set(),authors=new Set(),combinations=new Set();let products=0,shrines=0;
for(let i=0;i<100;i++){const x=boot();x.api.restart();x.api.setState({...x.api.getState(),policySeed:seed(i),complaintTickets:null,complaintSequence:0});const letters=x.api.getState().complaintTickets;
ok(letters.length===5&&[0,1,2,3].every(j=>letters.filter(x=>x.metric===j).length===(j===0?2:1)),'5 letters and categories');
ok(new Set(letters.map(x=>x.body)).size===5&&new Set(letters.map(x=>x.customer)).size===5,'Different letters and people');
const hasP=letters.some(x=>x.body.includes('見掛けない商品がありました')),hasS=letters.some(x=>x.body.includes('商店街の神社で商売繁盛を祈願したらどうですか'));products+=Number(hasP);shrines+=Number(hasS);combinations.add(String(hasP)+String(hasS));ok(true,'Optional clues counted');
const y=boot(new Map([['f1-v10',JSON.stringify(x.api.getState())]]));ok(JSON.stringify(y.api.getState().complaintTickets)===JSON.stringify(letters),'Save preserves order and text');
bodies.add(letters.map(x=>x.body).join('|'));orders.add(letters.map(x=>x.metric).join(','));authors.add(letters.map(x=>x.customer).join('|'))}
ok(bodies.size>70&&orders.size>=8&&authors.size>20,'100 seeds vary');ok(products>20&&products<80&&shrines>20&&shrines<80&&combinations.size===4,'Independent clue draws');
let odd=0;
for(let i=0;i<100;i++){const x=boot();x.api.restart();x.api.setState({...x.api.getState(),policySeed:seed(i),day:3,days:[{day:1,sales:50},{day:2,sales:50}],revenue:100,actionCounts:{productCheck:1,inspectBack:1},vals:[2,1,1,1],attraction:7,odd:0,complaintTickets:null,shrineOutcome:null,shrineRoll:null,jobs:[],finish:false,needsAdvance:false,last:null});
 ok(x.api.availableIds().includes('audit'),'Shrine available');x.api.play('audit');const s=x.api.getState();ok(s.shrineRoll===null&&s.shrineOutcome==='odd','No shrine lottery');
 const y=boot(new Map([['f1-v10',JSON.stringify(s)]]));ok(y.api.getState().shrineOutcome==='odd','Route survives reload');y.api.resumeCurrent();y.api.advance();const result=y.api.getState();ok(result.day===4&&result.attraction===8,'Next day completed');odd++;ok(result.odd===1&&result.afterSales===18&&y.api.availableIds().includes('camera0'),'Odd followup');
}
ok(odd===100,'All routes odd');
console.log('PASS F1 v0198 '+checks+' checks; '+bodies.size+' letter layouts, '+orders.size+' orders, '+odd+' deterministic shrine runs');
