import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readSwarmHistory, isSwarmItem } from '../client/swarm-history.ts'

test('history pages are requested from newest to oldest and returned chronologically', async () => {
  const calls = []
  const pages = [
    { entries: [{ seqStart: 4, item: { id: '4' } }, { seqStart: 5, item: { id: '5' } }], hasOlder: true, startCursor: { epoch: 'e', seq: 4 } },
    { entries: [{ seqStart: 2, item: { id: '2' } }, { seqStart: 3, item: { id: '3' } }], hasOlder: true, startCursor: { epoch: 'e', seq: 2 } },
    { entries: [{ seqStart: 1, item: { id: '1' } }], hasOlder: false, startCursor: { epoch: 'e', seq: 1 } },
  ]
  const result = await readSwarmHistory({ async refetch(options) { calls.push(options); return pages.shift() } })
  assert.deepEqual(calls, [
    { direction: 'tail', limit: 200 },
    { direction: 'before', cursor: { epoch: 'e', seq: 4 }, limit: 200 },
    { direction: 'before', cursor: { epoch: 'e', seq: 2 }, limit: 200 },
  ])
  assert.deepEqual(result.map(item => item.id), ['1', '2', '3', '4', '5'])
})

test('history stops on an empty older page, repeated cursor, and propagates errors', async () => {
  let calls = 0
  const repeated = await readSwarmHistory({ async refetch() {
    calls += 1
    return { entries: [{ seqStart: 1, item: 'one' }], hasOlder: true, startCursor: { epoch: 'e', seq: 1 } }
  } })
  assert.equal(calls, 2)
  assert.deepEqual(repeated, ['one'])
  await assert.rejects(() => readSwarmHistory({ async refetch() { return { error: 'permission denied', entries: [] } } }), /permission denied/)
})

test('only standalone Swarm tool calls and Jcode Swarm messages are relevant', () => {
  assert.equal(isSwarmItem({ type: 'tool_call', name: 'Coordinating agents', status: 'completed', detail: { type: 'unknown' } }), true)
  assert.equal(isSwarmItem({ type: 'tool_call', name: 'batch', metadata: { title: 'Coordinating agents' }, status: 'failed' }), true)
  assert.equal(isSwarmItem({ type: 'tool_call', name: 'Coordinating agents', status: 'running' }), false)
  assert.equal(isSwarmItem({ type: 'assistant_message', text: '[Jcode: Swarm] report' }), true)
  assert.equal(isSwarmItem({ type: 'assistant_message', text: '[Jcode: Background task] done' }), false)
  assert.equal(isSwarmItem({ type: 'assistant_message', text: 'normal prose' }), false)
  assert.equal(isSwarmItem({ type: 'reasoning', text: 'Coordinating agents' }), false)
  assert.equal(isSwarmItem(null), false)
})
