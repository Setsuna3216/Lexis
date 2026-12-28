import { test } from 'node:test'
import assert from 'node:assert/strict'
import Papa from 'papaparse'
import { analyze } from '../reader/forms.js'
import { cards, restore, merge, saveFile } from '../reader/transfer.js'

const example = {
  word: 'try',
  meaning: '尝试，努力',
  context: 'She said, "I tried."',
  book: 'Field Notes',
  page: 5,
  count: 1,
  ExportedAt: null,
}
for (const [token, before, expected] of [
  ['went', 'I ', 'go'],
  ['written', 'I have ', 'write'],
  ['servers', 'two ', 'server'],
  ['indices', 'the ', 'index'],
  ['children', 'three ', 'child'],
]) {
  test('Base form of ' + token, () =>
    assert.equal(analyze(token, before).base, expected),
  )
}
test('Distinguishes a noun from a verb in context', () => {
  assert.equal(analyze('works', 'He ').label, '第三人称单数')
  assert.equal(analyze('works', 'The ').label, '名词复数')
})
test('Four CSV fields survive commas, quotes, newlines and Chinese text', () => {
  const data = cards([example])
  assert.ok(data.startsWith('Front,Back,Tag,Note\r\n'))
  const result = Papa.parse(data, { header: true, skipEmptyLines: true })
  assert.deepEqual(result.errors, [])
  assert.equal(result.data.length, 1)
  assert.equal(result.data[0].Back, example.meaning)
  assert.ok(result.data[0].Note.includes(example.context))
  assert.match(result.data[0].Note, /Field Notes · p\. 5/)
})
test('Restoring twice retains one entry and the export timestamp', async () => {
  const stamp = '2026-12-28T00:00:00Z'
  const file = new File(
    [
      JSON.stringify({
        format: 'LexisVocabulary',
        version: 1,
        entries: [{ ...example, ExportedAt: stamp }],
      }),
    ],
    'backup.json',
  )
  const incoming = await restore(file)
  const restored = merge(merge([example], incoming), incoming)
  assert.equal(restored.length, 1)
  assert.equal(restored[0].ExportedAt, stamp)
  assert.equal(restored[0].count, 1)
})
test('Rejects invalid backups', async () => {
  await assert.rejects(restore(new File(['[{}]'], 'backup.json')))
})
test('A cancelled desktop save is not a successful export', async () => {
  class Bridge extends EventTarget {
    postMessage({ id }) {
      this.dispatchEvent(
        new MessageEvent('message', { data: { id, saved: false } }),
      )
    }
  }
  assert.equal(await saveFile(new Bridge(), cards([example]), 'csv'), false)
})

import { arrowStep, pageScale } from '../reader/pagination.js'

test('Default scale fits portrait and landscape pages within the reader', () => {
  for (const page of [{width: 612,height: 792}, {width: 792,height: 612}]) {
    for (const [w,h] of [[380,650],[1200,640],[640,900]]) {
      const scale = pageScale(w,h,page)
      assert.ok(page.width*scale <= w && page.height*scale <= h)
      assert.equal(pageScale(w,h,page,2),2*scale)
    }
  }
})

test('Plain arrows turn pages without intercepting edits or modified shortcuts', () => {
  assert.equal(arrowStep({key: 'ArrowLeft'}), -1)
  assert.equal(arrowStep({key: 'ArrowRight'}), 1)
  for (const override of [{altKey:true},{shiftKey:true},{ctrlKey:true},{metaKey:true},
    {isComposing:true},{target:{isContentEditable:true}},{target:{closest:()=>true}}]){
    assert.equal(arrowStep({key:'ArrowRight',...override}),0)
  }
})

import { defaults, validKeys, stepFor } from '../reader/shortcuts.js'

test('Arrow defaults do not take over browser side buttons', () => {
  assert.ok(validKeys(defaults))
  assert.equal(stepFor(defaults, 'Mouse3'), 0)
  assert.equal(stepFor(defaults, 'ArrowRight'), 1)
})

test('Mouse and keyboard can coexist, including reversed side buttons', () => {
  const bindings = ['ArrowLeft', 'Mouse4', 'ArrowRight', 'Mouse3']
  assert.ok(validKeys(bindings))
  assert.equal(stepFor(bindings, 'Mouse3'), 1)
  assert.equal(stepFor(bindings, 'Mouse4'), -1)
  assert.equal(stepFor(bindings, 'ArrowLeft'), -1)
})

test('Reject duplicate, reserved and missing primary bindings', () => {
  for (const bad of ['Mouse0','Mouse2','Escape','ArrowLeft']) {
    assert.equal(validKeys(['ArrowLeft', '', 'ArrowRight', bad]), false)
  }
  assert.equal(validKeys(['', '', 'ArrowRight', '']), false)
})

import { boundaries, extend } from '../reader/context.js'
import { sense } from '../reader/senses.js'
import { transcribe } from '../reader/pronunciation.js'

test('Word sense hints distinguish technical and everyday uses', () => {
  assert.match(sense('derive','Words derive, as noted, from roots.').meaning,/源自/)
  assert.match(sense('derive','Derive a formula.').meaning,/推导/)
  assert.match(sense('arbitrary','For arbitrary values').meaning,/任意/)
  assert.match(sense('arbitrary','An arbitrary decision').meaning,/武断/)
  assert.equal(sense('arbitrary','It was arbitrary.'),null)
})
test('PDF sentence continues past page numbers and a running header', async () => {
  const row = (str,y) => ({str,transform:[1,0,0,1,0,y],height:10,hasEOL:true})
  const items = [row('A. Header',710),row('Words derive from',665),row('1',20)]
  const other = [row('A. Header',710),row('these roots. Another sentence.',665)]
  const doc = {numPages:2,getPage:async n=>({getTextContent:async()=>({items:n===1?items:other})})}
  const edges = await boundaries(doc,1,items)
  assert.equal(extend('Words derive from',edges),'Words derive from these roots.')
  assert.equal(extend('Unrelated.',edges),'Unrelated.')
  assert.equal(extend('these roots.',await boundaries(doc,2,other)),'Words derive from these roots.')
})
test('US phonetic transcription and multiline card with source', () => {
  const ipa = transcribe('T R AY1')
  assert.equal(ipa,'tɹaɪ')
  const data = cards([{...example,ipa,usage:'try again'}])
  const note = Papa.parse(data,{header:true}).data[0].Note
  assert.match(note,/美式参考 \/tɹaɪ\/\r\n用法  try again/)
  assert.ok(!note.includes('原文词形 try 原形'))
  assert.ok(note.includes(example.context))
})
