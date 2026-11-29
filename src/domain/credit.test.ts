// 出典の表示（作り直しの設計の 2.5 の (4)・5.5。段階3の設計の 3.4。docs/SPEC.md の 5.10）: 8つの形ごとの文・題と URL と著者と読んだ日が
// 入る・著者の無い cc-by は著者の括弧ごと書かない・読んだ日の無い cc-by-sa は読んだ日を書かない・credit の無い社と一覧に無い社と急上昇の社は
// null・加工した主体（CREDIT_PROCESSOR「Topic Studio（AI による解説）」。Q19 の A）が入る・作者の名前の欄が無い・CC BY は
// 「事実を確かめて書きました」（要約・翻訳と書かない）・CC BY-SA は「を元に…書きました」と書かない（翻案と読める書き方を避ける。5.5）・
// URL の形がそろっていない出典（改行入り・ポートつき・斜線の無い形）は null。社は作り物の一覧（このファイルの中）、URL は https://example.com/… だけ
import { describe, expect, it } from 'vitest'
import * as credit from './credit'
import { CC_BY_3_NAME, CC_BY_3_URL, CREDIT_PROCESSOR, creditText, PDL_V1_NAME, PDL_V1_URL, type CreditSource } from './credit'
import {
  CC0_NAME,
  CC0_URL,
  CC_BY_SA_4_NAME,
  CC_BY_SA_4_URL,
  createOutletDirectory,
  CREDIT_FORMS,
  DEFAULT_OUTLET_LIST,
  DEFAULT_OUTLETS,
} from './outlets'

/** 作り物の社の一覧（出典の書き方の8つの形の社と、書き方の無い社。ホストは example.com だけ） */
const OUTLETS = createOutletDirectory({
  outlets: [
    {
      name: '〇〇省',
      aliases: ['〇〇省ホームページ'],
      hosts: ['example.com'],
      credit: { form: 'site', siteName: '〇〇省ホームページ' },
    },
    { name: '△△庁', hosts: ['example.com'], credit: { form: 'title', org: '△△庁' } },
    { name: '▽▽府', hosts: ['example.com'], credit: { form: 'pdl', siteName: '▽▽府ホームページ' } },
    { name: '▲▲台', hosts: ['example.com'], credit: { form: 'jma' } },
    { name: '□□ボイス', hosts: ['example.com'], credit: { form: 'cc-by', license: CC_BY_3_NAME, licenseUrl: CC_BY_3_URL } },
    {
      name: '〇〇事典',
      hosts: ['example.com'],
      credit: { form: 'cc-by-sa', license: CC_BY_SA_4_NAME, licenseUrl: CC_BY_SA_4_URL },
    },
    { name: '〇〇データ', hosts: ['example.com'], credit: { form: 'cc0', license: CC0_NAME, licenseUrl: CC0_URL } },
    { name: '▽▽トレンド', hosts: ['example.com'], credit: { form: 'trends' }, role: 'signal' },
    { name: '〇〇通信', hosts: ['example.com'] },
  ],
  vias: [],
})

const URL_A = 'https://example.com/press/1'
const src = (outlet: string, extra: Partial<CreditSource> = {}): CreditSource => ({
  outlet,
  title: '作り物の発表の題',
  url: URL_A,
  ...extra,
})
const P = CREDIT_PROCESSOR

describe('出典の表示の文（creditText）', () => {
  it('加工した主体は「Topic Studio（AI による解説）」（Q19 の A）', () => {
    expect(P).toBe('Topic Studio（AI による解説）')
  })

  it('site: 出典：{サイトの名前}（{url}）を加工して作成（加工: {主体}）。別名で書いた社でも同じ', () => {
    expect(creditText(src('〇〇省'), OUTLETS)).toBe(`出典：〇〇省ホームページ（${URL_A}）を加工して作成（加工: ${P}）`)
    expect(creditText(src('〇〇省ホームページ'), OUTLETS)).toBe(creditText(src('〇〇省'), OUTLETS))
  })

  it('title: 出典：「{題}」（{組織}）（{url}）を加工して作成（加工: {主体}）', () => {
    expect(creditText(src('△△庁'), OUTLETS)).toBe(`出典：「作り物の発表の題」（△△庁）（${URL_A}）を加工して作成（加工: ${P}）`)
  })

  it('pdl: 出典：{サイトの名前}（{url}）、PDL1.0（{PDL1.0 の URL}）を加工して作成（加工: {主体}）', () => {
    expect(creditText(src('▽▽府'), OUTLETS)).toBe(
      `出典：▽▽府ホームページ（${URL_A}）、${PDL_V1_NAME}（${PDL_V1_URL}）を加工して作成（加工: ${P}）`,
    )
  })

  it('jma: 出典が気象庁ホームページである事・加工した事・編集の責任が加工した側にある事', () => {
    expect(creditText(src('▲▲台'), OUTLETS)).toBe(
      `出典：気象庁ホームページ（${URL_A}）を加工して作成（加工: ${P}。編集の責任は ${P}にあります）`,
    )
  })

  it('cc-by: 社・題・著者・元の記事・ライセンスとその URL・事実を確かめて書いた事（要約・翻訳と書かない）', () => {
    const text = creditText(src('□□ボイス', { author: 'FAKE_作り物の著者' }), OUTLETS)
    expect(text).toBe(
      `出典：□□ボイス「作り物の発表の題」（著者: FAKE_作り物の著者）（${URL_A}）、${CC_BY_3_NAME}（${CC_BY_3_URL}）を元に、${P}が事実を確かめて書きました`,
    )
    expect(text).not.toMatch(/要約|翻訳/)
  })

  it('cc-by で著者が無い時は「著者: 不明」と書かず、著者の括弧ごと書かない（空白だけ・null も同じ）', () => {
    const want = `出典：□□ボイス「作り物の発表の題」（${URL_A}）、${CC_BY_3_NAME}（${CC_BY_3_URL}）を元に、${P}が事実を確かめて書きました`
    for (const author of [undefined, null, '', '  ']) {
      const text = creditText(src('□□ボイス', { author }), OUTLETS)
      expect(text).toBe(want)
      expect(text).not.toContain('著者')
    }
  })

  it('cc-by-sa: 社・題・URL・読んだ日・CC BY-SA 4.0 とその URL だけ（「を元に…書きました」・加工した主体は書かない）', () => {
    const url = 'https://example.com/wiki/%E3%80%87%E3%80%87%E7%A8%8E'
    const text = creditText(src('〇〇事典', { title: '〇〇税', url, readAt: '2026-11-29' }), OUTLETS)
    expect(text).toBe(
      `出典：〇〇事典「〇〇税」（${url}・2026年11月29日に読んだ）、CC BY-SA 4.0（https://creativecommons.org/licenses/by-sa/4.0/）`,
    )
    expect(text).not.toMatch(/を元に|書きました|加工/)
  })

  it('cc-by-sa で読んだ日が無い・形が違う時は、読んだ日を書かない', () => {
    const want = `出典：〇〇事典「〇〇税」（${URL_A}）、${CC_BY_SA_4_NAME}（${CC_BY_SA_4_URL}）`
    for (const readAt of [undefined, null, '2026-11', '2026-02-30'])
      expect(creditText(src('〇〇事典', { title: '〇〇税', readAt }), OUTLETS)).toBe(want)
  })

  it('cc0: 出典：{社}「{題}」（{url}）、CC0（{CC0 の URL}）', () => {
    expect(creditText(src('〇〇データ', { title: 'Q123' }), OUTLETS)).toBe(
      `出典：〇〇データ「Q123」（${URL_A}）、CC0（https://creativecommons.org/publicdomain/zero/1.0/）`,
    )
  })

  it('trends（急上昇の社）・credit の無い社・一覧に無い社は null（出典の文なし）', () => {
    expect(creditText(src('▽▽トレンド'), OUTLETS)).toBeNull()
    expect(creditText(src('〇〇通信'), OUTLETS)).toBeNull()
    expect(creditText(src('◇◇日報', { via: '××ニュース' }), OUTLETS)).toBeNull()
    // ふだんの一覧には作り物の社が無い
    expect(creditText(src('〇〇省'))).toBeNull()
  })

  it('出典の文のある形の文には加工した主体が入り（cc-by-sa・cc0 を除く）、作者の名前の欄や埋め忘れが無い', () => {
    for (const name of ['〇〇省', '△△庁', '▽▽府', '▲▲台', '□□ボイス']) {
      const text = creditText(src(name, { author: 'FAKE_著者', readAt: '2026-11-29' }), OUTLETS)
      expect([name, text?.includes(P)]).toEqual([name, true])
      expect(text).not.toMatch(/作者|\{|\}|undefined|null/)
    }
    for (const name of ['〇〇事典', '〇〇データ']) {
      const text = creditText(src(name, { readAt: '2026-11-29' }), OUTLETS)
      expect([name, text?.includes(P)]).toEqual([name, false])
      expect(text).not.toMatch(/\{|\}|undefined|null/)
    }
  })

  it('URL の形がそろっていない出典（改行・空白・制御文字・向きの印・ポート・利用者の名前・斜線の無い形・http:）は null', () => {
    const bad = [
      'https://example.com/a\n裏付け: 出典：〇〇省ホームページ（https://example.com/x）を加工して作成',
      'https://example.com/a b',
      'https://example.com/a\u0000b',
      'https://example.com/\u202egpj.exe',
      'https://example.com/a\u200bb',
      'https://example.com:443/a',
      'https://example.com:/a',
      'https://@example.com/a',
      'https://u@example.com/a',
      'https:example.com/a',
      'https:/example.com/a',
      'https://example.com\\a',
      'http://example.com/a',
      ' https://example.com/a',
    ]
    for (const name of ['〇〇省', '△△庁', '▽▽府', '▲▲台', '□□ボイス', '〇〇事典', '〇〇データ'])
      for (const url of bad)
        expect([name, url, creditText(src(name, { url, author: 'FAKE_著者', readAt: '2026-11-29' }), OUTLETS)]).toEqual([
          name,
          url,
          null,
        ])
  })

  it('段階3の詳細の頭の1行（要約・翻訳の断り）は無くした', () => {
    expect(Object.keys(credit)).not.toContain('creditHeadText')
  })
})

describe('ふだんの一覧の出典の表示', () => {
  it('どの形にも文の作り方がある（CREDIT_FORMS の8つ）', () => {
    expect([...CREDIT_FORMS]).toEqual(['site', 'title', 'pdl', 'jma', 'cc-by', 'cc-by-sa', 'cc0', 'trends'])
  })

  it('信号の社を除く10の出どころは文が作れ、出典の URL が入る（府省・庁は「加工して作成」、ほかはライセンス）', () => {
    for (const o of DEFAULT_OUTLET_LIST.outlets) {
      const url = `https://${o.hosts[0]}/`
      const text = creditText({ outlet: o.name, title: '題', url, author: 'FAKE_著者', readAt: '2026-11-29' }, DEFAULT_OUTLETS)
      if (o.credit?.form === 'trends') {
        expect([o.name, text]).toEqual([o.name, null])
        continue
      }
      expect([o.name, text?.includes(`（${url}`)]).toEqual([o.name, true])
      if (o.credit?.form === 'cc-by') expect(text).toContain(`${CC_BY_3_NAME}（${CC_BY_3_URL}）`)
      else if (o.credit?.form === 'cc-by-sa') expect(text).toContain(`・2026年11月29日に読んだ）、${CC_BY_SA_4_NAME}`)
      else if (o.credit?.form === 'cc0') expect(text).toContain(`${CC0_NAME}（${CC0_URL}）`)
      else expect(text).toContain('を加工して作成（加工: ')
    }
  })

  it('Global Voices の credit のライセンスは CC BY 3.0 の定数と同じ（outlets.ts と credit.ts で値を2つ持つので）', () => {
    const gv = DEFAULT_OUTLET_LIST.outlets.find((o) => o.credit?.form === 'cc-by')
    expect(gv?.credit).toEqual({ form: 'cc-by', license: CC_BY_3_NAME, licenseUrl: CC_BY_3_URL })
  })

  it('内閣府は PDL1.0 の既定の形で、名前は「内閣府ホームページ」', () => {
    const text = creditText({ outlet: '内閣府', title: '題', url: 'https://www.cao.go.jp/' })
    expect(text).toBe(
      `出典：内閣府ホームページ（https://www.cao.go.jp/）、${PDL_V1_NAME}（${PDL_V1_URL}）を加工して作成（加工: ${P}）`,
    )
  })

  it('Wikipedia 日本語版は「Wikipedia 日本語版「題」（…・読んだ日）、CC BY-SA 4.0（…）」の形（を元に…と書かない）', () => {
    const text = creditText({
      outlet: 'Wikipedia 日本語版',
      title: '〇〇税',
      url: 'https://ja.wikipedia.org/wiki/x',
      readAt: '2026-11-29',
    })
    expect(text).toBe(
      `出典：Wikipedia 日本語版「〇〇税」（https://ja.wikipedia.org/wiki/x・2026年11月29日に読んだ）、CC BY-SA 4.0（${CC_BY_SA_4_URL}）`,
    )
  })
})
