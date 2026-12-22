import type { PluginComposerPillItemProps, PluginComposerPillPopoverProps } from '@getpaseo/plugin/client'
import { ComposerPill, ScrollView } from '@getpaseo/plugin/client/ui'
import { Text, View } from 'react-native'
import { useLabels } from './labels'
import { useSwarmDigest } from './swarm-live'
import { SwarmMembers } from './swarm-view'

function SwarmPopover({ agentId, theme: { colors } }: PluginComposerPillPopoverProps) {
  const digest = useSwarmDigest(agentId)
  const { t } = useLabels()
  const members = digest?.members ?? []
  return <View style={{ flex: 1, minHeight: 0 }}>
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 14, gap: 10 }}>
      <Text style={{ color: colors.foregroundMuted, fontSize: 12, lineHeight: 17 }}>{t('swarmHint')}</Text>
      {!!digest?.error && <Text selectable style={{ color: colors.statusDanger, fontSize: 13, lineHeight: 19 }}>{digest.error}</Text>}
      {members.length ? <SwarmMembers members={members} colors={colors} /> : !digest?.error && <Text style={{ color: colors.foregroundMuted, fontSize: 13 }}>{t('swarmEmpty')}</Text>}
    </ScrollView>
  </View>
}

export function SwarmComposerPill({ agentId, openPopover }: PluginComposerPillItemProps) {
  const digest = useSwarmDigest(agentId)
  const { label, t } = useLabels()
  if (!digest?.seen) return null
  const count = digest.members.length
  const pillLabel = count ? `${t('swarm')} · ${label(`${count} 人`)}` : digest.error ? t('swarmFailed') : t('swarm')
  return <ComposerPill icon="Waypoints" label={pillLabel} onPress={() => openPopover(SwarmPopover)} />
}
