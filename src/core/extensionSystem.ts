import JSZip from 'jszip';
import { STUDIO_VERSION, SUPPORTED_EXTENSION_API_VERSION } from './constants';

export enum ExtensionPermission {
  PROJECT_READ = 'project.read',
  PROJECT_WRITE = 'project.write',
  NETWORK = 'network',
  TERMINAL_EXECUTE = 'terminal.execute',
  GITHUB_ACCESS = 'github.access',
  AI_REQUEST = 'ai.request',
}

export const EXTENSION_PERMISSION_LABELS: Record<ExtensionPermission, string> = {
  [ExtensionPermission.PROJECT_READ]: 'Read project files',
  [ExtensionPermission.PROJECT_WRITE]: 'Modify project files',
  [ExtensionPermission.NETWORK]: 'Make network requests',
  [ExtensionPermission.TERMINAL_EXECUTE]: 'Run terminal commands',
  [ExtensionPermission.GITHUB_ACCESS]: 'Access GitHub',
  [ExtensionPermission.AI_REQUEST]: 'Send requests to an AI provider',
};

export type ExtensionSettingType = 'boolean' | 'text' | 'choice';

export interface ExtensionSettingDefinition {
  key: string;
  label: string;
  type: ExtensionSettingType;
  defaultValue: string;
  choices: string[];
}

export interface ExtensionManifest {
  identifier: string;
  name: string;
  version: string;
  author: string;
  description: string;
  apiVersion: number;
  minimumStudioVersion: string | null;
  maximumStudioVersion: string | null;
  permissions: ExtensionPermission[];
  activationEvents: string[];
  settings: ExtensionSettingDefinition[];
}

export interface MarketplaceExtension {
  manifest: ExtensionManifest;
  packageUrl: string;
  sha256: string;
}

export interface ExtensionMarketplace {
  name: string;
  catalogUrl: string;
}

export interface InstalledExtension {
  manifest: ExtensionManifest;
  packageFileName: string;
  sha256: string;
  sourceCatalogUrl: string | null;
  enabled: boolean;
  grantedPermissions: ExtensionPermission[];
  settingValues: Record<string, string>;
}

const IDENTIFIER_PATTERN = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;
const VERSION_PATTERN = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const SHA256_PATTERN = /^[a-f0-9]{64}$/i;
const FORBIDDEN_EXECUTABLE_FIELDS = ['main', 'entrypoint', 'entryPoint', 'script', 'scripts', 'binary', 'dex'];
const SUPPORTED_ACTIVATION_EVENTS = new Set([
  'onStartup',
  'onProjectOpen',
  'onEditorOpen',
  'onPreview',
  'onCommand',
]);
const EXT_STORAGE_KEY = 'mb_codespace_extensions_v1';

export function compareExtensionVersions(a: string, b: string): number {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export function getCompatibilityIssue(manifest: ExtensionManifest): string | null {
  if (manifest.apiVersion !== SUPPORTED_EXTENSION_API_VERSION) {
    return `Requires extension API ${manifest.apiVersion}; this Studio supports API ${SUPPORTED_EXTENSION_API_VERSION}.`;
  }
  if (manifest.minimumStudioVersion && compareExtensionVersions(STUDIO_VERSION, manifest.minimumStudioVersion) < 0) {
    return `Requires M-B Studio ${manifest.minimumStudioVersion} or later.`;
  }
  if (manifest.maximumStudioVersion && compareExtensionVersions(STUDIO_VERSION, manifest.maximumStudioVersion) > 0) {
    return `Supports M-B Studio up to ${manifest.maximumStudioVersion}.`;
  }
  return null;
}

export function validateExtensionSourceUrl(url: string, label: string): void {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(`Enter a valid HTTPS URL for the ${label}.`);
  }

  const hostname = parsed.hostname.toLowerCase();
  const blockedLocalSuffixes = ['.localhost', '.local', '.internal', '.test', '.invalid', '.example'];
  const isLocalHostname =
    hostname === 'localhost' ||
    blockedLocalSuffixes.some((suffix) => hostname.endsWith(suffix));
  const isIpLiteral =
    /^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname) ||
    hostname.includes(':');

  if (
    parsed.protocol !== 'https:' ||
    parsed.username.length > 0 ||
    parsed.password.length > 0 ||
    !hostname.includes('.') ||
    isLocalHostname ||
    isIpLiteral
  ) {
    throw new Error(
      `The ${label} URL must use HTTPS and a public DNS hostname without embedded credentials or local/IP addresses.`,
    );
  }
}

export function parseExtensionManifest(raw: unknown): ExtensionManifest {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('The extension manifest must be a JSON object.');
  }
  const obj = raw as Record<string, unknown>;
  if (FORBIDDEN_EXECUTABLE_FIELDS.some((f) => f in obj)) {
    throw new Error('Executable entry points are not supported by this extension API.');
  }
  const identifier = typeof obj.identifier === 'string' ? obj.identifier.trim() : '';
  if (!IDENTIFIER_PATTERN.test(identifier)) {
    throw new Error('Extension identifiers must use reverse-domain lowercase characters.');
  }
  const version = typeof obj.version === 'string' ? obj.version.trim() : '';
  if (!VERSION_PATTERN.test(version)) {
    throw new Error('Extension versions must use MAJOR.MINOR.PATCH numeric versions.');
  }
  const name = typeof obj.name === 'string' ? obj.name.trim() : '';
  const author = typeof obj.author === 'string' ? obj.author.trim() : '';
  const description = typeof obj.description === 'string' ? obj.description.trim() : '';
  if (!name || !author || !description) {
    throw new Error('The extension manifest is missing required name, author, or description fields.');
  }
  const apiVersion = typeof obj.apiVersion === 'number' ? obj.apiVersion : -1;
  if (apiVersion < 1) {
    throw new Error('Extension API versions must be positive.');
  }
  const minVer = typeof obj.minimumStudioVersion === 'string' ? obj.minimumStudioVersion : null;
  const maxVer = typeof obj.maximumStudioVersion === 'string' ? obj.maximumStudioVersion : null;
  if (minVer && !VERSION_PATTERN.test(minVer)) {
    throw new Error('Invalid minimumStudioVersion in manifest.');
  }
  if (maxVer && !VERSION_PATTERN.test(maxVer)) {
    throw new Error('Invalid maximumStudioVersion in manifest.');
  }

  const permValues = new Set<string>(Object.values(ExtensionPermission));
  const rawPerms = Array.isArray(obj.permissions) ? obj.permissions : [];
  const permissions: ExtensionPermission[] = [];
  for (const p of rawPerms) {
    if (typeof p !== 'string' || !permValues.has(p)) {
      throw new Error(`Unknown extension permission: ${String(p)}.`);
    }
    if (!permissions.includes(p as ExtensionPermission)) {
      permissions.push(p as ExtensionPermission);
    }
  }

  const rawEvents = Array.isArray(obj.activationEvents) ? obj.activationEvents : [];
  const activationEvents: string[] = [];
  for (const ev of rawEvents) {
    if (typeof ev !== 'string' || !SUPPORTED_ACTIVATION_EVENTS.has(ev)) {
      throw new Error(`Unsupported extension activation event: ${String(ev)}.`);
    }
    if (!activationEvents.includes(ev)) activationEvents.push(ev);
  }

  const rawSettings = Array.isArray(obj.settings) ? obj.settings : [];
  const settings: ExtensionSettingDefinition[] = [];
  for (const item of rawSettings) {
    if (!item || typeof item !== 'object') continue;
    const s = item as Record<string, unknown>;
    const type = s.type;
    if (type !== 'boolean' && type !== 'text' && type !== 'choice') {
      throw new Error('Unsupported extension setting type.');
    }
    settings.push({
      key: String(s.key ?? ''),
      label: String(s.label ?? ''),
      type,
      defaultValue: String(s.defaultValue ?? ''),
      choices: Array.isArray(s.choices) ? s.choices.map(String) : [],
    });
  }

  return {
    identifier,
    name,
    version,
    author,
    description,
    apiVersion,
    minimumStudioVersion: minVer,
    maximumStudioVersion: maxVer,
    permissions,
    activationEvents,
    settings,
  };
}

async function computeSha256Hex(buffer: ArrayBuffer): Promise<string> {
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  return [...new Uint8Array(hashBuffer)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

interface ExtensionRegistryState {
  extensions: Record<string, InstalledExtension>;
  marketplaces: ExtensionMarketplace[];
}

export class ExtensionManager {
  private readState(): ExtensionRegistryState {
    try {
      const raw = localStorage.getItem(EXT_STORAGE_KEY);
      if (!raw) return { extensions: {}, marketplaces: [] };
      const parsed = JSON.parse(raw);
      return {
        extensions: parsed.extensions ?? {},
        marketplaces: parsed.marketplaces ?? [],
      };
    } catch {
      return { extensions: {}, marketplaces: [] };
    }
  }

  private writeState(state: ExtensionRegistryState): void {
    localStorage.setItem(EXT_STORAGE_KEY, JSON.stringify(state));
  }

  installed(): InstalledExtension[] {
    return Object.values(this.readState().extensions).sort((a, b) =>
      a.manifest.name.toLowerCase().localeCompare(b.manifest.name.toLowerCase()),
    );
  }

  marketplaces(): ExtensionMarketplace[] {
    return this.readState().marketplaces;
  }

  addMarketplace(name: string, catalogUrl: string): void {
    const safeName = name.trim();
    const safeUrl = catalogUrl.trim();
    if (!safeName) throw new Error('Enter a marketplace name.');
    validateExtensionSourceUrl(safeUrl, 'marketplace');
    const state = this.readState();
    if (state.marketplaces.some((m) => m.catalogUrl === safeUrl)) {
      throw new Error('That marketplace has already been added.');
    }
    state.marketplaces.push({ name: safeName, catalogUrl: safeUrl });
    this.writeState(state);
  }

  removeMarketplace(catalogUrl: string): void {
    const state = this.readState();
    state.marketplaces = state.marketplaces.filter((m) => m.catalogUrl !== catalogUrl);
    this.writeState(state);
  }

  async browseMarketplace(catalogUrl: string): Promise<MarketplaceExtension[]> {
    validateExtensionSourceUrl(catalogUrl, 'marketplace');
    let res: Response;
    try {
      res = await fetch(catalogUrl, { headers: { Accept: 'application/json' }, redirect: 'error' });
    } catch {
      throw new Error('Could not load the marketplace catalog (check network/CORS).');
    }
    if (!res.ok) throw new Error(`The marketplace returned HTTP ${res.status}.`);
    const root = await res.json();
    if (root.schemaVersion !== 1 || !Array.isArray(root.extensions)) {
      throw new Error('This marketplace uses an unsupported catalog schema.');
    }
    return root.extensions.map((item: Record<string, unknown>) => {
      const manifest = parseExtensionManifest(item);
      const packageUrl = String(item.packageUrl ?? '');
      validateExtensionSourceUrl(packageUrl, 'extension package');
      const sha256 = String(item.sha256 ?? '').toLowerCase();
      if (!SHA256_PATTERN.test(sha256)) {
        throw new Error('Marketplace package checksums must be SHA-256 hex strings.');
      }
      return { manifest, packageUrl, sha256 };
    });
  }

  async importPackage(data: ArrayBuffer): Promise<InstalledExtension> {
    const zip = await JSZip.loadAsync(data);
    const manifestEntry = zip.file('manifest.json');
    if (!manifestEntry) {
      throw new Error('The extension package is missing its root manifest.json.');
    }
    const manifestJson = JSON.parse(await manifestEntry.async('text'));
    const manifest = parseExtensionManifest(manifestJson);
    const issue = getCompatibilityIssue(manifest);
    if (issue) throw new Error(issue);
    const sha256 = await computeSha256Hex(data);
    return this.registerInstalled(manifest, sha256, null);
  }

  async installFromMarketplace(
    item: MarketplaceExtension,
    catalogUrl: string,
  ): Promise<InstalledExtension> {
    validateExtensionSourceUrl(catalogUrl, 'marketplace');
    validateExtensionSourceUrl(item.packageUrl, 'extension package');
    const issue = getCompatibilityIssue(item.manifest);
    if (issue) throw new Error(issue);
    let res: Response;
    try {
      res = await fetch(item.packageUrl, { redirect: 'error' });
    } catch {
      throw new Error('Could not download the extension package.');
    }
    if (!res.ok) throw new Error(`The extension package host returned HTTP ${res.status}.`);
    const buffer = await res.arrayBuffer();
    const digest = await computeSha256Hex(buffer);
    if (digest.toLowerCase() !== item.sha256.toLowerCase()) {
      throw new Error('The downloaded extension package failed its SHA-256 integrity check.');
    }
    const zip = await JSZip.loadAsync(buffer);
    const manifestEntry = zip.file('manifest.json');
    if (!manifestEntry) {
      throw new Error('The extension package is missing its root manifest.json.');
    }
    const packaged = parseExtensionManifest(JSON.parse(await manifestEntry.async('text')));
    if (packaged.identifier !== item.manifest.identifier || packaged.version !== item.manifest.version) {
      throw new Error('The downloaded package manifest does not match the marketplace catalog.');
    }
    return this.registerInstalled(packaged, digest, catalogUrl);
  }

  private registerInstalled(
    manifest: ExtensionManifest,
    sha256: string,
    sourceCatalogUrl: string | null,
  ): InstalledExtension {
    const state = this.readState();
    const current = state.extensions[manifest.identifier];
    if (current && compareExtensionVersions(manifest.version, current.manifest.version) <= 0) {
      throw new Error('An equal or newer version of this extension is already installed.');
    }
    const settingValues: Record<string, string> = {};
    for (const s of manifest.settings) {
      settingValues[s.key] = current?.settingValues[s.key] ?? s.defaultValue;
    }
    const installed: InstalledExtension = {
      manifest,
      packageFileName: `${manifest.identifier}-${manifest.version}.mbextension`,
      sha256,
      sourceCatalogUrl,
      enabled: current?.enabled ?? false,
      grantedPermissions: current
        ? current.grantedPermissions.filter((p) => manifest.permissions.includes(p))
        : [],
      settingValues,
    };
    state.extensions[manifest.identifier] = installed;
    this.writeState(state);
    return installed;
  }

  setEnabled(identifier: string, enabled: boolean): void {
    const state = this.readState();
    const ext = state.extensions[identifier];
    if (!ext) throw new Error('The extension is not installed.');
    if (enabled) {
      const issue = getCompatibilityIssue(ext.manifest);
      if (issue) throw new Error(issue);
    }
    ext.enabled = enabled;
    this.writeState(state);
  }

  setPermissionGranted(
    identifier: string,
    permission: ExtensionPermission,
    granted: boolean,
  ): void {
    const state = this.readState();
    const ext = state.extensions[identifier];
    if (!ext) throw new Error('The extension is not installed.');
    if (!ext.manifest.permissions.includes(permission)) {
      throw new Error(`The extension did not request ${permission}.`);
    }
    ext.grantedPermissions = granted
      ? [...new Set([...ext.grantedPermissions, permission])]
      : ext.grantedPermissions.filter((p) => p !== permission);
    this.writeState(state);
  }

  setSetting(identifier: string, key: string, value: string): void {
    const state = this.readState();
    const ext = state.extensions[identifier];
    if (!ext) throw new Error('The extension is not installed.');
    ext.settingValues[key] = value;
    this.writeState(state);
  }

  uninstall(identifier: string): void {
    const state = this.readState();
    if (!state.extensions[identifier]) throw new Error('The extension is not installed.');
    delete state.extensions[identifier];
    this.writeState(state);
  }
}
