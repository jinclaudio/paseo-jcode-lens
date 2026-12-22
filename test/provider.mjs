import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { findSvgIconProblem } from '@getpaseo/plugin'
import contribute from '../index.server.ts'

test('registers a separate Jcode ACP provider with a self-contained icon', () => {
  const registrations = []
  const cleanup = contribute({ registerProvider: provider => registrations.push(provider) })
  assert.equal(registrations.length, 1)
  const [provider] = registrations
  assert.equal(provider.id, 'jcode-lens')
  assert.deepEqual(provider.command, ['jcode', 'acp'])
  assert.equal(typeof provider.connect, 'function')
  const svg = readFileSync(new URL('../' + provider.icon, import.meta.url), 'utf8')
  assert.equal(findSvgIconProblem(svg), null)
  assert.match(svg, /currentColor/)
  cleanup()
})
