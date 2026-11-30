// 折り返しの所の部品（W3e。画面の見本 docs/WORDS-LOOKS.md の「見本に写っているが、こちらで直す所」）。字は足さず・替えず、どこを折り返さない
// 1つのまとまり（span。外へのリンクの終わりは white-space: nowrap、出典の文は overflow-wrap: normal。topic.css）にするかだけを決める
// （見えない字（U+2060 など）を足さないので、textContent も選んで写した字も今のまま）。
// - 見える1字（書記素）の境: Intl.Segmenter を使わず、字の種類で見る（src/domain/termMarks.ts の印の境と同じ決め方。端末や ICU の版で
//   結果が揺れないため。W3d-a の決め）。後ろが結合文字・Grapheme_Extend・絵文字の肌の色・ZWJ の所、前が ZWJ の所、サロゲートの対の間には
//   境を置かない。ここでは、国旗（地域の印の字 2つ）の間にも置かない
//   Intl.Segmenter（UAX #29 の拡張書記素）と違う所: ハングルの字母の並び（L・V・T と LV＋T）、タイ語の SARA AM などの SpacingMark で
//   \p{M} でない字、インドの文字の結合（GB9c）、Prepend（GB9b）、CR＋LF は、こちらは境を置く（Segmenter は1字）。ZWJ の後ろは、前が
//   絵文字でなくてもこちらはくっつける（Segmenter は絵文字の後ろの ZWJ の時だけ）。どれも日本語の記録には出にくく、違っても、まとまりの
//   切れ目が書記素の中か外かに1つずれるだけ（字は替えない）。どちらに寄せるかは termMarks.ts の持ち主とまとめ役で決める
// - 行の頭に来ない字（閉じ括弧・句読点など。LINE_HEAD_AVOID）: 前の1字が英数字・記号なら、前の1字と一緒にする（漢字・かなの後ろは、
//   ふつうの禁則に任せる。BREAKS_AROUND）。ブラウザーはふつうの折り返しでは「）」の前で折らないが、
//   長い URL のように折る所の無い字の並びは overflow-wrap: anywhere でどこでも折るので、URL の最後の字と「）」の間で折り、「）」だけが次の
//   行の頭に来ていた（出典の表示の文）
// - 外へのリンクの印（↗）: リンクの字の終わりのまとまり（tailStart）と印を1つにする（印だけが次の行に落ちないように。OriginLinks.tsx）

/**
 * 前の字にくっついて見える1字（書記素）を作る字: 結合文字（\p{M}。濁点の結合文字・異体字セレクタも入る）・Grapheme_Extend（ZWNJ・
 * 半角の濁点と半濁点・タグの字も入る）・絵文字の肌の色・ZWJ（U+200D）。src/domain/termMarks.ts の JOINS_PREVIOUS と同じ
 */
const JOINS_PREVIOUS = /[\p{M}\p{Grapheme_Extend}\p{Emoji_Modifier}\u200d]/u
/** 地域の印の字（国旗は2つで1字） */
const isRegional = (cp: number | undefined): boolean => cp !== undefined && cp >= 0x1f1e6 && cp <= 0x1f1ff
const isHigh = (c: number): boolean => c >= 0xd800 && c <= 0xdbff
const isLow = (c: number): boolean => c >= 0xdc00 && c <= 0xdfff

/**
 * 文の at の所（text[at - 1] と text[at] の間）が、見える1字（書記素）の境か。文の頭と終わりは境
 */
export function graphemeEdge(text: string, at: number): boolean {
  if (at <= 0 || at >= text.length) return true
  const prev = text.charCodeAt(at - 1)
  const next = text.charCodeAt(at)
  if (isHigh(prev) && isLow(next)) return false
  if (prev === 0x200d) return false
  const cp = text.codePointAt(at) ?? next
  if (JOINS_PREVIOUS.test(String.fromCodePoint(cp))) return false
  if (isRegional(cp)) {
    // 前に続く地域の印の字の数が奇数なら、国旗の2つ目（対の間）
    let n = 0
    for (let i = at; i >= 2 && isRegional(text.codePointAt(i - 2)); i -= 2) n++
    if (n % 2 === 1) return false
  }
  return true
}

/** 見える1字（書記素）ごとの頭の位置（空の文は []） */
export function graphemeStarts(text: string): number[] {
  const out: number[] = []
  for (let i = 0; i < text.length; i++) if (graphemeEdge(text, i)) out.push(i)
  return out
}

/** 終わりの見える1字（書記素）の頭の位置（空の文は 0） */
export function lastGraphemeStart(text: string): number {
  for (let i = text.length - 1; i > 0; i--) if (graphemeEdge(text, i)) return i
  return 0
}

/** 終わりの見える1字（書記素。空の文は ''） */
export const lastGrapheme = (text: string): string => text.slice(lastGraphemeStart(text))

/**
 * 行の頭に来ない字（1字目で見る）: 閉じ括弧（全角・半角）・句読点と区切りの記号（、。，．・：；！？ と半角の , . : ; ! ?）・繰り返しの記号。
 * ふつうの折り返しでも、この字の前では折らない（UAX #14 の CL・CP・IS・EX・NS の主な物）
 */
export const LINE_HEAD_AVOID = /^[)\]}）〕］｝〉》」』】〙〗〟｠’”»、。，．,.・：；:;！？!?‼⁇⁈⁉ヽヾゝゞ々〻]/u

/**
 * 1つのまとまりに入れる、行の頭に来ない字の並びの数の上限（それより長い並び（作り物でない記録の、例えば「、」だけが続く題）は、
 * まとまりにしない残りを折り返してよい。1つのまとまりが長いと、折れずに横へはみ出すため）
 */
export const KEEP_RUN_MAX = 4

const isSpace = (g: string): boolean => /^\s/u.test(g)

/**
 * 前後でいつも折り返せる字（漢字・かな・ハングル・全角と半角の約物・全角の英数字）。この字の後ろの閉じ括弧・句読点は、ふつうの折り返しの
 * 決まり（禁則）で守られ、overflow-wrap: anywhere の折り返し（折る所の無い行だけで使う）も起きないので、まとまりにしない（字の切れを
 * 増やさない。W3e の初めの形は全部をまとめ、white-space: nowrap だったので、行の終わりの閉じ括弧を半分の幅に詰めて入れる働き（Chrome の
 * text-spacing-trim）が止まり、「…取り組み」」の「み」」が次の行へ送られていた）
 */
const BREAKS_AROUND =
  /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\u3000-\u303f\u30fb\u30fc\uff01-\uff9f\uffe0-\uffe6]/u

/** 文の一切れ（keep は折り返さない1つのまとまり） */
export interface TextPiece {
  text: string
  keep: boolean
}

/** 見える1字（書記素）ごとに見る道具 */
function graphemesOf(text: string) {
  const starts = graphemeStarts(text)
  const n = starts.length
  const g = (i: number): string => text.slice(starts[i], i + 1 < n ? starts[i + 1] : text.length)
  return { starts, n, g, avoid: (i: number): boolean => LINE_HEAD_AVOID.test(g(i)) }
}

/**
 * 行の頭に来ない字の並び（KEEP_RUN_MAX まで）を、その前の1字（書記素。前が空白なら、その前の1字も）と1つのまとまりにした切れの並び。
 * まとまりにするのは、前の1字が英数字・記号など（URL の終わりのように、折る所の無い字の並びの終わりになりうる字）の時だけ（前の1字が
 * 漢字・かななど（BREAKS_AROUND）なら、ふつうの折り返しの決まりで守られる）。字はそのまま（つなぐと元の文になる）。まとまりの要らない
 * 文は [{ text, keep: false }]（空の文は []）
 */
export function keepPieces(text: string): TextPiece[] {
  const { starts, n, g, avoid } = graphemesOf(text)
  const out: TextPiece[] = []
  let plain = 0
  let i = 1
  while (i < n) {
    if (!avoid(i)) {
      i++
      continue
    }
    // 前の1字（前が空白で、その前がまだまとまりに入っていなければ、空白の前の1字から）
    let base = i - 1
    if (isSpace(g(base)) && base > 0 && starts[base - 1] >= plain && !isSpace(g(base - 1))) base--
    let j = i
    while (j < n && j - i < KEEP_RUN_MAX && avoid(j)) j++
    if (!BREAKS_AROUND.test(g(base))) {
      const from = starts[base]
      const to = j < n ? starts[j] : text.length
      if (from > plain) out.push({ text: text.slice(plain, from), keep: false })
      out.push({ text: text.slice(from, to), keep: true })
      plain = to
    }
    // 上限を超えた並びの残りは、まとまりにしない
    while (j < n && avoid(j)) j++
    i = j + 1
  }
  if (plain < text.length) out.push({ text: text.slice(plain), keep: false })
  return out
}

/**
 * 外へのリンクの印（↗）と1つにする、リンクの字の終わりのまとまりの頭の位置: 終わりの見える1字。終わりが行の頭に来ない字の並び（「」」
 * 「）」など。KEEP_RUN_MAX まで）なら、その並びと前の1字（前が空白なら、その前の1字も。前の字の種類は問わない。終わりの閉じ括弧は印が
 * 後ろに続くので、行の終わりで詰める働きとぶつからない）。並びが上限より長い時は終わりの1字だけ。空の文は 0
 */
export function tailStart(text: string): number {
  const { starts, n, g, avoid } = graphemesOf(text)
  if (n === 0) return 0
  let j = n - 1
  while (j > 0 && n - 1 - j < KEEP_RUN_MAX && avoid(j)) j--
  if (j === n - 1) return starts[j]
  // 並びが上限より長い（上限の分を戻っても、まだ行の頭に来ない字）
  if (n - 1 - j >= KEEP_RUN_MAX && avoid(j)) return starts[n - 1]
  if (isSpace(g(j)) && j > 0 && !isSpace(g(j - 1))) j--
  return starts[j]
}
