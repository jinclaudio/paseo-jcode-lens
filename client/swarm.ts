import type { PluginTimelineTransformerContribution } from '@getpaseo/plugin/client'
import { z } from 'zod'
import type { Row } from './events'

type ToolItem = Parameters<PluginTimelineTransformerContribution<'tool_call'>['transform']>[0]['item']
export const memberSchema = z.object({
  name: z.string(), role: z.string(), state: z.string(), task: z.string(),
  progress: z.string(), activity: z.string(), result: z.string(),
})
export type Member = z.infer<typeof memberSchema>
export type SwarmDigest = { members: Member[]; error: string; seen: boolean }
export const emptySwarmDigest = (): SwarmDigest => ({ members: [], error: '', seen: false })

const actions = new Map(Object.entries({
  list: '成员快照', status: '状态快照', list_swarms: '团队列表', plan_status: '分工计划',
  spawn: '分派任务', await_members: '等待成员', summary: '执行摘要', message: '成员消息',
  stop: '停止成员', resume: '恢复成员', retry: '重试任务', report: '成员报告',
}))

function member(name: string, role = ''): Member {
  return { name, role, state: '', task: '', progress: '', activity: '', result: '' }
}

// A successful lookup is not a successful worker. Read lifecycle only from the snapshot.
function snapshot(raw: string): Member[] {
  const members: Member[] = []
  const single = /^Status snapshot for (.+?) \(session_[\w-]+\)/.exec(raw)
  if (single) members.push(member(single[1]))
  else if (!raw.startsWith('Agents in this codebase:')) return []
  for (const line of raw.split('\n')) {
    const header = /^  (\S+)(?: \[([^\]]+)\])? \((?:you|session_[\w-]+)\)\s*$/.exec(line)
    if (header) {
      members.push(member(header[1], header[2]))
      continue
    }
    const current = members.at(-1)
    const field = /^\s+(Status|Lifecycle|Role|Task|Progress|Activity|Recent output): (.+)/.exec(line)
    if (!current || !field) continue
    const value = field[2].trim()
    switch (field[1]) {
      case 'Status': case 'Lifecycle':
        // The text after the lifecycle can be a private worker prompt, not its task.
        current.state = value.split(/\s+(?:\u2014|·)\s+/, 1)[0]
        break
      case 'Role': current.role = value; break
      case 'Task': current.task = value; break
      case 'Progress': current.progress = value.replace(/ todos?$/, ''); break
      case 'Activity': current.activity = value; break
      case 'Recent output':
        // Coordinator output usually repeats the previous chat turn, not a worker result.
        if (current.role !== 'coordinator') current.result = value
        break
    }
  }
  return members
}

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

export function swarm(item: ToolItem): Row | undefined {
  const d = item.detail
  const title = item.metadata?.title ?? item.name
  if (title !== 'Coordinating agents' || item.status === 'canceled') return
  if (item.metadata?.kind != null && item.metadata.kind !== item.name) return
  if (d.type === 'plain_text' && d.label !== title) return
  if (d.type === 'shell' && d.command !== title) return
  const input = d.type === 'unknown' && record(d.input) ? d.input : {}
  const action = typeof input.action === 'string' ? input.action : ''
  const output = d.type === 'unknown' ? d.output : d.type === 'plain_text' ? d.text : d.type === 'shell' ? d.output : null
  const payload = record(output) ? output.output : output
  const error = record(item.error) ? item.error.error : item.error
  const cause = record(output) ? output.error || error : error
  // Preserve partial output as well as a distinct failure reason. Let Paseo handle opaque payloads.
  if ((cause && typeof cause !== 'string') || (payload != null && typeof payload !== 'string')) return
  const raw = [...new Set([payload, cause].filter(Boolean))].join('\n\n')
  if (!raw || (action && !actions.has(action))) return
  const failed = item.status === 'failed' || !!cause
  const members = failed ? [] : snapshot(raw)
  const spawned = /^Spawned new agent: session_(.+?)_\d+_[\w-]+/.exec(raw)
  if (!failed && spawned) {
    const worker = member(spawned[1])
    worker.state = 'started'
    worker.task = typeof input.label === 'string' ? input.label : ''
    if (Array.isArray(input.tasks)) worker.activity = input.tasks.filter(t => typeof t === 'string').join('\n')
    members.push(worker)
  }
  if (!failed && raw.startsWith('Live swarms:')) {
    for (const match of raw.matchAll(/^  coordinator: (.+?) \[session_[\w-]+\]\r?\n  members: (\d+)/gm)) {
      const leader = member(match[1], 'coordinator')
      leader.progress = `${match[2]} 人`
      members.push(leader)
    }
  }
  if (!action && !members.length) return
  const inferred = spawned ? 'spawn' : raw.startsWith('Live swarms:') ? 'list_swarms'
    : raw.startsWith('Status snapshot for ') ? 'status' : 'list'
  const kind = action || inferred
  const target = typeof input.to_session === 'string' ? input.to_session : ''
  const meta = members.length > 1 ? `${members.length} ${kind === 'list_swarms' ? '组' : '人'}`
    : members[0]?.name ?? target.replace(/^session_(.+?)_\d+_[\w-]+$/, '$1')
  const problem = failed || members.some(m => m.state === 'failed')
  return { title: actions.get(kind) ?? '成员快照', status: failed ? '协调失败' : 'Swarm',
    members, raw, meta, count: 1, tone: problem ? 'danger' : 'normal' }
}

// Only consume standalone notifications. Keep the final Markdown outside the
// collapsible header so the worker's answer and any following prose stay visible.
export function swarmNotice(text: string): Row[] | undefined {
  const raw = text.trim()
  if (!raw.startsWith('[Jcode: ') || raw.includes('\n[Jcode: ')) return
  const dm = /^\[Jcode: Message from ([\w-]+)\] DM from \1: (.+)$/.exec(raw)
  const report = /^\[Jcode: Swarm\] Agent ([\w-]+) finished their work and is ready for more\.\n\nLane plan:\nPhase \d+ · (.+): (\d+\/\d+) completed\n\nFinal response:\n/.exec(raw)
  if (!dm && !report) return
  const worker = member((dm ?? report)![1])
  if (dm) worker.result = dm[2]
  if (report) {
    worker.task = report[2]
    worker.progress = report[3]
    worker.state = 'ready'
  }
  const rows: Row[] = [{ title: dm ? '成员消息' : '成员报告', status: 'Swarm', meta: worker.name,
    members: [worker], raw: report?.[0].trim() ?? raw, count: 1, tone: 'normal' }]
  if (report) rows.push({ title: '', status: '', meta: '', raw: raw.slice(report[0].length), count: 1, tone: 'markdown' })
  return rows
}

const fields = ['name', 'role', 'state', 'task', 'progress', 'activity', 'result'] as const

function mergeMember(current: Member | undefined, update: Member, resetTask: boolean): Member {
  const next: Member = current ? { ...current } : member(update.name)
  if (resetTask && update.task && update.task !== next.task) {
    next.progress = ''
    next.activity = ''
    next.result = ''
  }
  for (const field of fields) {
    if (update[field]) next[field] = update[field]
  }
  if ((update.state === 'ready' || update.state === 'idle' || update.state === 'stopped') && !update.activity) next.activity = ''
  return next
}

function mergeMembers(members: Member[], updates: Member[], resetTask = false): Member[] {
  const next = [...members]
  for (const update of updates) {
    const index = next.findIndex(item => item.name === update.name)
    const merged = mergeMember(index < 0 ? undefined : next[index], update, resetTask)
    if (index < 0) next.push(merged)
    else next[index] = merged
  }
  return next
}

export function applySwarmItem(state: SwarmDigest, item: unknown): SwarmDigest {
  if (!record(item) || typeof item.type !== 'string') return state
  if (item.type === 'assistant_message' && typeof item.text === 'string') {
    const rows = swarmNotice(item.text)
    const update = rows?.[0].members?.[0]
    if (!update) return state
    const memberUpdate = { ...update }
    if (rows?.[1]?.tone === 'markdown' && rows[1].raw) memberUpdate.result = rows[1].raw
    return { ...state, seen: true, members: mergeMembers(state.members, [memberUpdate]) }
  }
  if (item.type !== 'tool_call') return state
  if (item.status === 'running' || item.status === 'canceled') return state
  if (!record(item.detail)) return state
  const title = record(item.metadata) && typeof item.metadata.title === 'string' ? item.metadata.title : item.name
  if (title !== 'Coordinating agents') return state
  const card = swarm(item as unknown as ToolItem)
  if (!card) return state
  if (card.status === '协调失败') return { ...state, seen: true, error: card.raw }
  // The team directory describes other swarms too. Keep it in the timeline card,
  // not as members of this conversation's swarm.
  if (card.title === actions.get('list_swarms')) return { ...state, seen: true }
  return {
    ...state, seen: true, error: '',
    members: mergeMembers(state.members, card.members ?? [], card.title === actions.get('spawn')),
  }
}

export function digestSwarm(items: readonly unknown[]): SwarmDigest {
  let state = emptySwarmDigest()
  for (const item of items) state = applySwarmItem(state, item)
  return state
}
