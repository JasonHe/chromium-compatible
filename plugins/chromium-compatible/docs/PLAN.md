# Plan

## MVP

The first deliverable is a Codex personal plugin plus no-dependency CLI that can run on this Mac without modifying official Codex resources.

MVP scope:

- Discover Chromium-family browsers on macOS: Brave, Google Chrome, Microsoft Edge, Chromium, and Vivaldi.
- Scan user data roots, profile directories, extension version directories, and profile preference registration.
- Check native messaging host manifests for the Codex extension origin and executable host path.
- Check running-process evidence without treating it as required for success.
- Report the compatibility adapter state at the Google Chrome profile location used by the current Codex app-side status path.
- Provide explicit `bridge install`, `bridge remove`, `native-host install`, `native-host remove`, and `open-extensions` commands.
- Make every write action opt-in and provide `--dry-run`.

## Long-Term Architecture

Preferred evolution:

1. Official status provider API from Codex App: let a personal plugin report browser/profile/native-host state directly into the settings UI.
2. Browser registry layer: maintain a tested table for macOS, Windows, and Linux profile roots and native host manifest locations.
3. Native host installer: install manifests per browser family without relying on Google Chrome directories.
4. Profile adapter: expose compatibility data to legacy Chrome-only checks only when explicitly requested.
5. MCP/tool integration: surface `status`, `repair`, `rollback`, and `open extension page` as callable tools rather than shell-only commands.

## Risks

- Codex App may continue to hard-code Google Chrome in internal status logic. A personal plugin cannot change that without official API support.
- Chromium browsers may change native messaging manifest locations or preference schemas.
- Extension enabled state can be ambiguous if browser preferences omit state fields.
- A profile adapter can make app-side status green, but it is a compatibility shim, not a clean upstream fix.
- Native host process evidence is transient; absence of a running host process does not prove broken connectivity.

## Rollback

Rollback commands:

```bash
node scripts/chromium-compatible.js bridge remove --dry-run
node scripts/chromium-compatible.js bridge remove
node scripts/chromium-compatible.js native-host remove --browser brave --dry-run
node scripts/chromium-compatible.js native-host remove --browser brave
```

Removal is conservative:

- `bridge remove` removes only bridge-owned files and symlinks recorded in the adapter metadata.
- It refuses to remove real directories, unowned `Local State` files, or unexpected symlink targets.
- `native-host remove` only removes a manifest whose name and allowed origin match the configured Codex extension.

## Acceptance Criteria

- On a Brave-only machine, `status` identifies the Brave profile containing extension id `hehggadaopoacecdllhhajmbjkdcmajg`.
- `status --json` includes browser, profile, version, native host, process, and bridge evidence.
- `bridge install --dry-run` shows the intended source profile and Google Chrome adapter targets without writing.
- `bridge install` creates the explicit profile adapter: bridge-owned `Local State` plus `Preferences`, `Secure Preferences`, and extension-directory symlinks.
- `native-host install --browser brave` creates a Brave-specific native messaging host manifest that points at the installed official Codex host binary.
- `bridge remove --dry-run` and `bridge remove` are safe and refuse to delete non-symlink data.
- The project does not patch Codex.app, app.asar, or official bundled plugin scripts.
- With the adapter installed, the official Chrome-only `check-extension-installed.js --json` reports `installed: true`, `enabled: true`, and exit code `0`.
