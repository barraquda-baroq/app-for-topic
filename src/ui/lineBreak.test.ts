// 折り返しの所の部品（src/ui/lineBreak.ts。W3e）: 見える1字（書記素）の境・終わりの1字・行の頭に来ない字・折り返さないまとまりの切れ・
// 外へのリンクの印と1つにする終わりのまとまり。字は足さない・替えない（切れをつなぐと元の文）。例の語は作り物か一般の語だけ
import { describe, expect, it } from 'vitest'
import {
  graphemeEdge,
  graphemeStarts,
  KEEP_RUN_MAX,
  keepPieces,
  lastGrapheme,
  lastGraphemeStart,
  LINE_HEAD_AVOID,
  tailStart,
} from './lineBreak'

/** 家族の絵文字（男・女・女の子を ZWJ でつないだ1字） */
const FAMILY = '\u{1F468}\u200d\u{1F469}\u200d\u{1F467}'
/** か＋結合の濁点（U+3099） */
const KA_DAKUTEN = 'か\u3099'
/** 葛＋異体字セレクタ（IVS。U+E0100） */
const KUZU_IVS = '葛\u{E0100}'
/** 親指＋肌の色 */
const THUMB_TONE = '\u{1F44D}\u{1F3FD}'
/** 数字の囲み（1・VS16・囲みの結合文字） */
const KEYCAP = '1\ufe0f\u20e3'
/** 地域の印の字の対2つ（国旗2つ） */
const FLAGS = '\u{1F1E6}\u{1F1E8}\u{1F1E6}\u{1F1E9}'
/** サロゲートの対の漢字（𠮷） */
const ASTRAL = '\u{20BB7}'

/** 比べるための、Intl.Segmenter の書記素の切れ（テストの側だけで使う。アプリは字の種類で見る） */
const segments = (text: string): string[] =>
  [...new Intl.Segmenter('ja', { granularity: 'grapheme' }).segment(text)].map((s) => s.segment)

describe('見える1字（書記素）の境と終わりの1字', () => {
  it.each([
    ['ひらがな', 'ことば', 'ば'],
    ['漢字', '言葉', '葉'],
    ['「」で終わる', '〇〇通信「題」', '」'],
    ['絵文字の ZWJ の並び', `家族${FAMILY}`, FAMILY],
    ['か＋結合の濁点', `ひら${KA_DAKUTEN}`, KA_DAKUTEN],
    ['葛＋異体字セレクタ', `${KUZU_IVS}`, KUZU_IVS],
    ['葛＋異体字セレクタ（前に字）', `〇〇${KUZU_IVS}`, KUZU_IVS],
    ['空の字', '', ''],
    ['1字だけ', 'あ', 'あ'],
    ['肌の色', `いいね${THUMB_TONE}`, THUMB_TONE],
    ['数字の囲み', `番号${KEYCAP}`, KEYCAP],
    ['国旗2つ（終わりの1つ）', FLAGS, '\u{1F1E6}\u{1F1E9}'],
    ['サロゲートの対', `〇〇${ASTRAL}`, ASTRAL],
    ['英字', 'Yahoo!ニュースで探す', 'す'],
    ['半角の閉じ括弧', 'abc)', ')'],
  ])('%s: %s → %s', (_, text, want) => {
    expect(lastGrapheme(text)).toBe(want)
    expect(lastGraphemeStart(text)).toBe(text.length - want.length)
    // Intl.Segmenter の終わりの1字と同じ
    expect(want).toBe(segments(text).at(-1) ?? '')
  })

  it('書記素ごとの頭の位置は、Intl.Segmenter の切れと同じ（この部品が見る字の並び）', () => {
    for (const text of [
      `出典：〇〇データ「題」（https://example.com/a）${FAMILY}`,
      `${KA_DAKUTEN}${KUZU_IVS}${THUMB_TONE}${KEYCAP}${FLAGS}${ASTRAL}`,
      `\u{1F1E6}${FLAGS}`,
      'Topic Studio（AI による解説）',
    ]) {
      const starts = graphemeStarts(text)
      const want = segments(text)
      expect(starts.map((s, i) => text.slice(s, starts[i + 1] ?? text.length))).toEqual(want)
    }
  })

  it('文の頭と終わりは境。サロゲートの対の間・ZWJ の後・結合文字の前は境でない', () => {
    expect(graphemeEdge('あい', 0)).toBe(true)
    expect(graphemeEdge('あい', 2)).toBe(true)
    expect(graphemeEdge('あい', 1)).toBe(true)
    expect(graphemeEdge(ASTRAL, 1)).toBe(false)
    expect(graphemeEdge(FAMILY, 2)).toBe(false) // ZWJ の前（ZWJ は前にくっつく）
    expect(graphemeEdge(FAMILY, 3)).toBe(false) // ZWJ の後
    expect(graphemeEdge(KA_DAKUTEN, 1)).toBe(false)
    expect(graphemeEdge(KUZU_IVS, 1)).toBe(false)
    // 国旗の対の間は境でない。対と対の間は境
    expect(graphemeEdge(FLAGS, 2)).toBe(false)
    expect(graphemeEdge(FLAGS, 4)).toBe(true)
    expect(graphemeEdge(FLAGS, 6)).toBe(false)
  })

  it('壊れた字（ひとりのサロゲート）でも落ちない', () => {
    expect(lastGrapheme('あ\ud842')).toBe('\ud842')
    expect(lastGrapheme('\udfb7')).toBe('\udfb7')
    expect(graphemeStarts('\ud842あ')).toEqual([0, 1])
  })
})

describe('行の頭に来ない字', () => {
  it('閉じ括弧（全角・半角）・句読点・区切りの記号', () => {
    for (const c of [
      '）',
      '」',
      '』',
      '】',
      '〕',
      '〉',
      '》',
      '］',
      '｝',
      ')',
      ']',
      '}',
      '、',
      '。',
      '，',
      '．',
      ',',
      '.',
      '・',
      '：',
      '；',
      ':',
      ';',
      '！',
      '？',
      '!',
      '?',
      '々',
    ])
      expect(LINE_HEAD_AVOID.test(c), c).toBe(true)
  })

  it('開き括弧・かな・漢字・英数字・斜線は入らない', () => {
    for (const c of ['（', '「', '『', '(', '[', 'あ', 'ア', '字', 'A', '1', '/', '-', ' ', ''])
      expect(LINE_HEAD_AVOID.test(c), c).toBe(false)
  })
})

describe('折り返さないまとまりの切れ（出典の表示の文）', () => {
  const join = (text: string) =>
    keepPieces(text)
      .map((p) => p.text)
      .join('')

  it('切れをつなぐと元の文（字を足さない・替えない）', () => {
    for (const text of [
      '',
      'あ',
      '）',
      '出典：〇〇データ「題」（https://example.com/a/b）、CC0（https://example.com/l/）',
      `題${FAMILY}」、${KA_DAKUTEN}）${KUZU_IVS}。`,
      'あ' + '、'.repeat(12),
      'a' + '、'.repeat(12) + 'b。',
      'Cafe\u0301）',
      'foo ) bar',
    ])
      expect(join(text)).toBe(text)
  })

  it('英数字・記号の後ろの閉じ括弧・句読点の並びを、その前の1字と1つのまとまりにする（漢字・かなの後ろは、ふつうの禁則に任せる）', () => {
    const text = '出典：〇〇データ「題」（https://example.com/a/b）、CC0（https://example.com/l/）'
    const keeps = keepPieces(text)
      .filter((p) => p.keep)
      .map((p) => p.text)
    expect(keeps).toEqual(['s:', 'e.', 'b）、', 's:', 'e.', '/）'])
    // 行の頭に来ない字のうち、前が漢字・かな・全角の約物でない物は、どれもまとまりの中（前の1字と一緒）
    let at = 0
    for (const p of keepPieces(text)) {
      for (let k = 0; k < p.text.length; k++) {
        const c = p.text[k]
        const prev = text[at + k - 1] ?? ''
        if (
          LINE_HEAD_AVOID.test(c) &&
          !/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\u3000-\u303f\uff01-\uff60]/u.test(prev)
        )
          expect(p.keep && k > 0, `${prev}${c}`).toBe(true)
      }
      at += p.text.length
    }
  })

  it('漢字・かな・全角の字の後ろはまとまりにしない（行の終わりの閉じ括弧を詰めて入れる働きを止めない）', () => {
    for (const text of ['…取り組み」', '著者）', '出典：', 'ことば、。', '全角ＡＢＣ）', '한국어）'])
      expect(keepPieces(text), text).toEqual([{ text, keep: false }])
  })

  it('前の1字は書記素で取る（結合文字・異体字セレクタ・ZWJ の並びを割らない）', () => {
    expect(keepPieces(`題${FAMILY}」`)).toEqual([
      { text: '題', keep: false },
      { text: `${FAMILY}」`, keep: true },
    ])
    // e＋結合のアクサン・数字の囲み・VS16 の付いた記号
    expect(keepPieces('Cafe\u0301）')).toEqual([
      { text: 'Caf', keep: false },
      { text: 'e\u0301）', keep: true },
    ])
    expect(keepPieces(`番号${KEYCAP}、`)).toEqual([
      { text: '番号', keep: false },
      { text: `${KEYCAP}、`, keep: true },
    ])
    expect(keepPieces('印\u2764\uFE0F」')).toEqual([
      { text: '印', keep: false },
      { text: '\u2764\uFE0F」', keep: true },
    ])
  })

  it('前が空白なら、その前の1字から（空白だけが行の頭に残らない）', () => {
    expect(keepPieces('foo ) bar')).toEqual([
      { text: 'fo', keep: false },
      { text: 'o )', keep: true },
      { text: ' bar', keep: false },
    ])
  })

  it(`並びは ${KEEP_RUN_MAX} 字まで（長い並びは、残りを折り返してよい。1つのまとまりが長いと横へはみ出すため）`, () => {
    const text = 'a' + '、'.repeat(12) + 'b。'
    expect(keepPieces(text)).toEqual([
      { text: 'a' + '、'.repeat(KEEP_RUN_MAX), keep: true },
      { text: '、'.repeat(12 - KEEP_RUN_MAX), keep: false },
      { text: 'b。', keep: true },
    ])
  })

  it('まとまりの要らない文は1切れ。文の頭の閉じ括弧は、後ろの並びと一緒にする（前が英数字の時）', () => {
    expect(keepPieces('ことば')).toEqual([{ text: 'ことば', keep: false }])
    expect(keepPieces('')).toEqual([])
    expect(keepPieces('）')).toEqual([{ text: '）', keep: false }])
    expect(keepPieces(')]a')).toEqual([
      { text: ')]', keep: true },
      { text: 'a', keep: false },
    ])
    expect(keepPieces('）」あ')).toEqual([{ text: '）」あ', keep: false }])
  })
})

describe('外へのリンクの印と1つにする、終わりのまとまり', () => {
  it.each([
    ['ふつうの終わり', 'Yahoo!ニュースで探す', 'す'],
    ['「」で終わる（前の1字から）', '〇〇通信「題」', '題」'],
    ['）で終わる', '発表のページ（〇〇省）', '省）'],
    ['閉じ括弧の並び', '△△「〇〇「題」」', '題」」'],
    ['絵文字の ZWJ の並び', `家族${FAMILY}`, FAMILY],
    ['絵文字の後の「」」', `題${FAMILY}」`, `${FAMILY}」`],
    ['か＋結合の濁点', `ひら${KA_DAKUTEN}`, KA_DAKUTEN],
    ['葛＋異体字セレクタ', `〇〇${KUZU_IVS}`, KUZU_IVS],
    ['空の字', '', ''],
    ['1字だけ', 'あ', 'あ'],
    ['閉じ括弧1字だけ', '」', '」'],
  ])('%s: %s → %s', (_, text, want) => {
    expect(text.slice(tailStart(text))).toBe(want)
  })

  it('閉じ括弧の並びが上限より長い時は、終わりの1字だけ', () => {
    const text = '題' + '」'.repeat(KEEP_RUN_MAX + 2)
    expect(text.slice(tailStart(text))).toBe('」')
  })
})
