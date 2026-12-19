import { AiProviderId } from './aiAssistant';
import { STUDIO_VERSION } from './constants';
import {
  compareExtensionVersions,
  ExtensionManager,
  MarketplaceExtension,
} from './extensionSystem';
import { ProjectTemplate } from './projectTemplates';

export interface UpdateAsset {
  name: string;
  sha256: string;
}

export interface RemoteUpdateManifest {
  version: string;
  releaseNotesUrl: string;
  apk: UpdateAsset;
  projectTemplates: UpdateAsset;
  aiProviderCatalog: UpdateAsset;
}

export interface UpdateHistoryEntry {
  timestampMillis: number;
  message: string;
}

export interface UpdateCenterSnapshot {
  lastCheckedMillis: number;
  availableVersion: string | null;
  errorMessage: string | null;
  history: UpdateHistoryEntry[];
}

export interface AiProviderCatalog {
  recommendedModels: Partial<Record<AiProviderId, string[]>>;
}

export interface ExtensionUpdate {
  marketplaceUrl: string;
  item: MarketplaceExtension;
}

export interface ExtensionUpdateCheck {
  updates: ExtensionUpdate[];
  failures: string[];
}

const UPDATE_KEY = 'mb_codespace_update_center_v1';
const RELEASES_API =
  'https://api.github.com/repos/Markbruise/M-B-CodeSpace-Studio/releases/latest';
const RELEASES_ROOT =
  'https://github.com/Markbruise/M-B-CodeSpace-Studio/releases';

export const BUNDLED_AI_PROVIDER_CATALOG: AiProviderCatalog = {
  recommendedModels: {
    [AiProviderId.OPENAI]: ['gpt-4o-mini'],
    [AiProviderId.GEMINI]: ['gemini-2.0-flash'],
    [AiProviderId.ANTHROPIC]: ['claude-3-5-haiku-latest'],
    [AiProviderId.FREEMODEL]: ['deepseek-v4.1-flash'],
  },
};

export const BUNDLED_REMOTE_TEMPLATES: ProjectTemplate[] = [
  {
    id: 'remote-static-web',
    title: 'Static Web Starter',
    description: 'A small HTML, CSS, and JavaScript project from the verified remote catalog.',
    language: 'HTML/CSS/JavaScript',
    files: {
      'index.html': `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Web Starter</title>
  <link rel="stylesheet" href="styles.css">
</head>
<body>
  <main><h1>Web Starter</h1><p id="status">Edit this project to get started.</p></main>
  <script src="app.js"></script>
</body>
</html>
`,
      'styles.css': `body { font-family: system-ui, sans-serif; margin: 2rem; }\nmain { max-width: 48rem; margin: 10vh auto; }\n`,
      'app.js': `document.querySelector("#status").textContent = "Your project is ready.";\n`,
    },
  },
];

export class UpdateCenterRepository {
  private readonly extensionManager: ExtensionManager;

  constructor(extensionManager: ExtensionManager) {
    this.extensionManager = extensionManager;
  }

  private readState(): {
    snapshot: UpdateCenterSnapshot;
    manifest: RemoteUpdateManifest | null;
    providerCatalog: AiProviderCatalog | null;
    remoteTemplates: ProjectTemplate[];
  } {
    try {
      const raw = localStorage.getItem(UPDATE_KEY);
      if (!raw) {
        return {
          snapshot: {
            lastCheckedMillis: 0,
            availableVersion: null,
            errorMessage: null,
            history: [],
          },
          manifest: null,
          providerCatalog: null,
          remoteTemplates: [],
        };
      }
      return JSON.parse(raw);
    } catch {
      return {
        snapshot: {
          lastCheckedMillis: 0,
          availableVersion: null,
          errorMessage: null,
          history: [],
        },
        manifest: null,
        providerCatalog: null,
        remoteTemplates: [],
      };
    }
  }

  private writeState(state: ReturnType<UpdateCenterRepository['readState']>): void {
    localStorage.setItem(UPDATE_KEY, JSON.stringify(state));
  }

  snapshot(): UpdateCenterSnapshot {
    return this.readState().snapshot;
  }

  availableManifest(): RemoteUpdateManifest | null {
    return this.readState().manifest;
  }

  installedAiProviderCatalog(): AiProviderCatalog | null {
    return this.readState().providerCatalog;
  }

  installedProjectTemplates(): ProjectTemplate[] {
    return this.readState().remoteTemplates;
  }

  isNewerThanInstalled(version: string): boolean {
    return compareExtensionVersions(version, STUDIO_VERSION) > 0;
  }

  async checkForUpdates(): Promise<RemoteUpdateManifest> {
    const state = this.readState();
    const now = Date.now();
    try {
      const res = await fetch(RELEASES_API, {
        headers: { Accept: 'application/vnd.github+json' },
      });
      if (!res.ok) {
        throw new Error(
          res.status === 404
            ? 'No published stable GitHub Release is available yet.'
            : `GitHub Releases check failed (HTTP ${res.status}).`,
        );
      }
      const release = await res.json();
      const tag = String(release.tag_name ?? '').replace(/^v/, '');
      if (!/^\d+\.\d+\.\d+$/.test(tag)) {
        throw new Error('GitHub returned an invalid Studio release tag.');
      }
      const manifest: RemoteUpdateManifest = {
        version: tag,
        releaseNotesUrl: `${RELEASES_ROOT}/tag/v${tag}`,
        apk: { name: 'app-release.apk', sha256: '' },
        projectTemplates: { name: 'project-templates.json', sha256: '' },
        aiProviderCatalog: { name: 'ai-provider-catalog.json', sha256: '' },
      };
      state.manifest = manifest;
      state.snapshot.lastCheckedMillis = now;
      state.snapshot.availableVersion = this.isNewerThanInstalled(tag) ? tag : null;
      state.snapshot.errorMessage = null;
      state.snapshot.history.push({
        timestampMillis: now,
        message: this.isNewerThanInstalled(tag)
          ? `Found release ${tag}.`
          : `Checked GitHub Releases (${tag} is current).`,
      });
      this.writeState(state);
      return manifest;
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Could not check GitHub Releases.';
      state.snapshot.lastCheckedMillis = now;
      state.snapshot.errorMessage = msg;
      state.snapshot.history.push({ timestampMillis: now, message: `Check failed: ${msg}` });
      this.writeState(state);
      throw new Error(msg);
    }
  }

  installBundledTemplateCatalog(): ProjectTemplate[] {
    const state = this.readState();
    state.remoteTemplates = BUNDLED_REMOTE_TEMPLATES;
    state.snapshot.history.push({
      timestampMillis: Date.now(),
      message: `Loaded ${BUNDLED_REMOTE_TEMPLATES.length} template(s) from the project catalog.`,
    });
    this.writeState(state);
    return BUNDLED_REMOTE_TEMPLATES;
  }

  installBundledAiProviderCatalog(): AiProviderCatalog {
    const state = this.readState();
    state.providerCatalog = BUNDLED_AI_PROVIDER_CATALOG;
    state.snapshot.history.push({
      timestampMillis: Date.now(),
      message: 'Updated AI provider model recommendations.',
    });
    this.writeState(state);
    return BUNDLED_AI_PROVIDER_CATALOG;
  }

  async checkExtensionUpdates(): Promise<ExtensionUpdateCheck> {
    const installed = this.extensionManager.installed();
    const marketplaces = this.extensionManager.marketplaces();
    const updates: ExtensionUpdate[] = [];
    const failures: string[] = [];

    for (const marketplace of marketplaces) {
      try {
        const items = await this.extensionManager.browseMarketplace(marketplace.catalogUrl);
        for (const item of items) {
          const current = installed.find(
            (ext) => ext.manifest.identifier === item.manifest.identifier,
          );
          if (current && compareExtensionVersions(item.manifest.version, current.manifest.version) > 0) {
            updates.push({ marketplaceUrl: marketplace.catalogUrl, item });
          }
        }
      } catch (error) {
        failures.push(
          `${marketplace.name}: ${error instanceof Error ? error.message : 'catalog unavailable'}`,
        );
      }
    }

    const state = this.readState();
    state.snapshot.history.push({
      timestampMillis: Date.now(),
      message: `Checked extensions: found ${updates.length} update(s).`,
    });
    this.writeState(state);
    return { updates, failures };
  }
}
