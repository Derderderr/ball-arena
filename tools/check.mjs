import './content.mjs'
import { readFileSync, readdirSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { posix as path } from 'node:path'
import { t } from '../src/i18n/text.ts'

export const read = file => readFileSync('src/' + file, 'utf8')
export const shell = read('ui/index.html').replace(/\{\{(\w+)\}\}/g, (_, key) => t(key))
export const modules = {}
// The browser resolves bare module names through an inline import map.
const files = readdirSync('src', { recursive: true }).filter(f => /\.(ts|json)$/.test(f)).sort()
for (const file of files) {
  const code = file.endsWith('.json') ? 'export default ' + JSON.stringify(JSON.parse(read(file)))
    : stripTypeScriptTypes(read(file)).replace(
      /(\bfrom\s+|\bimport\s*)(['"])([^'"]+)\2(?:\s+with\s*\{\s*type:\s*['"]json['"]\s*\})?/g,
      (_, prefix, quote, spec) => {
        const target = path.join(path.dirname(file), spec)
        if (!spec.startsWith('.') || !files.includes(target)) throw Error(file + ': ' + spec)
        return prefix + quote + 'arena/' + target + quote
      })
  modules['arena/' + file] = 'data:text/javascript;base64,' + Buffer.from(code).toString('base64')
}
console.log(files.length + ' local modules checked')
