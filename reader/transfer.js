import Papa from 'papaparse'
import { paradigm } from './forms.js'
const key = (s) =>
  s.trim().replaceAll('’', "'").toLowerCase().replace(/\s+/g, ' ')
const csvCell = (s) =>
  '"' +
  String(s)
    .replace(/^(\s*[=+@-])/, "'$1")
    .replace(/\r\n?|\n/g, '\r\n')
    .replaceAll('"', '""') +
  '"'
const unique = (a) => [...new Set(a.filter(Boolean))]
const records = (e) =>
  e.forms?.length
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

export function cards(entries, ipa = new Map()) {
  const rows = ['Front,Back,Tag,Note']
  for (const e of entries) {
    const seen = records(e)
    const table = paradigm(e.word, seen)
    const lines = []
    const pronunciation = e.ipa || ipa.get(e.word)
    if (pronunciation) lines.push('美式参考 /' + pronunciation + '/')
    if (e.usage) lines.push('用法  ' + e.usage)
    const originals = unique(seen.filter(r => key(r.form) !== key(e.word))
      .map(r => [r.form, r.label].filter(Boolean).join(' ')))
    if (originals.length) lines.push('原文词形  ' + originals.join(' / '))
    if (table) for (const [type, value] of table)
      if (value !== e.word) lines.push(type + '  ' + value)
    for (const example of unique(
      seen.map((r) =>
        [
          r.context?.trim() ? '例句  ' + r.context.trim() : '',
          (r.book || r.page ? '来源  ' : '') + [r.book, r.page ? 'p. ' + r.page : ''].filter(Boolean).join(' · '),
        ]
          .filter(Boolean)
          .join('\n'),
      ),
    ))
      lines.push((lines.length ? '\n' : '') + example)
    rows.push(
      [e.word, e.meaning, 'English Vocabulary', lines.join('\n')]
        .map(csvCell)
        .join(','),
    )
  }
  return rows.join('\r\n') + '\r\n'
}

function fromCSV(text) {
  const result = Papa.parse(text, {
    header: true,
    delimiter: ',',
    skipEmptyLines: 'greedy',
  })
  const header =
    'Word,Meaning,Context,Source,Page,Lookups,OriginalForms,FormTypes,Examples'
  if (result.errors.length || result.meta.fields?.join(',') !== header)
    throw Error('请选择 Lexis 九列 CSV 或 JSON 生词备份。')
  return result.data.map((r) => {
    const word = r.Word,
      book = r.Source,
      page = Number(r.Page),
      count = Number(r.Lookups)
    const labels = r.FormTypes.split(' | ')
    const forms = r.Examples.split(/\r?\n(?=.{1,100}? \[.*? · \d+\] )/).map(
      (line) => {
        const match = line.match(/^(.+?) \[(.*?) · (\d+)\] ([\s\S]*)$/)
        if (!match)
          return {
            form: word,
            label: '',
            context: line || r.Context,
            book,
            page,
            count: 1,
          }
        const [, form, source, num, context] = match
        const label =
          labels
            .find((s) => s.startsWith(form + ' '))
            ?.slice(form.length + 1) || ''
        return {
          form,
          label,
          context,
          book: source,
          page: Number(num),
          count: 1,
        }
      },
    )
    if (forms.length === 1) forms[0].count = count
    return {
      word,
      meaning: r.Meaning,
      context: r.Context,
      book,
      page,
      count,
      manual: !!r.Meaning,
      forms,
      ExportedAt: null,
    }
  })
}

const validNumber = (n) => Number.isSafeInteger(n) && n >= 0
function validate(e) {
  const valid =
    e &&
    typeof e.word === 'string' &&
    key(e.word) &&
    typeof e.meaning === 'string' &&
    (e.ipa == null || typeof e.ipa === 'string') &&
    (e.usage == null || typeof e.usage === 'string') &&
    typeof e.context === 'string' &&
    typeof e.book === 'string' &&
    validNumber(e.page) &&
    validNumber(e.count) &&
    (e.ExportedAt == null ||
      (typeof e.ExportedAt === 'string' &&
        Number.isFinite(Date.parse(e.ExportedAt)))) &&
    (e.forms == null ||
      (Array.isArray(e.forms) &&
        e.forms.every(
          (o) =>
            o &&
            [o.form, o.label, o.context, o.book].every(
              (v) => typeof v === 'string',
            ) &&
            validNumber(o.page) &&
            validNumber(o.count),
        )))
  if (!valid) throw Error('备份中有无效词条，原生词本未更改。')
  return { ...e, word: key(e.word), ExportedAt: e.ExportedAt ?? null }
}
export async function restore(file) {
  const text = (await file.text()).replace(/^\uFEFF/, '')
  const value = /\.csv$/i.test(file.name) ? fromCSV(text) : JSON.parse(text)
  const entries = Array.isArray(value)
    ? value
    : value?.format === 'LexisVocabulary' && value.version === 1
      ? value.entries
      : null
  if (!Array.isArray(entries) || !entries.length)
    throw Error('未找到有效的 Lexis 生词备份。')
  return entries.map(validate)
}
export function merge(current, incoming) {
  const result = new Map(current.map((e) => [key(e.word), e]))
  for (const e of incoming) {
    const old = result.get(e.word)
    if (!old) {
      result.set(e.word, e)
      continue
    }
    const forms = new Map()
    for (const o of [...records(old), ...records(e)]) {
      const id = JSON.stringify([o.form, o.label, o.context, o.book, o.page])
      if (!forms.has(id) || forms.get(id).count < o.count) forms.set(id, o)
    }
    const times = [old.ExportedAt, e.ExportedAt].filter(Boolean).sort()
    const keep = old.meaning ? old : e
    result.set(e.word, {
      ...old,
      meaning: keep.meaning,
      manual: keep.manual,
      auto: keep.auto,
      count: Math.max(
        old.count,
        e.count,
        [...forms.values()].reduce((n, o) => n + o.count, 0),
      ),
      forms: [...forms.values()],
      ExportedAt: times.at(-1) ?? null,
    })
  }
  return [...result.values()]
}

export async function saveFile(host, content, type) {
  const csv = type === 'csv',
    name = csv ? 'Oblivionis.csv' : 'Lexis-backup.json'
  if (host) {
    const id = crypto.randomUUID()
    return new Promise((resolve, reject) => {
      const handler = ({ data }) => {
        if (data.id !== id) return
        host.removeEventListener('message', handler)
        if (data.error) reject(Error(data.error))
        else resolve(data.saved)
      }
      host.addEventListener('message', handler)
      host.postMessage({ id, type, content })
    })
  }
  const mime = csv ? 'text/csv' : 'application/json'
  if (window.showSaveFilePicker) {
    try {
      const handle = await window.showSaveFilePicker({
        suggestedName: name,
        types: [
          { description: type.toUpperCase(), accept: { [mime]: ['.' + type] } },
        ],
      })
      const writer = await handle.createWritable()
      await writer.write(content)
      await writer.close()
      return true
    } catch (e) {
      if (e.name === 'AbortError') return false
      if (e.name !== 'SecurityError' && e.name !== 'NotSupportedError') throw e
    }
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(
    new Blob([content], { type: mime + ';charset=utf-8' }),
  )
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
  if (!csv) return 'requested'
  const dialog = document.getElementById('downloadCheck')
  return new Promise((resolve) => {
    dialog.returnValue = ''
    dialog.onclose = () => resolve(dialog.returnValue === 'saved')
    dialog.showModal()
  })
}
