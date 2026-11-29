// 画面の data-testid（トップ・詳細・版の一覧・追いつき・ヘッダー・設定）。見本（e2e/samples）・E2E・部品のテストが同じ名前で探すので、
// 1か所に置く（DS の src/features/calendar/common/testIds.ts と同じ考え。開発。設計: 段階2）。
// data-* の印（data-word-id・data-kind など）は探すためだけの物で、CSS では選ばない（見た目はクラスで分ける。src/styles.test.ts の
// [data-kind の禁止と src/screensCss.test.ts）。段階0・1からある top-page・top-empty・top-waiting はそのまま使う
// （e2e/frame.spec.ts・e2e/smoke.spec.ts・e2e/owner-gate.sync.spec.ts）。
// 言葉の版（作り直しの設計の 3.2・3.3。W3a）で、トップの区切りとカード・詳細の testid を言葉の名前に替えた（top-section → word-section、
// top-card → word-card、topic-detail → word-detail、topic-close → word-close、topic-correction → word-correction）。切り替えの列
// （top-switcher・top-switcher-tab）は無くした。詳細の欄・出どころ4つ・また話題に の testid を足した。［クリップ］・言葉の箱・本文の中の印・
// ［知ってる］（topic-clip・term-note・term-mark・term-known）は今の名前のまま。
// 言葉から言葉へ（W3b。作り直しの設計の 3.4）で、来た道の「〇〇へ戻る」（word-back）・前の言葉から（word-backlinks・word-backlink）・
// 言葉の箱の探すリンク（term-note-search）を足し、本文の中の言葉の印（term-mark）とつながる言葉の行（word-related）に行き先の種類
// （data-dest="word|ledger|note"）を付けた。
// 追いつき（W3c。作り直しの設計の 3.5）で、追いつきの画面のカード（word-card）を「ことば — 一言で」の行（catch-up-row）に替え、版の区切り
// （catch-up-edition）を足した

export const testIds = {
  // ----- トップ（src/features/top。段階0・1からある物） -----
  topPage: 'top-page',
  /** 版が1つも無い時（「まだ版はありません」） */
  topEmpty: 'top-empty',
  /** 出せる版が無く、言葉がそろうのを待っている時（「版を受け取っています…」） */
  topWaiting: 'top-waiting',

  // ----- トップ（言葉の版） -----
  /** 出している版の一覧の外枠（data-edition-id） */
  topEdition: 'top-edition',
  /** 言葉の種類の区切り（data-kind="trend|staple|other"。other は知らない種類と新しい形の記録の言葉） */
  wordSection: 'word-section',
  /** 一覧のカード（data-word-id・data-kind・data-read・data-correction） */
  wordCard: 'word-card',
  /** また話題に の区切り */
  againList: 'again-list',
  /** また話題に の1行（data-term-id・data-word-id は前の言葉を出せる時だけ） */
  againRow: 'again-row',
  /** 「既読 n件」の畳む所 */
  topReadFold: 'top-read-fold',
  /** トップの状態の1行（data-kind="waiting|newer|failed|not-arrived|past"） */
  editionStatus: 'edition-status',
  /** 追いつきの帯 */
  catchUpBand: 'catch-up-band',
  /** この版の選び方 */
  choiceNote: 'choice-note',
  /** ヘッダーの版の表示 */
  editionLabel: 'edition-label',
  /** L の詳細のパネルの差し込み口（data-side="right"） */
  panelSlot: 'panel-slot',

  // ----- 詳細（src/features/topic） -----
  /** 詳細の中身（data-word-id・data-mode="sheet|panel"） */
  wordDetail: 'word-detail',
  /** L のパネルの頭の行の［×］（シート・真ん中の小さな画面の［×］は Modal の modal-close） */
  wordClose: 'word-close',
  wordCorrection: 'word-correction',
  /** 見出しの下の「前にも取り上げました（M/D）」 */
  wordPrev: 'word-prev',
  /** 見出しの横の説明の時点（「2026年11月時点」。asOf がある言葉だけ。D26） */
  wordAsOf: 'word-asof',
  /** どういうもの？・なぜ大事？・いま世界では・AI の見方・つながる言葉・出どころの区切り（data-field="what|why|now|view|related|origins"） */
  wordField: 'word-field',
  /** 欄の印（どういうもの？・なぜ大事？の見出しの横。data-by は記録の basis の by） */
  wordBasis: 'word-basis',
  /** いま世界では の文1つ（data-t="checked|ai|point"） */
  wordNowPart: 'word-now-part',
  /** 出典の番号（［1］。data-ref は sources の添え字） */
  wordRef: 'word-ref',
  /** 利害の断りの文（data-interest="maker|ai"） */
  wordInterest: 'word-interest',
  /** AI の見方の立場1つ */
  wordStance: 'word-stance',
  /** AI の見方の結びの文（枠の中の終わり） */
  wordViewClosing: 'word-view-closing',
  /** つながる言葉の1行（data-term-id。言葉から言葉への網がある時は data-dest="word|ledger|note"） */
  wordRelated: 'word-related',
  /** 前の言葉から の行（つながる言葉の欄の中・行の後ろ） */
  wordBacklinks: 'word-backlinks',
  /** 前の言葉から の1語のボタン（data-word-id） */
  wordBacklink: 'word-backlink',
  /** 来た道の「← 〇〇へ戻る」（詳細の頭。data-word-id は戻る先の言葉） */
  wordBack: 'word-back',
  /** 拾ったきっかけ */
  wordTrigger: 'word-trigger',
  /** 記事への道しるべの1件 */
  wordArticle: 'word-article',
  /** 探すリンク（data-site="yahoo|google"） */
  wordSearch: 'word-search',
  /** 説明の裏付けの1本（出典） */
  wordSource: 'word-source',
  /** 出典の表示の文 */
  wordCredit: 'word-credit',
  /** 本文の中の言葉の印（data-term-id・data-dest="word|ledger|note"。src/features/topic/LinkedText.tsx） */
  termMark: 'term-mark',
  /** 言葉の箱（data-term-id・data-kind="note|ledger"。src/features/topic/TermNote.tsx） */
  termNote: 'term-note',
  /** 言葉の箱の探すリンク（data-site="yahoo|google"） */
  termNoteSearch: 'term-note-search',
  /** ［知ってる］ */
  termKnown: 'term-known',
  /** ［クリップ］ */
  topicClip: 'topic-clip',
  /** クリップボードを使えない時の、文を選んだ窓 */
  clipDialog: 'clip-dialog',

  // ----- 版の一覧・追いつき（src/features/editions） -----
  /** 版の一覧（行を読み終えるまで aria-busy="true"） */
  editionsPage: 'editions-page',
  /**
   * 版の一覧の行（data-kind="edition|receiving|newer|failed|missing"・data-edition-id はその枠の版の id。作れなかった枠・届いていない
   * 枠にも付ける）
   */
  editionsRow: 'editions-row',
  /**
   * 追いつきの画面（data-edition-ids は決めた追いつく版の id。新しい順・空白で区切る。決める前は付けず、0版なら ''。決める間と言葉を
   * 読む間は aria-busy="true"。E2E と見本が「決め終えた」を待つための印）
   */
  catchUpPage: 'catch-up-page',
  /** 追いつきの画面の版の区切り（data-edition-id。新しい版から） */
  catchUpEdition: 'catch-up-edition',
  /** 追いつきの画面の1行（「ことば — 一言で」。data-word-id・data-read・data-correction） */
  catchUpRow: 'catch-up-row',

  // ----- ヘッダー・設定 -----
  syncIndicator: 'sync-indicator',
  /** S の同期の表示を押した時の小窓 */
  syncPopup: 'sync-popup',
  /** S の小窓の中の詳しい言葉（src/ui/SyncIndicator.tsx） */
  syncPopupDetail: 'sync-popup-detail',
  /** 設定の文字の大きさ */
  textSize: 'text-size',
  /** 設定の「「知ってる」にした言葉」の一覧 */
  knownTerms: 'known-terms',
  /** 「知ってる」にした言葉が0語の時の「まだありません」（src/features/appSettings/KnownTermsSettings.tsx） */
  knownTermsEmpty: 'known-terms-empty',
} as const

export type TestId = (typeof testIds)[keyof typeof testIds]
