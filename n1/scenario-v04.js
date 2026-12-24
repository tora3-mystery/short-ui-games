/*
 * N1 シナリオ — 月〜金の10問、人物ごとの反応、日ごとの振り返り、後日談。
 * createPlan で10問を組み立て、react / dayBreak / epilogue が回答に応じた文章を返す。
 * 返す文章はただの文字列。表示側で必ずエスケープすること。
 */
(function (root) {
  'use strict';
  const VERSION = '1.0.0';
  const ORDER = Object.freeze([0, 1, 2, 3, 4, 5, 9, 7, 8, 11]);
  const DAYS = Object.freeze(['月曜日','火曜日','水曜日','木曜日','金曜日']);
  const SCENES = Object.freeze([
    {id:'mon_age',legacyIndex:0,character:'makabe',day:0},
    {id:'mon_purchase',legacyIndex:1,character:'umeda',day:0},
    {id:'tue_price',legacyIndex:2,character:'arai',day:1},
    {id:'tue_wait',legacyIndex:3,character:'rika',day:1},
    {id:'wed_age',legacyIndex:4,character:'souma',day:2},
    {id:'wed_gift',legacyIndex:5,character:'fujino',day:2},
    {id:'thu_history',legacyIndex:9,character:'keisuke',day:3},
    {id:'thu_present',legacyIndex:7,character:'shoji',day:3},
    {id:'fri_sale',legacyIndex:8,character:'umeda',day:4},
    {id:'fri_final',legacyIndex:11,character:'shoji',day:4}
  ]);
  // 年齢は固定しない（仲間由紀恵さんは2026年10月30日に47歳になり、固定の46歳は誤りになった）。
  // 生年月日から、遊んだ日の満年齢を計算する。生年も、逆算できる西暦も、回答前には出さない。
  const CELEBRITIES = Object.freeze([
    {name:'大久保佳代子',birth:[1971,5,12],source:'https://www.p-jinriki.com/sp/talent/oasiz/',memory:'『めちゃイケ』が始まったころは、ふたりともまだ二十代だったのよ'},
    {name:'仲間由紀恵',birth:[1979,10,30],source:'https://ogipro.com/talent/nakama/',memory:'『TRICK』が始まったころは、ふたりともまだ二十歳だったのよ'},
    {name:'久本雅美',birth:[1958,7,9],source:'https://www.talent-databank.co.jp/search/profile/2000041015',memory:'『オレたちひょうきん族』が始まったころは、ふたりともまだ二十代だったのよ'}
  ]);
  const DEFAULT_TODAY = Object.freeze([2026,12,24]);
  const ageOn = (birth,today) => today[0]-birth[0]-((today[1]<birth[1]||(today[1]===birth[1]&&today[2]<birth[2]))?1:0);
  // Year-question pool: construction/renovation/opening dates must be named precisely.
  // Dates and sources verified against the operators, municipalities or heritage registry.
  const LANDMARKS_POOL=Object.freeze([
    {name:'東京駅',event:'開業',year:1914,emoji:'🚉',source:'https://www.jreast.co.jp/estation/station/info.aspx?StationCd=1039',detail:'東京駅の開業は1914年。現存する駅舎の復原工事が完了した年ではない。',clue:'丸の内側の赤レンガ駅舎。大正時代に営業を始めた駅だ。'},
    {name:'国会議事堂',event:'竣工',year:1936,emoji:'🏛️',source:'https://www.sangiin.go.jp/japanese/goiken_gositumon/faq/index.html',detail:'国会議事堂は1936年に竣工。',clue:'現在の国会議事堂。昭和初期に完成した建物だ。'},
    {name:'東京タワー',event:'竣工',year:1958,emoji:'🗼',source:'https://www.japantowers.jp/tokyo_tower/',detail:'東京タワーは1958年に竣工。',clue:'戦後の高度成長を象徴する赤白の電波塔だ。'},
    {name:'東京スカイツリー',event:'開業',year:2012,emoji:'🗼',source:'https://www.tokyo-skytree.jp/about/timeline/',detail:'東京スカイツリータウンのグランドオープンは2012年5月22日。',clue:'高さ634m。21世紀に開業した比較的新しい電波塔だ。'},
    {name:'東京ドーム',event:'開場',year:1988,emoji:'🏟️',source:'https://www.tokyo-dome.jp/company/history/',detail:'東京ドームは1988年3月17日に開場した。',clue:'日本初の全天候型多目的スタジアム。昭和後期に開場した。'},
    {name:'レインボーブリッジ',event:'開通',year:1993,emoji:'🌉',source:'https://www.shutoko.co.jp/activities/database/bridge/rainbow-bridge/',detail:'レインボーブリッジは1993年8月26日に開通した。',clue:'東京湾の吊橋。東京臨海副都心の開発が進んだ平成初期に開通した。'},
    {name:'横浜赤レンガ倉庫2号館',event:'竣工',year:1911,emoji:'🧱',source:'https://www.city.yokohama.lg.jp/kanko-bunka/minato/taikan/asobu/spot/red-renga/rekishi/history.html',detail:'横浜赤レンガ倉庫2号館は1911年に竣工。隣の1号館は1913年。',clue:'横浜の新港ふ頭。商業施設としての再オープンよりずっと前に完成していた。'},
    {name:'京都駅ビル（現在の4代目）',event:'開業',year:1997,emoji:'🚉',source:'https://www.kyoto-station-building.co.jp/about/',detail:'京都駅ビルは1997年9月11日にグランドオープン。駅そのものの初代開業年ではない。',clue:'原広司設計の大規模な駅ビル。平成の半ばに新しい姿になった。'},
    {name:'明石海峡大橋',event:'開通',year:1998,emoji:'🌉',source:'https://www.jb-honshi.co.jp/corp_index/technology/introduction/introduction_akashi.html',detail:'明石海峡大橋は1998年4月5日に供用開始。',clue:'神戸と淡路島を結ぶ大きな吊橋。平成の終わりよりずっと前に開通した。'},
    {name:'大阪城天守閣（現在の復興天守）',event:'完成',year:1931,emoji:'🏯',source:'https://www.city.osaka.lg.jp/toshikeikaku/page/0000594239.html',detail:'現在の大阪城天守閣は1931年に市民の寄付で再建された復興天守。豊臣期の築城年とは異なる。',clue:'豊臣秀吉が建てた初代ではなく、現在も残る鉄筋コンクリートの復興天守のこと。'},
    {name:'通天閣（現在の2代目）',event:'完成',year:1956,emoji:'🗼',source:'https://www.city.osaka.lg.jp/toshiseibi/page/0000643945.html',detail:'現在の通天閣は2代目で、1956年に完成。',clue:'新世界のシンボル。初代が解体された後、戦後に再建された鉄塔だ。'},
    {name:'日本橋（現在の石造アーチ橋）',event:'完成',year:1911,emoji:'🌉',source:'https://www.city.chuo.lg.jp/miryoku/imamukashi/nihonbashi.html',detail:'現在の日本橋は1911年に完成した石造アーチ橋。江戸時代の最初の橋ではない。',clue:'五街道の起点として知られる日本橋。いま架かっている石造りの橋のこと。'},
    {name:'東京ミッドタウン（六本木）',event:'開業',year:2007,emoji:'🏙️',source:'https://www.tokyo-midtown.com/jp/about/',detail:'東京ミッドタウンは2007年3月30日にグランドオープン。',clue:'防衛庁檜町庁舎の跡地に生まれた大型複合施設だ。'}
  ]);
  // 会話の中での呼び方。正式な対象（現在の何代目か等）はカードに出す。
  const LANDMARK_SAY = Object.freeze({
    '横浜赤レンガ倉庫2号館':'横浜赤レンガ倉庫の2号館','横浜赤レンガ倉庫1号館':'横浜赤レンガ倉庫の1号館',
    '京都駅ビル（現在の4代目）':'今の京都駅ビル','大阪城天守閣（現在の復興天守）':'今の大阪城の天守閣',
    '通天閣（現在の2代目）':'今の通天閣','日本橋（現在の石造アーチ橋）':'今の日本橋',
    '東京ミッドタウン（六本木）':'六本木の東京ミッドタウン','ラクーア（東京ドームシティ）':'東京ドームシティのラクーア',
    '後楽園ゆうえんち（現在のアトラクションズ）':'後楽園ゆうえんち'
  });
  const WAIT_VARIANTS = Object.freeze([
    {promise:'18:00',arrival:'18:21',checkin:'17:53',wait:28,delay:21},
    {promise:'18:00',arrival:'18:27',checkin:'17:55',wait:32,delay:27},
    {promise:'18:00',arrival:'18:34',checkin:'17:48',wait:46,delay:34}
  ]);
  const INTRO = Object.freeze([
    '月曜日。オフィスで真壁先輩と顔を合わせると、急にじっと見られた。',
    '月曜日。梅田が新しい買い物を見せながら、さっきから妙に得意げだ。',
    '火曜日。新井が、スマホの値段のところを指で隠しながら近づいてきた。',
    '火曜日。カフェに駆け込むと、梨花が空のグラスを指でトントン叩いていた。',
    '水曜日。久しぶりに会った相馬さんと、昔のテレビ番組の話になった。',
    '水曜日。藤野さんが送別会の贈り物を一緒に選んでほしいと言ってきた。',
    '木曜日。圭介と街歩き。急に歴史クイズが始まった。',
    '木曜日。経理の庄司さんが、少し照れながらプレゼントの相談を持ちかけてきた。',
    '金曜日。梅田が、月曜の買い物の話をしにやってきた。',
    '金曜日の夕方。庄司さんが木曜に見せてくれた商品を持って、またやってきた。'
  ]);
  const NEXT_DAY = Object.freeze([
    '火曜日。同じ数字でも、言う相手が変われば、正解も変わるらしい。',
    '水曜日。数字に詳しい人より、人の顔色に詳しい人が強い日かもしれない。',
    '木曜日。正確に答えるべきか、空気を読むべきか、迷う相談が待っている。',
    '金曜日。週の前半に聞いた数字を、覚えているだろうか。'
  ]);
  const fmt = n => new Intl.NumberFormat('ja-JP').format(n);
  const person = q => q.micro ? ({
    makabe:'真壁',umeda:'梅田',arai:'新井',rika:'梨花',
    souma:'相馬',fujino:'藤野',keisuke:'圭介',shoji:'庄司',hina:'陽菜'
  }[q.person] || '相手') : ({
    0:'真壁',1:'梅田',2:'新井',3:'梨花',4:'相馬',5:'藤野',
    9:'圭介',7:'庄司',8:'梅田',11:'庄司'
  }[q.legacyIndex] || '相手');
  function requireSafe(x, name) {
    if (!Number.isSafeInteger(x)) throw new Error(name + ' must be a safe integer');
    return x;
  }
  function localeTimeMinutes(s) {
    const parts = s.split(':').map(Number);
    return parts[0] * 60 + parts[1];
  }
  function guardPublic(question) {
    const q = question;
    const fields = [q.opening,q.speech,q.context,q.hint,q.item,q.publicDetail].filter(Boolean).join(' ');
    if (q.legacyIndex === 9 && !q.micro) {
      const year = String(q.truth);
      if (fields.includes(year)) throw new Error('History answer leaked before submission: ' + year);
      if (/竣工したのは|完成したのは/.test(q.publicDetail || '')) throw new Error('History source detail leaked');
    }
    if (q.legacyIndex === 4 && !q.micro && /(?:19|20)\d\d年生まれ|生年月日/.test(fields)) {
      throw new Error('Celebrity birth year leaked');
    }
    if (q.legacyIndex === 8 && /公式価格\s*[0-9,]+円|購入価格\s*[0-9,]+円|税込価格\s*[0-9,]+円/.test(fields)) {
      throw new Error('Discount question reveals original yen amount');
    }
    return true;
  }
  // 商品カードには仕様だけを出す。価格の算出条件（会員割引など）は出典側の話なので外す。
  // 商品番号と、商品名にすでに書いてあることも省く（番号は回答後の出典欄に出す）。
  const cardDetail=(text,name)=>String(text||'').split(/[／。・]/).map(x=>x.trim())
    .filter(x=>x&&!/価格|税込|割引|オプション|諸費用|商品番号|型番|品番|^[0-9]{6,}$/.test(x)&&!name.includes(x)).join('・');
  function informalProductName(name) {
    const value=String(name||'');
    if(/アダプタ/.test(value))return 'Appleの充電器';
    if(/Alarmo/.test(value))return '任天堂の目覚まし時計';
    if(/WH-1000XM6/.test(value))return 'ソニーのヘッドホン';
    if(/ポリッシングクロス/.test(value))return 'Appleの画面拭き';
    if(/消しゴム/.test(value))return '無印良品の消しゴム';
    if(/マグカップ/.test(value))return '無印のマグカップ';
    if(/ディフューザー/.test(value))return '無印のアロマディフューザー';
    if(/カローラ/.test(value))return 'カローラ';
    return value.replace(/／[A-Z0-9-]+.*$/,'').replace(/の別店舗価格$/,'');
  }
  // Situation derives from the chosen product, not a fixed 'present' slot label.
  // Scene texts, social target band, replies and Friday callback must all agree.
  const CONSUMABLE_CATEGORIES=new Set(['eraser','correction_pen','correction_tape','pencil_case','pen','notebook','paper','underlay','cable']);
  const EQUIPMENT_CATEGORIES=new Set(['car','furniture','appliance','smartphone','keyboard','mouse','speaker','charger']);
  const GIFTABLE_CATEGORIES=new Set(['gift','beauty','clothing','bag','shoes','towel','coffee','mug','tumbler','tableware','diffuser','clock']);
  const SITUATION_TYPES=new Set(['office_supplies','office_equipment','farewell_gift','spouse_gift','household_supplies']);
  function productSituation(q,role) {
    const category=q.imageKey||'',cost=q.truth;
    const override=q.sceneOverrides?.[role];
    if(override!==undefined&&override!==null){
      if(!SITUATION_TYPES.has(override))throw new Error('Invalid scene override for '+q.productId);
      return override;
    }
    if(GIFTABLE_CATEGORIES.has(category)){
      if(cost<300)return 'office_supplies';
      if(role==='shoji'&&cost<1500)return 'household_supplies';
      if(role==='fujino'&&cost<1500)return 'office_supplies';
      return role==='fujino'?'farewell_gift':'spouse_gift';
    }
    if(CONSUMABLE_CATEGORIES.has(category)||cost<300)return 'office_supplies';
    if(EQUIPMENT_CATEGORIES.has(category)||cost>30000)return 'office_equipment';
    return role==='fujino'?'farewell_gift':'spouse_gift';
  }
  // 商品だけから、その人の相談の種類を求める（出題の抽選用）。
  const situationOf=(product,role)=>productSituation({imageKey:product.imageKey,truth:product.price,sceneOverrides:product.sceneOverrides,productId:product.id},role);
  function productSceneVariant(q) {
    const name=q.speechName||'';
    if(q.imageKey==='paper'&&/画面拭き|ポリッシングクロス/.test(name+' '+q.item))return 'device_care';
    if(['mug','tableware','coffee','kitchen','tumbler'].includes(q.imageKey))return 'breakroom_item';
    if(q.imageKey==='gift'&&q.truth<300)return 'event_token';
    if(['eraser','pen','pencil_case','correction_pen','correction_tape','underlay'].includes(q.imageKey)&&q.truth>=500)return 'office_trial';
    return 'training_handout';
  }
  function applyProductScene(q) {
    if(![5,7,11].includes(q.legacyIndex))return;
    const role=q.legacyIndex===5?'fujino':'shoji';
    const type=productSituation(q,role);
    q.situationType=type;
    const allowedVariants=new Set(['device_care','breakroom_item','event_token','office_trial','training_handout']);
    if(q.sceneVariantOverride && !allowedVariants.has(q.sceneVariantOverride))throw new Error('Invalid product scene variant '+q.productId);
    q.sceneVariant=q.sceneVariantOverride||productSceneVariant(q);
    const name=q.speechName;
    if(q.legacyIndex===5) {
      if(type==='office_supplies'){
        const v=q.sceneVariant;
        q.opening=v==='device_care'?'水曜日。藤野さんが共用端末の手入れ用品を選んでいる。':v==='breakroom_item'?'水曜日。藤野さんがオフィスの休憩スペース用の備品を選んでいる。':v==='event_token'?'水曜日。藤野さんが社内イベントの参加賞を選んでいる。':v==='office_trial'?'水曜日。藤野さんが職場で試す新しい文具の見積もりを見ている。':'水曜日。藤野さんが社内研修で配る備品の準備をしている。';
        q.speech=v==='device_care'?'共用端末用の'+name+'、1つの予算はいくらくらいでしょう？':v==='breakroom_item'?'休憩室に置く'+name+'、1つの予算はいくらくらいでしょう？':v==='office_trial'?'お試しで買う'+name+'、予算はいくらくらいでしょう？':v==='event_token'?'参加賞にする'+name+'、1つの予算はいくらくらいでしょう？':'研修で配る'+name+'、1つの予算はいくらくらいでしょう？';
        q.context=v==='device_care'?'藤野「足りなくなると困るので、余裕を持って見積もりたいんです」':v==='breakroom_item'?'藤野「人数分だけじゃなく、予備のぶんも考えておきたいんです」':v==='office_trial'?'藤野「足りなくて買い直し、がいちばん格好悪いんですよね」':v==='event_token'?'藤野「参加者に配るので、個数を掛けても予算内に収まるか気になって」':'藤野「人数分そろえるので、低く見積もって足りなくなると困るんです……」';
        q.slot='備品の予算';q.want='足りなくならない、少し余裕のある予算がほしかった';
        q.zone=[q.truth,Math.max(q.truth+1,Math.ceil(q.truth*1.2))];
      }else if(type==='office_equipment'){
        q.opening='水曜日。藤野さんが部署の備品・設備を導入する相談に来た。';
        q.speech='部署で買う'+name+'、予算はいくらくらい見ておきましょう？';
        q.context='藤野「上司に予算案を出すんです。足りなくなるのが一番怖くて」';
        q.slot='設備の予算';q.want='安く見積もりすぎない予算がほしかった';
        q.zone=[q.truth,Math.max(q.truth+1,Math.ceil(q.truth*1.15))];
      }else{
        const premium=q.truth>=15000;
        q.opening=premium?'水曜日。藤野さんが退職する先輩へ、皆で贈る記念品の相談をしてきた。':'水曜日。藤野さんが送別会の贈り物を一緒に選んでほしいと言ってきた。';
        q.speech=(premium?'退職記念に皆で':'送別会で')+name+'を贈ろうと思うんです。いくらくらいに見えます？';
        q.context=premium?'藤野「皆で費用を出し合って決めたんです。重く感じさせたくないのですが……」':'藤野「相手が受け取りやすいものにしたくて。包装も迷ってるんです」';
        q.slot='送別会の贈り物';q.want='気を遣わせない値段に見えてほしかった';
        q.zone=[Math.round(q.truth*.65),Math.round(q.truth*.85)];
      }
    }else if(q.legacyIndex===7){
      if(type==='office_supplies'){
        const v=q.sceneVariant;
        q.opening=v==='device_care'?'木曜日。庄司さんが共用端末の手入れ用品の価格を調べている。':v==='breakroom_item'?'木曜日。庄司さんが共用スペースの備品を買い足そうとしている。':v==='office_trial'?'木曜日。庄司さんが新しい文具の試験購入について確認している。':v==='event_token'?'木曜日。庄司さんが社内イベントの参加賞を確認している。':'木曜日。庄司さんが来週の研修で使う消耗品の単価表を見ている。';
        q.speech='この'+name+'、1つ何円か分かりますか？';
        q.context=v==='device_care'?'庄司「共用の機器を清掃するものです。注文前に正式な単価を見たくて」':v==='breakroom_item'?'庄司「休憩室で使う備品です。買い足す前に価格を確認したいんです」':v==='office_trial'?'庄司「まず1個試し買いをします。正式な価格を確認したいんです」':v==='event_token'?'庄司「イベントの参加賞を数えています。単価を確定したいんです」':'庄司「来週の研修で必要なんです。見積書の数字を確認しておきたくて」';
        q.slot='備品の単価';q.want='見積書に書ける、正確な単価がほしかった';
      }else if(type==='office_equipment'){
        q.opening='木曜日。庄司さんが部署で検討中の設備・機器の価格を確認している。';
        q.speech='この'+name+'、メーカーの通常価格は何円でしょう？';
        q.context='庄司「購入申請に書くので、数字は正確にしておきたいんです」';
        q.slot='設備の値段';q.want='申請書に書ける、正確な価格がほしかった';
      }else if(type==='household_supplies'){
        q.opening='木曜日。庄司さんが家で使う日用品の買い足しを検討している。';
        q.speech='家で使う'+name+'、通常価格はいくらか分かりますか？';
        q.context='庄司「妻に買い物を頼まれまして。家計簿の金額も確認しておきたいんです」';
        q.slot='日用品の値段';q.want='家計簿に書ける、正確な値段がほしかった';
      }else{
        q.opening='木曜日。庄司さんが、少し照れながら妻へのプレゼントの相談を持ちかけてきた。';
        q.speech='妻への贈り物に'+name+'を考えています。値段はいくらでしょう？';
        q.context='庄司「妻が前に気にしていたものなんです。値段も知っておきたくて」';
        q.slot='妻へのプレゼント';q.want='渡す前に、正確な値段を知っておきたかった';
      }
      q.mode='facts';q.zone=[q.truth,q.truth];
    }else {
      if(type==='office_supplies'){
        const v=q.sceneVariant;
        q.opening=v==='device_care'?'金曜日。庄司さんが昨日の端末清掃用品の発注書を持ってきた。':v==='breakroom_item'?'金曜日。庄司さんが共用スペースの備品予算を確認している。':v==='office_trial'?'金曜日。庄司さんが試験購入する文具の申請額を確認している。':v==='event_token'?'金曜日。庄司さんがイベントの参加賞に必要な予算を確認している。':'金曜日。庄司さんが昨日の研修備品の発注見積もりを持ってきた。';
        q.speech='昨日の'+name+'、1ついくらで申請しましょう？';
        q.context='庄司「経理の私が言うのも何ですが、少し余裕を見ておきたいんです」';
        q.slot='備品の予算取り';q.want='足りなくならない、少し余裕のある予算がほしかった';
        q.zone=[q.truth,Math.max(q.truth+1,Math.ceil(q.truth*1.2))];
      }else if(type==='office_equipment'){
        q.opening='金曜日。庄司さんが昨日の設備・機器の購入申請書を持ってきた。';
        q.speech='昨日の'+name+'、予算にはいくら計上しておきましょう？';
        q.context='庄司「少し余裕がないと、稟議を出し直すことになるので」';
        q.slot='設備の予算取り';q.want='出し直しにならない、少し余裕のある予算がほしかった';
        q.zone=[q.truth,Math.max(q.truth+1,Math.ceil(q.truth*1.15))];
      }else if(type==='household_supplies'){
        q.opening='金曜日。庄司さんが昨日の家の買い物について、予算の確認に来た。';
        q.speech='昨日の'+name+'、買い物の予算はいくら見ておけば安心ですか？';
        q.context='庄司「単価は昨日のとおりですが、家計には少し余裕がほしくて」';
        q.slot='週末の買い物予算';q.want='少し余裕のある買い物予算がほしかった';
        q.zone=[q.truth,Math.max(q.truth+1,Math.ceil(q.truth*1.15))];
      }else{
        q.opening='金曜日。庄司さんが木曜に見せてくれたプレゼントの候補を持って、またやってきた。';
        q.speech='昨日の'+name+'、妻にはいくらくらいに見えると思います？';
        q.context='庄司「渡すときに、値段を気にせず喜んでもらえるかが心配でして……」';
        q.slot='最後の値踏み';q.want='妻が恐縮しない値段に見えてほしかった';
        q.zone=[Math.round(q.truth*.6),Math.round(q.truth*.87)];
      }
      q.mode='social';
    }
  }
  // 相手の本音（回答後にだけ見せる）。商品の用途で変わる3枠は applyProductScene で上書きする。
  const WANT = Object.freeze({
    0:'お世辞だとばれない程度に、若く見られたかった',
    1:'値段より高そうに見えてほしかった',
    2:'値段は正確に当ててほしかった',
    3:'待たされた時間を、短く見積もってほしくなかった',
    4:'お世辞だとばれない程度に、若く見られたかった',
    8:'「いい時に買った」と思ったままでいたかった',
    9:'「え、そんなに前なの！？」と驚いてほしかった'
  });
  // 「549〜686円」のような半端な範囲を切りのよい数字へ広げる。正解をまたがないようにする。
  function roundBand(q) {
    if(q.mode!=='social'||!(q.type==='yen'||q.type==='ratio'))return q.zone;
    const step=n=>n<100?1:Math.pow(10,Math.floor(Math.log10(n))-1);
    const [a,b]=q.zone,t=q.truth;
    let lo=Math.floor(a/step(a))*step(a),hi=Math.ceil(b/step(b))*step(b);
    if(a>=t)lo=Math.max(lo,t);
    if(b<=t)hi=Math.min(hi,t);
    return [lo,hi];
  }
  function upgrade(old, position, variation, opts) {
    const originalPosition=ORDER.indexOf(old.i);
    const sourceScene=SCENES[originalPosition];
    if(!sourceScene)throw new Error('Unknown legacy question '+old.i);
    const today=opts.today||DEFAULT_TODAY;
    let q = Object.assign({}, old, {
      index: position,
      dayIndex: Math.floor(position / 2),
      day: DAYS[Math.floor(position / 2)],
      legacyIndex: old.i,
      character: sourceScene.character,
      opening: INTRO[originalPosition],
      cardType: old.type === 'age' || old.type === 'min' ? 'none' : 'product',
      resultDetail: '',
      publicDetail: '',
      spec: '',
      detail: '',
      hint: '',
      explain: '',
      note: '',
      want: WANT[old.i] || '',
      thisYear: today[0]
    });
    const products=opts.productAssignments||{};
    const chosen=products[q.legacyIndex===8?1:q.legacyIndex===11?7:q.legacyIndex];
    if(chosen){
      q.item=chosen.name;q.source=chosen.source;
      q.factDate=chosen.priceCheckedAt;
      q.publicDetail=cardDetail(chosen.details,chosen.name);
      q.resultDetail='メーカー・ブランド公式の税込価格。';
      q.emoji=chosen.emoji||'🛍️';
      q.truth=chosen.price;q.unit='円';q.type='yen';
      q.imageKey=chosen.imageKey;q.imageFits=chosen.imageFits!==false;q.productId=chosen.id;
      q.sceneOverrides=chosen.sceneOverrides||{};q.sceneVariantOverride=chosen.sceneVariant||null;
      q.speechName=chosen.speechName&&chosen.speechName!==chosen.name?chosen.speechName:informalProductName(chosen.name);
      q.zone=q.legacyIndex===1?[Math.round(chosen.price*1.12),Math.round(chosen.price*1.4)]:[chosen.price,chosen.price];
      q.mode=[2,7].includes(q.legacyIndex)?'facts':'social';
    }
    if(q.legacyIndex===0) {
      // 手がかりは世代の話まで。足し算で年齢が出る数字は書かない。分からないぶん、満点の範囲を広く取る。
      q.truth=[43,42,44][variation];q.zone=[q.truth-8,q.truth-1];q.scale=3;
      q.context='真壁「新人のころは、先輩のポケベルの話に引いてたの。今じゃ私が、ガラケーの話で引かれる側よ」';
      if(opts.firstPerson==='hina'){
        q.person='hina';q.character='hina';
        q.truth=[27,29,30][variation];q.zone=[q.truth+1,q.truth+6];
        q.item='陽菜の年齢';
        q.opening='月曜日。研修会場の前で、後輩の陽菜が受講生と間違えられて困っている。';
        q.speech='さっきまで研修の講師をしてたのに、学生扱いされちゃって。私って何歳くらいに見えます？';
        q.context='陽菜「もう後輩が3人もいるんですよ？ 名札まで見せたのに、受講生と間違えられたんです」';
        q.want='少しだけ大人に見られたかった';
      }
    }
    if (q.legacyIndex === 4) {
      const celeb = CELEBRITIES[variation], age = ageOn(celeb.birth, today);
      q.truth = age;
      q.zone = [age - 8, age - 1];
      q.scale = 3;
      q.mode = 'social';
      q.source = celeb.source;
      q.factDate = today[0]+'-'+String(today[1]).padStart(2,'0')+'-'+String(today[2]).padStart(2,'0');
      q.speech = 'ねえ、私って何歳に見える？ 実は' + celeb.name + 'さんと同い年なの。';
      q.context = '相馬「' + celeb.memory + '」';
      q.item = '相馬さんの年齢';
      q.resultDetail = celeb.name + 'さんは' + celeb.birth[0] + '年' + celeb.birth[1] + '月' + celeb.birth[2] + '日生まれ。';
    }
    if (q.legacyIndex === 3) {
      const w = WAIT_VARIANTS[variation];
      const arrival=localeTimeMinutes(w.arrival)+(opts.arrivalDelta||0);
      const order=localeTimeMinutes(w.checkin)+(opts.orderDelta||0);
      const actualWait=arrival-order, late=arrival-localeTimeMinutes(w.promise);
      q.truth = actualWait;
      // どれだけ早く来ていたかは書かない。遅刻した分数より長いはず、と気づけるかを見る。
      q.zone = [actualWait,Math.round(actualWait*1.6)];
      q.scale = 6;
      q.slot = '待たせたのは何分？';
      q.speech = '私、何分待ってたと思う？';
      q.context = 'あなたの遅刻は' + late + '分。グラスの氷は、もう全部とけている。梨花「早めに来て、席まで取っておいたんだけど？」';
      q.delayMinutes = late;
      q.resultDetail = 'あなたの遅刻は' + late + '分。梨花は' + (actualWait-late) + '分早く来ていたので、待っていたのは' + actualWait + '分。';
      q.cardType = 'none';
    }
    if (q.legacyIndex === 9) {
      const pool=LANDMARKS_POOL.concat(root.N1Catalog?.newLandmarks||[]);
      const l=pool[(opts.landmarkIndex||0)%pool.length];
      q.cardType='history';
      q.item=l.name;q.truth=l.year;q.emoji=l.emoji;q.source=l.source;
      q.mode='social';
      q.zone=[l.year,Math.max(l.year,Math.min(l.year+15,today[0]))];
      q.slot='街の歴史';
      q.speech=(LANDMARK_SAY[l.name]||l.name)+'って、何年に'+l.event+'したと思う？';
      q.context='圭介「当てなくていいよ。『え、そんなに前なの！？』って顔が見たいだけだから」';
      q.publicDetail=l.clue;
      q.resultDetail=l.detail;
    }
    if (q.legacyIndex === 8) {
      const discount = opts.discountRate, purchasePrice=opts.purchasePrice;
      if(!Number.isSafeInteger(purchasePrice)||!discount)throw new Error('Missing Q2 purchase amount or discount');
      q.discountRate=discount;
      // 実際の数字は、割引後の値段。でも梅田がうれしいのは、月曜に払った値段から下がっていないこと。
      q.person='umeda';q.character='umeda';
      q.paid=purchasePrice;q.slot='今いくらで売ってる？';
      q.truth=Math.round(purchasePrice*(100-discount)/100);
      q.zone=[Math.round(purchasePrice*.97),Math.round(purchasePrice*1.3)];
      q.opening = '金曜日。梨花から「梅田さんの' + q.speechName + '、別のお店で' + discount + '%OFFだって。本人には内緒ね」とメッセージが届いた。そこへ、梅田がやってきた。';
      q.speech = '月曜に買った' + q.speechName + '、今いくらくらいで売ってると思う？';
      q.context = '別のお店で' + discount + '%OFFになったことを、梅田はまだ知らない。梅田「買ってよかったなあって、毎日思ってるんだよね」';
      q.note = '別のお店のセールは、ゲームの中だけの架空の設定。';
      q.publicDetail = '月曜の買い物と同じ商品';
      q.resultDetail = '梅田が月曜に払った' + fmt(purchasePrice) + '円の' + discount + '%引き。セールは架空の設定で、公式価格が下がったわけではありません。';
    }
    if (q.legacyIndex === 1) {
      q.context = '梅田「' + q.speechName + 'を買ったんだ。実物、けっこう良くない？」と満足そう。';
    }
    if (q.legacyIndex === 2) {
      q.speech = 'これ、公式の税込価格はいくらだと思います？';
      q.context = '新井「' + q.speechName + 'です。セールとかポイント還元はナシでお願いします」';
    }
    applyProductScene(q);
    if(opts.sideScenes?.[q.legacyIndex]) {
      if(!root.N1SideQuestions)throw new Error('Incidental question bank unavailable');
      q=root.N1SideQuestions.applyToQuestion(q,opts.sideScenes[q.legacyIndex]);
    }
    q.zone=roundBand(q);
    // 正確な数字がそのまま一番うれしい相談。ほかの社交的な質問は「正しいけれど気まずい」になる。
    q.double=!q.micro&&(q.legacyIndex===3||([5,11].includes(q.legacyIndex)&&q.zone[0]===q.truth));
    // 桁を間違えても入力エラーにせず、相手の反応で返す。
    q.min=0;q.max=99999999;
    guardPublic(q);
    return q;
  }
  function createPlan(legacyBuild, legacyPicks, options) {
    if (typeof legacyBuild !== 'function') throw new TypeError('legacyBuild must be a function');
    if (!Array.isArray(legacyPicks) || legacyPicks.length < 12) throw new TypeError('legacyPicks must have >=12 entries');
    const opts=options||{}, order=ORDER.slice();
    // All five weekdays can swap their two encounters; story callbacks use legacy IDs.
    for(let day=0;day<5;day++)if((opts.daySwapMask||0)&(1<<day)){
      const i=2*day;[order[i],order[i+1]]=[order[i+1],order[i]];
    }
    const purchasePrice=opts.productAssignments?.[1]?.price;
    const questions=order.map((id,i)=>upgrade(legacyBuild(id,legacyPicks[id],legacyPicks),i,legacyPicks[id],{...opts,purchasePrice}));
    const pairs = [];
    for (let i = 0; i < 5; i++) pairs.push(questions.slice(2*i,2*i+2));
    const byLegacy=id=>questions.find(q=>q.legacyIndex===id);
    if(byLegacy(7).truth!==byLegacy(11).truth||byLegacy(7).item!==byLegacy(11).item)throw new Error('Gift revisit mismatch');
    if(byLegacy(1).item!==byLegacy(8).item)throw new Error('Shopping revisit mismatch');
    return Object.freeze({version:VERSION,days:DAYS.slice(),questions,pairs,questionCount:10});
  }
  function tone(q,x,grade) {
    if (x === q.truth || grade.exact) return 'exact';
    if (q.mode === 'facts' && grade.score >= 90) return 'near';
    // 満点の範囲に入っていれば、必ず「うれしい」側の反応にする。
    const inBand = x >= q.zone[0] && x <= q.zone[1];
    if (q.micro && q.mode !== 'facts' && inBand) return 'social';
    // 実際の値段とほぼ同じなら、高い・安いで厳しく返さない。
    if (!q.micro && q.mode !== 'facts' && q.type === 'yen' &&
        (Math.abs(x - q.truth) <= Math.max(q.legacyIndex===1?20:1,Math.round(q.truth*(q.legacyIndex===1?.03:.01)))||
         (q.legacyIndex===1 && x>q.truth && x<q.zone[0]))) return 'near';
    if (!q.micro && q.mode !== 'facts' && (grade.air >= 90 || grade.success)) return 'social';
    // 金曜のセール。割引後の値段に近いほど、梅田には伝わってしまう。
    if (q.legacyIndex === 8 && !q.micro) {
      if (Math.abs(x - q.truth) <= Math.max(1, Math.round(q.truth * .05))) return 'near';
      if (x < q.truth) return 'extremeLow';
      if (x < q.zone[0]) return 'low';
      return x >= q.paid * 2 ? 'extremeHigh' : 'high';
    }
    if (q.type === 'yen' || q.type === 'ratio' || q.type === 'count') {
      const ratio = x / q.truth;
      if (ratio <= 0.35) return 'extremeLow';
      if (ratio >= 3.5) return 'extremeHigh';
      return x < q.zone[0] ? 'low' : 'high';
    }
    if (q.type === 'year') {
      if (x > q.thisYear) return 'extremeHigh';
      if (x <= q.truth - 80) return 'extremeLow';
      return x < q.truth ? 'low' : 'high';
    }
    const delta = x - q.truth, extreme = q.type === 'min' ? 30 : 15;
    if (q.type === 'min' ? x <= q.truth * .4 : delta <= -extreme) return 'extremeLow';
    if (delta >= extreme) return 'extremeHigh';
    return delta < 0 ? 'low' : 'high';
  }
  function lines(speaker, a, b, others) {
    const list=[{speaker,text:a}];if(b)list.push({speaker,text:b});
    if(others)list.push.apply(list,others);
    return list;
  }
  function react(q,x,grade) {
    requireSafe(x,'answer');
    if (!q || !Number.isSafeInteger(q.truth)) throw new TypeError('invalid question');
    const t=tone(q,x,grade||{});
    const speaker=person(q);
    if(q.micro){
      const v=q.lines[t]||q.lines[x<q.truth?'low':'high'];
      return {kind:t,score:grade.score,exact:t==='exact',lines:lines(speaker,v[0],v[1])};
    }
    const names = {
      0:{
        exact:['……正解。','ねえ、普通ここでちょっと若めに言わない？ いや、正解なんだけど。'],
        social:['あら、そう見える？','ちょっと待って。もう一回言って。今度は録音するから。'],
        low:['そんなに若い？','それって、私に言わせたみたいになるじゃない。'],
        high:['……そう。','まだ午前中なんだけど、今日はもう帰ろうかな。'],
        extremeLow:['若返りすぎ！','今度は年齢じゃなくて時空を見直してもらえる？'],
        extremeHigh:['あのね、私の年齢を聞いたの。','会社の創業年を聞いたわけじゃないから。']
      },
      1:{
        exact:['え、なんでピタリなの？','今までで一番どうでもいいところを見抜かれてしまった。'],
        near:['え、ほぼピッタリじゃん！','そこまで分かるなら、もう少しだけ得した気分を味わわせてよ。'],
        social:['でしょ？ いいものに見えるよね！','でも実はもう少し安かったんだよ。今日、これだけは聞いてほしかった。'],
        low:['いや、ちょっと待って。','それ言われると「買い物上手」じゃなくて「選ぶ目がない人」になるから。'],
        high:['ちょっと高めに見積もったね。','でも、買った本人としては悪い気はしないよ。'],
        extremeLow:['その値段だと充電器の箱も買えないかも。','いや、物によるけど。'],
        extremeHigh:['いくら僕が買い物好きでもさ。','今それ答えたのって円？ 別の通貨じゃない？']
      },
      2:{
        exact:['正解。','ちなみに僕はまだ持ってないです。買う前に値段を調べるのが趣味なので。'],
        near:['惜しい、あと少しです。','ここまで近いなら、値札を見たかどうかだけの差ですね。'],
        low:['もっとします。','安く見られると、調べた僕まで切なくなるんですよ。'],
        high:['そこまではしません。','期待しすぎると、値札を見たとき逆に冷めますよ。'],
        extremeLow:['それは店頭の試供品の価格ですか？','たぶん試供品もその価格ではないです。'],
        extremeHigh:['予算承認が必要な価格ですね。','……僕は買いませんよ？']
      },
      3:{
        exact:['正解。待ったのは'+fmt(q.truth)+'分。','正解を当ててほしくて聞いてるわけじゃないんだけど？'],
        social:['……うん。ちゃんと分かってるんだ。','じゃあ、ケーキで手を打ってあげる。'],
        low:['もっと待ってたよ。','氷がとけるのって、けっこう時間かかるんだからね。'],
        high:['ちょっと盛りすぎ。','そんなに待ってたら、先にメニュー全部食べてるわ。'],
        extremeLow:['その時間で済んでたら、まだ笑ってた。','あ、今も笑ってはいる。笑顔の種類が違うけど。'],
        extremeHigh:['私を遭難者にしないで。','そこまでなら保護要請してる。']
      },
      4:{
        exact:['正解！','同い年って言っただけなのに、ちゃんと分かるのね。芸能人の歴史って奥深いわ。'],
        social:['あら、うれしい。少し若く見てくれたのね。','その答え、今夜、鏡を見るときに思い出すわ。'],
        low:['あら、お上手。……お上手すぎるわ。','もう少し控えめなら、信じてあげたのに。'],
        high:['そんなに上に見える？','テレビの再放送で時代感覚が混ざってない？'],
        extremeLow:['そこまで若いと、計算が合わないの。','懐かしがってる自分の方が怖くなってきたわ。'],
        extremeHigh:['それは私の年齢？ テレビの歴史？','どっちにしても少し長いわね。']
      },
      5:{
        exact:['すごい、正解です。','値段は合ってます。でも、送別品で「正確に当てられる」のも少し怖いですね。'],
        near:['ほぼ値札と同じです。','……これ、渡すときには値札を外した方がよさそうですね。'],
        social:['そう、そのくらいに見えてほしくて！','お返しを気にさせない包装、ありますかね……？'],
        low:['安っぽい……ですか。','包装紙を二重にすれば変わりますかね。変わらないか。'],
        high:['えっ、高そうに見えます？','贈る前に「お返し不要です」って紙を入れようかな。'],
        extremeLow:['予算どころかリボン代かもしれません。','あの、悪気がないのは分かってます。'],
        extremeHigh:['そんな高級品に見えたら、逆に渡しづらいです。','領収書を同封するのも違いますよね……。']
      },
      9:{
        exact:['正解。……あれ、驚かないの？','僕、聞く相手を間違えた。'],
        social:['残念、もっと前なんだよ！','その顔。その顔が見たかった。'],
        low:['いや、そこまで昔じゃない。','驚かせるつもりが、こっちが驚いた。'],
        high:['さすがに、もっと前からあるよ。','意外と、僕らが思ってるより長くここに立ってるんだ。'],
        extremeLow:['さすがに昔すぎるって。','驚かせたいのは、僕のほうなんだけど。'],
        extremeHigh:['それ、まだ未来じゃない？','完成予定を聞いてるんじゃないからね。']
      },
      7:{
        exact:['……正解です。','経理としては完璧。夫としての相談相手としては、少々緊張しますね。'],
        near:['ほぼ正解です。','経理だと端数まで気になりますが、贈り物の相談としては十分ですね。'],
        social:['そのくらいに見えるんですね。','妻が気負わずに受け取ってくれたら、値段は二の次です。'],
        low:['実際は、もう少ししますね。','贈り物は減価償却できないので、慎重に選びたいんです。'],
        high:['そこまではしませんね。','あやうく、決裁の印鑑をもらいに行くところでした。'],
        extremeLow:['その金額だと梱包資材の見積もりかもしれません。','数字を確認したいのは職業病ですね。'],
        extremeHigh:['その場合、まず稟議書ですね。','……いや、妻への贈り物には稟議はいらないのか。']
      },
      8:{
        exact:['……やけに具体的だね。','もしかして、見た？ どこかで、見たんだね？'],
        near:['えっ、そんなに下がってるの！？','月曜の僕に、せめて金曜まで待てって言ってほしかった。'],
        social:['だよね！ そのくらいするよね！','いい時に買ったなあ。ほんと、いい時に買った。'],
        low:['あれ、ちょっと下がってる……？','いや、聞かなかったことにする。僕は何も聞いてない。'],
        high:['えっ、値上がりしてるの！？','もう1個買っておけばよかった……！'],
        extremeLow:['それ、中古の値段じゃない？','中古だって言って。お願いだから。'],
        extremeHigh:['プレミアついてるじゃん！','売らないよ？ 売らないけど、もう一回言って。']
      },
      11:{
        exact:['……そこまで正確に答えますか。','妻にもそう言われるのが少し心配でして。ありがとうございます。'],
        near:['ほとんど実際の値段と同じですね。','数字は近いんですが、妻には値段を気にせず受け取ってほしいんですよね。'],
        social:['そのくらいに見えるんですね。','よかった。値札を気にせず渡せそうです。'],
        low:['少し控えめに見えましたか。','……まあ、気持ちで選んだので。そう言ってみます。'],
        high:['そんなに高そうですか。','次は包装紙の色を変えましょうか。値段は変わりませんが。'],
        extremeLow:['その額に見えるとは……。','私のプレゼント選び、期末監査より難しいですね。'],
        extremeHigh:['まさかその価格に見えるとは。','家計簿の方まで心配になってきました。']
      }
    };
    if(q.situationType==='household_supplies'&&[7,11].includes(q.legacyIndex)){
      const scenes=q.legacyIndex===7?{
        exact:['その価格で合っています。','家の買い物でも、単価はきっちり確認したいんです。'],
        near:['ほとんど同じ額ですね。','最後の端数だけ確認します。'],
        low:['実際はもう少し高いようです。','買い物の予算には気をつけておきます。'],
        high:['そこまではしないはずです。','まだまとめ買いする予定はありません。'],
        extremeLow:['その金額では売っていないでしょうね。','家計簿の予算欄を埋め直します。'],
        extremeHigh:['そんな買い物でしたっけ。','帰宅前に値札を見てきます。']
      }:{
        exact:['価格そのものはその額です。','実際の買い物には少し余裕を残しておきたいですね。'],
        near:['実際の価格にかなり近いです。','家計の予算でも、それくらいなら安心ですね。'],
        social:['そのくらい確保しておけば安心ですね。','予算を使い切らなければ、その分は残しておけますし。'],
        low:['それだけだと少し足りないかもしれません。','買い足しを頼まれたときに困りそうです。'],
        high:['ずいぶん余裕がありますね。','家計簿に根拠を残しておいた方がよさそうです。'],
        extremeLow:['その予算だとレジの前で立ち止まりそうです。','念のため少し足しておきます。'],
        extremeHigh:['そんな大きな買い物ではないつもりです。','家計簿の桁を一度確認しましょうか。']
      };
      const v=scenes[t]||scenes.low;
      return {kind:t,score:grade.score,exact:t==='exact',lines:lines(speaker,v[0],v[1])};
    }
    if([5,7,11].includes(q.legacyIndex)&&q.situationType&&
       q.situationType!=='farewell_gift'&&q.situationType!=='spouse_gift') {
      const isSupplies=q.situationType==='office_supplies';
      const scenes={
        5:{
          exact:['その価格なんですね。','ぴったりすぎて、予備のぶんの言い訳が思いつきません。'],
          near:['もう、ほとんどその値段です。','あとほんの少しだけ、余裕がほしいんですよね……。'],
          social:['そのくらいあれば安心ですね。','少しだけ予算に余裕を持てそうです。'],
          low:['それだと予算が足りなくなるかも。','追加で申請するのが一番気まずいんですよね。'],
          high:['かなり余裕を持ちますね。','上司にその理由を説明できるかな……。'],
          extremeLow:['その金額では発注できません……。','足りない分は私のポケットから、ってわけにもいかないですし。'],
          extremeHigh:['そんな予算なら別の事業が始められそうです。','経理さんに目を丸くされますね。']
        },
        7:{
          exact:['その単価で間違いありません。','見積書が一枚片づきました。ありがとうございます。'],
          near:['ほとんど一致しています。','端数だけ見積書と照合しますね。'],
          social:['近いですね。','単価表の照合には助かります。'],
          low:['もう少し高いようです。','発注数を掛けると、少しの差も無視できません。'],
          high:['それでは少し予算を使いすぎます。','いったんメーカーの価格表を確認します。'],
          extremeLow:['その単価なら助かるのですが。','現実の見積書はもう少し厳しいですね。'],
          extremeHigh:['いったい何セットの予算ですか。','今回は1点の価格を聞いているんです。']
        },
        11:{
          exact:['単価は確かにその通りです。','ただ、予算申請だと少し余裕を持つか悩みますね。'],
          near:['そこまで近い数字なら、根拠は十分ですね。','もう少し余裕を持たせるべきかだけ考えます。'],
          social:['なるほど、少し上乗せするんですね。','その理由なら予算案も通しやすそうです。'],
          low:['少し控えめすぎるかもしれません。','足りない場合、もう一度申請することになります。'],
          high:['余裕がありますね。','でも説明を求められたら、根拠を用意しないと。'],
          extremeLow:['それでは注文票が途中で止まりそうです。','差額をどこから持ってくるか考えます。'],
          extremeHigh:['その金額だと部長の決裁が必要になりそうです。','……そこまでの買い物だったでしょうか。']
        }
      };
      const arr=scenes[q.legacyIndex][t]||scenes[q.legacyIndex].low;
      let out=lines(speaker,arr[0],arr[1]);
      if(!isSupplies){
        if(q.legacyIndex===11&&t==='social')out=lines(speaker,'少し余裕を見て予算を組むんですね。','本体価格との差は、ちゃんと説明してから申請します。');
      }
      return {kind:t,score:grade.score,exact:t==='exact',lines:out};
    }
    if(q.legacyIndex===0&&q.person==='hina'){
      const variants={
        exact:['え、当たり！','さっきまで受講生扱いだったのに、やっと年齢を分かってもらえました。'],
        near:['ほとんど合ってるんですけどね。','この差で、名札の説得力まで変わるんですかね。'],
        social:['そのくらいに見えます？','よかった。今度の研修では、最初から講師だと信じてもらえるかな。'],
        low:['やっぱり学生に見えますか。','明日はジャケットを変えてみようかな……。'],
        high:['ちょっと上に見積もりすぎです！','大人っぽいと老けてるは違うんですから。'],
        extremeLow:['それ、何年生だと思ってます？','まだ小学校の校舎に入りそうな数字ですよ。'],
        extremeHigh:['そこまでのベテランには見えません！','まだ講師を引退する予定はありませんから。']
      };
      const hi=variants[t]||variants.low;
      return {kind:t,score:grade.score,exact:t==='exact',lines:lines('陽菜',hi[0],hi[1])};
    }
    const script = names[q.legacyIndex] && names[q.legacyIndex][t] || ['……なるほど。','数字って難しいですね。'];
    let out=lines(speaker,script[0],script[1]);
    if(q.legacyIndex===1 && t==='high' && x>q.truth*1.5)out=lines(speaker,'そこまでは高くないよ。','でも、実際より高く見えるなら悪い気はしないな。');
    if(q.legacyIndex===1 && q.item.indexOf('アダプタ')>=0 && t==='high')out=lines(speaker,'充電器にその額？','スマホの方が先にびっくりして電源落ちそう。');
    if(q.legacyIndex===1 && q.item.indexOf('Alarmo')>=0 && t==='high')out=lines(speaker,'目覚まし時計にその値段？','その額なら、起こすだけじゃなくて会社まで送ってほしい。');
    if(q.legacyIndex===1 && q.item.indexOf('ヘッドホン')>=0 && t==='high')out=lines(speaker,'ヘッドホンにそこまで出せないよ！','財布の悲鳴までは、ノイキャンできないからね。');
    if (q.legacyIndex===3 && t==='low' && x===q.delayMinutes) {
      out=lines(speaker,'それ、あなたが遅刻した時間でしょ。','私は、その前から待ってたの。');
    }
    if (t==='near' && q.mode==='facts') {
      const delta=Math.abs(x-q.truth);
      if(q.type==='yen' && delta===1) {
        if(q.legacyIndex===2) out=lines(speaker,'惜しい、1円' + (x<q.truth?'足りない':'多い') + 'です。','この1円、今夜ずっと気になりますね。');
        else if(q.legacyIndex===7) out=lines(speaker,'誤差は1円ですね。','経理としては直しますが、プレゼント選びとしてはほぼ正解です。');
      }
    }
    if (q.legacyIndex===1 && t==='extremeLow') {
      const noun=informalProductName(q.item);
      out=lines(speaker,'その額で'+noun+'が買えるなら、もう1つ買ってるよ。','いや、それなら自慢する前にみんなに教えてる。');
    }
    if(q.legacyIndex===9 && t==='extremeLow' && x<1868)out=x<1603?
      lines(speaker,'それ、教科書の最初のほうじゃない？','驚かせたいのは、僕のほうなんだけど。'):
      lines(speaker,'それ、まだ江戸時代だよ。','ちょんまげの人しか見に来ないって。');
    if(q.legacyIndex===8){
      const kept=['social','high','extremeHigh'].includes(t);
      out=out.concat([{speaker:'梨花（LINE）',text:kept?
        '梅田さんから、上機嫌なスタンプが3つ来た。……内緒にしてくれたんだね。':
        '梅田さんに、急に既読スルーされたんだけど。……言った？'}]);
    }
    return {kind:t,score:grade.score,exact:t==='exact',lines:out};
  }
  // 一日の終わりに、その人がどうなったかを一言で返す。回答の結果で変わる。
  const RECAP = Object.freeze({
    makabe:{exact:'真壁先輩とは、今日はもう目が合わなかった。',good:'真壁先輩から、お菓子のお裾分けが回ってきた。',bad:'真壁先輩は、いつもより早く帰った。'},
    hina:{exact:'陽菜は、名札の文字を大きくするらしい。',good:'陽菜の背すじが、心なしか伸びていた。',bad:'陽菜は、ジャケットの通販サイトを真剣に見ていた。'},
    purchase:{exact:'梅田は、買い物の話をぴたりとしなくなった。',good:'梅田は、買い物の話をまだ楽しそうにしていた。',bad:'梅田は、レシートをそっと財布にしまった。'},
    quiz:{exact:'新井に、値段仲間だと思われたらしい。',good:'新井は、もう次の商品を調べはじめている。',bad:'新井は、値段の話をまだしている。'},
    wait:{exact:'梨花には、ケーキをおごることで話がついた。',good:'梨花には、ケーキをおごることで話がついた。',bad:'梨花からの返信が、今日は一文字だけだった。'},
    souma:{exact:'相馬さんは「よく見てるわね」とだけ言った。',good:'相馬さんは、懐かしい番組の話をたっぷり聞かせてくれた。',bad:'相馬さんは、帰りぎわに手鏡を取り出していた。'},
    farewell:{exact:'藤野さんは、値札をはがすのに苦労している。',good:'藤野さんは、うれしそうに包装紙を選びに行った。',bad:'藤野さんは、まだ紙袋の前で悩んでいる。'},
    budget:{exact:'藤野さんの予算案は、ぴったりすぎて一度戻ってきた。',good:'藤野さんの予算案は、一発で通ったらしい。',bad:'藤野さんは、電卓をもう一度たたいていた。'},
    price:{exact:'庄司さんは、無言で深くうなずいた。',good:'庄司さんは、端数だけ自分で確かめていた。',bad:'庄司さんは、同じ数字を三回確かめていた。'},
    landmark:{exact:'圭介は、次は別の人に出題すると言っていた。',good:'圭介は、満足そうに帰っていった。',bad:'圭介は、もっと驚かせる建物を探しはじめた。'}
  });
  // 地の文での呼び方
  const CALL = Object.freeze({
    makabe:'真壁先輩',umeda:'梅田',arai:'新井',rika:'梨花',souma:'相馬さん',
    fujino:'藤野さん',shoji:'庄司さん',keisuke:'圭介',hina:'陽菜'
  });
  function recapFor(q,row) {
    if(row.timeout)return CALL[q.person]+'は、返事を待たずに行ってしまった。';
    const set=q.micro?q.recap:RECAP[
      q.legacyIndex===0?q.person:q.legacyIndex===1?'purchase':q.legacyIndex===2?'quiz':
      q.legacyIndex===3?'wait':q.legacyIndex===4?'souma':q.legacyIndex===7?'price':
      q.legacyIndex===9?'landmark':q.situationType==='farewell_gift'?'farewell':'budget'];
    return row.exact?set.exact:row.score>=80?set.good:set.bad;
  }
  function dayBreak(dayIndex,history,questions) {
    if(!Number.isInteger(dayIndex)||dayIndex<0||dayIndex>=4)throw new RangeError('dayIndex 0-3');
    const encounters=questions.map((q,i)=>({q,row:history[i]})).filter(x=>x.q.dayIndex===dayIndex);
    if(encounters.length!==2||encounters.some(x=>!x.row))throw new Error('Day break requires two answered questions for that day');
    return {
      dayIndex,day:DAYS[dayIndex],
      score:encounters.reduce((n,x)=>n+x.row.score,0),
      title:DAYS[dayIndex]+'の振り返り',
      recaps:encounters.map(x=>({person:x.q.person,text:recapFor(x.q,x.row)})),
      nextIntro:NEXT_DAY[dayIndex]
    };
  }
  function epilogue(history) {
    if(!Array.isArray(history)||history.length!==10)throw new Error('Need all ten answers');
    const last=history.find(x=>x.legacyIndex===11),gift=history.find(x=>x.legacyIndex===7);
    const exact=!!last.exact;
    const social=(last.air||0)>=90;
    const administrative=last.situationType==='office_supplies'||last.situationType==='office_equipment';
    const household=last.situationType==='household_supplies';
    const linesOut=last.timeout?(
      household||administrative?
       [{speaker:'庄司',text:'お返事、来週でも大丈夫ですよ。'},{speaker:'庄司',text:'それまでに、こちらで電卓をたたいておきます。'}]:
       [{speaker:'庄司',text:'お返事、来週でも大丈夫ですよ。'},{speaker:'庄司',text:'……渡すのは、今夜なんですけどね。'}]
    ):household?(
      exact?
       [{speaker:'庄司',text:'通常価格は正解です。'},{speaker:'庄司',text:'家計の予算は、ほんの少し余裕を持つことにします。'}]:
       social?
       [{speaker:'庄司',text:'そのくらいあれば週末の買い物も安心です。'},{speaker:'庄司',text:'余ったら次の買い物に回せますね。'}]:
       [{speaker:'庄司',text:'家計簿の数字も意外と難しいんですね。'},{speaker:'庄司',text:'もう一度、買い物の予定と照らしてみます。'}]
    ):administrative?(
      exact?
       [{speaker:'庄司',text:'単価の正確さは完璧ですね。'},{speaker:'庄司',text:'申請のときだけは、少し余裕を見ておくことにします。'}]:
       social?
       [{speaker:'庄司',text:'なるほど、予算にはそのくらいの余裕を取るんですね。'},{speaker:'庄司',text:'これなら次の申請も安心して出せそうです。'}]:
       [{speaker:'庄司',text:'予算案、もう一度確認してみます。'},{speaker:'庄司',text:'会社の数字も、正確なだけでは済まないんですね。'}]
    ):(
      exact?
       [{speaker:'庄司',text:'実際の数字をそこまで正確に答えられると、うれしいような、怖いような。'},{speaker:'庄司',text:'……でも妻には、値段じゃなくて気持ちを伝えます。経理の仕事は、月曜からにします。'}]:
       social?
       [{speaker:'庄司',text:'それくらいに見えるなら、気負わず渡せそうですね。'},{speaker:'庄司',text:'妻には「相場より気持ちです」と言おう……それは言わない方がいいか。'}]:
       [{speaker:'庄司',text:'値段を答えるだけなのに、こんなに難しいんですね。'},{speaker:'庄司',text:'贈り物の相手に、同じ質問はしないことにします。'}]
    );
    const sum=history.reduce((n,a)=>n+a.score,0);
    return {title:'数字に正解しても、会話に正解するとは限らない。',average:Math.round(sum/10),lastStyle:exact?'precision':social?'empathy':'mixed',lines:linesOut,rememberedThursday:gift.truth};
  }
  const api=Object.freeze({
    VERSION,ORDER,DAYS,SCENES,CELEBRITIES,WAIT_VARIANTS,
    createPlan,react,dayBreak,epilogue,guardPublic,ageOn,situationOf,CALL,LANDMARKS_POOL
  });
  root.N1ScenarioV04=api;
  if(typeof module!=='undefined' && module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
