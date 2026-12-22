export const SWARM_HISTORY_PAGE = 200
// Keep an unusually long conversation bounded; newer pages are enough for current state.
export const SWARM_HISTORY_MAX_PAGES = 20

export interface SwarmHistoryCursor {
  epoch: string
  seq: number
  retirementCount?: number
}

interface SwarmHistoryEntry {
  item?: unknown
  seqStart?: number
}

export interface SwarmHistoryPage {
  error?: string | null
  entries?: readonly SwarmHistoryEntry[]
  hasOlder?: boolean
  startCursor?: SwarmHistoryCursor | null
}

export interface SwarmTimelineReader {
  refetch(options: {
    direction?: 'tail' | 'before' | 'after'
    cursor?: SwarmHistoryCursor
    limit?: number
  }): Promise<SwarmHistoryPage>
}

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

export function isSwarmItem(item: unknown): boolean {
  if (!record(item)) return false
  if (item.type === 'assistant_message' && typeof item.text === 'string') {
    return item.text.includes('[Jcode: Swarm]') || item.text.includes('[Jcode: Message from ')
  }
  if (item.type !== 'tool_call' || item.status === 'running' || item.status === 'canceled') return false
  const title = record(item.metadata) && typeof item.metadata.title === 'string' ? item.metadata.title : item.name
  return title === 'Coordinating agents'
}

/** Reads the conversation from newest to oldest in bounded pages, then returns it chronologically. */
export async function readSwarmHistory(timeline: SwarmTimelineReader): Promise<unknown[]> {
  const collected: { seq: number; order: number; item: unknown }[] = []
  const seenSeq = new Set<number>()
  let cursor: SwarmHistoryCursor | undefined
  let order = 0
  for (let page = 0; page < SWARM_HISTORY_MAX_PAGES; page += 1) {
    const result = await timeline.refetch({
      direction: page === 0 ? 'tail' : 'before',
      ...(cursor ? { cursor } : {}),
      limit: SWARM_HISTORY_PAGE,
    })
    if (result.error) throw new Error(result.error)
    const entries = result.entries ?? []
    for (const entry of entries) {
      const seq = typeof entry.seqStart === 'number' ? entry.seqStart : Number.MAX_SAFE_INTEGER
      if (typeof entry.seqStart === 'number' && seenSeq.has(seq)) continue
      if (typeof entry.seqStart === 'number') seenSeq.add(seq)
      collected.push({ seq, order: order++, item: entry.item })
    }
    if (!result.hasOlder || !entries.length) break
    const next = result.startCursor
    if (!record(next)) break
    if (cursor && cursor.seq === next.seq && cursor.epoch === next.epoch) break
    cursor = next
  }
  return collected.sort((a, b) => a.seq - b.seq || a.order - b.order).map(entry => entry.item)
}
