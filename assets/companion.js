/* companion.js — CONTENT ONLY for the phone レジュメ (the "companion").
   Every moment is keyed by the beat at which it appears (beat ids from the deck's beats.js).
   Nothing here is shown before its beat; the renderer (companion-ui.js) enforces that.
   Strings: Japanese `ja`, Chinese `zh` (shown smaller, lang="zh-Hans").
   `src` = where each fact comes from: copy.<key> (deck/engine/data/copy.js), record <section>
   (文献PDF/00_文献核对记录.md), content.<key> (the tool's content.js) or a URL that was read.
   Rules: no song lyrics, no video transcript beyond copy.js, no name or number of the presenter. */
window.MT_COMPANION = {
  v: 1,

  /* the deck's 101 beats in order (ids only) */
  BEATS: ['A1.1','A2.1','A2.2','A3.1','A3.2','A4.1','A4.2','B1.1','B2.1','B3.1','B3.2','B3.3','C1.1','C1.2','C2.1','D1.1','D1.2','D1.3','D2.1','D2.2','D2.3','D2.4','D2.5','D3.1','D3.2','D3.3','D3.4','D3.5','D4.1','D4.2','D4.3','D4.4','D5.1','D5.2','D5.3','E1.1','E2.1','E3.1','F0.1','F0.2','F1.1','F1.2','F1.3','F1.4','F1.5','F1.6','F1.7','F1.8','F2.1','F2.2','F2.3','F2.4','F2.5','F2.6','F2.7','F3.1','F3.2','F3.3','F3.4','F3.5','F4.1','F4.2','F5.1','F5.2','F5.3','F5.4','G1.1','G1.2','G2.1','G3.1','G4.1','G4.2','G4.3','G4.4','G5.1','G5.2','G5.3','G6.1','H1.1','H2.1','H2.2','H2.3','H3.1','H3.2','H3.3','H4.1','H4.2','H4.3','H4.4','H4.5','H4.6','H4.7','H5.1','H5.2','H5.3','H5.4','I1.1','I2.1','I2.2','I3.1','I3.2','I4.1'],   // I4.1/I4.2: the reference pages on the stage (nothing new on the phone)

  /* when no position has ever arrived: the room step opens everything up to this beat */
  STEP_FALLBACK: { idle: 'B1.1', checkin: 'B2.1', vote: 'E2.1', write: 'G2.1', song: 'G6.1', after: 'H1.1', sheet: 'I3.1', end: 'I3.2' },

  header: {
    course: 'プロジェクト研究',            // src: copy.meta.course
    date: '2026.12.16',                    // src: copy.meta.date_short
    titleAt: 'B3.3',
    title: '音楽療法は、何を超えているのか', // src: copy.B3.s3.title
    tag: 'Beyond just listening'           // src: copy.B3.s3.tag_en
  },

  /* the five session lights: on at the same beats as the stage; words revealed at H4.2–H4.5 and I3.2 */
  lights: {
    on: ['B2.1', 'G2.1', 'G6.1', 'H1.1', 'I3.2'],             // src: beats.js `dots`
    words: ['アセスメント', '計画', '介入', '評価', '終結'],      // src: copy.H4.words
    wordsZh: ['评估', '计划', '干预', '评价', '终结'],
    wordsAt: ['H4.2', 'H4.3', 'H4.4', 'H4.5', 'I3.2'],
    today: ['気分と好きな曲を聞いた', '一行を書く形を用意した', 'みんなで一曲にした', '3回目の質問'],  // src: copy.H4.today
    todayZh: ['问了心情和喜欢的歌', '准备了写一行的格式', '大家一起把它变成了一首歌', '第三次提问'],
    /* which part of the page belonged to which phase (word shown quietly once revealed) */
    partPhase: { B: 0, G: 1, H: 3 },
    momentPhase: { checkin: 0, write: 1, live: 2, after: 3, sheet: 4 }
  },

  /* parts of the page (one per section of the talk); hour = sky colour of that section */
  parts: [
    { id: 'B', at: 'B1.1', ja: 'はじめに', zh: '开始' },
    { id: 'C', at: 'C1.1', ja: '動画・前半', zh: '视频・前半' },
    { id: 'D', at: 'D1.1', ja: '前半を読み解く', zh: '解读前半' },
    { id: 'E', at: 'E1.1', ja: '動画・後半と投票', zh: '视频・后半与投票' },
    { id: 'F', at: 'F0.1', ja: '七つの主張を確かめる', zh: '核对七个主张' },
    { id: 'G', at: 'G1.1', ja: 'みんなで一曲', zh: '大家的一首歌' },
    { id: 'H', at: 'H1.1', ja: '結果とふりかえり', zh: '结果与回顾' },
    { id: 'I', at: 'I1.1', ja: 'おわりに', zh: '结语' }
  ],

  /* small fixed labels used by the renderer */
  ui: {
    now: 'いま',
    nowZh: '现在',
    back: '戻る',
    watch: '見るだけ',
    memo: 'メモ',
    memoZh: '笔记',
    memoPh: 'このスマホだけに残ります',
    star: '印',
    more: 'くわしく',
    less: 'とじる',
    src: '出典',
    kinds: {
      q: { ja: '問い', zh: '问题' },
      people: { ja: '人', zh: '人物' },
      word: { ja: 'ことば', zh: '词语' },
      num: { ja: '数字の読み方', zh: '怎么读数字' },
      map: { ja: '地図', zh: '地图' },
      mine: { ja: 'わたしの記録', zh: '我的记录' },
      src: { ja: '出典', zh: '出处' },
      class: { ja: 'クラス', zh: '全班' },
      ask: { ja: '持ち帰る問い', zh: '带回去的问题' }
    },
    mine: { ja: 'わたし', zh: '我' },
    cls: { ja: 'クラス', zh: '全班' },
    research: { ja: '研究', zh: '研究' },
    joined: '参加 {n}',
    answered: '回答 {n}',
    lines: '一行 {n}',
    songsHead: { ja: 'クラスの好きな曲', zh: '全班喜欢的歌' },
    afterMine: { ja: '自分の答えを送るかスキップすると、ほかの人の答えが見えます', zh: '发送或跳过自己的回答之后，就能看到别人的回答' },
    guessHead: { ja: '「今日の体験」は、どこに入ると思いますか', zh: '你觉得“今天的体验”属于哪里？' },
    guessMine: { ja: 'わたしの予想', zh: '我的猜测' },
    guessAnswer: { ja: '発表での答え', zh: '发表中的答案' },
    mineKey: { ja: 'わたし', zh: '我' },
    guessNone: { ja: '（予想しなかった）', zh: '（没有猜）' },
    seven: { ja: '七つを並べると', zh: '七个放在一起看' },
    a: { ja: '確かめられていそう', zh: '看起来已被证实' },     // src: content.vote.a
    b: { ja: 'まだ確かめられていなさそう', zh: '看起来还没怎么被确认' }, // src: content.vote.b
    votedA: '「確かめられていそう」{n}',
    votedB: '「まだ」{n}',
    noGuess: { ja: '選ばなかった', zh: '没有选' },
    mood: { ja: 'いまの気分', zh: '现在的心情' },               // src: content.results.mood
    ios: { ja: 'わたしとクラスの近さ', zh: '我和全班的亲近程度' },    // src: content.results.ios
    t: ['はじめ', '体験の前', '体験の後'],                       // src: content.results.t
    moments: { ja: 'いちばん印象に残った瞬間', zh: '印象最深的瞬间' }, // src: content.results.moment
    myLine: { ja: 'わたしの線', zh: '我的线' },
    classMean: { ja: 'クラスの平均', zh: '全班平均' },
    memosHead: { ja: 'あなたのメモ', zh: '你的笔记' },
    memosEmpty: { ja: 'まだメモはありません', zh: '还没有笔记' },
    refsHead: { ja: '文献', zh: '参考文献' },
    aidRefsHead: { ja: 'このレジュメの説明に使った資料', zh: '本讲义的说明所用资料' },
    reading: { ja: 'いま読まれている行', zh: '现在正在读的一行' },
    seatTurn: '席 {n} の番',
    presenterTurn: 'えきの番',
    refrain: 'サビ',
    aru: 'あるある！',
    songEnded: { ja: 'おわり', zh: '结束' },
    P: { open: '（', close: '）', colon: '：', sp: '　' },
    bench: ['小', '中', '大'],
    methodsNote: '{src}　{b}＝後ろの三つ（{note}）',
    rctLink: 'ことば：ランダム化比較試験',
    archiveLater: { ja: 'このレジュメは、2026年12月16日の発表のあとで読めるようになります。', zh: '这份讲义在2026年12月16日的发表之后开放。' },
    archiveNote: { ja: '2026年12月16日の発表のレジュメです。', zh: '这是2026年12月16日发表的讲义。' }
  },

  moments: [
    /* ───────── B ───────── */
    { id: 'orient', at: 'B1.1', part: 'B', kind: 'orient',
      ja: 'このページが今日のレジュメです。話に合わせて、少しずつ増えていきます。',
      zh: '这个页面就是今天的讲义。会随着发表的进行，一点点增加。', src: 'brief (orienting line)' },
    { id: 'checkin', at: 'B2.1', part: 'B', kind: 'form', form: 'checkin' },
    { id: 'songs', at: 'B2.1', part: 'B', kind: 'songs' },
    { id: 'title', at: 'B3.3', part: 'B', kind: 'title',
      ja: '音楽療法は、何を超えているのか', en: 'Beyond just listening', src: 'copy.B3.s3',
      source: { ja: '見る動画：The Doctors “Healing Through Music”', zh: '要看的视频：The Doctors “Healing Through Music”', src: 'copy.meta.video_en' } },

    /* ───────── C ───────── */
    { id: 'q1', at: 'C1.2', part: 'C', kind: 'q',
      ja: '音楽療法士は、“聴かせる”以外に、何をしている？', zh: '音乐治疗师除了“让人听”，还在做什么？', src: 'copy.C1.s2.question' },
    { id: 'people1', at: 'C1.2', part: 'C', kind: 'people', src: 'video.js speakers + part1 speaker_spans (order of speaking); katakana from beats.js say',
      people: [
        { name: 'Dr. Ordon', kana: '', ja: '番組の司会（スタジオ）', zh: '节目主持人（演播室）' },
        { name: 'Eyren', kana: '', ja: 'Donalの母', zh: 'Donal的母亲' },
        { name: 'Dana', kana: 'デイナ', ja: '音楽療法士｜Vanderbilt小児病院', zh: '音乐治疗师｜Vanderbilt儿童医院' },
        { name: 'Kelsey', kana: '', ja: '音楽療法士｜Vanderbilt小児病院', zh: '音乐治疗师｜Vanderbilt儿童医院' },
        { name: 'Donal', kana: 'ドネル', ja: '患者本人', zh: '患者本人' }
      ] },

    /* ───────── D ───────── */
    { id: 'q1a', at: 'D2.4', part: 'D', kind: 'answer', link: 'q1',
      q: '音楽療法士は、“聴かせる”以外に、何をしている？', ja: '一人ひとりの目標・計画されたプロセス・療法的な関係 ― それを担う、訓練を受けた専門家',
      zh: '为每个人设定的目标・有计划的过程・治疗性的关系——以及承担这些的、受过训练的专业人员', src: 'copy.C1.s2.question; copy.D2.s4.line' },
    { id: 'q2', at: 'D5.1', part: 'D', kind: 'q', src: 'copy.D5.s1.question; copy.D5.s1.survey',
      ja: 'なぜ、わざわざ“作る”のか', zh: '为什么特意去“创作”？',
      survey: { source: 'Baker ら (2008)', who: '29か国・477人の音楽療法士への調査', head: '歌づくりのねらい　上位6項目',
                items: ['達成感・自信・自尊心', '選ぶこと、決めること', '自分という感覚', '考え・空想・感情を外に出す', '自分の物語を語る', '気づきを得て、考えや気持ちを整理する'],
                itemsZh: ['成就感・自信・自尊', '选择与决定', '自我感', '把想法・幻想・情感表达出来', '讲述自己的故事', '获得觉察，整理想法和感受'], ref: 'baker' } },
    { id: 'kwan', at: 'D1.1', part: 'D', kind: 'source',
      ja: '63% ＝ 診断後に治療・追跡された525人のうち、1年以上発作が止まった人の割合', zh: '63% ＝ 确诊后接受治疗并被追踪的525人中，一年以上没有发作的人的比例', src: 'copy.D1.s1.foot',
      more: { ja: '525人のうち333人。「発作が止まった」は、少なくとも1年、発作が一度もないこと。', zh: '525人中的333人。“发作停止”指至少一年内一次发作都没有。', src: 'record 〇 (Kwan 和 Brodie, 已复核); 三.10' },
      cite: 'Kwan & Brodie (2000)', ref: 'kwan' },
    { id: 'w-bm', at: 'D1.1', part: 'D', kind: 'word', term: 'brain mapping', reading: '', en: '',
      ja: '脳に電極を入れる検査', zh: '把电极放进脑内的检查', src: 'copy.D1.s1.items[1]' },

    { id: 'w-assess', at: 'D2.1', part: 'D', kind: 'word', term: 'アセスメント', reading: '', en: 'assess',
      ja: 'はじめに、その人のことを知ること。Donal の場合は「ラップが好き」。',
      zh: '一开始先了解这个人。Donal 的情况是“喜欢说唱”。', src: 'director’s fallback wording (AMTA Standards of Clinical Practice page could not be read); copy.D2.s2' },
    { id: 'w-rel', at: 'D2.3', part: 'D', kind: 'word', term: '療法的関係', reading: 'りょうほうてきかんけい', en: 'therapeutic relationship',
      ja: '療法士と相手との関係。MacDonald (2013) は、音楽療法の過程の大事な要素としています。',
      zh: '治疗师与对方之间的关系。MacDonald (2013) 认为它是音乐治疗过程的重要要素。', src: 'record 四 MacDonald: “a key element of the music therapy process is an emphasis upon the therapeutic relationship”', ref: 'macdonald' },
    { id: 'defs', at: 'D2.3', part: 'D', kind: 'defs',
      ja: '三つの定義', zh: '三个定义', src: 'copy.D2.s3.defs',
      defs: [
        { src: 'AMTA・CBMT（2021）', lang: 'en', text: '… the clinical and evidence-based use of music interventions to accomplish individualized goals … within a therapeutic relationship by a credentialed professional …', ref: 'amta' },
        { src: '日本音楽療法学会（日本緩和医療学会, 2016 に引用）', lang: 'ja', text: '音楽のもつ生理的、心理的、社会的働きを用いて、心身の障害の回復、機能の維持改善、生活の質の向上、行動の変容などに向けて、音楽を意図的、計画的に使用すること', ref: 'jspm' },
        { src: '世界音楽療法連盟 WFMT（2026、公式日本語訳）', lang: 'ja', text: '音楽療法は、療法的関係の中で、訓練を受けた専門家によって実践される、柔軟かつ包括的で、治療的なアプローチです', ref: 'wfmt' }
      ] },
    { id: 'w-cert', at: 'D2.5', part: 'D', kind: 'word', term: 'Board-certified', reading: '', en: '', ref: ['cbmt', 'jmta1', 'jmta2'],
      ja: 'Board-certified は、認定委員会の認定を受けている、という意味。米国では CBMT の資格 MT-BC。日本には日本音楽療法学会の「認定音楽療法士」があり、国家資格ではありません。',
      zh: 'Board-certified 的意思是：获得认证委员会的认证。在美国是 CBMT 的资格 MT-BC。日本有日本音乐疗法学会的“认定音乐治疗师”，不是国家资格。', src: 'copy.D2.s5.rows; record 四 CBMT (“holds current board certification from CBMT”)',
      more: { ja: 'MT-BC をもつ人は1万人以上（CBMT）。日本の学会認定は、3年以上の教育のあと筆記試験と面接試験を経るもので、2023年時点で2,557人（日本音楽療法学会）。',
              zh: '持有 MT-BC 的人超过一万（CBMT）。日本的学会认定需要三年以上的教育，再经过笔试和面试；截至2023年有2,557人（日本音乐疗法学会）。', src: 'record 四 CBMT About (“over 10,000”); JMTA 音楽療法士とは; JMTA English page (2,557 as of 2023)' } },

    { id: 'map', at: 'D3.1', part: 'D', kind: 'map',
      title: '音楽と健康にかかわる活動', titleZh: '与音乐和健康有关的活动', source: 'MacDonald (2013) の図をもとに作成', src: 'copy.D3', ref: 'macdonald',
      fields: [
        { id: 'edu', ja: '音楽教育', en: 'Music Education', line: '音楽の技術を身につける', lineZh: '掌握音乐技术', src: 'content.HANDOUT[2]; record 四 MacDonald p.3' },
        { id: 'daily', ja: '日常の音楽', en: 'Everyday uses of music', line: 'ふだんの生活の中の音楽', lineZh: '日常生活中的音乐', src: 'content.HANDOUT[2]; record 四 MacDonald p.4' },
        { id: 'mt', ja: '音楽療法', en: 'Music Therapy', line: '療法士と相手の関係が真ん中にある', lineZh: '治疗师与对方的关系处在中心', src: 'content.HANDOUT[2]; record 四 MacDonald p.2' },
        { id: 'cm', ja: 'コミュニティ音楽', en: 'Community Music', line: '誰でも音楽に参加できること自体を大事にする', lineZh: '重视“谁都能参与音乐”这件事本身', src: 'content.HANDOUT[2]; record 四 MacDonald p.2' },
        { id: 'mm', ja: 'ミュージック・メディスン', en: 'Music Medicine', small: true, lineAt: 'D3.4', line: '医療の場で、患者さんに音楽を聴いてもらう', lineZh: '在医疗场合让患者听音乐', src: 'content.HANDOUT[2]; record 四 MacDonald p.4' }
      ],
      marks: [
        { at: 'D3.2', on: 'mt', t: 'Dana と Donal', zh: 'Dana 和 Donal' },
        { at: 'D3.3', on: 'cm', t: 'ウクレレ体験会', zh: '尤克里里体验会' },
        { at: 'D3.4', on: 'mm', t: '病院で、音楽を聴いてもらう', zh: '在医院让人听音乐' },
        { at: 'D3.5', on: 'daily', t: '最初の2曲', zh: '一开始的两首歌' },
        { at: 'F2.4', on: 'mm', strong: true }
      ],
      guessAt: 'D3.5', openTag: '今日の体験 → ？', answerAt: 'H5.2', answer: { tag: '今日の体験', on: 'cm' }, src2: 'copy.D3.marks; copy.D3.open_tag; copy.F2.s4; copy.H5.s2' },

    { id: 'methods', at: 'D4.2', part: 'D', kind: 'methods', source: 'Bruscia (2014)', ref: 'bruscia', src: 'copy.D4 (examples: copy.D4.s3/s4); lines: director’s wording',
      bracket: '能動的', bracketNote: '発表者による整理',
      four: [
        { ja: '聴く', en: 'receptive', line: '音楽を聴く', lineZh: '听音乐', ex: '毎日', exAt: 'D4.3' },
        { ja: '再創造', en: 're-creative', line: 'すでにある曲を歌う・弾く', lineZh: '唱或弹已有的歌曲', ex: 'ウクレレ体験会', exAt: 'D4.3' },
        { ja: '即興', en: 'improvisational', line: 'その場で音や歌をつくる', lineZh: '当场创造声音或歌', ex: '11月のドラムサークル', exAt: 'D4.3' },
        { ja: '創作', en: 'compositional', line: '歌や曲を作る', lineZh: '创作歌或乐曲', ex: 'Donal', exAt: 'D4.4' }
      ] },

    { id: 'n-es', at: 'D5.2', part: 'D', kind: 'num', fig: 'es', no: '①',
      head: { ja: '効果量', zh: '效应量' },
      ja: '二つのグループの差を、標準偏差いくつ分かで表した数。0 は差なし。', zh: '用“几个标准差”来表示两组之间差异的数。0 表示没有差异。',
      more: { ja: 'Cohen (1988) の目安では 0.2 小・0.5 中・0.8 大。ただし、あくまで目安で、分野によって変わります。', zh: '按 Cohen (1988) 的大致标准：0.2 小、0.5 中、0.8 大。但这只是参考，会因领域而不同。' },
      src: 'brief: allowed convention (Cohen, 1988)', ref: 'cohen',
      values: [
        { v: 0.505, label: 'ES = 0.505', ja: '病気に前向きに向き合う', when: '介入直後', zh: '积极面对疾病（干预刚结束时）' },
        { v: 0.543, label: '0.543', ja: '周りの人とのつながり', when: '移植後100日', zh: '与周围人的联系（移植后100天）' },
        { v: 0.663, label: '0.663', ja: '家族との関係', when: '移植後100日', zh: '与家人的关系（移植后100天）' }
      ], valuesSrc: 'copy.D5.s2.results', cite: 'Robb ら (2014)', citeRef: 'robb' },
    { id: 'w-rct', at: 'D5.2', part: 'D', kind: 'word', term: 'ランダム化比較試験', reading: '', en: 'randomized controlled trial',
      ja: '参加者をランダムに二つ以上のグループに分けて比べる研究。この研究で比べる相手は、オーディオブックのグループ。',
      zh: '把参与者随机分成两组以上进行比较的研究。在这项研究里，用来比较的对象是“有声书”组。',
      src: 'record 四 Robb 2014: “randomized to the TMV or low-dose control (audiobooks) group”; copy.D5.s2.arms', anchor: 'rct' },

    /* ───────── E ───────── */
    { id: 'people2', at: 'E1.1', part: 'E', kind: 'people', src: 'copy.E1.s1.to (the stage’s own strings)',
      people: [
        { name: 'Dr. Travis Stork', kana: '', ja: '番組ホスト・医師', zh: '节目主持人・医生' },
        { name: 'Dr. Freda Lewis-Hall', kana: '', ja: '医師・ファイザー社 最高患者責任者', zh: '医生・辉瑞公司 首席患者官' }
      ] },
    { id: 'vote', at: 'E2.1', part: 'E', kind: 'form', form: 'vote' },

    /* ───────── F ───────── */
    { id: 'votes', at: 'F0.2', part: 'F', kind: 'votes', gate: 'reveal.vote' },
    { id: 'w-aph', at: 'F1.1', part: 'F', kind: 'word', term: '失語・非流暢性失語', reading: 'しつご・ひりゅうちょうせいしつご', en: 'aphasia / non-fluent aphasia',
      ja: '失語は、脳の言葉にかかわる場所が傷ついて起きる言葉の障害。非流暢性失語では、話すことに大きな努力がいり、短い言い方になりがち。',
      zh: '失语是因为大脑中与语言有关的部位受损而产生的语言障碍。非流畅性失语的人说话很费力，往往只能说简短的句子。',
      src: 'https://www.nidcd.nih.gov/health/aphasia (read 2026-12-15)', ref: 'nidcd' },
    { id: 'w-mit', at: 'F1.2', part: 'F', kind: 'word', term: 'MIT', reading: '', en: 'Melodic Intonation Therapy',
      ja: 'ふだんの抑揚に合わせて、高い音と低い音の二つだけで唱える方法。一音ごとに、左手で一回タップ。',
      zh: '配合平时说话的抑扬，只用高低两个音来吟诵的方法。每个音拍一次左手。', src: 'copy.F1.s2.how', ref: 'norton',
      more: { ja: '日本語版の報告は 関・杉下 (1983)「メロディックイントネーション療法によって改善のみられたBroca失語の一例」。',
              zh: '日语版的报告是 関・杉下 (1983) 的病例报告（一例经旋律语调疗法改善的 Broca 失语）。', src: 'copy.F1.s2.source; https://webview.isho.jp/journal/detail/abs/10.11477/mf.1406205206 (read 2026-12-15)' } },
    { id: 'n-fam', at: 'F1.7', part: 'F', kind: 'num', fig: 'family', no: '②',
      head: { ja: 'g・d・SMD・MD', zh: 'g・d・SMD・MD' },
      ja: 'g・d・SMD は同じ仲間で、効果量 ① と同じように読みます。MD だけは、もとの尺度の単位のままの差です。',
      zh: 'g、d、SMD 是同一类，和效应量 ① 一样读。只有 MD 是保留原量表单位的差。',
      src: 'brief: allowed convention', link: 'n-es',
      examples: [ { t: 'g = 0.35', c: 'Popescu ら (2022)', src: 'copy.F1.s7.pair' }, { t: 'SMD 0.75', c: 'Magee ら (2017)', src: 'copy.F1.s7.small' }, { t: 'MD −1.13（0〜10の痛み）', c: 'Lee (2016)', at: 'F2.1', src: 'copy.F2.s1.small' } ] },
    { id: 'n-ci', at: 'F1.7', part: 'F', kind: 'num', fig: 'ci', no: '③',
      head: { ja: '信頼区間', zh: '置信区间' },
      ja: 'ありそうな範囲。幅が広いほど、まだはっきりしない。0 をまたぐと、差があるとは言い切れない。',
      zh: '可能的范围。越宽，说明越不确定。跨过 0 的话，就不能断言有差异。',
      more: { ja: '95%信頼区間なら、同じやり方で何度も研究をくり返したとき、そうして作った区間の95%が本当の値を含む、という意味です。', zh: '如果是95%置信区间，意思是：用同样的方法反复做研究时，这样做出的区间中有95%会包含真实的值。' },
      src: 'brief: allowed convention',
      rows: [
        { label: 'SMD 0.75［0.11, 1.39］', est: 0.75, lo: 0.11, hi: 1.39, c: 'Magee ら (2017)・脳卒中後の失語', src: 'copy.F1.s7.small' },
        { label: 'MD −1.13［−1.44, −0.82］', est: -1.13, lo: -1.44, hi: -0.82, c: 'Lee (2016)・95%信頼区間', at: 'F2.1', src: 'copy.F2.s1.small; record 〇 Lee (95% 置信区间)' },
        { label: '1.32［−1.02, 3.67］', est: 1.32, lo: -1.02, hi: 3.67, c: 'ミュージック・メディスン・生活の質（Bradt ら, 2021）', at: 'F2.7', cross: true, src: 'copy.F2.s7.small' }
      ] },
    { id: 'c1', at: 'F1.1', part: 'F', kind: 'claim', claims: [1], verdictAt: { 1: 'F1.8' } },

    { id: 'n-sign', at: 'F2.1', part: 'F', kind: 'num', fig: 'sign', no: '④',
      head: { ja: 'マイナスの向き', zh: '负号的方向' },
      ja: 'ここでのマイナスは「減った」。痛み・不安・鎮痛薬の使用が、音楽のグループで少なかったという向きです。',
      zh: '这里的负号表示“减少了”：在音乐组里，疼痛、焦虑和镇痛药的使用更少。',
      src: 'copy.F2.s1.main.stats; record 〇 Lee (0–10 分疼痛量表)',
      rows: [ { t: '痛み', v: 'SMD −0.77' }, { t: '不安', v: '−0.68' }, { t: '鎮痛薬の使用', v: '−0.37' } ], cite: 'Hole ら (2015)', citeRef: 'hole' },
    { id: 'c23', at: 'F2.1', part: 'F', kind: 'claim', claims: [2, 3], verdictAt: { 2: 'F2.1', 3: 'F2.1' } },
    { id: 'bradt15', at: 'F2.7', part: 'F', kind: 'source',
      ja: '77.4% ＝ 31人のうち24人。両方を体験したあと、続けるなら「療法士と一緒のほう」と答えた人の割合', zh: '77.4% ＝ 31人中的24人。两种都体验之后，回答“要继续的话选和治疗师一起的那种”的人的比例',
      src: 'copy.F2.s5; copy.F2.s7', cite: 'Bradt ら (2015)', ref: 'bradt15',
      more: { ja: '一人で自分のプレイリストを聴く（2回）と、療法士と一緒に音楽をする（2回）。気分・不安・リラックス・痛みは、どちらも改善。', zh: '一个人听自己的歌单（2次）和与治疗师一起做音乐（2次）。心情、焦虑、放松、疼痛两者都有改善。', src: 'copy.F2.s5.cols; copy.F2.s6' } },

    { id: 'n-grade', at: 'F3.4', part: 'F', kind: 'num', fig: 'grade', no: '⑤',
      head: { ja: '確実性', zh: '确定性' },
      ja: '出てきた数字が本当の効果にどれくらい近いと信じてよいか。高い・中等度・低い・非常に低いの4段階。',
      zh: '能在多大程度上相信真实效果接近所得数字。分为高、中、低、非常低四级。',
      more: { ja: '中等度＝本当の効果はたぶん近い／低い＝かなり違うかもしれない／非常に低い＝かなり違う可能性が高い。書き方の目安は、中等度なら “probably”、低いなら “may”、非常に低いなら “very uncertain”。',
              zh: '中＝真实效果大概接近／低＝可能相差很大／非常低＝很可能相差很大。写法的参考：中用 “probably”，低用 “may”，非常低用 “very uncertain”。',
              src: 'GRADE Handbook Table 5.1 (https://gdt.gradepro.org/app/handbook/handbook.html); Cochrane Handbook Table 15.6.b (https://www.cochrane.org/authors/handbooks-and-manuals/handbook/current/chapter-15), read 2026-12-15' },
      src: 'GRADE Handbook Table 5.1', ref: 'grade',
      levels: ['高い', '中等度', '低い', '非常に低い'], levelsEn: ['high', 'moderate', 'low', 'very low'],
      rows: [
        { t: '抑うつ', v: 'SMD −0.23', lvl: 1, quote: '“probably improved … slightly”', src: 'copy.F3.s3.row' },
        { t: '興奮・攻撃性', v: '−0.05', lvl: 1, quote: '“likely did not improve”', src: 'copy.F3.s4.rows[0]' },
        { t: '行動上の問題全体', v: '−0.31', lvl: 2, src: 'copy.F3.s4.more[0]' },
        { t: '不安', v: '−0.15', lvl: 2, src: 'copy.F3.s4.more[1]' },
        { t: '認知', v: '0.19', lvl: 2, src: 'copy.F3.s4.more[1]' },
        { t: '情緒的ウェルビーイング（生活の質を含む）', v: '0.14', lvl: 3, src: 'copy.F3.s4.rows[1]' },
        { t: '失語（Magee ら, 2017）', v: 'SMD 0.75', lvl: 3, src: 'copy.F1.s7.small', link: 'n-ci' }
      ], cite: 'van der Steen ら (2025)', citeRef: 'steen' },
    { id: 'c7', at: 'F3.1', part: 'F', kind: 'claim', claims: [7], verdictAt: { 7: 'F3.4' } },

    { id: 'q3', at: 'F3.5', part: 'F', kind: 'q', src: 'copy.F3.s5',
      sides: ['歌が流れた|その瞬間', '何週間か|続けたあとの|点数'], sidesZh: ['歌响起的那一瞬间', '持续几周之后的分数'],   // | = allowed line break only (not shown)
      ja: 'どちらが“効果”？', zh: '哪一个才算“效果”？' },
    { id: 'c456', at: 'F4.1', part: 'F', kind: 'claim', claims: [4, 5, 6], verdictAt: { 4: 'F4.1', 5: 'F4.1', 6: 'F4.1' } },
    { id: 'w-anv', at: 'F4.1', part: 'F', kind: 'word', term: '予期性の吐き気', reading: 'よきせいのはきけ', en: 'anticipatory nausea',
      ja: '次の化学療法の前に、治療の場を思わせるものがきっかけで起きる吐き気・嘔吐。',
      zh: '在下一次化疗之前，由让人联想到治疗环境的事物引起的恶心、呕吐。',
      src: 'https://www.cancer.gov/about-cancer/treatment/side-effects/nausea/nausea-hp-pdq (NCI PDQ, read 2026-12-15)', ref: 'nci' },
    { id: 'w-het', at: 'F4.1', part: 'F', kind: 'word', term: '異質性', reading: 'いしつせい', en: 'heterogeneity',
      ja: '研究によって結果がばらつくこと。異質性が高いと、まとめた一つの数字がどの研究の場面にも当てはまるとは言いにくくなります。',
      zh: '不同研究之间结果的差异。异质性高时，很难说汇总出的那一个数字适用于每一项研究的情境。',
      src: 'Cochrane Handbook 10.10.1 (read 2026-12-15); second sentence: director’s wording', ref: 'cochrane10' },
    { id: 'seven', at: 'F4.2', part: 'F', kind: 'seven' },

    /* ───────── G ───────── */
    { id: 'album', at: 'G1.2', part: 'G', kind: 'source',
      ja: '動画に映る歌詞の紙：Vanderbilt 小児病院のアルバム Everybody Has a Story（2013）', zh: '视频中出现的歌词纸：Vanderbilt 儿童医院的专辑 Everybody Has a Story（2013）',
      src: 'copy.G1.s2.source', ref: 'vumag',
      more: { ja: '音楽療法のセッションで患者さんと作った歌を、ナッシュビルのアーティストが録音したアルバムです。', zh: '这是由纳什维尔的音乐人录制的专辑，收录的是在音乐治疗课程中与患者一起创作的歌。', src: 'record 四 Vanderbilt Magazine 2013 (“songs written in music therapy sessions ... recorded by some of Nashville\'s finest artists”)' } },
    { id: 'write', at: 'G2.1', part: 'G', kind: 'form', form: 'write' },
    { id: 'live', at: 'G3.1', part: 'G', kind: 'live',
      ja: 'スマホを置いて、ウクレレをどうぞ', zh: '放下手机，拿起尤克里里吧', src: 'content.song' },

    /* ───────── H ───────── */
    { id: 'after', at: 'H1.1', part: 'H', kind: 'form', form: 'after' },
    { id: 'keepsake', at: 'H1.1', part: 'G', kind: 'keepsake',
      ja: 'あとで弾くために', zh: '留着以后弹', src: 'content.conductor.charts; content.SONG_FORM; content.conductor.zones' },
    { id: 'cls-mood', at: 'H2.1', part: 'H', kind: 'class', field: 'face', gate: 'reveal.results>=1' },
    { id: 'cls-ios', at: 'H2.2', part: 'H', kind: 'class', field: 'circle', gate: 'reveal.results>=2' },
    { id: 'cls-mom', at: 'H2.3', part: 'H', kind: 'moments', gate: 'reveal.results>=3' },
    { id: 'q4', at: 'H3.1', part: 'H', kind: 'q', src: 'copy.H3.s1.question', ja: '何と比べて？', zh: '和什么比？' },
    { id: 'ask', at: 'H3.2', part: 'H', kind: 'ask', src: 'copy.H3.s2.reasons (turned into questions)',
      ja: '四つの問い', zh: '四个问题',
      qs: [
        { ja: '何と比べて？　同じ時間、別のことをしたグループはあった？', zh: '和什么比？有没有在同样的时间里做了别的事情的组？', link: 'w-rct' },
        { ja: '時間がたっただけでも、同じように変わったのでは？', zh: '会不会只是时间过去，也一样会有变化？' },
        { ja: '答える人は、期待されている答えを知っていた？', zh: '回答的人是不是知道别人期待的答案？' },
        { ja: '何人のデータ？', zh: '是多少人的数据？' }
      ] },
    { id: 'q5', at: 'H4.6', part: 'H', kind: 'q', src: 'copy.H4.s6.question', ja: '今日のこれは、音楽療法だった？', zh: '今天的这个，算是音乐治疗吗？' },
    { id: 'lacks', at: 'H4.7', part: 'H', kind: 'lacks', src: 'copy.H4.s7',
      ja: '今日の体験に足りなかったもの', zh: '今天的体验所缺少的东西',
      rows: [
        { en: 'Board-certified music therapists', ja: 'わたしは療法士ではない', zh: '我不是治疗师' },
        { en: 'assess', ja: '答えを見る前に、やることは決めてあった', zh: '在看到大家的回答之前，要做的事已经定好了' },
        { en: 'individualized', ja: '一人ひとりのための目標がない', zh: '没有为每个人设定的目标' }
      ] },
    { id: 'mapAnswer', at: 'H5.2', part: 'H', kind: 'mapAnswer', link: 'map', src: 'copy.H5.s2' },
    { id: 'closing', at: 'H5.3', part: 'H', kind: 'statement', src: 'copy.H5.s3.line',
      ja: '同じウクレレ ― 教室ならコミュニティ音楽、病室なら音楽療法', zh: '同样的尤克里里——在教室里是社区音乐，在病房里是音乐治疗' },
    { id: 'closing2', at: 'H5.4', part: 'H', kind: 'statement', src: 'copy.H5.s4.line', link: 'ask',
      ja: '“音楽は効く”と聞いたら ― 何と比べて？', zh: '听到“音乐有效”的时候——和什么比？' },

    /* ───────── I ───────── */
    { id: 'prof', at: 'I2.1', part: 'I', kind: 'quote', src: 'copy.I2.s1', ref: 'okamoto2',
      qo: '「', qc: '」', ja: '問題には|焦点を当てずに|音楽を楽しむ', zh: '不把焦点放在问题上，享受音乐', cite: '岡本（科研費 24K03595 実施状況報告書）' },
    { id: 'myq', at: 'I2.2', part: 'I', kind: 'statement', q: true, src: 'copy.I2.s2.question',
      ja: 'そこに自分の言葉を乗せると、“ゆるやかさ”は変わるでしょうか', zh: '如果在其中加上自己的话，“宽松感”会改变吗？' },
    { id: 'sheet', at: 'I3.1', part: 'I', kind: 'sheet' },
    { id: 'memos', at: 'I3.1', part: 'I', kind: 'memos' },
    { id: 'refs', at: 'I3.2', part: 'I', kind: 'refs' }
  ],

  /* claims: wording from content.claims; verdict levels from copy.claims; one-line detail from content.HANDOUT[4] */
  claims: {
    verdictLevels: ['研究がそろっている', '一部で確かめられている', '研究は、まだそこまで言えていない'],   // src: copy.claims.verdict_levels
    verdictLevelsZh: ['已有较充分的研究', '部分得到证实', '研究还说不到那一步'],
    verdict: { 1: 2, 2: 0, 3: 0, 4: 1, 5: 0, 6: 1, 7: 2 },                                     // src: copy.claims.verdict
    detail: {   // src: content.HANDOUT[4].list (text after the verdict)
      1: { ja: '良くなる方向の結果はある。歌うことと、リズムに乗せて話すことに、差は見られなかった。', zh: '有朝好的方向变化的结果。唱歌和随节奏说话之间没有看到差异。', refs: ['stahl', 'popescu', 'magee'] },
      2: { ja: '', zh: '', refs: ['dewitte', 'hole'] },
      3: { ja: '手術の研究は、療法士のいない「聴く」介入（ミュージック・メディスン）。', zh: '关于手术的研究，是没有治疗师参与的“听”的干预（音乐医学）。', refs: ['hole', 'lee'], at: 'F2.3' },   // held until the stage asks 「音楽療法士は、出てきた？」
      4: { ja: '改善したのは、予期性の吐き気・嘔吐の発生（1試験・66人）と、遅発性嘔吐の重さ（2試験）。ほかは不一致。', zh: '有改善的是预期性恶心呕吐的发生（1项试验、66人）和迟发性呕吐的严重程度（2项试验）。其他结果不一致。', refs: ['wei'], link: 'w-anv', src: 'copy.F4.s1.blocks[0]' },
      5: { ja: 'ただし「脳が反応する」と「治療の効果がある」は別のこと。', zh: '不过，“大脑有反应”和“有治疗效果”是两回事。', refs: ['koelsch', 'zatorre'] },
      6: { ja: '研究による結果のばらつきが大きい。', zh: '不同研究之间结果差异很大。', refs: ['koch'], link: 'w-het' },
      7: { ja: '抑うつは、おそらく少し改善。興奮・攻撃性は、おそらく改善しない。長期の効果は証拠なし。', zh: '抑郁大概略有改善。躁动・攻击性大概没有改善。没有长期效果的证据。', src: 'director’s wording from copy.F3.s3/s4 (probably / likely)', refs: ['steen'], link: 'n-grade' }
    },
    short: ['失語', 'ストレス・不安', '痛み', '吐き気', '脳', '体を動かす', '認知症'],   // src: copy.claims.short
    shortZh: ['失语', '压力・焦虑', '疼痛', '恶心', '大脑', '活动身体', '认知症']
  },

  /* reference list: the talk's (content.HANDOUT 文献, each cross-checked against the record) + the aids' own */
  refs: {
    talk: [   // = refs/refs_talk.json (one alphabetical list; Japanese entries filed by reading; *…* = italics)
      { key: 'amta', t: 'American Music Therapy Association, & Certification Board for Music Therapists. (2021). *Scope of music therapy practice*. https://www.cbmt.org/wp-content/uploads/2021/09/AMTA-CBMT_Scope-of-Music-Therapy-Practice-091721.pdf' },
      { key: 'aron', t: 'Aron, A., Aron, E. N., & Smollan, D. (1992). Inclusion of Other in the Self Scale and the structure of interpersonal closeness. *Journal of Personality and Social Psychology*, *63*(4), 596–612. https://doi.org/10.1037/0022-3514.63.4.596' },
      { key: 'baird', t: 'Baird, A., & Samson, S. (2009). Memory for music in Alzheimer’s disease: Unforgettable? *Neuropsychology Review*, *19*(1), 85–101. https://doi.org/10.1007/s11065-009-9085-2' },
      { key: 'baker', t: 'Baker, F., Wigram, T., Stott, D., & McFerran, K. (2008). Therapeutic songwriting in music therapy: Part I: Who are the therapists, who are the clients, and why is songwriting used? *Nordic Journal of Music Therapy*, *17*(2), 105–123. https://doi.org/10.1080/08098130809478203' },
      { key: 'bradt21', t: 'Bradt, J., Dileo, C., Myers-Coffman, K., & Biondo, J. (2021). Music interventions for improving psychological and physical outcomes in people with cancer. *Cochrane Database of Systematic Reviews*, *2021*(10), Article CD006911. https://doi.org/10.1002/14651858.CD006911.pub4' },
      { key: 'bradt15', t: 'Bradt, J., Potvin, N., Kesslick, A., Shim, M., Radl, D., Schriver, E., Gracely, E. J., & Komarnicky-Kocher, L. T. (2015). The impact of music therapy versus music medicine on psychological outcomes and pain in cancer patients: A mixed methods study. *Supportive Care in Cancer*, *23*(5), 1261–1271. https://doi.org/10.1007/s00520-014-2478-7' } /* 23(5), 1261–1271 confirmed via Crossref 2026-12-15 */,
      { key: 'bruscia', t: 'Bruscia, K. E. (2014). *Defining music therapy* (3rd ed.). Barcelona Publishers.' },
      { key: 'dewitte', t: 'de Witte, M., Spruit, A., van Hooren, S., Moonen, X., & Stams, G.-J. (2020). Effects of music interventions on stress-related outcomes: A systematic review and two meta-analyses. *Health Psychology Review*, *14*(2), 294–324. https://doi.org/10.1080/17437199.2019.1627897' },
      { key: 'hole', t: 'Hole, J., Hirsch, M., Ball, E., & Meads, C. (2015). Music as an aid for postoperative recovery in adults: A systematic review and meta-analysis. *The Lancet*, *386*(10004), 1659–1671. https://doi.org/10.1016/S0140-6736(15)60169-6' } /* 386(10004), 1659–1671 confirmed via Crossref 2026-12-15 */,
      { key: 'koch', t: 'Koch, S. C., Riege, R. F. F., Tisborn, K., Biondo, J., Martin, L., & Beelmann, A. (2019). Effects of dance movement therapy and dance on health-related psychological outcomes: A meta-analysis update. *Frontiers in Psychology*, *10*, Article 1806. https://doi.org/10.3389/fpsyg.2019.01806' },
      { key: 'koelsch', t: 'Koelsch, S. (2014). Brain correlates of music-evoked emotions. *Nature Reviews Neuroscience*, *15*(3), 170–180. https://doi.org/10.1038/nrn3666' },
      { key: 'kwan', t: 'Kwan, P., & Brodie, M. J. (2000). Early identification of refractory epilepsy. *The New England Journal of Medicine*, *342*(5), 314–319. https://doi.org/10.1056/NEJM200002033420503' },
      { key: 'lee', t: 'Lee, J. H. (2016). The effects of music on pain: A meta-analysis. *Journal of Music Therapy*, *53*(4), 430–477. https://doi.org/10.1093/jmt/thw012' },
      { key: 'macdonald', t: 'MacDonald, R. A. R. (2013). Music, health, and well-being: A review. *International Journal of Qualitative Studies on Health and Well-being*, *8*(1), Article 20635. https://doi.org/10.3402/qhw.v8i0.20635' },
      { key: 'magee', t: 'Magee, W. L., Clark, I., Tamplin, J., & Bradt, J. (2017). Music interventions for acquired brain injury. *Cochrane Database of Systematic Reviews*, *2017*(1), Article CD006787. https://doi.org/10.1002/14651858.CD006787.pub3' },
      { key: 'jspm', t: '日本緩和医療学会緩和医療ガイドライン委員会（編）(2016). がんの補完代替療法クリニカル・エビデンス（2016年版）　金原出版' },
      { key: 'norton', t: 'Norton, A., Zipse, L., Marchina, S., & Schlaug, G. (2009). Melodic intonation therapy: Shared insights on how it is done and why it might help. *Annals of the New York Academy of Sciences*, *1169*(1), 431–436. https://doi.org/10.1111/j.1749-6632.2009.04859.x' },
      { key: 'okamoto1', t: '岡本 直子 (2025a). 能動的ギター療法の導入――技法考案と効果の検証を踏まえて――　科学研究費助成事業 研究成果報告書（基盤研究(C) 21K00220）' },
      { key: 'okamoto2', t: '岡本 直子 (2025b). ウクレレセッションを用いた「ゆるやかな学生支援」モデルの構築　2024年度 実施状況報告書（基盤研究(C) 24K03595）' },
      { key: 'pearce', t: 'Pearce, E., Launay, J., & Dunbar, R. I. M. (2015). The ice-breaker effect: Singing mediates fast social bonding. *Royal Society Open Science*, *2*(10), Article 150221. https://doi.org/10.1098/rsos.150221' },
      { key: 'popescu', t: 'Popescu, T., Stahl, B., Wiernik, B. M., Haiduk, F., Zemanek, M., Helm, H., Matzinger, T., Beisteiner, R., & Fitch, W. T. (2022). Melodic Intonation Therapy for aphasia: A multi-level meta-analysis of randomized controlled trials and individual participant data. *Annals of the New York Academy of Sciences*, *1516*(1), 76–84. https://doi.org/10.1111/nyas.14848' },
      { key: 'robb', t: 'Robb, S. L., Burns, D. S., Stegenga, K. A., Haut, P. R., Monahan, P. O., Meza, J., Stump, T. E., Cherven, B. O., Docherty, S. L., Hendricks-Ferguson, V. L., Kintner, E. K., Haight, A. E., Wall, D. A., & Haase, J. E. (2014). Randomized clinical trial of therapeutic music video intervention for resilience outcomes in adolescents/young adults undergoing hematopoietic stem cell transplant: A report from the Children’s Oncology Group. *Cancer*, *120*(6), 909–917. https://doi.org/10.1002/cncr.28355' } /* 120(6), 909–917 confirmed via Crossref 2026-12-15 */,
      { key: 'seki', t: '関 啓子・杉下 守弘 (1983). メロディックイントネーション療法によって改善のみられたBroca失語の一例　脳と神経, *35*(10), 1031–1037. https://doi.org/10.11477/mf.1406205206' } /* confirmed on the publisher page (isho.jp) 2026-12-15 */,
      { key: 'stahl', t: 'Stahl, B., Kotz, S. A., Henseler, I., Turner, R., & Geyer, S. (2011). Rhythm in disguise: Why singing may not hold the key to recovery from aphasia. *Brain*, *134*(10), 3083–3093. https://doi.org/10.1093/brain/awr240' },
      { key: 'steen', t: 'van der Steen, J. T., van der Wouden, J. C., Methley, A. M., Smaling, H. J. A., Vink, A. C., & Bruinsma, M. S. (2025). Music-based therapeutic interventions for people with dementia. *Cochrane Database of Systematic Reviews*, *2025*(3), Article CD003477. https://doi.org/10.1002/14651858.CD003477.pub5' },
      { key: 'wei', t: 'Wei, T.-T., Tian, X., Zhang, F.-Y., Qiang, W.-M., & Bai, A.-L. (2020). Music interventions for chemotherapy-induced nausea and vomiting: A systematic review and meta-analysis. *Supportive Care in Cancer*, *28*(9), 4031–4041. https://doi.org/10.1007/s00520-020-05409-w' },
      { key: 'wfmt', t: 'World Federation of Music Therapy. (2026). *Definition of music therapy (2026 revised)*. https://www.wfmt.info/post/a-new-definition-of-music-therapy-july-2026' },
      { key: 'zatorre', t: 'Zatorre, R. J., Chen, J. L., & Penhune, V. B. (2007). When the brain plays music: Auditory–motor interactions in music perception and production. *Nature Reviews Neuroscience*, *8*(7), 547–558. https://doi.org/10.1038/nrn2152' }
    ],
    aids: [
      { key: 'cbmt', t: 'Certification Board for Music Therapists. (n.d.). About the Certification Board for Music Therapists. Retrieved December 14, 2026, from https://www.cbmt.org/about/' },
      { key: 'jmta1', t: '日本音楽療法学会 (n.d.). 音楽療法士とは　https://www.jmta.jp/music_therapist/' },
      { key: 'jmta2', t: 'Japanese Music Therapy Association. (n.d.). Welcome to the Japanese Music Therapy Association! https://www.jmta.jp/en/' },
      { key: 'vumag', t: 'Vanderbilt University. (2013, August 9). Patient songs. Vanderbilt Magazine (Summer 2013). https://news.vanderbilt.edu/2013/08/09/patient-songs/' },
      { key: 'cohen', t: 'Cohen, J. (1988). Statistical power analysis for the behavioral sciences (2nd ed.). Lawrence Erlbaum.' },
      { key: 'grade', t: 'Schünemann, H., Brożek, J., Guyatt, G., & Oxman, A. (Eds.). (2013). GRADE handbook: Handbook for grading the quality of evidence and the strength of recommendations using the GRADE approach (Updated October 2013). https://gdt.gradepro.org/app/handbook/handbook.html' },
      { key: 'cochrane10', t: 'Higgins, J., Thomas, J., Chandler, J., Cumpston, M., Li, T., Page, M., & Welch, V. (Eds.). (2024). Cochrane handbook for systematic reviews of interventions (Version 6.5). Cochrane. https://www.cochrane.org/authors/handbooks-and-manuals/handbook/current' },
      { key: 'nidcd', t: 'National Institute on Deafness and Other Communication Disorders. (n.d.). Aphasia. https://www.nidcd.nih.gov/health/aphasia' },
      { key: 'nci', t: 'National Cancer Institute. (n.d.). Nausea and vomiting related to cancer treatment (PDQ®)–Health professional version. https://www.cancer.gov/about-cancer/treatment/side-effects/nausea/nausea-hp-pdq' }
    ]
  }
};
