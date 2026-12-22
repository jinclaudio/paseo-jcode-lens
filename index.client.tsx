import type { PluginClientContext, PluginTimelineItemProps } from '@getpaseo/plugin/client'
import { Markdown } from '@getpaseo/plugin/client/ui'
import { useState } from 'react'
import { View, Pressable, Text } from 'react-native'
import { z } from 'zod'
import { messages, tool, type Row } from './client/events'

const schema = z.object({
  tasks: z.array(z.object({ name: z.string(), status: z.string(), agent: z.string() })).optional(),
  title: z.string(), status: z.string(), meta: z.string(), raw: z.string(), count: z.number(),
  tone: z.enum(['normal', 'success', 'danger', 'warning', 'muted', 'markdown']),
})
const kind = 'jcode-activity'
function render(data: Row) {
  return { type: 'plugin' as const, kind, version: 1, data }
}

function Details({ item: { data: { tasks, raw } }, theme: { colors }, layout }: PluginTimelineItemProps<Row>) {
  const [showRaw, setShowRaw] = useState(false)
  const states = new Map([
    ['completed', ['✓ 已完成', colors.statusSuccess]],
    ['in_progress', ['◉ 进行中', colors.accent]],
    ['pending', ['○ 待开始', colors.foregroundMuted]],
    ['blocked', ['! 受阻', colors.statusWarning]],
    ['failed', ['× 失败', colors.statusDanger]],
    ['cancelled', ['– 已取消', colors.foregroundMuted]],
  ])
  return <View>
    {tasks?.map(({ name, status, agent }, index) => {
      const [label, color] = states.get(status) ?? [status, colors.foregroundMuted]
      const current = status === 'in_progress'
      return <View key={index} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingHorizontal: 8, paddingVertical: 6 }}>
        <Text style={{ color, fontSize: 13, lineHeight: 20, minWidth: 62 }}>{label}</Text>
        <Text selectable style={{ flex: 1, lineHeight: 20, fontSize: 14, fontWeight: current ? '600' : '400', color: colors.foreground }}>
          {name}{!!agent && <Text style={{ color: colors.foregroundMuted, fontSize: 12 }}>  {agent}</Text>}
        </Text>
      </View>
    })}
    {tasks && <Pressable accessibilityRole="button" aria-expanded={showRaw} accessibilityState={{ expanded: showRaw }}
      onPress={() => setShowRaw(value => !value)} style={{ alignSelf: 'flex-start', justifyContent: 'center', minHeight: layout.compact ? 44 : 32, paddingHorizontal: 8 }}>
      <Text style={{ color: colors.foregroundMuted, fontSize: 12 }}>{showRaw ? '收起原始 JSON' : '查看原始 JSON'}</Text>
    </Pressable>}
    {(!tasks || showRaw) && <Text selectable style={{ color: colors.foreground, fontFamily: layout.platform === 'ios' ? 'Menlo' : 'monospace', fontSize: 12, lineHeight: 18, padding: 8 }}>{raw}</Text>}
  </View>
}

function Activity(props: PluginTimelineItemProps<Row>) {
  const { item, theme: { colors }, layout } = props
  const [open, toggle] = useState(false)
  const { title, status, raw, meta, count, tone } = item.data
  if (tone === 'markdown') return <Markdown>{raw}</Markdown>
  const color = { normal: colors.accent, muted: colors.foregroundMuted, danger: colors.statusDanger,
    success: colors.statusSuccess, warning: colors.statusWarning }[tone]
  const detail = count > 1 ? `${meta} · ${count} 次更新` : meta
  return <View style={{ borderLeftWidth: 2, borderLeftColor: color, paddingLeft: 10, marginVertical: 2 }}>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} aria-expanded={open}
      accessibilityLabel={`${status} ${title} ${detail}，${open ? '收起' : '展开'}${item.data.tasks ? '任务清单' : '原始记录'}`}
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
  const assistant = client.addTimelineTransformer({ id: 'events', query: { itemType: 'assistant_message' }, transform({ item }) {
    const rows = messages(item.text)
    if (rows) return { items: rows.map(render) }
  } })
  const tools = client.addTimelineTransformer({ id: 'tools', query: { itemType: 'tool_call' }, transform({ item }) {
    const title = item.metadata?.title
    if (typeof title !== 'string' || item.metadata?.kind !== item.name || item.error) return
    const d = item.detail
    const raw = d.type === 'shell' && d.command === title ? d.output
      : d.type === 'plain_text' && d.label === title ? d.text : undefined
    if (!raw) return
    const data = tool(title, raw, item.status === 'failed')
    if (data) return { items: [render(data)] }
  } })
  return () => { tools(); assistant(); renderer() }
}
