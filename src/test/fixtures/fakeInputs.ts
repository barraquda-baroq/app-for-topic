// 作り物の言葉の記録 → 書く係の入力（言葉の下書き。src/domain/input.ts の WordDraftInput）と、組み立ての手がかり（src/domain/assemble.ts の
// WordAssembleContext）。作り物の版（src/test/fixtures/fakeEditions.ts）は「コネクタの組み立ての出力の形」で作ってあるので、記録と控え
// （FakeEdition.kept: 資料の控え・候補の控え・辞書に足す語）から入力と手がかりを作り、組み立て（assembleWord）に通すと、作り物と同じ id・
// 同じ記録・同じ辞書に足す語に戻る事を確かめる（src/test/fixtures/fakeInputs.test.ts。コネクタの組み立て・作り物の版・アプリの3つの形が
// 1つの所で合う）。
// - 見出しの語・つながる言葉は、その時の辞書（前の版までの束を重ねた今の形と、同じ回の前の下書きで足した語）にあれば termId で、無ければ
//   辞書に無い語（new）で指す
// - 説明の裏付け・いま世界では・立場・basis の refs は、資料の控えの ref（'m'＋順位2桁＋番号2桁）。拾ったきっかけは候補の控えの ref
//   （'c'＋順位2桁）か、定番の種類と元の語の termId
// - 資料の控えの本文の字数は作り物の 1,000字・この回で読んだ物。社は控えに書く（作り物の社はどれも example.com なので、ホストからは決まらない）
// - 作り手の名前の照らし合わせは作り物の一覧（src/test/fixtures/fakeOutlets.ts の FAKE_MAKERS）、前に届けた日はその言葉の記録の物
// 中身はすべて作り物（社は作り物の一覧、URL は https://example.com/… だけ）。
import type { SourceMaterial, TriggerCandidate, WordAssembleContext } from '../../domain/assemble'
import type { NowPartInput, RelatedInput, WordDraftInput, WordTermInput } from '../../domain/input'
import { applyPack, dictionaryOf, type TermDictionary } from '../../domain/terms'
import type { TermEntry, WordItem } from '../../domain/types'
import type { FakeEdition, FakeMonth, FakeWordKept } from './fakeEditions'
import { FAKE_MAKERS, FAKE_OUTLETS } from './fakeOutlets'

export { FAKE_BODY_CHARS, fakeCandidateRefOf, fakeMaterialRefOf } from './fakeEditions'

/** 記録から作った入力と、その回の資料の控え・候補の控え（ref → 控え） */
export interface FakeInput {
  input: WordDraftInput
  materials: Map<string, SourceMaterial>
  candidates: Map<string, TriggerCandidate>
}

/** 控えの ref と人の印を除いた、組み立てに渡す形 */
function materialOf(m: FakeWordKept['materials'][number]): SourceMaterial {
  const { ref, personMark, ...rest } = m
  void ref
  void personMark
  return rest
}

function candidateOf(c: NonNullable<FakeWordKept['candidate']>): TriggerCandidate {
  const { ref, ...rest } = c
  void ref
  return rest as TriggerCandidate
}

/** 辞書に無い語の key（控えの辞書に足す語から引く。作り物の key は表記と同じ） */
function keyOf(kept: FakeWordKept, termId: string, term: string): string {
  return kept.entries.find((e) => e.termId === termId)?.key ?? term
}

/**
 * 作り物の言葉の記録と控えを、書く係の入力と控えにする。dict はその時の辞書（前の版までの束を重ねた今の形に、同じ回の前の下書きで足した
 * 語を重ねた物）。辞書にある語は termId で、無い語は new で指す
 */
export function fakeInputOf(word: WordItem, kept: FakeWordKept, dict: TermDictionary): FakeInput {
  const refs = (indices: readonly number[]): string[] =>
    indices.map((i) => {
      const m = kept.materials[i]
      if (!m) throw new Error(`作り物の言葉 ${word.id} の refs ${i} の資料の控えがありません`)
      return m.ref
    })
  const head: WordTermInput = dict.has(word.termId)
    ? { termId: word.termId }
    : {
        new: {
          key: keyOf(kept, word.termId, word.word),
          term: word.word,
          aliases: [...word.aliases],
          reading: word.reading,
          asOf: word.asOf,
        },
      }
  const related = word.related.map(
    (r): RelatedInput =>
      dict.has(r.termId)
        ? { termId: r.termId, line: r.line }
        : { new: { key: keyOf(kept, r.termId, r.term), term: r.term, aliases: [...r.aliases], line: r.line } },
  )
  const now = word.now.map(
    (p): NowPartInput => (p.t === 'checked' ? { t: 'checked', text: p.text, refs: refs(p.refs) } : { ...p }),
  )
  const t = word.trigger
  if (t.kind !== 'staple' && !kept.candidate) throw new Error(`作り物の言葉 ${word.id} の候補の控えがありません`)
  const trigger: WordDraftInput['trigger'] =
    t.kind === 'staple' ? { staple: t.via, from: t.from?.termId ?? null } : (kept.candidate?.ref ?? '')
  const extraOf = (q: string): string | null => {
    if (q === word.word) return null
    const head = `${word.word}（`
    return q.startsWith(head) && q.endsWith('）') ? q.slice(head.length, -1) : q
  }
  const input: WordDraftInput = {
    rank: word.rank,
    kind: word.kind,
    subject: word.subject,
    field: word.field,
    word: head,
    reading: word.reading,
    asOf: word.asOf,
    oneLine: word.oneLine,
    what: word.what,
    why: word.why,
    now,
    view: {
      stances: word.view.stances.map((s) => ({ name: s.name, lean: s.lean, text: s.text, refs: refs(s.refs) })),
      split: word.view.split,
      paths: word.view.paths === null ? null : word.view.paths.map((p) => ({ ...p })),
      note: word.view.note,
    },
    related,
    trigger,
    backing: kept.materials.map((m) => m.ref),
    basis: {
      what: { by: word.basis.what.by, refs: refs(word.basis.what.refs) },
      why: { by: word.basis.why.by, refs: refs(word.basis.why.refs) },
    },
    aiIsParty: word.interest.includes('ai'),
    searchExtra: extraOf(word.searchQuery),
  }
  const materials = new Map(kept.materials.map((m) => [m.ref, materialOf(m)]))
  const candidates = new Map(kept.candidate ? [[kept.candidate.ref, candidateOf(kept.candidate)]] : [])
  return { input, materials, candidates }
}

/**
 * 組み立ての手がかり（記録の共通の欄・照合の件数・AI の知識の時点・前に届けた日は、比べるために作り物の記録から写す）。dict は前の版までの
 * 束を重ねた今の形、runEntries は同じ回の前の下書きで足した語
 */
export function fakeAssembleContextOf(
  word: WordItem,
  fi: Pick<FakeInput, 'materials' | 'candidates'>,
  opts: { dict: TermDictionary; runEntries?: readonly TermEntry[] },
): WordAssembleContext {
  return {
    editionId: word.editionId,
    runId: word.runId,
    model: word.model,
    createdAt: word.createdAt,
    aiAsOf: word.aiAsOf,
    check: word.check,
    dict: opts.dict,
    runEntries: opts.runEntries ?? [],
    material: (ref) => fi.materials.get(ref) ?? null,
    candidate: (ref) => fi.candidates.get(ref) ?? null,
    prevDate: (termId) => (termId === word.termId ? word.prevDate : null),
    makers: FAKE_MAKERS,
    outlets: FAKE_OUTLETS,
  }
}

/** 作り物の言葉1つの、入力と組み立ての手がかり */
export interface FakeInputCase {
  word: WordItem
  input: WordDraftInput
  ctx: WordAssembleContext
  /** この言葉が辞書に足す語（作り物の控え。組み立ての termEntries と同じはず） */
  entries: TermEntry[]
}

/**
 * 作り物の版（1つの版か、何日分か）の言葉の、入力と組み立ての手がかり（版の順・版の中は順位の順）。辞書はその版より前の束を重ねた今の形、
 * 同じ回の前の言葉で足した語は runEntries に渡す（コネクタの topic_save_draft が同じ回の下書きを重ねるのと同じ）
 */
export function fakeInputCasesOf(src: FakeEdition | FakeMonth): FakeInputCase[] {
  const editions = 'editions' in src ? src.editions : [src]
  const out: FakeInputCase[] = []
  const packs: { entries: readonly TermEntry[] }[] = []
  for (const ed of editions) {
    const dict = dictionaryOf(packs)
    const run: TermEntry[] = []
    for (const word of ed.topics) {
      const kept = ed.kept[word.id]
      if (!kept) throw new Error(`作り物の言葉 ${word.id} の控えがありません`)
      const fi = fakeInputOf(word, kept, applyPack(dict, run))
      out.push({
        word,
        input: fi.input,
        ctx: fakeAssembleContextOf(word, fi, { dict, runEntries: [...run] }),
        entries: kept.entries,
      })
      run.push(...kept.entries)
    }
    packs.push(ed.termPack)
  }
  return out
}
