// 段階2の画面だけの言葉（トップ・前の版・追いつき・版の一覧・一覧のカード。docs/SPEC.md の 9.・4.7・7.2）。トップ（src/features/top）と
// 版の一覧・追いつき（src/features/editions）が同じ言葉を使うので、1か所に置く（開発。設計: 段階2の 1.20）。記録の決まった値の言葉と
// 決まった文（7.1）は src/domain/fixedTexts.ts、トップの状態の1行の文は src/domain/editionStatus.ts（domain の選び方が文も返すため）に
// あり、ここから読み直す。どの言葉も見本の ■11 などで作者に確かめる（言葉の直しは、ここの文だけを替える）。
// 知らせ方は D9 のとおり静か（数字のアイコン・通知を出さない。版の数は字で出す）。
// 段階3で、空の時の文（EMPTY_NOTE。Q8 の A）を替えた（段階3の設計の 3.2）。
// 言葉の版（作り直しの設計の 3.2。W3a）で、総合・ジャンル・国内｜世界の区切りの言葉・カードの重大印・続報・出典の言葉（outletsText）・
// L の空の列の1行を消し、一覧のそのほかの区切り・また話題に・カードの印（訂正あり・前にも）と、この版の選び方の数だけの文に替えた
import { editionNameText, FIXED_TEXTS, reasonKindLabel } from '../../domain/fixedTexts'
import { parseEditionId } from '../../domain/ids'

export { newerEditionText, notArrivedText, waitingEditionText } from '../../domain/editionStatus'

/** 版の id の名前（「11/15（日）12:00版」。読めない id は null） */
export function editionNameOfId(editionId: string): string | null {
  const p = parseEditionId(editionId)
  return p ? editionNameText(p.date, p.slot) : null
}

// ---------- トップ（空・待つ間。段階0・1の文のまま。設計: 段階2の 1.7・1.21） ----------

/** 版が1つも無い時（top-empty。最初の版が届く前の日も、届く時刻の案内で足りる。docs/SPEC.md の 17.6 の 7・8） */
export const EMPTY_TITLE = 'まだ版はありません'
/** 版が1つも無い時の添え書き（作者に伺っている Q8 の今の決め方 A。答えで替わるのはこの文だけ） */
export const EMPTY_NOTE = '12:00版と20:00版が、ここに届きます。'
/** 出せる版が無く、届いた版の言葉が端末にそろうのを待っている時（top-waiting。docs/SPEC.md の 7.8 の「版を出す条件」） */
export const WAITING_TEXT = '版を受け取っています…'

// ---------- トップの一覧（言葉の版。作り直しの設計の 3.2。W3a） ----------
// 区切りの名前（「きょうの話題の言葉」「知っておきたい言葉」）は src/domain/fixedTexts.ts の WORD_KIND_SECTION_LABELS

export const LIST_TEXTS = {
  /**
   * 種類の分からない言葉（後の版の値）と新しい形の記録の言葉の区切り（開発。2つの区切りのどちらにも入れられない言葉を落とさずに出す所。
   * ■ で見てもらう）
   */
  other: 'そのほかの言葉',
  /** 言葉が新しい形の記録の時の、押せない淡いカード（docs/SPEC.md の 7.1） */
  newerWord: FIXED_TEXTS.newerRecord,
  /** また話題に の区切りの見出し（〔問I〕。2.6） */
  again: 'また話題に',
} as const

/** 既読を沈めた所（「既読 5件」。docs/SPEC.md の 9.） */
export function readFoldText(count: number): string {
  return `既読 ${count}件`
}

// ---------- 一覧のカード（作り直しの設計の 3.2。ことば・読み・一言で・印） ----------

export const CARD_TEXTS = {
  /** 訂正のある言葉（■4 の A） */
  corrected: '訂正あり',
  /** 前に見出しとして届けた言葉（prevDate がある。詳細は「前にも取り上げました（M/D）。」） */
  prevDate: '前にも',
} as const

// ---------- この版の選び方（作り直しの設計の 1.5 の 9。数だけ。選ばなかった語の一覧は出さない） ----------

export const CHOICE_TEXTS = {
  title: 'この版の選び方',
} as const

/**
 * 「急上昇の語と発表 34件を見て、いま話題 3語・定番 2語を選びました」（見た信号の数が分からない時は、見た数の所を書かない）。
 * 数はどれも字で出す（数字のアイコンにしない。D9）
 */
export function choiceText(candidateCount: number | null, trend: number, staple: number): string {
  const seen = candidateCount === null ? '' : `急上昇の語と発表 ${candidateCount}件を見て、`
  return `${seen}いま話題 ${trend}語・定番 ${staple}語を選びました`
}

// ---------- 前の版（#/e/{id}。設計: 段階2の 1.8・2.） ----------

export const PAST_TEXTS = {
  /** 状態の1行の所（testid edition-status の data-kind="past"） */
  viewing: '前の版を見ています',
  /** いちばん新しい版へ戻る */
  toNewest: 'いちばん新しい版へ',
  /** 30日の外・端末に無い版 */
  notOnDevice: 'この版は端末にありません',
  /** 版の記録が新しい形（docs/SPEC.md の 7.1） */
  newer: 'この版は新しい形の記録です（アプリを更新してください）',
} as const

// ---------- 追いつき（■8 の A。設計: 段階2の 1.8） ----------

export const CATCH_UP_TEXTS = {
  /** 帯の［追いつく］ */
  go: '追いつく',
  /** 帯の［×］の読み上げ（読まずに閉じる。帯に出した版を見たにする） */
  dismiss: '追いつきの知らせを閉じる',
  /** 追いつきの画面の題 */
  title: '追いつき',
  /** 追いつきの画面の下の添え書き */
  note: '見た版は、ここに出なくなります',
  /** 追いつく言葉が0語 */
  empty: '追いつく版はありません',
} as const

/** 帯の文（「見ていない版が 2つあります（11/13（金）20:00版から）」。oldestId は追いつく版のいちばん古い版） */
export function catchUpBandText(count: number, oldestId: string | null): string {
  const from = oldestId === null ? null : editionNameOfId(oldestId)
  return `見ていない版が ${count}つあります${from ? `（${from}から）` : ''}`
}

// ---------- 版の一覧（#/editions。設計: 段階2の 1.8） ----------

export const EDITIONS_TEXTS = {
  title: '版の一覧',
  /** いちばん上の、トップへ戻る所 */
  toNewest: 'いちばん新しい版を見る',
  /** 版の記録が1つも無い（作れなかった印も無い） */
  empty: EMPTY_TITLE,
  /** 言葉がまだそろわない版（押せる。開くと「版を受け取っています…」） */
  receiving: '受け取り中',
  /** 新しい形の記録の版（押せない） */
  newer: FIXED_TEXTS.newerRecord,
  /** 版も作れなかった印も無い枠（定期実行が動かなかった時など。押せない） */
  missing: '届いていません',
} as const

/** 作れなかった枠の行の言葉（「作れませんでした（使用量の上限）」。知らない理由は「そのほか」。枠の名前は行の頭に別に出す） */
export function editionRowFailedText(reasonKind: unknown): string {
  return `作れませんでした（${reasonKindLabel(reasonKind)}）`
}
