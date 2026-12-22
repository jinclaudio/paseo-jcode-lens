import { test } from 'node:test'
import assert from 'node:assert/strict'
import { messages, tool } from '../client/events.ts'

test('only the standalone interruption notice yields zero timeline rows', () => {
  const notice = '[Jcode: Runtime] Auto-poke skipped: the turn was interrupted.'
  assert.deepEqual(messages(`\n${notice}\n`), [])
  const reply = '已输出的正文'.repeat(2000)
  for (const text of [reply, `${reply}\n${notice}`, `${notice}\n${reply}`,
    `\`\`\`text\n${notice}\n\`\`\``, '[Jcode: Runtime] Auto-poke skipped: unexpected error.']) {
    assert.equal(messages(text), undefined)
  }
})

const progress = '[Jcode: Background task] **Background task progress** `123test` · `Build` (`bash`)\n\n[------] 0% · log\n'
const done = '[Jcode: Background task] `123test` · `Build` (`bash`) · ✓ completed · 86.5s · exit 0\n\n```text\noutput\n```\n\n_Full output:_ `bg action="output" task_id="123test"`\n'

test('adjacent updates only merge for the same task and retain both outputs', () => {
  const rows = messages(progress + progress.replace('0%', '70%') + progress.replace('123test','other'))
  assert.equal(rows.length, 2)
  assert.equal(rows[0].count, 2)
  assert.equal(rows[0].meta, '70%')
  assert.equal(rows[0].raw.match(/log/g).length, 2)
})
test('preserve prose on either side of the event', () => {
  const rows = messages('前文\n' + done + '中文 **回复**')
  assert.deepEqual(rows.map(r => r.tone), ['markdown','success','markdown'])
  assert.equal(rows[2].raw, '中文 **回复**')
  assert.equal(rows[1].meta, '86.5s')
})
test('errors remain prominent', () => {
  const [failure] = messages(done.replace('✓ completed','✗ failed').replace('exit 0','exit 1').replace('```text','_Failure:_ type mismatch\n```text'))
  assert.equal(failure.tone, 'danger')
  assert.match(failure.meta, /退出码 1 · type mismatch/)
})
test('partial envelopes, code examples and unrelated messages pass through', () => {
  for (const text of [done.slice(0,-5), '```text\n'+progress+'```','plain text','[Jcode: unknown]']) assert.equal(messages(text), undefined)
  assert.equal(tool('Running shell command','Task: 123test', false), undefined)
})
test('recognize assigned plans, subagents and background results', () => {
  const plan = JSON.stringify([{name:'Review',status:'in_progress',confidence_history:[],assigned_to:'@review'}])
  assert.equal(tool('Updating plan',plan+'\n\nPlan:\n{}',false).meta,'0/1 · @review')
  assert.equal(tool('Coordinating agents','session_example',false).status,'子代理')
  assert.equal(tool('Managing background tasks','[task 123test · status: failed · exit: 2]',false).tone,'danger')
})

test('expanded plan exposes ordered task labels and retains raw data separately', () => {
  const raw = JSON.stringify(['completed','in_progress','pending'].map((status,i) => ({
    status, name: `Task ${i}`, assigned_to: i===1?'@review':'@self', confidence_history:['validated']
  })))
  const plan = tool('Updating plan',raw,false)
  assert.equal(plan.raw,raw)
  assert.deepEqual(plan.tasks,[
    {name:'Task 0', status:'completed', agent:''},
    {name:'Task 1', status:'in_progress', agent:'@review'},
    {name:'Task 2', status:'pending', agent:''},
  ])
})
