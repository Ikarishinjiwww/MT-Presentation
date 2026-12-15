/* content.js — ALL user-visible wording lives here.
   Japanese is primary; `zh` fields are small Chinese sub-labels, hidden everywhere when SHOW_ZH = false.
   In longer Japanese strings "|" marks a place where the line MAY wrap (it is never displayed);
   text between two "|" is kept together. */
window.MT_CONTENT = {
  SHOW_ZH: true,

  session: 'Music Therapy｜プロジェクト研究',
  sessionShort: 'Music Therapy',
  date: '2026.12.16',
  expectedDefault: 9,

  tabs: {
    checkin: { ja: 'チェック|イン', zh: '签到' },
    vote: { ja: '7つの|主張', zh: '7个主张' },
    write: { ja: '一行', zh: '一行' },
    after: { ja: 'おわりに', zh: '结束' },
    handout: { ja: '資料', zh: '资料' }
  },
  tabLocked: 'まだ開いていません',
  tabDoneMark: '✓',

  privacy: {
    ja: '匿名です。|回答は今日の発表の中だけで使い、|データは授業のあとに消去します。|書いた一行だけは、名前なしで、|クラスの歌詞カードに残ります。|どの質問もスキップできます。',
    zh: '匿名。回答只在今天的发表中使用，数据课后删除。只有你写的那一行会不带名字留在全班的歌词卡上。任何一题都可以跳过。'
  },

  idle: { ja: 'スクリーンを|見ていてください', zh: '请看屏幕' },
  song: { ja: 'スマホを置いて、|ウクレレをどうぞ', zh: '放下手机，拿起尤克里里吧' },

  sent: '送信しました ✓（変更できます）',
  sending: '送信中…',
  failed: '送信できませんでした。|自動で再送します',
  skipped: 'スキップしました（あとから回答できます）',
  submit: '送信',
  resend: '変更を送信',
  skip: 'スキップ',
  toastStep: 'スクリーンが次に進みました',
  toastGo: '移動',
  toastClose: '閉じる',
  charCount: '{n} / {max}',

  mood: {
    q: { ja: 'いまの気分に|近い顔を|選んでください', zh: '请选择最接近你现在心情的表情' },
    qAgain: { ja: 'いまの気分', zh: '现在的心情' },
    /* six levels, index = face - 1 (0 = unhappiest); shown left to right from the happiest (6) to the unhappiest (1) */
    labels: ['とても沈んでいる', '沈んでいる', 'すこし沈んでいる', 'すこし明るい', '明るい', 'とても明るい'],
    labelsZh: ['非常低落', '低落', '有点低落', '有点明朗', '明朗', '非常明朗']
  },
  MOOD_LEVELS: 6,
  ios: {
    q: { ja: 'いまの『わたし』と|『このクラス』の関係を、|いちばんよく表している図を|選んでください', zh: '请选出最能表示现在的“我”和“这个班”之间关系的一幅图' },
    qAgain: { ja: 'いまの『わたし』と|『このクラス』', zh: '现在的“我”和“这个班”' },
    self: 'わたし',
    group: 'このクラス',
    labels: ['1：重なりなし', '2', '3', '4', '5', '6', '7：いちばん重なる'],
    source: 'Aron, Aron, & Smollan (1992) の |Inclusion of Other in the Self Scale を、|Pearce, Launay, & Dunbar (2015) に|ならって|『自分』と『クラス全体』に|置きかえたもの。|図は原論文の作図規則|（総面積一定・|重なりが等間隔に増加）に|従って描き直した'
  },
  /* Inclusion-of-Other-in-the-Self pairs (Aron, Aron & Smollan, 1992), scored 1 (no overlap) … 7.
     Units: diameter of the circles in pair 1 = 1; d = circle diameter, dist = centre-to-centre distance.
     Construction rule of the paper: total area constant, overlap increases linearly
     (0, 13, 26, 39, 52, 65, 78 % of one circle's area). All pairs are drawn at one common scale. */
  IOS_PAIRS: [
    { d: 1.000, dist: 1.050 },
    { d: 1.034, dist: 0.793 },
    { d: 1.072, dist: 0.670 },
    { d: 1.115, dist: 0.558 },
    { d: 1.162, dist: 0.450 },
    { d: 1.217, dist: 0.339 },
    { d: 1.280, dist: 0.222 }
  ],
  /* Alternative (not used): values measured from the printed figure of the 1992 paper. */
  IOS_PAIRS_PRINT: [
    { d: 1.000, dist: 1.047 },
    { d: 1.026, dist: 0.815 },
    { d: 1.042, dist: 0.752 },
    { d: 1.090, dist: 0.596 },
    { d: 1.130, dist: 0.452 },
    { d: 1.163, dist: 0.368 },
    { d: 1.235, dist: 0.217 }
  ],
  songQ: { ja: '好きな曲を一つ|（迷ったら、|最近よく聴いている曲）', zh: '一首你喜欢的歌（拿不定的话，写最近常听的歌）' },
  songMax: 40,

  vote: {
    q: { ja: '7つの主張から、|「研究でしっかり|確かめられていそう」と|「まだあまり|確かめられていなさそう」を|ひとつずつ選んでください', zh: '请各选一个：看起来已经被研究确认得比较充分的／看起来还没怎么被确认的' },
    a: { ja: '確かめられて|いそう', zh: '看起来已被充分确认' },
    b: { ja: 'まだ|確かめられて|いなさそう', zh: '看起来还没怎么被确认' },
    aShort: '確かめられて|いそう',
    bShort: 'まだ|確かめられて|いなさそう',
    none: '未選択'
  },
  claims: [
    { id: 1, ja: '失語：|歌うことで|言葉を取り戻せる人がいる', zh: '失语：有些人能靠唱歌找回语言' },
    { id: 2, ja: 'ストレス・不安を|減らす', zh: '减轻压力与焦虑' },
    { id: 3, ja: '痛みを|和らげる', zh: '缓解疼痛' },
    { id: 4, ja: '化学療法中の|吐き気を|和らげる', zh: '减轻化疗中的恶心' },
    { id: 5, ja: '音楽は|情動・記憶・運動の|脳領域も|活動させる', zh: '音乐还会激活情绪·记忆·运动相关脑区' },
    { id: 6, ja: '音楽に合わせて動くと、|不安・抑うつ・怒り・ストレスが|下がる', zh: '随音乐舞动与焦虑·抑郁·愤怒·压力下降相关' },
    { id: 7, ja: '認知症：|生活の質・記憶・|身体の協調・興奮を|改善する', zh: '认知症：改善生活质量·记忆·协调·躁动' }
  ],

  /* evidence verdicts shown on the screen's vote view after cmd "verdict" (never sent through the relay) */
  VERDICTS: { 1: '研究は、まだそこまで言えていない', 2: '研究がそろっている', 3: '研究がそろっている', 4: '一部で確かめられている', 5: '研究がそろっている', 6: '一部で確かめられている', 7: '研究は、まだそこまで言えていない' },
  /* the rail marker's physical state for each verdict above (2 full / 1 partial / 0 hollow); not text */
  VERDICT_LEVEL: { 1: 0, 2: 2, 3: 2, 4: 1, 5: 2, 6: 1, 7: 0 },

  line: {
    q: { ja: 'あなたの一行', zh: '你的一行' },
    pre: 'わたしには',
    ga: 'が',
    verbs: ['ある', 'いる'],
    placeholder: '　',
    max: 20,
    notes: [
      { ja: '軽いことで十分', zh: '轻松的内容就够了' },
      { ja: '書かなくてもいい', zh: '不写也可以' },
      { ja: '名前は出ません。|あとで、この中の誰かが読み、|クラスの歌詞カードに残ります', zh: '不会显示名字。之后由在座的某个人来读，并留在全班的歌词卡上。' }
    ]
  },

  /* after-step question (v2 proposal, single choice). Groups: moments about other people / about the sound. */
  moment: {
    q: { ja: 'いちばん印象に残ったのは、|どの瞬間でしたか', zh: '印象最深的是哪个瞬间？' },
    groups: [
      { id: 'people', ja: '人とのやりとり', zh: '与人的互动' },
      { id: 'sound', ja: '音', zh: '声音' }
    ],
    options: [
      { id: 'mine', group: 'people', ja: '自分の行が|読まれたとき', zh: '自己写的那行被读出来时' },
      { id: 'turn', group: 'people', ja: '自分が読む番に|なったとき', zh: '轮到自己读的时候' },
      { id: 'others', group: 'people', ja: 'ほかの人の行を|聞いたとき', zh: '听到别人写的那行时' },
      { id: 'aru', group: 'people', ja: 'みんなで|「あるある！」と|言ったとき', zh: '大家一起说「あるある！」时' },
      { id: 'together', group: 'sound', ja: 'ウクレレの音が|そろったとき', zh: '尤克里里的声音合在一起时' },
      { id: 'none', group: null, ja: 'とくにない', zh: '没有特别的' }
    ]
  },

  sheet: {
    label: 'このクラスの一曲',
    title: 'みんな なにかが ある',
    credit: '作詞：このクラス',
    empty: '（まだ行がありません）',
    save: '画像として保存',
    fileName: 'minna-nanika-ga-aru.png',
    thanks: { ja: 'ありがとうございました', zh: '谢谢大家' }
  },

  /* ---------- stage operator strings (tool-stage agent's block; standalone chrome, setup desk, link guard) ---------- */
  stageOps: {
    localPage: 'このページはパソコン内のファイルから開いています。スマホ用のリンクとQRは公開サイトのアドレスで作ります。',
    deskRoom: 'ルーム',
    deskLine: 'わたしの一行',
    deskLinks: 'リンク',
    deskMore: 'そのほか（進行・行の管理・書き出し）',
    lineEmpty: 'まだ入っていません',
    now: 'いま'
  },

  /* ---------- screen ---------- */
  screen: {
    joinInstr: 'カメラで|読み取ってください',
    joined: '参加 {n}',
    answered: '回答 {n} / {m}',
    voted: '投票 {n} / {m}',
    lines: '一行 {n} / {m}',
    addLine: '＋',
    addLineLabel: '行を追加',
    add: '追加',
    cancel: 'やめる',
    revealHint: '',
    legendA: '確かめられて|いそう',
    legendB: 'まだ|確かめられて|いなさそう',
    status: { ok: '接続中', down: '再接続中…', offline: 'オフライン（ローカルで継続）', demo: 'デモ', pending: '未送信 {n}' },
    nocrypto: 'このページは暗号化（WebCrypto）を使えません。|https:// か http://localhost で|開いてください。',
    badlink: 'リンクが不完全です。|QRコードを|もう一度読み取ってください。',
    views: { setup: '設定', join: '参加', checkin: 'チェックイン', songs: '曲', vote: '投票', write: '一行', conductor: '演奏', results: '結果', moments: '瞬間', sheet: '歌詞' },
    steps: { idle: '待機', checkin: 'チェックイン', vote: '7つの主張', write: '一行', song: '演奏', after: 'おわりに', sheet: '歌詞', end: '終了' }
  },

  /* song form: refrain cycle after every `refrainEvery` lines (0 = only at the beginning and the end),
     `endingRefrains` refrain cycles before the final chord, `introCycles` strum-only cycles (only when started from stop) */
  SONG_FORM: { refrainEvery: 5, endingRefrains: 1, introCycles: 1 },
  /* backing level during beats 1–8 of line cycles (one person reads); 0 disables */
  BACKING_DUCK_DB: -6,
  TEMPO_DEFAULT: 72,

  conductor: {
    zones: ['ひとりが読む', '「あるある！」', '弾くだけ'],
    response: 'あるある！',
    refrain: 'みんな なにかが ある',
    refrainLabel: 'サビ',
    quiet: '小さく',
    presenter: 'えき',
    seatsInfo: '席 {n}',
    intro: 'イントロ',
    countIn: ['1', '2', '3', '4'],
    ending: '♪',
    start: 'スタート',
    stop: 'ストップ',
    restart: 'はじめから',
    practice: '練習',
    prev: '◀',
    next: '▶',
    volume: '音量',
    sound: 'クリックして音を出す',
    armed: 'つぎの小節から本番',
    ready: 'スペースで開始',
    ended: 'おわり',
    counter: '{n} / {m}',
    planInfo: '{n}行 · {t}',
    cardCounter: '{n} / {m}',
    tempos: { 72: 'ゆっくり 72', 84: 'ふつう 84' },
    tempoOther: '{n} bpm',
    tempoPending: '{a} → {b}',
    chordC: 'C',
    chordAm: 'Am',
    exampleLine: { blank: '眠気', verb: 'ある' },
    /* diagram labels */
    /* standard chord charts: strings left→right G C E A (1–4), nut at the top; dot shows the finger number */
    charts: { C: { string: 4, fret: 3, finger: '3' }, Am: { string: 1, fret: 2, finger: '2' } },
    fingerKey: ['1 人差し指', '2 中指', '3 薬指', '4 小指'],
    /* quiet labels on the horizontal chord drawing (look-down view: the top line is the string nearest the floor) */
    sideFloor: '床側',
    sideFace: '顔側',
    thumb: '右手の親指',
    touch: '左手はふれるだけ',
    bandRead: 'ひとりが読む|ほかは小さく',
    bandAru: 'みんなで|あるある！',
    bandStrum: '弾くだけ',
    cards: [
      { title: '① リズム', kind: 'rhythm', body: '右手の親指で、|ランプに合わせて下へ', hold: ['左手でネック、|右腕でボディ。|自分が楽な持ち方で|大丈夫'] },
      { title: '② 開放弦', kind: 'open', body: '左手をはなす。|何も押さえない' },
      { title: '③ C', kind: 'chordC', body: '床にいちばん近い弦の、|3フレット。|薬指（3）で|（できる人だけ）', note: '開放弦のままでも、|どちらのコードにも|合います', key: true },
      { title: '④ Am', kind: 'chordAm', body: '顔にいちばん近い弦の、|2フレット。|中指（2）で|（できる人だけ）', note: '開放弦のままでも、|どちらのコードにも|合います' },
      { title: '⑤ 読む → あるある！', kind: 'line' },
      { title: '⑥ サビ', kind: 'refrain', body: 'みんなで2回。|このあとは|「あるある！」なし' },
      { title: '⑦ 順番', kind: 'order', body: '画面に出た行を、|順番の人が読みます|（自分で書いた行とは|かぎりません）' }
    ]
  },

  results: {
    t: ['はじめ', '体験の前', '体験の後'],
    mood: 'いまの気分',
    ios: 'わたしとクラスの近さ',
    moment: 'いちばん印象に残った瞬間',
    caption: '',   // the bar chart has no legend: its title names it (the old 線＝点数／棒＝瞬間 named lines it does not have)
    answered: '回答 {n} / {m}',
    count: '{n}'
  },

  setup: {
    title: '設定',
    newRoom: '新しいルームを作る',
    reopen: '前回のルームを開く',
    room: 'ルーム',
    fbPlaceholder: 'YOUR-PROJECT-default-rtdb.asia-southeast1.firebasedatabase.app',
    fbLabel: 'Firebase データベースURL（空ならntfy）',
    baseLabel: '公開URL（GitHub Pages）',
    expectedLabel: '予定人数',
    save: '保存',
    audience: '参加者用URL',
    embed: 'スライド埋め込み用URL',
    copy: 'コピー',
    copied: 'コピーしました',
    relay: '中継',
    selftest: '往復テスト',
    selftestOk: 'OK {ms} ms',
    selftestFail: '失敗：{e}',
    secure: 'WebCrypto / 安全なコンテキスト',
    yes: 'OK',
    no: '使えません',
    demo: 'デモデータ（9人＋発表者の行）',
    demoDone: 'デモデータを書き込みました',
    lines: '行の一覧（非表示にできます）',
    hide: '隠す',
    show: '表示する',
    hiddenTag: '非表示',
    manualTag: '手書き',
    export: 'JSONを書き出す',
    clear: '全データを消去',
    clearConfirm: '本当に全データを消去しますか？|元に戻せません。',
    clearYes: '消去する',
    clearNo: 'やめる',
    cleared: '消去しました',
    clearedKept: '消去しました。わたしの一行は残しています。',
    steps: '進行（スライドなしで使うとき）',
    verdict: '判定を表示',
    unverdict: '判定を隠す',
    reveal: '投票を公開',
    unreveal: '投票を隠す',
    resetResults: '結果を最初に戻す',
    views: '表示',
    noRoom: 'ルームがありません。|「新しいルームを作る」を押してください。',
    presenter: '発表者の一行',
    presenterSave: '保存',
    presenterSaved: '保存しました',
    presenterEmpty: '発表者の一行がまだありません。このままだと歌は観客の行だけになります。',
    presenterNote: 'この画面とルームにだけ保存されます（ファイルには書きません）。「一行 n / 9」には数えません。'
  },

  /* ---------- demo / rehearsal data (simulated participants) ---------- */
  DEMO: {
    songs: ['マリーゴールド', 'Lemon', '怪獣の花唄', 'アイドル', 'Bling-Bang-Bang-Born', '晴る', '夜に駆ける', 'ケセラセラ', 'Subtitle', '残響散歌'],
    blanks: ['眠気', 'レポート', '推し', '夢', '締め切り', '猫', 'バイト', '明日の朝ごはん', '小さな不安', '好きな歌'],
    iru: [2, 5],   // samples that take いる (推し, 猫); every other sample takes ある
  },

  handoutLocked: { ja: '資料は、|発表の最後に|開きます', zh: '资料在发表结束时开放' },
  handoutLink: 'あとで読むためのリンク',
  handoutTitle: '資料',

  /* ---------- handout (資料) — opens on the phones at the end of the talk ----------
     Public page: no name, no student number. Every number and quotation is the same as on the
     stage and was checked against the original paper or page. */
  HANDOUT: [
    { heading: '音楽療法は、何を超えているのか',
      paragraphs: ['プロジェクト研究 個人発表（2026年12月16日）の資料です。発表に出てきた言葉と、数字のもとになった文献をまとめました。',
                   '見た動画：The Doctors “Healing Through Music”。前半は、入院中の Donal と音楽療法士 Dana のケース。後半は、二人の医師による解説です。'],
      list: [] },
    { heading: '音楽療法とは',
      paragraphs: ['訓練を受けた専門家が、一人ひとりの目標のために、療法的な関係の中で、計画的に音楽を使うこと。“ただ曲を聴くだけ”との違いは、ここにあります。',
                   '世界音楽療法連盟（2026）の定義より：「音楽療法は、療法的関係の中で、訓練を受けた専門家によって実践される、柔軟かつ包括的で、治療的なアプローチです」'],
      list: [] },
    { heading: '音楽と健康にかかわる活動の地図',
      paragraphs: ['MacDonald (2013) の図をもとにした整理です。同じ音楽でも、誰が、何のために使うかで、違うものになります。'],
      list: ['音楽療法：療法士と相手の関係が真ん中にある（Dana と Donal）',
             'ミュージック・メディスン：医療の場で、患者さんに音楽を聴いてもらう',
             'コミュニティ音楽：誰でも音楽に参加できること自体を大事にする（ウクレレ体験会、今日の一曲）',
             '音楽教育：音楽の技術を身につける',
             '日常の音楽：ふだんの生活の中の音楽（最初の2曲、好きな曲）'] },
    { heading: '四つの方法',
      paragraphs: ['Bruscia (2014) による分け方です。後ろの三つが「能動的」にあたります（発表者による整理）。'],
      list: ['聴く（receptive）', '再創造（re-creative）：知っている曲を歌う・弾く', '即興（improvisational）', '創作（compositional）：歌を作る'] },
    { heading: '七つの主張と、研究のいま',
      paragraphs: ['動画の後半に出てきた七つを、研究と照らし合わせました。'],
      list: [
        '① 失語：歌うことで言葉を取り戻せる人がいる ― 研究は、まだそこまで言えていない。良くなる方向の結果はある。歌うことと、リズムに乗せて話すことに、差は見られなかった（Stahl ら, 2011；Popescu ら, 2022；Magee ら, 2017）',
        '② ストレス・不安を減らす ― 研究がそろっている（de Witte ら, 2020；Hole ら, 2015）',
        '③ 痛みを和らげる ― 研究がそろっている。手術の研究は、療法士のいない「聴く」介入（ミュージック・メディスン）（Hole ら, 2015；Lee, 2016）',
        '④ 化学療法中の吐き気を和らげる ― 一部で確かめられている（Wei ら, 2020）',
        '⑤ 音楽は情動・記憶・運動の脳領域も活動させる ― 研究がそろっている。ただし「脳が反応する」と「治療の効果がある」は別のこと（Koelsch, 2014；Zatorre ら, 2007）',
        '⑥ 音楽に合わせて動くと、不安・抑うつ・怒り・ストレスが下がる ― 一部で確かめられている。研究による結果のばらつきが大きい（Koch ら, 2019）',
        '⑦ 認知症：生活の質・記憶・身体の協調・興奮を改善する ― 研究は、まだそこまで言えていない。抑うつは少し改善、興奮・攻撃性はほぼ変わらず、長期の効果は証拠なし（van der Steen ら, 2025）'
      ] },
    { heading: '今日の体験と、三回の質問',
      paragraphs: ['気分（顔）と、クラスとの近さ（円）を、はじめ・体験の前・体験の後の三回たずねました。',
                   '比べる相手（同じ時間、別のことをしたグループ）がいないので、線が動いても“音楽の効果”とは言えません。“音楽は効く”と聞いたら ― 何と比べて？',
                   '今日の一曲は、歌詞カードの書き方（どの行も同じ言葉で始め、空いたところだけを自分の言葉で埋める）を借りて作りました。'],
      list: ['@ios_source'] },
    { heading: '文献', refs: true,   /* = refs/refs_talk.json (same list and order as the phone and the stage; *…* = italics) */
      paragraphs: [],
      list: [
        'American Music Therapy Association, & Certification Board for Music Therapists. (2021). *Scope of music therapy practice*. https://www.cbmt.org/wp-content/uploads/2021/09/AMTA-CBMT_Scope-of-Music-Therapy-Practice-091721.pdf',
        'Aron, A., Aron, E. N., & Smollan, D. (1992). Inclusion of Other in the Self Scale and the structure of interpersonal closeness. *Journal of Personality and Social Psychology*, *63*(4), 596–612. https://doi.org/10.1037/0022-3514.63.4.596',
        'Baird, A., & Samson, S. (2009). Memory for music in Alzheimer’s disease: Unforgettable? *Neuropsychology Review*, *19*(1), 85–101. https://doi.org/10.1007/s11065-009-9085-2',
        'Baker, F., Wigram, T., Stott, D., & McFerran, K. (2008). Therapeutic songwriting in music therapy: Part I: Who are the therapists, who are the clients, and why is songwriting used? *Nordic Journal of Music Therapy*, *17*(2), 105–123. https://doi.org/10.1080/08098130809478203',
        'Bradt, J., Dileo, C., Myers-Coffman, K., & Biondo, J. (2021). Music interventions for improving psychological and physical outcomes in people with cancer. *Cochrane Database of Systematic Reviews*, *2021*(10), Article CD006911. https://doi.org/10.1002/14651858.CD006911.pub4',
        'Bradt, J., Potvin, N., Kesslick, A., Shim, M., Radl, D., Schriver, E., Gracely, E. J., & Komarnicky-Kocher, L. T. (2015). The impact of music therapy versus music medicine on psychological outcomes and pain in cancer patients: A mixed methods study. *Supportive Care in Cancer*, *23*(5), 1261–1271. https://doi.org/10.1007/s00520-014-2478-7',
        'Bruscia, K. E. (2014). *Defining music therapy* (3rd ed.). Barcelona Publishers.',
        'de Witte, M., Spruit, A., van Hooren, S., Moonen, X., & Stams, G.-J. (2020). Effects of music interventions on stress-related outcomes: A systematic review and two meta-analyses. *Health Psychology Review*, *14*(2), 294–324. https://doi.org/10.1080/17437199.2019.1627897',
        'Hole, J., Hirsch, M., Ball, E., & Meads, C. (2015). Music as an aid for postoperative recovery in adults: A systematic review and meta-analysis. *The Lancet*, *386*(10004), 1659–1671. https://doi.org/10.1016/S0140-6736(15)60169-6',
        'Koch, S. C., Riege, R. F. F., Tisborn, K., Biondo, J., Martin, L., & Beelmann, A. (2019). Effects of dance movement therapy and dance on health-related psychological outcomes: A meta-analysis update. *Frontiers in Psychology*, *10*, Article 1806. https://doi.org/10.3389/fpsyg.2019.01806',
        'Koelsch, S. (2014). Brain correlates of music-evoked emotions. *Nature Reviews Neuroscience*, *15*(3), 170–180. https://doi.org/10.1038/nrn3666',
        'Kwan, P., & Brodie, M. J. (2000). Early identification of refractory epilepsy. *The New England Journal of Medicine*, *342*(5), 314–319. https://doi.org/10.1056/NEJM200002033420503',
        'Lee, J. H. (2016). The effects of music on pain: A meta-analysis. *Journal of Music Therapy*, *53*(4), 430–477. https://doi.org/10.1093/jmt/thw012',
        'MacDonald, R. A. R. (2013). Music, health, and well-being: A review. *International Journal of Qualitative Studies on Health and Well-being*, *8*(1), Article 20635. https://doi.org/10.3402/qhw.v8i0.20635',
        'Magee, W. L., Clark, I., Tamplin, J., & Bradt, J. (2017). Music interventions for acquired brain injury. *Cochrane Database of Systematic Reviews*, *2017*(1), Article CD006787. https://doi.org/10.1002/14651858.CD006787.pub3',
        '日本緩和医療学会緩和医療ガイドライン委員会（編）(2016). がんの補完代替療法クリニカル・エビデンス（2016年版）　金原出版',
        'Norton, A., Zipse, L., Marchina, S., & Schlaug, G. (2009). Melodic intonation therapy: Shared insights on how it is done and why it might help. *Annals of the New York Academy of Sciences*, *1169*(1), 431–436. https://doi.org/10.1111/j.1749-6632.2009.04859.x',
        '岡本 直子 (2025a). 能動的ギター療法の導入――技法考案と効果の検証を踏まえて――　科学研究費助成事業 研究成果報告書（基盤研究(C) 21K00220）',
        '岡本 直子 (2025b). ウクレレセッションを用いた「ゆるやかな学生支援」モデルの構築　2024年度 実施状況報告書（基盤研究(C) 24K03595）',
        'Pearce, E., Launay, J., & Dunbar, R. I. M. (2015). The ice-breaker effect: Singing mediates fast social bonding. *Royal Society Open Science*, *2*(10), Article 150221. https://doi.org/10.1098/rsos.150221',
        'Popescu, T., Stahl, B., Wiernik, B. M., Haiduk, F., Zemanek, M., Helm, H., Matzinger, T., Beisteiner, R., & Fitch, W. T. (2022). Melodic Intonation Therapy for aphasia: A multi-level meta-analysis of randomized controlled trials and individual participant data. *Annals of the New York Academy of Sciences*, *1516*(1), 76–84. https://doi.org/10.1111/nyas.14848',
        'Robb, S. L., Burns, D. S., Stegenga, K. A., Haut, P. R., Monahan, P. O., Meza, J., Stump, T. E., Cherven, B. O., Docherty, S. L., Hendricks-Ferguson, V. L., Kintner, E. K., Haight, A. E., Wall, D. A., & Haase, J. E. (2014). Randomized clinical trial of therapeutic music video intervention for resilience outcomes in adolescents/young adults undergoing hematopoietic stem cell transplant: A report from the Children’s Oncology Group. *Cancer*, *120*(6), 909–917. https://doi.org/10.1002/cncr.28355',
        '関 啓子・杉下 守弘 (1983). メロディックイントネーション療法によって改善のみられたBroca失語の一例　脳と神経, *35*(10), 1031–1037. https://doi.org/10.11477/mf.1406205206',
        'Stahl, B., Kotz, S. A., Henseler, I., Turner, R., & Geyer, S. (2011). Rhythm in disguise: Why singing may not hold the key to recovery from aphasia. *Brain*, *134*(10), 3083–3093. https://doi.org/10.1093/brain/awr240',
        'van der Steen, J. T., van der Wouden, J. C., Methley, A. M., Smaling, H. J. A., Vink, A. C., & Bruinsma, M. S. (2025). Music-based therapeutic interventions for people with dementia. *Cochrane Database of Systematic Reviews*, *2025*(3), Article CD003477. https://doi.org/10.1002/14651858.CD003477.pub5',
        'Wei, T.-T., Tian, X., Zhang, F.-Y., Qiang, W.-M., & Bai, A.-L. (2020). Music interventions for chemotherapy-induced nausea and vomiting: A systematic review and meta-analysis. *Supportive Care in Cancer*, *28*(9), 4031–4041. https://doi.org/10.1007/s00520-020-05409-w',
        'World Federation of Music Therapy. (2026). *Definition of music therapy (2026 revised)*. https://www.wfmt.info/post/a-new-definition-of-music-therapy-july-2026',
        'Zatorre, R. J., Chen, J. L., & Penhune, V. B. (2007). When the brain plays music: Auditory–motor interactions in music perception and production. *Nature Reviews Neuroscience*, *8*(7), 547–558. https://doi.org/10.1038/nrn2152'
      ] }
  ]
};
