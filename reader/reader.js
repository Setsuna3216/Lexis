import { glossary, sense } from './senses.js'
import { boundaries, extend } from './context.js'
import { installShortcuts } from './shortcuts.js'
import { pageScale } from './pagination.js'
import { cards, merge, restore, saveFile } from './transfer.js'
import verbMeanings from './data/verbMeanings.json' with { type: 'json' }
import { analyze, paradigm } from './forms.js'
import { createManager } from './manager.js'
import { unzipSync, unzlibSync, strFromU8 } from 'fflate'
import { initMobiFile } from '@lingo-reader/mobi-parser'
import { TextLayer, getDocument, GlobalWorkerOptions } from 'pdfjs-dist'
const $ = (id) => document.getElementById(id),
  on = (id, fn) => ($(id).onclick = fn)
const icons = {
  keyboard: 'M2 5h20v14H2z M5 9h.3M9 9h.3M13 9h.3M17 9h.3 M5 12h.3M9 12h.3M13 12h.3M17 12h.3M8 15h8',
  book: 'M4 4h16v16H4z M9 4v16',
  folder: 'M2 19V5h8l2 3h10v11z',
  moon: 'M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12Z',
  home: 'M3 10L12 3l9 7v11H3Z M9 21v-8h6v8',
  close: 'M6 6l12 12M6 18L18 6',
  right: 'M9 5l7 7-7 7',
  left: 'M15 5l-7 7 7 7',
  down: 'M12 3v12m-5-5 5 5 5-5M4 15v6h16v-6',
  sound: 'M3 9h4l6-5v16l-6-5H3Z M16 8q4 4 0 8 M19 5q7 7 0 14',
}
for (const b of document.querySelectorAll('[data-i]'))
  b.insertAdjacentHTML(
    'afterbegin',
    '<svg class="ico" viewBox="0 0 24 24"><path d="' +
      icons[b.dataset.i] +
      '"/></svg>',
  )
const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
const dictionary = new Map(
  Object.entries(JSON.parse(strFromU8(unzlibSync(bytes(WORDS))))),
)
for (const [w, t] of Object.entries(verbMeanings)) {
  const old = dictionary.get(w)
  dictionary.set(w, old && old.startsWith('n.') ? t + ' · ' + old : t)
}
for (const [w, t] of Object.entries({
  algorithms: 'n. 算法（algorithm 的复数）',
  server: 'n. 服务器；服务员',
  ticket: 'n. 工单；票据',
  queue: 'n. 队列；待办列表',
  workaround: 'n. 临时解决方案',
  network: 'n. 网络',
  drive: 'n. 驱动器；动力',
  incident: 'n. 事件，故障',
  backup: 'n. 备份，备用方案',
  configuration: 'n. 配置',
  deployment: 'n. 部署',
  portal: 'n. 门户网站',
  laptop: 'n. 笔记本电脑',
  mitigate: 'v. 减轻，缓解（风险或影响）',
  escalate: 'v. 升级处理，上报',
  outage: 'n. 服务中断，停机',
  rollback: 'n. 回滚，恢复到之前的版本',
  'roll back': '回滚，恢复到之前的状态',
  'follow up on': '跟进，继续处理',
  'rule out': '排除某种可能性',
  'root cause': '根本原因',
  deploy: 'v. 部署，发布',
  latency: 'n. 延迟',
}))
  dictionary.set(w, t)
for (const [k, t] of Object.entries({
  work: 'n. 工作；作品 · v. 工作，运转',
  index: 'n. 索引，指标',
  vertex: 'n. 顶点',
  matrix: 'n. 矩阵',
  criterion: 'n. 标准，准则',
  analysis: 'n. 分析',
  issue: 'n. 问题，议题 · v. 发放，发布',
  algorithm: 'n. 算法',
  api: 'n. 应用程序编程接口',
  person: 'n. 人，个人',
  mouse: 'n. 鼠标，老鼠',
  medium: 'n. 媒介，介质',
  data: 'n. 数据',
  file: 'n. 文件 · v. 归档',
  process: 'n. 进程，流程 · v. 处理',
}))
  dictionary.set(k, t)
for (const [word, meaning] of glossary) dictionary.set(word, meaning)
const ipa = new Map(Object.entries(JSON.parse(strFromU8(unzlibSync(bytes(PHONETICS))))))
const demo = ['The First Outage', 'A Clear Update', 'After the Fix']
const sample = [
  `At nine on Monday morning, the first ticket landed in my queue. A user could sign in to the company network, but every file she opened took almost a minute to load.

“Before we try to fix anything,” Maya said, “what can we do to mitigate the impact on the team?”

I asked the user to open a local file. It loaded instantly. That helped us rule out a problem with her laptop. Then a second ticket came in from the same office.

We had a choice. We could wait for the network team to identify the root cause, or give people a temporary workaround while we investigated.`,
  `I sent a short update to the team. “The shared drive is slow for users in the west office. Please use the backup portal for now. I’ll follow up on this by ten.”

Maya asked me to escalate the incident. I attached the timestamps and a list of affected devices. The network engineer noticed a sudden increase in latency after a configuration change.`,
  `The engineer decided to roll back the change. Within minutes, the shared drive was responding normally again.

Before closing the ticket, I called the first user. She opened the same file in two seconds. I documented the workaround and added a reminder to verify performance after the next deployment.`,
]
let pages = sample,
  book = 'On Call  /  Field Notes',
  pos = 0,
  timer,
  idx,
  selected,
  undo,
  lex = []
const notify = (t) => {
  clearTimeout(timer)
  $('notice').textContent = t
  $('notice').hidden = false
  timer = setTimeout(() => ($('notice').hidden = true), 3200)
}
const host = window.chrome?.webview
try {
  lex = JSON.parse(localStorage.getItem('lexis1') || '[]')
} catch {
  notify('临时模式，请及时导出 CSV')
}
function persist() {
  try {
    localStorage.setItem('lexis1', JSON.stringify(lex))
  } catch {
    notify('保存空间不足，请及时导出 CSV')
  }
  if (host) host.postMessage({ type: 'backup', entries: lex })
  list()
}
const norm = (s) =>
  s.toLowerCase().replaceAll('’', "'").trim().replace(/\s+/g, ' ')
const manager = createManager(dictionary, norm)
function occurrences(e) {
  return e.forms?.length
    ? e.forms
    : [
        {
          form: e.word,
          label: '',
          context: e.context,
          book: e.book,
          page: e.page,
          count: e.count,
        },
      ]
}
function summary(e) {
  return [...new Set(occurrences(e).map((o) => o.form + ' ' + o.label))].join(
    ' · ',
  )
}
function detail(e) {
  const panel = $('history')
  panel.replaceChildren()
  if (e.ipa || ipa.has(e.word)) {
    const label = document.createElement('div')
    label.textContent = '美式参考 /' + (e.ipa || ipa.get(e.word)) + '/'
    panel.append(label)
  }
  const table = paradigm(e.word, e.forms)
  if (table) {
    const forms = document.createElement('div')
    forms.className = 'conjugations'
    for (const [type, value] of table) {
      const name = document.createElement('small'),
        v = document.createElement('b')
      name.textContent = type
      v.textContent = value
      forms.append(name, v)
    }
    panel.append(forms)
  }
  for (const o of occurrences(e)) {
    const row = document.createElement('div')
    row.className = 'exampleRow'
    row.innerHTML = '<strong></strong><div></div><small></small>'
    row.firstChild.textContent =
      o.form + ' · ' + (o.label || '原文') + ' · ' + o.count + ' 次'
    row.children[1].textContent = o.context
    row.lastChild.textContent = o.book + ' · ' + o.page
    panel.append(row)
  }
  panel.scrollTop = 0
}
function list() {
  const keys = new Set(
    lex.flatMap((e) => [e.word, ...occurrences(e).map((o) => norm(o.form))]),
  )
  document
    .querySelectorAll('w')
    .forEach((w) => w.classList.toggle('saved', keys.has(norm(w.textContent))))
  document
    .querySelectorAll('.count')
    .forEach((x) => (x.textContent = lex.length))
  $('empty').hidden = !!lex.length
  updateTransfer()
  const scroll = $('items').scrollTop
  $('items').replaceChildren()
  lex.forEach((e, i) => {
    const row = document.createElement('div')
    row.className = 'row item'
    row.innerHTML =
      '<button class="plain"><span class="wordline"><b></b><span class="lookups"></span></span><small></small></button><button type="button" class="deleteWord">×</button>'
    row.querySelector('b').textContent = e.word
    row.querySelector('small').textContent = e.meaning || '点击补充释义'
    row.querySelector('.lookups').textContent = e.count + ' 次'
    if (
      e.forms?.some(
        (x) =>
          norm(x.form) !== e.word ||
          x.label.includes('分词') ||
          x.label.includes('过去式'),
      )
    ) {
      const tag = document.createElement('div')
      tag.className = 'inflection'
      tag.textContent = summary(e)
      row.firstChild.insertBefore(tag, row.querySelector('small'))
    }
    row.lastChild.title = '删除 ' + e.word
    row.lastChild.setAttribute('aria-label', row.lastChild.title)
    row.lastChild.onclick = () => deleteEntry(i)
    row.firstChild.onclick = () => {
      idx = i
      $('word').textContent = e.word
      $('def').value = e.meaning
      detail(e)
      $('edit').showModal()
    }
    $('items').append(row)
  })
  $('items').scrollTop = scroll
}
const removed = []
let deletionTimer
function deletionNotice() {
  clearTimeout(deletionTimer)
  const last = removed.at(-1)
  $('deleted').hidden = !last
  if (!last) return
  $('removedWord').textContent = '已删除 ' + last.entry.word
  deletionTimer = setTimeout(() => {
    $('deleted').hidden = true
  }, 6000)
}
function deleteEntry(index) {
  const entry = lex[index]
  if (!entry) return
  undo = null
  $('pop').hidden = true
  removed.push({ entry, index })
  if (removed.length > 30) removed.shift()
  lex.splice(index, 1)
  persist()
  deletionNotice()
}
function restoreWord() {
  const last = removed.pop()
  if (!last) return
  undo = null
  $('pop').hidden = true
  const duplicate = lex.findIndex((e) => e.word === last.entry.word)
  if (duplicate >= 0) lex.splice(duplicate, 1)
  lex.splice(last.index, 0, last.entry)
  persist()
  deletionNotice()
}
on('restoreWord', restoreWord)
on('remove', () => {
  $('edit').close()
  deleteEntry(idx)
})
on('save', () => {
  undo = null
  lex[idx].manual = true
  lex[idx].meaning = $('def').value.trim()
  $('edit').close()
  persist()
})
function renderWords(p, line) {
  p.replaceChildren()
  for (const s of line.split(/([a-zA-Z]+(?:[-’'][a-zA-Z]+)*)/g)) {
    if (/^[a-zA-Z]/.test(s)) {
      const w = document.createElement('w')
      w.textContent = s
      p.append(w)
    } else p.append(s)
  }
}
let readingFont = ''
let pdf = null,
  zoom = 1,
  ticket = 0,
  task,
  resizeTimer
const panel = $('text')
function changePDF(doc) {
  ticket++
  task?.cancel()
  task = null
  if (pdf) pdf.destroy().catch(console.warn)
  pdf = doc
  zoom = 1
  document.body.classList.toggle('pdf', !!doc)
  $('minus').textContent = doc ? '−' : 'A−'
  $('plus').textContent = doc ? '+' : 'A+'
  $('jump').max = doc?.numPages || 1
}
function jump() {
  const n = Number($('jump').value)
  if (pdf && Number.isInteger(n) && n > 0 && n <= pdf.numPages) {
    pos = n - 1
    render()
  } else $('jump').value = pos + 1
}
$('jump').onkeydown = (e) => {
  if (e.key === 'Enter') {
    jump()
    e.target.blur()
  }
}
$('jump').onfocus = (e) => e.target.select()
on('goPage', jump)
on('fit', () => {
  zoom = 1
  drawPDF()
})
const flow = $('flow')
let part = 0, parts = 1, lastSize = '', anchor = null
function panelSize() {
  return panel.clientWidth + 'x' + panel.clientHeight
}
let progressKey = null
function showPart(target) {
  const gap = parseFloat(getComputedStyle(flow).columnGap) || 0
  const frame = flow.getBoundingClientRect()
  const stride = frame.width + gap
  parts = pdf || !stride ? 1 : Math.max(1, Math.round((flow.scrollWidth + gap) / stride))
  // Reflow around the first visible word when the reading area changes.
  const preserveAnchor = !pdf && target == null && anchor?.isConnected && stride
  if (preserveAnchor) {
    target = Math.floor((anchor.getBoundingClientRect().left - frame.left + flow.scrollLeft + 1) / stride)
  }
  part = Math.max(0, Math.min(target ?? part, parts - 1))
  flow.scrollLeft = part * stride
  if (!preserveAnchor) anchor = null
  if (!pdf && !anchor && part > 0) {
    for (const word of panel.querySelectorAll('w')) {
      const left = word.getBoundingClientRect().left
      if (left >= frame.left - 1 && left < frame.right) {
        anchor = word
        break
      }
    }
  }
  $('page').textContent = (pos + 1) + ' / ' + pages.length +
    (parts > 1 ? ' · ' + (part + 1) + '/' + parts : '')
  $('fill').style.width = ((pos + (part + 1) / parts) * 100) / pages.length + '%'
  $('prev').disabled = pos === 0 && part === 0
  if (progressKey) {
    try { localStorage.setItem(progressKey, JSON.stringify({ pos, part })) } catch {}
  }
  $('next').disabled = pos === pages.length - 1 && part === parts - 1
}
function turn(step) {
  if ($(step < 0 ? 'prev' : 'next').disabled) return
  getSelection()?.removeAllRanges()
  $('pop').hidden = true
  if (!pdf && part + step >= 0 && part + step < parts) {
    showPart(part + step)
    return
  }
  pos += step
  render(step < 0 ? Infinity : 0)
}
new ResizeObserver(() => {
  if (!pdf) {
    if (pages.length) showPart()
    return
  }
  clearTimeout(resizeTimer)
  resizeTimer = setTimeout(() => {
    if (pdf && lastSize !== panelSize()) drawPDF()
  }, 90)
}).observe(flow)
async function drawPDF() {
  const id = ++ticket,
    doc = pdf,
    index = pos + 1
  task?.cancel()
  task = null
  $('pop').hidden = true
  $('fit').textContent = zoom === 1 ? '整页' : Math.round(zoom * 100) + '%'
  $('jump').value = index
  $('total').textContent = '/ ' + doc.numPages
  const box = document.createElement('div'),
    canvas = document.createElement('canvas'),
    layer = document.createElement('div')
  box.className = 'sheet'
  layer.className = 'textLayer'
  panel.textContent = '正在加载第 ' + index + ' 页…'
  try {
    const page = await doc.getPage(index)
    if (id !== ticket) return
    lastSize = panelSize()
    const scale = pageScale(panel.clientWidth, panel.clientHeight, page.getViewport({ scale: 1 }), zoom)
    const viewport = page.getViewport({ scale })
    const { width, height } = viewport
    const ratio = Math.min(
      Math.max(devicePixelRatio, 2),
      Math.sqrt(16000000 / (width * height)),
      8192 / Math.max(width, height),
    )
    box.style.width = width + 'px'
    box.style.height = height + 'px'
    box.style.setProperty('--scale-factor', scale)
    canvas.width = Math.ceil(width * ratio)
    canvas.height = Math.ceil(height * ratio)
    box.append(canvas, layer)
    task = page.render({
      canvasContext: canvas.getContext('2d'),
      viewport,
      transform: [ratio, 0, 0, ratio, 0, 0],
    })
    await task.promise
    if (id !== ticket) return
    task = null
    panel.replaceChildren(box)
    panel.scrollTo(0, 0)
    const content = await page.getTextContent()
    if (id !== ticket) return
    const edges = await boundaries(doc,index,content.items)
    if (id !== ticket) return
    const textLayer = new TextLayer({
      textContentSource: content,
      container: layer,
      viewport,
    })
    await textLayer.render()
    if (id !== ticket) return
    const spans = textLayer.textDivs
    let raw = '',
      offsets = [],
      previous
    for (const span of spans) {
      const box = span.getBoundingClientRect()
      if (previous) {
        const h = Math.max(previous.height, box.height)
        const dy = Math.abs(box.top - previous.top)
        const separate =
          dy > 1.65 * h ||
          (dy < h * 0.55 && box.left - previous.right > h * 1.6) ||
          (dy >= h * 0.55 && Math.abs(box.height - previous.height) > 0.23 * h)
        if (separate) raw += '\n'
        else if (dy >= h * 0.55 && raw.endsWith('-') && /^[a-z]/.test(span.textContent))
          raw += '\u00ad'
        else if (dy >= h * 0.55 || box.left - previous.right > 0.2 * h)
          raw += ' '
      }
      offsets.push(raw.length)
      raw += span.textContent
      if (span.textContent.trim()) previous = box
    }
    const sentences = segment.segment(raw)
    spans.forEach((span, i) => {
      const line = span.textContent
      // Transparent spaces may overlap the last pixel of the previous word.
      if (!line.trim()) span.style.pointerEvents = "none"
      if (!/[a-z]/i.test(line)) return
      renderWords(span, line)
      let offset = offsets[i]
      for (const child of span.childNodes) {
        if (child.nodeType === 1)
          child.dataset.after = raw.slice(
            offset + child.textContent.length,
            offset + child.textContent.length + 60,
          )
        if (child.nodeType === 1)
          child.dataset.before = raw.slice(Math.max(0, offset - 90), offset)
        if (child.nodeType === 1)
          child.dataset.context =
            extend(sentences.containing(offset)?.segment || line, edges)
        offset += child.textContent.length
      }
    })
    if (!raw.trim()) notify('本页没有文字层，可看原页，无法点词')
    list()
    page.cleanup()
  } catch (e) {
    if (id !== ticket) return
    console.warn(e)
    if (!panel.contains(canvas))
      panel.textContent = '此页显示失败，请切换页码或重新打开文件。'
    else notify('此页文字层不可用，已保留原页')
  }
}

function render(target = 0) {
  $('pop').hidden = true
  panel.style.fontSize = pdf ? '' : readingFont
  $('book').textContent = book
  renderWords($('title'), pages === sample ? demo[pos] : '')
  $('chapter').textContent =
    (pages === sample ? 'CHAPTER  ' : 'PAGE  ') +
    String(pos + 1).padStart(2, '0')
  $('tip').hidden = pages !== sample || pos !== 0 || lex.length > 0
  if (pdf) {
    showPart(0)
    drawPDF()
    return
  }
  $('text').replaceChildren()
  for (const line of pages[pos].split(/\n+/)) {
    let p = document.createElement('p')
    renderWords(p, line)
    $('text').append(p)
  }
  list()
  showPart(target)
}
const segment = new Intl.Segmenter('en', { granularity: 'sentence' })
function capture(word, node, rect, mode = 'auto') {
  const raw = norm(word)
  if (!raw) return
  if (raw.length > 100) return notify('请选择更短的短语')
  const p = node.parentElement,
    r = document.createRange()
  r.selectNodeContents(p)
  r.setEndBefore(node)
  const context =
    node.dataset.context ||
    segment
      .segment(p.textContent)
      .containing(r.toString().length)
      ?.segment.trim() ||
    p.textContent
  const before = node.dataset.before ?? r.toString()
  const after =
    node.dataset.after ??
    p.textContent.slice(before.length + node.textContent.length)
  const info = analyze(raw, before, after, mode)
  const key = info.base
  const old = lex.find((e) => e.word === key)
  removed.length = 0
  deletionNotice()
  undo = lex
  const hits = manager.lookup(key)
  if (!hits.length && key !== raw) hits.push(...manager.lookup(raw))
  const custom =
    old?.manual ||
    (!old?.auto && old?.meaning && old.meaning !== dictionary.get(key))
  const hint = !custom && hits[0]?.id === 'base' ? sense(key, context) : null
  if (hint) hits.unshift({ name: '语境提示 · 规则匹配', value: hint.meaning })
  const meaning = custom ? old.meaning : hits[0]?.value || old?.meaning || ''
  const entry = old
    ? { ...old, auto: !custom, meaning, count: old.count + 1 }
    : { word: key, meaning, auto: true, context, book, page: pos + 1, count: 1 }
  entry.ipa = ipa.get(key) || old?.ipa || ''
  entry.usage = hint?.usage || ''
  const records = old ? occurrences(old).map((o) => ({ ...o })) : []
  const appearance = {
    form: word,
    label: info.label,
    context,
    book,
    page: pos + 1,
    count: 1,
  }
  const same = records.find(
    (o) =>
      o.form === word &&
      o.label === info.label &&
      o.context === context &&
      o.page === pos + 1 &&
      o.book === book,
  )
  if (same) same.count++
  else records.push(appearance)
  entry.forms = records
  entry.ExportedAt ??= null
  if (custom || (!hits.length && meaning))
    hits.unshift({ name: custom ? '我的释义' : '原收藏释义', value: meaning })
  lex = [entry, ...lex.filter((e) => e !== old)]
  persist()
  $('tip').hidden = true
  if (!pdf) showPart()
  selected = key
  $('phonetic').textContent = entry.ipa ? '美式参考 /' + entry.ipa + '/' : ''
  const display = $('clickedForm')
  display.textContent = info.label ? word + ' · ' + info.label : ''
  display.hidden = !info.label
  const alt = $('literal')
  const alternative = info.alternative
  alt.hidden = alternative === raw
  alt.textContent = key === raw ? '改存为 ' + alternative : '保留原词 ' + word
  function revise(next) {
    if (!undo) return
    lex = undo
    capture(word, node, node.getBoundingClientRect(), next)
  }
  alt.onclick = () => revise(key === raw ? 'base' : 'literal')
  const change = $('partOfSpeech')
  change.hidden = !info.switchTo || mode === 'literal'
  change.textContent =
    info.switchTo === 'noun' ? '改为名词复数' : '改为动词三单'
  change.onclick = () => revise(info.switchTo)
  $('term').textContent = key
  manager.show($('meaning'), hits)
  if (!hits.length) $('meaning').textContent = '离线词典未收录，已保存原句。'
  $('status').textContent = old
    ? '✓ 已收藏 · 查询 ' + entry.count + ' 次'
    : '✓ 已加入词库'
  const pop = $('pop')
  pop.hidden = false
  pop.style.left =
    Math.max(6, Math.min(innerWidth - pop.offsetWidth - 8, rect.left - 20)) +
    'px'
  pop.style.top =
    Math.max(
      6,
      rect.bottom + pop.offsetHeight + 14 > innerHeight
        ? rect.top - pop.offsetHeight - 9
        : rect.bottom + 9,
    ) + 'px'
}
let selectionTimer
function phrase() {
  const sel = getSelection()
  if (!sel.rangeCount || sel.isCollapsed) return false
  const range = sel.getRangeAt(0)
  const root = [$('title'), $('text')].find((el) =>
    el.contains(range.commonAncestorContainer),
  )
  if (!root) return false
  const words = sel
    .toString()
    .trim()
    .replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, '')
  const node = [...root.querySelectorAll('w')].find((w) =>
    range.intersectsNode(w),
  )
  if (!node || !words) return false
  const rect = range.getBoundingClientRect()
  sel.removeAllRanges()
  capture(words, node, rect)
  return true
}
document.addEventListener('selectionchange', () => {
  clearTimeout(selectionTimer)
  if (!getSelection().isCollapsed) selectionTimer = setTimeout(phrase, 850)
})
for (const id of ['title', 'text'])
  on(id, (e) => {
    if (phrase()) return
    if (e.target.tagName === 'W')
      capture(e.target.textContent, e.target, e.target.getBoundingClientRect())
  })
on('dismiss', () => ($('pop').hidden = true))
on('undo', () => {
  if (undo) {
    lex = undo
    undo = null
    persist()
    $('pop').hidden = true
  }
})
on('sound', () => {
  if (!window.speechSynthesis) return notify('此环境不支持朗读')
  const u = new SpeechSynthesisUtterance(selected)
  speechSynthesis.cancel()
  u.lang = 'en-US'
  const voice = speechSynthesis.getVoices().find(v => v.lang === 'en-US' && v.localService)
  if (voice) u.voice = voice
  u.onerror = () => notify('无法调用系统语音')
  speechSynthesis.speak(u)
})
document.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('#pop')) $('pop').hidden = true
  if (!e.target.closest('aside,dialog,#toggle,#deleted'))
    document.body.classList.remove('show')
})
installShortcuts(turn, notify)
document.addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]')) return
  if (e.key === 'Escape') $('pop').hidden = true
  if ((e.ctrlKey || e.metaKey) && e.key === 'z') {
    e.preventDefault()
    if (removed.length) restoreWord()
    else $('undo').click()
  }
})
on('theme', () => document.body.classList.toggle('dark'))
on('toggle', () =>
  document.body.classList.toggle(innerWidth <= 880 ? 'show' : 'hide'),
)
on('close', () => $('toggle').click())
for (const [id, n] of [
  ['minus', -1],
  ['plus', 1],
])
  on(id, () => {
    if (pdf) {
      zoom = Math.min(4, Math.max(0.5, zoom + n * 0.25))
      drawPDF()
      return
    }
    readingFont = $('text').style.fontSize =
      Math.max(
        15,
        Math.min(32, parseFloat(getComputedStyle($('text')).fontSize) + n),
      ) + 'px'
    showPart()
  })
on('prev', () => turn(-1))
on('next', () => turn(1))
on('home', () => {
  progressKey = null
  changePDF(null)
  book = 'On Call  /  Field Notes'
  pages = sample
  pos = 0
  render()
})
let saving = false
function updateTransfer() {
  const n = lex.filter((e) => e.ExportedAt == null).length
  $('export').textContent = '导出新词 · ' + n
  $('export').disabled = saving || !n
  $('exportAll').disabled = $('full').disabled = saving || !lex.length
  $('restore').disabled = saving
}
function commitTransfer(next) {
  // Validate storage capacity before changing the live list or replacing the native snapshot.
  localStorage.setItem('lexis1', JSON.stringify(next))
  lex = next
  undo = null
  removed.length = 0
  deletionNotice()
  $('pop').hidden = true
  if (host) host.postMessage({ type: 'backup', entries: lex })
  list()
}
async function transfer(kind) {
  if (saving) return
  saving = true
  updateTransfer()
  let written = false
  try {
    const backup = kind === 'backup'
    const entries = lex.filter((e) => kind !== 'new' || e.ExportedAt == null)
    if (!entries.length) return
    const data = backup
      ? JSON.stringify(
          { format: 'LexisVocabulary', version: 1, entries },
          null,
          2,
        )
      : cards(entries, ipa)
    const saved = await saveFile(host, data, backup ? 'json' : 'csv')
    if (!saved) return notify('未标记为已导出')
    if (backup)
      return notify(
        saved === 'requested' ? '已请求下载 JSON 备份' : '已保存完整生词备份',
      )
    written = true
    const stamp = new Date().toISOString(),
      chosen = new Set(entries)
    commitTransfer(
      lex.map((e) => (chosen.has(e) ? { ...e, ExportedAt: stamp } : e)),
    )
    notify('已导出 ' + entries.length + ' 张卡片')
  } catch (e) {
    notify(
      written
        ? '文件已保存，但无法记录导出状态。请先备份。'
        : '保存失败 · ' + e.message,
    )
  } finally {
    saving = false
    updateTransfer()
  }
}
on('export', () => transfer('new'))
on('exportAll', () => transfer('all'))
on('full', () => transfer('backup'))
on('restore', () => $('restoreFile').click())
$('restoreFile').onchange = async (event) => {
  const file = event.target.files[0]
  event.target.value = ''
  if (!file || saving) return
  saving = true
  updateTransfer()
  try {
    const incoming = await restore(file)
    const next = merge(lex, incoming)
    const added = next.length - lex.length
    if (
      lex.length &&
      !confirm(
        '新增 ' +
          added +
          ' 个词，合并同名词的例句和导出记录。已有释义优先。继续吗？',
      )
    )
      return
    commitTransfer(next)
    notify('已恢复 · 当前 ' + next.length + ' 个生词')
  } catch (e) {
    notify(
      e.name === 'QuotaExceededError'
        ? '空间不足，未覆盖原生词本。'
        : '恢复失败 · ' + e.message,
    )
  } finally {
    saving = false
    updateTransfer()
  }
}
function extract(html) {
  const t = document.createElement('template')
  t.innerHTML = html
  t.content
    .querySelectorAll('style,script,title,svg')
    .forEach((n) => n.remove())
  t.content
    .querySelectorAll('br,p,li,div,h1,h2,h3,tr')
    .forEach((n) => n.after('\n'))
  return t.content.textContent.replace(/[ \t]+/g, ' ').trim()
}
function chunks(txt) {
  let acc = '',
    arr = []
  for (const { segment: s } of segment.segment(txt)) {
    if (acc.length + s.length > 1700 && acc.trim()) {
      arr.push(acc.trim())
      acc = ''
    }
    acc += s
    while (acc.length > 4000) {
      arr.push(acc.slice(0, 4000))
      acc = acc.slice(4000)
    }
  }
  if (acc.trim()) arr.push(acc.trim())
  return arr
}
async function parse(f) {
  if (f.size > 50000000) throw Error('原型仅支持 50 MB 以内文件')
  const data = new Uint8Array(await f.arrayBuffer())
  switch (f.name.toLowerCase().split('.').pop()) {
    case 'pdf': {
      GlobalWorkerOptions.workerSrc ||= URL.createObjectURL(
        new Blob([bytes(WORKER)], { type: 'text/javascript' }),
      )
      return await getDocument({
        data,
        isEvalSupported: false,
        useSystemFonts: true,
      }).promise
    }
    case 'epub': {
      let size = 0
      const files = unzipSync(data, {
        filter: (x) => {
          if (!/\.(xml|opf|html?|xhtml)$/i.test(x.name)) return false
          size += x.originalSize
          if (size > 60000000) throw Error('解压内容过大')
          return true
        },
      })
      const xml = (path) =>
        new DOMParser().parseFromString(
          strFromU8(files[path]),
          'application/xml',
        )
      const path = xml('META-INF/container.xml')
          .querySelector('rootfile')
          .getAttribute('full-path'),
        opf = xml(path)
      const manifest = new Map(
        [...opf.querySelectorAll('manifest item')].map((x) => [
          x.id,
          x.getAttribute('href'),
        ]),
      )
      return [...opf.querySelectorAll('spine itemref')].flatMap((x) => {
        const href = manifest.get(x.getAttribute('idref')),
          name = decodeURIComponent(
            new URL(href, 'https://book.local/' + path).pathname.slice(1),
          )
        return files[name] ? chunks(extract(strFromU8(files[name]))) : []
      })
    }
    case 'mobi': {
      const m = await initMobiFile(f)
      try {
        return m
          .getSpine()
          .flatMap((s) => chunks(extract(m.loadChapter(s.id)?.html || '')))
      } finally {
        m.destroy()
      }
    }
    case 'txt':
      return chunks(strFromU8(data))
    default:
      throw Error('不支持该文件格式')
  }
}
async function start(file) {
  $('error').textContent = '正在排版…'
  $('read').disabled = $('file').disabled = true
  try {
    const result = file ? await parse(file) : chunks($('paste').value)
    if (!result.numPages && !result.length) throw Error('没有找到可阅读的文字')
    changePDF(result.numPages ? result : null)
    pages = pdf ? new Array(pdf.numPages) : result
    progressKey = file ? 'lexis.position.' + JSON.stringify([file.name,file.size,file.lastModified]) : null
    let saved
    try { if (progressKey) saved = JSON.parse(localStorage.getItem(progressKey)) } catch {}
    pos = Number.isInteger(saved?.pos) ? Math.max(0, Math.min(pages.length-1, saved.pos)) : 0
    book = file?.name || '粘贴的内容'
    $('load').close()
    render(Number.isInteger(saved?.part) ? saved.part : 0)
  } catch (e) {
    $('error').textContent =
      '无法打开，请检查文件格式、加密状态和文字层。 ' + e.message
  } finally {
    $('read').disabled = $('file').disabled = false
    $('file').value = ''
  }
}
on('open', () => {
  $('error').textContent = ''
  $('load').showModal()
})
on('read', () => start())
$('file').onchange = (e) => {
  if (e.target.files[0]) start(e.target.files[0])
}
manager.ready.then(render)
