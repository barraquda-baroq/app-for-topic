// 言葉の詳細だけの画面の言葉（作り直しの設計の 3.3・docs/SPEC.md の 7.6 のクリップ・5.8 の「知ってる」）。詳細の部品（src/features/topic）が
// 同じ言葉を使うので、1か所に置く（開発。設計: 段階2の 1.10・1.13・1.14）。記録の印から決まる決まった文（欄の印・AI の知識の前置き・point・
// 利害の断り・AI の見方の見出しの印と結び・道しるべと探すリンクの注・きっかけ・前にも・説明の裏付けの頭の1行。作り直しの設計の 2.4）は
// src/domain/fixedTexts.ts にあり、ここでは足さない。言葉の直しは、ここの文だけを替える。
// 言葉の版（W3a）で、段階2〜3の詳細の言葉（だから何？・当事者の主張・AI の見解と対立見解・経緯・用語・確かめられなかった点・続報・
// 前の話題・CC BY の出典の頭の1行・順位の理由・出典の読んだ所）を消し、言葉の欄・AI の見方の中・出どころ4つの見出しに替えた
import { aiLabel, WORD_FIELD_NAMES } from '../../domain/fixedTexts'

/**
 * 欄の見出し（詳細の中の並び。作り直しの設計の 3.3 の 5〜10。欄の名前は src/domain/fixedTexts.ts の WORD_FIELD_NAMES と同じ）。
 * 「一言で」（3.3 の 4）は見出しを付けず、太字の段落で出す
 */
export const WORD_HEADS = {
  what: WORD_FIELD_NAMES.what,
  why: WORD_FIELD_NAMES.why,
  now: WORD_FIELD_NAMES.now,
  view: WORD_FIELD_NAMES.view,
  related: 'つながる言葉',
  origins: '出どころ',
} as const

/** AI の見方の枠の中の小見出し（立場が分かれる言葉。作り直しの設計の 2.2 の WordView） */
export const VIEW_TEXTS = {
  /** どこで分かれるか（split） */
  split: 'どこで分かれるか',
  /** 進む先（paths。立場ごとに、その向きへ進むと得る物と失う物） */
  paths: 'それぞれの向きへ進むと',
  gain: '得る物',
  cost: '失う物',
} as const

/** 出どころ4つの小見出し（作り直しの設計の 2.5 の (1)〜(4)。並びもこの順） */
export const ORIGIN_HEADS = {
  trigger: '拾ったきっかけ',
  articles: '記事への道しるべ',
  search: '探す',
  backing: '説明の裏付け',
} as const

/** 拾ったきっかけのリンクの字（急上昇の一覧のページ・発表のページ。URL は決まりを通した物だけをリンクにする） */
export const TRIGGER_LINK_TEXTS = {
  trends: '急上昇の一覧',
  notice: '発表のページ',
} as const

/** 出典の番号（「［1］」。refs は sources の添え字なので、1 を足す） */
export function refText(ref: number): string {
  return `［${ref + 1}］`
}

/** 照合の件数（docs/SPEC.md の 4.5。件数を出し、照合したモデルの名前は出さない。設計: 段階2の 1.10） */
export function checkText(claims: number, fixed: number): string {
  return `照合: ${claims}件を資料と照らし、${fixed}件を直しました`
}

/** 書いた AI（docs/SPEC.md の 7.7 の「記録に共通の欄」の ai） */
export function writerText(ai: unknown): string {
  return `書いた AI: ${aiLabel(ai)}`
}

/** ［知ってる］とその後（docs/SPEC.md の 5.8。閉じるまで消さずに取り消せる。設計: 段階2の 1.13・作り直しの設計の 3.6） */
export const KNOWN_TEXTS = {
  press: '知ってる',
  pressed: '知ってるにしました',
  undo: '取り消す',
  /** 開いた時に「知ってる」だった語の印（見出し・つながる言葉の行の右。押す所ではない） */
  known: '知ってる',
  /** 書けなかった時のお知らせ */
  failed: '『知ってる』にできませんでした',
} as const

/**
 * ［知ってる］・［取り消す］の読み上げの名前（見出しとつながる言葉の行ごとにボタンが並ぶので、どの語のボタンかを名前に入れる。見える字は
 * KNOWN_TEXTS のまま。名前は見える字を含む。設定の「「〇〇」を戻す」と同じ形）
 */
export function knownPressLabel(term: string): string {
  return `「${term}」を${KNOWN_TEXTS.press}`
}
export function knownUndoLabel(term: string): string {
  return `「${term}」の知ってるを${KNOWN_TEXTS.undo}`
}

/** 言葉の箱（W3b で作り替える） */
export const TERM_NOTE_TEXTS = {
  close: '説明を閉じる',
} as const

/** ［クリップ］（docs/SPEC.md の 7.6・9.） */
export const CLIP_TEXTS = {
  button: 'クリップ',
  copied: 'クリップボードにコピーしました',
  /** クリップボードを使えない時の窓 */
  dialogTitle: 'クリップ',
  dialogNote: '選んでコピーしてください',
  /** 窓の文の欄の読み上げ */
  textLabel: 'クリップの文',
} as const

/** 外へのリンクの読み上げに足す言葉（新しい窓で開く事を、飾りのアイコンだけでなく言葉でも伝える。src/features/topic/OriginLinks.tsx） */
export const OUT_LINK_TEXTS = {
  newWindow: '（新しい窓で開きます）',
} as const

/** 詳細の頭・閉じる・読む間 */
export const DETAIL_TEXTS = {
  close: '閉じる',
  loading: '読み込み中…',
} as const
