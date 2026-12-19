import React, { useEffect, useState } from 'react';
import {
  GitCommitSummary,
  GitHubIntegration,
  GitHubRepository,
  GitRepositoryStatus,
} from '../core/gitHubAndGit';
import { Dialog } from './Dialog';

interface GitHubWorkspaceDialogProps {
  open: boolean;
  integration: GitHubIntegration;
  canSwitchProject: boolean;
  onProjectCloned: (name: string) => void;
  onOpenConflictFile: (path: string) => void;
  onClose: () => void;
}

export function GitHubWorkspaceDialog({
  open,
  integration,
  canSwitchProject,
  onProjectCloned,
  onOpenConflictFile,
  onClose,
}: GitHubWorkspaceDialogProps) {
  const [selectedPage, setSelectedPage] = useState<'Repositories' | 'Local Git'>('Repositories');
  const [login, setLogin] = useState<string | null>(() => integration.connectedLogin());
  const [privateScope, setPrivateScope] = useState(() => integration.hasPrivateRepositoryScope());
  const [tokenInput, setTokenInput] = useState('');
  const [includePrivate, setIncludePrivate] = useState(false);

  const [repositories, setRepositories] = useState<GitHubRepository[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [repoName, setRepoName] = useState('');
  const [repoDescription, setRepoDescription] = useState('');
  const [makePrivate, setMakePrivate] = useState(false);

  const [localStatus, setLocalStatus] = useState<GitRepositoryStatus | null>(null);
  const [branches, setBranches] = useState<string[]>([]);
  const [commits, setCommits] = useState<GitCommitSummary[]>([]);
  const [diffText, setDiffText] = useState<string | null>(null);
  const [historyVisible, setHistoryVisible] = useState(false);
  const [newBranchName, setNewBranchName] = useState('');
  const [commitMessage, setCommitMessage] = useState('');
  const [authorName, setAuthorName] = useState('');
  const [authorEmail, setAuthorEmail] = useState('');

  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const run = async (fn: () => Promise<void> | void) => {
    if (busy) return;
    setBusy(true);
    setErrorMessage(null);
    try {
      await fn();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'The GitHub operation failed.');
    } finally {
      setBusy(false);
    }
  };

  const refreshLocal = () => {
    const status = integration.repositoryStatus();
    setLocalStatus(status);
    setBranches(integration.localBranches());
    setMessage(
      !status.initialized
        ? 'Git is not initialized for this project.'
        : status.clean
          ? 'Working tree is clean.'
          : 'Working tree has changes.',
    );
  };

  useEffect(() => {
    if (!open) return;
    setLogin(integration.connectedLogin());
    setPrivateScope(integration.hasPrivateRepositoryScope());
    refreshLocal();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const loadRepos = (targetPage = 1) =>
    run(async () => {
      const res = await integration.listRepositories(targetPage);
      setRepositories((prev) => (targetPage === 1 ? res.repositories : [...prev, ...res.repositories]));
      setPage(targetPage);
      setHasMore(res.hasNextPage);
    });

  return (
    <Dialog
      open={open}
      title="GitHub and Git"
      onClose={onClose}
      maxWidthClass="max-w-2xl"
      footer={
        <button
          type="button"
          onClick={onClose}
          className="rounded-md px-3 py-1.5 text-xs font-medium text-[var(--studio-text-muted)] hover:bg-[var(--studio-surface-variant)]"
        >
          Close
        </button>
      }
    >
      <div className="flex flex-col gap-3 text-xs">
        <div className="flex items-center gap-1 border-b border-[var(--studio-outline)] pb-2">
          {(['Repositories', 'Local Git'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setSelectedPage(tab)}
              className={`rounded-md px-3 py-1.5 font-medium transition-colors whitespace-nowrap ${
                selectedPage === tab
                  ? 'bg-[var(--studio-primary-container)] text-[var(--studio-on-primary-container)]'
                  : 'text-[var(--studio-text-muted)] hover:bg-[var(--studio-surface-variant)] hover:text-[var(--studio-text)]'
              }`}
            >
              {tab}
            </button>
          ))}
          {login && (
            <div className="ml-auto flex items-center gap-2">
              <span className="text-[var(--studio-text-muted)]">Connected as {login}</span>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  run(() => {
                    integration.disconnect();
                    setLogin(null);
                    setPrivateScope(false);
                    setRepositories([]);
                    setMessage('Disconnected locally.');
                  })
                }
                className="text-[var(--studio-primary)] hover:underline"
              >
                Disconnect
              </button>
            </div>
          )}
        </div>

        {errorMessage && (
          <div className="rounded-md bg-[var(--studio-error-container)] p-2.5 text-[var(--studio-on-error-container)]">
            {errorMessage}
          </div>
        )}
        {message && (
          <div className="text-[var(--studio-text-muted)]">{message}</div>
        )}
        {busy && <div className="text-[var(--studio-text-muted)]">Working…</div>}

        {selectedPage === 'Repositories' ? (
          <div className="flex flex-col gap-3">
            {!login ? (
              <div className="flex flex-col gap-2.5 rounded-lg border border-[var(--studio-outline)] bg-[var(--studio-surface-variant)]/40 p-3">
                <p className="text-[var(--studio-text-muted)]">
                  Connect to GitHub in the browser using a personal access token (public_repo or repo scope). Stored only in local browser storage.
                </p>
                <input
                  type="password"
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder="GitHub personal access token"
                  className="rounded-md border border-[var(--studio-outline)] bg-[var(--studio-bg)] px-2.5 py-1.5 text-xs text-[var(--studio-text)] focus:border-[var(--studio-primary)] focus:outline-none"
                />
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={includePrivate}
                    onChange={(e) => setIncludePrivate(e.target.checked)}
                  />
                  Allow access to private repositories
                </label>
                <button
                  type="button"
                  disabled={busy || !tokenInput.trim()}
                  onClick={() =>
                    run(async () => {
                      const user = await integration.connectWithToken(tokenInput, includePrivate);
                      setLogin(user);
                      setPrivateScope(integration.hasPrivateRepositoryScope());
                      setTokenInput('');
                      setMessage(`Connected as ${user}.`);
                      const res = await integration.listRepositories(1);
                      setRepositories(res.repositories);
                      setPage(1);
                      setHasMore(res.hasNextPage);
                    })
                  }
                  className="self-start rounded-md bg-[var(--studio-primary)] px-4 py-1.5 font-semibold text-[var(--studio-on-primary)] disabled:opacity-40"
                >
                  Connect GitHub
                </button>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => loadRepos(1)}
                    className="rounded-md bg-[var(--studio-surface-variant)] px-3 py-1.5 font-medium text-[var(--studio-primary)]"
                  >
                    Refresh repositories
                  </button>
                  {hasMore && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => loadRepos(page + 1)}
                      className="rounded-md px-3 py-1.5 text-[var(--studio-primary)] hover:bg-[var(--studio-surface-variant)]"
                    >
                      Load next page
                    </button>
                  )}
                </div>

                <div className="grid gap-2 rounded-lg border border-[var(--studio-outline)] p-3">
                  <div className="font-semibold">Create repository</div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <input
                      type="text"
                      value={repoName}
                      onChange={(e) => setRepoName(e.target.value)}
                      placeholder="Repository name"
                      className="rounded-md border border-[var(--studio-outline)] bg-[var(--studio-bg)] px-2.5 py-1.5 text-xs focus:border-[var(--studio-primary)] focus:outline-none"
                    />
                    <input
                      type="text"
                      value={repoDescription}
                      onChange={(e) => setRepoDescription(e.target.value.slice(0, 350))}
                      placeholder="Description (optional)"
                      className="rounded-md border border-[var(--studio-outline)] bg-[var(--studio-bg)] px-2.5 py-1.5 text-xs focus:border-[var(--studio-primary)] focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={makePrivate}
                        onChange={(e) => setMakePrivate(e.target.checked)}
                      />
                      Private repository
                    </label>
                    <button
                      type="button"
                      disabled={busy || !repoName.trim() || (makePrivate && !privateScope)}
                      onClick={() =>
                        run(async () => {
                          const created = await integration.createRepository(
                            repoName.trim(),
                            makePrivate,
                            repoDescription.trim(),
                          );
                          setRepositories((prev) => [created, ...prev]);
                          setRepoName('');
                          setRepoDescription('');
                          setMessage(`Created ${created.fullName}.`);
                        })
                      }
                      className="rounded-md bg-[var(--studio-primary)] px-3 py-1.5 font-semibold text-[var(--studio-on-primary)] disabled:opacity-40"
                    >
                      Create
                    </button>
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <div className="font-semibold">Recent repositories</div>
                  {repositories.length === 0 ? (
                    <div className="text-[var(--studio-text-muted)]">No repositories loaded.</div>
                  ) : (
                    <div className="divide-y divide-[var(--studio-outline)] rounded-lg border border-[var(--studio-outline)]">
                      {repositories.map((repo) => (
                        <div key={repo.id} className="flex flex-wrap items-center justify-between gap-2 p-2.5">
                          <div className="min-w-0">
                            <div className="truncate font-medium">
                              {repo.fullName}
                              {repo.isPrivate ? ' · private' : ''}
                            </div>
                            <div className="text-[11px] text-[var(--studio-text-muted)] tabular-nums">
                              {Math.round(repo.sizeKilobytes / 1024)} MiB · {repo.defaultBranch ?? 'no default branch'}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={busy || !canSwitchProject}
                              onClick={() =>
                                run(async () => {
                                  await integration.cloneRepository(repo);
                                  onProjectCloned(repo.name);
                                })
                              }
                              className="rounded px-2.5 py-1 font-medium text-[var(--studio-primary)] hover:bg-[var(--studio-surface-variant)] disabled:opacity-40 whitespace-nowrap"
                            >
                              Clone project
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                run(() => {
                                  integration.setOrigin(repo);
                                  setMessage(`Set origin to ${repo.fullName}.`);
                                })
                              }
                              className="rounded px-2.5 py-1 text-[var(--studio-text-muted)] hover:bg-[var(--studio-surface-variant)] whitespace-nowrap"
                            >
                              Set origin
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {!canSwitchProject && (
              <div className="rounded-md bg-[var(--studio-error-container)] p-2 text-[var(--studio-on-error-container)]">
                Save edited files before changing Git state.
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  run(() => {
                    integration.initializeLocalRepository();
                    refreshLocal();
                  })
                }
                className="rounded-md bg-[var(--studio-surface-variant)] px-3 py-1.5 font-medium text-[var(--studio-primary)]"
              >
                Initialize Git
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => run(refreshLocal)}
                className="rounded-md px-3 py-1.5 text-[var(--studio-text)] hover:bg-[var(--studio-surface-variant)]"
              >
                Refresh status
              </button>
              <button
                type="button"
                disabled={busy || !localStatus?.initialized}
                onClick={() =>
                  run(() => {
                    setCommits(integration.history());
                    setHistoryVisible(true);
                  })
                }
                className="rounded-md px-3 py-1.5 text-[var(--studio-text)] hover:bg-[var(--studio-surface-variant)] disabled:opacity-40"
              >
                History
              </button>
              <button
                type="button"
                disabled={busy || !localStatus?.initialized}
                onClick={() =>
                  run(() => {
                    setDiffText(integration.diff() || 'No staged or unstaged changes.');
                  })
                }
                className="rounded-md px-3 py-1.5 text-[var(--studio-text)] hover:bg-[var(--studio-surface-variant)] disabled:opacity-40"
              >
                Diff
              </button>
            </div>

            {localStatus?.initialized && (
              <div className="rounded-lg border border-[var(--studio-outline)] bg-[var(--studio-surface-variant)]/40 p-3">
                <div className="font-medium">
                  Branch: {localStatus.branch} · {localStatus.clean ? 'clean' : 'changes present'}
                </div>
                <div className="mt-1 text-[11px] text-[var(--studio-text-muted)] tabular-nums">
                  Staged: {localStatus.staged.length} · Modified: {localStatus.modified.length} · Untracked: {localStatus.untracked.length}
                </div>
                {localStatus.originUrl && (
                  <div className="mt-1 truncate font-mono text-[11px] text-[var(--studio-text-muted)]">
                    Origin: {localStatus.originUrl}
                  </div>
                )}
                {localStatus.conflicts.length > 0 && (
                  <div className="mt-2 flex flex-col gap-1">
                    <div className="font-semibold text-[var(--studio-error)]">Conflicts</div>
                    {localStatus.conflicts.map((path) => (
                      <div key={path} className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenConflictFile(path)}
                          className="font-mono text-[var(--studio-primary)] hover:underline"
                        >
                          Open {path}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            run(() => {
                              integration.markResolved(path);
                              refreshLocal();
                            })
                          }
                          className="text-[var(--studio-text-muted)] hover:text-[var(--studio-text)]"
                        >
                          Mark resolved
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {historyVisible && (
              <div className="rounded-lg border border-[var(--studio-outline)] p-3">
                <div className="mb-2 font-semibold">Commit history</div>
                {commits.length === 0 ? (
                  <div className="text-[var(--studio-text-muted)]">No commits yet.</div>
                ) : (
                  <div className="flex flex-col gap-2">
                    {commits.map((c) => (
                      <div key={c.id} className="border-b border-[var(--studio-outline)]/50 pb-2 last:border-b-0 last:pb-0">
                        <div className="font-mono text-[11px] text-[var(--studio-text-muted)]">
                          {c.shortId} · {c.author}
                        </div>
                        <div>{c.message}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {diffText && (
              <pre className="max-h-56 overflow-auto whitespace-pre-wrap rounded-lg border border-[var(--studio-outline)] bg-[var(--studio-surface-variant)] p-3 font-mono text-[11px]">
                {diffText}
              </pre>
            )}

            {localStatus?.initialized && (
              <>
                <div className="grid gap-2">
                  <div className="font-semibold">Branches</div>
                  <div className="flex flex-wrap gap-1.5">
                    {branches.map((branch) => (
                      <button
                        key={branch}
                        type="button"
                        disabled={busy || !canSwitchProject}
                        onClick={() =>
                          run(() => {
                            integration.checkoutBranch(branch);
                            refreshLocal();
                          })
                        }
                        className={`rounded-md border px-2.5 py-1 text-xs ${
                          branch === localStatus.branch
                            ? 'border-[var(--studio-primary)] bg-[var(--studio-primary-container)] text-[var(--studio-on-primary-container)]'
                            : 'border-[var(--studio-outline)] hover:bg-[var(--studio-surface-variant)]'
                        }`}
                      >
                        {branch}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newBranchName}
                      onChange={(e) => setNewBranchName(e.target.value)}
                      placeholder="New branch name"
                      className="flex-1 rounded-md border border-[var(--studio-outline)] bg-[var(--studio-bg)] px-2.5 py-1.5 text-xs focus:border-[var(--studio-primary)] focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={busy || !canSwitchProject || !newBranchName.trim()}
                      onClick={() =>
                        run(() => {
                          integration.checkoutBranch(newBranchName.trim(), true);
                          setNewBranchName('');
                          refreshLocal();
                        })
                      }
                      className="rounded-md bg-[var(--studio-surface-variant)] px-3 py-1.5 font-medium text-[var(--studio-primary)] disabled:opacity-40"
                    >
                      Create
                    </button>
                  </div>
                </div>

                <div className="grid gap-2">
                  <div className="font-semibold">Commit</div>
                  <input
                    type="text"
                    value={commitMessage}
                    onChange={(e) => setCommitMessage(e.target.value.slice(0, 500))}
                    placeholder="Commit message"
                    className="rounded-md border border-[var(--studio-outline)] bg-[var(--studio-bg)] px-2.5 py-1.5 text-xs focus:border-[var(--studio-primary)] focus:outline-none"
                  />
                  <div className="grid gap-2 sm:grid-cols-2">
                    <input
                      type="text"
                      value={authorName}
                      onChange={(e) => setAuthorName(e.target.value.slice(0, 120))}
                      placeholder="Author name"
                      className="rounded-md border border-[var(--studio-outline)] bg-[var(--studio-bg)] px-2.5 py-1.5 text-xs focus:border-[var(--studio-primary)] focus:outline-none"
                    />
                    <input
                      type="email"
                      value={authorEmail}
                      onChange={(e) => setAuthorEmail(e.target.value.slice(0, 120))}
                      placeholder="Author email"
                      className="rounded-md border border-[var(--studio-outline)] bg-[var(--studio-bg)] px-2.5 py-1.5 text-xs focus:border-[var(--studio-primary)] focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={busy || !canSwitchProject}
                    onClick={() =>
                      run(() => {
                        const id = integration.commit(commitMessage, authorName, authorEmail);
                        setCommitMessage('');
                        setMessage(`Created commit ${id.slice(0, 12)}.`);
                        refreshLocal();
                      })
                    }
                    className="self-start rounded-md bg-[var(--studio-primary)] px-3.5 py-1.5 font-semibold text-[var(--studio-on-primary)] disabled:opacity-40"
                  >
                    Commit all non-recovery project files
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </Dialog>
  );
}
