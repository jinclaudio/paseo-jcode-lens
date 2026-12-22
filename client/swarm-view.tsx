import type { PluginHostProps } from '@getpaseo/plugin/client'
import { Text, View } from 'react-native'
import { useLabels } from './labels'
import type { Member } from './swarm'

type Colors = PluginHostProps['theme']['colors']

export function stateInfo(state: string, colors: Colors) {
  const states: Record<string, [string, string]> = {
    started: ['◉ 已启动', colors.accent],
    running: ['◉ 进行中', colors.accent],
    ready: ['○ 就绪', colors.foregroundMuted],
    idle: ['○ 空闲', colors.foregroundMuted],
    stopped: ['– 已停止', colors.foregroundMuted],
    completed: ['✓ 已完成', colors.statusSuccess],
    in_progress: ['◉ 进行中', colors.accent],
    pending: ['○ 待开始', colors.foregroundMuted],
    blocked: ['! 受阻', colors.statusWarning],
    failed: ['× 失败', colors.statusDanger],
    cancelled: ['– 已取消', colors.foregroundMuted],
  }
  const entry = states[state]
  return entry ? { known: true, text: entry[0], color: entry[1] } : { known: false, text: state, color: colors.foregroundMuted }
}

export function SwarmMembers({ members, colors }: { members: Member[]; colors: Colors }) {
  const { label, t } = useLabels()
  return <View>
    {members.map(({ name, role, state, task, progress, activity, result }, index) => {
      const info = stateInfo(state, colors)
      return <View key={index} style={{ gap: 3, paddingHorizontal: 8, paddingVertical: 7 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <Text selectable style={{ color: colors.foreground, fontWeight: '600', fontSize: 14, flexShrink: 1 }}>{name}</Text>
          {!!role && <Text style={{ color: colors.foregroundMuted, fontSize: 12 }}>{role === 'coordinator' ? t('leader') : role === 'agent' ? label('子代理') : role}</Text>}
          {!!state && <Text style={{ color: info.color, fontSize: 13 }}>{info.known ? info.text.slice(0, 2) + label(info.text.slice(2)) : info.text}</Text>}
          {!!progress && <Text style={{ marginLeft: 'auto', color: colors.foregroundMuted, fontSize: 13 }}>{label(progress)}</Text>}
        </View>
        {!!task && <Text selectable style={{ color: colors.foreground, fontSize: 14, lineHeight: 20 }}>{task}</Text>}
        {!!activity && <Text selectable style={{ color: colors.foregroundMuted, fontSize: 13 }}>{activity}</Text>}
        {!!result && <Text selectable style={{ color: colors.foreground, fontSize: 13, lineHeight: 19 }}>{t('recent')} {result}</Text>}
      </View>
    })}
  </View>
}
