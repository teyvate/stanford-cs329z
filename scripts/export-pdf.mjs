import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { PDFDocument, PDFName, PDFHexString } from 'pdf-lib'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT_DIR = path.resolve(__dirname, '..')
const DIST_DIR = path.join(ROOT_DIR, '.vitepress', 'dist')
const BASE_PATH = '/stanford-cs329z'
const OUTPUT_PDF = path.join(DIST_DIR, 'stanford-cs329z.pdf')

const CHAPTERS = [
  { route: '/README', title: '全书目录与说明' },
  { route: '/01-introduction-what-are-agentic-systems', title: '第 01 讲：导论——什么是智能体系统' },
  { route: '/02-llms-for-builders', title: '第 02 讲：面向构建者的大语言模型' },
  { route: '/03-retrieval-augmented-generation', title: '第 03 讲：检索增强生成（RAG）' },
  { route: '/04-tool-use-and-function-calling', title: '第 04 讲：工具使用与函数调用' },
  { route: '/05-frameworks-and-orchestration', title: '第 05 讲：智能体框架与编排' },
  { route: '/06-agent-design-patterns-and-scaffolds', title: '第 06 讲：智能体设计模式与脚手架' },
  { route: '/07-agent-memory-architectures', title: '第 07 讲：智能体记忆架构' },
  { route: '/08-multi-agent-systems', title: '第 08 讲：多智能体系统' },
  { route: '/09-optimization', title: '第 09 讲：智能体优化（Prompt vs. Weights）' },
  { route: '/10-guest-lecture-terminal-bench', title: '第 10 讲：客座讲座——Terminal-Bench' },
  { route: '/11-what-data-do-agents-need', title: '第 11 讲：智能体需要什么数据' },
  { route: '/12-data-selection-and-quality', title: '第 12 讲：数据筛选与质量控制' },
  { route: '/13-evaluation-fundamentals-and-benchmark-design', title: '第 13 讲：评测基础与基准设计' },
  { route: '/14-fireside-chat-with-andrew-ng', title: '第 14 讲：炉边对话——吴恩达（Andrew Ng）' },
  { route: '/15-llm-as-judge-and-evaluation-infrastructure', title: '第 15 讲：LLM-as-a-Judge 与评测基础设施' },
  { route: '/16-guest-lecture-swe-bench', title: '第 16 讲：客座讲座——SWE-bench' },
  { route: '/17-agent-safety-and-guardrails', title: '第 17 讲：智能体安全与护栏' },
  { route: '/18-coding-and-software-agents', title: '第 18 讲：编程与软件工程智能体' },
  { route: '/19-proactive-agents', title: '第 19 讲：主动智能体（Proactive Agents）' }
]

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf'
}

function startStaticServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const rawUrl = (req.url || '/').split('?')[0]
      let relPath = decodeURIComponent(rawUrl)
      if (relPath.startsWith(BASE_PATH)) {
        relPath = relPath.slice(BASE_PATH.length) || '/'
      }
      relPath = relPath.replace(/^\/+/, '')

      const candidates = [
        path.join(DIST_DIR, relPath),
        path.join(DIST_DIR, relPath + '.html'),
        path.join(DIST_DIR, relPath, 'index.html')
      ]

      let filePath = null
      for (const cand of candidates) {
        if (fs.existsSync(cand) && fs.statSync(cand).isFile()) {
          filePath = cand
          break
        }
      }

      if (!filePath) {
        res.writeHead(404)
        res.end('Not Found')
        return
      }

      const ext = path.extname(filePath).toLowerCase()
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' })
      fs.createReadStream(filePath).pipe(res)
    })

    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address()
      resolve({ server, port: addr.port })
    })
  })
}

function addOutlines(pdfDoc, bookmarks) {
  if (!bookmarks.length) return
  const ctx = pdfDoc.context
  const pages = pdfDoc.getPages()
  const outlineRootRef = ctx.nextRef()
  const itemRefs = bookmarks.map(() => ctx.nextRef())

  bookmarks.forEach((bm, idx) => {
    const pageRef = pages[bm.pageIndex].ref
    const dict = ctx.obj({
      Title: PDFHexString.fromText(bm.title),
      Parent: outlineRootRef,
      Dest: [pageRef, PDFName.of('Fit')],
      ...(idx > 0 ? { Prev: itemRefs[idx - 1] } : {}),
      ...(idx < bookmarks.length - 1 ? { Next: itemRefs[idx + 1] } : {})
    })
    ctx.assign(itemRefs[idx], dict)
  })

  const outlineRoot = ctx.obj({
    Type: PDFName.of('Outlines'),
    First: itemRefs[0],
    Last: itemRefs[itemRefs.length - 1],
    Count: bookmarks.length
  })
  ctx.assign(outlineRootRef, outlineRoot)
  pdfDoc.catalog.set(PDFName.of('Outlines'), outlineRootRef)
}

async function main() {
  if (!fs.existsSync(DIST_DIR)) {
    throw new Error(`VitePress build output not found at ${DIST_DIR}. Run "pnpm run docs:build" first.`)
  }

  const { server, port } = await startStaticServer()
  const origin = ['http:', '', `127.0.0.1:${port}`].join('/')
  const baseUrl = `${origin}${BASE_PATH}`
  console.log(`Serving ${DIST_DIR} on port ${port}`)

  const browser = await chromium.launch({ headless: true })
  const mergedPdf = await PDFDocument.create()
  mergedPdf.setTitle('Stanford CS329Z: Engineering AI Agents (Fall 2026) — 中文课程书稿')
  mergedPdf.setAuthor('Stanford CS329Z (Fall 2026)')
  mergedPdf.setSubject('Engineering AI Agents')

  const bookmarks = []

  try {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 900 },
      colorScheme: 'light'
    })
    const page = await context.newPage()

    for (const chapter of CHAPTERS) {
      const url = `${baseUrl}${chapter.route}`
      console.log(`Rendering ${chapter.title}...`)

      await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 })
      await page.evaluate(async () => {
        if (document.fonts && document.fonts.ready) {
          await document.fonts.ready
        }
        const imgs = Array.from(document.querySelectorAll('img'))
        await Promise.all(
          imgs.map((img) => {
            if (img.complete) return Promise.resolve()
            return new Promise((resolve) => {
              img.addEventListener('load', resolve, { once: true })
              img.addEventListener('error', resolve, { once: true })
            })
          })
        )
      })

      await page.emulateMedia({ media: 'print' })

      const pdfBytes = await page.pdf({
        format: 'A4',
        printBackground: true,
        margin: {
          top: '18mm',
          bottom: '18mm',
          left: '16mm',
          right: '16mm'
        },
        displayHeaderFooter: true,
        headerTemplate: `<div style="width:100%;font-size:8px;color:#888;padding:0 16mm;display:flex;justify-content:space-between;font-family:sans-serif;"><span>Stanford CS329Z: Engineering AI Agents (Fall 2026)</span><span>${chapter.title}</span></div>`,
        footerTemplate: `<div style="width:100%;font-size:8px;color:#888;padding:0 16mm;text-align:center;font-family:sans-serif;"><span class="pageNumber"></span> / <span class="totalPages"></span></div>`
      })

      const chapterDoc = await PDFDocument.load(pdfBytes)
      const startPageIndex = mergedPdf.getPageCount()
      const copiedPages = await mergedPdf.copyPages(chapterDoc, chapterDoc.getPageIndices())
      copiedPages.forEach((p) => mergedPdf.addPage(p))

      bookmarks.push({ title: chapter.title, pageIndex: startPageIndex })
      console.log(`  -> ${copiedPages.length} pages (total: ${mergedPdf.getPageCount()})`)
    }

    addOutlines(mergedPdf, bookmarks)
    const finalBytes = await mergedPdf.save()
    fs.writeFileSync(OUTPUT_PDF, finalBytes)
    const sizeMB = (finalBytes.length / (1024 * 1024)).toFixed(2)
    console.log(`Successfully generated ${OUTPUT_PDF} (${mergedPdf.getPageCount()} pages, ${sizeMB} MB)`)
  } finally {
    await browser.close()
    server.close()
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
