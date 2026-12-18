import { build, context } from 'esbuild'
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises'

await mkdir('dist/es', { recursive: true })
await cp('static','dist',{ recursive: true })
await build({ entryPoints: ['src/main.ts','src/flight-worker.ts','src/sky-worker.ts','src/style.css'], outdir: 'dist', bundle: true,
  target: ['safari16.4', 'chrome110', 'firefox115'], minify: true, format: 'esm', splitting: true,
  chunkNames: 'lib/[name]-[hash]', external: ['/fonts/*'] })

const template = await readFile('src/index.html','utf8')
const domain = 'https://guillermoramos.dev'
for (const language of ['en','es']) {
  const es = language === 'es'
  const html = template
    .replaceAll('{{lang}}', language)
    .replaceAll('{{path}}', es ? '/es/' : '/')
    .replaceAll(/\[\[([^\]]+?)\|([^\]]+?)\]\]/g, (_, english, spanish) => es ? spanish : english)
  await writeFile(es ? 'dist/es/index.html' : 'dist/index.html', html)
}
await writeFile('dist/sitemap.xml',`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
<url><loc>${domain}/</loc></url>
<url><loc>${domain}/es/</loc></url>
</urlset>`)
await writeFile('dist/robots.txt', 'User-agent: *\nAllow: /\nSitemap: ' + domain + '/sitemap.xml\n')
if (process.argv.includes('--serve')) {
  const ctx = await context({})
  await ctx.serve({ servedir:'dist', host:'127.0.0.1', port: 4173 })
  console.log('http://127.0.0.1:4173/')
}
