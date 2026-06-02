#!/usr/bin/env node
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const childProcess = require("child_process");

const DEFAULT_EXTENSION_ID = "hehggadaopoacecdllhhajmbjkdcmajg";
const DEFAULT_NATIVE_HOST_NAME = "com.openai.codexextension";
const BRIDGE_METADATA_FILENAME = ".codex-chromium-compatible-bridge.json";
const CODEX_OPENAI_CHROME_CACHE =
  path.join(os.homedir(), ".codex", "plugins", "cache", "openai-bundled", "chrome");

const BROWSERS = [
  {
    id: "brave",
    name: "Brave Browser",
    bundleIds: ["com.brave.Browser", "com.brave.browser"],
    macAppNames: ["Brave Browser.app"],
    processHints: ["Brave Browser", "Brave Browser Helper"],
    macUserData: ["Library", "Application Support", "BraveSoftware", "Brave-Browser"],
    macNativeHosts: [["Library", "Application Support", "BraveSoftware", "Brave-Browser", "NativeMessagingHosts"]],
    linuxUserData: [".config", "BraveSoftware", "Brave-Browser"],
    linuxNativeHosts: [[".config", "BraveSoftware", "Brave-Browser", "NativeMessagingHosts"]],
    winUserData: ["BraveSoftware", "Brave-Browser", "User Data"],
    winNativeHosts: [["BraveSoftware", "Brave-Browser", "User Data", "NativeMessagingHosts"]],
  },
  {
    id: "edge",
    name: "Microsoft Edge",
    bundleIds: ["com.microsoft.edgemac"],
    macAppNames: ["Microsoft Edge.app"],
    processHints: ["Microsoft Edge", "Microsoft Edge Helper"],
    macUserData: ["Library", "Application Support", "Microsoft Edge"],
    macNativeHosts: [["Library", "Application Support", "Microsoft Edge", "NativeMessagingHosts"]],
    linuxUserData: [".config", "microsoft-edge"],
    linuxNativeHosts: [[".config", "microsoft-edge", "NativeMessagingHosts"]],
    winUserData: ["Microsoft", "Edge", "User Data"],
    winNativeHosts: [["Microsoft", "Edge", "User Data", "NativeMessagingHosts"]],
  },
  {
    id: "chrome",
    name: "Google Chrome",
    bundleIds: ["com.google.Chrome"],
    macAppNames: ["Google Chrome.app"],
    processHints: ["Google Chrome", "Google Chrome Helper"],
    macUserData: ["Library", "Application Support", "Google", "Chrome"],
    macNativeHosts: [["Library", "Application Support", "Google", "Chrome", "NativeMessagingHosts"]],
    linuxUserData: [".config", "google-chrome"],
    linuxNativeHosts: [[".config", "google-chrome", "NativeMessagingHosts"]],
    winUserData: ["Google", "Chrome", "User Data"],
    winNativeHosts: [["Google", "Chrome", "User Data", "NativeMessagingHosts"]],
  },
  {
    id: "chromium",
    name: "Chromium",
    bundleIds: ["org.chromium.Chromium"],
    macAppNames: ["Chromium.app"],
    processHints: ["Chromium", "Chromium Helper"],
    macUserData: ["Library", "Application Support", "Chromium"],
    macNativeHosts: [["Library", "Application Support", "Chromium", "NativeMessagingHosts"]],
    linuxUserData: [".config", "chromium"],
    linuxNativeHosts: [[".config", "chromium", "NativeMessagingHosts"]],
    winUserData: ["Chromium", "User Data"],
    winNativeHosts: [["Chromium", "User Data", "NativeMessagingHosts"]],
  },
  {
    id: "vivaldi",
    name: "Vivaldi",
    bundleIds: ["com.vivaldi.Vivaldi"],
    macAppNames: ["Vivaldi.app"],
    processHints: ["Vivaldi", "Vivaldi Helper"],
    macUserData: ["Library", "Application Support", "Vivaldi"],
    macNativeHosts: [["Library", "Application Support", "Vivaldi", "NativeMessagingHosts"]],
    linuxUserData: [".config", "vivaldi"],
    linuxNativeHosts: [[".config", "vivaldi", "NativeMessagingHosts"]],
    winUserData: ["Vivaldi", "User Data"],
    winNativeHosts: [["Vivaldi", "User Data", "NativeMessagingHosts"]],
  },
];

const PROFILE_DIR_PATTERN = /^(Default|Profile \d+|Guest Profile|System Profile)$/;

function main() {
  const args = parseArgs(process.argv.slice(2));
  const command = args._[0] || "status";
  const options = {
    extensionId: String(args["extension-id"] || process.env.CODEX_CHROMIUM_EXTENSION_ID || DEFAULT_EXTENSION_ID),
    nativeHostName: String(args["native-host"] || process.env.CODEX_CHROMIUM_NATIVE_HOST || DEFAULT_NATIVE_HOST_NAME),
    browser: args.browser ? String(args.browser).toLowerCase() : null,
    profile: args.profile ? String(args.profile) : null,
    json: Boolean(args.json),
    dryRun: Boolean(args["dry-run"]),
    yes: Boolean(args.yes),
  };

  try {
    if (args.help || command === "help") return printHelp();
    if (command === "status") return outputStatus(scanStatus(options), options);
    if (command === "bridge") return runBridge(args._[1] || "status", options);
    if (command === "native-host") return runNativeHost(args._[1] || "status", options);
    if (command === "open-extensions") return openExtensions(options);
    if (command === "doctor") return outputDoctor(scanStatus(options), options);
    throw new Error(`Unknown command: ${command}`);
  } catch (error) {
    if (options.json) {
      console.log(JSON.stringify({ ok: false, error: error.message }, null, 2));
    } else {
      console.error(`Error: ${error.message}`);
    }
    process.exitCode = 1;
  }
}

function parseArgs(argv) {
  const parsed = { _: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--") {
      parsed._.push(...argv.slice(i + 1));
      break;
    }
    if (!arg.startsWith("--")) {
      parsed._.push(arg);
      continue;
    }
    const eq = arg.indexOf("=");
    if (eq !== -1) {
      parsed[arg.slice(2, eq)] = arg.slice(eq + 1);
      continue;
    }
    const key = arg.slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith("--") && !["json", "dry-run", "yes", "help"].includes(key)) {
      parsed[key] = next;
      i += 1;
    } else {
      parsed[key] = true;
    }
  }
  return parsed;
}

function printHelp() {
  console.log(`Chromium Compatible

Usage:
  chromium-compatible.js status [--json] [--browser brave] [--profile Default]
  chromium-compatible.js doctor [--json]
  chromium-compatible.js bridge status|install|remove [--browser brave] [--profile Default] [--dry-run] [--yes]
  chromium-compatible.js native-host status|install|remove [--browser brave] [--dry-run] [--yes]
  chromium-compatible.js open-extensions [--browser brave] [--profile Default] [--dry-run]

Principles:
  - Does not patch Codex.app, app.asar, or openai-bundled/chrome scripts.
  - Write actions are explicit and reversible.
  - Status uses browser profile, native host, and process evidence separately.`);
}

function runBridge(action, options) {
  const status = scanStatus(options);
  if (action === "status") return outputBridgeStatus(status, options);
  if (!["install", "remove"].includes(action)) throw new Error(`Unknown bridge action: ${action}`);
  const selected = action === "install" || options.browser ? selectBridgeSource(status, options) : null;
  const targetProfile = options.profile || (selected ? selected.profile.profileDirectory : "Default");
  const target = chromeBridgeTarget(options.extensionId, targetProfile);
  const result = action === "install"
    ? installBridge(selected, target, options)
    : removeBridge(target, selected, options);
  return outputAction(result, options);
}

function runNativeHost(action, options) {
  const status = scanStatus(options);
  if (action === "status") return outputNativeHostStatus(status, options);
  if (!["install", "remove"].includes(action)) throw new Error(`Unknown native-host action: ${action}`);
  const selected = selectBrowser(status, options);
  const manifestSource = findBestNativeHostSource(status, options);
  if (action === "install") {
    const result = installNativeHost(selected.browser, manifestSource, options);
    return outputAction(result, options);
  }
  const result = removeNativeHost(selected.browser, options);
  return outputAction(result, options);
}

function scanStatus(options) {
  const processEvidence = getProcessEvidence();
  const browsers = BROWSERS
    .filter((browser) => !options.browser || browser.id === options.browser || browser.name.toLowerCase().includes(options.browser))
    .map((browser) => scanBrowser(browser, options, processEvidence));
  const defaultBrowser = getDefaultBrowser();
  const chromeBridge = scanChromeBridge(options.extensionId);
  const officialPlugin = scanOfficialPlugin(options.extensionId);
  const bestProfile = chooseBestProfile(browsers);
  const summary = summarize({ browsers, chromeBridge, officialPlugin, bestProfile });

  return {
    generatedAt: new Date().toISOString(),
    platform: process.platform,
    extensionId: options.extensionId,
    nativeHostName: options.nativeHostName,
    defaultBrowser,
    officialPlugin,
    browsers,
    bestProfile,
    chromeBridge,
    summary,
  };
}

function scanBrowser(browser, options, processEvidence) {
  const appPaths = findMacApps(browser);
  const userDataRoot = userDataPath(browser);
  const profiles = scanProfiles(userDataRoot, options.extensionId, options.profile);
  const nativeHosts = scanNativeHosts(browser, options);
  const running = browser.processHints.some((hint) => processEvidence.text.toLowerCase().includes(hint.toLowerCase()));
  return {
    id: browser.id,
    name: browser.name,
    bundleIds: browser.bundleIds,
    appPaths,
    installed: appPaths.length > 0 || exists(userDataRoot),
    running,
    userDataRoot,
    profiles,
    nativeHosts,
    extensionManagementUrl: `chrome://extensions/?id=${options.extensionId}`,
  };
}

function findMacApps(browser) {
  if (process.platform !== "darwin") return [];
  const bases = ["/Applications", path.join(os.homedir(), "Applications")];
  const found = [];
  for (const base of bases) {
    for (const appName of browser.macAppNames) {
      const appPath = path.join(base, appName);
      if (exists(appPath)) found.push(appPath);
    }
  }
  return found;
}

function userDataPath(browser) {
  if (process.platform === "darwin") return path.join(os.homedir(), ...browser.macUserData);
  if (process.platform === "win32") return path.join(localAppData(), ...browser.winUserData);
  return path.join(os.homedir(), ...browser.linuxUserData);
}

function nativeHostDirectories(browser) {
  if (process.platform === "darwin") return browser.macNativeHosts.map((parts) => path.join(os.homedir(), ...parts));
  if (process.platform === "win32") return browser.winNativeHosts.map((parts) => path.join(localAppData(), ...parts));
  return browser.linuxNativeHosts.map((parts) => path.join(os.homedir(), ...parts));
}

function localAppData() {
  return process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
}

function scanProfiles(userDataRoot, extensionId, profileFilter) {
  if (!exists(userDataRoot)) return [];
  const dirs = safeReaddir(userDataRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && PROFILE_DIR_PATTERN.test(entry.name))
    .map((entry) => entry.name)
    .filter((name) => !profileFilter || name === profileFilter);
  return dirs.map((profileDirectory) => scanProfile(userDataRoot, profileDirectory, extensionId));
}

function scanProfile(userDataRoot, profileDirectory, extensionId) {
  const profilePath = path.join(userDataRoot, profileDirectory);
  const extensionPath = path.join(profilePath, "Extensions", extensionId);
  const extensionStat = safeLstat(extensionPath);
  const versions = listVersions(extensionPath);
  const preferences = readExtensionPreferences(profilePath, extensionId);
  const installed = versions.length > 0 || Boolean(preferences.registered);
  const disabled = preferences.state === 0 || preferences.disableReasons.length > 0;
  const enabled = installed && preferences.registered && !disabled;
  return {
    profileDirectory,
    profilePath,
    extensionPath,
    extensionPathExists: Boolean(extensionStat),
    extensionPathIsSymlink: Boolean(extensionStat && extensionStat.isSymbolicLink()),
    extensionPathSymlinkTarget: extensionStat && extensionStat.isSymbolicLink() ? safeReadlink(extensionPath) : null,
    installed,
    registered: preferences.registered,
    enabled,
    disabled,
    state: preferences.state,
    disableReasons: preferences.disableReasons,
    versions,
    manifestVersion: preferences.manifestVersion,
    preferencesPath: preferences.preferencesPath,
  };
}

function listVersions(extensionPath) {
  if (!exists(extensionPath)) return [];
  return safeReaddir(extensionPath, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && /^\d/.test(entry.name))
    .map((entry) => entry.name)
    .sort(compareVersionsDescending);
}

function compareVersionsDescending(a, b) {
  return b.localeCompare(a, undefined, { numeric: true, sensitivity: "base" });
}

function readExtensionPreferences(profilePath, extensionId) {
  const candidates = ["Secure Preferences", "Preferences"].map((name) => path.join(profilePath, name));
  for (const preferencesPath of candidates) {
    const json = readJson(preferencesPath);
    const settings = json && json.extensions && json.extensions.settings && json.extensions.settings[extensionId];
    if (!settings) continue;
    return {
      preferencesPath,
      registered: true,
      state: typeof settings.state === "number" ? settings.state : null,
      disableReasons: Array.isArray(settings.disable_reasons) ? settings.disable_reasons : [],
      manifestVersion: settings.manifest && settings.manifest.version ? settings.manifest.version : null,
    };
  }
  return {
    preferencesPath: null,
    registered: false,
    state: null,
    disableReasons: [],
    manifestVersion: null,
  };
}

function scanNativeHosts(browser, options) {
  return nativeHostDirectories(browser).map((directory) => {
    const manifestPath = path.join(directory, `${options.nativeHostName}.json`);
    const manifest = readJson(manifestPath);
    const allowedOrigins = manifest && Array.isArray(manifest.allowed_origins) ? manifest.allowed_origins : [];
    const hostPath = manifest && typeof manifest.path === "string" ? manifest.path : null;
    return {
      directory,
      manifestPath,
      exists: exists(manifestPath),
      name: manifest && manifest.name ? manifest.name : null,
      allowedOriginMatches: allowedOrigins.includes(`chrome-extension://${options.extensionId}/`),
      allowedOrigins,
      hostPath,
      hostExists: hostPath ? exists(hostPath) : false,
      hostExecutable: hostPath ? isExecutable(hostPath) : false,
    };
  });
}

function scanChromeBridge(extensionId) {
  const root = chromeUserDataRoot();
  const profilePath = path.join(root, "Default");
  const metadataPath = chromeBridgeMetadataPath();
  const metadata = readJson(metadataPath);
  const targets = chromeBridgeTargets(extensionId);
  const paths = targets.map((item) => {
    const stat = safeLstat(item.target);
    const isSymlink = Boolean(stat && stat.isSymbolicLink());
    return {
      kind: item.kind,
      target: item.target,
      exists: Boolean(stat),
      isSymlink,
      symlinkTarget: isSymlink ? safeReadlink(item.target) : null,
      bridgeOwnedFile: item.kind === "local-state" && isBridgeOwnedFile(item.target),
    };
  });
  const requiredKinds = new Set(["local-state", "preferences", "extension-directory"]);
  const requiredOk = paths
    .filter((item) => requiredKinds.has(item.kind))
    .every((item) => item.isSymlink || item.bridgeOwnedFile);
  const extensionItem = paths.find((item) => item.kind === "extension-directory");
  return {
    root,
    profilePath,
    metadataPath,
    metadata,
    installed: requiredOk,
    target: extensionItem ? extensionItem.target : chromeBridgeTarget(extensionId, "Default"),
    exists: extensionItem ? extensionItem.exists : false,
    isSymlink: extensionItem ? extensionItem.isSymlink : false,
    symlinkTarget: extensionItem ? extensionItem.symlinkTarget : null,
    paths,
  };
}

function scanOfficialPlugin(extensionId) {
  const pluginPath = resolveOfficialChromePluginRoot();
  const extensionIdPath = pluginPath ? path.join(pluginPath, "scripts", "extension-id.json") : null;
  const json = readJson(extensionIdPath);
  const hostPath = pluginPath ? path.join(pluginPath, "extension-host", process.platform === "darwin" ? "macos" : process.platform, process.arch === "arm64" ? "arm64" : "x64", process.platform === "win32" ? "extension-host.exe" : "extension-host") : null;
  return {
    pluginPath,
    cacheRoot: CODEX_OPENAI_CHROME_CACHE,
    exists: pluginPath ? exists(pluginPath) : false,
    extensionIdPath,
    configuredExtensionId: json && (json.extensionId || json.id) ? (json.extensionId || json.id) : null,
    extensionIdMatches: json ? Object.values(json).includes(extensionId) : null,
    expectedHostPath: hostPath,
    expectedHostExists: hostPath ? exists(hostPath) : false,
    expectedHostExecutable: hostPath ? isExecutable(hostPath) : false,
  };
}

function resolveOfficialChromePluginRoot() {
  const latest = path.join(CODEX_OPENAI_CHROME_CACHE, "latest");
  if (exists(latest)) return latest;
  const candidates = safeReaddir(CODEX_OPENAI_CHROME_CACHE, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join(CODEX_OPENAI_CHROME_CACHE, entry.name))
    .filter((dir) => exists(path.join(dir, "scripts", "extension-id.json")))
    .sort(comparePluginVersionDirs);
  return candidates[candidates.length - 1] || null;
}

function comparePluginVersionDirs(a, b) {
  return path.basename(a).localeCompare(path.basename(b), undefined, {
    numeric: true,
    sensitivity: "base",
  });
}

function chromeBridgeTarget(extensionId, profileDirectory) {
  return path.join(chromeUserDataRoot(), profileDirectory, "Extensions", extensionId);
}

function chromeUserDataRoot() {
  return path.join(os.homedir(), "Library", "Application Support", "Google", "Chrome");
}

function chromeBridgeMetadataPath() {
  return path.join(chromeUserDataRoot(), BRIDGE_METADATA_FILENAME);
}

function chromeBridgeTargets(extensionId) {
  const root = chromeUserDataRoot();
  const profilePath = path.join(root, "Default");
  return [
    { kind: "local-state", target: path.join(root, "Local State") },
    { kind: "preferences", target: path.join(profilePath, "Preferences") },
    { kind: "secure-preferences", target: path.join(profilePath, "Secure Preferences") },
    { kind: "extension-directory", target: chromeBridgeTarget(extensionId, "Default") },
    { kind: "singleton-lock", target: path.join(root, "SingletonLock") },
  ];
}

function isBridgeOwnedFile(filePath) {
  const json = readJson(filePath);
  return Boolean(json && json.chromium_compatible_bridge && json.chromium_compatible_bridge.createdBy === "chromium-compatible");
}

function selectBridgeSource(status, options) {
  const selectedBrowser = selectBrowser(status, options);
  const profile = selectedBrowser.browser.profiles.find((item) => item.installed && item.enabled)
    || selectedBrowser.browser.profiles.find((item) => item.installed);
  if (!profile) throw new Error(`No installed Codex extension profile found for ${selectedBrowser.browser.name}`);
  return { browser: selectedBrowser.browser, profile };
}

function selectBrowser(status, options) {
  const browser = options.browser
    ? status.browsers.find((item) => item.id === options.browser || item.name.toLowerCase().includes(options.browser))
    : status.browsers.find((item) => item.profiles.some((profile) => profile.enabled))
      || status.browsers.find((item) => item.profiles.some((profile) => profile.installed))
      || status.browsers.find((item) => item.installed);
  if (!browser) throw new Error("No matching Chromium-family browser found");
  return { browser };
}

function installBridge(selected, target, options) {
  if (process.platform !== "darwin") throw new Error("Profile bridge is currently implemented for macOS only");
  const plan = buildBridgePlan(selected, options);
  const actions = [];
  for (const item of plan.items) {
    const action = planInstallAction(item, options);
    if (action) actions.push(action);
  }
  actions.push({
    action: options.dryRun ? "would-write-metadata" : "write-metadata",
    kind: "metadata",
    target: plan.metadataPath,
  });
  const result = {
    action: "bridge install",
    dryRun: options.dryRun,
    sourceBrowser: selected.browser.name,
    sourceProfile: selected.profile.profileDirectory,
    targetProfile: "Default",
    changed: actions.some((item) => item.changed),
    message: options.dryRun ? "Would install Chrome profile adapter." : "Installed Chrome profile adapter.",
    plan,
    actions,
  };

  if (!options.dryRun) {
    for (const item of plan.items) applyInstallItem(item, options);
    fs.mkdirSync(path.dirname(plan.metadataPath), { recursive: true });
    fs.writeFileSync(plan.metadataPath, `${JSON.stringify(planMetadata(plan), null, 2)}\n`, "utf8");
  }
  return result;
}

function removeBridge(target, selected, options) {
  const metadata = readJson(chromeBridgeMetadataPath());
  const metadataItems = Array.isArray(metadata && metadata.items) ? metadata.items : [];
  const fallbackItems = chromeBridgeTargets(options.extensionId).map((item) => ({
    kind: item.kind,
    target: item.target,
  }));
  const items = metadataItems.length > 0 ? metadataItems : fallbackItems;
  const actions = items.map((item) => planRemoveAction(item, options)).filter(Boolean);
  if (exists(chromeBridgeMetadataPath())) {
    actions.push({
      action: options.dryRun ? "would-remove-metadata" : "remove-metadata",
      kind: "metadata",
      target: chromeBridgeMetadataPath(),
      changed: true,
    });
  }
  const result = {
    action: "bridge remove",
    dryRun: options.dryRun,
    target: chromeUserDataRoot(),
    changed: actions.some((item) => item.changed),
    message: options.dryRun ? "Would remove Chrome profile adapter." : "Removed Chrome profile adapter.",
    actions,
  };
  if (!options.dryRun) applyRemoveActions(actions);
  return result;
}

function buildBridgePlan(selected, options) {
  const sourceRoot = selected.browser.userDataRoot;
  const sourceProfile = selected.profile.profilePath;
  const root = chromeUserDataRoot();
  const adapterProfile = path.join(root, "Default");
  const extensionSource = selected.profile.extensionPath;
  if (!exists(extensionSource)) throw new Error(`Source extension path does not exist: ${extensionSource}`);

  const items = [
    {
      kind: "local-state",
      type: "file",
      target: path.join(root, "Local State"),
      content: adapterLocalState(selected),
      required: true,
    },
    {
      kind: "preferences",
      type: "symlink",
      source: path.join(sourceProfile, "Preferences"),
      target: path.join(adapterProfile, "Preferences"),
      required: true,
    },
    {
      kind: "secure-preferences",
      type: "symlink",
      source: path.join(sourceProfile, "Secure Preferences"),
      target: path.join(adapterProfile, "Secure Preferences"),
      required: false,
    },
    {
      kind: "extension-directory",
      type: "symlink",
      source: extensionSource,
      target: chromeBridgeTarget(options.extensionId, "Default"),
      required: true,
    },
    {
      kind: "singleton-lock",
      type: "singleton-symlink",
      source: path.join(sourceRoot, "SingletonLock"),
      target: path.join(root, "SingletonLock"),
      required: false,
    },
  ].filter((item) => item.required || exists(item.source));

  return {
    bridgeVersion: "0.1.0",
    sourceBrowser: selected.browser.name,
    sourceBrowserId: selected.browser.id,
    sourceProfile: selected.profile.profileDirectory,
    sourceProfilePath: selected.profile.profilePath,
    adapterRoot: root,
    adapterProfile,
    metadataPath: chromeBridgeMetadataPath(),
    items,
  };
}

function adapterLocalState(selected) {
  return {
    chromium_compatible_bridge: {
      createdBy: "chromium-compatible",
      sourceBrowser: selected.browser.name,
      sourceProfile: selected.profile.profileDirectory,
    },
    profile: {
      last_used: "Default",
      last_active_profiles: ["Default"],
      profiles_order: ["Default"],
      info_cache: {
        Default: {
          name: selected.profile.profileDirectory,
        },
      },
    },
  };
}

function planInstallAction(item, options) {
  if (item.type === "file") {
    const existing = safeLstat(item.target);
    if (!existing) return { action: "create-file", kind: item.kind, target: item.target, changed: true };
    if (isBridgeOwnedFile(item.target)) return { action: "replace-owned-file", kind: item.kind, target: item.target, changed: true };
    if (options.force) return { action: "replace-file", kind: item.kind, target: item.target, changed: true };
    throw new Error(`Refusing to overwrite non-bridge file: ${item.target}`);
  }

  if (item.type === "symlink") {
    if (!exists(item.source)) {
      if (item.required) throw new Error(`Required source is missing: ${item.source}`);
      return null;
    }
    return planSymlinkAction(item, item.source, options);
  }

  if (item.type === "singleton-symlink") {
    const singletonTarget = safeReadlink(item.source);
    if (!singletonTarget) {
      if (item.required) throw new Error(`Required singleton lock is missing: ${item.source}`);
      return null;
    }
    return planSymlinkAction(item, singletonTarget, options);
  }

  return null;
}

function planSymlinkAction(item, wantedTarget, options) {
  const existing = safeLstat(item.target);
  if (!existing) {
    return { action: "create-symlink", kind: item.kind, source: wantedTarget, target: item.target, changed: true };
  }
  if (existing.isSymbolicLink()) {
    const currentTarget = safeReadlink(item.target);
    if (currentTarget === wantedTarget) {
      return { action: "keep-symlink", kind: item.kind, source: wantedTarget, target: item.target, changed: false };
    }
    if (options.force) {
      return {
        action: "replace-symlink",
        kind: item.kind,
        source: wantedTarget,
        target: item.target,
        previousTarget: currentTarget,
        changed: true,
      };
    }
  }
  throw new Error(`Refusing to overwrite non-bridge path: ${item.target}`);
}

function applyInstallItem(item, options) {
  if (item.type === "file") {
    fs.mkdirSync(path.dirname(item.target), { recursive: true });
    if (exists(item.target) && !isBridgeOwnedFile(item.target) && !options.force) {
      throw new Error(`Refusing to overwrite non-bridge file: ${item.target}`);
    }
    fs.writeFileSync(item.target, `${JSON.stringify(item.content, null, 2)}\n`, "utf8");
    return;
  }

  const linkTarget = item.type === "singleton-symlink" ? safeReadlink(item.source) : item.source;
  if (!linkTarget) return;
  const existing = safeLstat(item.target);
  if (existing) {
    if (!existing.isSymbolicLink()) throw new Error(`Refusing to overwrite non-symlink path: ${item.target}`);
    const currentTarget = safeReadlink(item.target);
    if (currentTarget === linkTarget) return;
    if (!options.force) throw new Error(`Refusing to replace existing symlink: ${item.target}`);
    fs.unlinkSync(item.target);
  }
  fs.mkdirSync(path.dirname(item.target), { recursive: true });
  fs.symlinkSync(linkTarget, item.target, item.kind === "extension-directory" ? "dir" : "file");
}

function planMetadata(plan) {
  return {
    schemaVersion: 1,
    bridgeVersion: plan.bridgeVersion,
    createdAt: new Date().toISOString(),
    sourceBrowser: plan.sourceBrowser,
    sourceBrowserId: plan.sourceBrowserId,
    sourceProfile: plan.sourceProfile,
    sourceProfilePath: plan.sourceProfilePath,
    adapterRoot: plan.adapterRoot,
    adapterProfile: plan.adapterProfile,
    items: plan.items.map((item) => ({
      kind: item.kind,
      type: item.type,
      source: item.source || null,
      target: item.target,
    })),
  };
}

function planRemoveAction(item, options) {
  const stat = safeLstat(item.target);
  if (!stat) return { action: "skip-missing", kind: item.kind, target: item.target, changed: false };
  if (item.kind === "local-state") {
    if (!isBridgeOwnedFile(item.target)) {
      if (!options.force) throw new Error(`Refusing to remove non-bridge Local State: ${item.target}`);
    }
    return { action: "remove-file", kind: item.kind, target: item.target, changed: true };
  }
  if (!stat.isSymbolicLink()) throw new Error(`Refusing to remove non-symlink bridge path: ${item.target}`);
  const linkTarget = safeReadlink(item.target);
  if (item.kind === "extension-directory" && !String(linkTarget).includes(`/Extensions/${options.extensionId}`)) {
    throw new Error(`Refusing to remove unexpected extension symlink target: ${linkTarget}`);
  }
  return { action: "remove-symlink", kind: item.kind, target: item.target, symlinkTarget: linkTarget, changed: true };
}

function applyRemoveActions(actions) {
  for (const action of actions) {
    if (["remove-file", "remove-symlink", "remove-metadata"].includes(action.action)) {
      fs.rmSync(action.target, { force: true });
    }
  }
  removeEmptyDirectories([
    path.join(chromeUserDataRoot(), "Default", "Extensions"),
    path.join(chromeUserDataRoot(), "Default"),
    chromeUserDataRoot(),
  ]);
}

function removeEmptyDirectories(directories) {
  for (const directory of directories) {
    try {
      if (exists(directory) && fs.readdirSync(directory).length === 0) fs.rmdirSync(directory);
    } catch {
      // Leave non-empty directories alone.
    }
  }
}

function findBestNativeHostSource(status, options) {
  for (const browser of status.browsers) {
    for (const host of browser.nativeHosts) {
      if (host.exists && host.allowedOriginMatches && host.hostExists) return host;
    }
  }
  const official = status.officialPlugin;
  if (!official.expectedHostExists) throw new Error("Could not find a usable native host binary source");
  return {
    manifest: {
      allowed_origins: [`chrome-extension://${options.extensionId}/`],
      description: "Codex chrome native messaging host",
      name: options.nativeHostName,
      path: official.expectedHostPath,
      type: "stdio",
    },
  };
}

function installNativeHost(browser, manifestSource, options) {
  const directory = nativeHostDirectories(BROWSERS.find((item) => item.id === browser.id))[0];
  const manifestPath = path.join(directory, `${options.nativeHostName}.json`);
  const manifest = manifestSource.manifest || readJson(manifestSource.manifestPath);
  if (!manifest) throw new Error("Native host source manifest is unreadable");
  const result = {
    action: "native-host install",
    dryRun: options.dryRun,
    browser: browser.name,
    manifestPath,
    changed: false,
    message: "",
  };
  const existing = readJson(manifestPath);
  if (existing && JSON.stringify(existing) === JSON.stringify(manifest)) {
    result.message = "Native host manifest already matches.";
    return result;
  }
  result.changed = true;
  result.message = options.dryRun ? "Would install native host manifest." : "Installed native host manifest.";
  if (!options.dryRun) {
    fs.mkdirSync(directory, { recursive: true });
    fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  }
  return result;
}

function removeNativeHost(browser, options) {
  const directory = nativeHostDirectories(BROWSERS.find((item) => item.id === browser.id))[0];
  const manifestPath = path.join(directory, `${options.nativeHostName}.json`);
  const manifest = readJson(manifestPath);
  const result = {
    action: "native-host remove",
    dryRun: options.dryRun,
    browser: browser.name,
    manifestPath,
    changed: false,
    message: "",
  };
  if (!manifest) {
    result.message = "Native host manifest is absent.";
    return result;
  }
  const origins = Array.isArray(manifest.allowed_origins) ? manifest.allowed_origins : [];
  if (manifest.name !== options.nativeHostName || !origins.includes(`chrome-extension://${options.extensionId}/`)) {
    throw new Error(`Refusing to remove manifest that does not match Codex extension evidence: ${manifestPath}`);
  }
  result.changed = true;
  result.message = options.dryRun ? "Would remove native host manifest." : "Removed native host manifest.";
  if (!options.dryRun) fs.unlinkSync(manifestPath);
  return result;
}

function openExtensions(options) {
  const status = scanStatus(options);
  const selected = selectBridgeSource(status, options);
  const browser = BROWSERS.find((item) => item.id === selected.browser.id);
  const appPath = selected.browser.appPaths[0];
  const url = `chrome://extensions/?id=${options.extensionId}`;
  const command = process.platform === "darwin" && appPath
    ? ["open", ["-a", appPath, "--args", `--profile-directory=${selected.profile.profileDirectory}`, url]]
    : null;
  const result = {
    action: "open-extensions",
    dryRun: options.dryRun,
    browser: selected.browser.name,
    profile: selected.profile.profileDirectory,
    url,
    command: command ? `${command[0]} ${command[1].map(shellQuote).join(" ")}` : null,
    changed: false,
    message: "",
  };
  if (!command) throw new Error(`Opening extension page is not implemented for ${browser.name} on ${process.platform}`);
  result.message = options.dryRun ? "Would open extension management page." : "Opened extension management page.";
  if (!options.dryRun) childProcess.spawnSync(command[0], command[1], { stdio: "inherit" });
  return outputAction(result, options);
}

function chooseBestProfile(browsers) {
  for (const browser of browsers) {
    const profile = browser.profiles.find((item) => item.enabled);
    if (profile) return { browserId: browser.id, browserName: browser.name, profileDirectory: profile.profileDirectory, version: profile.manifestVersion || profile.versions[0] || null };
  }
  for (const browser of browsers) {
    const profile = browser.profiles.find((item) => item.installed);
    if (profile) return { browserId: browser.id, browserName: browser.name, profileDirectory: profile.profileDirectory, version: profile.manifestVersion || profile.versions[0] || null };
  }
  return null;
}

function summarize({ browsers, chromeBridge, officialPlugin, bestProfile }) {
  const nativeHostOk = browsers.some((browser) => browser.nativeHosts.some((host) => host.exists && host.allowedOriginMatches && host.hostExists));
  const extensionOk = Boolean(bestProfile);
  const bridgeOk = chromeBridge.installed;
  let level = "red";
  if (extensionOk && nativeHostOk && bridgeOk) level = "green";
  else if (extensionOk || nativeHostOk || officialPlugin.expectedHostExists) level = "yellow";
  const blockers = [];
  if (!extensionOk) blockers.push("Codex extension was not found in any supported Chromium profile.");
  if (!nativeHostOk) blockers.push("Native host manifest with matching extension origin was not found for a supported browser.");
  return {
    level,
    extensionOk,
    nativeHostOk,
    bridgeOk,
    blockers,
  };
}

function outputStatus(status, options) {
  if (options.json) {
    console.log(JSON.stringify(status, null, 2));
    return;
  }
  console.log(`Chromium Compatible status: ${status.summary.level}`);
  console.log(`Extension ID: ${status.extensionId}`);
  if (status.bestProfile) {
    console.log(`Best profile: ${status.bestProfile.browserName} / ${status.bestProfile.profileDirectory} (${status.bestProfile.version || "version unknown"})`);
  } else {
    console.log("Best profile: none");
  }
  console.log(`Native host: ${status.summary.nativeHostOk ? "ok" : "missing or incomplete"}`);
  console.log(`Chrome profile bridge: ${status.summary.bridgeOk ? "present" : "absent or incomplete"}`);
  if (status.chromeBridge.paths) {
    for (const bridgePath of status.chromeBridge.paths) {
      console.log(`  - ${bridgePath.kind}: ${bridgePath.exists ? "present" : "absent"}${bridgePath.isSymlink ? ` -> ${bridgePath.symlinkTarget}` : ""}${bridgePath.bridgeOwnedFile ? " (bridge file)" : ""}`);
    }
  }
  for (const browser of status.browsers) {
    const installedProfiles = browser.profiles.filter((profile) => profile.installed);
    const nativeOk = browser.nativeHosts.some((host) => host.exists && host.allowedOriginMatches && host.hostExists);
    console.log(`- ${browser.name}: ${browser.installed ? "installed" : "not found"}, ${browser.running ? "running" : "not running"}, profiles=${installedProfiles.length}, nativeHost=${nativeOk ? "ok" : "no"}`);
    for (const profile of installedProfiles) {
      console.log(`  - ${profile.profileDirectory}: installed=${profile.installed}, enabled=${profile.enabled}, version=${profile.manifestVersion || profile.versions[0] || "unknown"}`);
    }
  }
  if (status.summary.blockers.length > 0) {
    console.log("Blockers:");
    for (const blocker of status.summary.blockers) console.log(`- ${blocker}`);
  }
}

function outputDoctor(status, options) {
  if (options.json) return outputStatus(status, options);
  outputStatus(status, options);
  console.log("");
  console.log("Suggested next commands:");
  if (status.bestProfile) {
    console.log(`- node scripts/chromium-compatible.js open-extensions --browser ${status.bestProfile.browserId} --profile ${status.bestProfile.profileDirectory}`);
    if (!status.summary.bridgeOk) {
      console.log(`- node scripts/chromium-compatible.js bridge install --browser ${status.bestProfile.browserId} --profile ${status.bestProfile.profileDirectory} --dry-run`);
    }
  }
  if (!status.summary.nativeHostOk && status.bestProfile) {
    console.log(`- node scripts/chromium-compatible.js native-host install --browser ${status.bestProfile.browserId} --dry-run`);
  }
}

function outputBridgeStatus(status, options) {
  const result = {
    bridge: status.chromeBridge,
    bestProfile: status.bestProfile,
    summary: status.summary,
  };
  if (options.json) console.log(JSON.stringify(result, null, 2));
  else {
    console.log(`Bridge target: ${status.chromeBridge.target}`);
    console.log(`Bridge status: ${status.chromeBridge.isSymlink ? `present -> ${status.chromeBridge.symlinkTarget}` : "absent"}`);
  }
}

function outputNativeHostStatus(status, options) {
  const result = status.browsers.map((browser) => ({
    browser: browser.name,
    nativeHosts: browser.nativeHosts,
  }));
  if (options.json) console.log(JSON.stringify(result, null, 2));
  else {
    for (const browser of status.browsers) {
      for (const host of browser.nativeHosts) {
        console.log(`${browser.name}: ${host.exists ? "manifest present" : "manifest absent"} at ${host.manifestPath}`);
      }
    }
  }
}

function outputAction(result, options) {
  if (options.json) console.log(JSON.stringify(result, null, 2));
  else {
    console.log(result.message);
    if (result.command) console.log(result.command);
    if (result.source) console.log(`source: ${result.source}`);
    if (result.target) console.log(`target: ${result.target}`);
    if (result.manifestPath) console.log(`manifest: ${result.manifestPath}`);
  }
}

function getDefaultBrowser() {
  if (process.platform !== "darwin") return null;
  const plistPath = path.join(
    os.homedir(),
    "Library",
    "Preferences",
    "com.apple.LaunchServices",
    "com.apple.launchservices.secure.plist",
  );
  try {
    const raw = childProcess.execFileSync("plutil", ["-convert", "json", "-o", "-", plistPath], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    const plist = JSON.parse(raw);
    const handlers = Array.isArray(plist.LSHandlers) ? plist.LSHandlers : [];
    const schemes = {};
    for (const scheme of ["http", "https"]) {
      const handler = handlers.find((item) => item.LSHandlerURLScheme === scheme);
      schemes[scheme] = handler ? handler.LSHandlerRoleAll || handler.LSHandlerRoleViewer || null : null;
    }
    const bundleId = schemes.https || schemes.http;
    const browser = BROWSERS.find((item) => item.bundleIds.map((id) => id.toLowerCase()).includes(String(bundleId).toLowerCase()));
    return {
      bundleId,
      browserId: browser ? browser.id : null,
      browserName: browser ? browser.name : null,
      schemes,
    };
  } catch {
    return null;
  }
}

function getProcessEvidence() {
  try {
    const text = childProcess.execFileSync("ps", ["axww", "-o", "pid=,comm=,args="], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    return { text };
  } catch {
    return { text: "" };
  }
}

function exists(filePath) {
  try {
    fs.accessSync(filePath);
    return true;
  } catch {
    return false;
  }
}

function isExecutable(filePath) {
  try {
    fs.accessSync(filePath, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function safeReaddir(dir, options) {
  try {
    return fs.readdirSync(dir, options);
  } catch {
    return [];
  }
}

function safeLstat(filePath) {
  try {
    return fs.lstatSync(filePath);
  } catch {
    return null;
  }
}

function safeReadlink(filePath) {
  try {
    return fs.readlinkSync(filePath);
  } catch {
    return null;
  }
}

function readJson(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return null;
  }
}

function shellQuote(value) {
  return `'${String(value).replace(/'/g, "'\\''")}'`;
}

main();
