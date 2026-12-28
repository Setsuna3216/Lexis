import { readDict } from './formats.js'
export function createManager(dictionary, norm) {
  const $ = (id) => document.getElementById(id)
  const builtin = {
    id: 'base',
    name: '内置英汉词典',
    enabled: true,
    count: dictionary.size,
  }
  let sources = [builtin],
    db,
    busy = false
  const maps = new Map([['base', dictionary]])
  function message(t, error = false) {
    $('dictMessage').textContent = t
    $('dictMessage').classList.toggle('bad', error)
  }
  function lookup(word) {
    const key = norm(word),
      hits = []
    for (const src of sources) {
      if (!src.enabled) continue
      const value = maps.get(src.id)?.get(key)
      if (value) hits.push({ id: src.id, name: src.name, value })
    }
    return hits
  }
  function show(el, rows) {
    el.replaceChildren()
    for (const row of rows) {
      const title = document.createElement('small'),
        body = document.createElement('div')
      title.textContent = row.name
      body.textContent = row.value
      el.append(title, body)
    }
    el.scrollTop = 0
  }
  function search() {
    const key = norm($('query').value)
    const hits = lookup(key)
    show($('matches'), hits)
    if (key && !hits.length)
      $('matches').textContent = '已启用的词典中没有找到该词。'
  }
  function draw() {
    $('dictRows').replaceChildren()
    sources.forEach((src, i) => {
      const row = document.createElement('div')
      row.className = 'row'
      row.innerHTML =
        '<div class="grow"><b class="cut"></b><small></small></div>'
      row.querySelector('b').textContent = src.name
      row.querySelector('b').title = src.name
      row.querySelector('small').textContent =
        src.count.toLocaleString() + ' 词条'
      function action(text, title, fn, disabled = false) {
        const b = document.createElement('button')
        b.className = 'plain'
        b.textContent = text
        b.title = title
        b.setAttribute('aria-label', title + ' ' + src.name)
        b.disabled = disabled || busy
        b.onclick = fn
        row.append(b)
        return b
      }
      const toggle = action(src.enabled ? '已启用' : '已停用', '切换', () =>
        commit(
          sources.map((s) => (s === src ? { ...s, enabled: !s.enabled } : s)),
        ),
      )
      toggle.setAttribute('role', 'switch')
      toggle.setAttribute('aria-checked', String(src.enabled))
      function move(step) {
        const next = sources.slice()
        next.splice(i, 1)
        next.splice(i + step, 0, src)
        commit(next)
      }
      action('↑', '上移', () => move(-1), !i)
      action('↓', '下移', () => move(1), i === sources.length - 1)
      if (src.id !== 'base')
        action('×', '移除', () => {
          if (confirm('移除「' + src.name + '」？已收藏的生词和释义会保留。'))
            commit(
              sources.filter((s) => s !== src),
              null,
              src.id,
              '已移除词典。',
            )
        })
      $('dictRows').append(row)
    })
    $('importDict').disabled = busy || !db
    search()
  }
  async function commit(next, add, drop, info = '设置已保存。') {
    if (!db || busy) return
    busy = true
    draw()
    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction('dicts', 'readwrite'),
          store = tx.objectStore('dicts')
        tx.oncomplete = resolve
        tx.onabort = () => reject(tx.error)
        if (add) store.put(add.map, add.id)
        if (drop) store.delete(drop)
        store.put(next, 'order')
      })
      if (add) maps.set(add.id, add.map)
      if (drop) maps.delete(drop)
      sources = next
      message(info)
    } catch {
      message('本地保存失败，请检查剩余空间。原词典未变更。', true)
    } finally {
      busy = false
      draw()
    }
  }
  const ready = new Promise((resolve, reject) => {
    const req = indexedDB.open('LexisDictionaries', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('dicts')
    req.onerror = reject
    req.onsuccess = () => {
      const conn = req.result,
        tx = conn.transaction('dicts'),
        store = tx.objectStore('dicts'),
        order = store.get('order')
      tx.onabort = reject
      order.onsuccess = () => {
        const list = order.result || [builtin]
        for (const item of list) {
          if (item.id === 'base') {
            item.count = dictionary.size
            continue
          }
          const q = store.get(item.id)
          q.onsuccess = () => maps.set(item.id, q.result)
        }
        tx.oncomplete = () => {
          sources = list
          db = conn
          resolve()
        }
      }
    }
  })
    .catch(() =>
      message('本地数据库不可用，请在桌面浏览器普通窗口打开。', true),
    )
    .finally(draw)
  $('manage').onclick = () => {
    $('pop').hidden = true
    draw()
    $('manager').showModal()
  }
  $('endManage').onclick = () => $('manager').close()
  $('query').oninput = search
  $('tryWord').onclick = search
  $('example').onclick = () => {
    const a = document.createElement('a')
    a.download = 'Lexis-template.csv'
    a.href = URL.createObjectURL(
      new Blob(
        ['\uFEFFWord,Meaning\r\nserver,服务器\r\nfollow up on,跟进处理\r\n'],
        { type: 'text/csv;charset=utf-8' },
      ),
    )
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 10000)
  }
  $('importDict').onclick = () => $('dictFile').click()
  $('dictFile').onchange = async (e) => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file || busy) return
    const existing = sources.find(
      (s) => s.id !== 'base' && s.name === file.name,
    )
    if (existing && !confirm('已导入同名词典，是否用新文件替换？')) return
    message('正在导入…')
    busy = true
    draw()
    try {
      const { map, skipped, duplicates } = await readDict(file, norm)
      const id = existing?.id || crypto.randomUUID()
      const item = { id, name: file.name, count: map.size, enabled: true }
      busy = false
      await commit(
        existing
          ? sources.map((s) => (s === existing ? item : s))
          : [item, ...sources],
        { id, map },
        null,
        '已导入 ' +
          map.size.toLocaleString() +
          ' 个词条。' +
          (skipped ? '跳过 ' + skipped + ' 行。' : '') +
          (duplicates ? '重复 ' + duplicates + ' 行，保留最后一条。' : ''),
      )
    } catch (e) {
      message('导入失败 · ' + e.message, true)
    } finally {
      busy = false
      draw()
    }
  }
  return { lookup, show, ready }
}
