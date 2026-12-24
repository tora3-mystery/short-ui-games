/*
 * N1 画面と進行
 * 題名 → あらすじ → （話しかけられる → 回答 → 反応）×10問、2問ごとに一日の振り返り → 成績と共有
 * 出題と採点は game-core.js、文章は scenario-v04.js / side-questions-v1.js が持つ。
 */
(function(){
'use strict';
const Core=window.N1Core,Story=window.N1ScenarioV04,Catalog=window.N1Catalog;
const app=document.getElementById('app'),sheet=document.getElementById('sheet'),live=document.getElementById('live');
const SHARE_URL=document.querySelector('link[rel="canonical"]').href;
const TITLE='正確にお答えにならないでください。';
const STORE='n1_v1';
const MODES={normal:30000,hard:15000};

const PEOPLE={
  makabe:{name:'真壁先輩',role:'職場の先輩'},umeda:{name:'梅田 航',role:'会社の同僚'},
  arai:{name:'新井 悠',role:'会社の同僚'},rika:{name:'梨花',role:'友人'},
  souma:{name:'相馬さん',role:'知人'},fujino:{name:'藤野さん',role:'会社の同僚'},
  shoji:{name:'庄司 徹',role:'経理部の社員'},keisuke:{name:'圭介',role:'友人'},
  hina:{name:'陽菜',role:'職場の後輩'}
};
// 写真と実物が合わない商品に出すアイコン
const ICONS={mug:'☕',clock:'⏰',furniture:'🪑',pencil_case:'✏️',notebook:'📓',underlay:'📄',eraser:'⬛',diffuser:'🌿',paper:'🧽'};

/* ---------- 小さな道具 ---------- */
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>new Intl.NumberFormat('ja-JP').format(n);
// 西暦に桁区切りは付けない
const num=(n,unit)=>(unit==='年'?String(n):fmt(n))+unit;
const range=q=>q.zone[0]===q.zone[1]?num(q.zone[0],q.unit):(q.unit==='年'?q.zone[0]:fmt(q.zone[0]))+'〜'+num(q.zone[1],q.unit);
const face=id=>'assets/portraits/512/'+id+'.webp';
const preload=src=>{const i=new Image();i.src=src};
const jstToday=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo'}).format(new Date()).split('-').map(Number);

/* ---------- 端末への保存（使えない環境では保存しないだけ） ---------- */
function load(){
  try{const v=JSON.parse(localStorage.getItem(STORE)||'{}');return v&&typeof v==='object'?v:{}}catch(e){return {}}
}
function store(patch){
  const next={...load(),...patch};
  try{localStorage.setItem(STORE,JSON.stringify(next))}catch(e){}
  return next;
}
function savedGame(){
  const s=load().save;
  if(!s||s.version!==Core.VERSION||!Array.isArray(s.results)||s.results.length>=10)return null;
  try{return {...s,plan:Core.restorePlan(s.picks,s.options)}}catch(e){return null}
}
function saveGame(){
  const {week,limit,picks,options,results}=g;
  store({save:{version:Core.VERSION,week,limit,picks,options,results}});
}

/* ---------- 進行 ---------- */
let g=null; // {week,limit,picks,options,plan,results,i}
let screen='title',typed='',shownAt=0;

// 確認用：?week=1 を付けて開くと、最初の1回だけその週から始められる
let askedWeek=Number(new URLSearchParams(location.search).get('week'));
function startWeek(limit){
  const mem=load(),week=Number.isInteger(askedWeek)&&askedWeek>0?askedWeek:(Number(mem.weeks)||0)+1;
  askedWeek=0;
  const recent=Array.isArray(mem.products)?mem.products:[],kinds=(Array.isArray(mem.categories)?mem.categories:[]).filter(k=>Catalog.imageCatalog[k]);
  const round=Core.createRound(week,recent,kinds,jstToday());
  store({
    weeks:week,
    products:[...Object.values(round.chosen).map(p=>p.id),...recent].slice(0,12),
    categories:[...Object.values(round.chosen).map(p=>p.category),...kinds].slice(0,8)
  });
  g={week,limit,picks:round.picks,options:round.options,plan:round.plan,results:[],i:0};
  saveGame();
  show('ready');
}
function resumeWeek(saved){
  g={week:saved.week,limit:saved.limit,picks:saved.picks,options:saved.options,plan:saved.plan,results:saved.results,i:saved.results.length};
  show('ready');
}
function answer(value){
  stopClock();
  const q=g.plan.questions[g.i],left=clockLeft();
  const r=value===null?
    {score:0,air:0,exact:false,near:false,success:false,timeout:true}:
    {...Core.score(value,q),timeLeft:left};
  g.results.push({...r,value,truth:q.truth,unit:q.unit,dayIndex:q.dayIndex,legacyIndex:q.legacyIndex,situationType:q.situationType||null});
  if(g.results.length>=10)store({save:null});else saveGame();
  show('result');
}
function next(){
  g.i++;
  show(g.i>=10?'end':g.i%2===0?'day':'ready');
}
function show(name){
  screen=name;shownAt=Date.now();closeSheet();
  app.classList.toggle('asking',name==='ask');
  app.classList.toggle('telling',name==='story');
  ({title:renderTitle,story:renderStory,ready:renderReady,ask:renderAsk,result:renderResult,day:renderDay,end:renderEnd})[name]();
  window.scrollTo(0,0);
}

/* ---------- 制限時間 ---------- */
let clock=null,deadline=0,pausedAt=0;
const clockLeft=()=>Math.max(0,deadline-Date.now());
function stopClock(){if(clock){clearInterval(clock);clock=null}}
function startClock(){stopClock();deadline=Date.now()+g.limit;pausedAt=0;clock=setInterval(tick,100);tick()}
function tick(){
  if(screen!=='ask'||pausedAt)return;
  const left=clockLeft(),box=document.getElementById('clock');
  box.querySelector('b').textContent=(left/1000).toFixed(1);
  box.querySelector('.bar i').style.transform='scaleX('+(left/g.limit).toFixed(4)+')';
  box.classList.toggle('urgent',left<=5000);
  if(left<=0)answer(null);
}
document.addEventListener('visibilitychange',()=>{
  if(screen!=='ask')return;
  if(document.hidden)pausedAt=Date.now();
  else if(pausedAt){deadline+=Date.now()-pausedAt;pausedAt=0;tick()}
});

/* ---------- 部品 ---------- */
const outcome=r=>r.timeout?'miss':r.exact?'exact':r.success?'air':'miss';
function pips(){
  let html='';
  for(let d=0;d<5;d++){
    html+='<span>';
    for(let k=0;k<2;k++){const i=d*2+k,r=g.results[i];html+='<i class="'+(r?outcome(r):i===g.i?'now':'')+'"></i>'}
    html+='</span>';
  }
  return '<div class="pips" aria-hidden="true">'+html+'</div>';
}
const hud=(q,right)=>'<div class="hud"><span class="day">'+q.day+'</span><span class="no">'+(g.i+1)+' / 10問目</span>'+(right||pips())+'</div>';
const portrait=(id,extra)=>'<div class="face"><img src="'+face(id)+'" width="512" height="512" alt="'+esc(PEOPLE[id].name)+'">'+(extra||'')+'</div>';
const who=id=>'<p class="who">'+esc(PEOPLE[id].name)+'<small>'+esc(PEOPLE[id].role)+'</small></p>';
function goods(q){
  if(q.cardType==='none')return '';
  const name=esc(q.item.replace(/／[0-9A-Z.\/-]+$/,'')),detail=q.publicDetail?'<p class="d">'+esc(q.publicDetail)+'</p>':'';
  const photo=q.cardType==='product'&&q.imageFits&&Catalog.deliveredKeys.includes(q.imageKey);
  const pic=photo?
    '<button class="pic" data-photo="assets/catalog/'+q.imageKey+'-neutral.webp" aria-label="参考写真を大きく見る"><img src="assets/catalog/'+q.imageKey+'-neutral.webp" width="800" height="600" alt=""></button>':
    '<span class="icon" aria-hidden="true">'+(q.cardType==='history'?q.emoji:ICONS[q.imageKey]||'🛍️')+'</span>';
  return '<div class="goods">'+pic+'<div><p class="n">'+name+'</p>'+detail+'</div></div>';
}

/* ---------- 題名 ---------- */
function renderTitle(){
  g=null;
  const saved=savedGame();
  const at=saved?Story.DAYS[Math.floor(saved.results.length/2)]+'・'+(saved.results.length+1)+'問目から':'';
  app.innerHTML=
    '<section class="intro">'+
      '<p class="kicker">数字だけで答える、短編会話ゲーム</p>'+
      '<h1 class="title">正確に<br>お答えに<em>ならないで</em><br>ください。</h1>'+
      '<div class="key">'+
        '<div><p class="bubble"><span class="nb">私、何歳くらいに</span><span class="nb">見える？</span></p>'+
        '<p class="mind"><span class="nb">この数字、</span><span class="nb">正しく言えば</span><span class="nb">いいんだっけ？</span></p></div>'+
        portrait('makabe')+
      '</div>'+
      '<div class="stack">'+
        (saved?'<button class="btn" id="resume" data-primary>続きから<small>'+at+'</small></button>':'')+
        '<button class="btn'+(saved?' sub':'')+'" id="start"'+(saved?'':' data-primary')+'>'+(saved?'最初から':'スタート')+'</button>'+
      '</div>'+
      '<p class="fine">登場人物と出来事はフィクションです。実在の商品は2026年10月時点の公式税込価格で、今の価格とは異なる場合があります。回答はこの端末の中だけに保存され、どこにも送信されません。</p>'+
      '<p class="fine foot"><a href="../">ほかの短編ゲーム（テスト版）</a><br>短編UIゲーム実験室　N1 '+Core.VERSION+'</p>'+
    '</section>';
  if(saved)document.getElementById('resume').onclick=()=>resumeWeek(saved);
  document.getElementById('start').onclick=()=>show('story');
  ['umeda','rika','souma'].forEach(id=>preload(face(id)));
}

/* ---------- あらすじ：立場 → 困りごと → 決まり、の3コマ ---------- */
function renderStory(){
  const asks=(id,text)=>'<div><img src="'+face(id)+'" width="512" height="512" alt=""><span>'+text+'</span></div>';
  const reply=(kind,head,said,back)=>'<div class="ans '+kind+'"><p class="h">'+head+'<b>100<small>点</small></b></p><p class="s">「'+said+'」</p><p class="r"><span>'+back+'</span></p></div>';
  app.innerHTML=
    '<div class="tales">'+
      '<section class="rise"><div class="koma">'+asks('makabe','何歳に<br>見える？')+asks('umeda','いくらだと<br>思う？')+asks('rika','何分待ったと<br>思う？')+'</div>'+
        '<p class="tell">あなたは、<span class="nb">数字に強いと評判の会社員。</span><br><span class="nb">今週も、</span><span class="nb">みんなが数字を聞きにくる。</span></p></section>'+
      '<section class="rise k2"><p class="tell">でも、<span class="nb">正しい数字で喜ばれるとは</span><span class="nb">限らない。</span></p>'+
        '<div class="demo"><div class="talk">'+portrait('souma')+'<p class="bubble"><span class="nb">このイヤリング、</span><span class="nb">いくらに見える？</span><small>ほんとうは3,000円</small></p></div>'+
        '<div class="two">'+reply('exact rise k3','🎯 ピタリ','3,000円','値札、見えてた？')+reply('air rise k4','💬 空気を読む','4,000円','あら、お目が高い！')+'</div></div></section>'+
      '<section class="rise k5"><p class="tell"><span class="nb">当てても、</span><span class="nb">空気を読んでも100点。</span><br><span class="nb">月曜から金曜まで、</span><span class="nb">全10問を乗り切ろう。</span></p></section>'+
    '</div>'+
    '<div class="stack">'+
      '<button class="btn" id="begin" data-primary>はじめる<small>1問30秒</small></button>'+
      '<button class="btn sub" id="hard">ハードモードではじめる<small>1問15秒</small></button>'+
    '</div>'+
    '<button class="back" id="back">題名にもどる</button>';
  document.getElementById('begin').onclick=()=>startWeek(MODES.normal);
  document.getElementById('hard').onclick=()=>startWeek(MODES.hard);
  document.getElementById('back').onclick=()=>show('title');
}

/* ---------- 話しかけられる前 ---------- */
function renderReady(){
  const q=g.plan.questions[g.i],callback=[8,11].includes(q.legacyIndex);
  app.innerHTML=
    '<section class="ready">'+hud(q)+
      '<p class="scene">'+esc(q.opening)+'</p>'+
      '<div class="stand">'+portrait(q.person)+'<p class="name">'+esc(PEOPLE[q.person].name)+'<small>'+esc(PEOPLE[q.person].role)+'</small></p></div>'+
      '<button class="btn" id="listen" data-primary>話を聞く<small>'+g.limit/1000+'秒以内に、数字で答える</small></button>'+
      (g.results.length?
        '<div class="hint"><span>'+(callback?'前に聞いた数字が、また出てきそうだ。':'聞いた話は、いつでも見返せる。')+'</span><button class="mini" id="log">会話ログ</button></div>':'')+
    '</section>';
  document.getElementById('listen').onclick=()=>show('ask');
  const log=document.getElementById('log');if(log)log.onclick=showLog;
  if(q.imageKey&&q.imageFits)preload('assets/catalog/'+q.imageKey+'-neutral.webp');
  const after=g.plan.questions[g.i+1];if(after)preload(face(after.person));
}

/* ---------- 回答中 ---------- */
const KEYS=[['1'],['2'],['3'],['del','⌫','1文字消す'],['4'],['5'],['6'],['clear','C','全部消す'],['7'],['8'],['9'],['go','答える'],['00'],['0'],['man','万','万をつける']];
function renderAsk(){
  const q=g.plan.questions[g.i];typed='';
  app.innerHTML=
    hud(q,'<div class="clock" id="clock" role="timer" aria-label="残り時間"><div class="bar"><i></i></div><b></b></div>')+
    '<div class="story">'+
      '<div class="talk">'+portrait(q.person)+'<div class="bubble">'+esc(q.speech)+'</div></div>'+
      '<p class="context">'+esc(q.context)+'</p>'+
      goods(q)+
      (q.note?'<p class="note">※'+esc(q.note)+'</p>':'')+
    '</div>'+
    '<div class="entry" id="entry"><output id="typed" class="empty" aria-live="off">いくつと答える？</output><span>'+esc(q.unit)+'</span></div>'+
    '<div class="pad" id="pad">'+KEYS.map(([k,label,aria])=>'<button type="button" data-key="'+k+'" class="'+(k==='go'?'go':/^\d/.test(k)?'':'fn')+'"'+(aria?' aria-label="'+aria+'"':'')+'>'+(label||k)+'</button>').join('')+'</div>';
  document.getElementById('pad').onclick=e=>{const b=e.target.closest('[data-key]');if(b)press(b.dataset.key)};
  startClock();
}
function press(key){
  if(screen!=='ask')return;
  if(key==='go')return submit();
  if(key==='del')typed=typed.slice(0,-1);
  else if(key==='clear')typed='';
  else{
    const add=key==='man'?'0000':key;
    if(/^0*$/.test(typed)&&/^0+$/.test(add)&&(key!=='0'||typed))return; // 先頭に0だけを並べない
    const nextTyped=(typed==='0'?'':typed)+add;
    if(nextTyped.length>8)return refuse();
    typed=nextTyped;
  }
  const out=document.getElementById('typed'),q=g.plan.questions[g.i];
  out.textContent=typed===''?'いくつと答える？':q.unit==='年'?typed:fmt(Number(typed));
  out.classList.toggle('empty',typed==='');
}
function refuse(){
  const entry=document.getElementById('entry');
  entry.classList.remove('shake');void entry.offsetWidth;entry.classList.add('shake');
}
function submit(){
  if(typed==='')return refuse();
  if(clockLeft()<=0)return answer(null);
  answer(Number(typed));
}

/* ---------- 反応と答え合わせ ---------- */
function verdict(q,r){
  if(r.timeout)return '時間切れ！';
  if(r.exact)return q.double?'奇跡のダブル成功！':'ピタリ的中！';
  if(r.success)return '会話、大成功！';
  return r.score>=80?'ニアピン！':r.score<20?'大外れ！':'そんな答えも、ある。';
}
function flair(r){
  let n=0;for(let i=g.results.length-1;i>=0&&g.results[i].score===100;i--)n++;
  if(n>=2)return '🔥 '+n+'問連続100点';
  if(r.timeout||r.score===100)return '';
  return r.timeLeft<2000?'⏱ ギリギリ回答':r.timeLeft>g.limit*2/3?'⚡ スピード回答':'';
}
// 自分の答え・実際の数字・相手が聞きたかった範囲を、1本の目盛りで見せる
function ruler(q,r){
  const log=['yen','ratio','count'].includes(q.type),f=v=>log?Math.log(Math.max(1,v)):v;
  const a=f(Math.min(q.truth,q.zone[0])),b=f(Math.max(q.truth,q.zone[1]));
  const pad=Math.max((b-a)*.85,log?Math.log(1.35):{age:7,min:12,year:14}[q.type]||10);
  const at=v=>Math.min(97,Math.max(3,(f(v)-(a-pad))/(b-a+pad*2)*100));
  const tag=(cls,v,label)=>'<div class="tag '+cls+'" style="left:clamp(38px,'+at(v).toFixed(1)+'%,calc(100% - 38px))"><b>'+esc(num(v,q.unit))+'</b>'+label+'</div>';
  const same=!r.timeout&&r.value===q.truth,exactOnly=q.zone[0]===q.zone[1];
  return '<div class="ruler" role="img" aria-label="'+esc((r.timeout?'回答なし。':'あなたの答えは'+num(r.value,q.unit)+'。')+'実際は'+num(q.truth,q.unit)+'。')+'">'+
    '<div class="track"></div>'+
    (exactOnly?'':'<div class="band" style="left:'+at(q.zone[0]).toFixed(1)+'%;width:'+(at(q.zone[1])-at(q.zone[0])).toFixed(1)+'%"></div>')+
    (same?'<div class="pin both" style="left:'+at(q.truth).toFixed(1)+'%"></div>':
      '<div class="pin real" style="left:'+at(q.truth).toFixed(1)+'%"></div>'+
      (r.timeout?'':'<div class="pin you" style="left:'+at(r.value).toFixed(1)+'%"></div>'))+
    (r.timeout?'':tag('you',r.value,'あなたの答え'))+tag('real',q.truth,'実際の数字')+'</div>';
}
function sourceNote(q){
  const date=q.factDate?String(q.factDate).replace(/^(\d+)-0?(\d+)-0?(\d+)$/,'$1年$2月$3日')+'時点。':'';
  if(q.source&&q.legacyIndex!==8)
    return '<details class="src"><summary>この数字の出典</summary><p>'+(q.cardType==='product'?esc(q.item)+'<br>':'')+esc(q.resultDetail)+' '+date+'<br><a href="'+esc(q.source)+'" target="_blank" rel="noopener noreferrer">出典のページを開く</a></p></details>';
  return q.resultDetail?'<p class="note">'+esc(q.resultDetail)+'</p>':'';
}
function reactionOf(i){
  const q=g.plan.questions[i],r=g.results[i];
  return r.timeout?[{speaker:'',text:'……。'},{speaker:'',text:'（待っているうちに、話題が変わってしまった）'}]:Story.react(q,r.value,r).lines;
}
function renderResult(){
  const q=g.plan.questions[g.i],r=g.results[g.i],kind=r.timeout?'':outcome(r)==='miss'?'':outcome(r);
  const main=Story.CALL[q.person],lines=reactionOf(g.i),extra=flair(r);
  const mood=r.timeout?'…':r.exact&&!q.double?'!?':r.score===100?'♪':r.score>=80?'お':'…';
  app.innerHTML=
    '<section class="result">'+hud(q)+
      '<div class="talk">'+portrait(q.person,'<span class="mood '+kind+'" aria-hidden="true">'+mood+'</span>')+
        '<div class="says">'+lines.map((l,k)=>{
          const other=l.speaker&&!main.startsWith(l.speaker);
          return '<div class="bubble rise d'+Math.min(k,4)+(other?' other':'')+'">'+(other?'<span class="from">'+esc(l.speaker)+'</span>':'')+esc(l.text)+'</div>';
        }).join('')+'</div></div>'+
      '<div class="verdict '+kind+' pop"><div>'+(extra?'<p class="combo">'+extra+'</p>':'')+'<h2>'+verdict(q,r)+'</h2></div><p class="pt">'+r.score+'<small>点</small></p></div>'+
      '<div class="scale">'+ruler(q,r)+
        '<p class="truth">'+esc(main)+'の本音：<b>'+esc(q.want)+'</b><br>'+
        (q.zone[0]===q.zone[1]?'今回は、ピタリの数字だけが100点。':'<span class="band-key"></span>聞きたかった数字は <b>'+esc(range(q))+'</b>')+'</p></div>'+
      sourceNote(q)+
      '<button class="btn" id="next" data-primary>'+(g.i===9?'今週の成績を見る':g.i%2===1?'一日を終える':'次の人へ')+'</button>'+
    '</section>';
  live.textContent=(r.timeout?'時間切れ。':'')+verdict(q,r)+' '+r.score+'点。実際は'+num(q.truth,q.unit)+'。';
  document.getElementById('next').onclick=next;
  const after=g.plan.questions[g.i+1];if(after)preload(face(after.person));
}

/* ---------- 一日の終わり ---------- */
function renderDay(){
  const d=g.i/2-1,day=Story.dayBreak(d,g.results,g.plan.questions);
  app.innerHTML=
    '<section class="dayend"><h2>'+day.day+'、おしまい。</h2>'+
      '<ul class="recaps">'+day.recaps.map((x,k)=>'<li class="rise d'+k*2+'">'+portrait(x.person)+'<span>'+esc(x.text)+'</span></li>').join('')+'</ul>'+
      '<p class="daypt">今日の点数 <b>'+day.score+'</b> / 200</p>'+
      '<p class="scene">'+esc(day.nextIntro)+'</p>'+
      '<button class="btn" id="tomorrow" data-primary>'+Story.DAYS[d+1]+'へ</button>'+
    '</section>';
  document.getElementById('tomorrow').onclick=()=>show('ready');
}

/* ---------- 成績 ---------- */
const MARK={exact:'🎯',air:'💬',high:'🔺',low:'🔻',timeout:'⌛'};
function mark(q,r){
  if(r.timeout)return MARK.timeout;
  if(r.exact)return MARK.exact;
  if(r.success)return MARK.air;
  return r.value<q.zone[0]?MARK.low:MARK.high;
}
function summary(){
  const qs=g.plan.questions,rs=g.results;
  const avg=Math.round(rs.reduce((n,r)=>n+r.score,0)/10);
  const exact=rs.filter(r=>r.exact).length,air=rs.filter(r=>!r.exact&&r.success).length,late=rs.filter(r=>r.timeout).length;
  const up=rs.filter(r=>!r.timeout&&r.value>r.truth).length,down=rs.filter(r=>!r.timeout&&r.value<r.truth).length;
  // 境目は「正直に当てる人」と「空気を読む人」の簡単なモデルで仮決め。人の試遊の点数を見て調整する。
  const rank=avg>=92?'数字の魔術師':avg>=82?'空気読みの達人':avg>=65?'社交辞令の修行中':'数字で空気をかき回す人';
  const mean=list=>list.length?list.reduce((n,r)=>n+r.score,0)/list.length:null;
  const age=mean(rs.filter((r,i)=>qs[i].type==='age')),money=mean(rs.filter((r,i)=>qs[i].type==='yen'));
  const type=late>=3?'返事を考えすぎるタイプ':exact>=4?'つい正確に答えてしまうタイプ':air>=6?'相手の顔色が読めるタイプ':
    up>=7?'なんでも大きく言うタイプ':down>=7?'なんでも控えめに言うタイプ':
    age!==null&&age<=55&&age<=money-15?'年齢の話になると危ないタイプ':money<=avg-6?'お金の話になると弱いタイプ':
    money>=avg+5?'お金の話だけは強いタイプ':'相手によって答えを変えるタイプ';
  // 一番点の低かった会話。どれも高得点なら、最後にうまくいった会話を見せる。
  const talked=rs.map((r,i)=>({r,i})).filter(x=>!x.r.timeout);
  const worst=talked.slice().sort((a,b)=>a.r.score-b.r.score)[0];
  const good=talked.filter(x=>x.r.success&&!x.r.exact).pop();
  const pick=worst&&worst.r.score<80?worst:good||worst||null;
  let moment=null;
  if(pick){
    const q=qs[pick.i],lines=reactionOf(pick.i).filter(l=>Story.CALL[q.person].startsWith(l.speaker)).slice(0,2);
    moment={title:pick.r.score<80?'今週いちばん気まずかった会話':pick.r.exact&&!q.double?'正確すぎて気まずかった会話':'今週いちばん弾んだ会話',person:q.person,question:q.speech,
      answer:num(pick.r.value,q.unit),reply:lines.map(l=>l.text)};
  }
  return {avg,exact,air,rank,type,moment,marks:rs.map((r,i)=>mark(qs[i],r))};
}
const isHard=()=>g.limit===MODES.hard;
function shareText(s){
  const days=['月','火','水','木','金'].map((d,i)=>d+s.marks[i*2]+s.marks[i*2+1]).join(' ');
  return TITLE+'\n「'+s.rank+'」'+s.avg+'点（'+g.week+'週目'+(isHard()?'・ハードモード':'')+'）\n'+days+'\n'+s.type+'でした。';
}
function renderEnd(){
  const s=summary(),qs=g.plan.questions,last=Story.epilogue(g.results);
  const best=Math.max(Number(load().best)||0,s.avg);store({best,save:null});
  const text=shareText(s),m=s.moment;
  app.innerHTML=
    '<section class="end">'+
      '<div class="card pop"><p class="name">'+TITLE+'</p>'+
        '<div class="head"><div><p class="rank">'+s.rank+'</p><p class="type">'+s.type+'</p></div><p class="avg"><b>'+s.avg+'</b>点<small>'+(isHard()?'ハードモード<br>':'')+g.week+'週目の平均</small></p></div>'+
        '<div class="week">'+Story.DAYS.map((d,i)=>'<div><small>'+d[0]+'</small><i>'+s.marks[i*2]+'</i><i>'+s.marks[i*2+1]+'</i></div>').join('')+'</div>'+
        '<p class="legend"><span>🎯ピタリ</span><span>💬空気を読んだ</span><span>🔺大きすぎ</span><span>🔻小さすぎ</span>'+(s.marks.includes(MARK.timeout)?'<span>⌛時間切れ</span>':'')+'</p>'+
        (m?'<div class="moment"><h3>'+m.title+'</h3><div class="row">'+portrait(m.person)+'<div><p class="q">'+esc(m.question)+'</p><p class="a">あなた「<b>'+esc(m.answer)+'</b>」</p></div></div><p class="r">'+m.reply.map(t=>'「'+esc(t)+'」').join('<br>')+'</p></div>':'')+
      '</div>'+
      '<div class="stack">'+
        '<a class="btn x" id="post" target="_blank" rel="noopener" href="https://x.com/intent/tweet?text='+encodeURIComponent(text+'\n')+'&amp;url='+encodeURIComponent(SHARE_URL)+'">結果をXに投稿する</a>'+
        '<div class="two"><button class="btn sub" id="image">画像にする</button><button class="btn sub" id="copy">文をコピー</button></div>'+
        '<p class="toast" id="toast" role="status"></p>'+
      '</div>'+
      '<div class="after"><h2>金曜日の後日談</h2><div class="talk">'+portrait('shoji')+'<div class="says">'+last.lines.map(l=>'<div class="bubble">'+esc(l.text)+'</div>').join('')+'</div></div></div>'+
      '<div class="stack">'+
        '<button class="btn" id="again" data-primary>もう1週間<small>別の10問・最高 '+best+'点</small></button>'+
        '<button class="btn sub" id="switch">'+(isHard()?'ふつうの速さで、もう1週間<small>1問30秒</small>':'ハードモードで、もう1週間<small>1問15秒</small>')+'</button>'+
      '</div>'+
      '<div class="panel"><h2>1週間の答え合わせ</h2><ul class="review">'+qs.map((q,i)=>{const r=g.results[i];return '<li><strong>'+s.marks[i]+' '+esc(q.slot)+'</strong><span class="p">'+r.score+'点</span><small>'+q.day[0]+'・'+esc(Story.CALL[q.person])+'　'+(r.timeout?'回答なし':esc(num(r.value,q.unit)))+' → 実際は'+esc(num(q.truth,q.unit))+'</small></li>'}).join('')+'</ul></div>'+
      '<p class="fine">登場人物と出来事はフィクションです。実在の商品は2026年10月時点の公式税込価格、金曜のセールは架空の設定です。</p>'+
      '<p class="foot"><a href="#" id="home">はじめの画面へ</a>　<a href="../">ほかの短編ゲーム（テスト版）</a></p>'+
    '</section>';
  live.textContent='今週の成績。'+s.rank+'、平均'+s.avg+'点。';
  document.getElementById('again').onclick=()=>startWeek(g.limit);
  document.getElementById('switch').onclick=()=>startWeek(isHard()?MODES.normal:MODES.hard);
  document.getElementById('home').onclick=e=>{e.preventDefault();show('title')};
  document.getElementById('copy').onclick=()=>copy(text+'\n'+SHARE_URL);
  document.getElementById('image').onclick=()=>shareImage(s,text);
}
function toast(message){const t=document.getElementById('toast');if(t)t.textContent=message}
async function copy(text){
  try{await navigator.clipboard.writeText(text)}
  catch(e){
    const el=document.createElement('textarea');el.value=text;el.style.position='fixed';el.style.opacity='0';
    document.body.appendChild(el);el.select();
    const ok=document.execCommand('copy');el.remove();
    if(!ok)return toast('コピーできませんでした。');
  }
  toast('コピーしました。');
}

/* ---------- 共有用の画像 ---------- */
const FONT='"Hiragino Sans","Hiragino Kaku Gothic ProN","Noto Sans JP","Noto Sans CJK JP","Yu Gothic UI",sans-serif';
function wrap(c,text,width){
  const out=[];let line='';
  for(const ch of text){
    if(line&&c.measureText(line+ch).width>width&&!/[、。」』？！…ー々っゃゅょッャュョ]/.test(ch)){out.push(line);line=''}
    if(line||ch!==' ')line+=ch; // 行の頭に空白を残さない
  }
  if(line)out.push(line);
  return out;
}
const loadImage=src=>new Promise((ok,ng)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=ng;i.src=src});
async function drawImage(s){
  const W=1200,H=675,cv=document.createElement('canvas');cv.width=W;cv.height=H;
  const c=cv.getContext('2d'),font=(size,weight)=>{c.font=(weight||800)+' '+size+'px '+FONT};
  const round=(...a)=>{c.beginPath();c.roundRect?c.roundRect(...a):c.rect(...a.slice(0,4))}; // 古いSafariは角丸なし
  const box=(x,y,w,h,r,fill)=>{round(x,y,w,h,r);c.fillStyle=fill;c.fill()};
  const put=(text,x,y,color)=>{c.fillStyle=color;c.fillText(text,x,y)};
  const bg=c.createLinearGradient(0,0,W,H);bg.addColorStop(0,'#343a5e');bg.addColorStop(.6,'#181c2e');bg.addColorStop(1,'#121523');
  c.fillStyle=bg;c.fillRect(0,0,W,H);
  // 左：称号と1週間
  font(29,900);put(TITLE,52,82,'#f9f4eb');
  font(22);put('数字だけで会話を乗り切る、短編ブラウザゲーム',52,118,'#b3bccd');
  let size=60;do{font(size,900);size-=2}while(c.measureText(s.rank).width>536);
  put(s.rank,52,216,'#ffd16d');
  font(27);put(s.type,52,268,'#f9f4eb');
  font(132,900);const avg=String(s.avg);put(avg,47,418,'#f9f4eb');
  const wide=c.measureText(avg).width;font(38,900);put('点',62+wide,418,'#f9f4eb');
  font(22);put(g.week+'週目の平均'+(isHard()?'・ハードモード':''),62+wide,368,'#b3bccd');
  Story.DAYS.forEach((d,i)=>{
    const x=52+i*108;box(x,482,98,104,16,'#0f1322');
    c.textAlign='center';font(20);put(d[0],x+49,512,'#b3bccd');
    font(32);put(s.marks[i*2]+s.marks[i*2+1],x+49,560,'#fff');c.textAlign='left';
  });
  font(19,700);put('🎯ピタリ　💬空気を読んだ　🔺大きすぎ　🔻小さすぎ',52,626,'#b3bccd');
  // 右：今週の会話
  box(634,48,514,579,30,'#fcf5e6');
  const m=s.moment;
  if(m){
    font(24,900);put(m.title,668,104,'#a63d5e');
    const img=await loadImage(face(m.person));
    c.save();round(668,130,140,140,26);c.clip();c.drawImage(img,668,130,140,140);c.restore();
    font(21);put(PEOPLE[m.person].name,828,158,'#7b6a55');
    font(23,800);let qy=196;for(const l of wrap(c,m.question,284).slice(0,4)){put(l,828,qy,'#292e42');qy+=34}
    const from=Math.max(300,qy+4);
    font(33,900);
    const reply=m.reply.map(t=>wrap(c,'「'+t+'」',448)),rows=reply.flat().length;
    // 返事の行数に合わせて、余白が下に片寄らないように置く
    let ry=from+Math.max(28,(612-from-(62+rows*47+(reply.length-1)*8))/2+20);
    font(24,800);put('あなた',668,ry,'#7b6a55');font(48,900);put('「'+m.answer+'」',742,ry+4,'#292e42');
    ry+=66;font(33,900);
    for(const block of reply){for(const l of block){put(l,668,ry,'#292e42');ry+=47}ry+=8}
  }
  font(17,700);c.textAlign='right';put(SHARE_URL.replace(/^https:\/\/|\/$/g,''),1148,656,'#8f99b0');c.textAlign='left';
  return new Promise((ok,ng)=>cv.toBlob(b=>b?ok(b):ng(new Error('toBlob failed')),'image/png'));
}
async function shareImage(s,text){
  toast('画像をつくっています…');
  let blob;
  try{blob=await drawImage(s)}catch(e){return toast('画像をつくれませんでした。画面のスクリーンショットをお使いください。')}
  toast('');
  const url=URL.createObjectURL(blob),file=new File([blob],'n1-result.png',{type:'image/png'});
  const canShare=!!(navigator.canShare&&navigator.canShare({files:[file]}));
  openSheet('結果の画像',
    '<img class="shot" src="'+url+'" width="1200" height="675" alt="今週の成績の画像">'+
    '<div class="'+(canShare?'two':'stack')+'">'+(canShare?'<button class="btn" id="shareFile">共有する</button>':'')+
    '<a class="btn'+(canShare?' sub':'')+'" href="'+url+'" download="n1-result.png">保存する</a></div>'+
    '<p class="note">うまく保存できないときは、画像を長押しして保存してください。</p>',()=>URL.revokeObjectURL(url));
  const b=document.getElementById('shareFile');
  if(b)b.onclick=()=>navigator.share({files:[file],text:text+'\n'+SHARE_URL}).catch(()=>{});
}

/* ---------- 重ねて出す画面 ---------- */
let onClose=null,opener=null;
function openSheet(title,html,after){
  closeSheet();opener=document.activeElement;onClose=after||null;
  sheet.innerHTML='<div class="overlay"><div class="sheet" role="dialog" aria-modal="true" aria-label="'+esc(title)+'"><header><h2>'+esc(title)+'</h2><button class="mini" id="close">閉じる</button></header>'+html+'</div></div>';
  document.body.style.overflow='hidden';
  document.getElementById('close').onclick=closeSheet;
  sheet.firstChild.onclick=e=>{if(e.target===sheet.firstChild)closeSheet()};
  document.getElementById('close').focus({preventScroll:true});
}
function closeSheet(){
  if(!sheet.firstChild)return;
  sheet.innerHTML='';document.body.style.overflow='';
  if(onClose){onClose();onClose=null}
  if(opener&&document.contains(opener))opener.focus({preventScroll:true});
  opener=null;
}
function showLog(){
  openSheet('会話ログ','<ul class="log">'+g.results.map((r,i)=>{
    const q=g.plan.questions[i];
    return '<li><small>'+q.day+'・'+esc(Story.CALL[q.person])+'</small>'+esc(q.speech)+'<br>'+
      '実際は <b>'+esc(num(q.truth,q.unit))+'</b>（あなたの答え：'+(r.timeout?'なし':esc(num(r.value,q.unit)))+'）</li>';
  }).reverse().join('')+'</ul>');
}
app.addEventListener('click',e=>{
  const b=e.target.closest('[data-photo]');
  if(b)openSheet('参考写真','<img class="shot" src="'+esc(b.dataset.photo)+'" width="800" height="600" alt=""><p class="note">同じ種類の商品の参考写真です。実際の商品とは異なります。</p>');
});

/* ---------- キーボード ---------- */
document.addEventListener('keydown',e=>{
  if(e.isComposing||e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.key==='Escape')return closeSheet();
  if(sheet.firstChild)return;
  if(screen==='ask'){
    const k=e.key.normalize('NFKC');
    if(/^[0-9]$/.test(k)){e.preventDefault();press(k)}
    else if(k==='Backspace'){e.preventDefault();press('del')}
    else if(k==='Enter'&&!e.repeat){e.preventDefault();submit()}
    return;
  }
  // 答えた勢いのEnterで次の画面まで飛ばさない
  if(e.key==='Enter'&&!e.repeat&&Date.now()-shownAt>500&&!(e.target.closest&&e.target.closest('a,button,summary'))){
    const b=app.querySelector('[data-primary]');if(b){e.preventDefault();b.click()}
  }
});

window.N1App=Object.freeze({state:()=>({screen,typed,game:g}),drawImage:()=>drawImage(summary()),shareText:()=>shareText(summary())});
show('title');
})();
