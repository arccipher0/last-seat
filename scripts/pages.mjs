// Build only the portable browser demo. The local app and API remain unchanged.
import { cpSync, copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('..', import.meta.url)))
const read = file => readFileSync(file, 'utf8')
const base = 'https://arccipher0.github.io/last-seat/'
const description = 'Choose a seat in Lumen Hall. Play thirteen notes and a carved guitarist will follow your timing into a duet.'
const head = `<title>Last Seat · For Mamá</title>
    <meta name="description" content="${description}" />
    <meta property="og:type" content="website" />
    <meta property="og:title" content="Last Seat · For Mamá" />
    <meta property="og:description" content="${description}" />
    <meta property="og:url" content="${base}" />
    <meta property="og:image" content="${base}card.jpg" />
    <meta property="og:image:alt" content="A carved guitarist in red beneath a gilded arch and a crescent moon." />
    <meta name="twitter:card" content="summary_large_image" />`
const html = read('public/index.html')
  .replace(/<title>[^<]+<\/title>/,head)
  .replace(/((?:src|srcset|href)=")\//g, '$1./')
  .replace('class="demo">Demo · no charge','class="demo">In this tab only · Demo · no charge')
  .replace('Demo · no\n          charge.', 'Tickets are simulated in this tab. No payment or server reservation.')
assert(html.includes('In this tab only'))
const app = read('public/app.js')
const start = app.indexOf('async function request(')
const end = app.indexOf('function inventory()', start)
assert(start > 0 && end > start && app.slice(start,end).includes('/api/shows'))
const pageApp = (app.slice(0,start) + read('scripts/tab-ticket.js') + '\n' + app.slice(end))
  .replace("'last-seat.v1'", "'last-seat.pages.v1'")
  .replace(/\/\/ The inventory belongs[^]*?const storage = /,'// This static edition stores its ticket only in the current tab.\nconst storage = ')
assert(!pageApp.includes('/api/shows'))
mkdirSync('docs',{recursive:true})
cpSync('public','docs',{recursive:true,filter: path => !path.includes('.DS_Store')})
copyFileSync('media/card.jpg','docs/card.jpg')
writeFileSync('docs/.nojekyll','')
writeFileSync('docs/index.html',html)
writeFileSync('docs/app.js',pageApp)
