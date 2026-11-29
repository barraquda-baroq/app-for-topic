// 言葉の版の見本で使う作り物の版と時刻（作り直しの設計の 3.8・9.2 の W3d。段階2の見本の物を写して、言葉の版に作り直した）。撮る物の一覧
// （e2e/samples/shots.ts）と、その確かめ（scripts/sample-shots.test.mjs）が、ここの1か所から作り方と場面の言葉を引く（作り物の版
// src/test/fixtures/fakeEditions.ts をそのまま使い、言葉の id を決め打ちしない。種・作り方が同じなら、何度作っても同じ id になる）。
// 今は 2026-11-15（日）14:10（日本時間。E2E の既定の時刻 e2e/helpers.ts の E2E_NOW と同じ）。いちばん新しい版は 11/15 12:00版で、その
// 作り物の訂正（版の 40分後・90分後の 12:35・13:25）より後。20:00版の場面（作れなかった・まだ届いていない・待っている・新しい形）は 20:40 に撮る。
// 基本の作り物: 11/09 12:00〜11/15 12:00 の 12版（11/14 12:00 は作れなかった印だけ）。1つの版は5語で、どの版も順位ごとに同じ場面
// （src/test/fixtures/fakeEditions.ts の FAKE_TOPIC_SCENES）:
//   1位 きょうの話題の言葉（急上昇の語が見出しと同じ・記事への道しるべ3件・利害の断り maker・前にも・出典つきの文・府省と辞典の裏付け・
//       まだ取り上げていないつながる言葉 = 言葉の箱）
//   2位 きょうの話題の言葉（急上昇の語が見出しと違う・AI の知識の所・利害の断り maker と ai・説明の時点）
//   3位 きょうの話題の言葉（府省の発表から・人の言葉・説明の時点）
//   4位 知っておきたい言葉（前の言葉のつながる言葉から・立場3つ・訂正2件・説明が新しくなった語・前の言葉から・リンクにしない社の出典）
//   5位 知っておきたい言葉（立場の分かれない言葉の見方・利害の断り ai・CC0 と CC BY の出典・本文の中の詳細へ進む印・時点のあるつながる言葉）
// 段階2の基本の場面（強調した語句を正す訂正 correctsEmphasis）と、重大印・世界・続報の鎖・上限いっぱいの順位の場面は、言葉の版の作り物に
// 無い（W1c で消えた）。上限いっぱいの語は extras の longWordTop（順位の頭）、AI の見方が null の語は connectorRejects の noView を使う。
// 中身はすべて作り物（〇〇指数・〇〇省・〇〇通信・https://example.com/…。docs/SPEC.md の 16.3）
import type { TestEditionsOptions } from '../../src/features/login/testAuth'
import { editionIdOf } from '../../src/domain/ids'
import { addDaysToDate, latestSlotAt } from '../../src/domain/jst'
import {
  FAKE_TOPIC_SCENES,
  makeFakeMonth,
  type FakeMonth,
  type FakeMonthExtraScenes,
  type FakeMonthScenes,
  type FakeTopicScene,
} from '../../src/test/fixtures/fakeEditions'

/** 見本の今の時刻（日曜の 14:10。page.clock.setFixedTime で goto の前に止める） */
export const SAMPLE_NOW = '2026-11-15T14:10:00+09:00'
/** 20:00版の場面を撮る時刻（20:00 の30分後より後） */
export const SAMPLE_LATE = '2026-11-15T20:40:00+09:00'

/**
 * 基本の作り物の作り方（openTop の editions にそのまま渡す。src/features/login/testAuth.ts の TestEditionsOptions）。more で場面を足す
 * （extras・untilSlot・withholdNewest・onlyNewest はそのまま渡す）。段階2と違い、いつも足す場面は無い
 */
export function sampleEditions(more: TestEditionsOptions = {}): TestEditionsOptions {
  return {
    until: '2026-11-15',
    untilSlot: '12',
    days: 7,
    seed: 'samples',
    ...more,
  }
}

const months = new Map<string, FakeMonth>()

/**
 * 作り方から、端末に入れるのと同じ作り物の版を作る（src/features/login/testAuth.ts の putFakeEditions と同じ既定。同じ作り方は1回だけ作る）。
 * now は until を省いた時のいちばん新しい枠を決める時刻
 */
export function sampleMonth(opts: TestEditionsOptions = sampleEditions(), now: string = SAMPLE_NOW): FakeMonth {
  const latest = latestSlotAt(new Date(now).getTime())
  const args = {
    until: opts.until ?? latest.date,
    untilSlot: opts.untilSlot ?? (opts.until ? ('20' as const) : latest.slot),
    days: opts.days ?? 3,
    seed: opts.seed,
    extras: opts.extras,
  }
  const key = JSON.stringify(args)
  let month = months.get(key)
  if (!month) {
    month = makeFakeMonth(args)
    months.set(key, month)
  }
  return month
}

/** 足した場面の id（その extras を入れた作り物から引く。無ければ止める） */
function extraOf<K extends keyof FakeMonthExtraScenes>(key: K): NonNullable<FakeMonthExtraScenes[K]> {
  const value = sampleMonth(sampleEditions({ extras: [key] })).scenes.extras?.[key]
  if (!value) throw new Error(`作り物の版に extras の ${key} がありません`)
  return value as NonNullable<FakeMonthExtraScenes[K]>
}

/** 見本で開く場面の言葉・版（基本の作り物から引く） */
export interface SampleScenes {
  /** いちばん新しい版（11/15 12:00版） */
  newestEditionId: string
  /** いちばん新しい版の、その順位（1〜5）の言葉の id */
  rank: (n: number) => string
  /** 場面（FAKE_TOPIC_SCENES）の言葉の id（いちばん新しい版の中） */
  scene: (s: FakeTopicScene) => string
  /** 1位: きょうの話題の言葉（急上昇の語が見出しと同じ・道しるべ3件・利害の断り maker・前にも・出典つきの文と AI の知識の文） */
  trend: string
  /** 2位: AI の知識の所（欄の印が両方 AI の知識・利害の断り maker と ai・説明の時点） */
  aiKnowledge: string
  /** 3位: 府省の発表から選んだ語（カードの「〇〇省の発表から」・人の言葉・説明の時点） */
  notice: string
  /** 4位: 知っておきたい言葉（掘り下げ・立場3つ・訂正2件・説明が新しくなった語・前の言葉から） */
  staple: string
  /** 5位: 立場の分かれない言葉の見方（note）・利害の断り ai・本文の中の詳細へ進む印・時点のあるつながる言葉 */
  note: string
  /** 言葉から言葉への網（進む先・前の言葉から・まだ取り上げていない語） */
  net: FakeMonthScenes['net']
  /** また話題に（前の言葉を出せる行と、30日より前に届けた語の行） */
  again: FakeMonthScenes['again']
  /** AI の見方が null の言葉（extras の connectorRejects の noView。立場が1つ） */
  noView: string
  /** 上限いっぱいの言葉（extras の longWordTop。いちばん新しい版の順位の頭。見出しの語は 40字） */
  longTop: string
  /** 既読にして「既読 2件」に沈める言葉（2位と4位。どちらの区切りにも1語ずつ残る） */
  readWordIds: string[]
  /** 設定の「「知ってる」にした言葉」に出す3語（1位のつながる言葉の頭から） */
  knownTermIds: string[]
  /** 追いつきの帯が出る並び: この版までを見た（11/13 12:00版。後の 11/13 20:00版・11/14 20:00版の2つが見ていない版） */
  catchUpSeen: string
}

let scenes: SampleScenes | null = null

/** 基本の作り物の場面（1回だけ作る） */
export function sampleScenes(): SampleScenes {
  if (scenes) return scenes
  const month = sampleMonth()
  const newest = month.editions[month.editions.length - 1]
  const rank = (n: number) => {
    const id = newest.edition.order[n - 1]
    if (!id) throw new Error(`いちばん新しい版に ${n}位の言葉がありません`)
    return id
  }
  const scene = (s: FakeTopicScene) => rank(FAKE_TOPIC_SCENES[s])
  const trend = scene('trendSame')
  const trendWord = newest.topics.find((t) => t.id === trend)
  if (!trendWord) throw new Error('1位の言葉がありません')
  const until = newest.edition.date
  scenes = {
    newestEditionId: newest.edition.id,
    rank,
    scene,
    trend,
    aiKnowledge: scene('aiKnowledge'),
    notice: scene('notice'),
    staple: scene('deepen'),
    note: scene('noteView'),
    net: month.scenes.net,
    again: month.scenes.again,
    noView: extraOf('connectorRejects').noView,
    longTop: extraOf('longWordTop'),
    readWordIds: [scene('aiKnowledge'), scene('deepen')],
    knownTermIds: trendWord.related.slice(0, 3).map((r) => r.termId),
    catchUpSeen: editionIdOf(addDaysToDate(until, -2), '12'),
  }
  return scenes
}
