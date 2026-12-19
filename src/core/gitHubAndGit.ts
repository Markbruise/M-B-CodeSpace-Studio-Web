import { StudioProjectStore } from './projectStore';

export interface GitHubRepository {
  id: number;
  name: string;
  fullName: string;
  isPrivate: boolean;
  cloneUrl: string;
  defaultBranch: string | null;
  sizeKilobytes: number;
  htmlUrl: string;
}

export interface GitHubRepositoryPage {
  repositories: GitHubRepository[];
  hasNextPage: boolean;
}

export interface GitCommitSummary {
  id: string;
  shortId: string;
  author: string;
  email: string;
  message: string;
  timestamp: number;
  files: Record<string, string>;
}

export interface GitRepositoryStatus {
  initialized: boolean;
  branch: string | null;
  originUrl: string | null;
  clean: boolean;
  staged: string[];
  modified: string[];
  untracked: string[];
  conflicts: string[];
}

interface StoredGitRepo {
  initialized: boolean;
  currentBranch: string;
  originUrl: string | null;
  branches: Record<string, GitCommitSummary[]>;
  conflicts: string[];
}

interface StoredGitHubAuth {
  login: string;
  token: string;
  hasPrivateScope: boolean;
}

const GIT_STORAGE_KEY = 'mb_codespace_local_git_v1';
const GITHUB_AUTH_KEY = 'mb_codespace_github_auth_v1';

function generateCommitId(): string {
  const bytes = new Uint8Array(20);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export class GitHubIntegration {
  private readonly store: StudioProjectStore;

  constructor(store: StudioProjectStore) {
    this.store = store;
  }

  private readAuth(): StoredGitHubAuth | null {
    try {
      const raw = localStorage.getItem(GITHUB_AUTH_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  private readRepos(): Record<string, StoredGitRepo> {
    try {
      const raw = localStorage.getItem(GIT_STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  private writeRepos(repos: Record<string, StoredGitRepo>): void {
    localStorage.setItem(GIT_STORAGE_KEY, JSON.stringify(repos));
  }

  connectedLogin(): string | null {
    return this.readAuth()?.login ?? null;
  }

  hasPrivateRepositoryScope(): boolean {
    return this.readAuth()?.hasPrivateScope ?? false;
  }

  async connectWithToken(token: string, includePrivate: boolean): Promise<string> {
    const trimmed = token.trim();
    if (!trimmed) throw new Error('Enter a GitHub personal access token.');
    let res: Response;
    try {
      res = await fetch('https://api.github.com/user', {
        headers: {
          Authorization: `Bearer ${trimmed}`,
          Accept: 'application/vnd.github+json',
        },
      });
    } catch {
      throw new Error('Could not reach api.github.com. Check your network connection.');
    }
    if (!res.ok) {
      throw new Error(`GitHub rejected the token (HTTP ${res.status}).`);
    }
    const user = await res.json();
    const login = String(user.login ?? '');
    if (!login) throw new Error('Could not determine your GitHub login.');
    const scopes = res.headers.get('x-oauth-scopes') ?? '';
    const hasPrivateScope =
      includePrivate && (scopes.includes('repo') || scopes === '');
    localStorage.setItem(
      GITHUB_AUTH_KEY,
      JSON.stringify({ login, token: trimmed, hasPrivateScope }),
    );
    return login;
  }

  disconnect(): void {
    localStorage.removeItem(GITHUB_AUTH_KEY);
  }

  async listRepositories(page = 1): Promise<GitHubRepositoryPage> {
    const auth = this.readAuth();
    if (!auth) throw new Error('Connect GitHub before listing repositories.');
    const res = await fetch(
      `https://api.github.com/user/repos?sort=updated&per_page=20&page=${page}`,
      {
        headers: {
          Authorization: `Bearer ${auth.token}`,
          Accept: 'application/vnd.github+json',
        },
      },
    );
    if (!res.ok) throw new Error(`GitHub repository list failed (HTTP ${res.status}).`);
    const link = res.headers.get('link') ?? '';
    const items = await res.json();
    const repositories: GitHubRepository[] = (Array.isArray(items) ? items : []).map(
      (repo: Record<string, unknown>) => ({
        id: Number(repo.id),
        name: String(repo.name ?? ''),
        fullName: String(repo.full_name ?? ''),
        isPrivate: Boolean(repo.private),
        cloneUrl: String(repo.clone_url ?? ''),
        defaultBranch: typeof repo.default_branch === 'string' ? repo.default_branch : null,
        sizeKilobytes: Number(repo.size ?? 0),
        htmlUrl: String(repo.html_url ?? ''),
      }),
    );
    return {
      repositories,
      hasNextPage: link.includes('rel="next"'),
    };
  }

  async createRepository(
    name: string,
    isPrivate: boolean,
    description: string,
  ): Promise<GitHubRepository> {
    const auth = this.readAuth();
    if (!auth) throw new Error('Connect GitHub before creating a repository.');
    const res = await fetch('https://api.github.com/user/repos', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${auth.token}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ name, private: isPrivate, description }),
    });
    if (!res.ok) throw new Error(`Could not create repository (HTTP ${res.status}).`);
    const repo = await res.json();
    return {
      id: Number(repo.id),
      name: String(repo.name ?? ''),
      fullName: String(repo.full_name ?? ''),
      isPrivate: Boolean(repo.private),
      cloneUrl: String(repo.clone_url ?? ''),
      defaultBranch: typeof repo.default_branch === 'string' ? repo.default_branch : null,
      sizeKilobytes: Number(repo.size ?? 0),
      htmlUrl: String(repo.html_url ?? ''),
    };
  }

  async cloneRepository(repository: GitHubRepository): Promise<void> {
    const auth = this.readAuth();
    if (!auth) throw new Error('Connect GitHub before cloning.');
    const branch = repository.defaultBranch || 'main';
    const treeRes = await fetch(
      `https://api.github.com/repos/${repository.fullName}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
      {
        headers: {
          Authorization: `Bearer ${auth.token}`,
          Accept: 'application/vnd.github+json',
        },
      },
    );
    if (!treeRes.ok) {
      throw new Error(`Could not read repository tree (HTTP ${treeRes.status}).`);
    }
    const treeData = await treeRes.json();
    const blobs: Array<{ path: string; size?: number }> = (treeData.tree ?? []).filter(
      (item: { type?: string; path?: string; size?: number }) =>
        item.type === 'blob' && item.path && (item.size ?? 0) < 250_000,
    );
    const files: Record<string, string> = {};
    for (const blob of blobs.slice(0, 60)) {
      const contentRes = await fetch(
        `https://api.github.com/repos/${repository.fullName}/contents/${encodeURIComponent(blob.path)}?ref=${encodeURIComponent(branch)}`,
        {
          headers: {
            Authorization: `Bearer ${auth.token}`,
            Accept: 'application/vnd.github.raw',
          },
        },
      );
      if (contentRes.ok) {
        files[blob.path] = await contentRes.text();
      }
    }
    this.store.saveGitClone(repository.name, files);
    const repos = this.readRepos();
    repos[repository.name] = {
      initialized: true,
      currentBranch: branch,
      originUrl: repository.cloneUrl,
      branches: {
        [branch]: [
          {
            id: generateCommitId(),
            shortId: 'clone',
            author: 'GitHub',
            email: '',
            message: `Shallow snapshot cloned from ${repository.fullName}`,
            timestamp: Date.now(),
            files,
          },
        ],
      },
      conflicts: [],
    };
    this.writeRepos(repos);
  }

  setOrigin(repository: GitHubRepository): void {
    const project = this.store.activeProject();
    const repos = this.readRepos();
    const existing = repos[project];
    if (!existing || !existing.initialized) {
      throw new Error('Initialize Git in this project before setting origin.');
    }
    if (existing.originUrl && existing.originUrl !== repository.cloneUrl) {
      throw new Error('This project already has a different origin remote configured.');
    }
    existing.originUrl = repository.cloneUrl;
    this.writeRepos(repos);
  }

  initializeLocalRepository(): void {
    const project = this.store.activeProject();
    const repos = this.readRepos();
    if (!repos[project]) {
      repos[project] = {
        initialized: true,
        currentBranch: 'main',
        originUrl: null,
        branches: { main: [] },
        conflicts: [],
      };
      this.writeRepos(repos);
    }
  }

  private getCurrentRepo(): StoredGitRepo | null {
    return this.readRepos()[this.store.activeProject()] ?? null;
  }

  repositoryStatus(): GitRepositoryStatus {
    const repo = this.getCurrentRepo();
    if (!repo || !repo.initialized) {
      return {
        initialized: false,
        branch: null,
        originUrl: null,
        clean: true,
        staged: [],
        modified: [],
        untracked: [],
        conflicts: [],
      };
    }
    const working = this.store.readProjectFilesMap(this.store.activeProject());
    const commits = repo.branches[repo.currentBranch] ?? [];
    const lastFiles = commits[0]?.files ?? {};
    const modified: string[] = [];
    const untracked: string[] = [];
    for (const [path, content] of Object.entries(working)) {
      if (!(path in lastFiles)) untracked.push(path);
      else if (lastFiles[path] !== content) modified.push(path);
    }
    for (const path of Object.keys(lastFiles)) {
      if (!(path in working)) modified.push(`${path} (deleted)`);
    }
    const clean =
      modified.length === 0 && untracked.length === 0 && repo.conflicts.length === 0;
    return {
      initialized: true,
      branch: repo.currentBranch,
      originUrl: repo.originUrl,
      clean,
      staged: [],
      modified,
      untracked,
      conflicts: [...repo.conflicts],
    };
  }

  localBranches(): string[] {
    const repo = this.getCurrentRepo();
    return repo ? Object.keys(repo.branches).sort() : [];
  }

  checkoutBranch(name: string, create = false): void {
    const trimmed = name.trim();
    if (!trimmed || /\s/.test(trimmed)) {
      throw new Error('Enter a valid branch name without spaces.');
    }
    const project = this.store.activeProject();
    const repos = this.readRepos();
    const repo = repos[project];
    if (!repo || !repo.initialized) throw new Error('Initialize Git first.');
    if (create) {
      if (repo.branches[trimmed]) throw new Error(`Branch ${trimmed} already exists.`);
      repo.branches[trimmed] = [...(repo.branches[repo.currentBranch] ?? [])];
    } else if (!repo.branches[trimmed]) {
      throw new Error(`Branch ${trimmed} does not exist.`);
    }
    repo.currentBranch = trimmed;
    this.writeRepos(repos);
  }

  commit(message: string, authorName: string, authorEmail: string): string {
    if (!message.trim()) throw new Error('Enter a commit message.');
    if (!authorName.trim() || !authorEmail.trim()) {
      throw new Error('Enter both author name and email.');
    }
    const project = this.store.activeProject();
    const repos = this.readRepos();
    const repo = repos[project];
    if (!repo || !repo.initialized) throw new Error('Initialize Git first.');
    const files = this.store.readProjectFilesMap(project);
    const id = generateCommitId();
    const summary: GitCommitSummary = {
      id,
      shortId: id.slice(0, 7),
      author: authorName.trim(),
      email: authorEmail.trim(),
      message: message.trim(),
      timestamp: Date.now(),
      files,
    };
    const branchCommits = repo.branches[repo.currentBranch] ?? [];
    repo.branches[repo.currentBranch] = [summary, ...branchCommits];
    repo.conflicts = [];
    this.writeRepos(repos);
    return id;
  }

  history(limit = 25): GitCommitSummary[] {
    const repo = this.getCurrentRepo();
    if (!repo) return [];
    return (repo.branches[repo.currentBranch] ?? []).slice(0, limit);
  }

  diff(): string {
    const repo = this.getCurrentRepo();
    if (!repo || !repo.initialized) return 'Git repository is not initialized.';
    const working = this.store.readProjectFilesMap(this.store.activeProject());
    const lastFiles = repo.branches[repo.currentBranch]?.[0]?.files ?? {};
    const chunks: string[] = [];

    for (const [path, content] of Object.entries(working).sort()) {
      if (!(path in lastFiles)) {
        chunks.push(`+++ ${path} (new file)\n` + content.split('\n').slice(0, 12).map((l) => `+ ${l}`).join('\n'));
      } else if (lastFiles[path] !== content) {
        const before = lastFiles[path].split('\n');
        const after = content.split('\n');
        const lines: string[] = [`--- a/${path}`, `+++ b/${path}`];
        const maxLen = Math.max(before.length, after.length);
        for (let i = 0; i < Math.min(maxLen, 60); i++) {
          if (before[i] !== after[i]) {
            if (before[i] !== undefined) lines.push(`- ${before[i]}`);
            if (after[i] !== undefined) lines.push(`+ ${after[i]}`);
          }
        }
        chunks.push(lines.join('\n'));
      }
    }
    return chunks.join('\n\n');
  }

  markResolved(path: string): void {
    const project = this.store.activeProject();
    const repos = this.readRepos();
    const repo = repos[project];
    if (!repo) return;
    repo.conflicts = repo.conflicts.filter((c) => c !== path);
    this.writeRepos(repos);
  }
}
