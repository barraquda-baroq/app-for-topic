// この版の選び方（docs/SPEC.md の 6.5 の「AI の選び方も確かめられるようにする」・作り直しの設計の 1.5 の 9・3.2。数だけ）: トップのいちばん下に、小さな字の1行
// 「この版の選び方: 急上昇の語と発表 34件を見て、いま話題 3語・定番 2語を選びました」。見た信号の数は版の candidateCount（コネクタが数える。
// 分からない時は見た数の所を書かない）、いま話題・定番の数は出している言葉の種類から数える（種類の分からない言葉・新しい形の記録の言葉は
// どちらにも数えない）。選ばなかった語の一覧（notChosen）は出さない（ランキングに近いため。記録の欄はコネクタがいつも空で書く）。
// 数える言葉が無く、見た数も分からない時は何も出さない。目立たせない（小さな字・畳まない1行）
import type { JSX } from 'react'
import type { ShownEdition, ShownWord } from '../../domain/repair'
import { CHOICE_TEXTS, choiceText } from './texts'
import { testIds } from './testIds'

export function ChoiceNote({
  edition,
  words,
}: {
  edition: Pick<ShownEdition, 'candidateCount'>
  words: readonly Pick<ShownWord, 'kind'>[]
}): JSX.Element | null {
  const trend = words.filter((w) => w.kind === 'trend').length
  const staple = words.filter((w) => w.kind === 'staple').length
  const count = edition.candidateCount
  if (count === null && trend + staple === 0) return null
  return (
    <p className="choice-note" data-testid={testIds.choiceNote}>
      <span className="choice-note-title">{CHOICE_TEXTS.title}: </span>
      {choiceText(count, trend, staple)}
    </p>
  )
}
