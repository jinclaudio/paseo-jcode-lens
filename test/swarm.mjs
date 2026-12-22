import { test } from 'node:test'
import assert from 'node:assert/strict'
import { swarm, memberSchema, swarmNotice, digestSwarm, applySwarmItem, emptySwarmDigest } from '../client/swarm.ts'

function event(action, output, input = {}) {
  return { type: 'tool_call', name: 'Coordinating agents', status: 'completed', error: null,
    detail: { type: 'unknown', input: { action, ...input }, output: { error: null, output } } }
}

const list = `Agents in this codebase:

  wyvern [coordinator] (you)
    Status: running \u2014 Question · 5m · active 0s ago
    Activity: working (swarm)
    Progress: 1/6 todos
    Files: /private/file
    Recent output: Old reply
  calf (session_calf_123_abcd)
    Status: ready · idle 2m
    Task: Review
    Progress: 2/2 todos
    Recent output: Typecheck passed.`

test('Paseo unknown envelope without metadata yields ordered members, progress and recent results', () => {
  const card = swarm(event('list', list))
  assert.equal(card.raw, list)
  assert.equal(card.meta, '2 人')
  assert.deepEqual(memberSchema.array().parse(card.members).map(m => [m.name, m.state, m.progress]),
    [['wyvern','running','1/6'], ['calf','ready','2/2']])
  assert.equal(card.members[0].result, '')
  assert.equal(card.members[0].role, 'coordinator')
  assert.equal(card.members[1].task, 'Review')
  assert.equal(card.members[1].result, 'Typecheck passed.')
  assert.doesNotMatch(JSON.stringify(card.members), /private\/file/)
})

test('spawn displays the assigned lane and task list without using the hidden prompt or implying completion', () => {
  const card = swarm(event('spawn', 'Spawned new agent: session_calf_123_abcd\nLane lane:1:Review: 2 todo item(s)',
    { label: 'Review', tasks: ['Check layout','Check behavior'], prompt: 'private instructions' }))
  assert.equal(card.members[0].name, 'calf')
  assert.equal(card.members[0].state, 'started')
  assert.equal(card.members[0].task, 'Review')
  assert.equal(card.members[0].activity, 'Check layout\nCheck behavior')
  assert.doesNotMatch(JSON.stringify(card), /private instructions/)
})

test('single status keeps lifecycle separate from tool success and hides prompt excerpts by default', () => {
  const raw = 'Status snapshot for calf (session_calf_123_abcd)\n\n  Lifecycle: failed \u2014 internal prompt\n  Activity: idle\n  Role: agent'
  const card = swarm(event('status', raw))
  assert.equal(card.tone, 'danger')
  assert.equal(card.members[0].state, 'failed')
  assert.equal(card.members[0].task, '')
  assert.equal(card.raw, raw)
})

test('coordination failure does not create a worker or discard its error', () => {
  const item = event('spawn', 'Error: unavailable')
  item.status = 'failed'
  item.error = item.detail.output.error = 'Error: unavailable'
  const card = swarm(item)
  assert.equal(card.tone, 'danger')
  assert.deepEqual(card.members, [])
  assert.equal(card.raw, item.error)
})

test('live swarms keep each coordinator and team size separate', () => {
  const card = swarm(event('list_swarms', 'Live swarms:\n\n- (unlabeled) [yours]\n  coordinator: bird [session_bird_1_abc]\n  members: 3\n- (unlabeled)\n  coordinator: dog [session_dog_2_def]\n  members: 1'))
  assert.equal(card.meta, '2 组')
  assert.deepEqual(card.members.map(m => [m.name,m.progress]), [['bird','3 人'],['dog','1 人']])
  assert.deepEqual(digestSwarm([event('list_swarms', 'Live swarms:\n- (unlabeled)\n  coordinator: bird [session_bird_1_abc]\n  members: 3')]), { members: [], error: '', seen: true })
})

test('legacy ACP snapshots work, mixed batches, canceled, empty and unrelated calls pass through', () => {
  const old = { name: 'other', metadata: { title: 'Coordinating agents', kind: 'other' }, detail: { type: 'plain_text', label: 'Coordinating agents', text: list } }
  assert.equal(swarm(old).members.length, 2)
  const item = event('list', list)
  for (const other of [event('list', null), event('other', list), {...item, name:'batch'}, {...item, status:'canceled'},
    {...old, metadata:{...old.metadata,kind:'read'}}, {...old, detail:{...old.detail,label:'read'}}]) assert.equal(swarm(other), undefined)
})

test('partial output never masks errors and identical errors appear once', () => {
  for (const output of ['partial', '', 'denied']) {
    const item = event('spawn', output)
    item.detail.output.error = 'denied'
    const card = swarm(item)
    assert.equal(card.tone, 'danger')
    assert.equal(card.raw, output === 'partial' ? 'partial\n\ndenied' : 'denied')
  }
})

test('incoming member messages and completion reports keep the answer visible', () => {
  const dm = '[Jcode: Message from calf] DM from calf: Found an issue.'
  assert.equal(swarmNotice(dm)[0].members[0].result, 'Found an issue.')
  const report = '\n[Jcode: Swarm] Agent calf finished their work and is ready for more.\n\nLane plan:\nPhase 1 · Review: 2/2 completed\n\nFinal response:\n**Changes required**\n\nDetails.\n'
  const [header, answer] = swarmNotice(report)
  assert.equal(header.members[0].progress, '2/2')
  assert.equal(header.members[0].task, 'Review')
  assert.equal(answer.tone, 'markdown')
  assert.equal(answer.raw, '**Changes required**\n\nDetails.')
  for (const text of ['Example:\n'+dm, dm+'\nMore prose', dm+report, dm.replace('DM from calf','DM from dog'), '```\n'+report+'```']) assert.equal(swarmNotice(text), undefined)
})

test('digest tracks members over time even when later snapshots omit a finished worker', () => {
  const status = event('status', 'Status snapshot for calf (session_calf_123_abcd)\n\n  Lifecycle: running \u2014 secret prompt\n  Role: agent\n  Progress: 1/2 todos\n  Activity: thinking')
  const report = { type: 'assistant_message', text: '\n[Jcode: Swarm] Agent calf finished their work and is ready for more.\n\nLane plan:\nPhase 1 \u00b7 Review: 2/2 completed\n\nFinal response:\n**Changes required**\n\nDetails.\n' }
  const digest = digestSwarm([
    event('list', list),
    event('spawn', 'Spawned new agent: session_calf_123_abcd\nLane lane:1:Review', { label: 'Review', tasks: ['Check layout'] }),
    status,
    report,
    event('list', 'Agents in this codebase:\n\n  wyvern [coordinator] (you)\n    Status: running \u2014 Current work\n    Progress: 7/7 todos'),
  ])
  assert.equal(digest.seen, true)
  assert.deepEqual(digest.members.map(m => m.name), ['wyvern', 'calf'])
  assert.equal(digest.members[0].progress, '7/7')
  assert.equal(digest.members[1].state, 'ready')
  assert.equal(digest.members[1].task, 'Review')
  assert.equal(digest.members[1].progress, '2/2')
  assert.equal(digest.members[1].activity, '')
  assert.match(digest.members[1].result, /Changes required/)
  assert.doesNotMatch(JSON.stringify(digest), /secret prompt/)
})

test('running, canceled and unrelated timeline items do not alter the digest', () => {
  const empty = emptySwarmDigest()
  assert.equal(applySwarmItem(empty, event('list', list)).seen, true)
  assert.equal(applySwarmItem(empty, { type: 'tool_call', name: 'batch', status: 'completed', detail: { type: 'unknown', input: {}, output: list } }), empty)
  assert.equal(applySwarmItem(empty, { ...event('list', list), status: 'running' }), empty)
  assert.equal(applySwarmItem(empty, { ...event('list', list), status: 'canceled' }), empty)
  assert.equal(applySwarmItem(empty, { type: 'tool_call', name: 'batch', status: 'completed', detail: { type: 'unknown', input: {}, output: list } }), empty)
  assert.equal(applySwarmItem(empty, { type: 'assistant_message', text: 'normal prose' }), empty)
})

test('coordination failures remain visible until a later successful snapshot', () => {
  const failed = event('spawn', 'Error: unavailable')
  failed.status = 'failed'
  failed.error = failed.detail.output.error = 'Error: unavailable'
  const state = digestSwarm([event('list', list), failed])
  assert.equal(state.error, 'Error: unavailable')
  assert.equal(state.members.length, 2)
  const recovered = applySwarmItem(state, event('list', list))
  assert.equal(recovered.error, '')
  assert.equal(recovered.members.length, 2)
})

test('messages update a known worker without inventing lifecycle states', () => {
  const state = digestSwarm([event('spawn', 'Spawned new agent: session_calf_123_abcd', { label: 'Review' }),
    { type: 'assistant_message', text: '[Jcode: Message from calf] DM from calf: Found an issue.' }])
  assert.equal(state.members[0].result, 'Found an issue.')
  assert.equal(state.members[0].state, 'started')
})
