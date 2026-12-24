/* F1 v1.1.0 browser QA (replaces v016_browser_qa.cjs, whose screens no longer exist).
 * Run: node f1/tests/v110_browser_qa.cjs            (needs playwright)
 *      CHROME_PATH=/usr/bin/google-chrome F1_QA_SHOTS=/tmp/f1-qa node f1/tests/v110_browser_qa.cjs
 * Phone sizes here are Chrome with a phone-sized viewport, not real devices. */
'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),shots=process.env.F1_QA_SHOTS||path.join(os.tmpdir(),'f1-v110-qa');fs.mkdirSync(shots,{recursive:true});
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript','.jpg':'image/jpeg','.webp':'image/webp'};
const server=http.createServer((req,res)=>{
 const name=decodeURIComponent(req.url.split('?')[0]),file=path.join(root,name.endsWith('/')?name+'index.html':name);
 if(!file.startsWith(root)||!fs.existsSync(file)){res.writeHead(404).end();return}
 res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'}).end(fs.readFileSync(file));
});
let checks=0;const ok=(value,why)=>{checks++;if(!value)throw Error('F1 v110 browser #'+checks+': '+why)};
const SIZES=[[320,568],[360,640],[375,553],[390,664],[390,844],[412,780],[768,1024],[1280,800]];

async function open(browser,url,[width,height],{save,practiced=true}={}){
 const phone=width<700,context=await browser.newContext({viewport:{width,height},isMobile:phone,hasTouch:phone,locale:'ja-JP'}),page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(String(e)));page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
 page.on('dialog',d=>{errors.push('browser dialog: '+d.message());d.dismiss()});
 await page.addInitScript(([save,practiced])=>{if(sessionStorage.ready)return;sessionStorage.ready=1;if(practiced)localStorage.setItem('f1-practiced','1');if(save)localStorage.setItem('f1-v10',save)},[save||'',practiced]);
 await page.goto(url);return{page,context,errors,label:width+'x'+height};
}
const settle=page=>page.waitForTimeout(330);
// No sideways scrolling, and the button that moves the game on is inside the window.
async function fits(app,where,button){
 await settle(app.page);
 const m=await app.page.evaluate(id=>{const r=id&&document.querySelector(id)?.getBoundingClientRect();return{wide:document.documentElement.scrollWidth-innerWidth,zoom:Math.round(visualViewport.width)-innerWidth,r:r&&{t:r.top,b:r.bottom,l:r.left,x:r.right},h:innerHeight,w:innerWidth}},button);
 ok(m.wide<=0&&m.zoom===0,app.label+' '+where+': no sideways overflow '+JSON.stringify(m));
 if(button)ok(m.r&&m.r.t>=-1&&m.r.b<=m.h+1&&m.r.l>=-1&&m.r.x<=m.w+1,app.label+' '+where+': '+button+' is on screen '+JSON.stringify(m));
}
const state=page=>page.evaluate(()=>window.__F1_DEBUG__.getState());
const isShown=(page,id)=>page.locator(id+':not(.hidden)').count().then(Boolean);
async function look(page,phrase){
 const all=page.locator('#complaintBoard .complaint-focus:not(.known):not([aria-disabled])'),one=phrase?all.filter({hasText:phrase}):all;
 if(!await one.count())return false;await one.first().click();return true;
}
async function choose(page,name){
 const card=page.locator('.day-actions .action'+(name?'':':not(.idle-action)')).filter(name?{hasText:name}:{}).first();
 if(name)await page.evaluate(()=>{document.querySelector('#moreActions').open=true});
 await card.click();await page.click('#policyConfirmYes');await settle(page);
}
async function nextMorning(app,day){
 if(!await isShown(app.page,'#dayTransition'))return false;
 ok(await app.page.evaluate(()=>document.querySelector('#transitionCard').scrollTop)===0,app.label+' '+day+': morning card starts at its top');
 await app.page.click('#transitionContinue');await settle(app.page);return true;
}

(async()=>{
 await new Promise(done=>server.listen(0,'127.0.0.1',done));const url='http://127.0.0.1:'+server.address().port+'/';
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,args:['--no-sandbox']});
 try{
  // A. hidden route by taps only, at one phone size. Its saves are reused below.
  const h=await open(browser,url,[390,664]);const saves={};
  await h.page.click('#start');await h.page.click('#begin');await settle(h.page);
  await choose(h.page,'何も対策しない');await nextMorning(h,'火');
  ok(await look(h.page,'見掛けない商品')&&await look(h.page,'裏手の社'),'Both clues arrive by Tuesday');
  for(const [name,day] of [['棚の商品と仕入伝票','水'],['店舗裏手の状況','木'],['不気味な社','金'],['客がいない時間','土'],['生贄','日']]){
   await choose(h.page,name);if(day==='木')saves.morning=await h.page.evaluate(()=>localStorage.getItem('f1-v10'));await nextMorning(h,day)}
  await choose(h.page,'何も対策しない');ok(await isShown(h.page,'#dayTransition')&&(await state(h.page)).day8Active,'Eighth day opens');
  saves.day8=await h.page.evaluate(()=>localStorage.getItem('f1-v10'));
  await fits(h,'day 8 opening','#transitionContinue');await h.page.screenshot({path:path.join(shots,'day8-opening.png')});await h.page.click('#transitionContinue');
  await fits(h,'day 8');await h.page.screenshot({path:path.join(shots,'day8.png'),fullPage:true});
  await h.page.reload();await h.page.click('#resume');await settle(h.page);ok(await isShown(h.page,'#day8Panel'),'Day 8 survives a reload');
  await h.page.locator('#day8Feedback .complaint-focus').click();ok(await h.page.locator('.day8-action-card').count()===10,'Ten equal choices');
  await h.page.locator('.day8-action-card').nth(6).click();await settle(h.page);
  ok((await state(h.page)).ending==='odd_day8','Hidden ending');await fits(h,'hidden ending');await h.page.screenshot({path:path.join(shots,'ending-day8.png'),fullPage:true});
  await h.page.getByText('号外を画像にする').click();await h.page.waitForFunction(()=>document.querySelector('#shareImage').naturalWidth>0);
  ok((await h.page.evaluate(()=>{const i=document.querySelector('#shareImage');return i.naturalWidth+'x'+i.naturalHeight}))==='1200x675','Share picture is made');
  ok(!h.errors.length,'No errors on the hidden route: '+h.errors);await h.context.close();

  // B. first-time player: story, practice, a whole ordinary week, reload in the middle, the ending
  const n=await open(browser,url,[390,664],{practiced:false});
  await n.page.click('#start');await n.page.click('#begin');ok(await isShown(n.page,'#day0Panel'),'Practice comes first');
  await n.page.click('#day0Investigate');await n.page.click('#day0Apply');await n.page.click('#day0Finish');await settle(n.page);
  for(let day=1;day<=7&&await isShown(n.page,'#game');day++){
   for(let k=0;k<3;k++)await look(n.page);
   await fits(n,'day '+day);if(day===1)await n.page.screenshot({path:path.join(shots,'monday.png'),fullPage:true});
   if(day===3){const before=await state(n.page);await n.page.reload();ok((await n.page.locator('#resume').textContent()).includes('水曜日'),'Title says where the week stopped');await n.page.click('#resume');await settle(n.page);const after=await state(n.page);ok(JSON.stringify(before)===JSON.stringify(after),'Reload keeps the whole week')}
   await choose(n.page);await nextMorning(n,'day '+(day+1))}
  ok(await isShown(n.page,'#ending'),'An ordinary week reaches an ending');await fits(n,'ending');await n.page.screenshot({path:path.join(shots,'ending.png'),fullPage:true});
  await n.page.getByText('もう一度営業する').click();ok(await isShown(n.page,'#story')&&await n.page.locator('#practiceAgain').isVisible(),'Replay goes back to the choice of mode');
  ok(!n.errors.length,'No errors in an ordinary week: '+n.errors);await n.context.close();

  // C. hard mode, nothing done: the shop is closed
  const c=await open(browser,url,[390,664]);await c.page.click('#start');await c.page.click('#beginHard');await settle(c.page);
  ok(await c.page.locator('#modeTag').isVisible(),'Hard mode is labelled');
  for(let day=1;day<=7&&await isShown(c.page,'#game');day++){await choose(c.page,'何も対策しない');await nextMorning(c,'day '+(day+1))}
  ok((await state(c.page)).endingReason==='店長解任・営業停止'&&(await c.page.locator('#ending').innerText()).includes('ハードモード'),'Closed, and the report says hard mode');await c.page.screenshot({path:path.join(shots,'ending-closed.png'),fullPage:true});await c.context.close();

  // D. every size
  for(const size of SIZES){
   const a=await open(browser,url,size,{practiced:false});
   await fits(a,'title','#start');await a.page.click('#start');await fits(a,'story','#begin');await a.page.screenshot({path:path.join(shots,'story-'+a.label+'.png')});
   await a.page.click('#begin');await fits(a,'practice');await a.page.click('#day0Investigate');await a.page.click('#day0Apply');await fits(a,'practice end');await a.page.click('#day0Finish');await fits(a,'monday');
   for(let k=0;k<3;k++)await look(a.page);await a.page.evaluate(()=>scrollTo(0,0));
   if(size[0]<900)await fits(a,'monday with ideas','#jumpButton');
   await a.page.locator('.day-actions .action').first().click();await fits(a,'confirm','#policyConfirmYes');await fits(a,'confirm','#policyConfirmNo');await a.page.click('#policyConfirmYes');await fits(a,'morning','#transitionContinue');await a.page.click('#transitionContinue');
   await a.page.click('#help');await fits(a,'help');await a.page.click('#helpClose');ok(!a.errors.length,a.label+' no errors: '+a.errors);await a.context.close();
   const e=await open(browser,url,size,{save:saves.day8});await e.page.click('#resume');await fits(e,'day 8 opening','#transitionContinue');await e.page.click('#transitionContinue');await fits(e,'day 8');await e.page.screenshot({path:path.join(shots,'day8-'+e.label+'.png')});
   await e.page.locator('#day8Feedback .complaint-focus').click();await e.page.locator('.day8-action-card').first().click();await fits(e,'ending');ok(!e.errors.length,e.label+' day 8 no errors: '+e.errors);await e.context.close();
  }
  console.log('PASS F1 v1.1.0 browser QA '+checks+' checks, '+SIZES.length+' window sizes. Screenshots: '+shots);
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
