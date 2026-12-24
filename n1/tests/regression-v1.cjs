/*
 * N1 回帰テスト（ブラウザ不要）。リポジトリのルートで： node n1/tests/regression-v1.cjs
 * 出題・採点・文章の整合だけを見る。画面の表示と操作は qa.mjs、面白さは人の試遊で確かめる。
 */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const N1=path.resolve(__dirname,'..');
for(const f of ['catalog-v1','side-questions-v1','scenario-v04','game-core'])require(path.join(N1,f+'.js'));
const {N1Core:Core,N1ScenarioV04:Story,N1SideQuestions:Side}=globalThis;
const TODAY=[2026,12,24],WEEKS=3000;
const results=[];const test=(name,fn)=>{fn();results.push(name)};

// 遊んだ人と同じ手順で、直近の商品を避けながら週を進める
const weeks=[];{
  let ids=[],kinds=[];
  for(let w=1;w<=WEEKS;w++){
    const r=Core.createRound(w,ids,kinds,TODAY);
    ids=[...Object.values(r.chosen).map(p=>p.id),...ids].slice(0,12);
    kinds=[...Object.values(r.chosen).map(p=>p.category),...kinds].slice(0,8);
    weeks.push(r);
  }
}
const all=weeks.flatMap(r=>r.plan.questions);
const before=q=>[q.slot,q.opening,q.speech,q.context,q.note,q.cardType==='none'?'':q.item,q.cardType==='none'?'':q.publicDetail].join('\n');
const samples=q=>{
  const t=q.truth,[a,b]=q.zone,xs=new Set([0,1,a-1,a,a+1,b-1,b,b+1,t-1,t,t+1,99999999]);
  for(const k of [.1,.3,.34,.36,.5,.7,.8,.9,.95,.97,1.02,1.04,1.06,1.1,1.2,1.3,1.6,2,3,3.4,3.6,10])xs.add(Math.round(t*k));
  for(const d of [-100,-80,-40,-15,-14,-5,-3,3,5,14,15,30,80])xs.add(t+d);
  if(q.type==='year')xs.add(1500).add(1700).add(TODAY[0]).add(TODAY[0]+1);
  if(q.delayMinutes)xs.add(q.delayMinutes);
  return [...xs].filter(x=>x>=0);
};

test('1週間は月〜金の10問で、同じ日に同じ人が2回出ない',()=>{
  for(const {plan} of weeks){
    assert.equal(plan.questions.length,10);
    for(let d=0;d<5;d++){
      const day=plan.questions.filter(q=>q.dayIndex===d);
      assert.equal(day.length,2);assert.notEqual(day[0].person,day[1].person);
    }
  }
});
test('「空気を読んでも100点」の問題が、どの週も8問以上ある',()=>{
  for(const {round,plan} of weeks){
    const exactOnly=plan.questions.filter(q=>q.zone[0]===q.truth&&q.zone[1]===q.truth&&q.mode==='facts').length;
    assert.ok(exactOnly<=2,'week '+round+': '+exactOnly);
  }
});
test('満点の範囲は正しい並びで、範囲内なら必ず100点、外なら99点以下（正解を除く）',()=>{
  for(const q of all){
    assert.ok(Number.isSafeInteger(q.truth)&&q.zone.every(Number.isSafeInteger)&&q.zone[0]<=q.zone[1]&&q.zone[0]>=0,JSON.stringify([q.speech,q.truth,q.zone]));
    for(const x of samples(q)){
      const r=Core.score(x,q),inside=x>=q.zone[0]&&x<=q.zone[1];
      assert.ok(r.score>=0&&r.score<=100);
      if(x===q.truth)assert.equal(r.score,100);
      else if(q.mode!=='facts'&&inside)assert.equal(r.score,100,q.speech+' '+x);
      else assert.ok(r.score<100&&r.air<100,q.speech+' '+x+' '+r.score);
    }
  }
});
test('反応：100点なら必ず好意的か「正解」。外れ・時間切れでも文が欠けない',()=>{
  const seen=new Set();
  for(const {plan} of weeks)for(const q of plan.questions){
    const key=q.speech+'|'+q.context+'|'+q.truth;if(seen.has(key))continue;seen.add(key);
    for(const x of samples(q)){
      const r=Core.score(x,q),out=Story.react(q,x,r);
      assert.ok(out.lines.length>=2&&out.lines.every(l=>l.speaker&&l.text),q.speech);
      assert.ok(!/undefined|NaN|null|\$\{|……なるほど。/.test(out.lines.map(l=>l.text).join()),q.speech+' '+x);
      if(x===q.truth)assert.equal(out.kind,'exact');
      else if(r.score===100)assert.ok(['social','near'].includes(out.kind),q.speech+' '+x+' '+out.kind);
      if(q.type==='year'&&x<=TODAY[0])assert.ok(!out.lines.some(l=>/未来/.test(l.text)),q.speech+' '+x+' は未来ではない');
    }
  }
});
test('回答前の文章に、正解・開発用の番号・崩れた文字が出ない',()=>{
  for(const q of all){
    // 時刻の「17:49」と待ち時間49分のような、偶然の一致は除く
    const text=before(q),nums=(text.replace(/\d\d:\d\d/g,'').match(/\d[\d,]*/g)||[]).map(n=>Number(n.replace(/,/g,'')));
    assert.ok(!nums.includes(q.truth),q.speech+' に正解 '+q.truth);
    assert.ok(!/undefined|NaN|null|\$\{|ヒント券|\b[IP]\d\d\b/.test(text+q.want+q.resultDetail),text);
    assert.ok(q.want&&q.slot&&q.opening.startsWith(q.day),JSON.stringify([q.slot,q.opening,q.want]));
  }
});
test('会話の数字を足し引きするだけでは答えが出ない（在庫確認だけは例外）',()=>{
  const seen=new Set();
  for(const q of all){
    if(q.theme==='I15'||seen.has(q.speech+q.context))continue;
    seen.add(q.speech+q.context);
    const n=((q.opening+q.speech+q.context).match(/\d[\d,]*/g)||[]).map(x=>Number(x.replace(/,/g,'')));
    n.push(TODAY[0]);
    const near=v=>Math.abs(v-q.truth)<=(q.type==='age'?1:0);
    for(const a of n)for(const b of n)if(a!==b||n.length===1){
      assert.ok(![a+b,a-b].some(near),q.context+' '+a+'・'+b);
      for(const c of n)assert.ok(![a+b-c,a-b+c].some(near)||c===a||c===b,q.context+' '+[a,b,c]);
      assert.ok(b>=100||!near(Math.round(a*(100-b)/100)),q.context+' '+a+'の'+b+'%引き');
    }
  }
});
test('題名と相談の中身が合っている',()=>{
  for(const q of all)if([5,7,11].includes(q.legacyIndex)&&!q.micro){
    const gift=['farewell_gift','spouse_gift'].includes(q.situationType);
    assert.equal(/プレゼント|贈り物|値踏み/.test(q.slot),gift,q.slot+' / '+q.speech);
    assert.equal(/贈|妻に/.test(q.speech),gift,q.speech);
  }
});
test('木曜と金曜の相談、月曜と金曜の買い物は同じ商品',()=>{
  for(const {plan} of weeks){
    const at=id=>plan.questions.find(q=>q.legacyIndex===id);
    assert.equal(at(7).productId,at(11).productId);assert.equal(at(1).productId,at(8).productId);
    assert.equal(at(8).truth,Math.round(at(1).truth*(100-at(8).discountRate)/100));
    // 梅田がうれしいのは、割引後ではなく、月曜に払った値段のまわり
    assert.ok(at(8).zone[0]>at(8).truth&&at(8).zone[0]<=at(1).truth&&at(8).zone[1]>=at(1).truth,JSON.stringify(at(8).zone));
  }
});
test('最初の1週間は全員同じ10問',()=>{
  const got=weeks[0].plan.questions.map(q=>[q.person,q.truth,...q.zone].join(' '));
  assert.deepEqual(got,[
    'makabe 43 35 42','umeda 59400 66000 84000','rika 28 28 45','arai 680 680 1100','souma 68 60 67',
    'makabe 133 93 133','hina 333 333 500','shoji 12980 12980 12980','umeda 35640 57000 78000','shoji 12980 7700 12000'
  ]);
});
test('有名人の年齢は、遊んだ日の満年齢になる',()=>{
  assert.equal(Story.ageOn([1979,10,30],[2026,10,29]),46);assert.equal(Story.ageOn([1979,10,30],[2026,10,30]),47);
  assert.equal(Story.ageOn([1958,7,9],[2027,7,8]),68);assert.equal(Story.ageOn([1958,7,9],[2027,7,9]),69);
});
test('一日の振り返りと後日談が、どの結果でも返る',()=>{
  const cases=[q=>q.truth,q=>q.zone[1],q=>q.truth*4,()=>null];
  for(const {plan} of weeks.slice(0,400))for(const f of cases){
    const history=plan.questions.map(q=>{const x=f(q);return {...(x===null?{score:0,air:0,exact:false,success:false,timeout:true}:Core.score(x,q)),legacyIndex:q.legacyIndex,situationType:q.situationType}});
    for(let d=0;d<4;d++){
      const day=Story.dayBreak(d,history,plan.questions);
      assert.ok(day.recaps.length===2&&day.recaps.every(x=>x.text&&!/undefined/.test(x.text)),JSON.stringify(day));
    }
    assert.ok(Story.epilogue(history).lines.every(l=>l.text));
  }
});
test('保存した条件から、同じ10問に戻せる',()=>{
  for(const r of weeks.slice(0,300)){
    const {picks,options}=JSON.parse(JSON.stringify({picks:r.picks,options:r.options}));
    assert.deepEqual(JSON.parse(JSON.stringify(Core.restorePlan(picks,options))),JSON.parse(JSON.stringify(r.plan)));
  }
});
test('小問は承認済みの8ジャンルと数値のまま',()=>{
  assert.deepEqual([...Side.APPROVED_IDS],['I12','I15','P18','P19','P20','P21','P22','P23']);
  const truth=id=>[0,1,2].map(v=>Side.pick(id,v).truth);
  assert.deepEqual(truth('I12'),[959130,764060,574003]);assert.deepEqual(truth('P18'),[12500,15000,16800]);
  assert.deepEqual(truth('P19'),[87000,140000,269000]);assert.deepEqual(truth('P20'),[680,490,477]);
  assert.deepEqual(truth('P21'),[86,125,133]);assert.deepEqual(truth('P22'),[333,634,300]);
  assert.deepEqual(truth('P23'),[683,717,1474]);
});
test('公開ページ：参照先のファイルと版数がそろっている',()=>{
  const html=fs.readFileSync(path.join(N1,'index.html'),'utf8');
  for(const m of html.matchAll(/(?:src|href)="\.\/([^"?]+)\?v=([\d.]+)"/g)){
    assert.ok(fs.existsSync(path.join(N1,m[1])),m[1]);assert.equal('v'+m[2],Core.VERSION,m[1]);
  }
  for(const key of ['og:title','og:description','og:image','og:url'])assert.ok(html.includes('property="'+key+'"'),key);
  const og=html.match(/og:image" content="[^"]*\/n1\/([^"]+)"/)[1];
  assert.ok(fs.existsSync(path.join(N1,og)),og);
  for(const id of ['makabe','umeda','arai','rika','souma','fujino','shoji','keisuke','hina'])assert.ok(fs.existsSync(path.join(N1,'assets/portraits/512',id+'.webp')),id);
});

const count=(f)=>all.filter(f).length,pct=n=>(n/all.length*100).toFixed(1)+'%';
console.log(results.map(r=>'ok  '+r).join('\n'));
console.log('\n'+WEEKS+'週・'+all.length+'問：空気でも満点 '+pct(count(q=>q.mode!=='facts'))+'／ピタリだけ満点 '+pct(count(q=>q.mode==='facts')));
const gifts=weeks.filter(r=>r.plan.questions.find(q=>q.legacyIndex===7).situationType==='spouse_gift').length;
console.log('庄司さんの相談が「妻へのプレゼント」の週 '+(gifts/WEEKS*100).toFixed(1)+'%');
