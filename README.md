# Chromium Compatible

Independent Codex plugin for diagnosing and repairing Codex Chrome extension compatibility on Chromium-family browsers such as Brave, Microsoft Edge, Chromium, Vivaldi, and Google Chrome.

This project deliberately avoids patching:

- `/Applications/Codex.app/Contents/Resources/app.asar`
- `/Applications/Codex.app/Contents/Resources/plugins/openai-bundled/plugins/chrome`
- official `~/.codex/plugins/cache/openai-bundled/chrome/*/scripts`

It provides a Codex plugin manifest, a skill handoff, documentation, and a no-dependency Node CLI. It can diagnose browser/profile/native-host state and can create or remove an explicit macOS compatibility profile adapter when the user opts in.

## Install In Codex

```bash
codex plugin marketplace add JasonHe/chromium-compatible
codex plugin add chromium-compatible@chromium-compatible
```

After installing, ask Codex to use the `chromium-compatible` skill, or run the CLI from the installed plugin path shown by:

```bash
codex plugin list --marketplace chromium-compatible
```

To refresh after a repository update:

```bash
codex plugin marketplace upgrade chromium-compatible
codex plugin remove chromium-compatible@chromium-compatible
codex plugin add chromium-compatible@chromium-compatible
```

## Current Contents

| Path | Type | Purpose |
| --- | --- | --- |
| `.agents/plugins/marketplace.json` | Codex marketplace manifest | Lets Codex install this repository as a plugin marketplace. |
| `plugins/chromium-compatible/.codex-plugin/plugin.json` | Codex plugin manifest | Declares the personal plugin and points Codex at the skill directory. |
| `plugins/chromium-compatible/skills/chromium-compatible/SKILL.md` | Codex skill | Tells future Codex sessions when and how to use this compatibility package. |
| `plugins/chromium-compatible/scripts/chromium-compatible.js` | Node CLI | Runs status checks, bridge dry-runs, bridge install/remove, native-host checks, and extension-page opening. |
| `plugins/chromium-compatible/docs/PLAN.md` | Plan | MVP, long-term architecture, risks, rollback strategy, and acceptance criteria. |
| `plugins/chromium-compatible/docs/ARCHITECTURE.md` | Architecture | Browser/profile/native-host evidence model and bridge design. |
| `plugins/chromium-compatible/docs/TESTING.md` | Testing | Commands used to validate the MVP and expected behavior. |

## Quick Start

```bash
cd plugins/chromium-compatible
node scripts/chromium-compatible.js status
node scripts/chromium-compatible.js status --json
node scripts/chromium-compatible.js bridge install --browser brave --profile Default --dry-run
node scripts/chromium-compatible.js native-host install --browser brave --dry-run
node scripts/chromium-compatible.js bridge remove --dry-run
node scripts/chromium-compatible.js native-host remove --browser brave --dry-run
node scripts/chromium-compatible.js open-extensions --browser brave --profile Default --dry-run
```

The bridge creates a small Chrome profile adapter under `~/Library/Application Support/Google/Chrome`: a bridge-owned `Local State` file plus symlinks for `Preferences`, `Secure Preferences`, and `Extensions/<extension-id>`.

The default extension id is `hehggadaopoacecdllhhajmbjkdcmajg`. Override it with:

```bash
node scripts/chromium-compatible.js status --extension-id <id>
```

## Boundary

Codex currently has an internal app-side status path that checks Google Chrome-specific locations. An independent plugin cannot replace that internal API directly. This project instead provides an explicit compatibility adapter that makes the official Chrome-only checks see the real Chromium-family profile while leaving official Codex files untouched.
