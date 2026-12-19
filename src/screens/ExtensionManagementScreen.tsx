import React, { useEffect, useRef, useState } from 'react';
import {
  compareExtensionVersions,
  EXTENSION_PERMISSION_LABELS,
  ExtensionManager,
  ExtensionMarketplace,
  ExtensionManifest,
  getCompatibilityIssue,
  InstalledExtension,
  MarketplaceExtension,
} from '../core/extensionSystem';
import { Dialog } from '../components/Dialog';

interface ExtensionManagementScreenProps {
  manager: ExtensionManager;
  onBack: () => void;
}

interface CatalogEntry {
  sourceUrl: string;
  sourceName: string;
  extension: MarketplaceExtension;
}

type TabId = 'Installed' | 'Marketplace' | 'Marketplaces';

function matchesSearch(manifest: ExtensionManifest, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [manifest.name, manifest.identifier, manifest.author, manifest.description].some((v) =>
    v.toLowerCase().includes(q),
  );
}

export function ExtensionManagementScreen({
  manager,
  onBack,
}: ExtensionManagementScreenProps) {
  const [installed, setInstalled] = useState<InstalledExtension[]>([]);
  const [marketplaces, setMarketplaces] = useState<ExtensionMarketplace[]>([]);
  const [catalogEntries, setCatalogEntries] = useState<CatalogEntry[]>([]);
  const [selectedTab, setSelectedTab] = useState<TabId>('Installed');
  const [search, setSearch] = useState('');
  const [expandedSettings, setExpandedSettings] = useState('');
  const [showAddMarketplace, setShowAddMarketplace] = useState(false);
  const [marketplaceName, setMarketplaceName] = useState('');
  const [marketplaceUrl, setMarketplaceUrl] = useState('');
  const [pendingInstall, setPendingInstall] = useState<CatalogEntry | null>(null);
  const [pendingUninstall, setPendingUninstall] = useState<InstalledExtension | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const packageInputRef = useRef<HTMLInputElement | null>(null);

  const reload = () => {
    setInstalled(manager.installed());
    setMarketplaces(manager.marketplaces());
  };

  useEffect(() => {
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manager]);

  const perform = async (fn: () => Promise<void> | void) => {
    if (busy) return;
    setBusy(true);
    setErrorMessage(null);
    setInfoMessage(null);
    try {
      await fn();
      reload();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'The extension operation failed.');
      reload();
    } finally {
      setBusy(false);
    }
  };

  const refreshCatalogs = () =>
    perform(async () => {
      const entries: CatalogEntry[] = [];
      const failures: string[] = [];
      for (const mp of marketplaces) {
        try {
          const items = await manager.browseMarketplace(mp.catalogUrl);
          for (const ext of items) {
            entries.push({ sourceUrl: mp.catalogUrl, sourceName: mp.name, extension: ext });
          }
        } catch (err) {
          failures.push(`${mp.name}: ${err instanceof Error ? err.message : 'catalog unavailable'}`);
        }
      }
      setCatalogEntries(entries);
      setSelectedTab('Marketplace');
      if (failures.length > 0) throw new Error(failures.join('\n'));
      setInfoMessage(`Loaded ${entries.length} extension${entries.length === 1 ? '' : 's'}.`);
    });

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4 p-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="rounded-md px-2.5 py-1.5 text-xs font-medium text-[var(--studio-primary)] hover:bg-[var(--studio-surface-variant)]"
        >
          Back
        </button>
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Extensions</h1>
          <p className="text-xs text-[var(--studio-text-muted)]">
            Manage packages and catalogs
          </p>
        </div>
      </div>

      <p className="rounded-lg border border-[var(--studio-outline)] bg-[var(--studio-surface)] p-3 text-xs text-[var(--studio-tertiary)]">
        Packages are not loaded or executed. Permission grants are recorded only; a sandboxed extension runtime is not available in this build.
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => setShowAddMarketplace(true)}
          className="rounded-md bg-[var(--studio-surface-variant)] px-3 py-1.5 text-xs font-medium text-[var(--studio-primary)]"
        >
          Add marketplace
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => packageInputRef.current?.click()}
          className="rounded-md bg-[var(--studio-surface-variant)] px-3 py-1.5 text-xs font-medium text-[var(--studio-primary)]"
        >
          Import package
        </button>
        <button
          type="button"
          disabled={busy || marketplaces.length === 0}
          onClick={refreshCatalogs}
          className="rounded-md bg-[var(--studio-surface-variant)] px-3 py-1.5 text-xs font-medium text-[var(--studio-primary)] disabled:opacity-40"
        >
          Refresh catalogs
        </button>
      </div>

      <input
        ref={packageInputRef}
        type="file"
        accept=".zip,.mbextension,application/zip"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          perform(async () => {
            const buffer = await file.arrayBuffer();
            const res = await manager.importPackage(buffer);
            setInfoMessage(`Installed ${res.manifest.name} ${res.manifest.version}. It remains inactive.`);
            setSelectedTab('Installed');
          });
        }}
      />

      <div className="flex items-center gap-1 border-b border-[var(--studio-outline)] pb-2">
        {(['Installed', 'Marketplace', 'Marketplaces'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setSelectedTab(tab)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              selectedTab === tab
                ? 'bg-[var(--studio-primary-container)] text-[var(--studio-on-primary-container)]'
                : 'text-[var(--studio-text-muted)] hover:bg-[var(--studio-surface-variant)]'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      <input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search extensions"
        className="rounded-md border border-[var(--studio-outline)] bg-[var(--studio-surface)] px-3 py-2 text-xs focus:border-[var(--studio-primary)] focus:outline-none"
      />

      {errorMessage && (
        <div className="whitespace-pre-wrap rounded-md bg-[var(--studio-error-container)] p-3 text-xs text-[var(--studio-on-error-container)]">
          {errorMessage}
        </div>
      )}
      {infoMessage && (
        <div className="rounded-md bg-[var(--studio-primary-container)]/40 p-3 text-xs text-[var(--studio-primary)]">
          {infoMessage}
        </div>
      )}

      {selectedTab === 'Installed' && (
        <div className="flex flex-col gap-3">
          {installed.filter((e) => matchesSearch(e.manifest, search)).length === 0 && (
            <p className="text-sm text-[var(--studio-text-muted)]">
              {installed.length === 0
                ? 'No extensions installed.'
                : 'No installed extensions match your search.'}
            </p>
          )}
          {installed
            .filter((e) => matchesSearch(e.manifest, search))
            .map((ext) => {
              const issue = getCompatibilityIssue(ext.manifest);
              const showSettings = expandedSettings === ext.manifest.identifier;
              return (
                <div
                  key={ext.manifest.identifier}
                  className="flex flex-col gap-2 rounded-xl border border-[var(--studio-outline)] bg-[var(--studio-surface)] p-4 text-xs"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold">{ext.manifest.name}</div>
                      <div className="text-[11px] text-[var(--studio-text-muted)]">
                        {ext.manifest.identifier} · {ext.manifest.version} · {ext.manifest.author}
                      </div>
                    </div>
                    <label className="flex items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={ext.enabled}
                        disabled={busy || Boolean(issue)}
                        onChange={(e) =>
                          perform(() => manager.setEnabled(ext.manifest.identifier, e.target.checked))
                        }
                      />
                      Enabled
                    </label>
                  </div>
                  <p className="text-[var(--studio-text-muted)]">{ext.manifest.description}</p>
                  {issue && <p className="text-[var(--studio-error)]">{issue}</p>}
                  <p className="text-[11px] text-[var(--studio-tertiary)]">
                    Management enabled: {ext.enabled ? 'yes' : 'no'}; extension code is not executed.
                  </p>
                  {ext.manifest.permissions.length > 0 && (
                    <div className="flex flex-col gap-1 border-t border-[var(--studio-outline)]/60 pt-2">
                      <div className="font-semibold">Requested permissions</div>
                      {ext.manifest.permissions.map((perm) => (
                        <label key={perm} className="flex items-center justify-between gap-2">
                          <span>
                            {EXTENSION_PERMISSION_LABELS[perm]}{' '}
                            <span className="font-mono text-[10px] text-[var(--studio-text-muted)]">
                              ({perm})
                            </span>
                          </span>
                          <input
                            type="checkbox"
                            checked={ext.grantedPermissions.includes(perm)}
                            disabled={busy}
                            onChange={(e) =>
                              perform(() =>
                                manager.setPermissionGranted(
                                  ext.manifest.identifier,
                                  perm,
                                  e.target.checked,
                                ),
                              )
                            }
                          />
                        </label>
                      ))}
                    </div>
                  )}
                  <div className="flex items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedSettings(showSettings ? '' : ext.manifest.identifier)
                      }
                      className="text-[var(--studio-primary)] hover:underline"
                    >
                      {showSettings ? 'Hide settings' : 'Settings'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingUninstall(ext)}
                      className="text-[var(--studio-error)] hover:underline"
                    >
                      Uninstall
                    </button>
                  </div>
                  {showSettings && (
                    <div className="flex flex-col gap-2 border-t border-[var(--studio-outline)]/60 pt-2">
                      {ext.manifest.settings.length === 0 ? (
                        <p className="text-[var(--studio-text-muted)]">
                          This extension declares no settings.
                        </p>
                      ) : (
                        ext.manifest.settings.map((def) => {
                          const currentVal = ext.settingValues[def.key] ?? def.defaultValue;
                          return (
                            <div key={def.key} className="flex items-center justify-between gap-2">
                              <span>{def.label}</span>
                              {def.type === 'boolean' ? (
                                <input
                                  type="checkbox"
                                  checked={currentVal === 'true'}
                                  onChange={(e) =>
                                    perform(() =>
                                      manager.setSetting(
                                        ext.manifest.identifier,
                                        def.key,
                                        String(e.target.checked),
                                      ),
                                    )
                                  }
                                />
                              ) : def.type === 'choice' ? (
                                <select
                                  value={currentVal}
                                  onChange={(e) =>
                                    perform(() =>
                                      manager.setSetting(
                                        ext.manifest.identifier,
                                        def.key,
                                        e.target.value,
                                      ),
                                    )
                                  }
                                  className="rounded border border-[var(--studio-outline)] bg-[var(--studio-bg)] px-2 py-1 text-xs"
                                >
                                  {def.choices.map((c) => (
                                    <option key={c} value={c}>
                                      {c}
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                <input
                                  type="text"
                                  value={currentVal}
                                  onChange={(e) =>
                                    perform(() =>
                                      manager.setSetting(
                                        ext.manifest.identifier,
                                        def.key,
                                        e.target.value,
                                      ),
                                    )
                                  }
                                  className="rounded border border-[var(--studio-outline)] bg-[var(--studio-bg)] px-2 py-1 text-xs"
                                />
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              );
            })}
        </div>
      )}

      {selectedTab === 'Marketplace' && (
        <div className="flex flex-col gap-3">
          {marketplaces.length === 0 ? (
            <p className="text-sm text-[var(--studio-text-muted)]">
              Add an HTTPS marketplace catalog to browse extensions.
            </p>
          ) : catalogEntries.length === 0 ? (
            <p className="text-sm text-[var(--studio-text-muted)]">
              No catalog results. Refresh catalogs to try again.
            </p>
          ) : (
            catalogEntries
              .filter((e) => matchesSearch(e.extension.manifest, search))
              .map((entry) => {
                const m = entry.extension.manifest;
                const issue = getCompatibilityIssue(m);
                const existing = installed.find((i) => i.manifest.identifier === m.identifier);
                const updateAvailable =
                  existing && compareExtensionVersions(m.version, existing.manifest.version) > 0;
                return (
                  <div
                    key={`${entry.sourceUrl}:${m.identifier}:${m.version}`}
                    className="flex flex-col gap-2 rounded-xl border border-[var(--studio-outline)] bg-[var(--studio-surface)] p-4 text-xs"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-sm font-semibold">{m.name}</div>
                        <div className="text-[11px] text-[var(--studio-text-muted)]">
                          {m.identifier} · {m.version} · {m.author}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busy || Boolean(issue) || (Boolean(existing) && !updateAvailable)}
                        onClick={() => setPendingInstall(entry)}
                        className="rounded-md bg-[var(--studio-primary)] px-3 py-1.5 font-semibold text-[var(--studio-on-primary)] disabled:opacity-40"
                      >
                        {!existing ? 'Install' : updateAvailable ? 'Update' : 'Installed'}
                      </button>
                    </div>
                    <p className="text-[var(--studio-text-muted)]">{m.description}</p>
                    <div className="text-[11px] text-[var(--studio-text-muted)]">
                      Marketplace: {entry.sourceName} · Permissions:{' '}
                      {m.permissions.length > 0 ? m.permissions.join(', ') : 'none'}
                    </div>
                    {issue && <p className="text-[var(--studio-error)]">{issue}</p>}
                  </div>
                );
              })
          )}
        </div>
      )}

      {selectedTab === 'Marketplaces' && (
        <div className="flex flex-col gap-2">
          {marketplaces.length === 0 ? (
            <p className="text-sm text-[var(--studio-text-muted)]">No marketplaces added.</p>
          ) : (
            marketplaces.map((mp) => (
              <div
                key={mp.catalogUrl}
                className="flex items-center justify-between gap-3 rounded-xl border border-[var(--studio-outline)] bg-[var(--studio-surface)] p-3.5 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-semibold">{mp.name}</div>
                  <div className="truncate font-mono text-[11px] text-[var(--studio-text-muted)]">
                    {mp.catalogUrl}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    perform(() => {
                      manager.removeMarketplace(mp.catalogUrl);
                      setCatalogEntries((prev) =>
                        prev.filter((e) => e.sourceUrl !== mp.catalogUrl),
                      );
                    })
                  }
                  className="text-[var(--studio-error)] hover:underline whitespace-nowrap"
                >
                  Remove
                </button>
              </div>
            ))
          )}
        </div>
      )}

      <Dialog
        open={showAddMarketplace}
        title="Add marketplace"
        onClose={() => setShowAddMarketplace(false)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setShowAddMarketplace(false)}
              className="rounded-md px-3 py-1.5 text-xs text-[var(--studio-text-muted)]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                setShowAddMarketplace(false);
                perform(() => {
                  manager.addMarketplace(marketplaceName, marketplaceUrl);
                  setMarketplaceName('');
                  setMarketplaceUrl('');
                  setSelectedTab('Marketplaces');
                });
              }}
              className="rounded-md bg-[var(--studio-primary)] px-3.5 py-1.5 text-xs font-semibold text-[var(--studio-on-primary)]"
            >
              Add
            </button>
          </>
        }
      >
        <div className="flex flex-col gap-3 text-xs">
          <p className="text-[var(--studio-text-muted)]">
            Use an HTTPS URL to a JSON catalog. Catalogs and packages are not signed.
          </p>
          <input
            type="text"
            value={marketplaceName}
            onChange={(e) => setMarketplaceName(e.target.value)}
            placeholder="Marketplace name"
            className="rounded-md border border-[var(--studio-outline)] bg-[var(--studio-bg)] px-3 py-2 text-xs focus:border-[var(--studio-primary)] focus:outline-none"
          />
          <input
            type="url"
            value={marketplaceUrl}
            onChange={(e) => setMarketplaceUrl(e.target.value)}
            placeholder="https://example.com/catalog.json"
            className="rounded-md border border-[var(--studio-outline)] bg-[var(--studio-bg)] px-3 py-2 text-xs focus:border-[var(--studio-primary)] focus:outline-none"
          />
        </div>
      </Dialog>

      <Dialog
        open={Boolean(pendingInstall)}
        title="Install extension?"
        onClose={() => setPendingInstall(null)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setPendingInstall(null)}
              className="rounded-md px-3 py-1.5 text-xs text-[var(--studio-text-muted)]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                if (!pendingInstall) return;
                const entry = pendingInstall;
                setPendingInstall(null);
                perform(async () => {
                  const res = await manager.installFromMarketplace(
                    entry.extension,
                    entry.sourceUrl,
                  );
                  setInfoMessage(`${res.manifest.name} ${res.manifest.version} installed.`);
                  setSelectedTab('Installed');
                });
              }}
              className="rounded-md bg-[var(--studio-primary)] px-3.5 py-1.5 text-xs font-semibold text-[var(--studio-on-primary)]"
            >
              Install
            </button>
          </>
        }
      >
        {pendingInstall && (
          <div className="flex flex-col gap-2 text-xs text-[var(--studio-text-muted)]">
            <div className="font-semibold text-[var(--studio-text)]">
              {pendingInstall.extension.manifest.name} {pendingInstall.extension.manifest.version}
            </div>
            <div>Marketplace: {pendingInstall.sourceName}</div>
            <div>
              Requested permissions:{' '}
              {pendingInstall.extension.manifest.permissions.join(', ') || 'none'}
            </div>
            <div>No permissions are granted automatically.</div>
            <div>SHA-256 will be checked against this catalog. Extension code will not run.</div>
          </div>
        )}
      </Dialog>

      <Dialog
        open={Boolean(pendingUninstall)}
        title={`Uninstall ${pendingUninstall?.manifest.name ?? ''}?`}
        onClose={() => setPendingUninstall(null)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setPendingUninstall(null)}
              className="rounded-md px-3 py-1.5 text-xs text-[var(--studio-text-muted)]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                if (!pendingUninstall) return;
                const ext = pendingUninstall;
                setPendingUninstall(null);
                perform(() => {
                  manager.uninstall(ext.manifest.identifier);
                  setInfoMessage(`${ext.manifest.name} was uninstalled.`);
                });
              }}
              className="rounded-md bg-[var(--studio-error)] px-3.5 py-1.5 text-xs font-semibold text-white"
            >
              Uninstall
            </button>
          </>
        }
      >
        <p className="text-sm text-[var(--studio-text-muted)]">
          The package, settings, permission decisions, and extension storage will be removed.
        </p>
      </Dialog>
    </div>
  );
}
