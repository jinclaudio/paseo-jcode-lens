import { defineTranslations, useTranslation } from '@getpaseo/plugin/client'

const labels = defineTranslations({ resources: {
  en: { leader: 'Coordinator', recent: 'Latest output:', members: 'members', showOutput: 'Show original output', hideOutput: 'Hide original output',
    swarm: 'Swarm', swarmFailed: 'Swarm error', swarmEmpty: 'No Swarm details yet.',
    swarmHint: 'Last known Jcode Swarm state for this conversation. Expand the turn details in the timeline to read the original events.',
    show: 'Show raw JSON', hide: 'Hide raw JSON', expand: 'Expand', collapse: 'Collapse', list: 'checklist', log: 'original message' },
  zh: { leader: '协调者', recent: '最近输出：', members: '成员列表', showOutput: '查看原始输出', hideOutput: '收起原始输出',
    swarm: 'Swarm', swarmFailed: 'Swarm 失败', swarmEmpty: '暂无 Swarm 记录。',
    swarmHint: '此对话最近已知的 Jcode Swarm 状态。原始事件可在时间线展开回合查看。',
    show: '查看原始 JSON', hide: '收起原始 JSON', expand: '展开', collapse: '收起', list: '任务清单', log: '原始记录' },
} })

const english = new Map(Object.entries({
  成员快照: 'Member snapshot', 状态快照: 'Status snapshot', 团队列表: 'Teams', 分工计划: 'Assignments',
  分派任务: 'Assignment', 等待成员: 'Wait for agents', 执行摘要: 'Execution summary', 成员消息: 'Message',
  停止成员: 'Stop agent', 恢复成员: 'Resume agent', 重试任务: 'Retry task', 成员报告: 'Report',
  就绪: 'Ready', 空闲: 'Idle', 已停止: 'Stopped',
  已启动: 'Started', 进度: 'Progress', 仍在运行: 'Running', 暂无输出: 'Stalled', 失败: 'Failed', 已完成: 'Completed',
  已取消: 'Cancelled', 已替换: 'Superseded', 计划: 'Plan', 自动继续: 'Resuming', 后台失败: 'Task failed',
  后台查询: 'Task lookup', 协调失败: 'Coordination failed', 子代理: 'Agent', 进行中: 'In progress', 待开始: 'Pending', 受阻: 'Blocked',
}))

export function useLabels() {
  const { locale, t } = useTranslation(labels)
  const chinese = /^zh\b/i.test(locale)
  function label(value: string) {
    if (chinese) return value
    if (value === '1 人') return '1 member'
    if (/^\d+ 人$/.test(value)) return value.replace(' 人', ' members')
    if (/^\d+ 组$/.test(value)) return value.replace(' 组', ' teams')
    return english.get(value) ?? value.replace(/^(\d+) 项待完成$/, '$1 remaining')
  }
  return { chinese, label, t }
}
