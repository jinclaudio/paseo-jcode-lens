Jcode Lens turns Jcode plans into checklists in the Paseo conversation. Expand a plan to see each task, its status and any assigned agent. The original JSON is available separately.

**Swarm** cards show assignments, member states, progress, recent output and reports when supplied. Members are expanded by default. Select **Show original output** for details. Each card is a snapshot, not a poll or a separate agent session. Ask Jcode to list Swarm members in a standalone call for a new snapshot. Mixed batches retain Paseo's default rendering.

A **Swarm** pill stays above the composer with the conversation's latest known member count, or an error when coordination fails. Select it for members, tasks, progress, messages and reports. The pill reads the Paseo timeline API, follows new events and restores history after reopening a conversation. It is independent of turn folding and appears only in conversations with Swarm activity.

Paseo's default **Collapse turns** setting folds tool cards in the timeline into a summary row once a turn finishes. Expand that row to see them, or choose **Collapse tool calls** or **Full** under Chat display to keep the timeline cards visible in finished turns. The plugin SDK cannot override turn folding, so the persistent summary lives above the composer.

Background task rows show progress, duration and failure details when available. Select a row to read the original notification. Consecutive progress updates for the same task are grouped within a single message.

Requires Paseo 0.20.2 or newer and an installed, authenticated Jcode CLI on the daemon host. Select Jcode Lens for new conversations. Existing custom ACP sessions continue through their original provider. Labels follow Paseo’s language, with English and Chinese supported.

Paseo launches `jcode acp` for discovery and sessions. Prompts, attachments and tool results are handled by Jcode and its configured services under the user's permissions. Paseo and Jcode manage session storage. The plugin adds no separate telemetry, storage or runtime downloads. The timeline renderer matches message formats, so another agent using the same format may also match. It omits the standalone interrupted auto-poke notice to keep the preceding reply visible.
