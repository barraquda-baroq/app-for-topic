// @vitest-environment node
// 言葉の版の見本の案（scripts/sample-variants.mjs → e2e/samples/variants.json）: 今の src/styles.css が字の読みやすさの決まりを満たし、
// 形の案が今の画面の testid・クラス・見本だけの印を指し、地・字・線に確かめてある変数だけを使い、問いの題と案の字が docs/WORDS-LOOKS.md と
// 合い、variants.json を作り直し忘れていないこと（作り直しの設計の 3.8・9.2 の W3d。段階2の scripts/sample-variants.test.mjs から）
import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { FIXED_TEXTS } from '../src/domain/fixedTexts.ts'
import { contrast } from './lib/color.mjs'
import { parseLooksDoc } from './sample-sheet.mjs'
import {
  ANSWERS,
  ASKED_SHAPE_CSS,
  COMBINABLE,
  FRAME_LINES,
  GROUNDS,
  INTEREST_MARK_TEXT,
  QUESTIONS,
  SHAPE_CSS,
  TEXTS,
  THEMES,
  buildVariants,
  checkTheme,
  emitCss,
  emitSpec,
  hexOf,
  parsePick,
  readThemes,
  sameVariants,
  variantsJson,
  withTokens,
} from './sample-variants.mjs'

const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8')
const themes = readThemes(css)
const variants = buildVariants(css)
const variantsFile = readFileSync(new URL('../e2e/samples/variants.json', import.meta.url), 'utf8')
const looks = readFileSync(new URL('../docs/WORDS-LOOKS.md', import.meta.url), 'utf8')
const { questions: docQuestions } = parseLooksDoc(looks)
const shotsSource = readFileSync(new URL('../e2e/samples/shots.ts', import.meta.url), 'utf8')

/** src/ の下の CSS（画面ごとの CSS も。形の案が使うクラスを探す） */
const SRC = new URL('../src/', import.meta.url)
const srcFiles = readdirSync(SRC, { recursive: true }).map(String)
const srcCss = srcFiles
  .filter((f) => f.endsWith('.css'))
  .map((f) => readFileSync(new URL(f, SRC), 'utf8'))
  .join('\n')
/** 部品の JSX（className に書いたクラスを探す。CSS の規則の無いクラスもある） */
const srcTsx = srcFiles
  .filter((f) => f.endsWith('.tsx') && !f.endsWith('.test.tsx'))
  .map((f) => readFileSync(new URL(f, SRC), 'utf8'))
  .join('\n')
/** 画面の testid（src/features/top/testIds.ts の値と、部品に直に書いた data-testid="…"） */
const testIdValues = new Set([
  ...[...readFileSync(new URL('../src/features/top/testIds.ts', import.meta.url), 'utf8').matchAll(/:\s*'([a-z-]+)'/g)].map(
    (m) => m[1],
  ),
  ...srcFiles
    .filter((f) => f.endsWith('.tsx') && !f.endsWith('.test.tsx'))
    .flatMap((f) => [...readFileSync(new URL(f, SRC), 'utf8').matchAll(/data-testid="([a-z-]+)"/g)].map((m) => m[1])),
])
/** 見本だけの印（e2e/samples/shots.ts の SAMPLE_ATTRS） */
const sampleAttrs = (/SAMPLE_ATTRS = \[([^\]]+)\]/.exec(shotsSource)?.[1] ?? '').match(/data-sample-[a-z-]+/g) ?? []

describe('src/styles.css を読む', () => {
  it('3つの外観の変数を読み、var() をたどって色にする（別名の --read-text は --text-muted の色）', () => {
    for (const t of THEMES) expect(hexOf(themes[t], '--read-text')).toBe(hexOf(themes[t], '--text-muted'))
    expect(hexOf(themes.dark, '--bg')).toBe('#101113')
  })

  it('今の値は、どの外観も決まりを満たす（字は5つの地で 4.5:1。条件で地を減らさない）', () => {
    for (const t of THEMES) expect(checkTheme(t, themes[t]), t).toEqual([])
    expect(GROUNDS).toEqual(['--bg', '--surface', '--surface-2', '--surface-3', '--accent-soft'])
    for (const t of THEMES)
      for (const fg of TEXTS)
        for (const bg of GROUNDS)
          expect(contrast(hexOf(themes[t], fg), hexOf(themes[t], bg)), `${t} ${fg}/${bg}`).toBeGreaterThanOrEqual(4.5)
  })

  it('決まりを割る値を見つける（字の 4.5:1・差し色のグレー・線の 3:1）', () => {
    expect(checkTheme('white', withTokens(themes.white, { '--text-muted': '#9a9a96' })).join('\n')).toMatch(
      /--text-muted \/ --bg/,
    )
    expect(checkTheme('dark', withTokens(themes.dark, { '--accent': '#9fb4e6' })).join('\n')).toMatch(/--accent の彩度/)
    expect(checkTheme('white', withTokens(themes.white, { '--term-line': '#c8c8c2' })).join('\n')).toMatch(/--term-line \/ --bg/)
  })
})

describe('問い（docs/WORDS-LOOKS.md と同じ番号・題・字）', () => {
  const byNumber = Object.fromEntries(docQuestions.map((q) => [q.number, q]))

  it('案を撮る問いは、文書の ■ にある番号で、題も同じ', () => {
    for (const [n, q] of Object.entries(QUESTIONS)) {
      expect(byNumber[n], `■${n}`).toBeTruthy()
      expect(q.title, `■${n}`).toBe(byNumber[n].title)
    }
    expect(Object.keys(QUESTIONS).map(Number)).toEqual([1, 2, 4, 5, 6, 7, 9, 10, 11, 13, 14, 15])
  })

  it('案の字は、文書の選ぶ物にある字（「今」= now は A で1つだけ。字は問いの中で重ならない）', () => {
    for (const [n, q] of Object.entries(QUESTIONS)) {
      expect(new Set(q.options.map((o) => o.letter)).size, `■${n}`).toBe(q.options.length)
      expect(
        q.options.filter((o) => o.id === 'now').map((o) => o.letter),
        `■${n}`,
      ).toEqual(['A'])
      const choice = byNumber[n].fields['選ぶ物']
      for (const o of q.options) expect(choice, `■${n} ${o.letter}`).toMatch(new RegExp(`(^|／)\\s*${o.letter} `))
    }
  })

  it('外観: 色の見え方が外観で違う問い（■5・■7）だけ3つ、ほかはホワイトだけ', () => {
    for (const [n, q] of Object.entries(QUESTIONS))
      expect(q.appearances, `■${n}`).toEqual([5, 7].includes(Number(n)) ? THEMES : ['white'])
  })

  it('一緒に選べる問いは、文書の選ぶ物に「一緒に選べます」と書いた問い', () => {
    const written = docQuestions.filter((q) => /一緒に選べます/.test(q.fields['選ぶ物'])).map((q) => q.number)
    expect(written).toEqual([...COMBINABLE])
  })
})

describe('形の案', () => {
  it('どの案にも作り方があり、variants.json の案と同じ（色の値は持たない）。使わない作り方は無い', () => {
    const ids = Object.values(QUESTIONS).flatMap((q) => q.options.filter((o) => o.id !== 'now').map((o) => o.id))
    expect(new Set(ids).size).toBe(ids.length)
    expect(Object.keys(SHAPE_CSS).sort()).toEqual([...ids].sort())
    for (const [id, source] of Object.entries(SHAPE_CSS)) {
      expect(variants.options[id].css).toBe(source)
      expect(variants.options[id].tokens).toEqual({})
    }
  })

  it('指す testid は今の画面の物、クラスは今の画面の CSS か部品の className にある物、見本だけの印は e2e/samples/shots.ts の SAMPLE_ATTRS（名前が替わったら、ここで分かる）', () => {
    expect(sampleAttrs).toEqual(['data-sample-trigger', 'data-sample-notice', 'data-sample-interest'])
    for (const [id, source] of Object.entries(SHAPE_CSS)) {
      for (const [, t] of source.matchAll(/data-testid='([a-z-]+)'/g)) expect([...testIdValues], `${id} の ${t}`).toContain(t)
      const selectors = source.replace(/\{[^}]*\}/g, '')
      for (const [, cls] of selectors.matchAll(/\.([a-z][\w-]*)/g))
        expect(
          new RegExp(`\\.${cls}(?![\\w-])`).test(srcCss) || new RegExp(`className=[^>]*[\\s"'\`{]${cls}(?![\\w-])`).test(srcTsx),
          `${id} の .${cls}`,
        ).toBe(true)
      for (const [, attr] of source.matchAll(/(data-sample-[a-z-]+)/g)) expect(sampleAttrs, `${id} の ${attr}`).toContain(attr)
    }
  })

  it('色は確かめてある変数だけ（地は5つの地、字は字の変数、線は枠の変数。16進の色・rgb() を書かない）', () => {
    for (const [id, source] of Object.entries(SHAPE_CSS)) {
      expect(source, id).not.toMatch(/#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/)
      for (const [, v] of source.matchAll(/background(?:-color)?:\s*var\((--[\w-]+)\)/g))
        expect(GROUNDS, `${id} の地 ${v}`).toContain(v)
      for (const [, v] of source.matchAll(/(?<![\w-])color:\s*var\((--[\w-]+)\)/g)) expect(TEXTS, `${id} の字 ${v}`).toContain(v)
      for (const [, v] of source.matchAll(/border(?:-(?:top|right|bottom|left))?(?:-color)?:\s*[^;]*var\((--[\w-]+)\)/g))
        expect(FRAME_LINES, `${id} の線 ${v}`).toContain(v)
    }
  })

  it('見本だけの印（data-sample-*）と案の CSS は、アプリ（src の TS・TSX・CSS）に入っていない', () => {
    const app = srcFiles.filter((f) => /\.(tsx?|css)$/.test(f)).map((f) => [f, readFileSync(new URL(f, SRC), 'utf8')])
    for (const [f, text] of app) expect(text, f).not.toContain('data-sample-')
    expect(srcCss).not.toContain(INTEREST_MARK_TEXT)
  })

  it('■7 の C は詳細の中の言葉の箱だけに効く（トップの「また話題に」の箱は同じ部品だが ■3 で決める）。■11 の B はつながる言葉の行の直の子だけを隠す（行の下に開いた言葉の箱の［知ってる］は残す）', () => {
    const selectorsOf = (source) =>
      source
        .replace(/\{[^}]*\}/g, '\n')
        .split(/[,\n]/)
        .map((x) => x.trim())
        .filter(Boolean)
    for (const sel of selectorsOf(SHAPE_CSS['note-no-search'])) expect(sel).toMatch(/^\[data-testid='word-detail'\] /)
    for (const sel of selectorsOf(SHAPE_CSS['known-head-only'])) expect(sel).toMatch(/^\[data-testid='word-related'\] > /)
  })

  it('■13 の C は、小見出しを隠すだけでなく、版の間の空きと2つ目からの版の頭の線も消す（1列に見える）', () => {
    expect(SHAPE_CSS['catch-up-one-list']).toMatch(/\.catch-up-list \{\s*gap: 0 !important;/)
    expect(SHAPE_CSS['catch-up-one-list']).toMatch(
      /\[data-testid='catch-up-edition'\] \+ \[data-testid='catch-up-edition'\] \.catch-up-rows \{\s*border-top: 0 !important;/,
    )
  })

  it('■5 の A（今）の「いま世界では」の AI の知識の文は、地の色がシート・パネルの地（--surface）と見て分かる差（1.1:1 以上）で、B（地を外す）と見分けられる', () => {
    const topicCss = readFileSync(new URL('features/topic/topic.css', SRC), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    const rule = /\.word-now-part\.is-ai\s*\{([^}]*)\}/.exec(topicCss)?.[1] ?? ''
    const ground = /background:\s*var\((--[\w-]+)\)/.exec(rule)?.[1]
    expect(GROUNDS).toContain(ground)
    for (const t of THEMES)
      expect(contrast(hexOf(themes[t], ground), hexOf(themes[t], '--surface')), t).toBeGreaterThanOrEqual(1.1)
    expect(SHAPE_CSS['fields-quiet']).toMatch(/\[data-testid='word-now-part'\]\[data-t='ai'\] \{\s*background: none !important;/)
  })

  it('■6 の B の短い印は見本だけの仮の言葉で、決まった文（利害の断り）とは別の文', () => {
    expect(SHAPE_CSS['interest-mark']).toContain(`content: '${INTEREST_MARK_TEXT}'`)
    expect(INTEREST_MARK_TEXT).not.toBe(FIXED_TEXTS.interestMaker)
    expect(INTEREST_MARK_TEXT).not.toBe(FIXED_TEXTS.interestAi)
    expect(INTEREST_MARK_TEXT).not.toMatch(/['\\]/)
  })
})

describe('e2e/samples/variants.json', () => {
  it('作り直し忘れが無い（node scripts/sample-variants.mjs の出力と同じ中身）', () => {
    expect(sameVariants(variantsFile, variantsJson(css))).toBe(true)
    expect(sameVariants(null, variantsJson(css))).toBe(false)
    expect(sameVariants('{', variantsJson(css))).toBe(false)
  })

  it('答えはまだ無いので、答えた問いの下に敷く形（asked）は空', () => {
    expect(ANSWERS).toEqual({})
    expect(ASKED_SHAPE_CSS).toBe('')
    expect(variants.asked).toEqual({ questions: [], tokens: {}, css: '' })
  })

  it('今の src/styles.css が決まりを割ると、書き出さずに止める', () => {
    const broken = css.replace('--accent-soft: #e8e8e5;', '--accent-soft: #c9c9c5;')
    expect(broken).not.toBe(css)
    expect(() => buildVariants(broken)).toThrow(/今の src\/styles\.css が決まりを満たしていません/)
  })

  it('node scripts/sample-variants.mjs --check が通る', () => {
    const out = execFileSync(process.execPath, [new URL('./sample-variants.mjs', import.meta.url).pathname, '--check'], {
      encoding: 'utf8',
    })
    expect(out).toContain('e2e/samples/variants.json は作り直した物と合っています')
  })
})

describe('--emit（選んだ案を書く形にする）', () => {
  const v = JSON.parse(variantsJson(css))

  it('差し込んだ CSS を、部品の CSS を直す手がかりとして出す', () => {
    const out = emitCss(v, 'fields-quiet')
    expect(out).toContain('/* ■5 B（fields-quiet）: 控えめに。')
    expect(out).toContain("[data-testid='word-field'][data-field='view']")
  })

  it('仕様書の行の形', () => {
    expect(emitSpec(v, 'sections-mixed,mark-by-dest')).toBe(
      '- ■1 B: 区切らずに順位の順（形の案。sections-mixed）\n- ■7 B: 行き先で印を分ける（形の案。mark-by-dest）\n',
    )
  })

  it('知らない案・同じ問いの案を2つ（一緒に選べる問いの外）は止める', () => {
    expect(() => parsePick(v, 'nothing')).toThrow(/知らない案/)
    expect(() => parsePick(v, 'fields-quiet,fields-strong')).toThrow(/■5 の案を2つ/)
    expect(parsePick(v, 'mark-by-dest,note-no-search')).toEqual(['mark-by-dest', 'note-no-search'])
  })
})
