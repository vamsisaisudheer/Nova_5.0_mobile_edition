# NOVA 7.0 PRO — Agent isolation branch

This branch is a safety copy for separating Agent mode from Normal NOVA Chat.

- Normal Chat must keep its existing `send()` path and app-command routing.
- Agent messages and history belong only to the Agent panel (`nova7_agent_history`).
- Agent commands are entered only from the Agent panel; the global `window.send` interception has been removed.
- This is an intermediate isolation change, not the completed persistent-listening Agent session.
- Build and on-device testing are still required before installing an APK.
