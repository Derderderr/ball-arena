import './content.mjs'
import { readFileSync, readdirSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { posix as path } from 'node:path'
import { t } from '../src/i18n/text.ts'

export const read = file => readFileSync('src/' + file, 'utf8')
export const translate = html => html.replace(/\{\{(\w+)\}\}/g, (_, key) => t(key))
export const shell = translate(read('ui/index.html'))
export const modules = {}
export const imports = {}
// The browser resolves bare module names through an inline import map.
const files = readdirSync('src', { recursive: true }).filter(f => /\.(ts|json)$/.test(f)).sort()
for (const file of files) {
  const deps=imports['arena/'+file]=[]
  const code = file.endsWith('.json') ? 'export default ' + JSON.stringify(JSON.parse(read(file)))
    : stripTypeScriptTypes(read(file)).replace(
      /(\bfrom\s+|\bimport\s*)(['"])([^'"]+)\2(?:\s+with\s*\{\s*type:\s*['"]json['"]\s*\})?/g,
      (_, prefix, quote, spec) => {
        const target = path.join(path.dirname(file), spec)
        if (!spec.startsWith('.') || !files.includes(target)) throw Error(file + ': ' + spec)
        deps.push('arena/'+target)
        return prefix + quote + 'arena/' + target + quote
      })
  modules['arena/' + file] = 'data:text/javascript;base64,' + Buffer.from(code).toString('base64')
}
console.log(files.length + ' local modules checked')
