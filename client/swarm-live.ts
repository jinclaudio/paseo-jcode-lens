import { usePaseo } from '@getpaseo/plugin/client'
import { useEffect, useSyncExternalStore } from 'react'
import { applySwarmItem, digestSwarm, emptySwarmDigest, type SwarmDigest } from './swarm'
import { isSwarmItem, readSwarmHistory } from './swarm-history'
const RETRY_MS = 3000
const MAX_RETRIES = 5

type Paseo = ReturnType<typeof usePaseo>
type Timeline = ReturnType<Paseo['agents']['ref']>['timeline']
type TimelineEvent = Parameters<Parameters<Timeline['subscribe']>[0]>[0]

function createStore(paseo: Paseo, agentId: string) {
  let timeline: Timeline | null = null
  try {
    timeline = paseo.agents.ref(agentId).timeline
  } catch {
    timeline = null
  }
  let snapshot: SwarmDigest | undefined
  const listeners = new Set<() => void>()
  let consumers = 0
  let active = false
  let connectedOnce = false
  let subscription: ReturnType<Timeline['subscribe']> | null = null
  let retryTimer: ReturnType<typeof setTimeout> | null = null
  let retries = 0
  let draining = false
  let reloadPending = false
  let pending: unknown[] = []

  function publish(next: SwarmDigest | undefined) {
    if (next === snapshot) return
    snapshot = next
    for (const listener of listeners) listener()
  }

  function subscribe(listener: () => void) {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }

  function getSnapshot() {
    return snapshot
  }

  function requestReload(discardPending = false) {
    if (!active || !timeline) return
    if (discardPending) pending = []
    reloadPending = true
    if (!draining) void drain()
  }

  async function drain() {
    if (draining) return
    draining = true
    try {
      while (active && reloadPending && timeline) {
        reloadPending = false
        const entries = await readSwarmHistory(timeline)
        if (!active) return
        if (reloadPending) continue
        let next = digestSwarm(entries)
        for (const item of pending) next = applySwarmItem(next, item)
        pending = []
        publish(next.seen ? next : undefined)
      }
    } catch (error) {
      if (active) console.warn('[Jcode Lens] Could not refresh Swarm timeline', error)
    } finally {
      draining = false
      if (active && reloadPending) void drain()
    }
  }

  function scheduleReconnect() {
    if (!active || retryTimer || retries >= MAX_RETRIES) return
    retries += 1
    retryTimer = setTimeout(() => {
      retryTimer = null
      if (active) connect()
    }, RETRY_MS)
  }

  function lost(sub: ReturnType<Timeline['subscribe']>) {
    if (subscription !== sub) return
    subscription = null
    void sub.release().catch(() => undefined)
    scheduleReconnect()
  }

  function handleEvent(event: TimelineEvent, sub: ReturnType<Timeline['subscribe']>) {
    if (!active) return
    const payload = event.event
    if (payload.type === 'error') {
      lost(sub)
      return
    }
    if (payload.type === 'replacement' || payload.type === 'rewind' || payload.type === 'subscription_restored') {
      requestReload(true)
      return
    }
    if (payload.type !== 'timeline' || !isSwarmItem(payload.item)) return
    if (draining) {
      pending.push(payload.item)
      return
    }
    const base = snapshot ?? emptySwarmDigest()
    const next = applySwarmItem(base, payload.item)
    if (next !== base) publish(next.seen ? next : undefined)
  }

  function connect() {
    if (!active || !timeline || subscription) return
    try {
      let sub!: ReturnType<Timeline['subscribe']>
      sub = timeline.subscribe(event => handleEvent(event, sub))
      subscription = sub
      void sub.ready.then(() => {
        if (!active || subscription !== sub) return
        retries = 0
        if (connectedOnce) requestReload(true)
        connectedOnce = true
      }, () => {
        lost(sub)
      })
    } catch {
      scheduleReconnect()
    }
  }

  function disconnect() {
    active = false
    connectedOnce = false
    retries = 0
    if (retryTimer) clearTimeout(retryTimer)
    retryTimer = null
    const sub = subscription
    subscription = null
    if (sub) void sub.release().catch(() => undefined)
  }

  function acquire() {
    consumers += 1
    if (consumers > 1) return
    active = true
    connect()
    requestReload()
  }

  function release() {
    consumers = Math.max(0, consumers - 1)
    if (consumers === 0) disconnect()
  }

  return { subscribe, getSnapshot, acquire, release }
}

const stores = new WeakMap<Paseo, Map<string, ReturnType<typeof createStore>>>()

function getStore(paseo: Paseo, agentId: string) {
  let perHost = stores.get(paseo)
  if (!perHost) {
    perHost = new Map()
    stores.set(paseo, perHost)
  }
  let store = perHost.get(agentId)
  if (!store) {
    store = createStore(paseo, agentId)
    perHost.set(agentId, store)
  }
  return store
}

export function useSwarmDigest(agentId: string): SwarmDigest | undefined {
  const paseo = usePaseo()
  const store = getStore(paseo, agentId)
  const digest = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot)
  useEffect(() => {
    store.acquire()
    return () => store.release()
  }, [store])
  return digest
}
