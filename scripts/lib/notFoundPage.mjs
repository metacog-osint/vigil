// dist/404.html: the page Vercel serves, with a 404 status, for an address
// that no rewrite in vercel.json and no built file answers.
//
// It is the built index.html with a robots tag added and its canonical link removed, so the app still loads
// and its router shows the Not found page (src/pages/NotFound.jsx) with the
// usual header and links. Asset paths in index.html are absolute, so the copy
// works at any depth.

import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const ROBOTS = '<meta name="robots" content="noindex" />'

/** The 404 page's HTML, given the built index.html. */
export function notFoundHtml(indexHtml) {
  if (!/<head[^>]*>/i.test(indexHtml)) throw new Error('index.html has no <head>')
  return indexHtml
    .replace(/<head[^>]*>/i, (head) => `${head}\n    ${ROBOTS}`)
    .replace(/\s*<link\s+rel="canonical"[^>]*>/i, '')
}

/** Vite plugin: after a build, write 404.html beside index.html. */
export function notFoundPage() {
  let outDir
  return {
    name: 'vigil-not-found-page',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir)
    },
    closeBundle() {
      const html = readFileSync(resolve(outDir, 'index.html'), 'utf8')
      writeFileSync(resolve(outDir, '404.html'), notFoundHtml(html))
    },
  }
}
