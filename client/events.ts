export type Row = {
  members?: import('./swarm').Member[]
  tasks?: { name: string, status: string, agent: string }[]
  title: string
  status: string
  meta: string
  raw: string
  tone: 'normal' | 'success' | 'danger' | 'warning' | 'muted' | 'markdown'
  count: number
}

function row(title: string, status: string, raw: string, tone: Row['tone'], meta = ''): Row {
  return { title, status, raw, tone, meta, count: 1 }
}

// ACP can concatenate a notification, other tasks and normal Markdown in one message.
// Only consume a complete, known envelope. Never guess where a log ends.
const header = /^\[Jcode: Background task\] (?:\*\*Background task(?: (started|progress|elapsed review|stalled))?\*\* )?`([\w-]+)` · `([^`\n]+)`(?: \(`[^`\n]+`\))?([^\n]*)\n\n/
function notification(text: string) {
  const runtime = /^\[Jcode: Runtime\] 👉 (\d+) incomplete todos?\. Auto-poke continuing\. \/poke off to stop\.\n/.exec(text)
  if (runtime) return { id: '', card: row('自动继续', `${runtime[1]} 项待完成`, runtime[0], 'muted') }
  const match = header.exec(text)
  if (!match) return
  const [prefix, kind, id, title, tail] = match
  const body = text.slice(prefix.length)
  let end = ''
  let status = ''
  let meta = ''
  let tone: Row['tone'] = 'normal'
  if (kind === 'started') {
    status = '已启动'
    end = 'Jcode is running this in the background. Progress, checkpoints, and completion will appear here.'
    if (!body.startsWith(end)) return
  } else if (kind === 'progress') {
    const progress = /^\[[#= >-]+\] (\d{1,3}%) [·•] [^\n]+/.exec(body)
    if (!progress) return
    end = progress[0]
    status = '进度'
    meta = progress[1]
  } else if (kind) {
    const review = kind === 'elapsed review'
    status = review ? '仍在运行' : '暂无输出'
    tone = 'warning'
    meta = tail.match(/running ([\d.]+s)/)?.[1] ?? ''
    const suffix = review ? 'Leave healthy work running without restarting it.' : 'The watchdog re-arms if output resumes.'
    const position = body.indexOf(suffix)
    if (position < 0 || !body.slice(0, position).includes(`bg action="status" task_id="${id}"`)) return
    end = body.slice(0, position + suffix.length)
  } else {
    const result = / · [^·]*?\b(completed|failed|superseded|cancelled) · ([\d.]+s) · exit (n\/a|-?\d+)\s*$/.exec(tail)
    if (!result) return
    const footer = `_Full output:_ \`bg action="output" task_id="${id}"\``
    const position = body.indexOf(footer)
    if (position < 0) return
    end = body.slice(0, position + footer.length)
    const failed = result[1] === 'failed' || !['0', 'n/a'].includes(result[3])
    tone = failed ? 'danger' : result[1] === 'completed' ? 'success' : 'muted'
    status = failed ? '失败' : tone === 'success' ? '已完成' : result[1] === 'cancelled' ? '已取消' : '已替换'
    meta = result[2] + (failed && result[3] !== 'n/a' ? ` · 退出码 ${result[3]}` : '')
    const reason = end.match(/^_Failure:_ (.+)$/m)?.[1]
    if (failed && reason) meta += ` · ${reason}`
  }
  return { id, card: row(title, status, prefix + end, tone, meta) }
}

export function messages(text: string): Row[] | undefined {
  if (!text.includes('[Jcode: ')) return
  // Paseo keeps the last assistant reply outside a collapsed turn. Even a
  // plugin card for this standalone housekeeping notice would displace it.
  if (text.trim() === '[Jcode: Runtime] Auto-poke skipped: the turn was interrupted.') return []
  let rest = text
  const rows: Row[] = []
  let lastId = ''
  while (rest) {
    const start = rest.search(/^\[Jcode: /m)
    if (start < 0) break
    const before = rest.slice(0, start)
    // Leave quoted examples and code fences to the default renderer.
    if (/^ {0,3}(?:```|~~~)/m.test(before)) break
    const event = notification(rest.slice(start))
    if (!event) break
    if (before.trim()) rows.push(row('', '', before, 'markdown'))
    rest = rest.slice(start)
    const { card, id } = event
    rest = rest.slice(card.raw.length).replace(/^\n+/, '')
    const previous = rows.at(-1)
    if (id && id === lastId && previous?.status === '进度' && card.status === '进度') {
      previous.count++
      previous.meta = card.meta
      previous.raw += '\n\n' + card.raw
    } else rows.push(card)
    lastId = id
  }
  if (!rows.length) return
  if (rest.trim()) rows.push(row('', '', rest, 'markdown'))
  return rows
}

export function tool(title: string, raw: string, failed: boolean): Row | undefined {
  if (title === 'Updating plan' && raw.includes('"confidence_history"')) {
    try {
      const tasks = JSON.parse(raw.split('\n\nPlan:')[0])
      if (!Array.isArray(tasks) || !tasks.length || !tasks.every(t => typeof t?.name === 'string' && typeof t.status === 'string')) return
      const done = tasks.filter(t => t.status === 'completed').length
      const active = tasks.find(t => t.status === 'in_progress')
      const agent = active?.assigned_to
      const plan = row(active?.name ?? '任务计划', '计划', raw, failed ? 'danger' : done === tasks.length ? 'success' : 'normal',
        `${done}/${tasks.length}` + (typeof agent === 'string' && agent !== '@self' ? ` · ${agent}` : ''))
      plan.tasks = tasks.map(t => ({ name: t.name, status: t.status,
        agent: typeof t.assigned_to === 'string' && t.assigned_to !== '@self' ? t.assigned_to : '' }))
      return plan
    } catch { return }
  }
  if (title === 'Managing background tasks') {
    const task = /^(?:\[task |Task: |Task )([\w-]{6,})\b/m.exec(raw)
    if (!task) return
    const status = /(?:status: |^Status: )(completed|running|failed|cancelled|superseded)\b/m.exec(raw)?.[1]
    const bad = failed || status === 'failed'
    return row(raw.match(/^Name: (.+)$/m)?.[1] ?? task[1], bad ? '后台失败' : '后台查询', raw, bad ? 'danger' : 'muted')
  }
  if (title === 'Coordinating agents' && /session_[\w-]+/.test(raw)) {
    return row(raw.match(/session_[\w-]+/)![0], failed ? '协调失败' : '子代理', raw, failed ? 'danger' : 'normal')
  }
}
