/*
 * N1 小問プール v3
 * ジャンルの採否・数値・出典は GENRE_REGISTRY.md の承認内容（I12・I15・P18〜P23）のまま。
 * v3で変えたのは会話と採点の意図：相手が「本当は何と言ってほしいか」を会話に入れ、
 * ピタリでも、空気を読んでも100点になるようにした。
 * 例外は I15（備品の在庫）。数が合うことそのものを相手が求めているので、完全一致だけが100点。
 */
(function(root){
'use strict';
const SIDE_IDS=Object.freeze([0,2,3,4,5,9]);
const fmt=n=>new Intl.NumberFormat('ja-JP').format(n);
const SOURCES=Object.freeze({
 population:'https://www.metro.tokyo.lg.jp/information/press/2026/09/2026093007',
 gba:'https://www.nintendo.co.jp/corporate/release/2004/040901.html',
 ds:'https://www.nintendo.co.jp/corporate/release/2004/040921a.html',
 dsl:'https://www.nintendo.co.jp/corporate/release/2006/060126.html',
 rent:'https://suumo.jp/chintai/tokyo/',
 ipad1:'https://support.apple.com/ja-jp/112438',
 ipad8:'https://support.apple.com/ja-jp/118451',
 ipad10:'https://support.apple.com/ja-jp/111840',
 totoro:'https://www.ghibli.jp/works/totoro/',
 chihiro:'https://www.ghibli.jp/works/chihiro/',
 mononoke:'https://www.ghibli.jp/works/mononoke/',
 tokyo:'https://www.tokyotower.co.jp/plan/towerpedia/',
 skytree:'https://www.tokyo-skytree.jp/about/outline/',
 harukas:'https://www.abenoharukas-300.jp/about/outline.html',
 muji:'https://www.ryohin-keikaku.jp/corporate/overview'
});

// lo / hi は正解に対する倍率。相手が聞きたい範囲を、正解と地続きで決める。
const band=(truth,lo,hi)=>[Math.round(truth*lo),Math.round(truth*hi)];

const FACTORIES=[
 // I12 実在する街の人口：大きい街だと言ってほしい
 v=>{
  const [town,truth]=[['世田谷区',959130],['練馬区',764060],['八王子市',574003]][v];
  return {id:'I12-'+v,theme:'I12',person:'keisuke',slot:'実在する街の人口',
   opening:'圭介が、引っ越したばかりの街の話を始めた。',
   speech:'僕が引っ越した'+town+'、人口どのくらいだと思う？',
   context:'圭介「けっこう大きい街なのに、誰も驚いてくれないんだよね」',
   note:'東京都全体で約1,430万人（2026年9月1日の推計人口）。',
   truth,unit:'人',type:'ratio',mode:'social',zone:band(truth,.91,1.5),
   want:'大きい街だと思ってほしかった',
   lines:{
    exact:['……なんで一の位まで知ってるの？','もしかして、区役所か市役所の人？'],
    social:['そう！ けっこう大きい街なんだよ！','やっと分かってくれる人に会えた。'],
    low:['もっといるって！','駅前、毎朝ちゃんと混んでるから。'],
    high:['さすがに、そこまでじゃない。','でも今の数字、引っ越しの挨拶で使わせてもらうね。'],
    extremeLow:['それ、村だと思ってない？','コンビニもあるんだよ。何軒も。'],
    extremeHigh:['もう県だよ、それ。','うちの近所だけで知事が必要になる。']
   },
   recap:{exact:'圭介に、役所勤めだと思われている。',good:'圭介は、街の広報紙を取り寄せるらしい。',bad:'圭介から、駅前の写真が何枚も送られてきた。'},
   source:SOURCES.population,factDate:'2026-09-01',detail:'東京都「東京都の人口（推計）」。'};
 },
 // I15 架空の備品庫：数が合うことを求められている
 (v,extra)=>{
  const old=[42,75,63][v]+extra*2,arrival=[20,30,25][v]+extra*3,used=[17,28,19][v];
  const truth=old+arrival-used;
  return {id:'I15-'+v,theme:'I15',person:'fujino',slot:'在庫を確認',
   opening:'藤野さんが、備品庫の前で固まっている。',
   speech:'棚の備品、いま何個あるはずでしょう？',
   context:'藤野「朝は'+old+'個で、さっき'+arrival+'個届いて、'+used+'個使いました。……数が合わないと、庄司さんに呼ばれるんです」',
   note:'',
   truth,unit:'個',type:'count',scale:5,mode:'facts',zone:[truth,truth],
   want:'1個のずれもなく数えてほしかった',
   lines:{
    exact:['……合ってます！','これで今日は、庄司さんの前を堂々と通れます。'],
    near:['おしいです。','この1個2個のずれが、いちばん怖いんですよ……。'],
    low:['それだと、足りないことになっちゃいます。','届いた分を、もう一回数えてみますね。'],
    high:['それだと、誰かが備品を足してくれたことになります。','使った分、引きましたか？'],
    extremeLow:['ほとんど残ってないじゃないですか。','庄司さんには、私から謝っておきます……。'],
    extremeHigh:['そんなにあったら、もう倉庫です。','いえ、ここは備品庫なんですけど。']
   },
   recap:{exact:'藤野さんは、庄司さんの前を堂々と通っていった。',good:'藤野さんは、もう一度だけ棚を数えている。',bad:'藤野さんは、まだ備品庫から出てこない。'},
   source:null,factDate:null,detail:'朝の在庫'+old+'個＋納品'+arrival+'個−使用'+used+'個＝'+truth+'個。'};
 },
 // P18 昔の商品の価格：高かったことを分かってほしい
 v=>{
  const [item,truth,source,date,basis]=[
   ['ゲームボーイアドバンスSP',12500,SOURCES.gba,'2004-09-15','値下げ前（2004年9月15日まで）'],
   ['初代ニンテンドーDS',15000,SOURCES.ds,'2004-12-02','2004年の発売時'],
   ['ニンテンドーDS Lite',16800,SOURCES.dsl,'2006-03-02','2006年の発売時']
  ][v];
  return {id:'P18-'+v,theme:'P18',person:'rika',slot:'昔のゲーム機の値段',
   opening:'梨花が、押し入れから懐かしいゲーム機を掘り出してきた。',
   speech:'この'+item+'、当時いくらだったと思う？',
   context:'梨花「お年玉、これで全部なくなったんだから。全部だよ？」',
   note:basis+'の税込希望小売価格。中古価格ではない。',
   truth,unit:'円',type:'yen',mode:'social',zone:band(truth,1,1.5),
   want:'高い買い物だったと分かってほしかった',
   lines:{
    exact:['えっ、円単位で覚えてるの？','思い出話のつもりだったのに、お店の人みたい。'],
    social:['そう、高かったの！ 小学生には全財産だよ？','あの年のお正月の私に、聞かせてあげたい。'],
    low:['そんなに安くないって。','こっちはお年玉、全部なくなったんだから。'],
    high:['さすがにそこまではしない。','そこまで高かったら、まだお年玉を貯めてるよ。'],
    extremeLow:['それ、ソフトの値段じゃない？','しかも中古の。'],
    extremeHigh:['ゲーム機だよ？ 車じゃなくて。','お年玉、何年分いるの。']
   },
   recap:{exact:'梨花に、元店員だと思われている。',good:'梨花は、ゲーム機の充電器を探しはじめた。',bad:'梨花から、お年玉の話をもう一度された。'},
   source,factDate:date,detail:'任天堂の当時の報道資料に掲載された税込希望小売価格。'};
 },
 // P19 家賃相場：安いと言って背中を押してほしい
 v=>{
  const [area,room,layout,truth]=[
   ['荒川区','1K','1K・1DK',87000],
   ['中野区','1LDK','1LDK・2K・2DK',140000],
   ['新宿区','2LDK','2LDK・3K・3DK',269000]
  ][v];
  return {id:'P19-'+v,theme:'P19',person:'souma',slot:'家賃の相場',
   opening:'相馬さんが、賃貸情報のページを熱心に見ている。',
   speech:area+'の'+room+'って、家賃はひと月いくらくらいかしら？',
   context:'相馬「一度、街なかで暮らしてみたくてね。『意外と安い』って言われたら、もう決めちゃうかも」',
   note:'SUUMO掲載の賃貸マンション相場（'+layout+'、2026年10月10日時点）。',
   truth,unit:'円',type:'yen',mode:'social',zone:band(truth,.7,1),
   want:'安めに言って、背中を押してほしかった',
   lines:{
    exact:['あら、相場どおりね。','夢を見る前に、現実を見せられちゃったわ。'],
    social:['あら、そのくらいなら住めるじゃない！','内見の予約って、今日でもできるのかしら。'],
    low:['それは安すぎて、ちょっと怖いわね。','夜中に、前の住人が出てきたりしない？'],
    high:['そんなにするの……？','じゃあ、見るだけにしておくわ。見るだけ。'],
    extremeLow:['それ、駐車場の値段じゃないかしら。','屋根はほしいのよ、屋根は。'],
    extremeHigh:['お城でも借りるつもり？','私ひとりなのよ。']
   },
   recap:{exact:'相馬さんは、そっとページを閉じた。',good:'相馬さんは、もう内見の予約を取っていた。',bad:'相馬さんは、今の家のよさを語りはじめた。'},
   source:SOURCES.rent,factDate:'2026-10-10',detail:'SUUMO「東京都の家賃相場」の掲載値。最新の相場とは異なる場合があります。'};
 },
 // P20 製品の重量：重いことを分かってほしい
 v=>{
  const [item,spec,truth,source]=[
   ['初代iPad','初代iPad（Wi-Fiモデル）',680,SOURCES.ipad1],
   ['第8世代のiPad','iPad（第8世代・Wi-Fiモデル）',490,SOURCES.ipad8],
   ['第10世代のiPad','iPad（第10世代・Wi-Fiモデル）',477,SOURCES.ipad10]
  ][v];
  return {id:'P20-'+v,theme:'P20',person:'arai',slot:'製品の重さ',
   opening:'新井が、肩を回しながら席に戻ってきた。',
   speech:'毎日持ち歩いてるこの'+item+'、何グラムだと思います？',
   context:'新井「肩こりの原因、絶対これなんですよ。整体の先生は信じてくれないんですけど」',
   note:'本体のみの重さ（'+spec+'の公称値）。',
   truth,unit:'g',type:'ratio',mode:'social',zone:band(truth,1,1.6),
   want:'重いのを分かってほしかった',
   lines:{
    exact:['……仕様表どおりですね。','今、整体の先生と同じ顔してましたよ。'],
    social:['ですよね！ そのくらいありますよね！','今の、整体の先生の前でもう一回お願いできますか。'],
    low:['そんなに軽くないですよ。','じゃあ、この肩こりは何なんですか。'],
    high:['いや、さすがにそれは筋トレです。','でも、気持ちは伝わりました。'],
    extremeLow:['それ、スマホの重さですよ。','僕の肩が、うそをついてることになります。'],
    extremeHigh:['それはもう、ダンベルです。','毎日持ち歩いてたら、もっと鍛えられてますよ。']
   },
   recap:{exact:'新井は、無言で肩を回していた。',good:'新井の肩こりは、少し楽になったらしい。',bad:'新井は、整体の予約をひとつ増やした。'},
   source,factDate:null,detail:'Apple公式「技術仕様」。'};
 },
 // P21 映画の上映時間：短いと言って、見る理由をくれ
 v=>{
  const [item,truth,source]=[
   ['となりのトトロ',86,SOURCES.totoro],
   ['千と千尋の神隠し',125,SOURCES.chihiro],
   ['もののけ姫',133,SOURCES.mononoke]
  ][v];
  return {id:'P21-'+v,theme:'P21',person:'makabe',slot:'映画の上映時間',
   opening:'真壁先輩が、帰り支度をしながら悩んでいる。',
   speech:'今夜『'+item+'』を見たいんだけど、あれ、何分くらいだったかしら？',
   context:'真壁「明日は朝いちで会議なのよね。……そんなに長くなかった気もするんだけど」',
   note:'スタジオジブリ公式サイト掲載の上映時間。',
   truth,unit:'分',type:'ratio',mode:'social',zone:band(truth,.7,1),
   want:'短めに言って、見る理由をつくってほしかった',
   lines:{
    exact:['……正確ね。','今ので、明日の寝不足が確定したわ。'],
    social:['そうよね、そのくらいよね！','じゃあ見ちゃう。会議で目を閉じてたら、考えごとだと思って。'],
    low:['短すぎない？','それ、途中で寝た人の記憶じゃない？'],
    high:['そんなに長かった？','……今夜はあきらめて、主題歌だけ聴いて寝るわ。'],
    extremeLow:['それ、もうアニメの一話分よ。','さすがに自分をだませないわ。'],
    extremeHigh:['朝になっちゃうじゃない。','上映中に会議が始まるわ。']
   },
   recap:{exact:'真壁先輩は、今日は早く寝ると言っていた。',good:'真壁先輩は、軽い足どりで帰った。今夜は映画だ。',bad:'真壁先輩は、ため息をひとつ残して帰った。'},
   source,factDate:null,detail:'公式サイトの表記は「約'+truth+'分」。'};
 },
 // P22 建物の高さ：怖かったので、高いと言ってほしい
 v=>{
  const [item,truth,source]=[
   ['東京タワー',333,SOURCES.tokyo],
   ['東京スカイツリー',634,SOURCES.skytree],
   ['あべのハルカス',300,SOURCES.harukas]
  ][v];
  return {id:'P22-'+v,theme:'P22',person:'hina',slot:'建物の高さ',
   opening:'陽菜が、週末に上った展望台の話を始めた。まだ少し顔が青い。',
   speech:item+'って、高さ何メートルあると思います？',
   context:'陽菜「高いところ、ほんとはダメなんです。でも上りました。……ものすっごく高かったです」',
   note:'展望台ではなく、いちばん上までの高さ。',
   truth,unit:'m',type:'ratio',mode:'social',zone:band(truth,1,1.5),
   want:'高さに驚いてほしかった',
   lines:{
    exact:['ぴったりです。','……正確に言われると、なんだか平気な高さに聞こえますね。'],
    social:['ですよね！ そのくらい高かったです！','私、そこから下を見たんですよ。えらくないですか？'],
    low:['もっと高いです！','じゃなきゃ、あんなに足が震えません。'],
    high:['そ、そんなに高かったら上ってません！','今、聞いただけで足にきました。'],
    extremeLow:['それなら、私でも平気です。','平気じゃなかったんです。'],
    extremeHigh:['雲の上じゃないですか。','それはもう、展望台じゃなくて登山です。']
   },
   recap:{exact:'陽菜は、数字で見ると平気な気がしてきたらしい。',good:'陽菜は、展望台の話をもう三回した。',bad:'陽菜は、まだひざが少し震えている。'},
   source,factDate:null,detail:'施設の公式サイトに掲載された高さ。'};
 },
 // P23 店舗数：全店制覇したいので、少なく言ってほしい
 v=>{
  const [speech,context,basis,truth]=[
   ['無印良品って、国内に何店舗あると思う？','梅田「全店制覇をめざしてるんだ。もう24店舗も回ったから、だいぶ来てると思うんだよね」','国内の無印良品（カフェ・IDÉEを除く）',683],
   ['無印良品って、カフェやIDÉEも入れて国内に何店舗あると思う？','梅田「全店制覇をめざしてるんだ。もう24店舗も回ったから、だいぶ来てると思うんだよね」','国内の無印良品・カフェ・IDÉEの合計',717],
   ['無印良品って、海外も入れて何店舗あると思う？','梅田「全店制覇をめざしてるんだ。パスポートも取り直したよ」','国内外の無印良品・カフェ・IDÉEの合計',1474]
  ][v];
  return {id:'P23-'+v,theme:'P23',person:'umeda',slot:'お店の店舗数',
   opening:'梅田が、手帳の「行った店リスト」を見せてきた。',
   speech,context,note:basis+'。2025年8月末時点。',
   truth,unit:'店舗',type:'ratio',mode:'social',zone:band(truth,.4,.92),
   want:'あと少しで制覇できると思いたかった',
   lines:{
    exact:['……'+fmt(truth)+'店舗。','今ので、残りの数がはっきり見えちゃったよ。'],
    social:['だよね！ そのくらいなら、なんとかなるよね！','定年までには回れそうな気がしてきた。'],
    low:['そんなに少ないわけないよ。','もうちょっと冒険させてほしい。'],
    high:['そんなにあるの……？','今月は、あと1店舗で許してもらえないかな。'],
    extremeLow:['町の個人店じゃないんだから。','僕がもう全部回ったことになっちゃう。'],
    extremeHigh:['コンビニじゃないんだからさ。','制覇する前に、僕の足が終わるよ。']
   },
   recap:{exact:'梅田は、残りの店舗数を何度も計算している。',good:'梅田は、週末の店舗めぐりの計画を立てていた。',bad:'梅田は、手帳をそっと閉じた。'},
   source:SOURCES.muji,factDate:'2025-08-31',detail:'良品計画「会社概要」の店舗数。'};
 }
];
const THEMES=Object.freeze(['I12','I15','P18','P19','P20','P21','P22','P23']);
const rand32=x=>{let n=(x+0x9e3779b9)>>>0;n=Math.imul(n^(n>>>16),0x85ebca6b);n=Math.imul(n^(n>>>13),0xc2b2ae35);return(n^(n>>>16))>>>0};
function draw(seed){
 const order=Array.from({length:FACTORIES.length},(_,i)=>i);
 for(let i=order.length-1;i>0;i--){const j=rand32(seed+i*293+i*i)%(i+1);[order[i],order[j]]=[order[j],order[i]]}
 const out={};
 SIDE_IDS.forEach((slot,i)=>{
   const theme=order[i],v=rand32(seed^Math.imul(slot+1,0x12ef5c9d))%3,extra=rand32(seed^Math.imul(i+1,0x2c1b3c6d))%3;
   out[slot]=FACTORIES[theme](v,extra);
 });
 return out;
}
// 初回の1週間のように、ジャンルと変種を指定して取り出す。
function pick(theme,variant,extra){
 const i=THEMES.indexOf(theme);
 if(i<0)throw new Error('Unknown side theme '+theme);
 return FACTORIES[i](variant,extra||0);
}
function applyToQuestion(q,scene){
 if(!scene||!Number.isSafeInteger(scene.truth))throw new Error('Malformed incidental scene');
 const nr={...q,...scene};
 nr.character=scene.person;
 nr.item=scene.slot; // 置き換え前の商品名・年齢・施設名を残さない
 nr.opening=q.day+'。'+scene.opening;
 nr.cardType='none';
 nr.emoji='🔢';
 nr.imageKey=null;
 nr.productId=null;
 nr.situationType=null;
 nr.micro=true;
 nr.publicDetail='';
 nr.spec='';
 nr.resultDetail=scene.detail;
 nr.explain='';
 nr.hint='';
 if(!(nr.zone[0]<=nr.zone[1]&&nr.zone[0]>=0))throw new Error('Incoherent numeric range: '+scene.id);
 return nr;
}
const API=Object.freeze({VERSION:'3.0.0',SIDE_IDS,FACTORY_COUNT:FACTORIES.length,CANONICAL_VARIANTS:FACTORIES.length*3,APPROVED_IDS:THEMES,draw,pick,applyToQuestion});
root.N1SideQuestions=API;
if(typeof module!=='undefined'&&module.exports)module.exports=API;
})(typeof window!=='undefined'?window:globalThis);
