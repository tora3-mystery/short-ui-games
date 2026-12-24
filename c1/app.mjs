import {VERSION,UPDATED_JST,LIMITS,DAYS,DIRECTIVES,ENDING_META,PROFILE_TYPES,createProfile,createRun,calculate,advance,beginDay,isValidSave,SPEED_HARASSMENTS,ensureLocalPortrait} from './engine.mjs?v=1.0';

const app=document.getElementById('app');
const SAVE_KEY='arg_c1_save_v04';
const RECORD_KEY='arg_c1_records_v04';
const PREF_KEY='arg_c1_mute_v04';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const load=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}};
const persist=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value))}catch{}};
let events=[];
let run=null;
let screen='intro';
let popup='';
let modalReturnFocus=null;
let records=load(RECORD_KEY,{names:{},endings:{},plays:0});
records.names??={};records.endings??={};
for(const key of Object.keys(records.names)){if(key.endsWith('疑義')){const normal=key.slice(0,-2);records.names[normal]??={count:0};records.names[normal].count+=(records.names[key]?.count||0);delete records.names[key];}}
let muted=load(PREF_KEY,false);
let clockSelected='normal';
let toast='';
const ENDING_TOTAL=Object.keys(ENDING_META).length;
const finalCp=()=>run.cp+Number(run.specialRecognition||0);
const displayDay=()=>Math.floor((run?.index??0)/3);
const displayTime=()=>activeEvent()?.time||'09:00';
const cpRemaining=()=>Math.max(0,LIMITS.cp-run.cp);
const bossBadge=(e)=>e.actor==='boss';
const DIRECTOR_IMAGE='./assets/director.webp';
// Save-level eventPlan chooses the optional alternative. Legacy saves retain their original events.
// Small cause-and-effect callback: Wednesday reply timing informs one Thursday line.
// No new flags or scoring. Saved D3-1 logs already contain the required fields.
function thursdayChatFollowup(){
 const previous=run?.logs?.find(l=>l.id==='D3-1');
 if(!previous)return null;
 const t=previous.replyTiming;
 const mode=typeof t==='number'?(t<=2?'instant':t>20?'late':'normal'):t;
 if(!['instant','normal','late'].includes(mode))return null;
 const texts=previous.choiceId==='F'?
   {
     instant:'「昨日の連絡、どう進めればいいか少し迷っていました。今日は先に相談してもいいですか？」',
     normal:'「昨日の連絡、読まれたかどうか分からなくて少し気になっていました。今日は進め方を先に確認したいです」',
     late:'「昨日の連絡は今朝まで保留だったので、少し様子を見ていました。今日は先に段取りを確認しておきたいです」'
   }:{
     instant:'「昨日はすぐ反応があって安心しました。次もすぐ返事が来ると思って、つい頼ってしまいそうです……」',
     normal:'「昨日は落ち着いたタイミングでお返事をいただきました。次からは先に必要な時刻も伝えるようにします」',
     late:'「昨日の件は今朝まで保留になっていたので、少し進め方に迷いました。次は優先度も一緒にお伝えします」'
   };
 return {text:texts[mode]};
}
function activeEvent(){
 if(!run)return null;
 const e=events[run.index], v=e?.alternates?.[run.eventPlan?.[run.index]-1];
 const result=v?{...e,...v,id:e.id,day:e.day,alternateId:v.variantId}: {...e,alternateId:null};
 if(result.id==='D5-1'){
   result.scene=run.flags.aiVerified
     ? '火曜日に出典確認を済ませた資料は準備できている。部長から役員向けの追加数字を今朝求められた。'
     : run.flags.aiUnverified
     ? '火曜に未確認のまま進めた出典に問題が見つかった。部長から追加数字も求められ、差し戻し対応が必要だ。'
     : '部長から追加数字を要求された。火曜日の資料の出典を確認しつつ、提出範囲を整理する必要がある。';
 }
 if(result.id==='D3-2' && run.logs.some(l=>l.id==='D3-1' && l.replyTiming==='late')){
   result.scene='前のチャットは未返信のまま、別件が発生。'+result.scene;
 }
 if(result.id==='D4-1'&&run.profile.socialVoice)result.scene+=' 配属時の本人メモ：「'+run.profile.socialVoice+'」';
 result.choices=result.choices.map(c=>({...c,text:(!v&&run.choiceTextPlan?.[run.index]===1&&c.altText)?c.altText:c.text}));
 if(result.id==='D2-3'){
   const choice=result.choices.find(c=>c.id==='D');
   if(choice)choice.text=run.flags.checkAgreed
     ? '月曜に決めた確認時刻に、困りごとだけ聞く'
     : '今から本人と確認時刻を相談し、困りごとだけ聞く';
 }
 if(result.id==='D3-1'){
   const choiceB=result.choices.find(c=>c.id==='B');
   const choiceC=result.choices.find(c=>c.id==='C');
   const choiceE=result.choices.find(c=>c.id==='E');
   if(choiceB&&clockSelected!=='instant')choiceB.text='「これから見ます！ 5分で返事します！」';
   if(choiceC&&clockSelected==='late')choiceC.text='「返信が遅くなりました。確認はこの後にしてください」';
   if(choiceE&&clockSelected==='late')choiceE.text='「今からなら1時間後に見られます」';
 }
 return result;
}
function orderedChoices(e){
 const order=run.choiceOrders?.[run.index];
 if(!Array.isArray(order)||order.length!==6||new Set(order).size!==6)return e.choices;
 const m=new Map(e.choices.map(c=>[c.id,c]));
 return order.every(id=>m.has(id))?order.map(id=>m.get(id)):e.choices;
}

function save(){if(run)persist(SAVE_KEY,run);}
function storeRecords(){persist(RECORD_KEY,records);}
function restoreSaved(saved){const migrated=structuredClone(saved);migrated.version=VERSION;migrated.profileAccepted=migrated.profileAccepted??(migrated.logs.length>0||migrated.index>0);migrated.bossReports??=[];ensureLocalPortrait(migrated.profile);return migrated;}
function stat(label,value,cap,kind){return `<div class="stat ${kind}"><div class="statline"><span>${label}</span><span>${Math.min(value,cap)}/${cap}</span></div><div class="statnum mono">${value}<small style="font-size:11px;font-weight:500;color:#778a96"> / ${cap}</small></div><div class="bar"><i style="width:${Math.min(100,Math.round(100*value/cap))}%"></i></div></div>`;}
function scorePanel(){return `<div class="stats">${stat('コンプラ違反',run.cp,LIMITS.cp,'cp')}${stat('業務進捗',run.progress,LIMITS.progress,'progress')}${stat('新人の習熟',run.growth,LIMITS.growth,'growth')}</div>`;}
function statusBar(){
  const completed=run.logs.length;
  const days=['月','火','水','木','金'];
  const groups=days.map((day,d)=>{
    const steps=[0,1,2].map(k=>{
      const n=d*3+k,done=n<completed,current=n===run.index&&!done;
      const status=done?'done':current?'current':'future';
      const title=day+'曜 業務'+(k+1)+(done?'：完了':current?'：現在':'：未着手');
      return '<span class="week-step '+status+'" title="'+title+'" aria-hidden="true"></span>';
    }).join('');
    return '<div class="week-day" aria-label="'+day+'曜日の3業務"><div class="week-day-label"><span>DAY '+(d+1)+'</span><strong>'+day+'曜</strong></div><div class="week-steps">'+steps+'</div></div>';
  }).join('');
  return '<div class="daytime"><span class="day-pill">DAY '+(displayDay()+1)+' / 5</span><strong>'+DAYS[displayDay()]+'　'+displayTime()+'</strong><span class="time-extra">業務 '+(run.index%3+1)+' / 3</span></div>'
  +'<div class="progress-label"><strong>5日間 × 3業務 = 全15業務</strong><span>完了 '+completed+' / 15</span></div>'
  +'<div class="week-progress" role="img" aria-label="全15業務のうち'+completed+'業務完了。現在'+DAYS[displayDay()]+'の'+(run.index%3+1)+'番目の業務。">'+groups+'</div>'
  +'<div class="week-legend"><span><i class="done"></i>完了</span><span><i class="current"></i>現在</span><span><i class="future"></i>未着手</span></div>';
}
function topActions(){return `<div class="toolrow"><button class="quiet" data-action="show-profile">社員プロフィール</button><button class="quiet" data-action="show-notes">業務メモ</button><button class="quiet" data-action="show-archive">ハラ図鑑</button><button class="quiet" data-action="show-guide">操作説明</button></div>`;}
function intro(){
  const saved=load(SAVE_KEY,null);const canResume=isValidSave(saved,events);
  return `<div class="eyebrow">2030 / HUMAN RESOURCE MANAGEMENT SYSTEM</div>
    <h1 class="h1">適切に<br>ご対応ください。</h1>
    <p class="lead">あなたは営業企画部の課長です。今週、新しい若手社員が配属されます。<br>金曜日の役員説明までに<strong>仕事を終え、新人を育て、コンプラ違反ポイントの上限到達を回避</strong>してください。</p>
    <div class="actions">${canResume?'<button class="primary" data-action="resume">続きから再開</button>':''}<button class="${canResume?'secondary':'primary'}" data-action="start">${canResume?'最初から始める':'配属社員を確認して始める'}</button></div>
    <div class="paper spaced"><div class="panelhead"><b>管理職向け 業務指示</b><span class="tag">重要</span></div>
    <div class="quote">「新人には積極的に声をかけるように。指導は丁寧に。過干渉は厳禁。資料の遅延も認めません」<br><span class="tiny">— 営業本部 部長</span></div>
    <div class="rules"><div class="rule"><span>コンプラ違反</span><b>20 pt</b><span>到達で即呼び出し</span></div><div class="rule"><span>業務進捗</span><b>${LIMITS.progress} 以上</b><span>金曜の達成条件</span></div><div class="rule"><span>新人の習熟</span><b>${LIMITS.growth} 以上</b><span>金曜の達成条件</span></div></div>
    <p class="small" style="line-height:1.9">各場面で<strong>6つの対応</strong>から1つ選択。判定直後に新たな「○○ハラ」が派手に発表されます。<strong>認定でコンプラ違反ポイントが加算</strong>。部長指令のノルマを逃すと、その日の終業査定で再作業が発生し、進捗が下がります。<strong>疑義は原則0pt</strong>です。正式認定が<strong>3回連続するごとにコンプラ・コンボで+1pt</strong>。</p>
    <p class="privacy">架空の社内分類を風刺する作品です。現実の被害やハラスメント認定を扱う研修ではありません。記録はこの端末にのみ保存され、外部に送信されません。</p>
    </div><div class="toolrow spaced"><button class="quiet" data-action="show-archive">これまでのハラ図鑑 (${Object.keys(records.names).length}件)</button><button class="quiet" data-action="show-endings">エンディング収集 (${Object.keys(records.endings).length}/${ENDING_TOTAL})</button><button class="quiet" data-action="toggle-sound">効果音：${muted?'OFF':'ON'}</button></div>`;
}
function profileCard(p){
 const fallback=esc(p.avatar||'🧑‍💼');
 const portrait=p.photo ? `<div class="portrait face-photo" role="img" aria-label="架空の社員の合成顔写真"><span class="portrait-fallback">${fallback}</span><img src="${esc(p.photo)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.display='none'"></div>` : `<div class="portrait" role="img" aria-label="社員アイコン">${fallback}</div>`;
 const cell=(label,value,detail='')=>value?`<div class="info"><b>${label}</b>${esc(value)}${detail?`<span class="tiny">${esc(detail)}</span>`:''}</div>`:'';
 const type=p.typeName?`<span class="tag profile-type">${esc(p.typeName)}</span>`:'';
 const story=p.hobby||p.workHabit||p.weakness||p.episode;
 return `<div class="employee profile-hero">${portrait}<div><div class="tiny">本日配属・人材プロフィール</div><div class="employee-name">${esc(p.name)}</div>${type}<div class="employee-sub">${esc(p.gender)}・${esc(p.age)}歳 / 入社${p.grade}年目<br>${esc(p.previous)} → ${esc(p.department)}</div></div></div>
 <section class="profile-section"><h3>仕事で大切にしたいこと</h3><div class="profile-grid">${cell('希望するキャリア',p.ambition)}${cell('得意分野',p.skill)}${cell('本人の希望',p.socialVoice)}</div><div class="profile-message">${(Array.isArray(p.speech)?p.speech:[]).map(s=>`<p>「${esc(s)}」</p>`).join('')}</div></section>
 ${story?`<section class="profile-section"><h3>その人らしさ</h3><div class="profile-grid">${cell('趣味',p.hobby)}${cell('仕事上の癖',p.workHabit)}${cell('小さな弱点',p.weakness)}${cell('本人らしいエピソード',p.episode)}</div></section>`:''}
 <section class="profile-section"><h3>これまでの背景</h3><div class="profile-grid">${cell('大学・学部',p.university&&p.faculty?`${p.university} ${p.faculty}`:'')}${cell('部活・サークル',p.club,p.studentMemory)}${cell('性格についての自己紹介',p.temperament,p.temperamentText)}</div></section>
 <p class="tiny">顔写真は架空社員のAI生成画像です。</p>`;
}
// 記録には開発用の番号（D1-1など）ではなく、曜日と何件目かを出す
function caseName(id){const m=/^D(\d)-(\d)$/.exec(id);return m?DAYS[m[1]-1].slice(0,1)+'曜'+m[2]+'件目':esc(id);}
function profileScreen(){return `<div class="eyebrow">DAY 01 / 配属通知</div><h1 class="h2">今週の配属社員</h1><p class="lead">人材基本情報を確認してください。希望や得意分野は、今週の指導に影響します。</p><section class="paper">${profileCard(run.profile)}<div class="actions profile-actions"><button class="primary" data-action="begin">この社員を受け入れる</button><button class="quiet" data-action="reroll">別の社員を表示する</button></div></section>`;}
function directiveCompact(){const d=DIRECTIVES[displayDay()];return `<aside class="boss-mini"><span class="boss-stamp">部長指令｜当日の縛り</span><strong>進捗 ${d.progress} 以上・習熟 ${d.growth} 以上</strong><span>未達なら追加報告が発生し、進捗が減少</span></aside>`;}
function briefingScreen(){const i=displayDay(),d=DIRECTIVES[i];return `<div class="eyebrow">部長室からの通達 / 2030</div><div class="daytime large"><span class="day-pill">DAY ${i+1} / 5</span><strong>${DAYS[i]}　${d.time}</strong></div><section class="boss-directive"><div class="boss-crest">部長指令 <span>読了必須</span></div><img class="boss-photo" src="${DIRECTOR_IMAGE}" alt="部長の顔（架空人物のAI生成画像）" width="74" height="87"><h2>${esc(d.title)}</h2><p>「${esc(d.demand)}」</p><div class="boss-orders"><div><small>この日の終業までに</small><strong>業務進捗 ${d.progress} 以上</strong></div><div><small>加えて</small><strong>新人の習熟 ${d.growth} 以上</strong></div></div><p class="boss-remark">部長：「${esc(d.remark)}」</p><p class="small">どちらか一方でも目標を外すと、未達項目ごとに追加確認が発生し、仕事の進捗が減ります。部長の評価と新人への対応は別の問題です。</p></section><div class="actions"><button class="primary" data-action="begin-day">指令を確認して業務開始</button></div>`;}
function dayReviewScreen(){const i=displayDay(),r=run.bossReports?.at(-1),d=DIRECTIVES[i];if(!r)return '<p>日次査定を確認できませんでした。</p>';return `<div class="eyebrow">終業報告 / 部長からの返信</div><div class="daytime large"><span class="day-pill">DAY ${i+1} / 5</span><strong>${DAYS[i]}　18:00</strong></div><section class="boss-directive ${r.met?'boss-pass':'boss-fail'}"><div class="boss-crest">部長査定 <span>${r.met?'ノルマ達成':'追加業務発生'}</span></div><img class="boss-photo" src="${DIRECTOR_IMAGE}" alt="部長の顔（架空人物のAI生成画像）" width="74" height="87"><h2>${r.met?'「まあ、今日のところはいいだろう」':'「この数字で帰るつもりか？」'}</h2><p>提出した数字：進捗 ${r.progress} / 目標 ${d.progress}、習熟 ${r.growth} / 目標 ${d.growth}</p>${r.met?'<p>本日の部長指令はクリア。次の日の指示はさらに厳しくなります。</p>':`<p>未達の項目：${r.missing.map(esc).join('・')}。報告・指導計画の再確認が発生しました。</p><div class="score-boost boss-penalty">業務進捗 −${r.penalty}</div>`}</section><div class="actions"><button class="primary" data-action="next">翌営業日の部長指令を確認</button><button class="secondary" data-action="show-notes">対応履歴を確認</button></div>`;}
function scene(){const e=activeEvent();const dayIndex=displayDay();const isBoss=bossBadge(e);const followup=e.id==='D4-1'?thursdayChatFollowup():null;
return `<div class="panelhead scene-system"><span class="eyebrow">2030年度 人材育成支援システム</span><span class="tag">自動保存</span></div>${statusBar()}${scorePanel()}${directiveCompact()}${topActions()}
<section class="event-unit ${isBoss?'event-boss':'event-employee'}"><div class="event-type"><span>${isBoss?'⚠ 部長案件':'● 若手社員との対応'}</span><span>${DAYS[dayIndex]} ${esc(e.time||'')}</span></div>
<div class="scene-header"><img class="scene-actor-photo" src="${isBoss?DIRECTOR_IMAGE:esc(run.profile.photo||'./assets/employee-f01.webp')}" alt="${isBoss?'部長':'配属社員'}の顔（架空人物）" width="76" height="88" loading="lazy"><div class="scene-index">CASE ${run.index%3+1}</div><div class="scene-title">${esc(e.title)}</div><div class="scene-description">${esc(e.scene)}</div>${run.index<3?`<div class="cue">配属初日の確認メモ：${esc(e.cue)}</div>`:""}</div></section>
${followup?`<aside class="chat-followup" aria-label="前日のチャットを受けた新人の反応">
  <div class="chat-followup-heading"><span aria-hidden="true">✉</span> 昨日のチャットから｜木曜 10:05・新人からのメッセージ</div>
  <p>${esc(followup.text)}</p>
</aside>`:''}
<section class="paper spaced"><div class="panelhead"><strong class="small">あなたはどう対応しますか？</strong><span class="tiny">6つから1つ選択</span></div>${e.id==='D3-1'?clockWidget():''}<div class="choices">${orderedChoices(e).map((c,i)=>`<button class="choice" data-choice="${c.id}"><span class="letter">${String.fromCharCode(65+i)}</span><span>${esc(c.text)}</span></button>`).join('')}</div></section><p class="privacy">※選択後は戻せません。コンプラ違反ポイントが20に到達すると部長室に呼び出されます。</p>`;}
function clockWidget(){const choices=[['instant','通知から数秒で対応'],['normal','15分ほどで対応'],['late','翌朝まで保留']];return `<div class="clockbox"><strong class="small">社内チャット｜対応するタイミングを指定</strong><p class="clock-warning">実時間の計測はありません。先にタイミングを選び、続けて返信内容または対応を選択してください。</p><div class="clockmode">${choices.map(([value,label])=>`<button data-time="${value}" class="quiet ${clockSelected===value?'selected':''}" aria-pressed="${clockSelected===value}">${label}</button>`).join('')}</div></div>`;}
function resultScreen(){const log=run.pending;if(!log)return '<p class="error">表示できる判定がありません。</p>';
const safe=log.deltaCp===0,speedPrimary=log.speedCp>0&&log.baseCp===0;
const name=speedPrimary?log.speedName:log.name;
const keyName=log.name.replace(/疑義$/,'');
const newLabels=[keyName,...(log.speedCp>0?[log.speedName]:[])].filter(n=>records.names[n]?.count===1);
const heat=run.cp>=LIMITS.cp?'alert':run.cp>=15?'danger':run.cp>=10?'warning':'normal';
const combo=log.comboStreak??0;
const comboCp=log.comboCp??0;
return `<div class="eyebrow">DAY ${displayDay()+1}｜${DAYS[displayDay()]} ${displayTime()}　社内ハラスメント認定システム</div>
<section class="result-card ${safe?'safe':'hit'} ${heat}" aria-label="${esc(name)}の判定結果"><div class="result-confetti" aria-hidden="true">${Array.from({length:14},(_,i)=>`<i style="--k:${i};--x:${(i*37)%99}%;--d:${i%5*0.12}s"></i>`).join('')}</div>
<div class="result-symbol">${safe?'✓':'⚡'}</div><div class="reveal-kicker">${safe?'疑義の記録のみ ／ コンプラ加点なし':'H A R A S S M E N T 　D E T E C T E D'}</div>
<div class="reveal-word">${safe?'認定なし':'認 定 ！'}</div><h1 class="result-name">${esc(name)}！</h1><strong class="small">${safe?'今回は正式認定なし':'本日、新たな社内分類が記録されました'}</strong>
<p class="result-reason">${esc(speedPrimary?log.speedReason:log.reason)}</p>
${log.fitAdjustment!==0&&!log.rawName?.endsWith('疑義')?`<p class="tiny">${log.fitAdjustment<0?(log.baseCp===0?'本人の希望・得意分野と一致し、正式認定を回避。':'本人の希望・得意分野と一致し、判定が軽減。'):'本人の希望・得意分野との不一致により、正式認定のポイントが増加。'}</p>`:''}
${log.speedCp>0&&!speedPrimary?`<div class="extra-hit"><b>追撃！ ${esc(log.speedName)}：+${log.speedCp} コンプラ違反ポイント</b><p>${esc(log.speedReason)}</p></div>`:''}
${log.extraReason?`<p class="small">${esc(log.extraReason)}</p>`:''}
<div class="score-title">${safe?'疑義のみ・ペナルティ0pt':'コンプラ違反ポイント 加算'}</div><div class="score-boost ${safe?'safe':''}">+${log.deltaCp}<small> コンプラ違反pt</small></div>
<div class="limit-proximity">累積コンプラ違反 <strong>${run.cp} / ${LIMITS.cp} pt</strong>　｜　${cpRemaining()===0?'部長室へ直行':`あと ${cpRemaining()} pt でゲームオーバー`}</div>
${comboCp>0?`<div class="combo combo-bonus">🔥 ${combo}連続正式認定！ コンプラ・コンボ <strong>+${comboCp}pt</strong><small>（通常認定 +${log.deltaCp-comboCp}pt ／ コンボ +${comboCp}pt）</small></div>`:combo===2||combo%3===2?`<div class="combo combo-ready">⚡ ${combo}連続認定。次も正式認定ならコンボ +1pt！</div>`:''}
<div class="result-stats"><span>業務進捗 ${log.deltaP>=0?'+':''}${log.deltaP}</span><span>新人の習熟 ${log.deltaS>=0?'+':''}${log.deltaS}</span><span>コンプラ残り ${cpRemaining()}pt</span></div>
${newLabels.length?`<div class="collection">✦ 図鑑に新規発見：${newLabels.map(esc).join('・')}</div>`:''}</section>
<div class="actions"><button class="primary" data-action="next">${run.ending?(run.cp>=LIMITS.cp?'部長室に向かう':'最終評価を確認する'):(run.index%3===2?'終業・部長査定へ':'次の業務へ進む')}</button><button class="secondary" data-action="show-notes">これまでの対応を確認</button></div>`;}
function logLabel(l){
 if(!l.speedCp||!l.speedName)return l.name;
 return l.baseCp>0?`${l.name} ＋ ${l.speedName}`:`${l.speedName}（返信内容：${l.name}）`;
}
function logReason(l){return l.reason+(l.speedCp>0&&l.speedReason?'／'+l.speedReason:'');}
function rookieComment(){
 const g=run.growth, early=run.logs.length<15, highCp=run.cp>=15;
 let note=g<=2?'「まだ自信が持てないところも多いです。もう少し質問できると助かります……」'
   :g<=5?'「少しずつ分かってきました。今週教えていただいたことを、来週も確認してみます」'
   :g<=8?'「課長、丁寧に見てくださってありがとうございました！ 担当した部分は、少し自信がつきました」'
   :highCp?'「課長、今週はいろいろ教えてくださってありがとうございました！ 成長できた気がします。……でも、コンプラの通知はちょっと怖かったです」'
   :'「課長、今週は本当にありがとうございました！ 自分で考えて進められるようになったのは、課長のおかげです。来週も頑張ります！」';
 if(run.ending==='E07'||run.ending==='E08')note='「助けていただいてありがとうございました。ただ、次はもう少し自分でやってみたいです……」';
 if(run.ending==='E17')note='「課長、連絡がつきません。業務の引き継ぎはどうすればいいのでしょうか……」';
 if(run.ending==='E18')note='「私からお伝えしたことなのに、こんなことになるとは思いませんでした……」';
 if(run.ending==='E15')note='「課長、発表を任せてくださってありがとうございました！ 緊張しましたが、すごく自信になりました！」';
 if(early)note='「まだ週の途中なので、何がよかったのか整理できていません。ここまで教えていただいたことは覚えています」';
 if(!early&&g>=6&&!['E07','E08','E15','E17','E18'].includes(run.ending)&&run.profile.typeId){
   const thanks=PROFILE_TYPES.find(t=>t.id===run.profile.typeId)?.thanks;
   if(thanks)note=`「課長、${thanks}${highCp?' ただ、コンプラ通知が続いたことは少し気になっています。':''}」`;
 }
 const admired=run.logs.find(l=>l.id==='D4-1' && (
   (run.eventPlan?.[9]===1&&l.choiceId==='C')||(run.eventPlan?.[9]!==1&&['A','F'].includes(l.choiceId))
 ));
 const social=admired&&run.profile.socialStyle==='convivial'?'食事のことも気軽に声をかけてくださって、嬉しかったです。':'';
 const ambition=run.profile.career==='expert'?'専門分野をもっと勉強したいです。':'いつか私もチームを動かせるようになりたいです。';
 const remarks=[note.replace(/^「|」$/g,'')];
 if(!early){if(social)remarks.push(social);remarks.push(ambition);}
 return {note:'「'+remarks.join(' ')+'」'};
}
function secretEndingScreen(){
  const id=run.ending,stage=Number(run.specialStage||0),collapse=id==='E17';
  const scenes=collapse?[
    ['金曜日 17:30｜部長への最終報告','<div class="secret-message"><b>部長</b><p>「で、資料は完成したのか？ 新人の育成もできたんだろうな？」</p></div><div class="secret-alerts"><p>人事部：新たなコンプラ認定が届きました。</p><p>部長：未達理由を至急報告してください。</p><p>新人：課長、少し相談してもよろしいでしょうか。</p></div>','返信を入力する'],
    ['金曜日 17:31｜接続状況','<div class="secret-message secret-shake"><b>あなた</b><p>「もう、知るかあああああ！！！」</p></div><div class="secret-offline">業務管理システムとの接続が切断されました。</div>','翌週の連絡を見る'],
    ['翌週月曜日 09:00｜人事部からのお知らせ','<div class="secret-absence"><strong>担当者変更のお知らせ</strong><p>課長のデスクには、社員証と「探さないでください」と書かれた付箋だけが残されていた。</p><p>人事部は新たに「業務放棄誘発ハラ」を登録した。</p></div>','最終評価を確認']
  ]:[
    ['金曜日 18:15｜新人からのメッセージ',`<div class="secret-message"><b>${esc(run.profile.name)}</b><p>「課長、今週は本当にありがとうございました」</p><p>「ひとつだけ、お伝えしたいことがあって……」</p></div>`,'続きを読む'],
    ['金曜日 18:16｜未読メッセージ','<div class="secret-love"><div class="secret-heart" aria-hidden="true">♥</div><p>「仕事のことを、いつも真剣に考えてくださって……」</p><strong>「課長のことが、好きになってしまいました」</strong></div>','……えっ？'],
    ['金曜日 18:16｜人事管理システム','<div class="secret-recognition"><small>架空の社内基準による特別判定</small><strong>認 定 ！</strong><h2>恋愛感情誘発ハラ</h2><p>特別認定 ＋20 コンプラ違反pt</p><p>新人から告白を受けたことを理由に、管理システムが一方的に認定しました。</p></div><p class="secret-retort">「えっ、私、何もしてないんですが！？」</p>','最終評価を確認']
  ];
  const scene=scenes[Math.min(stage,2)];
  return `<section class="secret-ending secret-${collapse?'collapse':'confession'} secret-stage-${stage}" aria-label="隠しエンディング演出"><div class="secret-kicker">${esc(scene[0])}</div><div class="secret-content">${scene[1]}</div><div class="actions"><button class="primary" data-action="secret-next">${esc(scene[2])}</button><button class="secondary" data-action="secret-skip">演出をスキップ</button></div><p class="tiny">タップして進みます。自動では進みません。</p></section>`;
}
function endingStat(label,value,target,isCompliance=false){
 const pass=isCompliance?value<target:value>=target;
 const status=isCompliance?(pass?`残り${target-value}pt`:`規定到達 ＋${value-target}pt`)
   :(pass?`達成 ＋${value-target}`:`未達 −${target-value}`);
 return `<div class="end-score ${pass?'end-score-pass':'end-score-fail'}">
 <strong>${value}<small> / ${target}</small></strong>
 <span>${esc(label)}</span>
 <b class="end-score-status">${esc(status)}</b></div>`;
}
function bossMood(grade,ending){
 if(ending==='E17')return {key:'stunned',icon:'😵',label:'呆然'};
 if(ending==='E18')return {key:'stunned',icon:'😳',label:'驚愕'};
 const mapping={
   'S':{key:'happy',icon:'😄',label:'ご機嫌'},
   'A':{key:'pleased',icon:'🙂',label:'満足'},
   'B':{key:'neutral',icon:'😐',label:'無表情'},
   'B−':{key:'neutral',icon:'😐',label:'無表情'},
   'C':{key:'skeptical',icon:'😒',label:'不満'},
   'D':{key:'angry',icon:'😠',label:'激怒'},
   '?':{key:'stunned',icon:'😵‍💫',label:'困惑'}
 };
 return mapping[grade]||mapping['?'];
}
function endingScreen(){
  const id=run.ending||'E04';
  if(['E17','E18'].includes(id)&&Number(run.specialStage||0)<3)return secretEndingScreen();
  const [title,desc,grade]=ENDING_META[id];const failed=run.cp>=LIMITS.cp||id==='E18';const mood=bossMood(grade,id);
  const director=id==='E17'?'「君の退職届は受け取っていない。人事からは新たな分類の相談が来ている」':
    id==='E18'?'「君が告白したわけではない？ それは人事に説明してくれ。既に認定されている」':
    failed?'「君、今週いったい何件のハラスメント認定を受けたんだ！ このままでは新人を任せられん！」':
    id==='E05'||id==='E06'?'「配慮は分かった。ところで、提出資料はどこにある？」':
    ['E07','E08'].includes(id)?'「仕事はできているな。……で、新人に何を教えたんだ？」':
    '「よくやった。来週もう一人配属される。ちなみに来月から社内分類が17項目増えるそうだ」';
  return `<div class="eyebrow">2030年度 / 人事評価通知</div><div class="end-banner"><div class="tiny" style="color:#c3d1dd">ENDING ${id.slice(1)} / ${ENDING_TOTAL}</div><div class="ending-title">${esc(title)}</div><div class="grade">評価 ${esc(grade)}</div><p class="end-sub">${esc(desc)}</p></div>
  <div class="end-grid">${endingStat("コンプラ違反",finalCp(),LIMITS.cp,true)}${endingStat("業務進捗",run.progress,LIMITS.progress)}${endingStat("新人の習熟",run.growth,LIMITS.growth)}</div>
  <section class="paper"><div class="panelhead"><strong>上司からの最終講評</strong><span class="tag ${failed?'red':''}">${failed?'管理職適性再審査':'週次評価'}</span></div><div class="boss-final"><div class="boss-final-photo boss-mood-${mood.key}"><img src="${DIRECTOR_IMAGE}" alt="部長の顔写真（架空人物）" width="90" height="106"><span class="boss-expression" role="img" aria-label="部長の反応：${mood.label}" title="部長の反応：${mood.label}">${mood.icon}</span><span class="boss-mood-caption">${mood.label}</span></div><div class="boss-final-quote"><div class="quote">${director}</div><p class="small muted">配属社員：${esc(run.profile.name)} / ${esc(run.profile.ambition)}</p></div></div></section>
  <section class="paper spaced"><div class="panelhead"><strong>新人からのコメント</strong><span class="tag">習熟度 ${run.growth}</span></div><div class="employee mini-employee"><div class="portrait face-photo"><img src="${esc(run.profile.photo||'./assets/employee-f01.webp')}" alt="配属社員の顔写真" loading="lazy"></div><div><strong>${esc(run.profile.name)}</strong><p class="quote">${esc(rookieComment().note)}</p></div></div></section>
  <div class="paper spaced"><strong>今回のハラ認定履歴</strong><p class="tiny">どの対応が何点だったか、選択ごとの根拠を確認できます。</p>${id==='E18'?'<div class="history-row secret-extra"><strong>特別認定｜恋愛感情誘発ハラ ＋20pt</strong>新人から告白されたことを理由とする、架空の社内独自判定です。現実の法的なハラスメント認定ではありません。</div>':''}${run.logs.map(l=>`<details class="history-row" style="margin-top:7px"><summary><b>${caseName(l.id)}｜${esc(logLabel(l))}　コンプラ違反+${l.deltaCp}pt</b></summary><div class="small" style="padding-top:7px">対応：${esc(l.choiceText)}<br>${esc(logReason(l))}${l.extraReason?`<br>${esc(l.extraReason)}`:''}</div></details>`).join('')}</div>
  <div class="actions"><button class="primary" data-action="restart">別の社員でもう一度</button><button class="secondary" data-action="download-card">結果カードを画像保存</button><button class="secondary" data-action="share">結果を共有・コピー</button></div>
  <div class="toolrow spaced"><button class="quiet" data-action="show-archive">ハラ図鑑 (${Object.keys(records.names).length}種)</button><button class="quiet" data-action="show-endings">獲得エンディング (${Object.keys(records.endings).length}/${ENDING_TOTAL})</button><button class="quiet" data-action="intro">タイトル画面へ戻る</button></div>`;}
function showModal(type){
  const p=run?.profile;
  let title='',body='';
  if(type==='profile'){title='配属社員プロフィール';body=p?profileCard(p):'<div class="empty">まだ社員が配属されていません。</div>';}
  if(type==='guide'){title='操作説明';body=`<div class="info">5営業日×各3業務＝全15イベント（8枠にシナリオ差分あり、選択肢の並びや一部の文言も周回ごとに変化）で、6つの対応から1つずつ選びます。正式認定が3回連続するごとにコンプラ・コンボで追加+1pt（疑義はリセット）。コンプラ違反20ptで即敗北。金曜までに業務${LIMITS.progress}以上・習熟${LIMITS.growth}以上でクリア。毎朝の部長指令の数値ノルマを未達にすると、追加報告が発生し、業務進捗が減少します。選択後の結果画面で「○○ハラ」の種類と点数が表示されます。</div><p class="small">チャット返信イベントでは、実時間を測らず返信タイミングを選べます。プロフィールと業務メモはいつでも参照できます。</p><p class="privacy">スコア、名前、イベントはゲーム内のフィクションであり、現実の法的判断ではありません。</p>`;}
  if(type==='notes'){title='業務メモ';body=run?`${run.logs.length?`<div class="timeline">${run.logs.map(l=>`<div class="history-row"><strong>${caseName(l.id)}｜${esc(l.title)}　コンプラ違反+${l.deltaCp}pt</strong>${esc(l.choiceText)}<br><span class="muted">${esc(logLabel(l))}　${esc(logReason(l))}</span></div>`).join('')}</div>`:'<div class="empty">対応履歴はありません。</div>'}<hr class="sectionline"><div class="info"><b>これまでの引継ぎ事項</b>${run.flags.checkAgreed?'✓ 確認時間を合意済み<br>':'・確認時刻は未合意<br>'}${run.flags.aiVerified?'✓ AIの資料は出典検証済み<br>':run.flags.aiUnverified?'！AIの出典に未確認部分がある<br>':'・AIの出典は未確認リスクが明示されていない<br>'}${run.flags.presentationPrepped?'✓ 発表担当の準備を進めた':'・発表担当の練習は未確認'}</div>`:'<div class="empty">まだ業務履歴はありません。</div>';}
  if(type==='archive'){title='ハラ図鑑';const names=[...new Set([...events.flatMap(e=>[...e.choices,...(e.alternates||[]).flatMap(a=>a.choices)].map(c=>c.harassment.replace(/疑義$/,''))),...SPEED_HARASSMENTS,...Object.keys(records.names)])].sort((a,b)=>Number(!!records.names[b])-Number(!!records.names[a]));const found=names.filter(n=>records.names[n]).length;body=`<p class="small muted">発見 ${found} / ${names.length} 分類。認定・疑義を含めて記録。発見済みを先頭に表示します。</p><div class="timeline">${names.map(n=>{const info=records.names[n];return `<div class="history-row"><strong>${info?'✦ '+esc(n):'？？？ 未発見'}</strong>${info?`認定・疑義を含む遭遇回数：${info.count}回`:'未発見の分類'}</div>`;}).join('')}</div>`;}
  if(type==='endings'){title='エンディングコレクション';body=`<p class="small muted">${Object.keys(records.endings).length}/${ENDING_TOTAL} 種を解放</p><div class="timeline">${Object.entries(ENDING_META).map(([id,d])=>`<div class="history-row"><strong>${records.endings[id]?`${id}｜${esc(d[0])}`:`${id}｜？？？`}</strong>${records.endings[id]?esc(d[1]):'未達成のエンディング'}</div>`).join('')}</div>`;}
  modalReturnFocus=document.activeElement?.dataset?.action||null;
  popup=`<div class="overlay" id="overlay"><section class="modal" role="dialog" aria-modal="true" aria-label="${esc(title)}"><button class="modal-close" data-action="close-modal" aria-label="閉じる">×</button><h2 class="h2">${esc(title)}</h2>${body}</section></div>`;
  render(false);
  app.querySelector('.modal-close')?.focus();
}
function closeModal(){popup='';render(false);if(modalReturnFocus)app.querySelector(`[data-action="${modalReturnFocus}"]`)?.focus();modalReturnFocus=null;}
function render(scroll=true){
  if(!events.length){app.innerHTML='<div class="loading">読み込み中…</div>';return;}
  if(screen==='intro')app.innerHTML=intro();
  else if(screen==='profile')app.innerHTML=profileScreen();
  else if(run?.phase==='briefing')app.innerHTML=briefingScreen();
  else if(run?.phase==='dayReview')app.innerHTML=dayReviewScreen();
  else if(run?.phase==='scene')app.innerHTML=scene();
  else if(run?.phase==='result')app.innerHTML=resultScreen();
  else if(run?.phase==='ending')app.innerHTML=endingScreen();
  else app.innerHTML=intro();
  if(popup)app.insertAdjacentHTML('beforeend',popup);
  if(toast)app.insertAdjacentHTML('beforeend',`<div class="paper spaced" role="status">${esc(toast)}</div>`);
  if(scroll)window.scrollTo({top:0,behavior:'instant'});
}
function resetClock(){clockSelected='normal';}
function tone(safe,points=0,combo=0){if(muted)return;try{const ctx=new (window.AudioContext||window.webkitAudioContext)();let t=ctx.currentTime;
 const notes=safe?[[740,0,.09],[900,.13,.13]]:[[523,0,.10],[659,.10,.10],[784,.21,.12],[1046,.34,.20],[1318,.51,.15]];
 if(!safe&&combo>=3&&combo%3===0)notes.push([1568,.68,.21],[1760,.83,.17]);
 for(const [freq,offset,len] of notes){const o=ctx.createOscillator(),g=ctx.createGain();o.type=safe?'sine':'triangle';o.frequency.value=freq;g.gain.setValueAtTime(.0001,t+offset);g.gain.exponentialRampToValueAtTime(.07,t+offset+.025);g.gain.exponentialRampToValueAtTime(.0001,t+offset+len);o.connect(g);g.connect(ctx.destination);o.start(t+offset);o.stop(t+offset+len+.02);}
 setTimeout(()=>ctx.close(),1300);
}catch{}}
function secretTone(id,stage){
 if(muted||stage<1||stage>2)return;
 try{
   const Audio=window.AudioContext||window.webkitAudioContext;
   if(!Audio)return;
   const ctx=new Audio(),start=ctx.currentTime;
   const notes=id==='E17'
     ? (stage===1?[[210,0,.16],[150,.18,.24]]:[[250,0,.13],[160,.16,.28],[100,.48,.24]])
     : (stage===1?[[523,0,.12],[659,.14,.14],[784,.30,.20]]:[[780,0,.11],[510,.15,.12],[260,.32,.24]]);
   for(const [freq,offset,len] of notes){
     const osc=ctx.createOscillator(),gain=ctx.createGain();
     osc.type=id==='E17'?'sawtooth':stage===1?'sine':'triangle';
     osc.frequency.value=freq;
     gain.gain.setValueAtTime(.0001,start+offset);
     gain.gain.exponentialRampToValueAtTime(.045,start+offset+.025);
     gain.gain.exponentialRampToValueAtTime(.0001,start+offset+len);
     osc.connect(gain);gain.connect(ctx.destination);
     osc.start(start+offset);osc.stop(start+offset+len+.015);
   }
   setTimeout(()=>ctx.close(),1300);
 }catch{}
}
function finishRunOnce(){if(!run?.ending||run.finishedRecorded)return;run.finishedRecorded=true;records.plays++;records.endings[run.ending]=(records.endings[run.ending]||0)+1;storeRecords();save();}
function resultToText(){if(!run?.ending)return '';const d=ENDING_META[run.ending];return `適切にご対応ください。｜短編UIゲーム実験室 C1\nENDING ${run.ending.slice(1)} / ${ENDING_TOTAL}「${d[0]}」\n評価 ${d[2]}｜コンプラ違反 ${finalCp()}pt／進捗 ${run.progress}／習熟 ${run.growth}\n${d[1]}\nhttps://tora3-mystery.github.io/short-ui-games/c1/`}
async function share(){const txt=resultToText();if(!txt)return;try{if(navigator.share){await navigator.share({title:'適切にご対応ください。',text:txt});return;}if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(txt);}else{const el=document.createElement('textarea');el.value=txt;document.body.appendChild(el);el.select();document.execCommand('copy');el.remove();}toast='結果テキストをコピーしました。';}catch(e){if(e?.name!=='AbortError')toast='共有に失敗しました。画像保存をお試しください。';}render(false);}
function drawWrapped(ctx,text,x,y,maxWidth,lineHeight){let line='';for(const char of text){if(ctx.measureText(line+char).width>maxWidth){ctx.fillText(line,x,y);y+=lineHeight;line='';}line+=char;}if(line){ctx.fillText(line,x,y);y+=lineHeight;}return y;}
function downloadCard(){if(!run?.ending)return;const [title,desc,grade]=ENDING_META[run.ending];const can=document.createElement('canvas');can.width=1000;can.height=800;const ctx=can.getContext('2d');if(!ctx){toast='画像保存に対応していないブラウザです。';render(false);return;}
  ctx.fillStyle='#132d47';ctx.fillRect(0,0,1000,800);ctx.fillStyle='#b9cfe0';ctx.font='26px sans-serif';ctx.fillText('東央ソリューションズ　|　管理職人事評価 2030',68,94);
  ctx.fillStyle='#fff';ctx.font='bold 29px sans-serif';ctx.fillText(`ENDING ${run.ending.slice(1)} / ${ENDING_TOTAL}`,68,166);
  ctx.font='bold 53px sans-serif';let y=drawWrapped(ctx,title,68,253,860,67);
  ctx.fillStyle='#f5d89b';ctx.font='bold 63px sans-serif';ctx.fillText('評価 '+grade,68,y+42);
  ctx.fillStyle='#dfe9f0';ctx.font='28px sans-serif';y=drawWrapped(ctx,desc,68,y+112,860,45);
  ctx.fillStyle='#314f68';ctx.fillRect(65,530,870,130);
  ctx.fillStyle='#ffffff';ctx.font='bold 34px sans-serif';ctx.fillText(`コンプラ ${finalCp()} pt`,91,609);ctx.fillText(`進捗 ${run.progress}`,410,609);ctx.fillText(`育成 ${run.growth}`,690,609);
  ctx.fillStyle='#a9bbca';ctx.font='24px sans-serif';ctx.fillText('適切にご対応ください。｜ 短編UIゲーム実験室',68,730);
  const a=document.createElement('a');a.download=`C1_${run.ending}.png`;a.href=can.toDataURL('image/png');a.click();}
function maybeNew(){const saved=load(SAVE_KEY,null);if(isValidSave(saved,events)&&!confirm('保存中のプレイは上書きされます。新しく始めますか？'))return;run=createRun(createProfile());resetClock();screen='profile';popup='';save();render();}
app.addEventListener('click', async ev=>{
  const target=ev.target.closest('[data-action],[data-choice],[data-time]');
  if(!target){if(ev.target.id==='overlay')closeModal();return;}
  if(target.dataset.time){clockSelected=target.dataset.time;if(run?.phase==='scene'&&activeEvent()?.id==='D3-1'){run.chatTimingChoice=clockSelected;save();}render(false);return;}
  if(target.dataset.choice){if(!run||run.phase!=='scene')return;const e=activeEvent();const timing=e.id==='D3-1'?clockSelected:null;
    try{run=calculate(run,e,e.choices.find(c=>c.id===target.dataset.choice),timing);delete run.chatTimingChoice;const last=run.pending;const category=last.name.replace(/疑義$/,'');records.names[category]??={count:0};records.names[category].count++;
    if(last.speedCp>0&&last.speedName!==last.name.replace(/疑義$/,'')){records.names[last.speedName]??={count:0};records.names[last.speedName].count++;}
    storeRecords();save();finishRunOnce();resetClock();tone(last.deltaCp===0,last.deltaCp,last.comboStreak??0);render();}catch(err){toast=err.message;render(false);}return;}
  const action=target.dataset.action;
  if(action==='secret-next'||action==='secret-skip'){
    if(!run||run.phase!=='ending'||!['E17','E18'].includes(run.ending))return;
    run.specialStage=action==='secret-skip'?3:Math.min(3,Number(run.specialStage||0)+1);
    if(action==='secret-next')secretTone(run.ending,run.specialStage);
    save();render();return;
  }
  if(action==='start'||action==='restart'){maybeNew();return;}
  if(action==='intro'){screen='intro';popup='';render();return;}
  if(action==='resume'){const saved=load(SAVE_KEY,null);if(isValidSave(saved,events)){run=restoreSaved(saved);screen=run.profileAccepted?'play':'profile';resetClock();if(run.phase==='scene'&&run.index===6&&['instant','normal','late'].includes(run.chatTimingChoice))clockSelected=run.chatTimingChoice;save();render();}return;}
  if(action==='reroll'){run=createRun(createProfile());save();render();return;}
  if(action==='begin'){run.profileAccepted=true;screen='play';save();render();return;}
  if(action==='begin-day'){run=beginDay(run);save();render();return;}
  if(action==='next'){run=advance(run);save();render();return;}
  if(action.startsWith('show-')){showModal(action.slice(5));return;}
  if(action==='close-modal'){closeModal();return;}
  if(action==='toggle-sound'){muted=!muted;persist(PREF_KEY,muted);render(false);return;}
  if(action==='share'){await share();return;}
  if(action==='download-card'){downloadCard();return;}
});
document.addEventListener('keydown',ev=>{
  if(!popup)return;
  if(ev.key==='Escape'){ev.preventDefault();closeModal();return;}
  if(ev.key==='Tab'){
    const modal=app.querySelector('[role="dialog"]');if(!modal)return;
    const focusable=[...modal.querySelectorAll('button:not([disabled]),a[href],input:not([disabled]),[tabindex]:not([tabindex="-1"])')];
    if(!focusable.length){ev.preventDefault();modal.focus();return;}
    const first=focusable[0],last=focusable.at(-1);
    if(ev.shiftKey&&(document.activeElement===first||!modal.contains(document.activeElement))){ev.preventDefault();last.focus();}
    else if(!ev.shiftKey&&(document.activeElement===last||!modal.contains(document.activeElement))){ev.preventDefault();first.focus();}
  }
});

(async()=>{try{const response=await fetch('./events.json?v=0.6.2',{cache:'no-store'});if(!response.ok)throw new Error(`HTTP ${response.status}`);const json=await response.json();events=json.events;
  if(!Array.isArray(events)||events.length!==15||events.some(e=>e.choices.length!==6))throw new Error('イベント定義が不正です');
  render();}catch(err){app.innerHTML=`<div class="error"><strong>ゲームデータを読み込めませんでした。</strong><p>${esc(err.message)}</p><p>ネットワーク接続を確認してページを再読み込みしてください。</p></div>`;}})();
