// 出どころのリンクの部品（作り直しの設計の 2.5 の (2)・(3)。詳細の出どころ（WordDetail）と、トップの「また話題に」の行が使う）。
// - 記事への道しるべ（ArticleLink）: 「社名「題」」のリンクと、横に小さくホスト名（文字だけ。社名を装ったリンクに気づけるように）。href は
//   必ず src/domain/guideLinks.ts の guideLinkUrl を通し、外れた URL はリンクにせず「社名「題」」の文だけ（ホスト名も出さない: guideHostOf）
// - 外へのリンク（OutLink）: 新しい窓・rel="noopener noreferrer"。アイコンは中の線の絵（SVG）だけで、ファビコン・画像・先読み
//   （prefetch・preconnect・dns-prefetch）は付けない（詳細を開いただけでは外のホストへ何も取りに行かない。作り直しの設計の 2.5）。
//   新しい窓で開く事は、アイコンの読み上げの名前（「（新しい窓で開きます）」）でも伝える（見える字・textContent は変えない）
// - 折り返し（W3e。docs/WORDS-LOOKS.md の「見本に写っているが、こちらで直す所」）: リンクの字の終わりの1字（書記素。終わりが「」」「）」
//   などなら、その前の1字から）とアイコンを、折り返さない1つのまとまり（.out-link-tail）にする（アイコンだけが次の行に落ちないように）。
//   道しるべのホスト名は、リンクの終わりのすぐ後ろ（入らなければ次の行の頭）に並ぶ（指の端末と S・M では、押せる所は 34px 以上の行の箱
//   いっぱい。リンクの ::after を行の箱に重ねる。topic.css）。
//   出典の表示の文（CreditText）は、英数字・記号（URL の終わりなど）の後ろの閉じ括弧・句読点を、その前の1字と1つのまとまりにする
//   （src/ui/lineBreak.ts の keepPieces。字は足さない・替えない）
import { Children, type JSX, type ReactNode } from 'react'
import { guideHostOf, guideLinkUrl } from '../../domain/guideLinks'
import type { GuideArticle } from '../../domain/types'
import { ExternalLinkIcon } from '../../ui/icons'
import { keepPieces, tailStart } from '../../ui/lineBreak'
import { testIds } from '../top/testIds'
import { OUT_LINK_TEXTS } from './wordTexts'

/**
 * リンクの字の後ろにアイコンを付ける（終わりのまとまりとアイコンを .out-link-tail に入れる）。字（文字列・数）でない子（要素）で終わる時は、
 * 子はそのままで、アイコンだけを .out-link-tail に入れる（字を割れないので、アイコンが次の行に落ちることはある。今の使い手はどれも字）
 */
function withIcon(children: ReactNode, icon: JSX.Element): JSX.Element {
  const items = Children.toArray(children)
  const last = items[items.length - 1]
  if (typeof last === 'string' || typeof last === 'number') {
    const text = String(last)
    const at = tailStart(text)
    return (
      <>
        {items.slice(0, -1)}
        {text.slice(0, at)}
        <span className="out-link-tail">
          {text.slice(at)}
          {icon}
        </span>
      </>
    )
  }
  return (
    <>
      {items}
      <span className="out-link-tail">{icon}</span>
    </>
  )
}

/** 外へのリンク（href は呼ぶ側が決まりを通した物だけを渡す） */
export function OutLink({ href, className, children }: { href: string; className?: string; children: ReactNode }): JSX.Element {
  return (
    <a className={['out-link', className].filter(Boolean).join(' ')} href={href} target="_blank" rel="noopener noreferrer">
      {/* 字とアイコンを1つにまとめる（指の端末でリンクを 34px の高さの flex にしても、アイコンが字の後に並ぶ。topic.css） */}
      <span className="out-link-label">
        {withIcon(children, <ExternalLinkIcon small role="img" aria-hidden={false} aria-label={OUT_LINK_TEXTS.newWindow} />)}
      </span>
    </a>
  )
}

/** 記事への道しるべの文（「△△通信「題」」） */
export function articleText(a: Pick<GuideArticle, 'outletName' | 'title'>): string {
  return `${a.outletName}「${a.title}」`
}

/**
 * 記事への道しるべの1件（リンクにできる URL ならリンクとホスト名、できなければ文だけ）。リンクとホスト名は1つの行の箱
 * （.origin-article-line）の中で字と同じに流す（題が折れても、ホスト名はリンクの終わりのすぐ後ろか次の行の頭。指の端末と S・M では、
 * 34px 以上の行の箱 .origin-article-linked いっぱいがリンクの押せる所（リンクの ::after。隣の記事の行の箱とは重ならない）。topic.css）
 */
export function ArticleLink({ article }: { article: GuideArticle }): JSX.Element {
  const href = guideLinkUrl(article.url)
  const host = guideHostOf(article.url)
  if (!href)
    return (
      <span className="origin-article" data-testid={testIds.wordArticle}>
        <span>{articleText(article)}</span>
      </span>
    )
  return (
    <span className="origin-article origin-article-linked" data-testid={testIds.wordArticle}>
      <span className="origin-article-line">
        <OutLink href={href}>{articleText(article)}</OutLink>
        {host ? <span className="origin-host">{host}</span> : null}
      </span>
    </span>
  )
}

/**
 * 出典の表示の文（src/domain/credit.ts の creditText）を、閉じ括弧・句読点が行の頭にひとりで来ないように出す（英数字・記号の後ろの物を、
 * その前の1字と1つのまとまり .keep-together にし、まとまりの中では overflow-wrap: anywhere で折らない。topic.css。漢字・かなの後ろは
 * ふつうの禁則に任せる。字は足さない・替えないので、textContent も選んで写した字も creditText のまま）
 */
export function CreditText({ text }: { text: string }): JSX.Element {
  return (
    <>
      {keepPieces(text).map((p, i) =>
        p.keep ? (
          <span key={i} className="keep-together">
            {p.text}
          </span>
        ) : (
          p.text
        ),
      )}
    </>
  )
}
