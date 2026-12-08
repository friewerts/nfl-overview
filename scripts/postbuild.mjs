#!/usr/bin/env node
/**
 * Nach dem Vite-Build:
 * - 404.html = index.html → GitHub Pages liefert für Deep-Links (z. B. /teams/kc)
 *   die App aus, der Client-Router übernimmt.
 * - .nojekyll → GitHub Pages verarbeitet nichts mit Jekyll.
 */
import { copyFile, writeFile, access } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const dist = fileURLToPath(new URL('../dist/', import.meta.url))

await access(`${dist}index.html`)
await copyFile(`${dist}index.html`, `${dist}404.html`)
await writeFile(`${dist}.nojekyll`, '')
console.log('✔ dist/404.html und dist/.nojekyll erzeugt')
