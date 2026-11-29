// CI のビルドの確かめ（.github/workflows/ci.yml の「ビルドにテスト用の入口と作り物の版が無いことの確かめ」。docs/SPEC.md の 16.3・14.7）が、
// アプリのコードが読む作り物（src/test/fixtures の物）を見逃さないか。公開するビルドに漏れた時は、分けた部品のファイル
// （{ファイルの名前}-{指紋}.js）ができ、中に作り物の社の名前などが残る（関数の名前は縮めると消える）。段階2で、開発用フックの鍵 markSeen を
// 足した（openTopic は本物の部品の名前でもあるので、式に入れない）。言葉の版で、作り物の信号・辞典・記事の社・作り手の会社と製品の名前を
// 足した（探すリンクのホスト news.yahoo.co.jp・news.google.com はアプリのコードにあってよい物なので、式に入れない。作り直しの設計の 2.5）。
// 作り物の名前は一覧（社・読んだ所・作り手の会社と製品）から回すので、一覧に足して式に足し忘れると落ちる。アプリのビルドに入る本物の
// 出どころの名前・ホストと探すリンクのサイトの名前・URL には当たらない事も見る（式を広げすぎて本物のビルドで CI が落ちるのを防ぐ）
import { describe, expect, it } from 'vitest'
import { DEFAULT_OUTLET_LIST } from '../domain/outlets'
import { SEARCH_SITES, searchLinks } from '../domain/searchLinks'
import { FAKE_VIA } from './fixtures/fakeEditions'
import {
  FAKE_CREDIT_OUTLETS,
  FAKE_MAKER,
  FAKE_MAKER_PRODUCT,
  FAKE_MAKERS,
  FAKE_OUTLET_LIST,
  FAKE_OUTLET_NAMES,
} from './fixtures/fakeOutlets'

// node:fs の型はアプリの tsconfig に無いので、名前を変数にして読み込み、使う関数の形だけを書く（src/styles.test.ts と同じ）
const NODE_FS = 'node:fs'
const { readFileSync, readdirSync } = (await import(/* @vite-ignore */ NODE_FS)) as {
  readFileSync: (path: string, encoding: 'utf8') => string
  readdirSync: (path: string, options: { recursive: true }) => string[]
}
/** src/ の場所（import.meta.url のファイルの場所から作る） */
const SRC_DIR = decodeURIComponent(new URL(import.meta.url).pathname).replace(/test\/[^/]*$/, '')
const ci = readFileSync(`${SRC_DIR}../.github/workflows/ci.yml`, 'utf8')
const pattern = /grep -rqE '([^']+)' dist\//.exec(ci)?.[1]
const grep = new RegExp(pattern ?? '(?!)')

/** アプリのコード（src の下の、テストでも src/test でもない物）が値として読む作り物（import type の行は、ビルドで消えるので除く） */
const loadedFixtures = [
  ...new Set(
    readdirSync(SRC_DIR, { recursive: true })
      .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f) && !f.startsWith('test/'))
      .flatMap((f) =>
        readFileSync(`${SRC_DIR}${f}`, 'utf8')
          .split('\n')
          .filter((line) => !/^\s*import\s+type\b/.test(line))
          .flatMap((line) => [...line.matchAll(/'(?:\.\.?\/)+test\/fixtures\/([\w-]+)'/g)].map((m) => m[1])),
      ),
  ),
].sort()

describe('CI のビルドの確かめ（ci.yml の grep）', () => {
  it('grep の式を ci.yml から読める', () => {
    expect(pattern).toBeTruthy()
  })

  it('アプリのコードが読む作り物は、分けた部品のファイルの名前で当たる', () => {
    expect(loadedFixtures).toEqual(['fakeEditions', 'fakeOutlets'])
    for (const name of loadedFixtures) expect([name, grep.test(`assets/${name}-DduJ0qO1.js`)]).toEqual([name, true])
  })

  it('作り物の社の名前（作り物の社の一覧・読んだ所・記事の社・作り手の会社と製品）で当たる', () => {
    // 作り手の一覧の AI の語（aiWords の「対話AI」）は一般の語なので入れない
    const makers = [...FAKE_MAKERS.companies, ...(FAKE_MAKERS.products ?? [])]
    expect(makers).toEqual(expect.arrayContaining([FAKE_MAKER, FAKE_MAKER_PRODUCT]))
    const vias = FAKE_OUTLET_LIST.vias.map((v) => v.name)
    expect(vias).toContain(FAKE_VIA)
    for (const name of [...FAKE_OUTLET_NAMES, ...vias, ...makers]) expect([name, grep.test(`"${name}"`)]).toEqual([name, true])
    // 言葉の版で足した作り物の信号・辞典の社（一覧にあるので FAKE_OUTLET_NAMES にも入っている）
    for (const name of [FAKE_CREDIT_OUTLETS.trends, FAKE_CREDIT_OUTLETS.ccBySa, FAKE_CREDIT_OUTLETS.cc0])
      expect([name, FAKE_OUTLET_NAMES.includes(name), grep.test(name)]).toEqual([name, true, true])
  })

  it('開発用フックの鍵（既読・見た版・知ってる・入口）で当たる（段階2で markSeen を足した）', () => {
    for (const s of ['__ts', 'markRead:', 'markSeen:', '{know:', ',know:', 'fakeSignIn', 'putFakeEditions'])
      expect([s, grep.test(s)]).toEqual([s, true])
  })

  it('ふつうのコードの言葉には当たらない（example.com は firebase の部品にもある。openTopic は詳細を開く本物の部品の名前。探すリンクのホスト）', () => {
    for (const s of [
      'https://example.com/',
      'outlets',
      'setTopicOutlets',
      'unknown',
      'openTopic',
      'onPressKnown',
      'https://news.yahoo.co.jp/search?p=',
      'https://news.google.com/search?q=',
      'trends',
    ])
      expect([s, grep.test(s)]).toEqual([s, false])
  })

  it('アプリのビルドに入る本物の出どころの名前・別の名前・ホストと、探すリンクのサイトの名前・リンクの文字・URL には当たらない', () => {
    const real = [...DEFAULT_OUTLET_LIST.outlets, ...DEFAULT_OUTLET_LIST.vias].flatMap((e) => [
      e.name,
      ...(e.aliases ?? []),
      ...e.hosts,
    ])
    expect(real.length).toBeGreaterThan(0)
    const search = [
      ...SEARCH_SITES.flatMap((s) => [s.site, s.urlOf('x')]),
      ...searchLinks('〇〇指数').flatMap((l) => [l.label, l.url]),
    ]
    expect(search.length).toBeGreaterThan(0)
    for (const s of [...real, ...search]) expect([s, grep.test(s)]).toEqual([s, false])
  })
})
