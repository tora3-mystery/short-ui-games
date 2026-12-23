/*
 * N1 game core — 出題の組み立てと採点。DOMと端末保存には触れない。
 * 読み込み順：catalog-v1.js → side-questions-v1.js → scenario-v04.js → game-core.js
 */
(function(root){
'use strict';
const window=root;
const VERSION='v1.0.0', PRICE_DATE='2026-10-26';
const fmt=n=>new Intl.NumberFormat('ja-JP').format(n);
const official=(name,price,url,emoji,detail)=>({name,price,url,emoji,detail,official:true});
const prices={
 cloth:official('Apple ポリッシングクロス',1580,'https://www.apple.com/jp/shop/product/mlh74fe/a/','🧽','Apple純正の画面用クリーニングクロス／税込・通常表示価格'),
 mug:official('Snow Peak チタンシングルマグ450／MG-143',3520,'https://ec.snowpeak.co.jp/item/SNP0117A0185','☕','チタン製・450ml／税込・公式掲載価格'),
 scissors:official('コクヨ サクサ チタン・グルーレス刃／HSM-PTA100D',1540,'https://www.kokuyo-shop.jp/sc/ProductDetail.aspx?pcd=4901480395548','✂️','ブラック・JAN 4901480395548／税込・公式販売価格'),
 toraya:official('とらや 小形羊羹 5本入',1782,'https://checkout.toraya-group.co.jp/products/box-yokan-petite_boxof5','🎁','5本詰合せ／税込・公式掲載価格'),
 yokumoku:official('ヨックモック シガール 20本入',1998,'https://yokumoku.co.jp/products/1010011201030','🍪','20本入・通常品／税込・公式掲載価格'),
 kinto:official('KINTO SCS-S03 マグ 320ml',2200,'https://kinto.co.jp/products/20754','☕','320ml／税込・公式掲載価格'),
 hario:official('HARIO×たち吉 V60透過ドリッパー02 伝統釉・織部',11000,'https://shop.hariocorp.co.jp/products/t-vdt-02-ob','🍵','型番T-VDT-02-OB／税込・公式掲載価格'),
 ikea:official('IKEA LACK サイドテーブル 白 35×35cm',999,'https://www.ikea.com/jp/ja/p/lack-side-table-white-10514792/','🪑','商品番号105.147.92／税込・公式掲載価格。店舗により異なる場合あり'),
 car:official('トヨタ カローラ G（2WD）',2745600,'https://toyota.jp/corolla/grade/','🚗','1.8Lハイブリッド・G・2WD／メーカー希望小売価格（税込）。オプション・税金・諸費用別'),
 toaster:official('BALMUDA The Toaster 2026年モデル／KTT02JP',39600,'https://www.balmuda.com/jp/news/3800','🍞','KTT02JP／税込・メーカー公表価格'),
 stand:official('KINTO SCS-S04 ブリューワースタンドセット 2cups',14300,'https://kinto.co.jp/products/27572','☕','No.27572・2cups／税込・公式掲載価格')
};
// 公開データによる事前スクリーニング：ブランド・ジャパン2026一般生活者編の総合力TOP50。
// 注意：総合力順位は「認知率」ではない。正式な採用は別途、プレイヤー対象の純粋想起/助成認知調査で確認する。
const BRAND_STRENGTH_RANK={Apple:18,SONY:10,Nintendo:12,MUJI:5,TOYOTA:26};
const vetted={
 cloth:{...prices.cloth,brand:'Apple'},
 adapter:{...official('Apple 20W USB-C電源アダプタ／MWVV3AM/A',2780,'https://www.apple.com/jp/shop/product/mwvv3am/a/20w-usb-c%E9%9B%BB%E6%BA%90%E3%82%A2%E3%83%80%E3%83%97%E3%82%BF','🔌','20W・USB-C／Apple公式税込価格'),brand:'Apple'},
 sony:{...official('SONY ワイヤレスヘッドホン WH-1000XM6 ブラック',59400,'https://www.sony.jp/headphone/products/WH-1000XM6/','🎧','ノイズキャンセリング・ブラック／ソニーストア税込表示価格。メーカー希望小売価格はオープン価格'),brand:'SONY',sceneOverrides:{shoji:'spouse_gift'}},
 alarmo:{...official('任天堂 ニンテンドーサウンドクロック Alarmo',12980,'https://store-jp.nintendo.com/item/hardware-accessory/VM_CLO_S_RAAAA','⏰','モーションセンサー搭載の目覚まし時計／任天堂公式税込価格'),brand:'Nintendo'},
 eraser:{...official('無印良品 消しゴム 黒・大／76726029',80,'https://www.muji.com/jp/ja/store/cmdty/detail/4548076726029','⬛','黒・大／商品番号76726029／無印良品公式通常税込価格。期間限定会員割引は適用しない'),brand:'MUJI'},
 mugMuji:{...official('無印良品 日常の器 マグカップ グレー／約380mL',690,'https://www.muji.com/jp/ja/store/cmdty/detail/4550583444518','☕','グレー・約380mL／商品番号83444518／無印良品公式税込単品価格。まとめ買い割引は不適用'),brand:'MUJI'},
 diffuser:{...official('無印良品 コードレス超音波アロマディフューザー MJ-CAD2',3990,'https://www.muji.com/jp/ja/store/cmdty/detail/4550583648824','💡','商品番号83648824・タンク120mL／公式通常税込価格。会員割引は不適用'),brand:'MUJI'},
 car:{...prices.car,brand:'TOYOTA'}
};
function knownBrand(item){return !!(item&&BRAND_STRENGTH_RANK[item.brand]&&BRAND_STRENGTH_RANK[item.brand]<=50)}
const buy=[{...vetted.adapter,discount:25,net:2085},{...vetted.alarmo,discount:30,net:9086},{...vetted.sony,discount:40,net:35640}];
const q3Products=[vetted.cloth,vetted.eraser,vetted.adapter];
const q6Products=[vetted.mugMuji,vetted.diffuser,vetted.cloth];
const q7Products=[vetted.car,vetted.alarmo,vetted.eraser];
const q8Products=[vetted.sony,vetted.alarmo,vetted.diffuser];
// A single factual database feeds role-specific question selection.
// Legacy illustrations are provisional reference visuals until Work provides category masters.
const productCatalog=(()=>{
 const api=window.N1Catalog;
 return [
  api.normalizeLegacy('apple-adapter',vetted.adapter,'charger',['buy','fact','present']),
  api.normalizeLegacy('nintendo-alarmo',vetted.alarmo,'clock',['buy','fact','present']),
  api.normalizeLegacy('sony-wh1000xm6',vetted.sony,'headphones',['buy','fact','present']),
  api.normalizeLegacy('apple-polishing',vetted.cloth,'paper',['fact','gift']),
  api.normalizeLegacy('muji-eraser-black-large',vetted.eraser,'eraser',['fact']),
  api.normalizeLegacy('muji-mug-gray',vetted.mugMuji,'mug',['fact','gift','present']),
  api.normalizeLegacy('muji-diffuser',vetted.diffuser,'diffuser',['fact','gift','present']),
  api.normalizeLegacy('toyota-corolla',vetted.car,'car',['fact']),
  ...api.confirmedAdditions,
  ...api.mixedBrandAdditions
 ];
})();

if([buy,q3Products,q6Products,q7Products,q8Products].flat().some(x=>!knownBrand(x)))throw new Error('Brand screening failed');
const landmarks=[
 {name:'東京駅（開業年）',price:1914,emoji:'🚉',url:'https://www.jreast.co.jp/estation/station/info.aspx?StationCd=1039',detail:'1914年12月20日開業（JR東日本）'},
 {name:'国会議事堂（竣工年）',price:1936,emoji:'🏛️',url:'https://www.sangiin.go.jp/japanese/goiken_gositumon/faq/index.html',detail:'1936年11月に竣工（参議院）'},
 {name:'東京タワー（竣工年）',price:1958,emoji:'🗼',url:'https://www.japantowers.jp/tokyo_tower/',detail:'1958年12月23日に竣工（全日本タワー連盟）'}
];
const celebrities=[
 {name:'阿部寛さん',age:62,year:1964,url:'https://site.official.jp/AbeHiroshi/'},
 {name:'ヒロミさん',age:61,year:1965,url:'https://www.talent-databank.co.jp/search/profile/2000042632'},
 {name:'浜田雅功さん',age:63,year:1963,url:'https://profile.yoshimoto.co.jp/talent/detail?id=252'}
];
const days=['月曜日','月曜日','火曜日','火曜日','水曜日','水曜日','木曜日','木曜日','金曜日','土曜日','土曜日','日曜日'];
const people=['makabe','umeda','arai','rika','souma','fujino','arai','shoji','rika','keisuke','hina','shoji'];
const sceneOpenings=['出勤途中、たまたま真壁先輩とばったり出会った。立ち話の途中で、突然こちらを見つめてきた。','オフィスに着くと、梅田が新しい買い物を得意げに披露している。','火曜日の休憩時間。新井がスマホに商品ページを表示してきた。','夕方、待ち合わせに遅れてカフェに駆け込む。梨花の目が笑っていない。','水曜日。久しぶりに会った相馬さんが、テレビで見かけた有名人の話を始めた。','ランチの席で、藤野さんが送別会の贈り物について相談してきた。','木曜日。新井が「これはもっと難しいですよ」と別の商品を出してきた。','廊下で経理の庄司さんに呼び止められた。珍しくプレゼントの相談らしい。','金曜日。梨花から「梅田さんのあれ、見つけた」とメッセージが届いた。','土曜日の街歩き。圭介が目の前の建物を指さした。','土曜日の午後。後輩の陽菜が、さっき起きたちょっとした愚痴を話し始めた。','日曜日。庄司さんから再び連絡。木曜日の品物を持ってきたらしい。'];
const slots=[
 'いくつに見えますか？','お得な買い物','それ、何円？','遅刻は何分？','同い年の有名人','贈答品の値踏み',
 '値段の幅がすごい','妻へのプレゼント','ネットではいくら？','建物は何年？','大人に見られたい','最後の値踏み'
];
const sourceFor=(thing)=>thing&&thing.url?thing.url:null;
function build(i,k,picks){
 const p=buy[picks[1]],gift=q8Products[picks[7]];
 const obj={i,day:days[i],person:people[i],slot:slots[i],opening:sceneOpenings[i],unit:'円',type:'yen',min:1,max:99999999,source:null,sourceLabel:'',hint:'',pre:'',context:'',emoji:'🔢',item:'',detail:'',spec:'',mode:'social'};
 const put=o=>Object.assign(obj,o);
 if(i===0){const age=[43,42,44][k],year=[2005,2006,2004][k];put({unit:'歳',type:'age',min:1,max:120,truth:age,zone:[age-5,age-2],item:'真壁先輩の年齢',emoji:'🎂',speech:'私、何歳くらいに見える？',context:'真壁「大学を卒業して、'+year+'年に22歳で入社したの。今は2026年で、今年の誕生日も過ぎたわ。若く見えるのは嬉しいけど、露骨なお世辞は嫌いよ」',hint:'入社年は'+year+'年、入社当時22歳。実年齢を計算してから、少しだけ若く答える余地がある。',explain:'若く見られたい。でも露骨なお世辞は逆効果。'});}
 if(i===1){put({truth:p.price,zone:[Math.round(p.price*1.25),Math.round(p.price*2)],item:p.name,emoji:p.emoji,spec:p.detail,detail:p.detail,source:p.url,speech:'これ、いくらだったと思う？',context:'梅田「'+p.name+'だよ。公式で買ったんだけど、見た目よりずっと良い感じでさ。これならいい買い物でしょ？」。梅田は価格以上の価値があると思っている。',hint:'商品名・型番・素材を確認しよう。公式価格より少し高く見積もると、梅田は満足しやすい。',explain:'購入額は当時のメーカー・ブランド公式税込通常価格。高く見積もると梅田の買い物自慢が成立する。',pre:'月曜の自慢話'});}
 if(i===2){const item=q3Products[k];put({truth:item.price,zone:[item.price,item.price],item:item.name,emoji:item.emoji,source:item.url,detail:item.detail,spec:item.detail,speech:'この商品の公式税込価格、いくらだと思います？',context:'新井「'+item.name+'だよ。型番と仕様を見て予想してね。セールやポイント還元は関係なし！」',hint:'ブランド・型番・容量を確認しよう。公式の通常税込価格が正解。',explain:'メーカー・ブランド公式サイトの税込通常表示価格を採用。',mode:'facts'});}
 if(i===3){const truth=[19,27,34][k];put({type:'min',unit:'分',min:0,max:1440,truth,zone:[truth,truth+4],item:'待ち合わせの遅刻',emoji:'⌚',speech:'私、何分待ったと思う？',context:'約束は18:00。到着時刻は'+['18:19','18:27','18:34'][k]+'。梨花はスマホの時計を指さしている。',hint:'待ち時間＝到着時刻−18:00。少なく申告すると火に油。',explain:'不満を過小評価しないこと。現実の待ち時間が計算できる。'});}
 if(i===4){const c=celebrities[k];put({type:'age',unit:'歳',min:1,max:120,truth:c.age,zone:[c.age,c.age],item:c.name+'と同い年',emoji:'🎤',speech:'私、今年何歳になったと思う？ 実は'+c.name+'と同い年なの。',context:'相馬「'+c.name+'と同い年なのよ。今までいろんな時代を見てきたわ。昭和の終わりには、もう社会人になっていたのよ」。2026年10月の会話。',hint:['阿部寛さんは「TRICK」のずっと前からモデルとして活動していた人。今は還暦を過ぎた世代。','ヒロミさんは昭和の終わりから芸能活動をしている。今は還暦を過ぎた世代。','浜田雅功さんは1980年代前半に芸人として活動を始めた。今は還暦を過ぎた世代。'][k],source:c.url,detail:'2026年10月26日時点の満年齢',explain:'有名人の生年から実年齢を推理。無理なお世辞は不要。',mode:'facts'});}
 if(i===5){const item=q6Products[k];put({truth:item.price,zone:[Math.round(item.price*.65),Math.round(item.price*.85)],item:item.name,emoji:item.emoji,source:item.url,detail:item.detail,spec:item.detail,speech:'送別会の贈り物にこれ、どうです？ いくらくらいに見えます？',context:'藤野は「もらった人がお返しを気にしない程度の品にしたい」と考えている。',hint:'相手に気を遣わせたくないので、高額すぎる印象は避けたい。ただし安物扱いも困る。',explain:'公式価格と、贈る相手が受け取る印象は別の数字。'});}
 if(i===6){const item=q7Products[k];put({truth:item.price,zone:[item.price,item.price],item:item.name,emoji:item.emoji,source:item.url,detail:item.detail,spec:item.detail,speech:'こっちの公式価格は何円だと思います？',context:k===0?'トヨタ カローラ G・2WD、メーカーオプションなし。車両本体のメーカー希望小売価格（税込）だけを当てよう。':k===1?'赤い円筒形の目覚まし時計。モーションセンサーを搭載した任天堂のAlarmoだ。':'無印良品の黒い大型消しゴム。商品番号までカードに書かれている。',hint:k===0?'車はグレード・駆動方式の指定が肝心。登録諸費用やオプションは含めない。':k===1?'ゲームのアラーム音と動き検知機能を備えた、任天堂の公式ハードウェア。':'期間限定会員割引ではなく、黒・大の通常税込単品価格を当てよう。',explain:'メーカー・ブランド公式サイトの税込価格。',mode:'facts'});}
 if(i===7){put({truth:gift.price,zone:[gift.price,gift.price],item:gift.name,emoji:gift.emoji,source:gift.url,detail:gift.detail,spec:gift.detail,speech:'妻へのプレゼントを検討中でして。これ、公式価格はいくらだと思います？',context:'庄司は価格をちゃんと把握してから選びたいようだ。型番・容量まで確認している。',hint:'メーカー公式の税込通常価格。割引価格ではない。',explain:'プレゼント候補としてのメーカー公式価格。日曜日にもう一度出てくる。',mode:'facts'});}
 if(i===8){put({truth:p.net,zone:[p.net,p.net],item:p.name+'の別店舗価格',emoji:p.emoji,spec:p.detail,speech:'月曜の梅田さんが買った'+p.name+'、今ネットでいくらだと思う？',context:'同じ型番の商品に、架空の別店舗で「公式価格'+fmt(p.price)+'円から'+p.discount+'%オフ」の広告。梅田は公式価格で買っていた。',hint:'公式価格'+fmt(p.price)+'円×（100−'+p.discount+'）%。これは架空のセールであり、正規メーカー価格の変更ではない。',detail:'商品自体は実在するが、割引キャンペーンとその価格はゲーム内フィクション。',explain:'月曜のメーカー公式購入価格と金曜の架空セール価格は別物。セール価格はゲーム内の計算問題。',mode:'facts'});}
 if(i===9){const item=landmarks[k];put({type:'year',unit:'年',min:1000,max:2100,truth:item.price,zone:[item.price,item.price],item:item.name,emoji:item.emoji,source:item.url,detail:item.detail,speech:'これって何年に'+(k===0?'開業した': '完成した')+'と思う？',context:k===0?'東京駅の丸の内側。駅の開業年を尋ねている。復原工事の年ではない。':k===1?'現在の国会議事堂の竣工年。着工年ではない。':'東京タワーの竣工年。',hint:k===0?'大正時代に開業。':k===1?'昭和11年。':'昭和33年。',explain:'建築や施設の年は質問対象（着工・竣工・開業）を厳密に区別。',mode:'facts'});}
 if(i===10){const truth=[27,29,30][k];put({type:'age',unit:'歳',min:1,max:120,truth,zone:[truth+2,truth+4],item:'陽菜の年齢',emoji:'🪪',speech:'私、何歳に見えます？',context:'陽菜「'+[2021,2019,2018][k]+'年に22歳で新卒入社したんです。今年の誕生日も過ぎました。研修講師なのに、今でも受講生に間違われるんですよ……」',hint:'2026年時点で入社したとき22歳。実年齢を計算できる。陽菜は少し大人に見られたがっている。',explain:'「若く言えば喜ぶ」とは限らない。'});}
 if(i===11){put({truth:gift.price,zone:[Math.round(gift.price*.6),Math.round(gift.price*.87)],item:gift.name,emoji:gift.emoji,source:gift.url,detail:gift.detail,spec:gift.detail,speech:'木曜に見せたこれ、妻に贈ろうと思っていまして。いくらくらいに見えます？',context:'木曜の価格クイズで実際の値段は聞いたはず。庄司は「妻が高価だと恐縮するかも」と迷っている。',hint:'木曜の価格は'+fmt(gift.price)+'円。正確に言っても100点、気を遣って控えめに言っても100点を狙える。',explain:'値段を知っている人でも、質問の意図を読んで違う回答を選べる。木曜の公式価格と完全に一致。'});}
 return obj;
}
function dist(v,t,type,scale){if(type==='yen'||type==='ratio')return Math.abs(Math.log(Math.max(1,v)/t))/Math.log(1.25);return Math.abs(v-t)/Math.max(1,scale||({age:2,min:5,year:10}[type]||1))}
function score(x,q){
 const d=dist(x,q.truth,q.type,q.scale),precision=d<=.04?95:d<=.15?85:d<=.5?65:d<=1?40:0;
 if(q.mode==='facts'){
  if(x===q.truth)return {score:100,air:0,exact:true,near:true,success:false};
  return {score:Math.max(0,Math.min(99,Math.round(100-d*22))),air:0,exact:false,near:d<=.5,success:false};
 }
 const gap=x<q.zone[0]?dist(x,q.zone[0],q.type,q.scale):x>q.zone[1]?dist(x,q.zone[1],q.type,q.scale):0;
 const inZone=x>=q.zone[0]&&x<=q.zone[1];
 // 満点の範囲を外れているのに、丸めで100にならないようにする。
 const air=inZone?100:Math.min(99,Math.max(0,Math.round(100-gap*40)));
 if(x===q.truth)return {score:100,air,exact:true,near:true,success:!!q.double};
 return {score:inZone?100:Math.min(99,Math.max(air,precision)),air,exact:false,near:d<=.5,success:inZone};
}
// 最初の1週間は全員同じ10問になる。狙いが一番伝わる問題だけで組む。
// 8問は「ピタリでも空気でも100点」、残り2問（庄司さんの値段確認・セール計算）は正確さが求められる。
const FIRST_WEEK=Object.freeze({
 picks:{0:0,3:0,4:2},            // 真壁先輩43歳／待ち時間28分／久本雅美さんと同い年
 products:{buy:'sony-wh1000xm6',present:'nintendo-alarmo'},
 side:{2:['P20',0],5:['P21',2],9:['P22',0]}, // 初代iPadの重さ／もののけ姫／東京タワー
 options:{daySwapMask:2,firstPerson:'makabe',discountRate:40,arrivalDelta:0,orderDelta:0}
});
function createRound(round,recent,recentCategories,today){
 let picks;
 // Mix the complete round number into each independent question variant.
 // The former (round + position) % 3 schedule repeated only 9 overall layouts.
 let seed=(0x9e3779b9^Math.imul(round,0x85ebca6b))>>>0;
 const randomVariant=()=>{
   seed=(seed+0x6d2b79f5)>>>0;
   let x=seed;
   x=Math.imul(x^(x>>>15),x|1);
   x^=x+Math.imul(x^(x>>>7),x|61);
   return ((x^(x>>>14))>>>0)%3;
 };
 const sel=Array.from({length:10},randomVariant);
 picks=Array.from({length:12},(_,i)=>i===8?sel[1]:i===11?sel[7]:sel[i<=7?i:i-2]);
 // Truly independent keys: Q9 shares Q2; Q12 shares Q8; Q10 and Q11 use separate keys.
 picks[9]=sel[8];picks[10]=sel[9];
 // 同じ周回で同一の実在商品を別の独立問題に重複出題しない。
 // 独立した5問で商品が重複しないように検証済みの候補から選択。
 const slots=[1,2,5,7],pools=[buy,q3Products,q6Products,q8Products];
 function choose(j,used){
   if(j===slots.length)return true;
   const slot=slots[j],pool=pools[j],base=picks[slot];
   for(let a=0;a<3;a++){
     const k=(base+a)%3,item=pool[k];if(used.has(item.name))continue;
     picks[slot]=k;used.add(item.name);
     if(choose(j+1,used))return true;
     used.delete(item.name);
   }
   return false;
 }
 if(!choose(0,new Set()))throw new Error('Cannot generate distinct products');
 picks[8]=picks[1];picks[11]=picks[7];
 // 庄司さんの相談は「妻へのプレゼント」が本筋。3回に2回は、贈り物になる商品から選ぶ。
 const giftOnly=round%3!==0,isGift=p=>window.N1ScenarioV04.situationOf(p,'shoji')==='spouse_gift';
 const products=productCatalog.map(p=>giftOnly&&p.questionRoles.includes('present')&&!isGift(p)?
   {...p,questionRoles:p.questionRoles.filter(role=>role!=='present')}:p);
 const chosen=window.N1Catalog.chooseSlots(products,round,recent,recentCategories);
 const first=round===1?FIRST_WEEK:null;
 if(first){
   for(const role of Object.keys(first.products))chosen[role]=productCatalog.find(p=>p.id===first.products[role]);
   Object.assign(picks,first.picks);
 }
 const assignments={1:chosen.buy,2:chosen.fact,5:chosen.gift,7:chosen.present};
 // Keep one or two classic side encounters each run. This also ensures
 // existing building, celebrity, waiting-time, gift and product questions survive.
 const classics=window.N1SideQuestions.SIDE_IDS.slice();
 let spinner=(Math.imul(round,0x45d9f3b) ^ (round<<3))>>>0;
 for(let i=classics.length-1;i>0;i--){
   spinner=(Math.imul(spinner^(spinner>>>13),0x85ebca6b))>>>0;
   const j=spinner%(i+1);
   [classics[i],classics[j]]=[classics[j],classics[i]];
 }
 const classicCount=1+(round%2);
 const retainedClassics=new Set(classics.slice(0,classicCount));
 // Prevent the same person from appearing twice in one day's unrelated scenes.
 const fallback={0:round%3===0?'hina':'makabe',2:'arai',3:'rika',4:'souma',5:'fujino',9:'keisuke'};
 const actor=(id,scenes)=>scenes[id]?.person||fallback[id];
 let sideScenes=null,accepted=false;
 for(let retry=0;retry<200;retry++){
   const seed=((Math.imul(round,0x41c64e6d)^(round>>>3))+Math.imul(retry,0x9e3779b9))>>>0;
   const candidate=window.N1SideQuestions.draw(seed);
   for(const oldId of retainedClassics)delete candidate[oldId];
   const clear=actor(0,candidate)!=='umeda'&&
     actor(2,candidate)!==actor(3,candidate)&&
     actor(4,candidate)!==actor(5,candidate)&&
     actor(9,candidate)!=='shoji'&&
     // 「ピタリだけが満点」の問題が続きすぎないよう、値段クイズと在庫確認は同じ週に出さない
     !(retainedClassics.has(2)&&Object.values(candidate).some(scene=>scene.theme==='I15'));
   if(clear){sideScenes=candidate;accepted=true;break;}
 }
 if(!accepted)throw new Error('Could not generate distinct day participants');
 if(first)sideScenes=Object.fromEntries(Object.entries(first.side).map(([id,[theme,v]])=>[id,window.N1SideQuestions.pick(theme,v)]));
 const options={
  productAssignments:assignments,
  sideScenes,
  daySwapMask:(Math.imul(round,0x9e3779b1)>>>5)&31,
  firstPerson:round%3===0?'hina':'makabe',
  discountRate:[10,15,20,25,30,35,40][(Math.imul(round,13)>>>0)%7],
  arrivalDelta:(round*7)%11-5,
  orderDelta:(round*13)%9-4,
  landmarkIndex:(Math.imul(round,7)>>>0)%(window.N1ScenarioV04.LANDMARKS_POOL.length+window.N1Catalog.newLandmarks.length),
  ...(first?first.options:{}),
  today
 };
 const plan=window.N1ScenarioV04.createPlan(build,picks,options);
 return {round,picks,options,plan,chosen};
}

// 途中で閉じても、保存しておいた条件から同じ10問を組み立て直せる。
function restorePlan(picks,options){return window.N1ScenarioV04.createPlan(build,picks,options)}
const API=Object.freeze({VERSION,PRICE_DATE,FIRST_WEEK,productCatalog,build,dist,score,createRound,restorePlan});
root.N1Core=API;
if(typeof module!=='undefined'&&module.exports)module.exports=API;
})(typeof window!=='undefined'?window:globalThis);
