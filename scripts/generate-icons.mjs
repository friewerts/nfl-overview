#!/usr/bin/env node
/**
 * Erzeugt alle App-Icons (Favicon, PWA-Icons, Apple Touch Icon) aus einem
 * eigenen SVG-Motiv (Football auf blauem Verlauf). Aufruf: npm run generate:icons
 */
import { writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const out = (name) => fileURLToPath(new URL(`../public/${name}`, import.meta.url))

/** Das Motiv: Football mit Naht, um -38° gedreht. `scale` verkleinert es (Safe Zone). */
function ball(scale = 1) {
  return `
  <g transform="translate(256 256) scale(${scale}) rotate(-38) translate(-256 -256)">
    <path d="M70 256 C138 146 374 146 442 256 C374 366 138 366 70 256 Z" fill="#ffffff"/>
    <path d="M126 205 C150 232 150 280 126 307 M386 205 C362 232 362 280 386 307" fill="none" stroke="#1d4f9f" stroke-width="13" stroke-linecap="round"/>
    <path d="M198 256 H314" stroke="#1d4f9f" stroke-width="14" stroke-linecap="round"/>
    <path d="M214 234 V278 M241 230 V282 M268 230 V282 M295 234 V278" stroke="#1d4f9f" stroke-width="12" stroke-linecap="round"/>
  </g>`
}

const gradient = `
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#3a8ff0"/>
      <stop offset="1" stop-color="#16397a"/>
    </linearGradient>
  </defs>`

/** Abgerundetes Icon (Favicon, normale PWA-Icons) */
const rounded = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${gradient}
  <rect width="512" height="512" rx="116" fill="url(#bg)"/>${ball(0.92)}
</svg>`

/** Vollflächig (maskable / Apple – das System rundet selbst ab) */
const fullBleed = (scale) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${gradient}
  <rect width="512" height="512" fill="url(#bg)"/>${ball(scale)}
</svg>`

async function png(svg, size, file) {
  await sharp(Buffer.from(svg), { density: 384 }).resize(size, size).png({ compressionLevel: 9 }).toFile(out(file))
  console.log(`✔ public/${file}`)
}

/** ICO-Container mit eingebettetem PNG (von allen aktuellen Browsern unterstützt) */
async function ico(svg, size, file) {
  const data = await sharp(Buffer.from(svg), { density: 384 }).resize(size, size).png().toBuffer()
  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0) // reserviert
  header.writeUInt16LE(1, 2) // Typ: Icon
  header.writeUInt16LE(1, 4) // Anzahl Bilder
  const entry = Buffer.alloc(16)
  entry.writeUInt8(size >= 256 ? 0 : size, 0)
  entry.writeUInt8(size >= 256 ? 0 : size, 1)
  entry.writeUInt8(0, 2) // Palette
  entry.writeUInt8(0, 3) // reserviert
  entry.writeUInt16LE(1, 4) // Farbebenen
  entry.writeUInt16LE(32, 6) // Bit pro Pixel
  entry.writeUInt32LE(data.length, 8)
  entry.writeUInt32LE(6 + 16, 12) // Offset
  await writeFile(out(file), Buffer.concat([header, entry, data]))
  console.log(`✔ public/${file}`)
}

await writeFile(out('favicon.svg'), rounded.trim() + '\n')
console.log('✔ public/favicon.svg')
await ico(rounded, 48, 'favicon.ico')
await png(rounded, 64, 'pwa-64x64.png')
await png(rounded, 192, 'pwa-192x192.png')
await png(rounded, 512, 'pwa-512x512.png')
// Maskable: Motiv innerhalb der 80-%-Safe-Zone
await png(fullBleed(0.72), 512, 'maskable-icon-512x512.png')
await png(fullBleed(0.82), 180, 'apple-touch-icon-180x180.png')
