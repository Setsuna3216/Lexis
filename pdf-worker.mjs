import { transform } from 'esbuild'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

// PDF.js normally merges words across ordinary spaces. Use its existing
// large-gap path for horizontal word spaces so each run has its own transform.
// This touches text extraction only. Keep the pinned version and fail closed
// on source changes rather than silently reverting to approximate hit targets.
export async function wordWorker() {
  const path = createRequire(import.meta.url).resolve('pdfjs-dist/build/pdf.worker.mjs')
  const source = readFileSync(path, 'utf8')
  const marker = 'if (textOrientation * textContentItem.spaceInFlowMin <= width &&'
  if (source.split(marker).length !== 2) {
    throw Error('Review PDF.js addFakeSpaces before upgrading the worker')
  }
  const modified = source.replace(marker,
    'if (textContentItem.vertical && textOrientation * textContentItem.spaceInFlowMin <= width &&')
  const { code } = await transform(modified, { minify: true, legalComments: 'inline' })
  return Buffer.from(code).toString('base64')
}
