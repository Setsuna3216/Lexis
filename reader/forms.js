import verbs from './data/verbs.json' with { type: 'json' }
const reverse = new Map()
const names = ['过去式', '过去分词', '现在分词 / 动名词', '第三人称单数']
for (const [base, forms] of Object.entries(verbs)) {
  forms.forEach((variants, i) => {
    for (const v of variants.split('/')) {
      if (!v) continue
      if (!reverse.has(v)) reverse.set(v, new Map())
      if (!reverse.get(v).has(base)) reverse.get(v).set(base, [])
      reverse.get(v).get(base).push(i)
    }
  })
}
const familiar = {
  saw: 'see',
  found: 'find',
  lay: 'lie',
  lying: 'lie',
  left: 'leave',
  rose: 'rise',
  fell: 'fall',
  went: 'go',
  rode: 'ride',
  sang: 'sing',
  ran: 'run',
  wound: 'wind',
  bound: 'bind',
  bore: 'bear',
  wrote: 'write',
  thought: 'think',
}
function verbTable(base) {
  if (!Object.hasOwn(verbs, base)) return ''
  const [p, d, i, s] = verbs[base]
  return [
    ['原形', base],
    ['过去式', p],
    ['过去分词', d],
    ['-ing', i],
    ['第三人称', base === 'be' ? 'is' : s],
  ].filter((x) => x[1])
}
function verbAnalysis(token, before, force = false) {
  const raw = token.toLowerCase()
  if (!/^[a-z]+$/.test(raw)) return { base: raw, label: '' }
  const candidates = reverse.get(raw)
  const base =
    familiar[raw] ||
    (candidates?.has(raw) ? raw : candidates?.keys().next().value) ||
    raw
  if (force && base !== raw) return { base: raw, label: '按原文收藏' }
  const indices = candidates?.get(base) || []
  const prefix = before.toLowerCase().trim()
  const participle =
    /\b(?:have|has|had|having|been|was|were|is|are|am|be|being|got|gets|ve)(?:\s+(?:not|never|already|just|ever|recently|also|often|[a-z]+ly)){0,3}$/.test(
      prefix,
    )
  const past =
    /\b(?:i|you|we|they|she|he|it|who|yesterday)(?:\s+(?:just|also|often|[a-z]+ly)){0,2}$/.test(
      prefix,
    )
  if (
    base !== raw &&
    /\b(?:the|a|an|my|your|our|his|her|their|this|that|these|those)$/.test(
      prefix,
    ) &&
    (indices.includes(3) ||
      [
        'meeting',
        'building',
        'training',
        'reading',
        'writing',
        'opening',
        'setting',
        'reporting',
        'saw',
        'left',
        'right',
        'thought',
        'wound',
        'rose',
        'bound',
        'ring',
        'feeling',
        'meaning',
        'warning',
        'spring',
        'painting',
      ].includes(raw))
  )
    return { base: raw, label: '保留原文', alternative: base }
  let labels = indices.map((i) => names[i])
  if (raw === 'am' || raw === 'are') labels = ['现在式']
  if (raw === base && Object.hasOwn(verbs, base)) labels.unshift('原形')
  if (participle && indices.includes(1)) labels = ['过去分词']
  else if (past && indices.includes(0) && base !== raw) labels = ['过去式']
  return { base, label: labels.join(' / ') }
}

import nouns from './data/nouns.json' with { type: 'json' }
const singular = new Map()
for (const [base, variants] of Object.entries(nouns)) {
  for (const plural of variants.split('/')) singular.set(plural, base)
}
for (const key of 'is was has does his hers ours theirs its us this as thus yes always news physics mathematics economics politics analysis status class glass access business address process basis crisis clothes scissors pants headquarters series species data'.split(
  ' ',
))
  singular.delete(key)
for (const base of [
  'axis',
  'person',
  'index',
  'child',
  'man',
  'woman',
  'life',
  'leaf',
  'server',
  'matrix',
  'mouse',
  'vertex',
  'criterion',
  'analysis',
  'medium',
  'work',
  'meeting',
  'issue',
  'license',
  'device',
  'system',
  'service',
  'algorithm',
  'database',
  'class',
  'status',
  'process',
]) {
  for (const p of (nouns[base] || '').split('/')) if (p) singular.set(p, base)
}
export function paradigm(word, forms = []) {
  const rows = verbTable(word) || []
  if (Object.hasOwn(nouns, word)) {
    const pair = [
      ['单数', word],
      ['复数', nouns[word]],
    ]
    if (forms.some((f) => f.label?.includes('复数')) || !rows.length)
      return pair.concat(rows)
    return rows.concat(pair)
  }
  return rows.length ? rows : null
}
export function analyze(raw, before = '', after = '', mode = 'auto') {
  const v = verbAnalysis(raw, before, false)
  const noun = singular.get(raw)
  const verb = reverse.get(raw)
  const third = verb && [...verb].find(([, ids]) => ids.includes(3))?.[0]
  const shared = noun && third
  const choice = shared ? { base: third, label: '第三人称单数' } : v
  const left = before.trimEnd().toLowerCase(),
    right = after.trimStart().toLowerCase()
  const nominal =
    /\b(the|these|those|my|our|his|her|their|its|your|some|any|many|most|other|multiple|several|all|both|more|few|no|two|three|four|five|six|seven|eight|nine|ten|\d+)$/.test(
      left,
    )
  const subject =
    /\b(he|she|it|who|this|that|everyone|someone|one|system|server|user|manager|client|service|program|app|application|team|device|process|code|software|company|script)(?:\s+(?:often|usually|also|always|never|still|sometimes|now))?$/.test(
      left,
    )
  const pluralSubject =
    /^(are|were|have|do|can|must|will|should|include|need|require|fail|work|run)\b/.test(
      right,
    )
  const present = subject && !pluralSubject && !nominal
  const preferVerb = shared && present
  const nounChoice = {
    base: noun,
    label: noun === raw ? '单复数同形' : '名词复数',
  }
  let result
  if (!noun) {
    result = mode === 'base' ? verbAnalysis(raw, '', false) : v
    if (!result.label && Object.hasOwn(nouns, raw))
      result = {
        base: raw,
        label: nouns[raw] === raw ? '单复数同形' : '名词单数',
      }
  } else if (mode === 'verb' || (mode !== 'noun' && preferVerb)) result = choice
  else result = nounChoice
  if (mode === 'literal') result = { base: raw, label: '按原文收藏' }
  return {
    ...result,
    alternative: noun || verbAnalysis(raw, '', false).base,
    switchTo: shared
      ? result.label === '第三人称单数'
        ? 'noun'
        : 'verb'
      : null,
  }
}
