/*
 * N1 ブラウザQA（Playwright）。リポジトリのルートで簡易サーバーを立ててから：
 *   python3 -m http.server 4173
 *   node n1/tests/qa.mjs            … 通常（全画面サイズで1周＋機能）
 *   node n1/tests/qa.mjs --sweep    … 上に加えて、全種類の質問を小さい画面3種で表示
 * 環境変数：PLAYWRIGHT_ENTRY / CHROME_PATH / N1_URL
 * ここで分かるのは表示と動作まで。実機の操作感と面白さは人の試遊で確かめる。
 */
const { chromium } = await import(process.env.PLAYWRIGHT_ENTRY || 'playwright').then(m => m.default || m);
const URL_ = process.env.N1_URL || 'http://127.0.0.1:4173/n1/';
const sweep = process.argv.includes('--sweep');
const checks = [], problems = [];
const ok = (name, pass, detail = '') => { checks.push(pass); console.log((pass ? 'ok   ' : 'NG   ') + name + (pass ? '' : '  ' + detail)); };
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, args: ['--no-sandbox', '--disable-background-networking', '--disable-component-update'] } : {}) });

async function open(width, height, { mobile = true, query = '', init } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
  const page = await context.newPage();
  page.on('pageerror', e => problems.push(width + 'px ' + e.message));
  page.on('console', m => { if (m.type() === 'error') problems.push(width + 'px ' + m.text()); });
  page.on('response', r => { if (r.status() >= 400) problems.push(r.status() + ' ' + r.url()); });
  if (init) await page.addInitScript(init);
  await page.goto(URL_ + query, { waitUntil: 'load' });
  return page;
}
const begin = async (page, mode = '#begin') => { await page.click('#start'); await page.click(mode); };
const type = async (page, n) => { for (const d of String(n)) await page.click(`#pad [data-key="${d}"]`); await page.click('#pad [data-key="go"]'); };
const question = page => page.evaluate(() => { const g = N1App.state().game, q = g.plan.questions[g.i]; return { truth: q.truth, zone: q.zone, speech: q.speech }; });
// 回答画面が1画面に収まり、キーが押せる大きさかを測る
const measureAsk = page => page.evaluate(() => {
  const pad = document.getElementById('pad').getBoundingClientRect(), story = document.querySelector('.story');
  const keys = [...document.querySelectorAll('#pad button')].map(b => b.getBoundingClientRect());
  return {
    speech: document.querySelector('.bubble').textContent,
    below: Math.max(Math.round(pad.bottom - innerHeight), Math.min(1, document.documentElement.scrollHeight - innerHeight)), wide: document.documentElement.scrollWidth - innerWidth,
    hidden: story.scrollHeight - story.clientHeight,
    key: Math.floor(Math.min(...keys.map(k => Math.min(k.width, k.height)))),
    broken: [...document.images].filter(i => i.complete && !i.naturalWidth).map(i => i.src)
  };
});
const measureResult = page => page.evaluate(() => {
  const r = s => document.querySelector(s).getBoundingClientRect(), box = r('.scale');
  const tags = [...document.querySelectorAll('.ruler .tag')].map(t => t.getBoundingClientRect());
  return {
    wide: document.documentElement.scrollWidth - innerWidth, score: Math.round(r('.verdict').bottom), view: innerHeight,
    outside: tags.some(t => t.left < box.left || t.right > box.right), text: document.querySelector('.result').innerText
  };
});
async function week(page, pick, hook) {
  for (let i = 0; i < 10; i++) {
    await page.click('#listen');
    if (hook) await hook(i);
    const q = await question(page);
    await type(page, pick(q, i));
    await page.waitForSelector('#next');
    await page.click('#next');
    if (i % 2 && i < 9) await page.click('#tomorrow');
  }
  await page.waitForSelector('.end');
}

/* 1. 画面サイズごとに1周 */
for (const [w, h, mobile] of [[320, 568, true], [360, 640, true], [375, 553, true], [390, 664, true], [412, 780, true], [768, 1024, true], [1280, 800, false]]) {
  const page = await open(w, h, { mobile }); const asks = [];
  const start = await page.evaluate(() => { const b = document.getElementById('start').getBoundingClientRect(); return { bottom: b.bottom, view: innerHeight, wide: document.documentElement.scrollWidth - innerWidth }; });
  ok(`${w}×${h} スタートが最初から見える`, start.bottom <= start.view && start.wide <= 0, JSON.stringify(start));
  await page.click('#start'); await page.waitForTimeout(2200);
  const tale = await page.evaluate(() => {
    const t = document.querySelector('.tales'), bottom = Math.max(...['begin', 'hard'].map(id => document.getElementById(id).getBoundingClientRect().bottom));
    return { below: Math.round(bottom - innerHeight), hidden: t.scrollHeight - t.clientHeight, picture: Math.round(document.querySelector('.koma').getBoundingClientRect().height), wide: document.documentElement.scrollWidth - innerWidth, broken: [...document.images].filter(i => !i.naturalWidth).length };
  });
  ok(`${w}×${h} あらすじと2つのボタンが1画面に収まる`, tale.below <= 0 && tale.hidden <= 0 && tale.picture >= 88 && tale.wide <= 0 && !tale.broken, JSON.stringify(tale));
  await page.click('#begin');
  await week(page, (q, i) => i % 2 ? q.truth : q.zone[1], async () => asks.push(await measureAsk(page)));
  ok(`${w}×${h} 回答画面が1画面に収まる（10問）`, asks.every(a => a.below <= 0 && a.wide <= 0 && a.key >= 40 && !a.broken.length), JSON.stringify(asks.filter(a => a.below > 0 || a.wide > 0 || a.key < 40 || a.broken.length)));
  const end = await page.evaluate(() => ({ card: Math.round(document.querySelector('.card').getBoundingClientRect().height), wide: document.documentElement.scrollWidth - innerWidth }));
  ok(`${w}×${h} 成績画面が横にはみ出さない`, end.wide <= 0, JSON.stringify(end));
  await page.context().close();
}

/* 2. 時間切れ・タイマー */
{
  const page = await open(390, 664);
  await begin(page, '#hard'); await page.click('#listen');
  const first = parseFloat(await page.textContent('#clock b'));
  ok('ハードモードは15秒から始まる', first <= 15 && first > 13.5, String(first));
  await page.evaluate(() => { const now = Date.now; Date.now = () => now() + 16000; });
  await page.waitForSelector('#next');
  const text = await page.innerText('.result');
  ok('時間切れは0点で、次へ進める', /時間切れ/.test(text) && /\b0点/.test(text.replace(/\n/g, '')), text.slice(0, 80));
  await page.context().close();
}
{
  const page = await open(390, 664);
  await begin(page, '#hard'); await week(page, q => q.truth);
  ok('ハードモードの成績には、そう書いてある', /ハードモード/.test(await page.innerText('.card')) && /ハードモード/.test(await page.evaluate(() => N1App.shareText())));
  await page.click('#switch');
  ok('成績画面から、もう片方の速さで続けられる', (await page.evaluate(() => N1App.state().game.limit)) === 30000);
  await page.context().close();
}

/* 3. 途中で閉じても、同じ問題から再開できる */
{
  const page = await open(390, 664);
  await begin(page);
  for (let i = 0; i < 3; i++) { await page.click('#listen'); await type(page, 30 + i); await page.click('#next'); if (i % 2) await page.click('#tomorrow'); }
  const before = await question(page);
  await page.reload({ waitUntil: 'load' });
  ok('再読み込みすると「続きから」が出る', await page.isVisible('#resume'));
  await page.click('#start'); await page.click('#back');
  ok('あらすじを開いて題名にもどっても、続きは消えない', await page.isVisible('#resume'));
  await page.click('#resume');
  const after = await page.evaluate(() => { const g = N1App.state().game; return { n: g.results.length, speech: g.plan.questions[g.i].speech, truth: g.plan.questions[g.i].truth, week: g.week }; });
  ok('回答済みの3問を保ったまま、4問目に戻る', after.n === 3 && after.week === 1 && after.speech === before.speech && after.truth === before.truth, JSON.stringify(after));
  await page.click('#listen');
  await page.reload({ waitUntil: 'load' });
  ok('回答中に閉じても、その問題からやり直せる', (await page.innerText('#resume')).includes('4問目'));
  await page.context().close();
}

/* 4. キーボードと入力の端の動き */
{
  const page = await open(1280, 800, { mobile: false });
  for (const next of ['#begin', '#listen', '#pad']) { await page.waitForTimeout(550); await page.keyboard.press('Enter'); await page.waitForSelector(next); }
  await page.keyboard.press('Enter');
  ok('何も入れずに答えても、進まない', await page.isVisible('#pad'));
  await page.keyboard.type('4x2');
  ok('数字キーで入力できる（文字は無視）', (await page.textContent('#typed')) === '42');
  await page.keyboard.press('Backspace'); await page.keyboard.type('1'); await page.keyboard.press('Enter'); await page.waitForSelector('#next');
  await page.keyboard.press('Enter');
  ok('答えた直後のEnterでは、結果を読み飛ばさない', await page.isVisible('#next'));
  await page.waitForTimeout(550); await page.keyboard.press('Enter'); await page.waitForSelector('#listen'); await page.click('#listen');
  const keys = async list => { for (const k of list) await page.click(`#pad [data-key="${k}"]`); return page.textContent('#typed'); };
  ok('「6」「万」で60,000', (await keys(['6', 'man'])) === '60,000');
  ok('9桁以上は入らない', (await keys(['0', '00', '0', '5'])).replace(/,/g, '').length <= 8);
  ok('Cで消える・先頭に0だけは並ばない', (await keys(['clear', '00', '0', '0', '7'])) === '7');
  await page.context().close();
}

/* 5. 会話ログ・参考写真・共有 */
{
  const page = await open(390, 664);
  await begin(page); await page.click('#listen'); await type(page, 52); await page.click('#next');
  await page.click('#log');
  ok('会話ログに、前の答えと実際の数字が残る', /43歳/.test(await page.innerText('.sheet')) && /52歳/.test(await page.innerText('.sheet')));
  await page.click('#close'); await page.click('#listen'); await page.click('[data-photo]');
  ok('参考写真が開いて、閉じられる', await page.isVisible('.sheet .shot'));
  await page.click('#close'); await type(page, 45000); await page.click('#next'); await page.click('#tomorrow');
  for (let i = 2; i < 10; i++) { const q0 = await page.click('#listen').then(() => question(page)); await type(page, q0.zone[0]); await page.click('#next'); if (i % 2 && i < 9) await page.click('#tomorrow'); }
  await page.waitForSelector('.end');
  const share = await page.evaluate(async () => {
    const url = new URL(document.getElementById('post').href), text = url.searchParams.get('text');
    // Xの数え方：半角1・全角と絵文字2・URLは23
    const weight = [...text].reduce((n, c) => n + (c.codePointAt(0) <= 0x10ff ? 1 : 2), 0) + 23;
    const blob = await N1App.drawImage(), bitmap = await createImageBitmap(blob);
    return { host: url.host + url.pathname, link: url.searchParams.get('url'), text, weight, size: [bitmap.width, bitmap.height], kb: Math.round(blob.size / 1024) };
  });
  ok('Xの投稿画面へのリンクが正しい', share.host === 'x.com/intent/tweet' && share.link === 'https://tora3-mystery.github.io/short-ui-games/n1/', JSON.stringify(share));
  ok('投稿文が280字（X換算）以内', share.weight <= 280, String(share.weight));
  ok('共有画像が1200×675でできる', share.size.join() === '1200,675' && share.kb < 5000, JSON.stringify(share.size));
  await page.click('#image'); await page.waitForSelector('.sheet .shot');
  ok('共有画像の画面が開く', await page.isVisible('.sheet a[download]'));
  await page.click('#close'); await page.click('#again');
  ok('もう1週間で、2週目の別の問題になる', (await page.evaluate(() => N1App.state().game.week)) === 2);
  await page.context().close();
}

/* 6. 端末に保存できない・壊れている場合 */
for (const [name, init] of [
  ['保存できない環境でも遊べる', () => { Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } }); }],
  ['保存データが壊れていても遊べる', () => { localStorage.setItem('n1_v1', '{"save":{"version":"v1.0.0","results":[{}],"picks":null},"products":5,"weeks":"x"'); }],
  ['保存データの中身がおかしくても遊べる', () => { localStorage.setItem('n1_v1', '{"save":{"version":"v1.0.0","results":[{}],"picks":null,"options":{}},"products":5,"weeks":"x"}'); }]
]) {
  const page = await open(390, 664, { init });
  await begin(page); await page.click('#listen'); await type(page, 40);
  ok(name, await page.isVisible('#next'));
  await page.context().close();
}

/* 7. 全種類の質問を、小さい画面で実際に表示する */
if (sweep) for (const [w, h] of [[320, 568], [375, 553], [390, 664]]) {
  const page = await open(w, h), bad = [], scroll = [];
  await begin(page); await page.click('#listen'); await type(page, 40); await page.waitForSelector('#next');
  const total = await page.evaluate(() => {
    const seen = new Map(); let ids = [], kinds = [];
    for (let n = 1; n <= 1500; n++) {
      const r = N1Core.createRound(n, ids, kinds, [2026, 12, 24]), c = Object.values(r.chosen);
      ids = [...c.map(p => p.id), ...ids].slice(0, 12); kinds = [...c.map(p => p.category), ...kinds].slice(0, 8);
      for (const q of r.plan.questions) if (!seen.has(q.speech + q.item)) seen.set(q.speech + q.item, q);
    }
    window.pool = [...seen.values()]; return window.pool.length;
  });
  for (let k = 0; k < total; k++) {
    // 2問目の枠に、調べたい質問を差し込んで本物の画面を出す
    await page.evaluate(k => { const g = N1App.state().game; g.i = 0; g.results.length = 1; g.plan.questions[1] = window.pool[k]; document.getElementById('next').click(); document.getElementById('listen').click(); }, k);
    const a = await measureAsk(page);
    if (a.below > 0 || a.wide > 0 || a.key < 40) bad.push(a);
    if (a.hidden > 0) scroll.push(a.hidden + 'px ' + a.speech);
    const q = await question(page), x = [q.zone[0], q.truth, q.zone[1] * 3, Math.floor(q.truth / 4)][k % 4];
    await page.evaluate(x => { for (const d of String(x)) document.querySelector(`#pad [data-key="${d}"]`).click(); document.querySelector('#pad [data-key="go"]').click(); }, Math.min(x, 99999999));
    const r = await measureResult(page);
    if (r.wide > 0 || r.outside || /undefined|NaN/.test(r.text)) bad.push({ speech: q.speech, wide: r.wide, outside: r.outside });
  }
  ok(`${w}×${h} 全${total}種類の質問と結果が崩れない`, !bad.length, JSON.stringify(bad.slice(0, 4)));
  console.log(`     会話文が欄内スクロールになる質問 ${scroll.length}/${total}` + (scroll.length ? '（最大 ' + scroll.sort((p, q) => parseInt(q) - parseInt(p))[0] + '）' : ''));
  await page.context().close();
}

ok('ページのエラー・読み込み失敗が0件', !problems.length, problems.slice(0, 5).join(' | '));
await browser.close();
console.log(`\n${checks.filter(Boolean).length}/${checks.length} 項目`);
process.exit(checks.every(Boolean) ? 0 : 1);
