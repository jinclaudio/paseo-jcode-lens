Jcode Lens turns Jcode plans into checklists in the Paseo conversation. Expand a plan to see each task, its status and any assigned agent. The original JSON is available separately.

Background task rows show progress, duration and failure details when available. Select a row to read the original notification. Consecutive progress updates for the same task are grouped within a single message.

Requires Paseo 0.20.2 or newer and an installed, authenticated Jcode CLI on the daemon host. Select Jcode Lens for new conversations. Existing custom ACP sessions continue through their original provider. Labels follow Paseo’s language, with English and Chinese supported.

Paseo launches `jcode acp` for discovery and sessions. Prompts, attachments and tool results are handled by Jcode and its configured services under the user's permissions. Paseo and Jcode manage session storage. The plugin adds no separate telemetry, storage or runtime downloads. The timeline renderer matches message formats, so another agent using the same format may also match. It omits the standalone interrupted auto-poke notice to keep the preceding reply visible.
