// 単体テスト用の作り物の言葉1つ（すべての欄がある1語。断る物も知らせる物も無い）。作り物の版（src/test/fixtures/fakeEditions.ts）の
// 2026-11-29 12:00版の1位の言葉（〇〇指数: いま話題・急上昇の語が見出しと同じ・記事への道しるべ3件・利害の断り maker・前にも・府省と辞典の
// 裏付け・立場2つ）を写した物で、edit で欄を変えてから id を中身から作り直す。中身はすべて作り物で、URL は https://example.com/… だけ、社は
// 作り物の一覧（src/test/fixtures/fakeOutlets.ts。checkWord・repairWord には { outlets: FAKE_OUTLETS } を渡す）。
// 段階2までの作り物の話題1本（sampleTopic.ts の makeSampleTopic）を、言葉の版で置き換えた。
import { topicIdOf } from '../../domain/ids'
import type { WordItem } from '../../domain/types'
import { makeFakeEdition, type FakeEdition, type FakeEditionOptions, type FakeWordKept } from './fakeEditions'

/** 見本の言葉を取る作り物の版 */
export const SAMPLE_EDITION: FakeEditionOptions = { date: '2026-11-29', slot: '12', seed: 'sample' }

let edition: FakeEdition | null = null
const sampleEdition = (): FakeEdition => (edition ??= makeFakeEdition(SAMPLE_EDITION))

/** 作り物の言葉を作る（毎回新しい写し。edit で欄を変えてから、id を中身から作り直す） */
export function makeSampleWord(edit?: (w: WordItem) => void): WordItem {
  const w = JSON.parse(JSON.stringify(sampleEdition().topics[0])) as WordItem
  edit?.(w)
  w.id = topicIdOf(w)
  return w
}

/** 見本の言葉の控え（資料の控え・候補の控え・辞書に足す語。src/test/fixtures/fakeInputs.ts の fakeInputOf に渡す。毎回新しい写し） */
export function sampleWordKept(): FakeWordKept {
  const ed = sampleEdition()
  return JSON.parse(JSON.stringify(ed.kept[ed.topics[0].id])) as FakeWordKept
}
