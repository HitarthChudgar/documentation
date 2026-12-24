import * as esbuild from 'esbuild'
import { readFileSync, watch, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(fileURLToPath(import.meta.url))
const watchMode = process.argv.includes('--watch')

async function buildUi() {
  const result = await esbuild.build({
    absWorkingDir: root,
    entryPoints: ['src/ui/ui.ts'],
    bundle: true,
    write: false,
    format: 'iife',
    target: 'es2020',
    logLevel: 'silent',
  })

  const js = result.outputFiles[0]?.text ?? ''
  const css = readFileSync(resolve(root, 'src/ui/ui.css'), 'utf8')
  const html = readFileSync(resolve(root, 'src/ui/ui.html'), 'utf8')
    .replace('/*__CSS__*/', css)
    .replace('/*__JS__*/', js)

  writeFileSync(resolve(root, 'ui.html'), html)
}

async function buildMain() {
  await esbuild.build({
    absWorkingDir: root,
    entryPoints: ['src/main.ts'],
    bundle: true,
    outfile: 'code.js',
    format: 'iife',
    target: 'es2020',
    logLevel: 'info',
  })
}

async function buildAll() {
  await buildUi()
  await buildMain()
}

if (watchMode) {
  const mainCtx = await esbuild.context({
    absWorkingDir: root,
    entryPoints: ['src/main.ts'],
    bundle: true,
    outfile: 'code.js',
    format: 'iife',
    target: 'es2020',
    logLevel: 'info',
  })

  await mainCtx.watch()
  await buildUi()

  let uiTimer = null
  watch(resolve(root, 'src'), { recursive: true }, (_event, filename) => {
    if (!filename) return
    if (filename.startsWith('ui/') || filename.startsWith('shared/')) {
      if (uiTimer) clearTimeout(uiTimer)
      uiTimer = setTimeout(() => {
        buildUi().catch((error) => {
          console.error(error)
        })
      }, 50)
    }
  })

  console.log('Watching plugin sources...')
} else {
  await buildAll()
}
