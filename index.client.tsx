import type { PluginClientContext, PluginTimelineItemProps } from '@getpaseo/plugin/client'
import { Markdown } from '@getpaseo/plugin/client/ui'
import { useState } from 'react'
import { View, Pressable, Text } from 'react-native'
import { z } from 'zod'
import { useLabels } from './client/labels'
import { messages, tool, type Row } from './client/events'
import { memberSchema, swarm, swarmNotice } from './client/swarm'
import { SwarmComposerPill } from './client/swarm-pill'
import { SwarmMembers, stateInfo } from './client/swarm-view'

const schema = z.object({
  members: z.array(memberSchema).optional(),
  tasks: z.array(z.object({ name: z.string(), status: z.string(), agent: z.string() })).optional(),
  title: z.string(), status: z.string(), meta: z.string(), raw: z.string(), count: z.number(),
  tone: z.enum(['normal', 'success', 'danger', 'warning', 'muted', 'markdown']),
})
const kind = 'jcode-activity'
function render(data: Row) {
  return { type: 'plugin' as const, kind, version: 1, data }
}

function Details({ item: { data: { tasks, members, raw } }, theme: { colors }, layout }: PluginTimelineItemProps<Row>) {
  const [showRaw, setShowRaw] = useState(false)
  const { chinese, label, t } = useLabels()
  const structured = !!tasks || !!members?.length
  return <View>
    {members?.length ? <SwarmMembers members={members} colors={colors} /> : null}
    {tasks?.map(({ name, status, agent }, index) => {
      const info = stateInfo(status, colors)
      const current = status === 'in_progress'
      return <View key={index} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingHorizontal: 8, paddingVertical: 6 }}>
        <Text style={{ color: info.color, fontSize: 13, lineHeight: 20, minWidth: chinese ? 62 : 98 }}>{info.known ? info.text.slice(0, 2) + label(info.text.slice(2)) : info.text}</Text>
        <Text selectable style={{ flex: 1, lineHeight: 20, fontSize: 14, fontWeight: current ? '600' : '400', color: colors.foreground }}>
          {name}{!!agent && <Text style={{ color: colors.foregroundMuted, fontSize: 12 }}>  {agent}</Text>}
        </Text>
      </View>
    })}
    {structured && <Pressable accessibilityRole="button" aria-expanded={showRaw} accessibilityState={{ expanded: showRaw }}
      onPress={() => setShowRaw(value => !value)} style={{ alignSelf: 'flex-start', justifyContent: 'center', minHeight: layout.compact ? 44 : 32, paddingHorizontal: 8 }}>
      <Text style={{ color: colors.foregroundMuted, fontSize: 12 }}>{members ? t(showRaw ? 'hideOutput' : 'showOutput') : t(showRaw ? 'hide' : 'show')}</Text>
    </Pressable>}
    {(!structured || showRaw) && <Text selectable style={{ color: colors.foreground, fontFamily: layout.platform === 'ios' ? 'Menlo' : 'monospace', fontSize: 12, lineHeight: 18, padding: 8 }}>{raw}</Text>}
  </View>
}

function Activity(props: PluginTimelineItemProps<Row>) {
  const { item, theme: { colors }, layout } = props
  const [open, toggle] = useState(!!item.data.members?.length)
  const { chinese, label, t } = useLabels()
  const { raw, count, tone } = item.data
  const title = item.data.members ? label(item.data.title) : !chinese && item.data.tasks && !item.data.tasks.some(task => task.status === 'in_progress')
    ? 'Task list' : item.data.title === '自动继续' && item.data.status.endsWith('项待完成') ? label(item.data.title) : item.data.title
  const status = label(item.data.status)
  const meta = item.data.members ? label(item.data.meta) : chinese ? item.data.meta : item.data.meta.replace(' · 退出码 ', ' · exit ')
  if (tone === 'markdown') return <Markdown>{raw}</Markdown>
  const color = { normal: colors.accent, muted: colors.foregroundMuted, danger: colors.statusDanger,
    success: colors.statusSuccess, warning: colors.statusWarning }[tone]
  const detail = count > 1 ? `${meta} · ${count}${chinese ? ' 次更新' : ' updates'}` : meta
  return <View style={{ borderLeftWidth: 2, borderLeftColor: color, paddingLeft: 10, marginVertical: 2 }}>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} aria-expanded={open}
      accessibilityLabel={`${status} ${title} ${detail}, ${open ? t('collapse') : t('expand')} ${item.data.members?.length ? t('members') : item.data.tasks ? t('list') : t('log')}`}
      onPress={() => toggle(value => !value)}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 9,
        minHeight: layout.compact ? 44 : 32, backgroundColor: pressed ? colors.surface2 : colors.surface1, paddingHorizontal: 8 })}>
      <Text style={{ color, fontSize: 13, fontWeight: '600' }}>{status}</Text>
      <View style={{ flex: 1, minWidth: 0, flexDirection: layout.compact || tone === 'danger' ? 'column' : 'row', paddingVertical: 5 }}>
        <Text numberOfLines={open ? undefined : 2} style={{ color: colors.foreground, fontSize: 14, flexShrink: 1 }}>{title}</Text>
        {!!detail && <Text style={{ color: tone === 'danger' ? color : colors.foregroundMuted, fontSize: 13, marginLeft: layout.compact || tone === 'danger' ? 0 : 'auto' }}>{detail}</Text>}
      </View>
      <Text style={{ color: colors.foregroundMuted, fontSize: 16 }}>{open ? '⌄' : '›'}</Text>
    </Pressable>
    {open && <Details {...props} />}
  </View>
}

export default function contribute(client: PluginClientContext) {
  const renderer = client.addTimelineRenderer({ kind, version: 1, schema, Component: Activity })
  const pill = client.addComposerPillItem({ id: 'swarm', title: 'Swarm', Component: SwarmComposerPill })
  const assistant = client.addTimelineTransformer({ id: 'events', query: { itemType: 'assistant_message' }, transform({ item }) {
    const rows = swarmNotice(item.text) ?? messages(item.text)
    if (rows) return { items: rows.map(render) }
  } })
  const tools = client.addTimelineTransformer({ id: 'tools', query: { itemType: 'tool_call' }, transform({ item }) {
    const snapshot = swarm(item)
    if (snapshot) return { items: [render(snapshot)] }
    const title = item.metadata?.title ?? item.name
    if (typeof title !== 'string' || (item.metadata?.kind != null && item.metadata.kind !== item.name) || item.error) return
    const d = item.detail
    const raw = d.type === 'shell' && d.command === title ? d.output
      : d.type === 'plain_text' && d.label === title ? d.text : undefined
    if (!raw) return
    const data = tool(title, raw, item.status === 'failed')
    if (data) return { items: [render(data)] }
  } })
  return () => { pill(); tools(); assistant(); renderer() }
}
