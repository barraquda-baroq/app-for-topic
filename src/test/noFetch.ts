// テスト用（部品のテストと E2E）: 外のホストへ取りに行きうる要素を探す（作り直しの設計の 2.5: 詳細・「また話題に」の行を出しただけでは、
// 道しるべ・探すリンク・アイコン・画像のどのホストへも取りに行かない）。部品のテスト（jsdom）でも E2E（page.evaluate に関数ごと渡す）でも
// 同じ物を使うので、外の物を読まない1つの関数にする（中で使う物は、みな関数の中に置く）。
// 見る物:
// - URL を持つ属性（src・srcset・href・xlink:href・poster・data・ping・background など）。ただし a の href は押すまで取りに行かないので
//   数えない（a の ping は数える）
// - 取りに行く要素（img・picture・source・iframe・video・audio・embed・object・SVG の image・use・feImage・link・script など）
// - style 属性と <style> の中の url(…)
// within を渡すとその要素の中（その要素も入れる）だけ、null なら文書全体を見る。localHost を渡すと、そのホスト（E2E の開発サーバー）と
// data:・blob:・about: を指す URL は数えない（開発サーバーの script・CSS・マニフェスト）。localHost が null の時は、a の href のほかに
// URL があれば、どこを指していても数え、取りに行く要素は属性が無くても数える（部品の中には、どれも置かない）。
// わざと壊して分かった事（W3a）: Chromium は SVG の <image href> の読み込みを page.on('request') に出さない（CDP の Network には出る）。
// CSS の背景画像・img・fetch は page.on('request') に出る。E2E は、要求の見張り（page.on と CDP）とこの検査を両方使う

export interface FetchCheck {
  /** 見る所（CSS のセレクター。null は文書全体） */
  within: string | null
  /** 数えないホスト（E2E の開発サーバーの host。null は、どこを指す URL も数える） */
  localHost: string | null
}

/** 外のホストへ取りに行きうる要素の説明（「img[src=…]」など）の並び。空なら無い。within の要素が無い時は、その旨の1つ */
export function fetchingElements({ within, localHost }: FetchCheck): string[] {
  const URL_ATTRS = [
    'src',
    'srcset',
    'imagesrcset',
    'href',
    'xlink:href',
    'poster',
    'data',
    'ping',
    'background',
    'action',
    'formaction',
    'codebase',
    'lowsrc',
    'manifest',
  ]
  const TAGS = [
    'img',
    'picture',
    'source',
    'track',
    'iframe',
    'frame',
    'embed',
    'object',
    'applet',
    'video',
    'audio',
    'image',
    'use',
    'feimage',
    'link',
    'script',
    'portal',
    'fencedframe',
  ]
  const root = within === null ? document.documentElement : document.querySelector(within)
  if (!root) return [`見る所が無い: ${within}`]
  const outside = (raw: string): boolean => {
    const v = raw.trim()
    if (!v) return false
    if (localHost === null) return true
    let u: URL
    try {
      u = new URL(v, document.baseURI)
    } catch {
      return true
    }
    if (u.protocol === 'data:' || u.protocol === 'blob:' || u.protocol === 'about:') return false
    return u.host !== localHost
  }
  // url(…) と、url( を使わない @import "…"・image-set("…")
  const cssUrls = (css: string): string[] => [
    ...[...css.matchAll(/url\(\s*(['"]?)(.*?)\1\s*\)/gi)].map((m) => m[2]),
    ...[...css.matchAll(/(?:@import|image-set\()\s*(['"])(.*?)\1/gi)].map((m) => m[2]),
  ]
  const found: string[] = []
  for (const el of [root, ...root.querySelectorAll('*')]) {
    const tag = el.localName.toLowerCase()
    let flagged = false
    for (const attr of [...el.attributes]) {
      const name = attr.name.toLowerCase()
      if (name === 'style') {
        for (const u of cssUrls(attr.value)) if (outside(u)) found.push(`${tag}[style=${attr.value}]`)
        continue
      }
      if (!URL_ATTRS.includes(name)) continue
      if (tag === 'a' && name === 'href') continue
      const urls = name.endsWith('srcset') ? attr.value.split(',').map((p) => p.trim().split(/\s+/)[0] ?? '') : [attr.value]
      if (urls.some(outside)) {
        found.push(`${tag}[${name}=${attr.value}]`)
        flagged = true
      }
    }
    if (tag === 'style') for (const u of cssUrls(el.textContent ?? '')) if (outside(u)) found.push(`style(${u})`)
    if (!flagged && localHost === null && TAGS.includes(tag)) found.push(tag)
  }
  return found
}
