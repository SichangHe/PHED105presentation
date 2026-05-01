import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import matter from 'gray-matter'
import MarkdownIt from 'markdown-it'
import puppeteer from 'puppeteer'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const rootDir = path.resolve(__dirname, '..')
const distDir = path.join(rootDir, 'dist-paper')
const markdownPath = path.join(rootDir, 'paper.md')
const htmlPath = path.join(distDir, 'paper.html')
const pdfPath = path.join(distDir, 'paper.pdf')

const md = new MarkdownIt({ html: false, linkify: true, breaks: false })

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

function buildHtml({ title, author, course, date, bodyHtml }) {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(title)}</title>
    <style>
      @page {
        size: Letter;
        margin: 1in;
      }

      body {
        font-family: "Times New Roman", Times, serif;
        font-size: 12pt;
        line-height: 2;
        color: #111;
        max-width: 6.5in;
        margin: 0 auto;
      }

      .header {
        margin-bottom: 0.3in;
      }

      .header p {
        margin: 0;
        text-indent: 0;
        line-height: 1.5;
      }

      h1 {
        font-size: 16pt;
        text-align: center;
        margin: 0 0 0.25in 0;
      }

      h2 {
        font-size: 12pt;
        font-weight: bold;
        margin: 1.2em 0 0.3em 0;
      }

      p {
        margin: 0 0 1em 0;
        text-indent: 0.5in;
      }

      h2 + p {
        margin-top: 0;
      }

      em {
        font-style: italic;
      }
    </style>
  </head>
  <body>
    <div class="header">
      <p>${escapeHtml(author)}</p>
      <p>${escapeHtml(course)}</p>
      <p>${escapeHtml(date)}</p>
    </div>
    <h1>${escapeHtml(title)}</h1>
    ${bodyHtml}
  </body>
</html>`
}

async function main() {
  const markdown = await fs.readFile(markdownPath, 'utf8')
  const parsed = matter(markdown)
  const { title, author, course, date } = parsed.data

  if (!title || !author || !course || !date) {
    throw new Error('paper.md frontmatter must include title, author, course, and date.')
  }

  const bodyHtml = md.render(parsed.content.trim())
  const fullHtml = buildHtml({ title, author, course, date, bodyHtml })

  await fs.mkdir(distDir, { recursive: true })
  await fs.writeFile(htmlPath, fullHtml, 'utf8')

  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-gpu'],
  })

  try {
    const page = await browser.newPage()
    await page.goto(`file://${htmlPath}`, { waitUntil: 'networkidle0' })
    await page.pdf({
      path: pdfPath,
      format: 'Letter',
      printBackground: true,
      margin: {
        top: '1in',
        right: '1in',
        bottom: '1in',
        left: '1in',
      },
    })
  }
  finally {
    await browser.close()
  }

  console.log(`Built ${path.relative(rootDir, htmlPath)}`)
  console.log(`Built ${path.relative(rootDir, pdfPath)}`)
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})
