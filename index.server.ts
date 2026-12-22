import type { PluginServerContext } from '@getpaseo/plugin/server'
import { runAcpProvider } from '@getpaseo/plugin/server/acp'

export default function contribute(server: PluginServerContext) {
  // Generic ACP handles cannot be decoded by Paseo's plugin provider.
  // Leave the legacy `jcode` ID available for existing conversations.
  server.registerProvider(runAcpProvider({
    id: 'jcode-lens',
    label: 'Jcode Lens',
    description: 'Jcode CLI via Agent Client Protocol',
    icon: 'assets/jcode.svg',
    command: ['jcode', 'acp'],
  }))
  return () => {}
}
