// Copie le moteur de lecture des captures (tesseract.js) et le modèle français dans public/tesseract,
// pour que tout soit servi par l'appli elle-même : aucun appel à un CDN, fonctionne hors ligne après le premier usage.
import { copyFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

const require = createRequire(import.meta.url)
const dossier = (pkg) => dirname(require.resolve(`${pkg}/package.json`))
const dest = join(import.meta.dirname, '..', 'public', 'tesseract')
mkdirSync(join(dest, 'lang'), { recursive: true })

copyFileSync(join(dossier('tesseract.js'), 'dist', 'worker.min.js'), join(dest, 'worker.min.js'))
for (const f of ['tesseract-core-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js']) copyFileSync(join(dossier('tesseract.js-core'), f), join(dest, f))
copyFileSync(join(dossier('@tesseract.js-data/fra'), '4.0.0_best_int', 'fra.traineddata.gz'), join(dest, 'lang', 'fra.traineddata.gz'))
console.log('OCR copié dans public/tesseract')
