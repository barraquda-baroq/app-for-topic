// 出どころのリンクの部品（作り直しの設計の 2.5 の (2)・(3)。詳細の出どころ（WordDetail）と、トップの「また話題に」の行が使う）。
// - 記事への道しるべ（ArticleLink）: 「社名「題」」のリンクと、横に小さくホスト名（文字だけ。社名を装ったリンクに気づけるように）。href は
//   必ず src/domain/guideLinks.ts の guideLinkUrl を通し、外れた URL はリンクにせず「社名「題」」の文だけ（ホスト名も出さない: guideHostOf）
// - 外へのリンク（OutLink）: 新しい窓・rel="noopener noreferrer"。アイコンは中の線の絵（SVG）だけで、ファビコン・画像・先読み
//   （prefetch・preconnect・dns-prefetch）は付けない（詳細を開いただけでは外のホストへ何も取りに行かない。作り直しの設計の 2.5）。
//   新しい窓で開く事は、アイコンの読み上げの名前（「（新しい窓で開きます）」）でも伝える（見える字・textContent は変えない）
import type { JSX, ReactNode } from 'react'
import { guideHostOf, guideLinkUrl } from '../../domain/guideLinks'
import type { GuideArticle } from '../../domain/types'
import { ExternalLinkIcon } from '../../ui/icons'
import { testIds } from '../top/testIds'
import { OUT_LINK_TEXTS } from './wordTexts'

/** 外へのリンク（href は呼ぶ側が決まりを通した物だけを渡す） */
export function OutLink({ href, className, children }: { href: string; className?: string; children: ReactNode }): JSX.Element {
  return (
    <a className={['out-link', className].filter(Boolean).join(' ')} href={href} target="_blank" rel="noopener noreferrer">
      {/* 字とアイコンを1つにまとめる（指の端末でリンクを 34px の高さの flex にしても、アイコンが字の後に並ぶ。topic.css） */}
      <span className="out-link-label">
        {children}
        <ExternalLinkIcon small role="img" aria-hidden={false} aria-label={OUT_LINK_TEXTS.newWindow} />
      </span>
    </a>
  )
}

/** 記事への道しるべの文（「△△通信「題」」） */
export function articleText(a: Pick<GuideArticle, 'outletName' | 'title'>): string {
  return `${a.outletName}「${a.title}」`
}

/** 記事への道しるべの1件（リンクにできる URL ならリンクとホスト名、できなければ文だけ） */
export function ArticleLink({ article }: { article: GuideArticle }): JSX.Element {
  const href = guideLinkUrl(article.url)
  const host = guideHostOf(article.url)
  return (
    <span className="origin-article" data-testid={testIds.wordArticle}>
      {href ? <OutLink href={href}>{articleText(article)}</OutLink> : <span>{articleText(article)}</span>}
      {href && host ? <span className="origin-host">{host}</span> : null}
    </span>
  )
}
