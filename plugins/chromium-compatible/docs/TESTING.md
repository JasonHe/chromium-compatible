# Testing And Acceptance

Run from:

```bash
cd plugins/chromium-compatible
```

## Syntax

```bash
node --check scripts/chromium-compatible.js
```

Expected: no output and exit code `0`.

Observed on 2026-06-02: passed.

## Read-Only Status

```bash
node scripts/chromium-compatible.js status --json
node scripts/chromium-compatible.js status
node scripts/chromium-compatible.js doctor
```

Expected:

- Brave is detected on this machine.
- Brave Default profile contains extension id `hehggadaopoacecdllhhajmbjkdcmajg`.
- Native host manifest evidence is reported separately.
- Existing Chrome compatibility adapter is reported, not modified.

Observed on 2026-06-02 after bridge and native-host install:

- Overall status: `green`.
- Default browser: Brave Browser via `com.brave.browser`.
- Best profile: Brave Browser / Default / extension version `1.1.5`.
- Chrome adapter exists with bridge-owned `Local State`, `Preferences`, `Secure Preferences`, and extension-directory mappings.
- Brave-specific native host manifest exists and points to the official Codex host binary in the installed plugin version directory.

## Bridge Dry Runs

```bash
node scripts/chromium-compatible.js bridge install --browser brave --profile Default --dry-run
node scripts/chromium-compatible.js bridge remove --dry-run
```

Expected:

- Install dry-run shows every adapter target without writing.
- Remove dry-run reports exactly which bridge-owned files and symlinks would be removed.

Observed on 2026-06-02: dry-runs reported only the adapter-owned `Local State`, `Preferences`, `Secure Preferences`, extension directory, and metadata paths.

## Official Plugin Reinstall A/B

The official Chrome plugin was removed and reinstalled:

```bash
codex plugin remove chrome@openai-bundled
codex plugin add chrome@openai-bundled
codex plugin list --marketplace openai-bundled
```

Observed:

- `chrome@openai-bundled` returned as `installed, enabled`.
- The reinstalled official helper scripts contained no Brave-specific code.

With bridge and Brave native host removed:

```bash
node scripts/chromium-compatible.js bridge remove
node scripts/chromium-compatible.js native-host remove --browser brave
cd "$(find ~/.codex/plugins/cache/openai-bundled/chrome -maxdepth 1 -type d -name '[0-9]*' | sort -V | tail -n 1)"
node scripts/check-extension-installed.js --json
```

Observed:

- Official check failed with `Could not find a Chrome profile directory with Preferences`.
- Exit code was `3`.

After reinstalling the adapter:

```bash
cd plugins/chromium-compatible
node scripts/chromium-compatible.js bridge install --browser brave --profile Default
node scripts/chromium-compatible.js native-host install --browser brave
cd "$(find ~/.codex/plugins/cache/openai-bundled/chrome -maxdepth 1 -type d -name '[0-9]*' | sort -V | tail -n 1)"
node scripts/check-extension-installed.js --json
```

Observed:

- Official check returned `installed: true`, `enabled: true`.
- Exit code was `0`.

## Functional Browser Test

Using the official Chrome plugin `browser-client.mjs`, the extension backend was verified after reinstalling the adapter.

Observed:

- `agent.browsers.list()` exposed a `type: "extension"` backend.
- `browser.user.openTabs()` returned Brave tabs.
- A temporary tab opened `https://example.com/`.
- The tab title was `Example Domain`.

## Plugin Manifest

```bash
node -e "const fs=require('fs'); const j=JSON.parse(fs.readFileSync('.codex-plugin/plugin.json','utf8')); for (const k of ['name','version','description','author','skills','interface']) if (!(k in j)) throw new Error('missing '+k); console.log('manifest ok')"
```

Observed on 2026-06-02: passed.

The plugin-creator validator was also attempted from the project root:

```bash
python3 ~/.codex/skills/.system/plugin-creator/scripts/validate_plugin.py plugins/chromium-compatible
```

It did not complete because the local Python environment lacked `yaml` (`ModuleNotFoundError: No module named 'yaml'`). The manifest was still parsed and checked with Node.

## Optional Write Tests

Only run after reviewing the dry-run output:

```bash
node scripts/chromium-compatible.js bridge install --browser brave --profile Default
node scripts/chromium-compatible.js native-host install --browser brave
node scripts/chromium-compatible.js bridge remove
node scripts/chromium-compatible.js native-host remove --browser brave
```

These commands are reversible. `bridge remove` refuses to delete unowned profile data.
