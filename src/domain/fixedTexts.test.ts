// 決まった値の言葉と決まった文（作り直しの設計の 2.4。docs/SPEC.md の 7.1 の「決まった値と決まった文」）: 決まった文の字数が
// WORD_NORMS.fixedChars と同じ（validate は fixedTexts を読まず、この数で数える）・欄の印（basis ごと。知らない値は AI の知識の側）・
// きっかけの文（trends の2つの形・notice・定番の3つの種類）・利害の断りの並び・前にも・また話題に・裏付けの頭の1行・消した文が無い・
// 作れなかった理由の言葉・日付の書き方（段階2のまま）。中身は作り物（〇〇税・〇〇省）だけ
import { describe, expect, it } from 'vitest'
import {
  AI_PREFIX_RE,
  againText,
  aiKnowledgeText,
  aiLabel,
  asOfText,
  basisLabel,
  basisSummaryText,
  editionDateText,
  editionFailedText,
  editionLongDateText,
  editionNameText,
  editionSlotText,
  FIELD_LABELS,
  fieldLabel,
  FIXED_SENTENCES,
  FIXED_TEXTS,
  interestTexts,
  leanLabel,
  noticeMarkText,
  nowAiPrefix,
  nowPointText,
  prevDateText,
  PUBLISHED_UNKNOWN_TEXT,
  publishedAtText,
  readDateText,
  reasonKindLabel,
  slotLabel,
  sourceDateText,
  triggerText,
  WORD_KIND_SECTION_LABELS,
  wordKindLabel,
} from './fixedTexts'
import * as fixedTexts from './fixedTexts'
import { countChars, WORD_NORMS } from './limits'
import { FIELD_VALUES, REASON_KIND_VALUES } from './types'

describe('決まった文の字数（WORD_NORMS.fixedChars。validate はこの数で本文を数える）', () => {
  it('point の文は記事と検索の2つの形とも 20字、結びの文は 34字', () => {
    expect(countChars(FIXED_TEXTS.nowPointArticles)).toBe(WORD_NORMS.fixedChars.point)
    expect(countChars(FIXED_TEXTS.nowPointSearch)).toBe(WORD_NORMS.fixedChars.point)
    expect(countChars(nowPointText(true))).toBe(20)
    expect(countChars(nowPointText(false))).toBe(20)
    expect(countChars(FIXED_TEXTS.viewClosing)).toBe(WORD_NORMS.fixedChars.closing)
    expect(WORD_NORMS.fixedChars).toEqual({ point: 20, closing: 34 })
  })
})

describe('アプリが出す決まった文（作り直しの設計の 2.4）', () => {
  it('2.4 の表の文', () => {
    expect(FIXED_TEXTS.viewClosing).toBe('AI の見方です。偏りがありうるので、ほかの見方も確かめてください。')
    expect(FIXED_TEXTS.viewHead).toBe('AI の意見の欄です（事実の欄とは分けています）。')
    expect(nowPointText(true)).toBe('いまの動きは下の記事で確かめてください。')
    expect(nowPointText(false)).toBe('いまの動きは下の検索で確かめてください。')
    expect(FIXED_TEXTS.guideNote).toBe(
      '記事の題・社名・リンクは Google トレンドの一覧のままです。AI は記事を開いておらず、解説の材料にもしていません。',
    )
    expect(FIXED_TEXTS.searchNote).toBe('検索の結果の並びは、それぞれのサイトの物です（AI は見ていません）。')
    expect(FIXED_TEXTS.correctionPrefix).toBe('訂正:')
    expect(FIXED_TEXTS.newerRecord).toBe('新しい形の記録（アプリを更新してください）')
  })

  it('利害の断り: maker を先に、2つ並べる。知らない値と重なりは出さない。文に会社の名前を書かない', () => {
    expect(interestTexts(['ai', 'maker'])).toEqual([FIXED_TEXTS.interestMaker, FIXED_TEXTS.interestAi])
    expect(interestTexts(['maker'])).toEqual([FIXED_TEXTS.interestMaker])
    expect(interestTexts(['ai', 'ai', 'other'])).toEqual([FIXED_TEXTS.interestAi])
    expect(interestTexts([])).toEqual([])
    expect(FIXED_TEXTS.interestMaker).toContain('この解説を書いた AI の作り手の会社の名前が出ています')
    expect(FIXED_TEXTS.interestAi).toBe(
      'この言葉は AI に関わる話題で、この解説を書いた AI も当事者になりえます。見方に偏りがありうる点に気をつけてください。',
    )
  })

  it('欄の印（basis の by から。知らない値・形の分からない値は AI の知識の側に倒す）', () => {
    expect(basisLabel('sources', '2026-05')).toBe('資料で確かめた')
    expect(basisLabel('mixed', '2026-05')).toBe('一部を資料で確かめた')
    expect(basisLabel('ai', '2026-05')).toBe('AI の知識（2026年5月ごろまで）')
    expect(basisLabel('ai', '2027-12')).toBe('AI の知識（2027年12月ごろまで）')
    expect(basisLabel('web', '2026-05')).toBe('AI の知識（2026年5月ごろまで）')
    expect(basisLabel(undefined, null)).toBe('AI の知識')
    expect(aiKnowledgeText('2026-5')).toBe('AI の知識')
  })

  it('いま世界では の AI の知識の文の前置き（aiAsOf から）', () => {
    expect(nowAiPrefix('2026-05')).toBe('AI の知識（2026年5月ごろまで）では、')
    expect(nowAiPrefix(null)).toBe('AI の知識では、')
  })

  it('書く係の文から外す決まった文の一覧と、AI の知識の前置きの形', () => {
    for (const s of [
      FIXED_TEXTS.viewClosing,
      FIXED_TEXTS.viewHead,
      FIXED_TEXTS.nowPointArticles,
      FIXED_TEXTS.nowPointSearch,
      FIXED_TEXTS.interestMaker,
      FIXED_TEXTS.interestAi,
      FIXED_TEXTS.guideNote,
      FIXED_TEXTS.searchNote,
    ])
      expect(FIXED_SENTENCES).toContain(s)
    expect('AI の知識（2026年5月ごろまで）では、〇〇税は…'.replace(AI_PREFIX_RE, '')).toBe('〇〇税は…')
    expect('AIの知識では、〇〇税は…'.replace(AI_PREFIX_RE, '')).toBe('〇〇税は…')
    expect('AI の知識によれば'.replace(AI_PREFIX_RE, '')).toBe('AI の知識によれば')
    // g の無い形（test を2回呼んでも同じ答え。lastIndex が残らない）
    expect(AI_PREFIX_RE.global).toBe(false)
    expect([AI_PREFIX_RE.test('AI の知識では、x'), AI_PREFIX_RE.test('AI の知識では、x')]).toEqual([true, true])
  })

  it('説明の裏付けの頭の1行（一部を資料で確かめた欄は両方に。AI の見方はいつも AI の知識。資料が無ければ「ありません」）', () => {
    expect(
      basisSummaryText({
        basis: { what: { by: 'sources' }, why: { by: 'ai' } },
        now: [{ t: 'checked' }, { t: 'ai' }, { t: 'point' }],
        aiAsOf: '2026-05',
      }),
    ).toBe(
      '資料で確かめた所: どういうもの？・いま世界では。AI の知識で書いた所: なぜ大事？・いま世界では・AI の見方（2026年5月ごろまでの知識）。',
    )
    expect(
      basisSummaryText({
        basis: { what: { by: 'mixed' }, why: { by: 'sources' } },
        now: [{ t: 'checked' }],
        aiAsOf: '2026-05',
      }),
    ).toBe(
      '資料で確かめた所: どういうもの？・なぜ大事？・いま世界では。AI の知識で書いた所: どういうもの？・AI の見方（2026年5月ごろまでの知識）。',
    )
    expect(basisSummaryText({ basis: { what: { by: 'ai' }, why: { by: 'ai' } }, now: [{ t: 'point' }], aiAsOf: null })).toBe(
      '資料で確かめた所はありません。AI の知識で書いた所: どういうもの？・なぜ大事？・AI の見方。',
    )
  })

  it('消した文・ラベルが無い（段階2までの特になし・共通の注記・AI のジャンルの注記・地域・ジャンル・結論・立場・出どころの言葉）', () => {
    const names = Object.keys(fixedTexts)
    for (const gone of [
      'REGION_LABELS',
      'GENRE_LABELS',
      'GENRE_TAB_LABELS',
      'CONCLUSION_LABEL_TEXTS',
      'STANCE_LABELS',
      'BREAKING_LABEL',
      'SOURCE_WORDS',
      'regionLabel',
      'genreLabel',
      'conclusionLabelText',
      'stanceLabel',
      'timelineWhenText',
    ])
      expect([gone, names.includes(gone)]).toEqual([gone, false])
    const keys = Object.keys(FIXED_TEXTS)
    for (const gone of ['soWhatNone', 'claimUnverified', 'viewNone', 'stakeholdersNote', 'commonNote', 'aiGenreNote'])
      expect([gone, keys.includes(gone)]).toEqual([gone, false])
  })
})

describe('拾ったきっかけの文（作り直しの設計の 2.4）', () => {
  const url = 'https://example.com/trends/jp'

  it('trends・語が同じ: 「…に、{M}月{D}日 {H}時台に「{語}」が出ていました。」', () => {
    expect(triggerText({ kind: 'trends', geo: 'JP', term: '〇〇税', at: '2026-11-28T09:15+09:00', url })).toBe(
      'Google トレンドの急上昇（日本）に、11月28日 9時台に「〇〇税」が出ていました。',
    )
  })

  it('trends・語が違う（term が null）: 「…の語から選びました（{M}月{D}日 {H}時台）。」で、急上昇の語を出さない', () => {
    expect(triggerText({ kind: 'trends', geo: 'JP', term: null, at: '2026-11-28T21:00+09:00', url })).toBe(
      'Google トレンドの急上昇（日本）の語から選びました（11月28日 21時台）。',
    )
  })

  it('trends の時刻が読めない時は時刻を書かない', () => {
    expect(triggerText({ kind: 'trends', term: '〇〇税', at: null, url })).toBe(
      'Google トレンドの急上昇（日本）に「〇〇税」が出ていました。',
    )
    expect(triggerText({ kind: 'trends', term: null, at: 'きのう', url })).toBe(
      'Google トレンドの急上昇（日本）の語から選びました。',
    )
  })

  it('notice: 「{出どころ}の発表「{題}」（{M}月{D}日）から。」（日付が無ければ日付を書かない）', () => {
    expect(
      triggerText({ kind: 'notice', outlet: '〇〇省', title: '〇〇税の見直し', at: '2026-11-20', url: 'https://example.com/1' }),
    ).toBe('〇〇省の発表「〇〇税の見直し」（11月20日）から。')
    expect(
      triggerText({ kind: 'notice', outlet: '〇〇省', title: '題', at: '2026-11-20T10:30+09:00', url: 'https://example.com/1' }),
    ).toBe('〇〇省の発表「題」（11月20日）から。')
    expect(triggerText({ kind: 'notice', outlet: '〇〇省', title: '題', at: null, url: '' })).toBe('〇〇省の発表「題」から。')
    expect(triggerText({ kind: 'notice', outlet: 3, title: '題' })).toBeNull()
  })

  it('定番の3つの種類（field・basic・deepen）と、知らない種類', () => {
    expect(triggerText({ kind: 'staple', via: 'field', from: null })).toBe('知っておきたい定番の言葉として選びました。')
    expect(triggerText({ kind: 'staple', via: 'basic', from: null })).toBe(
      'その日の発表に出てくる、知っておきたい言葉として選びました。',
    )
    expect(triggerText({ kind: 'staple', via: 'deepen', from: { termId: 'tabc', term: '地方の税' } })).toBe(
      '前に取り上げた「地方の税」のつながる言葉から選びました。',
    )
    expect(triggerText({ kind: 'staple', via: 'deepen', from: null })).toBe('前に取り上げた言葉のつながる言葉から選びました。')
    expect(triggerText({ kind: 'staple', via: 'later' })).toBe('知っておきたい定番の言葉として選びました。')
  })

  it('知らない種類・形の分からない値は null（拾ったきっかけを出さない）', () => {
    expect(triggerText({ kind: 'wiki-events' })).toBeNull()
    expect(triggerText(null)).toBeNull()
    expect(triggerText('trends')).toBeNull()
  })

  it('発表から選んだ語のカードの印', () => {
    expect(noticeMarkText('〇〇省')).toBe('〇〇省の発表から')
    expect(noticeMarkText('')).toBeNull()
  })
})

describe('前にも・また話題に', () => {
  it('前にも取り上げました（{M}/{D}）。（形の違う日付は出さない）', () => {
    expect(prevDateText('2026-10-20')).toBe('前にも取り上げました（10/20）。')
    expect(prevDateText('2026-02-30')).toBeNull()
    expect(prevDateText(null)).toBeNull()
  })

  it('また話題に の行の文（時刻が読めなければ時刻を書かない）', () => {
    expect(againText('2026-11-28T09:00+09:00')).toBe('前に取り上げた言葉が、また急上昇に出ていました（11月28日 9時台）。')
    expect(againText(null)).toBe('前に取り上げた言葉が、また急上昇に出ていました。')
  })
})

describe('決まった値の言葉', () => {
  it('枠（知らない値は版として出さない）・作れなかった理由（no-sources は「確かめの済んだ言葉が足りない」。知らない値は「そのほか」）・AI', () => {
    expect(slotLabel('12')).toBe('12:00')
    expect(slotLabel('20')).toBe('20:00')
    expect(slotLabel('08')).toBeNull()
    expect(editionSlotText('20')).toBe('20:00版')
    expect(REASON_KIND_VALUES.map(reasonKindLabel)).toEqual([
      '使用量の上限',
      '障害',
      '時間切れ',
      '確かめの済んだ言葉が足りない',
      'そのほか',
    ])
    expect(reasonKindLabel('bug')).toBe('そのほか')
    expect(aiLabel('claude')).toBe('Claude')
    expect(aiLabel('other-ai')).toBe('AI')
  })

  it('言葉の種類・区切りの名前・分野・立場の向き（知らない値の扱い）', () => {
    expect(wordKindLabel('trend')).toBe('きょうの話題')
    expect(wordKindLabel('staple')).toBe('知っておきたい言葉')
    expect(wordKindLabel('news')).toBeNull()
    expect(WORD_KIND_SECTION_LABELS).toEqual({ trend: 'きょうの話題の言葉', staple: '知っておきたい言葉' })
    expect(FIELD_VALUES.map((f) => FIELD_LABELS[f])).toEqual([
      '政治・行政',
      '経済・お金',
      '国際',
      '法・制度',
      '社会・暮らし',
      '科学・技術',
      'AI・デジタル',
      '環境・災害',
      '健康・医療',
      '文化・ことば',
    ])
    expect(fieldLabel('sports')).toBeNull()
    expect(leanLabel('change')).toBe('今を変える側')
    expect(leanLabel('keep')).toBe('今を保つ側')
    expect(leanLabel('middle')).toBe('どちらでもない')
  })

  it('作れなかった版「{12:00}版は作れませんでした（{理由}）」', () => {
    expect(editionFailedText('12', 'quota')).toBe('12:00版は作れませんでした（使用量の上限）')
    expect(editionFailedText('20', 'no-sources')).toBe('20:00版は作れませんでした（確かめの済んだ言葉が足りない）')
    expect(editionFailedText('20', 'bug')).toBe('20:00版は作れませんでした（そのほか）')
    expect(editionFailedText('08', 'quota')).toBeNull()
  })

  it('説明の時点「{2026年11月}時点」（asOf が null・形が違えば添えない）', () => {
    expect(asOfText('2026-11')).toBe('2026年11月時点')
    expect(asOfText('2027-01')).toBe('2027年1月時点')
    expect(asOfText(null)).toBeNull()
    expect(asOfText('2026-11-15')).toBeNull()
  })
})

describe('日付の書き方（段階2の画面。設計: 段階2の 1.20）', () => {
  it('版の日付の短い形「11/15（日）」・長い形「2026年11月15日（日）」（月と日は0で埋めない）', () => {
    expect(editionDateText('2026-11-15')).toBe('11/15（日）')
    expect(editionDateText('2026-11-05')).toBe('11/5（木）')
    expect(editionLongDateText('2026-11-15')).toBe('2026年11月15日（日）')
    expect(editionLongDateText('2027-01-03')).toBe('2027年1月3日（日）')
  })

  it('月・年の境', () => {
    expect(editionDateText('2026-11-30')).toBe('11/30（月）')
    expect(editionDateText('2026-12-01')).toBe('12/1（火）')
    expect(editionLongDateText('2026-12-31')).toBe('2026年12月31日（木）')
    expect(editionLongDateText('2027-01-01')).toBe('2027年1月1日（金）')
  })

  it('版の名前「11/15（日）12:00版」', () => {
    expect(editionNameText('2026-11-15', '12')).toBe('11/15（日）12:00版')
    expect(editionNameText('2026-11-14', '20')).toBe('11/14（土）20:00版')
    expect(editionNameText('2026-11-14', '08')).toBeNull()
    expect(editionNameText('2026-11-31', '12')).toBeNull()
  })

  it('読んだ日「2026年11月29日」（形の違う物は null）', () => {
    expect(readDateText('2026-11-29')).toBe('2026年11月29日')
    expect(readDateText('2026-11-29T10:00+09:00')).toBeNull()
    expect(readDateText(null)).toBeNull()
  })

  it('出典の日時（時差つきの日時は時刻まで・日付だけは日付・null は補足の文か「掲載日時は不明」）', () => {
    expect(publishedAtText('2026-11-15T11:30+09:00')).toBe('2026年11月15日 11:30')
    expect(publishedAtText('2026-11-15T09:05:42+09:00')).toBe('2026年11月15日 09:05')
    expect(publishedAtText('2026-11-05')).toBe('2026年11月5日')
    for (const v of [null, '2026-11-15T11:30Z', '2026-11-15T25:00+09:00', '2026-11-31', 'きのう'])
      expect([v, publishedAtText(v)]).toEqual([v, null])
    expect(sourceDateText({ publishedAt: '2026-11-15T11:30+09:00', publishedNote: 'ほか' })).toBe('2026年11月15日 11:30')
    expect(sourceDateText({ publishedAt: null, publishedNote: '掲載日時は資料に書かれていない' })).toBe(
      '掲載日時は資料に書かれていない',
    )
    expect(sourceDateText({ publishedAt: null, publishedNote: null })).toBe(PUBLISHED_UNKNOWN_TEXT)
    expect(sourceDateText({ publishedAt: null })).toBe('掲載日時は不明')
  })
})
