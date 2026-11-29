// 出典の表示（docs/SPEC.md の 5.10・段階3の設計の 3.4・作り直しの設計の 2.5 の (4)・5.5）。府省ごとの出典の書き方・「…を加工して作成」と
// 加工した主体・CC BY の出どころ（Global Voices）の著者とライセンス・CC BY-SA の出どころ（Wikipedia 日本語版）のライセンスと読んだ日・
// CC0 の出どころ（Wikidata）を、記録の出典（社の名前・題・URL・著者・読んだ日）と社の一覧の credit（src/domain/outlets.ts）から作る。
// 記録には文を持たない（社が決まれば文が決まる。記録に足したのは著者の名前と読んだ日だけ）。
// 画面（詳細の説明の裏付け・クリップ）は、この文をそのまま文として出す（中の URL はリンクにしない。リンクは出典の行にある）。
// 言葉の版では、資料は「事実の確かめ」にだけ使い、文も段の並びも写さない（要約・翻訳しない）。だから CC BY（Global Voices）の出典は「…を元に、
// {主体}が事実を確かめて書きました」と書き（作り直しの設計の 5.5）、段階3の詳細の頭の1行（「この話題は、…を元に、…が要約・翻訳しました」）は
// 無くした。CC BY-SA（Wikipedia）の出典は、題・ライセンス・URL・読んだ日だけを書き、「を元に…書きました」とは書かない（解説が翻案だと読める
// 書き方を避ける。5.5 の「事実の確かめにだけ使い、文も段の並びも写さない（写すと継承の条件に近づく）」）。
// URL が形のそろった https: の URL（src/domain/outlets.ts の isPlainHttpsUrl）でない出典は、文を作らない（null。改行入りの URL で偽の行を
// 作らせない。コネクタはそういう出典を記録に入れない）。
// 急上昇（trends）の社は信号にだけ使うので、出典の文は無い（null。拾ったきっかけの決まった文が代わる。src/domain/fixedTexts.ts）。
// アプリとコネクタで同じ物を使う。
import { readDateText } from './fixedTexts'
import { DEFAULT_OUTLETS, isPlainHttpsUrl, outletEntryOf, type OutletDirectory } from './outlets'

/**
 * 加工した主体（作者の答え Q19 の A「Topic Studio（AI による解説）」。2026-11-29）。作者の名前は書かない（公開の画面に出る文で、名前の欄を
 * 持たない）
 */
export const CREDIT_PROCESSOR = 'Topic Studio（AI による解説）'

/** 公共データ利用規約（第1.0版）の名前と URL（独自の出典の書き方の無い府省。outlets.ts の credit の pdl） */
export const PDL_V1_NAME = 'PDL1.0'
export const PDL_V1_URL = 'https://www.digital.go.jp/resources/open_data/public_data_license_v1.0'

/** CC BY 3.0 の名前と URL（Global Voices。outlets.ts の credit の cc-by と同じ値か、src/domain/credit.test.ts で確かめる） */
export const CC_BY_3_NAME = 'CC BY 3.0'
export const CC_BY_3_URL = 'https://creativecommons.org/licenses/by/3.0/'

/** 出典の表示に使う欄（記録の出典か、その表示用の写し） */
export interface CreditSource {
  outlet: string
  title: string
  url: string
  via?: string | null
  author?: string | null
  /** 読んだ日 'YYYY-MM-DD'（CC BY-SA の出典に書く。形の違う物・無い物は書かない） */
  readAt?: string | null
}

const ASCII_WORD = /[A-Za-z0-9]/
const KANA_KANJI = /[぀-ヿ㐀-鿿]/

/** 2つの文をつなぐ（かな・漢字と英数字の間にだけ空白を1つ入れる。主体の名前の頭と終わりが英字でも和文でも、つなぎ目がそろう） */
function join(a: string, b: string): string {
  const x = a.slice(-1)
  const y = b.slice(0, 1)
  const gap = (ASCII_WORD.test(x) && KANA_KANJI.test(y)) || (KANA_KANJI.test(x) && ASCII_WORD.test(y))
  return gap ? `${a} ${b}` : a + b
}

const authorOf = (s: CreditSource): string | null => {
  const a = typeof s.author === 'string' ? s.author.trim() : ''
  return a ? a : null
}

/** 「…を元に、{主体}が事実を確かめて書きました」（CC BY の出典の終わり） */
const BASED_ON = `を元に、${join(CREDIT_PROCESSOR, 'が事実を確かめて書きました')}`

/**
 * 出典の表示の文（社の credit の形から。credit の無い社・一覧に無い社・急上昇（trends）の社・URL の形がそろっていない出典は null）。
 * 例（作り物）:
 * - site: 出典：（社）ホームページ（https://example.com/…）を加工して作成（加工: Topic Studio（AI による解説））
 * - cc-by: 出典：（社）「題」（著者: 名前）（https://example.com/…）、CC BY 3.0（…）を元に、Topic Studio（AI による解説）が事実を確かめて書きました
 * - cc-by-sa: 出典：（社）「題」（https://example.com/…・2026年11月29日に読んだ）、CC BY-SA 4.0（…）
 * - cc0: 出典：（社）「Q…」（https://example.com/…）、CC0（…）
 * cc-by で著者が無い時は「著者: 不明」と書かず、著者の括弧ごと書かない。cc-by-sa で読んだ日が無い・形が違う時は、読んだ日を書かない
 */
export function creditText(source: CreditSource, dir: OutletDirectory = DEFAULT_OUTLETS): string | null {
  const entry = outletEntryOf(source.outlet, dir)
  const rule = entry?.credit
  if (!entry || !rule || !isPlainHttpsUrl(source.url)) return null
  const P = CREDIT_PROCESSOR
  const url = source.url
  switch (rule.form) {
    case 'site':
      return `出典：${rule.siteName}（${url}）を加工して作成（加工: ${P}）`
    case 'title':
      return `出典：「${source.title}」（${rule.org}）（${url}）を加工して作成（加工: ${P}）`
    case 'pdl':
      return `出典：${rule.siteName}（${url}）、${PDL_V1_NAME}（${PDL_V1_URL}）を加工して作成（加工: ${P}）`
    case 'jma':
      return `出典：気象庁ホームページ（${url}）を加工して作成（加工: ${P}。${join(join('編集の責任は', P), 'にあります')}）`
    case 'cc-by': {
      const author = authorOf(source)
      const by = author ? `（著者: ${author}）` : ''
      return `出典：${entry.name}「${source.title}」${by}（${url}）、${rule.license}（${rule.licenseUrl}）${BASED_ON}`
    }
    case 'cc-by-sa': {
      const read = readDateText(source.readAt)
      return `出典：${entry.name}「${source.title}」（${url}${read ? `・${read}に読んだ` : ''}）、${rule.license}（${rule.licenseUrl}）`
    }
    case 'cc0':
      return `出典：${entry.name}「${source.title}」（${url}）、${rule.license}（${rule.licenseUrl}）`
    case 'trends':
      return null
  }
}
