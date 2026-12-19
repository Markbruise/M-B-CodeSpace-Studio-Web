import React, { useEffect, useState } from 'react';
import { AI_PROVIDER_TITLES, AiAssistantService, AiProviderId } from '../core/aiAssistant';
import { STUDIO_VERSION } from '../core/constants';
import { ExtensionManager } from '../core/extensionSystem';
import { StudioProjectStore } from '../core/projectStore';
import {
  AiProviderCatalog,
  ExtensionUpdateCheck,
  RemoteUpdateManifest,
  UpdateCenterRepository,
  UpdateCenterSnapshot,
} from '../core/updateCenter';

interface UpdateCenterScreenProps {
  repository: UpdateCenterRepository;
  extensionManager: ExtensionManager;
  aiAssistantService: AiAssistantService;
  projectStore: StudioProjectStore;
  onBack: () => void;
}

export function UpdateCenterScreen({
  repository,
  extensionManager,
  aiAssistantService,
  projectStore,
  onBack,
}: UpdateCenterScreenProps) {
  const [snapshot, setSnapshot] = useState<UpdateCenterSnapshot>(() => repository.snapshot());
  const [manifest, setManifest] = useState<RemoteUpdateManifest | null>(() =>
    repository.availableManifest(),
  );
  const [providerCatalog, setProviderCatalog] = useState<AiProviderCatalog | null>(() =>
    repository.installedAiProviderCatalog(),
  );
  const [extensionCheck, setExtensionCheck] = useState<ExtensionUpdateCheck | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const reload = () => {
    setSnapshot(repository.snapshot());
    setManifest(repository.availableManifest());
  };

  useEffect(() => {
    const savedTemplates = repository.installedProjectTemplates();
    if (savedTemplates.length > 0) {
      projectStore.replaceRemoteProjectTemplates(savedTemplates);
    }
  }, [repository, projectStore]);

  const perform = async (fn: () => Promise<string> | string) => {
    if (busy) return;
    setBusy(true);
    setErrorMessage(null);
    setInfoMessage(null);
    try {
      const msg = await fn();
      setInfoMessage(msg);
      reload();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'The update operation failed.');
      reload();
    } finally {
      setBusy(false);
    }
  };

  const appUpdateAvailable = manifest ? repository.isNewerThanInstalled(manifest.version) : false;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 p-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={onBack}
          className="rounded-md px-2.5 py-1.5 text-xs font-medium text-[var(--studio-primary)] hover:bg-[var(--studio-surface-variant)]"
        >
          Back
        </button>
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Update Center</h1>
          <p className="text-xs text-[var(--studio-text-muted)]">
            Verified releases, extensions, templates, and provider recommendations
          </p>
        </div>
      </div>

      <p className="text-xs text-[var(--studio-text-muted)] tabular-nums">
        Installed version: <span className="font-mono text-[var(--studio-text)]">{STUDIO_VERSION}</span>
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            perform(async () => {
              const checked = await repository.checkForUpdates();
              setManifest(checked);
              return repository.isNewerThanInstalled(checked.version)
                ? `Studio ${checked.version} is available.`
                : 'Studio is up to date.';
            })
          }
          className="rounded-md bg-[var(--studio-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--studio-on-primary)] disabled:opacity-40"
        >
          Check for updates
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            perform(async () => {
              const result = await repository.checkExtensionUpdates();
              setExtensionCheck(result);
              return `Found ${result.updates.length} extension update(s).`;
            })
          }
          className="rounded-md bg-[var(--studio-surface-variant)] px-3.5 py-2 text-xs font-medium text-[var(--studio-primary)] disabled:opacity-40"
        >
          Check extensions
        </button>
      </div>

      {snapshot.lastCheckedMillis > 0 && (
        <p className="text-xs text-[var(--studio-text-muted)] tabular-nums">
          Last check: {new Date(snapshot.lastCheckedMillis).toLocaleString()}
        </p>
      )}
      {errorMessage && (
        <div className="rounded-md bg-[var(--studio-error-container)] p-3 text-xs text-[var(--studio-on-error-container)]">
          {errorMessage}
        </div>
      )}
      {infoMessage && (
        <div className="rounded-md bg-[var(--studio-primary-container)]/40 p-3 text-xs text-[var(--studio-primary)]">
          {infoMessage}
        </div>
      )}

      {/* Studio release */}
      <div className="flex flex-col gap-2 rounded-xl border border-[var(--studio-outline)] bg-[var(--studio-surface)] p-4 text-xs">
        <h2 className="text-sm font-semibold">Studio release</h2>
        <p className="text-[var(--studio-text-muted)]">
          {!manifest
            ? 'Check GitHub Releases to load the remote version manifest.'
            : appUpdateAvailable
              ? `Version ${manifest.version} is available.`
              : 'No newer Studio release is available.'}
        </p>
        {manifest && (
          <a
            href={manifest.releaseNotesUrl}
            target="_blank"
            rel="noreferrer"
            className="self-start text-[var(--studio-primary)] hover:underline"
          >
            Release notes
          </a>
        )}
      </div>

      {/* Project templates */}
      <div className="flex flex-col gap-2 rounded-xl border border-[var(--studio-outline)] bg-[var(--studio-surface)] p-4 text-xs">
        <h2 className="text-sm font-semibold">Project templates</h2>
        <p className="text-[var(--studio-text-muted)]">
          Remote templates are validated declarative data and remain inert until chosen during project creation.
        </p>
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            perform(() => {
              const templates = repository.installBundledTemplateCatalog();
              projectStore.replaceRemoteProjectTemplates(templates);
              return `${templates.length} template(s) are now available in New Project.`;
            })
          }
          className="self-start rounded-md bg-[var(--studio-surface-variant)] px-3 py-1.5 font-medium text-[var(--studio-primary)]"
        >
          Update template catalog
        </button>
      </div>

      {/* AI provider catalog */}
      <div className="flex flex-col gap-2 rounded-xl border border-[var(--studio-outline)] bg-[var(--studio-surface)] p-4 text-xs">
        <h2 className="text-sm font-semibold">AI provider configuration</h2>
        <p className="text-[var(--studio-text-muted)]">
          Refreshes supported-provider model recommendations only. It never changes endpoints, API keys, or saved provider choices.
        </p>
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            perform(() => {
              const catalog = repository.installBundledAiProviderCatalog();
              setProviderCatalog(catalog);
              return 'AI provider recommendations updated.';
            })
          }
          className="self-start rounded-md bg-[var(--studio-surface-variant)] px-3 py-1.5 font-medium text-[var(--studio-primary)]"
        >
          Update provider recommendations
        </button>
        {providerCatalog ? (
          <div className="mt-2 flex flex-col gap-2">
            {(Object.entries(providerCatalog.recommendedModels) as Array<[AiProviderId, string[]]>).map(
              ([pid, models]) => (
                <div key={pid} className="flex flex-wrap items-center gap-2">
                  <span className="min-w-[140px] font-medium">{AI_PROVIDER_TITLES[pid]}</span>
                  {models.map((m) => (
                    <button
                      key={m}
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        perform(() => {
                          aiAssistantService.updateRecommendedModel(pid, m);
                          return `Set ${AI_PROVIDER_TITLES[pid]} model to ${m}.`;
                        })
                      }
                      className="rounded border border-[var(--studio-outline)] px-2.5 py-1 font-mono text-[11px] text-[var(--studio-primary)] hover:bg-[var(--studio-surface-variant)]"
                    >
                      Use {m}
                    </button>
                  ))}
                </div>
              ),
            )}
          </div>
        ) : (
          <p className="text-[var(--studio-text-muted)]">
            No remote provider recommendations have been installed yet.
          </p>
        )}
      </div>

      {/* Extension updates */}
      <div className="flex flex-col gap-2 rounded-xl border border-[var(--studio-outline)] bg-[var(--studio-surface)] p-4 text-xs">
        <h2 className="text-sm font-semibold">Extension updates</h2>
        {!extensionCheck ? (
          <p className="text-[var(--studio-text-muted)]">
            Check configured extension marketplaces for newer packages.
          </p>
        ) : extensionCheck.updates.length === 0 ? (
          <p className="text-[var(--studio-text-muted)]">No extension updates found.</p>
        ) : (
          extensionCheck.updates.map((upd) => (
            <div key={upd.item.manifest.identifier} className="flex items-center justify-between gap-2">
              <span>
                {upd.item.manifest.name} {upd.item.manifest.version}
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  perform(async () => {
                    const updated = await extensionManager.installFromMarketplace(
                      upd.item,
                      upd.marketplaceUrl,
                    );
                    setExtensionCheck((prev) =>
                      prev
                        ? {
                            ...prev,
                            updates: prev.updates.filter(
                              (u) => u.item.manifest.identifier !== updated.manifest.identifier,
                            ),
                          }
                        : null,
                    );
                    return `Updated ${updated.manifest.name} ${updated.manifest.version}.`;
                  })
                }
                className="text-[var(--studio-primary)] hover:underline"
              >
                Update
              </button>
            </div>
          ))
        )}
        {extensionCheck?.failures.map((f, i) => (
          <div key={i} className="text-[var(--studio-error)]">
            {f}
          </div>
        ))}
      </div>

      {/* History */}
      <div className="flex flex-col gap-2 rounded-xl border border-[var(--studio-outline)] bg-[var(--studio-surface)] p-4 text-xs">
        <h2 className="text-sm font-semibold">Update history</h2>
        {snapshot.history.length === 0 ? (
          <p className="text-[var(--studio-text-muted)]">No update activity yet.</p>
        ) : (
          <div className="flex flex-col gap-1.5">
            {[...snapshot.history].reverse().map((entry, idx) => (
              <div key={idx} className="text-[var(--studio-text-muted)] tabular-nums">
                <span className="font-mono text-[11px]">
                  {new Date(entry.timestampMillis).toLocaleString()}
                </span>{' '}
                — {entry.message}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
