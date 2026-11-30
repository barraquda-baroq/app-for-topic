// 作り物の社の一覧（docs/SPEC.md の 16.3 の「作り物の版」）。公開のリポジトリ・CI のログに本物を入れないよう、テストと作り物の版では
// src/domain/outlets.ts の一覧をこれに差し替える。URL はどれも https://example.com/… だけにするので、ホストは example.com だけ
// （1つのホストに社が2つ以上ある形。組み立てでは、資料の控えの outlet でどの社かを決める）。
// 一覧に無い作り物の社（◇◇日報）は、読んだ所（××ニュース）の URL だけがリンクになる（知らない社で、読んだ所の無い出典は文として出る）。
// 段階3で、出典の書き方（credit。src/domain/credit.ts）の5つの形の作り物の社と、リンクにしない社（linkOpen: 'no-link'）を足した。
// 段階2までの作り物の社（〇〇通信・△△新聞・□□放送）は credit を持たない（出典の表示の無い社）。言葉の版では、記事への道しるべの社名
// （配信の記事の社。一覧の外の名前でもよい）に使う。
// 言葉の版（作り直しの設計の 2.5・5.1・5.5。W1c）で、本物の3つ（Google トレンド・Wikipedia 日本語版・Wikidata）に当たる作り物を足した:
// 急上昇の一覧（▽▽トレンド。credit が trends・role が signal で、きっかけのリンクにだけ使い、出典にできない）・辞典（〇〇百科。CC BY-SA 4.0。
// 出典に読んだ日が要る）・データの辞典（△△データ。CC0）。あわせて、一覧の外の記事の社（◇◇タイムズ）と、利害の断りの印（maker）の名前の
// 照らし合わせに使う作り物の作り手の会社・製品の名前（◆◆ラボ・◆◆チャット）を置く（本物の会社・製品の名前は使わない）
import type { MakerNames } from '../../domain/assemble'
import { CC_BY_3_NAME, CC_BY_3_URL } from '../../domain/credit'
import { CC0_NAME, CC0_URL, CC_BY_SA_4_NAME, CC_BY_SA_4_URL, createOutletDirectory, type OutletList } from '../../domain/outlets'

/**
 * 出典の書き方の形ごとの作り物の社（段階3の5つと言葉の版の3つ。noLink はリンクにしない社）。府省・庁に当たるのは site・title・pdl・jma の4つで、
 * 一覧では gov を持つ（人の言葉の印の決まり。noLink の〇〇協会は出典の書き方が site でも府省でない社）
 */
export const FAKE_CREDIT_OUTLETS = {
  site: '〇〇省',
  title: '△△庁',
  pdl: '▽▽府',
  jma: '▲▲台',
  ccBy: '□□ボイス',
  noLink: '〇〇協会',
  /** 急上昇の一覧（Google トレンドに当たる。信号にだけ使う） */
  trends: '▽▽トレンド',
  /** 辞典（Wikipedia 日本語版に当たる。CC BY-SA 4.0） */
  ccBySa: '〇〇百科',
  /** データの辞典（Wikidata に当たる。CC0） */
  cc0: '△△データ',
} as const

export const FAKE_OUTLET_LIST: OutletList = {
  outlets: [
    { name: '〇〇通信', aliases: ['〇〇'], hosts: ['example.com'] },
    { name: '△△新聞', aliases: ['△△'], hosts: ['example.com'] },
    { name: '□□放送', aliases: [], hosts: ['example.com'] },
    {
      name: FAKE_CREDIT_OUTLETS.site,
      aliases: ['〇〇省ホームページ'],
      hosts: ['example.com'],
      credit: { form: 'site', siteName: '〇〇省ホームページ' },
      linkOpen: 'new-window',
      gov: true,
    },
    {
      name: FAKE_CREDIT_OUTLETS.title,
      aliases: [],
      hosts: ['example.com'],
      credit: { form: 'title', org: '△△庁' },
      linkOpen: 'new-window',
      gov: true,
    },
    {
      name: FAKE_CREDIT_OUTLETS.pdl,
      aliases: [],
      hosts: ['example.com'],
      credit: { form: 'pdl', siteName: '▽▽府ホームページ' },
      linkOpen: 'new-window',
      gov: true,
    },
    {
      name: FAKE_CREDIT_OUTLETS.jma,
      aliases: [],
      hosts: ['example.com'],
      credit: { form: 'jma' },
      linkOpen: 'new-window',
      gov: true,
    },
    {
      name: FAKE_CREDIT_OUTLETS.ccBy,
      aliases: [],
      hosts: ['example.com'],
      credit: { form: 'cc-by', license: CC_BY_3_NAME, licenseUrl: CC_BY_3_URL },
      linkOpen: 'new-window',
    },
    {
      name: FAKE_CREDIT_OUTLETS.noLink,
      aliases: [],
      hosts: ['example.com'],
      credit: { form: 'site', siteName: '〇〇協会のサイト' },
      linkOpen: 'no-link',
    },
    {
      name: FAKE_CREDIT_OUTLETS.trends,
      aliases: [],
      hosts: ['example.com'],
      credit: { form: 'trends' },
      linkOpen: 'new-window',
      role: 'signal',
    },
    {
      name: FAKE_CREDIT_OUTLETS.ccBySa,
      aliases: [],
      hosts: ['example.com'],
      credit: { form: 'cc-by-sa', license: CC_BY_SA_4_NAME, licenseUrl: CC_BY_SA_4_URL },
      linkOpen: 'new-window',
    },
    {
      name: FAKE_CREDIT_OUTLETS.cc0,
      aliases: [],
      hosts: ['example.com'],
      credit: { form: 'cc0', license: CC0_NAME, licenseUrl: CC0_URL },
      linkOpen: 'new-window',
    },
  ],
  vias: [{ name: '××ニュース', aliases: [], hosts: ['example.com'] }],
}

/** 一覧に無い作り物の社（読んだ所の URL でだけ出典にできる） */
export const FAKE_UNLISTED_OUTLET = '◇◇日報'

/** 一覧に無い作り物の記事の社（記事への道しるべの社名だけに使う。出典にはしない） */
export const FAKE_ARTICLE_OUTLET = '◇◇タイムズ'

/** 記事への道しるべの社名に使う作り物の社（段階2までの新聞の社と、一覧に無い記事の社） */
export const FAKE_ARTICLE_OUTLETS: readonly string[] = ['〇〇通信', '△△新聞', '□□放送', FAKE_ARTICLE_OUTLET]

export const FAKE_OUTLETS = createOutletDirectory(FAKE_OUTLET_LIST)

/**
 * 作り物の作り手の会社の名前（利害の断りの印 maker の名前の照らし合わせ。src/domain/assemble.ts の MakerNames）。本物の会社の名前は使わない。
 * 製品の名前は、AI の語と同じ文に出た時だけ数える
 */
export const FAKE_MAKER = '◆◆ラボ'
export const FAKE_MAKER_PRODUCT = '◆◆チャット'
export const FAKE_MAKERS: MakerNames = { companies: [FAKE_MAKER], products: [FAKE_MAKER_PRODUCT], aiWords: ['対話AI'] }

/**
 * 作り物の社の名前（作り物の版の社の名前がこれだけである事を確かめる。CI のビルドの grep にも同じ名前を入れる）。一覧の社・一覧に無い社・
 * 一覧に無い記事の社
 */
export const FAKE_OUTLET_NAMES: readonly string[] = [
  ...FAKE_OUTLET_LIST.outlets.map((o) => o.name),
  FAKE_UNLISTED_OUTLET,
  FAKE_ARTICLE_OUTLET,
]
