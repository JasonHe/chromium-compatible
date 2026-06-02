---
name: chromium-compatible
description: Diagnose and repair Codex Chrome extension compatibility on Chromium-family browsers such as Brave, Microsoft Edge, Chromium, Vivaldi, and Chrome without patching Codex.app or bundled Chrome plugin scripts.
---

# Chromium Compatible

Use this skill when the user asks why the Codex Chrome extension works in Brave, Edge, Chromium, Vivaldi, or another Chromium-family browser but Codex still reports Chrome as disconnected, or when they ask to install, remove, validate, or roll back the Chromium compatibility bridge.

## Rules

- Do not patch `/Applications/Codex.app`, `app.asar`, or official `openai-bundled/chrome` scripts.
- Start with read-only status checks unless the user explicitly asks for install/remove.
- Treat browser profile evidence, native messaging host evidence, and running-process evidence as separate signals.
- Do not claim the Codex setting page is fixed unless live evidence proves it. The app-side Chrome-only status path may require official Codex support or an explicit compatibility bridge.
- Before removing anything, verify it is the Codex extension id `hehggadaopoacecdllhhajmbjkdcmajg` or the user-specified extension id.

## Commands

From the plugin root:

```bash
node scripts/chromium-compatible.js status
node scripts/chromium-compatible.js status --json
node scripts/chromium-compatible.js doctor
node scripts/chromium-compatible.js bridge install --browser brave --profile Default --dry-run
node scripts/chromium-compatible.js bridge install --browser brave --profile Default
node scripts/chromium-compatible.js bridge remove --dry-run
node scripts/chromium-compatible.js bridge remove
node scripts/chromium-compatible.js open-extensions --browser brave --profile Default --dry-run
```

## Expected Handoff

Report:

- Which Chromium-family browser and profile contain the Codex extension.
- Whether the extension has an installed version directory and enabled profile registration.
- Whether native messaging host manifests exist and point at an executable host.
- Whether a Google Chrome compatibility symlink exists.
- Which commands were run and whether any were dry-run only.
- Remaining limitation around Codex app setting-page synchronization.

