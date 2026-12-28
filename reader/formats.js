import Papa from 'papaparse'
import initSQL from 'sql.js'
import { unzlibSync } from 'fflate'
const wordCols = [
  'word',
  'term',
  'headword',
  'key',
  '单词',
  '词条',
  '英文',
  'front',
]
const defCols = [
  'meaning',
  'translation',
  'definition',
  '释义',
  '中文',
  '翻译',
  '解释',
  'back',
  'value',
  '释意',
  'definition_cn',
]
const index = (row, keys) =>
  keys
    .map((k) => row.findIndex((v) => String(v).trim().toLowerCase() === k))
    .find((i) => i >= 0) ?? -1
const fail = (t) => {
  throw Error(t)
}
export async function readDict(file, normalize) {
  if (file.size > 100 * 1024 ** 2) fail('词典文件上限为 100 MB')
  const format = file.name.split('.').pop().toLowerCase()
  const map = new Map()
  let skipped = 0,
    duplicates = 0
  function put(key, value) {
    if (
      typeof key !== 'string' ||
      typeof value !== 'string' ||
      !key.trim() ||
      !value.trim()
    ) {
      skipped++
      return
    }
    const k = normalize(key)
    if (map.has(k)) duplicates++
    map.set(k, value.trim().replaceAll('\\n', '\n'))
  }
  if (format === 'json') {
    const obj = JSON.parse(await file.text())
    if (Array.isArray(obj)) {
      for (const row of obj) {
        if (Array.isArray(row)) put(...row.slice(0, 2))
        else if (row) {
          const keys = Object.keys(row)
          put(row[keys[index(keys, wordCols)]], row[keys[index(keys, defCols)]])
        }
      }
    } else if (obj && typeof obj === 'object')
      for (const [k, v] of Object.entries(obj)) put(k, v)
  } else if (['csv', 'tsv', 'txt'].includes(format)) {
    const { data, errors } = Papa.parse(await file.text(), {
      delimiter: format === 'tsv' ? '\t' : '',
      delimitersToGuess: [',', '\t', ';'],
      skipEmptyLines: 'greedy',
    })
    if (errors.some((e) => e.type === 'Quotes'))
      fail('引号没有正确配对，请检查文件。')
    const a = index(data[0] || [], wordCols),
      b = index(data[0] || [], defCols)
    const header = a >= 0 && b >= 0
    if (header) data.shift()
    for (const row of data) put(row[header ? a : 0], row[header ? b : 1])
  } else if (['db', 'sqlite', 'sqlite3'].includes(format)) {
    const sql = await initSQL({
      wasmBinary: Uint8Array.from(atob(SQLWASM), (c) => c.charCodeAt(0)),
    })
    const db = new sql.Database(new Uint8Array(await file.arrayBuffer()))
    try {
      db.run('PRAGMA trusted_schema=OFF; PRAGMA query_only=ON')
      const quote = (s) => '"' + s.replaceAll('"', '""') + '"'
      const tables =
        db.exec(
          "SELECT name FROM sqlite_master WHERE type='table' AND sql NOT LIKE 'CREATE VIRTUAL%'",
        )[0]?.values || []
      for (const [name] of tables) {
        const cols =
          db
            .exec('PRAGMA table_info(' + quote(name) + ')')[0]
            ?.values.map((r) => r[1]) || []
        const a = index(cols, wordCols),
          b = index(cols, defCols)
        if (a < 0 || b < 0) continue
        const st = db.prepare(
          'SELECT ' +
            quote(cols[a]) +
            ',' +
            quote(cols[b]) +
            ' FROM ' +
            quote(name),
        )
        try {
          while (st.step()) put(...st.get())
        } finally {
          st.free()
        }
        if (map.size) break
      }
    } finally {
      db.close()
    }
  } else if (format === 'mdx')
    readMDX(new Uint8Array(await file.arrayBuffer()), put)
  else fail('不支持这种格式。MDD 是资源包，请选择 MDX 主词典。')
  if (!map.size) fail('没有找到词条，请使用 Word 和 Meaning 两列，或下载示例。')
  return { map, skipped, duplicates }
}

// MDict 2.x, plain headers/indexes and raw or zlib blocks. Only extract text.
function readMDX(data, put) {
  const view = new DataView(data.buffer)
  let pos = 0
  const take = (n) => {
    if (n < 0 || pos + n > data.length) fail('MDX 数据不完整')
    pos += n
    return data.subarray(pos - n, pos)
  }
  const n64 = () => {
    const n = Number(view.getBigUint64(pos))
    pos += 8
    if (!Number.isSafeInteger(n)) fail('MDX 长度异常')
    return n
  }
  const len = view.getUint32(0)
  pos = 4
  const xml = new TextDecoder('utf-16le').decode(take(len)).replace(/\0+$/, '')
  const attr = (k) => new RegExp(k + '="([^"]*)"', 'i').exec(xml)?.[1] || ''
  if (!attr('GeneratedByEngineVersion').startsWith('2.'))
    fail('当前仅支持 MDX 2.x')
  if (!['', '0', 'no'].includes(attr('Encrypted').toLowerCase()))
    fail('当前仅支持未加密的 MDX 索引和正文。')
  const encoding = attr('Encoding') || 'utf-8',
    decoder = new TextDecoder(encoding),
    unit = /utf-?16/i.test(encoding) ? 2 : 1
  let total = 0
  function block(size, expected) {
    total += expected
    if (total > 250 * 1024 ** 2) fail('词典解压后太大，请分卷导入。')
    const bytes = take(size)
    if (![0, 2].includes(bytes[0])) fail('此 MDX 块压缩方式暂不支持')
    const result =
      bytes[0] === 0
        ? bytes.subarray(8)
        : unzlibSync(bytes.subarray(8), { out: new Uint8Array(expected) })
    if (result.length !== expected) fail('词典数据长度不符')
    return result
  }
  take(4)
  const count = n64(),
    entries = n64(),
    infoLen = n64(),
    packed = n64()
  n64()
  take(4)
  const info = new DataView(block(packed, infoLen).slice().buffer)
  let i = 0
  const keys = []
  for (let j = 0; j < count; j++) {
    i += 8
    for (let k = 0; k < 2; k++) i += 2 + (info.getUint16(i) + 1) * unit
    const chunk = block(
      Number(info.getBigUint64(i)),
      Number(info.getBigUint64(i + 8)),
    )
    i += 16
    const dv = new DataView(chunk.buffer, chunk.byteOffset, chunk.length)
    for (let off = 0; off < chunk.length;) {
      const start = Number(dv.getBigUint64(off))
      off += 8
      const p = off
      while (
        off < chunk.length &&
        (chunk[off] || (unit === 2 && chunk[off + 1]))
      )
        off += unit
      keys.push([start, decoder.decode(chunk.subarray(p, off))])
      off += unit
    }
  }
  if (keys.length !== entries) fail('MDX 索引与词条数不符')
  const records = n64()
  n64()
  n64()
  n64()
  const sizes = []
  let length = 0
  for (let j = 0; j < records; j++) {
    const size = n64(),
      raw = n64()
    sizes.push([size, raw])
    length += raw
  }
  if (length > 250 * 1024 ** 2) fail('MDX 解压后超过 250 MB')
  const texts = new Uint8Array(length)
  let offset = 0
  for (const [size, raw] of sizes) {
    texts.set(block(size, raw), offset)
    offset += raw
  }
  const template = document.createElement('template'),
    all = new Map()
  for (let j = 0; j < keys.length; j++) {
    const [start, k] = keys[j]
    let value = decoder
      .decode(texts.subarray(start, keys[j + 1]?.[0] ?? length))
      .replaceAll('\0', '')
      .trim()
    if (/[<&]/.test(value)) {
      template.innerHTML = value.replace(/<br\b[^>]*>|<\/(p|div|li)>/gi, '\n')
      template.content
        .querySelectorAll('script,style,iframe,object')
        .forEach((el) => el.remove())
      value = template.content.textContent.trim()
    }
    all.set(k, value)
  }
  for (const [k, v] of all) {
    let text = v
    for (let n = 0; n < 8 && text.startsWith('@@@LINK='); n++)
      text = all.get(text.slice(8).trim()) || ''
    if (!text.startsWith('@@@LINK=')) put(k, text)
  }
}
