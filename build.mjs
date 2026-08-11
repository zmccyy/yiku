// 忆库 —— 把 novels/*.md 渲染成静态站点到 _site/
//
// 用法:
//   node build.mjs                 → 网址前缀取默认 /yiku
//   node build.mjs --base=         → 无前缀(本地预览)
//   node build.mjs --base=xxx      → 自定义前缀(别写开头的斜杠,Git Bash 会把它改写成本机路径)
//
// 唯一事实来源是 novels/ 里的 Markdown 文件,这个脚本不写回任何内容。

import { readFile, writeFile, mkdir, readdir, cp, rm } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import matter from 'gray-matter'
import MarkdownIt from 'markdown-it'

const ROOT = path.dirname(fileURLToPath(import.meta.url))
const NOVELS_DIR = path.join(ROOT, 'novels')
const OUT_DIR = path.join(ROOT, '_site')
const ASSETS_DIR = path.join(ROOT, 'assets')

/** 前缀统一成 "" 或 "/xxx"。Git Bash 会把 "/xxx" 这样的参数改写成本机路径,这里挡一下。 */
function normalizeBase(raw) {
  const value = raw.trim()
  if (/^[A-Za-z]:[\\/]/.test(value) || value.includes('\\')) {
    console.error(`--base 的值被 shell 改写成了本机路径(${value})。去掉开头的斜杠,写成 --base=yiku`)
    process.exit(1)
  }
  const clean = value.replace(/^\/+|\/+$/g, '')
  return clean ? `/${clean}` : ''
}

const baseArg = process.argv.find((a) => a.startsWith('--base='))
const BASE = normalizeBase(baseArg !== undefined ? baseArg.slice('--base='.length) : 'yiku')

const DEEPSEEK = 'https://chat.deepseek.com'

const md = new MarkdownIt({ html: false, linkify: true, typographer: false })

// ---------- 工具 ----------

const esc = (s = '') =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const url = (p = '') => `${BASE}/${p}`.replace(/\/{2,}/g, '/')

/** front matter 的 date 可能被 YAML 解析成 Date,也可能是字符串。统一成 YYYY-MM-DD。 */
function normalizeDate(value) {
  if (!value) return ''
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10)
  }
  const s = String(value).trim()
  const m = s.match(/^(\d{4})\D(\d{1,2})\D(\d{1,2})/)
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`
  return s
}

const displayDate = (iso) => (iso ? iso.replace(/-/g, '.') : '未注日期')

function normalizeTags(value) {
  if (!value) return []
  const list = Array.isArray(value) ? value : String(value).split(/[,，、\s]+/)
  return [...new Set(list.map((t) => String(t).trim()).filter(Boolean))]
}

/** 中文正文常见于「一行一段、无空行」的粘贴稿:整篇都没有空行时,把换行当段落分隔。 */
function normalizeBody(body) {
  const text = body.replace(/\r\n?/g, '\n').trim()
  if (!text) return ''
  const hasBlankLine = /\n[ \t]*\n/.test(text)
  if (hasBlankLine) return text
  return text.split('\n').join('\n\n')
}

/** 统计字数:汉字逐字计,西文按词计。 */
function countWords(text) {
  const plain = text.replace(/\s+/g, ' ')
  const cjk = plain.match(/[㐀-鿿぀-ヿ]/g)?.length ?? 0
  const latin = plain.replace(/[㐀-鿿぀-ヿ]/g, ' ').match(/[A-Za-z0-9'’-]+/g)?.length ?? 0
  return cjk + latin
}

// ---------- 读取小说 ----------

async function loadNovels() {
  if (!existsSync(NOVELS_DIR)) return []
  const files = (await readdir(NOVELS_DIR)).filter(
    (f) => f.toLowerCase().endsWith('.md') && !f.startsWith('_') && !f.startsWith('.')
  )

  const novels = []
  for (const file of files) {
    const raw = await readFile(path.join(NOVELS_DIR, file), 'utf8')
    const { data, content } = matter(raw)
    const slug = file.replace(/\.md$/i, '')
    const body = normalizeBody(content)
    novels.push({
      slug,
      file,
      title: String(data.title || slug).trim(),
      date: normalizeDate(data.date),
      tags: normalizeTags(data.tags),
      words: countWords(body),
      html: md.render(body),
    })
  }

  // 新的在前;未注日期的排到最后,同日期按标题稳定排序
  novels.sort((a, b) => {
    if (a.date && b.date && a.date !== b.date) return b.date.localeCompare(a.date)
    if (!a.date !== !b.date) return a.date ? -1 : 1
    return a.title.localeCompare(b.title, 'zh')
  })
  return novels
}

// ---------- 模板 ----------

function layout({ title, bodyClass = '', main, description }) {
  return `<!DOCTYPE html>
<html lang="zh-Hans">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
${description ? `<meta name="description" content="${esc(description)}">\n` : ''}<meta name="color-scheme" content="light dark">
<link rel="stylesheet" href="${url('assets/style.css')}">
<script>
  // 在首屏绘制前定好主题,避免夜间模式闪白
  try {
    var t = localStorage.getItem('yiku-theme');
    if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
  } catch (e) {}
</script>
</head>
<body class="${bodyClass}">
${main}
<script src="${url('assets/app.js')}" defer></script>
</body>
</html>
`
}

const themeToggle = `<button type="button" class="theme-toggle" data-theme-toggle aria-label="切换昼夜模式"><span data-theme-label>夜</span></button>`

function novelPage(novel, index, total) {
  const tags = novel.tags.length
    ? `<span class="dot">·</span>${novel.tags.map((t) => `<span class="meta-tag">${esc(t)}</span>`).join('')}`
    : ''

  const main = `<div class="page page--read">
  <nav class="readbar">
    <a class="back" href="${url()}"><span class="back-arrow">←</span>忆库</a>
    ${themeToggle}
  </nav>

  <article class="novel">
    <header class="novel-head">
      <h1 class="novel-title">${esc(novel.title)}</h1>
      <p class="novel-meta"><time datetime="${esc(novel.date)}">${esc(displayDate(novel.date))}</time>${tags}</p>
    </header>
    <div class="prose">
${novel.html}    </div>
    <footer class="novel-foot">
      <p class="wordcount">全文 ${novel.words.toLocaleString('zh-Hans-CN')} 字</p>
      <a class="back back--foot" href="${url()}"><span class="back-arrow">←</span>回忆库</a>
    </footer>
  </article>
</div>`

  return layout({ title: `${novel.title} · 忆库`, bodyClass: 'read', main })
}

function entryRow(novel, i) {
  const tags = novel.tags.map((t) => `<span class="entry-tag">${esc(t)}</span>`).join('')
  return `    <a class="entry" href="${url(`novels/${encodeURIComponent(novel.slug)}/`)}"
       data-tags="${esc(novel.tags.join('|'))}" style="--i:${i}">
      <time class="entry-date" datetime="${esc(novel.date)}">${esc(displayDate(novel.date))}</time>
      <span class="entry-main">
        <span class="entry-title">${esc(novel.title)}</span>
        <span class="entry-sub">${tags}<span class="entry-words">${novel.words.toLocaleString('zh-Hans-CN')} 字</span></span>
      </span>
    </a>`
}

function indexPage(novels) {
  const allTags = [...new Set(novels.flatMap((n) => n.tags))].sort((a, b) => a.localeCompare(b, 'zh'))

  const filters = allTags.length
    ? `  <nav class="filters" aria-label="按标签筛选">
    <button type="button" class="filter is-on" data-filter="">全部</button>
${allTags.map((t) => `    <button type="button" class="filter" data-filter="${esc(t)}">${esc(t)}</button>`).join('\n')}
  </nav>`
    : ''

  const list = novels.length
    ? `  <main class="list" id="list">
${novels.map(entryRow).join('\n')}
  </main>
  <p class="no-match" hidden>没有带这个标签的小说。</p>`
    : `  <main class="empty">
    <p class="empty-line">库房是空的。</p>
    <a class="btn btn--lg" href="${DEEPSEEK}" target="_blank" rel="noopener">去写第一篇小说</a>
  </main>`

  const main = `<div class="page">
  <header class="masthead">
    <div class="brand">
      <h1 class="wordmark">忆库</h1>
      <span class="seal" aria-hidden="true">${novels.length}</span>
    </div>
    ${themeToggle}
  </header>

  <p class="tagline">已完成的小说,存在这里。<span class="count">共 ${novels.length} 部</span></p>

  <div class="actions">
    <a class="btn" href="${DEEPSEEK}" target="_blank" rel="noopener">去 DeepSeek 写<span class="btn-arrow">↗</span></a>
  </div>

${filters}
${list}

  <footer class="foot">忆库 · 一个人的小说库房</footer>
</div>`

  return layout({
    title: '忆库',
    bodyClass: 'home',
    main,
    description: '忆库 —— 存放已完成的小说。',
  })
}

// ---------- 生成 ----------

async function build() {
  const novels = await loadNovels()

  await rm(OUT_DIR, { recursive: true, force: true })
  await mkdir(OUT_DIR, { recursive: true })

  await writeFile(path.join(OUT_DIR, 'index.html'), indexPage(novels))
  await writeFile(path.join(OUT_DIR, '.nojekyll'), '')

  for (const [i, novel] of novels.entries()) {
    const dir = path.join(OUT_DIR, 'novels', novel.slug)
    await mkdir(dir, { recursive: true })
    await writeFile(path.join(dir, 'index.html'), novelPage(novel, i, novels.length))
  }

  await cp(ASSETS_DIR, path.join(OUT_DIR, 'assets'), { recursive: true })

  console.log(`忆库已生成 → _site/  (前缀 "${BASE || '/'}",共 ${novels.length} 部小说)`)
  for (const n of novels) console.log(`  · ${n.title} — ${displayDate(n.date)} — ${n.words} 字`)
}

build().catch((err) => {
  console.error('生成失败:', err)
  process.exit(1)
})
