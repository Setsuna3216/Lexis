import { dictionary as cmu } from 'cmu-pronouncing-dictionary'
import { transcribe } from './reader/pronunciation.js'
import { deflateSync } from 'node:zlib'
const ipa = Object.fromEntries(Object.entries(cmu)
  .filter(([key]) => !key.includes('('))
  .map(([key, value]) => [key, transcribe(value)]))
Object.assign(ipa, { derive: 'dɪˈɹaɪv', arbitrary: 'ˈɑɹbəˌtɹɛɹi' })
import { build } from 'esbuild'
import fs from 'node:fs'
import { createRequire } from 'node:module'
const read = (f) => fs.readFileSync(f, 'utf8'),
  bin = (f) => fs.readFileSync(f).toString('base64')
const b = await build({
  plugins: [
    {
      name: 'mobi-optional-exth',
      setup(api) {
        api.onLoad({ filter: /mobi-parser.*browser\.mjs$/ }, ({ path }) => ({
          contents: read(path)
            .replace('this.exth.boundary', 'this.exth?.boundary')
            .replaceAll(
              'const exth = this.exth;',
              'const exth = this.exth ?? {};',
            ),
          loader: 'js',
        }))
      },
    },
  ],
  entryPoints: ['reader/reader.js'],
  bundle: true,
  write: false,
  format: 'esm',
  minify: true,
  legalComments: 'inline',
  external: ['fs', 'path', 'crypto'],
  define: {
    SQLWASM: JSON.stringify(bin('node_modules/sql.js/dist/sql-wasm.wasm')),
    PHONETICS: JSON.stringify(deflateSync(JSON.stringify(ipa)).toString('base64')),
    WORDS: JSON.stringify(bin('reader/data/words.z')),
    WORKER: JSON.stringify(
      bin(
        createRequire(import.meta.url).resolve(
          'pdfjs-dist/build/pdf.worker.min.mjs',
        ),
      ),
    ),
  },
})
fs.mkdirSync('dist', { recursive: true })
fs.writeFileSync(
  'dist/Lexis.html',
  read('reader/view.html')
    .replace('/*APP*/', () =>
      b.outputFiles[0].text.replace(/<\/script/gi, '<\\/script'),
    )
    .replace('NOTICES', () =>
      read('NOTICE.txt').replaceAll('&', '&amp;').replaceAll('<', '&lt;'),
    ),
)
