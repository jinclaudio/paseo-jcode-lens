Jcode Lens turns Jcode plans into checklists in the Paseo conversation. Expand a plan to see each task, its status and any assigned agent. The original JSON is available separately.

Background task rows show progress, duration and failure details when available. Select a row to read the original notification. Consecutive progress updates for the same task are grouped within a single message.

Requires Paseo 0.20.2 or newer and a Jcode agent connected through ACP. Interface labels follow Paseo’s language, with Chinese and English supported. No additional account or configuration is needed.

The client plugin reads assistant messages and tool results provided by Paseo. It does not store them, send data to external services, run commands or download software. Recognition uses message formats, so another agent emitting the same format may also match. Other timeline plugins can affect which renderer handles a message.
