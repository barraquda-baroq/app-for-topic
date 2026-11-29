// @vitest-environment node
// 言葉の版の見本のページ（scripts/sample-sheet.mjs）: 問いの文を docs/WORDS-LOOKS.md から読み、撮った絵を1枚も落とさずに並べ、字を HTML として
// 壊さないこと、見本の置き場（SAMPLES_OUT）を撮る側と同じ所にすること、送る先（claude.ai の Artifact）の決まりに合う形（短い題・外の
// script や書体を読まない・暗い外観の2つの書き方・body の地の色・左右 16px の余白・絵は相対の道）にすること（作り直しの設計の 3.8・
// 9.2 の W3d。段階2の scripts/sample-sheet.test.mjs から）。絵そのものはブラウザで撮るので、ここでは控え（parts）の形と、小さな作り物の
// JPEG だけを使う
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { DEFAULT_SAMPLES_OUT, REPO_ROOT, samplesOutDir, samplesPartsDir, samplesShotsDir } from './lib/samplesOut.mjs'
import {
  EXPECTED_FILE,
  GROUPS,
  LOOKS_DOC,
  QUESTION_SHOTS,
  SHEET_TITLE,
  SIZE_NAMES,
  baseName,
  buildSheet,
  escapeHtml,
  jpegSize,
  nowLetterOf,
  nowText,
  optionNamesOf,
  parseLooksDoc,
  unescapeMarkdown,
  writeSheet,
} from './sample-sheet.mjs'

const doc = readFileSync(new URL('../docs/WORDS-LOOKS.md', import.meta.url), 'utf8')
const APPEARANCES = ['white', 'dark', 'deep-dark']
const NOW = '2026-11-15T14:10:00+09:00'
const LATE = '2026-11-15T20:40:00+09:00'

function shot(order, id, size, title, part = null, now = NOW) {
  return APPEARANCES.map((appearance) => ({
    file: `shots/${id}-${size}${part ? `-${part}` : ''}-${appearance}.jpg`,
    kind: 'shot',
    order,
    id,
    size,
    part,
    title,
    appearance,
    now,
  }))
}

function crop(order, question, id, title, options, appearances = APPEARANCES) {
  const out = []
  for (const appearance of appearances) {
    for (const [letter, option, label] of options) {
      out.push({
        file: `shots/q${question}-${id}-${letter}-${appearance}.jpg`,
        kind: 'crop',
        order,
        question,
        id,
        title,
        letter,
        option,
        label,
        appearance,
        now: NOW,
      })
    }
  }
  return out
}

const FIELDS = [
  ['A', 'now', '今'],
  ['B', 'fields-quiet', '控えめに'],
  ['C', 'fields-strong', 'はっきりと'],
]

const parts = [
  ...shot(0, 'top', 'L', 'トップ（11/15 12:00版の5語）'),
  ...shot(2, 'top', 'S', 'トップ（11/15 12:00版の5語）'),
  ...shot(3, 'top', 'XS', 'トップ（11/15 12:00版の5語）'),
  ...shot(12, 'detail-trend', 'S', '詳細（1位）いま世界では', 'now'),
  ...shot(40, 'status-failed', 'S', '「20:00版は作れませんでした（使用量の上限）」', null, LATE),
  ...shot(60, 'brand-new', 'S', '一覧に足し忘れた画面'),
  ...crop(0, 1, 'sections', 'トップの区切り（スマホ）', FIELDS.slice(0, 2), ['white']),
  ...crop(4, 5, 'now', 'いま世界では（1位）', FIELDS),
]
const sizes = Object.fromEntries(parts.map((p) => [p.file, { width: 1000, height: 400 }]))

describe('問いの文（docs/WORDS-LOOKS.md）', () => {
  const { questions, notes } = parseLooksDoc(doc)

  it('■1〜■15 を順に読み、どの問いにも「見る所」「選ぶ物」「今の決め方」「答えが来るまで」がある', () => {
    expect(questions.map((q) => q.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15])
    for (const q of questions) expect(q.order, `■${q.number}`).toEqual(['見る所', '選ぶ物', '今の決め方', '答えが来るまで'])
  })

  it('どの問いも選ぶ物が2つ以上あり、今の決め方がその中の1つ（A〜Z の字で読む。括弧の中は名前に入れない）', () => {
    for (const q of questions) {
      const names = optionNamesOf(q.fields['選ぶ物'])
      const letter = nowLetterOf(q.fields['今の決め方'])
      expect(Object.keys(names).length, `■${q.number}`).toBeGreaterThanOrEqual(2)
      expect(names[letter], `■${q.number} の今の決め方 ${letter}`).toBeTruthy()
    }
    const byNumber = Object.fromEntries(questions.map((q) => [q.number, q]))
    expect(optionNamesOf(byNumber[5].fields['選ぶ物'])).toEqual({ A: '今', B: '控えめに', C: 'はっきりと' })
    expect(optionNamesOf(byNumber[3].fields['選ぶ物'])).toEqual({
      A: '今',
      B: '設計どおり',
      C: '押さなくても、一言の説明を行に出す',
    })
  })

  it('作者に見てもらう物（設計 3.8 と決め事の ■）を、どこかの問いに書いてある', () => {
    const all = questions
      .map((q) => `${q.title}\n${Object.values(q.fields).join('\n')}\n${Object.values(q.items).flat().join('\n')}`)
      .join('\n')
    for (const word of [
      '既読 n件',
      'この版の選び方',
      'そのほかの言葉',
      '〇〇省の発表から',
      '前にも',
      '押すまで見えません',
      '左の空きの真ん中へ寄せ',
      '破線の枠',
      '枠なしで',
      '同じ点線',
      '候補に入っています',
      '← 〇〇へ戻る',
      '前の言葉から',
      '急上昇の一覧',
      '発表のページ',
      '件を資料と照らし',
      // 説明の裏付けの、ライセンスのある資料の出典の3つの書き方（決め事の「W1b・W1c の点検から」）
      'CC BY 3.0（…）を元に、Topic Studio（AI による解説）が事実を確かめて書きました',
      'CC BY-SA 4.0（…）」。「を元に…書きました」とは書きません',
      'CC0（…）',
      '時点',
      '次から届けません',
      'ことば（読み）（2026年11月時点）',
      'ことば — 一言で',
      '訂正あり',
      'ほか n語',
      '360px',
      'コネクタの説明のページ',
    ])
      expect(all, word).toContain(word)
  })

  it('作者に見せる文（問い・直す所・お知らせ）は、撮る物の id（開発の名前）で絵を指さない（見本のページに出るのは絵の題だけ）', () => {
    const texts = [
      ...questions.flatMap((q) => [q.title, ...Object.values(q.fields), ...Object.values(q.items).flat()]),
      ...notes.howTo,
      ...notes.fixes,
      ...notes.notices,
    ]
    const ids = [...new Set(GROUPS.flatMap((g) => g.ids))]
    for (const t of texts) {
      expect(t).not.toMatch(/(?<![\w.])[a-z]+(?:-[a-zA-Z]+)+(?![\w])/)
      for (const id of ids) expect(t, id).not.toMatch(new RegExp(`(?<![\\w./])${id}(?![\\w-])`))
    }
  })

  it('見出しの下の箇条を、その見出しの items に読む', () => {
    const byNumber = Object.fromEntries(questions.map((q) => [q.number, q]))
    expect(byNumber[5].items['見る所']).toHaveLength(3)
    expect(byNumber[12].items['見る所'][0]).toContain('ことば（読み）（2026年11月時点）')
  })

  it('答え方とお知らせを読む。お知らせには書体と、段階2の答えのまま替えていない所と、知らせの本文の事を書いてある', () => {
    expect(notes.howTo.join('')).toContain('「このまま」か A・B・C')
    expect(notes.howTo.join('')).toContain('絵なし')
    const notices = notes.notices.join('\n')
    for (const word of [
      'Noto Sans CJK JP',
      'ヒラギノ',
      '段階2で答えをもらい',
      '知らせの本文',
      '記録しません',
      '作り物',
      // 今の画面と合う事: 外へのリンクの ↗ はアプリの中の絵で、付けないのはサイトのアイコン。記録するのは見た版も
      '↗',
      'ファビコン',
      '記録するのは、見た版・詳細を開いた言葉の既読・押した［知ってる］だけ',
      'FAKE_',
    ])
      expect(notices, word).toContain(word)
    expect(notices).not.toContain('アイコンも付けません')
  })

  it('今の決め方の字: 「A（…）。」「A。」を読み、字で始まらない文は読まない', () => {
    expect(nowLetterOf('A（点線）。')).toBe('A')
    expect(nowLetterOf('A。')).toBe('A')
    expect(nowLetterOf('D（聞き直し）')).toBe('D')
    expect(nowLetterOf('今の色のまま')).toBeNull()
    expect(nowLetterOf('AI の文')).toBeNull()
  })
})

describe('見本のページ', () => {
  const { page, index } = buildSheet({ parts, sizes, doc })

  it('撮った絵をすべて、同じフォルダーの相対の道（shots/…）で少なくとも1回は並べる（一覧に無い画面も「そのほか」に出す）', () => {
    for (const p of parts) expect(page, p.file).toContain(`src="${p.file}"`)
    expect(page).toContain('<h3 class="group-title">そのほか</h3>')
    for (const [, src] of page.matchAll(/(?:src|data-src)="([^"]*)"/g)) expect(src).toMatch(/^shots\/[A-Za-z0-9-]+\.jpg$/)
  })

  it('■1〜■15 の節とお知らせがあり、問いの切り抜きは今の決め方の案に印が付く', () => {
    for (let n = 1; n <= 15; n++) expect(page).toContain(`id="q${n}"`)
    expect(page).toContain('id="notes"')
    const q5 = page.slice(page.indexOf('id="q5"'), page.indexOf('id="q6"'))
    expect(q5).toMatch(/<span class="letter">A<\/span><span class="opt-name">今<\/span><span class="now">今の決め方<\/span>/)
    expect(q5).not.toMatch(/<span class="letter">B<\/span><span class="opt-name">[^<]*<\/span><span class="now">/)
    expect(q5).toContain('shots/q5-now-C-deep-dark.jpg')
    const q1 = page.slice(page.indexOf('id="q1"'), page.indexOf('id="q2"'))
    expect(q1).toContain('shots/q1-sections-B-white.jpg')
    expect(q1).not.toContain('q1-sections-B-dark')
  })

  it('見出しの下の箇条を、HTML として壊さずに出す', () => {
    const q12 = page.slice(page.indexOf('id="q12"'), page.indexOf('id="q13"'))
    expect(q12).toContain('<li>頭の行「ことば（読み）（2026年11月時点）」・版・一言で・どういうもの？・訂正（ある時）</li>')
    expect(page).not.toMatch(/<li>[^<]*<(?!\/li>|b>|\/b>)/)
  })

  it('「今は …」は撮った時の時刻から作り、ほかの時刻で撮った絵にはその時刻を添える', () => {
    expect(page).toContain('今は <b>2026年11月15日（日）14:10</b> としています')
    expect(page).toContain('時刻を添えた絵は 20:40')
    const failed = page.slice(
      page.indexOf('shots/status-failed-S-white.jpg') - 600,
      page.indexOf('shots/status-failed-S-white.jpg'),
    )
    expect(failed).toContain('<span class="when">20:40</span>')
    expect(nowText('2026-11-14T08:05:00+09:00')).toEqual({ full: '2026年11月14日（土）08:05', time: '08:05' })
  })

  it('送る形は文書の頭を持たず、手元で開く形は持つ。題は短い名前で、外観の絞り込みは見る人のブラウザに覚える', () => {
    expect(page).not.toMatch(/<!doctype|<html|<head>|<body/i)
    expect(SHEET_TITLE).toBe('言葉の版の見本')
    expect(page.slice(0, 200)).toMatch(/^<title>言葉の版の見本<\/title>\n<meta name="claude:viewport-fit-sides" content="cover">/)
    expect(page).toContain("var KEY = 'ts-words-samples-show'")
    expect(page).toMatch(/try \{ var saved = localStorage\.getItem\(KEY\)/)
    expect(index).toMatch(/^<!doctype html>/)
    expect(index).toContain('<html lang="ja">')
  })

  it('文書の頭（<html lang="ja">）を送る先が付けるので、中身の外枠と拡大の枠に lang="ja" を付ける。書体の並びはアプリと同じ', () => {
    expect(page).toMatch(/<div class="page" id="page" lang="ja"/)
    expect(page).toMatch(/<div class="lb" id="lb" lang="ja"/)
    const appFont = /--font-gothic: ([^;]+);/.exec(readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8'))[1]
    const sheetFont = /--font: ([^;]+);/.exec(page)[1]
    const names = (list) => list.split(',').map((f) => f.trim().replace(/^['"]|['"]$/g, ''))
    expect(names(sheetFont)).toEqual(names(appFont))
  })

  it('頭に、何のための見本か（■1〜■15 の見た目を決める・段階2の答えは今のまま効く）を書く', () => {
    expect(page).toContain('見本を見て ■1〜■15 の見た目を決めてください。段階2の見本の答えは、今のまま効いています。')
  })

  it('送る先の決まり: 外の script・書体・CSS を読まない。色は :root の変数で、暗い外観は2つの書き方で替え、body に地の色。左右の余白は 16px 以上', () => {
    expect(page).not.toMatch(/<script[^>]*\ssrc=/)
    expect(page).not.toMatch(/<link\b/)
    expect(page).not.toMatch(/@import|url\(|https?:\/\/(?!example\.com)/)
    const style = /<style>([\s\S]*?)<\/style>/.exec(page)[1]
    const rootVars = (block) => [...block.matchAll(/--([\w-]+):/g)].map((m) => m[1])
    const root = /:root \{([^}]*)\}/.exec(style)[1]
    const darkMedia = /@media \(prefers-color-scheme: dark\) \{\s*:root:not\(\[data-theme="light"\]\) \{([^}]*)\}/.exec(style)[1]
    const darkAttr = /:root\[data-theme="dark"\] \{([^}]*)\}/.exec(style)[1]
    for (const block of [darkMedia, darkAttr]) {
      for (const v of rootVars(block)) expect(rootVars(root), v).toContain(v)
      expect(block).toContain('color-scheme: dark')
    }
    expect(rootVars(darkMedia)).toEqual(rootVars(darkAttr))
    expect(style).toMatch(/body \{[^}]*background: var\(--bg\)/)
    expect(style).toMatch(
      /\.page \{[^}]*padding-left: max\(16px, env\(safe-area-inset-left, 0px\)\); padding-right: max\(16px, env\(safe-area-inset-right, 0px\)\)/,
    )
    // 規則の中の色は変数だけ（16進の色・rgba() は :root と暗い外観の変数の所だけに書く）
    const outsideTokens = style
      .replace(/:root[^{]*\{[^}]*\}/g, '')
      .replace(/@media \(prefers-color-scheme: dark\) \{[^}]*\}\s*\}/g, '')
    expect(outsideTokens.match(/#[0-9a-fA-F]{3,8}\b|rgba?\(/g) ?? []).toEqual([])
  })

  it('絵の大きさは撮った大きさの半分（倍率 2 で撮っている）。大きさの名前は4つ', () => {
    expect(page).toContain(
      'src="shots/top-L-white.jpg" alt="トップ（11/15 12:00版の5語）・PC 1400×900・ホワイト" width="500" height="200"',
    )
    expect(page).toContain('狭いスマホ 360×780')
    expect(Object.keys(SIZE_NAMES)).toEqual(['L', 'M', 'S', 'XS'])
  })

  it('控えの名前から置き場と外観を外す', () => {
    expect(baseName({ file: 'shots/top-L-white.jpg', appearance: 'white' })).toBe('top-L')
    expect(baseName({ file: 'shots/q5-now-A-deep-dark.jpg', appearance: 'deep-dark' })).toBe('q5-now-A')
  })

  it('問いに添える画面の絵の名前は、画面の一覧の分け方にある画面の物。問いの番号は文書の ■ にある', () => {
    const ids = new Set(GROUPS.flatMap((g) => g.ids))
    const numbers = parseLooksDoc(doc).questions.map((q) => q.number)
    for (const [n, keys] of Object.entries(QUESTION_SHOTS)) {
      expect(numbers, `■${n}`).toContain(Number(n))
      for (const key of keys)
        expect(
          [...ids].some((id) => key.startsWith(`${id}-`)),
          `■${n} ${key}`,
        ).toBe(true)
    }
    // 絵の無い問い（■3・■8・■12）にも、画面の絵を添える
    for (const n of [3, 8, 12]) expect(QUESTION_SHOTS[n].length, `■${n}`).toBeGreaterThan(0)
  })
})

describe('見本の置き場（SAMPLES_OUT）', () => {
  const made = []
  afterEach(() => {
    for (const d of made.splice(0)) rmSync(d, { recursive: true, force: true })
  })

  it('渡さないと e2e/artifacts/samples（撮る e2e/samples/samples.spec.ts と同じ値）、渡すとそこ（相対はリポジトリの根から）。絵は shots/、控えは parts/', () => {
    expect(DEFAULT_SAMPLES_OUT).toBe('e2e/artifacts/samples')
    expect(samplesOutDir({})).toBe(path.join(REPO_ROOT, 'e2e', 'artifacts', 'samples'))
    expect(samplesOutDir({ SAMPLES_OUT: '  ' })).toBe(path.join(REPO_ROOT, 'e2e', 'artifacts', 'samples'))
    expect(samplesOutDir({ SAMPLES_OUT: '/tmp/somewhere' })).toBe('/tmp/somewhere')
    expect(samplesOutDir({ SAMPLES_OUT: 'e2e/artifacts/try' })).toBe(path.join(REPO_ROOT, 'e2e', 'artifacts', 'try'))
    // リポジトリの中で .gitignore の e2e/artifacts の外を指すと止める（絵をリポジトリに入れないため）
    expect(() => samplesOutDir({ SAMPLES_OUT: 'out/try' })).toThrow(/e2e\/artifacts の外/)
    expect(() => samplesOutDir({ SAMPLES_OUT: '.' })).toThrow(/e2e\/artifacts の外/)
    expect(() => samplesOutDir({ SAMPLES_OUT: path.join(REPO_ROOT, 'docs') })).toThrow(/e2e\/artifacts の外/)
    expect(() => samplesOutDir({ SAMPLES_OUT: 'e2e/artifacts/../samples' })).toThrow(/e2e\/artifacts の外/)
    expect(samplesPartsDir({ SAMPLES_OUT: '/tmp/somewhere' })).toBe('/tmp/somewhere/parts')
    expect(samplesShotsDir({ SAMPLES_OUT: '/tmp/somewhere' })).toBe('/tmp/somewhere/shots')
    // 撮る側も同じ関数で置き場を決め、控えの道を shots/ にする
    const spec = readFileSync(new URL('../e2e/samples/samples.spec.ts', import.meta.url), 'utf8')
    expect(spec).toContain("import { samplesOutDir, samplesPartsDir, samplesShotsDir } from '../../scripts/lib/samplesOut.mjs'")
    expect(spec).toContain('const SHOTS_DIR = samplesShotsDir()')
    expect(spec).toContain('file: `shots/${name}.jpg`')
    // 撮る側は、撮る絵の名前のすべてを置き場の expected.json に書く
    expect(spec).toContain('`${samplesOutDir()}/expected.json`')
    expect(EXPECTED_FILE).toBe('expected.json')
    expect(LOOKS_DOC).toBe('docs/WORDS-LOOKS.md')
  })

  it('渡した置き場の絵と控えを読み、そこに page.html と index.html を書く', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'ts-samples-'))
    made.push(dir)
    mkdirSync(path.join(dir, 'parts'))
    mkdirSync(path.join(dir, 'shots'))
    // SOI, APP0（長さ 4）, SOF0（高さ 0x0100 = 256, 幅 0x0200 = 512）
    const jpeg = Buffer.from([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x01, 0x00, 0x02, 0x00, 0x03,
    ])
    for (const p of shot(0, 'top', 'S', 'トップ')) {
      writeFileSync(path.join(dir, p.file), jpeg)
      writeFileSync(path.join(dir, 'parts', path.basename(p.file).replace(/\.jpg$/, '.json')), JSON.stringify(p))
    }
    const docPath = path.join(dir, 'looks.md')
    writeFileSync(docPath, doc)
    expect(writeSheet(samplesOutDir({ SAMPLES_OUT: dir }), docPath)).toEqual({ count: 3, questions: 15, stale: [], missing: [] })
    const page = readFileSync(path.join(dir, 'page.html'), 'utf8')
    expect(page).toContain('src="shots/top-S-white.jpg" alt="トップ・スマホ 390×844・ホワイト" width="256" height="128"')
    expect(readFileSync(path.join(dir, 'index.html'), 'utf8')).toMatch(/^<!doctype html>/)
  })

  it('expected.json（1回の撮影で撮る絵の名前）があれば、それに無い前の控えは見本のページに出さず、無い絵の名前も返す', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'ts-samples-'))
    made.push(dir)
    mkdirSync(path.join(dir, 'parts'))
    mkdirSync(path.join(dir, 'shots'))
    const jpeg = Buffer.from([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x01, 0x00, 0x02, 0x00, 0x03,
    ])
    const all = [...shot(0, 'top', 'S', 'トップ'), ...crop(4, 5, 'now', 'いま世界では（1位）', FIELDS, ['white'])]
    for (const p of all) {
      writeFileSync(path.join(dir, p.file), jpeg)
      writeFileSync(path.join(dir, 'parts', path.basename(p.file).replace(/\.jpg$/, '.json')), JSON.stringify(p))
    }
    // 今の撮影では ■5 の B を撮らない（前に撮った q5-now-B-white が残っている）。top-S-deep-dark はまだ撮っていない
    const names = all.map((p) => path.basename(p.file, '.jpg')).filter((n) => n !== 'q5-now-B-white')
    writeFileSync(path.join(dir, EXPECTED_FILE), JSON.stringify({ names: [...names, 'top-S-sepia'] }))
    const docPath = path.join(dir, 'looks.md')
    writeFileSync(docPath, doc)
    const result = writeSheet(dir, docPath)
    expect(result).toEqual({ count: 5, questions: 15, stale: ['shots/q5-now-B-white.jpg'], missing: ['top-S-sepia'] })
    const page = readFileSync(path.join(dir, 'page.html'), 'utf8')
    expect(page).not.toContain('q5-now-B-white')
    expect(page).toContain('src="shots/q5-now-C-white.jpg"')
  })

  it('控えの無い置き場・撮った時の時刻の無い控え・shots/ の外の絵の控えは、撮り直すように言って止まる', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'ts-samples-'))
    made.push(dir)
    const docPath = path.join(REPO_ROOT, 'docs', 'WORDS-LOOKS.md')
    expect(() => writeSheet(dir, docPath)).toThrow(/撮ってください/)
    mkdirSync(path.join(dir, 'parts'))
    mkdirSync(path.join(dir, 'shots'))
    const [p] = shot(0, 'top', 'S', 'トップ')
    writeFileSync(path.join(dir, p.file), Buffer.alloc(4))
    writeFileSync(path.join(dir, 'parts', 'top.json'), JSON.stringify({ ...p, now: undefined }))
    expect(() => writeSheet(dir, docPath)).toThrow(/撮り直してください/)
    // 段階2の置き方（置き場の直下の絵）
    writeFileSync(path.join(dir, 'top-S-white.jpg'), Buffer.alloc(4))
    writeFileSync(path.join(dir, 'parts', 'top.json'), JSON.stringify({ ...p, file: 'top-S-white.jpg' }))
    expect(() => writeSheet(dir, docPath)).toThrow(/shots\/ の外/)
  })
})

describe('部品', () => {
  it('unescapeMarkdown は Markdown の逆斜線の打ち消しを外す（Prettier が FAKE_ を FAKE\\_ にするので、見本のページには打ち消しの無い字を出す）', () => {
    expect(unescapeMarkdown('名前の頭に FAKE\\_ の付いた物・\\*印\\*')).toBe('名前の頭に FAKE_ の付いた物・*印*')
    expect(unescapeMarkdown('C:\\\\path')).toBe('C:\\path')
    expect(doc).toContain('FAKE\\_')
    expect(parseLooksDoc(doc).notes.notices.join('\n')).not.toContain('FAKE\\_')
    expect(buildSheet({ parts, sizes, doc }).page).not.toContain('FAKE\\_')
  })

  it('escapeHtml は HTML の印になる字を置き換える', () => {
    expect(escapeHtml(`<a href="x">&</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;')
  })

  it('jpegSize は SOF0 の印から幅と高さを読む', () => {
    // SOI, APP0（長さ 4）, SOF0（高さ 0x0102 = 258, 幅 0x0304 = 772）
    const buf = Buffer.from([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x01, 0x02, 0x03, 0x04, 0x03,
    ])
    expect(jpegSize(buf)).toEqual({ width: 772, height: 258 })
  })
})
