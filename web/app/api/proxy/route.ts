import { NextRequest, NextResponse } from 'next/server'

const USER_AGENT = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'
const X_FORWARDED_FOR = '66.249.66.1'

function rewriteHtml(html: string, targetUrl: URL, proxyBase: string): string {
  const origin = targetUrl.origin // e.g. https://example.com
  const proxyPrefix = `${proxyBase}?url=${encodeURIComponent(origin)}`

  // Rewrite absolute same-origin hrefs
  html = html.replace(
    /href="(https?:\/\/[^"]*)/g,
    (_, href) => `href="${proxyBase}?url=${encodeURIComponent(href)}`
  )

  // Rewrite root-relative hrefs: href="/path" -> href="/api/proxy?url=https://example.com/path"
  html = html.replace(
    /href="(\/(?!\/)([^"]*))/g,
    (_, path) => `href="${proxyBase}?url=${encodeURIComponent(origin + path)}`
  )

  // Rewrite root-relative src for images/scripts
  html = html.replace(
    /src="(\/(?!\/)([^"]*))/g,
    (_, path) => `src="${origin}${path}`
  )

  // Remove CSP and X-Frame-Options so the page can load sub-resources
  html = html.replace(/<meta[^>]+http-equiv="Content-Security-Policy"[^>]*>/gi, '')
  html = html.replace(/<meta[^>]+http-equiv="X-Frame-Options"[^>]*>/gi, '')

  return html
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const targetUrl = searchParams.get('url')

  if (!targetUrl) {
    return NextResponse.redirect(new URL('/', request.url))
  }

  let parsedUrl: URL
  try {
    parsedUrl = new URL(targetUrl)
  } catch {
    return new NextResponse('Invalid URL', { status: 400 })
  }

  const proxyBase = new URL(request.url).origin + '/api/proxy'

  try {
    const response = await fetch(parsedUrl.toString(), {
      headers: {
        'User-Agent': USER_AGENT,
        'X-Forwarded-For': X_FORWARDED_FOR,
        'Referer': parsedUrl.origin,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.5',
      },
      // Don't follow redirects blindly — rewrite them through the proxy
      redirect: 'manual',
    })

    // Handle redirects
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location')
      if (location) {
        const redirectTarget = location.startsWith('http')
          ? location
          : parsedUrl.origin + location
        return NextResponse.redirect(
          new URL(`${proxyBase}?url=${encodeURIComponent(redirectTarget)}`)
        )
      }
    }

    const contentType = response.headers.get('content-type') ?? 'text/html'

    // For non-HTML resources (images, CSS, JS, fonts), pass through directly
    if (!contentType.includes('text/html')) {
      const buffer = await response.arrayBuffer()
      return new NextResponse(buffer, {
        status: response.status,
        headers: {
          'Content-Type': contentType,
          'Cache-Control': 'public, max-age=3600',
        },
      })
    }

    let html = await response.text()
    html = rewriteHtml(html, parsedUrl, proxyBase)

    // Inject a small toolbar at the top so the user knows they're in the proxy
    const toolbar = `
<div style="position:fixed;top:0;left:0;right:0;z-index:2147483647;background:#1e293b;color:#f8fafc;padding:6px 12px;font-family:system-ui,sans-serif;font-size:13px;display:flex;align-items:center;gap:12px;box-shadow:0 1px 4px rgba(0,0,0,0.4)">
  <a href="/" style="color:#3b82f6;font-weight:700;text-decoration:none">Freeread</a>
  <span style="color:#64748b;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${parsedUrl.toString()}</span>
  <a href="${parsedUrl.toString()}" target="_blank" rel="noopener" style="color:#94a3b8;text-decoration:none;font-size:12px">Open original ↗</a>
</div>
<div style="height:32px"></div>`

    html = html.replace(/<body([^>]*)>/i, `<body$1>${toolbar}`)

    return new NextResponse(html, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'X-Frame-Options': 'SAMEORIGIN',
        'Content-Security-Policy': '',
      },
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return new NextResponse(
      `<html><body style="font-family:system-ui;padding:2rem;background:#0f172a;color:#f87171">
        <h2>Could not fetch page</h2><p>${message}</p>
        <a href="/" style="color:#3b82f6">← Back</a>
      </body></html>`,
      { status: 502, headers: { 'Content-Type': 'text/html' } }
    )
  }
}
