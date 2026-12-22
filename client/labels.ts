import { defineTranslations, useTranslation } from '@getpaseo/plugin/client'

const labels = defineTranslations({ resources: {
  en: { show: 'Show raw JSON', hide: 'Hide raw JSON', expand: 'Expand', collapse: 'Collapse', list: 'checklist', log: 'original message' },
  zh: { show: '查看原始 JSON', hide: '收起原始 JSON', expand: '展开', collapse: '收起', list: '任务清单', log: '原始记录' },
} })

const english = new Map(Object.entries({
  已启动: 'Started', 进度: 'Progress', 仍在运行: 'Running', 暂无输出: 'Stalled', 失败: 'Failed', 已完成: 'Completed',
  已取消: 'Cancelled', 已替换: 'Superseded', 计划: 'Plan', 自动继续: 'Resuming', 后台失败: 'Task failed',
  后台查询: 'Task lookup', 协调失败: 'Coordination failed', 子代理: 'Agent', 进行中: 'In progress', 待开始: 'Pending', 受阻: 'Blocked',
}))

export function useLabels() {
  const { locale, t } = useTranslation(labels)
  const chinese = /^zh\b/i.test(locale)
  function label(value: string) {
    if (chinese) return value
    return english.get(value) ?? value.replace(/^(\d+) 项待完成$/, '$1 remaining')
  }
  return { chinese, label, t }
}
