import test from 'node:test'
import assert from 'node:assert/strict'
import { shell, modules } from '../tools/check.mjs'
import { t } from '../src/i18n/text.ts'

test('English shell, import map and translation guard', () => {
  assert.ok(shell.includes(t('title')))
  assert.ok(!shell.includes('{{'))
  assert.ok(modules['arena/ui/main.ts'])
  assert.throws(() => t('missing_key'))
  for (const value of Object.values(modules)) assert.match(value, /^data:text\/javascript;base64,/)
})
