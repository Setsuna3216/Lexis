const storageKey = 'lexis.pageKeys.v1'
export const defaults = ['ArrowLeft', '', 'ArrowRight', '']
const labels = {
  ArrowLeft: '← 左方向键', ArrowRight: '→ 右方向键',
  ArrowUp: '↑ 上方向键', ArrowDown: '↓ 下方向键',
  Space: '空格', Mouse1: '鼠标中键', Mouse3: '后侧键 · M4', Mouse4: '前侧键 · M5',
}
const name = code => labels[code] || code.replace(/^(Key|Digit)/, '') || '＋ 添加'
const allowed = /^(Arrow(Left|Right|Up|Down)|PageUp|PageDown|Home|End|Space|Key[A-Z]|Digit[0-9]|Numpad[0-9]|F([1-9]|1[0-9]|2[0-4])|Mouse[134]|Bracket(Left|Right)|Comma|Period|Minus|Equal|Slash)$/
const mouse = button => 'Mouse' + button

export function validKeys(keys) {
  if (!Array.isArray(keys) || keys.length !== 4 || !keys[0] || !keys[2]) return false
  const assigned = keys.filter(Boolean)
  return keys.every(k => typeof k === 'string' && (!k || allowed.test(k))) &&
    new Set(assigned).size === assigned.length
}
export function stepFor(keys, code) {
  const i = code ? keys.indexOf(code) : -1
  return i < 0 ? 0 : i < 2 ? -1 : 1
}

export function installShortcuts(turn, notify) {
  const $ = id => document.getElementById(id)
  const dialog = $('shortcuts')
  let keys = defaults.slice(), draft, recording = -1
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey))
    if (validKeys(saved)) keys = saved
  } catch { /* Defaults remain usable in private browsing. */ }

  const buttons = [...dialog.querySelectorAll('[data-slot]')]
  function updateHints() {
    for (const [offset, id, label] of [[0,'prev','上一页'],[2,'next','下一页']]) {
      const pair = keys.slice(offset,offset + 2).filter(Boolean)
      $(id).title = label + ' · ' + pair.map(name).join(' / ')
      $(id).setAttribute('aria-keyshortcuts', pair.filter(code => !code.startsWith('Mouse'))
        .map(code => code.replace(/^(Key|Digit)/, '')).join(' '))
    }
  }
  function paint(message = '点击一个键位，再按键盘或鼠标侧键。') {
    buttons.forEach((button,i) => {
      button.textContent = i === recording ? '等待按键…' : name(draft[i])
      button.setAttribute('aria-pressed',String(i === recording))
      button.setAttribute('aria-label',(i < 2 ? '上一页' : '下一页') +
        (i % 2 ? '备用键 ' : '主键 ') + button.textContent)
    })
    $('keyHint').textContent = message
    $('saveKeys').disabled = recording !== -1
  }
  function assign(code) {
    if (!allowed.test(code)) return paint('请按单个字母、数字、方向键、PageUp / PageDown、鼠标中键或侧键。')
    if (draft.some((value,i) => i !== recording && value === code))
      return paint('这个按键已经被占用，请换一个键，或按 Esc 取消。')
    draft[recording] = code
    recording = -1
    paint('已识别 '+name(code)+'。点击保存后生效。')
  }
  $('keySettings').onclick = () => {
    $('pop').hidden = true
    draft = keys.slice()
    recording = -1
    paint()
    dialog.showModal()
  }
  buttons.forEach((button,i) => button.onclick = () => {
    recording = i === recording ? -1 : i
    if (recording < 0) return paint()
    paint('按下要绑定的键。Esc 取消录入。')
  })
  for (const button of dialog.querySelectorAll('[data-clear]')) {
    button.onclick = () => { draft[Number(button.dataset.clear)] = ''; recording = -1; paint() }
  }
  $('sidePreset').onclick = () => {
    draft = ['ArrowLeft','Mouse3','ArrowRight','Mouse4']
    recording = -1
    paint('后退侧键翻上一页，前进侧键翻下一页。左右方向键仍然有效。')
  }
  $('swapKeys').onclick = () => {
    ;[draft[1],draft[3]] = [draft[3],draft[1]]
    recording = -1
    paint('已对调两个备用键。')
  }
  $('defaultKeys').onclick = () => {draft = defaults.slice(); recording = -1; paint('已恢复默认方向键，点击保存生效。')}
  $('cancelKeys').onclick = () => dialog.close()
  $('saveKeys').onclick = () => {
    if (!validKeys(draft)) return
    keys = draft.slice()
    updateHints()
    dialog.close()
    try {
      localStorage.setItem(storageKey,JSON.stringify(keys))
      notify('翻页快捷键已保存')
    } catch { notify('本地存储不可用，设置仅本次有效') }
  }
  updateHints()

  function intercept(e) { e.preventDefault(); e.stopImmediatePropagation() }
  function editing(e) {
    return document.querySelector('dialog[open]') || e.target?.isContentEditable ||
      e.target?.closest?.('input,textarea,select,[role="textbox"]')
  }
  window.addEventListener('keydown', e => {
    if (e.isComposing || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return
    if (dialog.open && recording >= 0) {
      intercept(e)
      if (e.repeat) return
      if (e.key === 'Escape') {recording = -1; paint(); return}
      assign(e.code || e.key)
      return
    }
    if (editing(e)) return
    const code = e.code || e.key
    if (code === 'Space' && e.target.closest?.('button:focus-visible')) return
    const step = stepFor(keys,code)
    if (!step) return
    intercept(e)
    if (!e.repeat) turn(step)
  },true)

  // Act once on mousedown. Cancel the matching release and auxiliary click too.
  const held = new Set()
  for (const type of ['mousedown','mouseup','auxclick']) {
    window.addEventListener(type,e => {
      if (![1,3,4].includes(e.button)) return
      const code = mouse(e.button)
      if (type !== 'mousedown') {
        if (held.has(code) || dialog.open || stepFor(keys,code)) intercept(e)
        if (type === 'auxclick') held.delete(code)
        return
      }
      held.delete(code)
      if (dialog.open) {
        intercept(e)
        held.add(code)
        if (recording >= 0) assign(code)
        return
      }
      const step = stepFor(keys,code)
      if (!step) return
      intercept(e)
      held.add(code)
      if (!editing(e)) turn(step)
    },true)
  }
}
