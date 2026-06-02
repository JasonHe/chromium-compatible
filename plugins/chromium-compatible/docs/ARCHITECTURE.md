# Architecture

## Evidence Model

The CLI reports three independent categories:

- Profile evidence: browser user data root, profile directory, extension directory, version folders, `Secure Preferences` or `Preferences` registration, enabled/disabled state.
- Native host evidence: native messaging manifest path, allowed origin for the Codex extension id, configured host binary path, and executable bit.
- Runtime evidence: process names for browser helpers and extension host processes. This is useful but transient.

The summary turns green only when profile evidence and native host evidence are both present. A running process is not required because Chromium service workers and native hosts may sleep between messages.

## Browser Discovery

macOS browser roots:

| Browser | App | Profile root |
| --- | --- | --- |
| Brave | `/Applications/Brave Browser.app` | `~/Library/Application Support/BraveSoftware/Brave-Browser` |
| Chrome | `/Applications/Google Chrome.app` | `~/Library/Application Support/Google/Chrome` |
| Edge | `/Applications/Microsoft Edge.app` | `~/Library/Application Support/Microsoft Edge` |
| Chromium | `/Applications/Chromium.app` | `~/Library/Application Support/Chromium` |
| Vivaldi | `/Applications/Vivaldi.app` | `~/Library/Application Support/Vivaldi` |

The CLI also includes initial Windows and Linux path tables, but macOS is the tested platform for this MVP.

## Compatibility Bridge

The current Codex App has an internal status path that checks Google Chrome profile locations. A single extension-directory symlink is not enough, because the official Chrome-only checker first requires a usable Chrome profile with `Local State` and `Default/Preferences`.

The bridge command creates a small profile adapter under:

```text
~/Library/Application Support/Google/Chrome
```

The adapter contains:

```text
Local State                                      bridge-owned minimal file
Default/Preferences                             symlink to Brave profile Preferences
Default/Secure Preferences                      symlink to Brave profile Secure Preferences
Default/Extensions/<extension-id>               symlink to Brave extension directory
```

This is intentionally opt-in. It is not the preferred long-term architecture. It is the least-invasive workaround for legacy app-side Chrome-only detection when official status APIs are unavailable.

## Native Host Installer

The MVP can inspect native host manifests and includes guarded install/remove commands. It does not modify browser extension code. A manifest is considered valid only if:

- `name` matches `com.openai.codexextension`.
- `allowed_origins` contains `chrome-extension://hehggadaopoacecdllhhajmbjkdcmajg/`.
- `path` points to an existing executable host binary.

After an official plugin reinstall, the old Google/Chrome manifest may still point at a stale `latest` symlink. The CLI resolves the actual installed version directory, such as `~/.codex/plugins/cache/openai-bundled/chrome/26.527.60818`, and uses that executable path when installing a Brave-specific manifest.

## Non-Goals

- No app.asar patching.
- No bundled `openai-bundled/chrome` script patching.
- No Brave-only hard-coded success path.
- No claim that Codex settings UI is synchronized unless verified live.
