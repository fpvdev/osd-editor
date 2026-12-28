import type { Plugin } from 'vite'

import { HOME, SECTIONS, type PageInfo } from '../src/lib/sections.ts'

/** Where the site is published. */
const ORIGIN = 'https://fpvdev.github.io'
/** The places in index.html for the tags and the text of a page. */
const HEAD = '<!-- page head -->'
const TEXT = '<!-- page text -->'
const TOOLS = Object.values(SECTIONS)

const escape = (text: string) =>
  text.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')

/** Makes the tags of a page for search engines and previews of links. */
function headOf(page: PageInfo, site: string) {
  const url = `${site}${page === HOME ? '' : `${page.path.slice(1)}/`}`
  const image = `${site}og${page === HOME ? '/home' : page.path}.jpg`

  const app = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: TOOLS.find((tool) => tool === page)?.label ?? 'FPVdev',
    description: page.description,
    url,
    image,
    applicationCategory: 'UtilitiesApplication',
    operatingSystem: 'Any',
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
  }

  const names = { description: page.description, 'twitter:card': 'summary_large_image' }

  const properties = {
    'og:type': 'website',
    'og:site_name': 'FPVdev',
    'og:url': url,
    'og:title': page.title,
    'og:description': page.description,
    'og:image': image,
    'og:image:width': '1200',
    'og:image:height': '630',
    'og:image:alt': page.title,
  }

  return [
    `<title>${escape(page.title)}</title>`,
    `<link rel="canonical" href="${url}" />`,
    ...Object.entries(names).map(
      ([name, content]) => `<meta name="${name}" content="${escape(content)}" />`,
    ),
    ...Object.entries(properties).map(
      ([property, content]) => `<meta property="${property}" content="${escape(content)}" />`,
    ),
    `<script type="application/ld+json">${JSON.stringify(app).replaceAll('<', '\\u003c')}</script>`,
  ].join('\n    ')
}

/** For those who do not run the app, such as simple search bots. */
function textOf(page: PageInfo, base: string) {
  const links = TOOLS.map(({ path, label }) => `<a href="${base}${path.slice(1)}/">${label}</a>`)

  return `<noscript>
      <h1>${escape(page.title)}</h1>
      <p>${escape(page.description)}</p>
      <p>${links.join(', ')}</p>
      <p>Turn on JavaScript to use the tools.</p>
    </noscript>`
}

function sitemapOf(site: string) {
  const addresses = [site, ...TOOLS.map(({ path }) => `${site}${path.slice(1)}/`)]

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${addresses.map((address) => `  <url><loc>${address}</loc></url>`).join('\n')}
</urlset>
`
}

/** Writes an HTML file for every page, as the server only has files and search engines read tags. */
export function pageFiles(): Plugin {
  let site = ''
  let folder = ''

  const fill = (html: string, page: PageInfo) =>
    html.replace(HEAD, () => headOf(page, site)).replace(TEXT, () => textOf(page, folder))

  return {
    name: 'page-files',
    enforce: 'post',
    configResolved({ base }) {
      folder = base
      site = `${ORIGIN}${base}`
    },
    transformIndexHtml: {
      order: 'post',
      handler: (html, { server }) => (server ? fill(html, HOME) : html),
    },
    generateBundle(_, bundle) {
      const index = bundle['index.html']

      if (index?.type !== 'asset') {
        return this.error('There is no index.html to make the pages from.')
      }

      const template = String(index.source)
      const write = (fileName: string, source: string) =>
        this.emitFile({ type: 'asset', fileName, source })

      index.source = fill(template, HOME)

      for (const tool of TOOLS) {
        const page = fill(template, tool)

        write(`${tool.path.slice(1)}/index.html`, page)
        // An open file has its own address, and a link to a font leads there.
        write(`${tool.path.slice(1)}/edit/index.html`, page)
      }

      // The app itself goes from an unknown address to the start page.
      const missing = `<title>${escape(HOME.title)}</title>\n    <meta name="robots" content="noindex" />`

      write('404.html', template.replace(HEAD, missing).replace(TEXT, ''))
      write('sitemap.xml', sitemapOf(site))
    },
  }
}
