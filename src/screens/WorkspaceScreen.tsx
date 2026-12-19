import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Download,
  FilePlus,
  FileText,
  Folder,
  FolderPlus,
  GitBranch,
  Layers,
  PanelBottom,
  PanelLeft,
  PanelRight,
  Play,
  Plus,
  Puzzle,
  Save,
  Search,
  Settings,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { AiAssistantService } from '../core/aiAssistant';
import { ExecutionOutput } from '../core/constants';
import { GitHubIntegration } from '../core/gitHubAndGit';
import {
  formatProjectName,
  ProjectSearchResult,
  StudioProjectStore,
} from '../core/projectStore';
import { AiAssistantPanel } from '../components/AiAssistantPanel';
import { CodeEditor } from '../components/CodeEditor';
import { Dialog } from '../components/Dialog';
import { GitHubWorkspaceDialog } from '../components/GitHubWorkspaceDialog';
import { ProjectWebPreview } from '../components/ProjectWebPreview';
import { StudioNavigationMenu, StudioRoute } from '../components/StudioNavigation';

interface WorkspaceScreenProps {
  store: StudioProjectStore;
  gitHubIntegration: GitHubIntegration;
  aiAssistantService: AiAssistantService;
  onNavigateRoute: (route: StudioRoute) => void;
  projectRefreshKey: number;
  onUnsavedStateChanged: (hasUnsaved: boolean) => void;
}

type LeftView = 'Explorer' | 'Search' | 'Source' | 'Extensions' | 'Projects';
type RightView = 'Preview' | 'AI' | 'Info';
type BottomView = 'Terminal' | 'Problems' | 'Output' | 'Debug Console';

const MAX_EXECUTION_OUTPUT_LINES = 200;

function pickPreviewEntryPoint(files: string[], activeFile: string | null): string | null {
  const htmlFiles = files.filter((f) => {
    const ext = f.slice(f.lastIndexOf('.') + 1).toLowerCase();
    return ext === 'html' || ext === 'htm';
  });
  if (activeFile && htmlFiles.includes(activeFile)) return activeFile;
  const indexHtml = htmlFiles.find((f) => {
    const base = f.includes('/') ? f.slice(f.lastIndexOf('/') + 1) : f;
    return base.toLowerCase() === 'index.html';
  });
  return indexHtml ?? htmlFiles[0] ?? null;
}

export function WorkspaceScreen({
  store,
  gitHubIntegration,
  aiAssistantService,
  onNavigateRoute,
  projectRefreshKey,
  onUnsavedStateChanged,
}: WorkspaceScreenProps) {
  const [projectName, setProjectName] = useState(() => store.activeProject());
  const [projects, setProjects] = useState<string[]>([]);
  const [files, setFiles] = useState<string[]>([]);
  const [directories, setDirectories] = useState<string[]>([]);
  const [tabs, setTabs] = useState<string[]>([]);
  const [activeFile, setActiveFile] = useState<string | null>(null);
  const [contents, setContents] = useState<Record<string, string>>({});
  const [dirtyFiles, setDirtyFiles] = useState<string[]>([]);
  const [collapsedDirs, setCollapsedDirs] = useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [documentRevision, setDocumentRevision] = useState(0);

  // Panel visibility & sizes
  const [leftExpanded, setLeftExpanded] = useState(() => store.savedPanel('left_expanded', true));
  const [rightExpanded, setRightExpanded] = useState(() => store.savedPanel('right_expanded', true));
  const [bottomExpanded, setBottomExpanded] = useState(() => store.savedPanel('bottom_expanded', true));
  const [leftWidth, setLeftWidth] = useState(() => store.savedPanelSize('left_width', 240));
  const [rightWidth, setRightWidth] = useState(() => store.savedPanelSize('right_width', 320));
  const [bottomHeight, setBottomHeight] = useState(() => store.savedPanelSize('bottom_height', 156));
  const [leftView, setLeftView] = useState<LeftView>(
    () => (store.savedSelection('left_view', 'Explorer') as LeftView) || 'Explorer',
  );
  const [rightView, setRightView] = useState<RightView>(
    () => (store.savedSelection('right_view', 'Preview') as RightView) || 'Preview',
  );
  const [bottomView, setBottomView] = useState<BottomView>(
    () => (store.savedSelection('bottom_view', 'Terminal') as BottomView) || 'Terminal',
  );

  // Search & output
  const [searchText, setSearchText] = useState('');
  const [searchResults, setSearchResults] = useState<ProjectSearchResult[]>([]);
  const [searchTruncated, setSearchTruncated] = useState(false);
  const [executionOutput, setExecutionOutput] = useState<ExecutionOutput[]>([]);
  const outputIdRef = useRef(1);
  const [previewRevision, setPreviewRevision] = useState(0);

  // Dialog states
  const [newFileOpen, setNewFileOpen] = useState(false);
  const [newFileName, setNewFileName] = useState('');
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newProjectOpen, setNewProjectOpen] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [renameTarget, setRenameTarget] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [moveMode, setMoveMode] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [closeConfirmFile, setCloseConfirmFile] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importProjectName, setImportProjectName] = useState('');
  const [gitHubOpen, setGitHubOpen] = useState(false);
  const [capabilityMessage, setCapabilityMessage] = useState<string | null>(null);
  const zipInputRef = useRef<HTMLInputElement | null>(null);

  const loadSnapshot = useCallback(
    (nameOverride?: string) => {
      try {
        if (nameOverride) {
          store.openProject(nameOverride);
        }
        store.initialize();
        const snap = store.readWorkspaceSnapshot();
        setProjectName(snap.projectName);
        setProjects(snap.projectNames);
        setFiles(snap.files);
        setDirectories(snap.directories);
        setTabs(snap.openTabs);
        setActiveFile(snap.activeFile);
        const nextContents: Record<string, string> = {};
        const nextDirty: string[] = [];
        if (snap.activeFile) {
          const rec = store.readRecovery(snap.activeFile);
          nextContents[snap.activeFile] = rec ?? snap.activeContents ?? '';
          if (rec !== null) nextDirty.push(snap.activeFile);
        }
        setContents(nextContents);
        setDirtyFiles(nextDirty);
        setExecutionOutput([]);
        setErrorMessage(null);
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Could not open the local project.');
      } finally {
        setIsLoading(false);
      }
    },
    [store],
  );

  useEffect(() => {
    loadSnapshot();
  }, [loadSnapshot, projectRefreshKey]);

  useEffect(() => {
    onUnsavedStateChanged(dirtyFiles.length > 0);
  }, [dirtyFiles, onUnsavedStateChanged]);

  // Debounced recovery snapshot (600ms)
  useEffect(() => {
    if (isLoading || dirtyFiles.length === 0) return;
    const timer = window.setTimeout(() => {
      for (const name of dirtyFiles) {
        const val = contents[name];
        if (val !== undefined) {
          try {
            store.saveRecovery(name, val);
          } catch {
            // ignore
          }
        }
      }
    }, 600);
    return () => window.clearTimeout(timer);
  }, [documentRevision, dirtyFiles, contents, isLoading, store]);

  // Debounced auto-save (1800ms)
  useEffect(() => {
    if (isLoading || dirtyFiles.length === 0) return;
    const timer = window.setTimeout(() => {
      const savedNames: string[] = [];
      for (const name of dirtyFiles) {
        const val = contents[name];
        if (val === undefined) continue;
        try {
          store.saveFile(name, val);
          store.clearRecovery(name);
          savedNames.push(name);
        } catch (err) {
          setErrorMessage(err instanceof Error ? err.message : `Could not auto-save ${name}.`);
        }
      }
      if (savedNames.length > 0) {
        setDirtyFiles((prev) => prev.filter((f) => !savedNames.includes(f)));
      }
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [documentRevision, dirtyFiles, contents, isLoading, store]);

  // Cross-file search debounce
  useEffect(() => {
    if (isLoading || !searchText.trim()) {
      setSearchResults([]);
      setSearchTruncated(false);
      return;
    }
    const timer = window.setTimeout(() => {
      const snap = store.searchFiles(searchText);
      setSearchResults(snap.results);
      setSearchTruncated(snap.truncated);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchText, projectName, isLoading, store]);

  const refreshTree = () => {
    setFiles(store.listFiles());
    setDirectories(store.listDirectories());
    setProjects(store.projectNames());
  };

  const openFile = (name: string) => {
    try {
      if (contents[name] === undefined) {
        const rec = store.readRecovery(name);
        const val = rec ?? store.readFile(name);
        setContents((prev) => ({ ...prev, [name]: val }));
        if (rec !== null) {
          setDirtyFiles((prev) => (prev.includes(name) ? prev : [...prev, name]));
        }
      }
      const nextTabs = tabs.includes(name) ? tabs : [...tabs, name];
      setTabs(nextTabs);
      setActiveFile(name);
      store.saveTabs(nextTabs);
      store.saveActiveFile(name);
      setErrorMessage(null);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not open the selected file.');
    }
  };

  const saveFile = (name: string): boolean => {
    const val = contents[name];
    if (val === undefined) return false;
    try {
      store.saveFile(name, val);
      store.clearRecovery(name);
      setDirtyFiles((prev) => prev.filter((f) => f !== name));
      setErrorMessage(null);
      return true;
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not save the file.');
      return false;
    }
  };

  const saveActiveFile = () => {
    if (activeFile) saveFile(activeFile);
  };

  const closeFile = (name: string, discard = false) => {
    if (dirtyFiles.includes(name) && !discard) {
      setCloseConfirmFile(name);
      return;
    }
    if (discard) {
      store.clearRecovery(name);
    }
    const nextTabs = tabs.filter((t) => t !== name);
    setTabs(nextTabs);
    setDirtyFiles((prev) => prev.filter((f) => f !== name));
    setContents((prev) => {
      const next = { ...prev };
      delete next[name];
      return next;
    });
    if (activeFile === name) {
      const nextActive = nextTabs[nextTabs.length - 1] ?? null;
      setActiveFile(nextActive);
      store.saveActiveFile(nextActive);
      if (nextActive) openFile(nextActive);
    }
    store.saveTabs(nextTabs);
  };

  const handleRunPreview = () => {
    // Save all dirty files before preview
    for (const name of [...dirtyFiles]) {
      saveFile(name);
    }
    const entry = pickPreviewEntryPoint(files, activeFile);
    if (!entry) {
      setCapabilityMessage(
        'No HTML file is available to preview. Create an HTML file first or create a Web Project.',
      );
      return;
    }
    setRightView('Preview');
    store.saveSelection('right_view', 'Preview');
    setRightExpanded(true);
    store.savePanel('right_expanded', true);
    setBottomView('Terminal');
    store.saveSelection('bottom_view', 'Terminal');
    setBottomExpanded(true);
    store.savePanel('bottom_expanded', true);
    setPreviewRevision((v) => v + 1);
  };

  const appendConsoleOutput = useCallback((text: string, isError: boolean) => {
    setExecutionOutput((prev) => {
      const next = [
        ...prev,
        { id: outputIdRef.current++, text, isError, timestamp: Date.now() },
      ];
      return next.length > MAX_EXECUTION_OUTPUT_LINES
        ? next.slice(next.length - MAX_EXECUTION_OUTPUT_LINES)
        : next;
    });
  }, []);

  const handleExportZip = async () => {
    if (dirtyFiles.length > 0) {
      setErrorMessage('Save edited files before exporting.');
      return;
    }
    try {
      const blob = await store.exportProjectZip();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${projectName}.zip`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not export project.');
    }
  };

  const startResize = (
    axis: 'left' | 'right' | 'bottom',
    e: React.MouseEvent,
  ) => {
    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    const initialLeft = leftWidth;
    const initialRight = rightWidth;
    const initialBottom = bottomHeight;

    const onMove = (moveEvent: MouseEvent) => {
      if (axis === 'left') {
        const next = Math.min(420, Math.max(160, initialLeft + (moveEvent.clientX - startX)));
        setLeftWidth(next);
        store.savePanelSize('left_width', next);
      } else if (axis === 'right') {
        const next = Math.min(520, Math.max(200, initialRight - (moveEvent.clientX - startX)));
        setRightWidth(next);
        store.savePanelSize('right_width', next);
      } else {
        const next = Math.min(360, Math.max(96, initialBottom - (moveEvent.clientY - startY)));
        setBottomHeight(next);
        store.savePanelSize('bottom_height', next);
      }
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const isActiveDirty = activeFile ? dirtyFiles.includes(activeFile) : false;
  const previewEntry = useMemo(
    () => pickPreviewEntryPoint(files, activeFile),
    [files, activeFile],
  );

  const visibleDirectories = directories.filter((path) => {
    const parts = path.split('/');
    for (let i = 1; i < parts.length; i++) {
      if (collapsedDirs.has(parts.slice(0, i).join('/'))) return false;
    }
    return true;
  });

  const visibleFiles = files.filter((path) => {
    const parts = path.split('/');
    for (let i = 1; i < parts.length; i++) {
      if (collapsedDirs.has(parts.slice(0, i).join('/'))) return false;
    }
    return true;
  });

  const railItems: ReadonlyArray<{ id: LeftView; label: string; icon: React.ReactNode }> = [
    { id: 'Explorer', label: 'Explorer', icon: <FileText className="h-4 w-4" /> },
    { id: 'Search', label: 'Search', icon: <Search className="h-4 w-4" /> },
    { id: 'Source', label: 'Source', icon: <GitBranch className="h-4 w-4" /> },
    { id: 'Extensions', label: 'Extensions', icon: <Puzzle className="h-4 w-4" /> },
    { id: 'Projects', label: 'Projects', icon: <Layers className="h-4 w-4" /> },
  ];

  return (
    <div className="flex h-full flex-col bg-[var(--studio-bg)] text-[var(--studio-text)]">
      {/* Top Bar */}
      <header className="flex h-12 shrink-0 items-center gap-2 overflow-x-auto border-b border-[var(--studio-outline)] bg-[var(--studio-surface)] px-3">
        <StudioNavigationMenu currentRoute="home" onNavigate={onNavigateRoute} />
        <button
          type="button"
          onClick={() => {
            const next = !leftExpanded;
            setLeftExpanded(next);
            store.savePanel('left_expanded', next);
          }}
          className="rounded-md p-1.5 text-[var(--studio-text-muted)] hover:bg-[var(--studio-surface-variant)] hover:text-[var(--studio-text)] shrink-0"
          title="Toggle explorer panel"
        >
          <PanelLeft className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-1.5 whitespace-nowrap shrink-0">
          <span className="text-sm font-bold tracking-tight">M-B CodeSpace Studio</span>
          <span className="text-[var(--studio-text-muted)]">/</span>
          <span className="max-w-[160px] truncate text-xs text-[var(--studio-text-muted)]">
            {formatProjectName(projectName)}
          </span>
        </div>

        <div className="ml-auto flex items-center gap-1.5 shrink-0">
          <span className="px-2 text-[11px] text-[var(--studio-text-muted)] whitespace-nowrap">
            {activeFile === null ? 'No file' : isActiveDirty ? 'Unsaved' : 'Saved'}
          </span>
          <button
            type="button"
            disabled={!activeFile || !isActiveDirty}
            onClick={saveActiveFile}
            className="inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium text-[var(--studio-primary)] hover:bg-[var(--studio-surface-variant)] disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Save className="h-3.5 w-3.5" />
            Save
          </button>
          <button
            type="button"
            onClick={handleRunPreview}
            className="inline-flex items-center gap-1.5 rounded-md bg-[var(--studio-primary)] px-3 py-1.5 text-xs font-semibold text-[var(--studio-on-primary)] transition-opacity hover:opacity-90 whitespace-nowrap shrink-0"
          >
            <Play className="h-3.5 w-3.5" />
            Run
          </button>
          <button
            type="button"
            onClick={() => setGitHubOpen(true)}
            className="inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium text-[var(--studio-text)] hover:bg-[var(--studio-surface-variant)] whitespace-nowrap shrink-0"
          >
            <GitBranch className="h-3.5 w-3.5" />
            GitHub
          </button>
          <button
            type="button"
            onClick={() => onNavigateRoute('extensions')}
            className="inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium text-[var(--studio-text)] hover:bg-[var(--studio-surface-variant)] whitespace-nowrap shrink-0"
          >
            Extensions
          </button>
          <button
            type="button"
            onClick={() => {
              const next = !rightExpanded;
              setRightExpanded(next);
              store.savePanel('right_expanded', next);
            }}
            className={`rounded-md p-1.5 shrink-0 ${
              rightExpanded
                ? 'bg-[var(--studio-surface-variant)] text-[var(--studio-text)]'
                : 'text-[var(--studio-text-muted)] hover:bg-[var(--studio-surface-variant)]'
            }`}
            title="Toggle right tools panel"
          >
            <PanelRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              const next = !bottomExpanded;
              setBottomExpanded(next);
              store.savePanel('bottom_expanded', next);
            }}
            className={`rounded-md p-1.5 shrink-0 ${
              bottomExpanded
                ? 'bg-[var(--studio-surface-variant)] text-[var(--studio-text)]'
                : 'text-[var(--studio-text-muted)] hover:bg-[var(--studio-surface-variant)]'
            }`}
            title="Toggle terminal panel"
          >
            <PanelBottom className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onNavigateRoute('settings')}
            className="rounded-md p-1.5 text-[var(--studio-text-muted)] hover:bg-[var(--studio-surface-variant)] hover:text-[var(--studio-text)] shrink-0"
            title="Settings"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main horizontal split */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left Activity Rail */}
        <aside className="flex w-12 shrink-0 flex-col items-center gap-1 border-r border-[var(--studio-outline)] bg-[var(--studio-surface-variant)] py-2">
          {railItems.map((item) => {
            const active = leftView === item.id && leftExpanded;
            return (
              <button
                key={item.id}
                type="button"
                title={item.label}
                aria-label={`${item.label} panel`}
                onClick={() => {
                  if (leftView === item.id && leftExpanded) {
                    setLeftExpanded(false);
                    store.savePanel('left_expanded', false);
                  } else {
                    setLeftView(item.id);
                    store.saveSelection('left_view', item.id);
                    setLeftExpanded(true);
                    store.savePanel('left_expanded', true);
                  }
                }}
                className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors ${
                  active
                    ? 'bg-[var(--studio-primary-container)] text-[var(--studio-on-primary-container)]'
                    : 'text-[var(--studio-text-muted)] hover:bg-[var(--studio-surface)] hover:text-[var(--studio-text)]'
                }`}
              >
                {item.icon}
              </button>
            );
          })}
        </aside>

        {/* Left Tool Panel */}
        {leftExpanded && (
          <>
            <aside
              style={{ width: leftWidth }}
              className="flex shrink-0 flex-col overflow-y-auto bg-[var(--studio-surface)] p-3 text-xs"
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="font-semibold tracking-tight">{leftView}</span>
                {leftView === 'Explorer' && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setNewFileName('');
                        setNewFileOpen(true);
                      }}
                      title="New file"
                      className="rounded p-1 text-[var(--studio-primary)] hover:bg-[var(--studio-surface-variant)]"
                    >
                      <FilePlus className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNewFolderName('');
                        setNewFolderOpen(true);
                      }}
                      title="New folder"
                      className="rounded p-1 text-[var(--studio-primary)] hover:bg-[var(--studio-surface-variant)]"
                    >
                      <FolderPlus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
                {leftView === 'Projects' && (
                  <button
                    type="button"
                    onClick={() => {
                      setNewProjectName('');
                      setNewProjectOpen(true);
                    }}
                    className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-[var(--studio-primary)] hover:bg-[var(--studio-surface-variant)]"
                  >
                    <Plus className="h-3 w-3" />
                    New
                  </button>
                )}
              </div>

              {leftView === 'Explorer' && (
                <div className="flex flex-col gap-0.5">
                  <div className="mb-1 text-[11px] font-medium text-[var(--studio-text-muted)]">
                    {formatProjectName(projectName)}
                  </div>
                  {visibleDirectories.map((dir) => {
                    const depth = dir.split('/').length - 1;
                    const collapsed = collapsedDirs.has(dir);
                    return (
                      <div
                        key={dir}
                        className="group flex items-center gap-1 rounded px-1.5 py-1 hover:bg-[var(--studio-surface-variant)]"
                        style={{ paddingLeft: `${6 + depth * 12}px` }}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setCollapsedDirs((prev) => {
                              const next = new Set(prev);
                              if (next.has(dir)) next.delete(dir);
                              else next.add(dir);
                              return next;
                            })
                          }
                          className="flex min-w-0 flex-1 items-center gap-1 text-left text-[var(--studio-text-muted)]"
                        >
                          {collapsed ? (
                            <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                          )}
                          <Folder className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{dir.split('/').pop()}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(dir)}
                          title="Delete folder"
                          className="hidden rounded p-0.5 text-[var(--studio-text-muted)] hover:text-[var(--studio-error)] group-hover:block"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    );
                  })}
                  {visibleFiles.map((path) => {
                    const depth = path.split('/').length - 1;
                    const isActive = path === activeFile;
                    const isDirty = dirtyFiles.includes(path);
                    return (
                      <div
                        key={path}
                        className={`group flex items-center gap-1 rounded px-1.5 py-1 transition-colors ${
                          isActive
                            ? 'bg-[var(--studio-primary-container)] text-[var(--studio-on-primary-container)]'
                            : 'hover:bg-[var(--studio-surface-variant)]'
                        }`}
                        style={{ paddingLeft: `${10 + depth * 12}px` }}
                      >
                        <button
                          type="button"
                          onClick={() => openFile(path)}
                          className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                        >
                          <FileText className="h-3.5 w-3.5 shrink-0 opacity-75" />
                          <span className="truncate">{path.split('/').pop()}</span>
                          {isDirty && (
                            <span
                              className="ml-auto text-[10px] text-[var(--studio-tertiary)]"
                              title="Unsaved changes"
                            >
                              ●
                            </span>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMoveMode(false);
                            setRenameValue(path.split('/').pop() ?? path);
                            setRenameTarget(path);
                          }}
                          className="hidden rounded px-1 text-[10px] opacity-70 hover:opacity-100 group-hover:block"
                        >
                          Rename
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(path)}
                          title="Delete file"
                          className="hidden rounded p-0.5 opacity-70 hover:text-[var(--studio-error)] hover:opacity-100 group-hover:block"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    );
                  })}
                  {files.length === 0 && directories.length === 0 && (
                    <div className="py-4 text-center text-[var(--studio-text-muted)]">
                      Empty project. Create a file to begin.
                    </div>
                  )}
                </div>
              )}

              {leftView === 'Search' && (
                <div className="flex flex-col gap-2">
                  <input
                    type="search"
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    placeholder="Search project contents"
                    className="rounded-md border border-[var(--studio-outline)] bg-[var(--studio-bg)] px-2.5 py-1.5 text-xs focus:border-[var(--studio-primary)] focus:outline-none"
                  />
                  {searchResults.map((res, idx) => (
                    <button
                      key={`${res.path}:${res.lineNumber}:${idx}`}
                      type="button"
                      onClick={() => openFile(res.path)}
                      className="rounded-md p-2 text-left hover:bg-[var(--studio-surface-variant)]"
                    >
                      <div className="truncate font-mono text-[11px] font-medium text-[var(--studio-primary)]">
                        {res.path}:{res.lineNumber}
                      </div>
                      <div className="mt-0.5 truncate font-mono text-[11px] text-[var(--studio-text-muted)]">
                        {res.linePreview}
                      </div>
                    </button>
                  ))}
                  {searchText.trim() && searchResults.length === 0 && (
                    <div className="text-[var(--studio-text-muted)]">
                      No matching project content.
                    </div>
                  )}
                  {searchTruncated && (
                    <div className="text-[11px] text-[var(--studio-text-muted)]">
                      Search was limited to 16 MiB, 1 MiB per file, or 100 results.
                    </div>
                  )}
                </div>
              )}

              {leftView === 'Projects' && (
                <div className="flex flex-col gap-2">
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        if (dirtyFiles.length > 0) {
                          setErrorMessage('Save edited files before importing a project.');
                          return;
                        }
                        setImportProjectName('');
                        setImportOpen(true);
                      }}
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-md border border-[var(--studio-outline)] px-2 py-1.5 text-[11px] font-medium hover:bg-[var(--studio-surface-variant)]"
                    >
                      <Upload className="h-3 w-3" />
                      Import
                    </button>
                    <button
                      type="button"
                      onClick={handleExportZip}
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-md border border-[var(--studio-outline)] px-2 py-1.5 text-[11px] font-medium hover:bg-[var(--studio-surface-variant)]"
                    >
                      <Download className="h-3 w-3" />
                      Export
                    </button>
                  </div>
                  <div className="flex flex-col gap-1">
                    {projects.map((name) => {
                      const active = name === projectName;
                      return (
                        <button
                          key={name}
                          type="button"
                          onClick={() => {
                            if (dirtyFiles.length > 0) {
                              setErrorMessage('Save or close unsaved files before switching projects.');
                              return;
                            }
                            loadSnapshot(name);
                          }}
                          className={`rounded-md px-2.5 py-2 text-left transition-colors ${
                            active
                              ? 'bg-[var(--studio-primary-container)] font-semibold text-[var(--studio-on-primary-container)]'
                              : 'hover:bg-[var(--studio-surface-variant)]'
                          }`}
                        >
                          {formatProjectName(name)}
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateRoute('new-project')}
                    className="mt-1 text-left text-[var(--studio-primary)] hover:underline"
                  >
                    Open New Project wizard
                  </button>
                </div>
              )}

              {leftView === 'Source' && (
                <div className="flex flex-col gap-2 text-[var(--studio-text-muted)]">
                  <p>
                    Use GitHub and Git to initialize local repositories, commit changes, manage branches, or connect a GitHub repository.
                  </p>
                  <button
                    type="button"
                    onClick={() => setGitHubOpen(true)}
                    className="self-start rounded-md bg-[var(--studio-surface-variant)] px-3 py-1.5 font-medium text-[var(--studio-primary)]"
                  >
                    Open GitHub and Git
                  </button>
                </div>
              )}

              {leftView === 'Extensions' && (
                <div className="flex flex-col gap-2 text-[var(--studio-text-muted)]">
                  <p>
                    Manage inert extension packages, marketplaces, SHA-256 verification, and recorded permissions.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigateRoute('extensions')}
                    className="self-start rounded-md bg-[var(--studio-surface-variant)] px-3 py-1.5 font-medium text-[var(--studio-primary)]"
                  >
                    Open Extensions
                  </button>
                </div>
              )}
            </aside>

            {/* Left resize handle */}
            <div
              onMouseDown={(e) => startResize('left', e)}
              className="w-1 shrink-0 cursor-col-resize bg-[var(--studio-outline)]/60 transition-colors hover:bg-[var(--studio-primary)]"
            />
          </>
        )}

        {/* Center Editor Column */}
        <section className="flex min-w-0 flex-1 flex-col overflow-hidden bg-[var(--studio-bg)]">
          {activeFile !== null && (
            <>
              {/* Tab strip */}
              <div className="flex h-9 shrink-0 items-center overflow-x-auto border-b border-[var(--studio-outline)] bg-[var(--studio-surface-variant)]">
                {tabs.map((tab) => {
                  const active = tab === activeFile;
                  const dirty = dirtyFiles.includes(tab);
                  return (
                    <div
                      key={tab}
                      className={`flex h-full shrink-0 items-center gap-2 border-r border-[var(--studio-outline)]/60 px-3 text-xs transition-colors ${
                        active
                          ? 'bg-[var(--editor-bg)] font-medium text-[var(--studio-text)]'
                          : 'text-[var(--studio-text-muted)] hover:bg-[var(--studio-surface)]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => openFile(tab)}
                        className="flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <span>{tab}</span>
                        {dirty && (
                          <span className="text-[10px] text-[var(--studio-tertiary)]">●</span>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => closeFile(tab)}
                        aria-label={`Close ${tab}`}
                        className="rounded p-0.5 opacity-60 hover:bg-[var(--studio-surface-variant)] hover:opacity-100"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
              {/* Breadcrumb */}
              <div className="flex h-7 shrink-0 items-center gap-1.5 border-b border-[var(--studio-outline)]/50 bg-[var(--editor-bg)] px-3 text-[11px] text-[var(--studio-text-muted)]">
                <span>{formatProjectName(projectName)}</span>
                <span>›</span>
                <span className="font-mono text-[var(--studio-text)]">{activeFile}</span>
              </div>
            </>
          )}

          {isLoading ? (
            <div className="flex flex-1 items-center justify-center text-sm text-[var(--studio-text-muted)]">
              Opening project…
            </div>
          ) : activeFile !== null ? (
            <CodeEditor
              fileName={activeFile}
              value={contents[activeFile] ?? ''}
              onChange={(val) => {
                setContents((prev) => ({ ...prev, [activeFile]: val }));
                setDirtyFiles((prev) =>
                  prev.includes(activeFile) ? prev : [...prev, activeFile],
                );
                setDocumentRevision((v) => v + 1);
              }}
              onSave={saveActiveFile}
              onNewFile={() => {
                setNewFileName('');
                setNewFileOpen(true);
              }}
              onClose={() => closeFile(activeFile)}
            />
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center text-sm text-[var(--studio-text-muted)]">
              <p>No file is open. Choose a file from the explorer or create one.</p>
              <button
                type="button"
                onClick={() => {
                  setNewFileName('');
                  setNewFileOpen(true);
                }}
                className="rounded-md bg-[var(--studio-primary)] px-4 py-2 text-xs font-semibold text-[var(--studio-on-primary)]"
              >
                Create file
              </button>
            </div>
          )}

          {errorMessage && (
            <div className="flex items-center justify-between bg-[var(--studio-error-container)] px-3 py-1.5 text-xs text-[var(--studio-on-error-container)]">
              <span>{errorMessage}</span>
              <button
                type="button"
                onClick={() => setErrorMessage(null)}
                className="ml-2 font-medium hover:underline"
              >
                Dismiss
              </button>
            </div>
          )}
        </section>

        {/* Right Tool Panel */}
        {rightExpanded && (
          <>
            <div
              onMouseDown={(e) => startResize('right', e)}
              className="w-1 shrink-0 cursor-col-resize bg-[var(--studio-outline)]/60 transition-colors hover:bg-[var(--studio-primary)]"
            />
            <aside
              style={{ width: rightWidth }}
              className="flex shrink-0 flex-col overflow-hidden bg-[var(--studio-surface)]"
            >
              <div className="flex items-center gap-1 border-b border-[var(--studio-outline)] px-2 py-1.5 text-xs">
                {(['Preview', 'AI', 'Info'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => {
                      setRightView(tab);
                      store.saveSelection('right_view', tab);
                    }}
                    className={`rounded-md px-2.5 py-1 font-medium transition-colors whitespace-nowrap ${
                      rightView === tab
                        ? 'bg-[var(--studio-primary-container)] text-[var(--studio-on-primary-container)]'
                        : 'text-[var(--studio-text-muted)] hover:bg-[var(--studio-surface-variant)] hover:text-[var(--studio-text)]'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
              <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-3">
                {rightView === 'Preview' && (
                  <div className="flex min-h-0 flex-1 flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold">Project preview</span>
                      <button
                        type="button"
                        onClick={handleRunPreview}
                        className="text-xs font-medium text-[var(--studio-primary)] hover:underline"
                      >
                        Run / reload
                      </button>
                    </div>
                    <ProjectWebPreview
                      store={store}
                      projectName={projectName}
                      entryPoint={previewEntry}
                      reloadKey={previewRevision}
                      onConsoleOutput={appendConsoleOutput}
                    />
                  </div>
                )}

                {rightView === 'AI' && (
                  <AiAssistantPanel
                    service={aiAssistantService}
                    initialContext={activeFile ? contents[activeFile] ?? '' : ''}
                    currentFileName={activeFile}
                    onApplyResponse={(next) => {
                      if (!activeFile) return;
                      setContents((prev) => ({ ...prev, [activeFile]: next }));
                      setDirtyFiles((prev) =>
                        prev.includes(activeFile) ? prev : [...prev, activeFile],
                      );
                      setDocumentRevision((v) => v + 1);
                    }}
                  />
                )}

                {rightView === 'Info' && (
                  <div className="flex flex-col gap-3 text-xs">
                    <h3 className="text-sm font-semibold">Project information</h3>
                    <div>
                      <div className="text-[11px] text-[var(--studio-text-muted)]">Project</div>
                      <div className="mt-0.5 font-medium">{formatProjectName(projectName)}</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[var(--studio-text-muted)]">Open file</div>
                      <div className="mt-0.5 font-mono">{activeFile ?? 'None'}</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[var(--studio-text-muted)]">Files</div>
                      <div className="mt-0.5 tabular-nums">
                        {files.length} file{files.length === 1 ? '' : 's'} stored in browser storage
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[var(--studio-text-muted)]">Runtime</div>
                      <div className="mt-0.5">Sandboxed iframe preview (HTML/CSS/JS only)</div>
                    </div>
                  </div>
                )}
              </div>
            </aside>
          </>
        )}
      </div>

      {/* Bottom Terminal / Output Panel */}
      {bottomExpanded && (
        <>
          <div
            onMouseDown={(e) => startResize('bottom', e)}
            className="h-1 shrink-0 cursor-row-resize bg-[var(--studio-outline)]/60 transition-colors hover:bg-[var(--studio-primary)]"
          />
          <section
            style={{ height: bottomHeight }}
            className="flex shrink-0 flex-col overflow-hidden bg-[var(--studio-surface)]"
          >
            <div className="flex h-9 shrink-0 items-center gap-1 border-b border-[var(--studio-outline)] px-2 text-xs">
              {(['Terminal', 'Problems', 'Output', 'Debug Console'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    setBottomView(tab);
                    store.saveSelection('bottom_view', tab);
                  }}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors whitespace-nowrap ${
                    bottomView === tab
                      ? 'bg-[var(--studio-primary-container)] text-[var(--studio-on-primary-container)]'
                      : 'text-[var(--studio-text-muted)] hover:bg-[var(--studio-surface-variant)] hover:text-[var(--studio-text)]'
                  }`}
                >
                  {tab}
                </button>
              ))}
              <div className="ml-auto flex items-center gap-2">
                {bottomView === 'Terminal' && (
                  <button
                    type="button"
                    onClick={() => setExecutionOutput([])}
                    className="text-[var(--studio-text-muted)] hover:text-[var(--studio-text)] whitespace-nowrap"
                  >
                    Clear output
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setBottomExpanded(false);
                    store.savePanel('bottom_expanded', false);
                  }}
                  className="text-[var(--studio-text-muted)] hover:text-[var(--studio-text)] whitespace-nowrap"
                >
                  Hide
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-3 font-mono text-xs">
              {bottomView === 'Terminal' ? (
                <div className="flex flex-col gap-1">
                  <div className="text-[var(--studio-text-muted)]">
                    JavaScript console for the sandboxed web preview. OS shell commands and Node.js are unavailable; no commands are simulated.
                  </div>
                  {executionOutput.map((line) => (
                    <div
                      key={line.id}
                      className={
                        line.isError
                          ? 'text-[var(--studio-error)]'
                          : 'text-[var(--studio-text)]'
                      }
                    >
                      {line.text}
                    </div>
                  ))}
                </div>
              ) : bottomView === 'Problems' ? (
                <div className="text-[var(--studio-text-muted)]">
                  No diagnostics provider is connected.
                </div>
              ) : bottomView === 'Output' ? (
                <div className="text-[var(--studio-text-muted)]">
                  No output provider is connected.
                </div>
              ) : (
                <div className="text-[var(--studio-text-muted)]">
                  A debug runtime is not configured.
                </div>
              )}
            </div>
          </section>
        </>
      )}

      {/* Hidden ZIP file input */}
      <input
        ref={zipInputRef}
        type="file"
        accept=".zip,application/zip"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file || !importProjectName.trim()) return;
          try {
            const buffer = await file.arrayBuffer();
            await store.importProjectFromZip(importProjectName.trim(), buffer);
            setImportOpen(false);
            loadSnapshot(importProjectName.trim());
          } catch (err) {
            setErrorMessage(err instanceof Error ? err.message : 'Could not import ZIP archive.');
          }
        }}
      />

      {/* Dialogs */}
      <Dialog
        open={newFileOpen}
        title="Create project file"
        onClose={() => setNewFileOpen(false)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setNewFileOpen(false)}
              className="rounded-md px-3 py-1.5 text-xs text-[var(--studio-text-muted)] hover:bg-[var(--studio-surface-variant)]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                try {
                  const target = newFileName.trim();
                  store.createFile(target);
                  refreshTree();
                  setNewFileOpen(false);
                  openFile(target);
                } catch (err) {
                  setErrorMessage(err instanceof Error ? err.message : 'Could not create file.');
                }
              }}
              className="rounded-md bg-[var(--studio-primary)] px-3.5 py-1.5 text-xs font-semibold text-[var(--studio-on-primary)]"
            >
              Create
            </button>
          </>
        }
      >
        <input
          type="text"
          value={newFileName}
          onChange={(e) => setNewFileName(e.target.value)}
          placeholder="e.g. index.html or src/app.js"
          className="w-full rounded-md border border-[var(--studio-outline)] bg-[var(--studio-bg)] px-3 py-2 text-sm focus:border-[var(--studio-primary)] focus:outline-none"
          autoFocus
        />
      </Dialog>

      <Dialog
        open={newFolderOpen}
        title="Create project folder"
        onClose={() => setNewFolderOpen(false)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setNewFolderOpen(false)}
              className="rounded-md px-3 py-1.5 text-xs text-[var(--studio-text-muted)] hover:bg-[var(--studio-surface-variant)]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                try {
                  store.createFolder(newFolderName.trim());
                  refreshTree();
                  setNewFolderOpen(false);
                } catch (err) {
                  setErrorMessage(err instanceof Error ? err.message : 'Could not create folder.');
                }
              }}
              className="rounded-md bg-[var(--studio-primary)] px-3.5 py-1.5 text-xs font-semibold text-[var(--studio-on-primary)]"
            >
              Create
            </button>
          </>
        }
      >
        <input
          type="text"
          value={newFolderName}
          onChange={(e) => setNewFolderName(e.target.value)}
          placeholder="e.g. src/components"
          className="w-full rounded-md border border-[var(--studio-outline)] bg-[var(--studio-bg)] px-3 py-2 text-sm focus:border-[var(--studio-primary)] focus:outline-none"
          autoFocus
        />
      </Dialog>

      <Dialog
        open={newProjectOpen}
        title="Create project"
        onClose={() => setNewProjectOpen(false)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setNewProjectOpen(false)}
              className="rounded-md px-3 py-1.5 text-xs text-[var(--studio-text-muted)] hover:bg-[var(--studio-surface-variant)]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                try {
                  const target = newProjectName.trim();
                  store.createProject(target);
                  setNewProjectOpen(false);
                  loadSnapshot(target);
                } catch (err) {
                  setErrorMessage(err instanceof Error ? err.message : 'Could not create project.');
                }
              }}
              className="rounded-md bg-[var(--studio-primary)] px-3.5 py-1.5 text-xs font-semibold text-[var(--studio-on-primary)]"
            >
              Create
            </button>
          </>
        }
      >
        <input
          type="text"
          value={newProjectName}
          onChange={(e) => setNewProjectName(e.target.value)}
          placeholder="Project name"
          className="w-full rounded-md border border-[var(--studio-outline)] bg-[var(--studio-bg)] px-3 py-2 text-sm focus:border-[var(--studio-primary)] focus:outline-none"
          autoFocus
        />
      </Dialog>

      <Dialog
        open={Boolean(renameTarget)}
        title={moveMode ? 'Move project item' : 'Rename project item'}
        onClose={() => setRenameTarget(null)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setRenameTarget(null)}
              className="rounded-md px-3 py-1.5 text-xs text-[var(--studio-text-muted)] hover:bg-[var(--studio-surface-variant)]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                if (!renameTarget) return;
                const parent = renameTarget.includes('/')
                  ? `${renameTarget.slice(0, renameTarget.lastIndexOf('/'))}/`
                  : '';
                const nextPath = moveMode ? renameValue.trim() : `${parent}${renameValue.trim()}`;
                try {
                  store.movePath(renameTarget, nextPath);
                  setTabs((prev) => prev.map((t) => (t === renameTarget ? nextPath : t)));
                  if (activeFile === renameTarget) {
                    setActiveFile(nextPath);
                    store.saveActiveFile(nextPath);
                  }
                  setContents((prev) => {
                    const copy = { ...prev };
                    if (renameTarget in copy) {
                      copy[nextPath] = copy[renameTarget];
                      delete copy[renameTarget];
                    }
                    return copy;
                  });
                  refreshTree();
                  setRenameTarget(null);
                } catch (err) {
                  setErrorMessage(err instanceof Error ? err.message : 'Could not rename item.');
                }
              }}
              className="rounded-md bg-[var(--studio-primary)] px-3.5 py-1.5 text-xs font-semibold text-[var(--studio-on-primary)]"
            >
              Rename
            </button>
          </>
        }
      >
        <div className="flex flex-col gap-2">
          <div className="font-mono text-xs text-[var(--studio-text-muted)]">{renameTarget}</div>
          <input
            type="text"
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            className="w-full rounded-md border border-[var(--studio-outline)] bg-[var(--studio-bg)] px-3 py-2 text-sm focus:border-[var(--studio-primary)] focus:outline-none"
            autoFocus
          />
        </div>
      </Dialog>

      <Dialog
        open={Boolean(deleteTarget)}
        title="Delete project item?"
        onClose={() => setDeleteTarget(null)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="rounded-md px-3 py-1.5 text-xs text-[var(--studio-text-muted)] hover:bg-[var(--studio-surface-variant)]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                if (!deleteTarget) return;
                try {
                  const prefix = `${deleteTarget}/`;
                  store.deletePath(deleteTarget);
                  const removed = tabs.filter((t) => t === deleteTarget || t.startsWith(prefix));
                  const remainingTabs = tabs.filter((t) => !removed.includes(t));
                  setTabs(remainingTabs);
                  store.saveTabs(remainingTabs);
                  setDirtyFiles((prev) => prev.filter((f) => !removed.includes(f)));
                  if (activeFile && removed.includes(activeFile)) {
                    const nextActive = remainingTabs[remainingTabs.length - 1] ?? null;
                    setActiveFile(nextActive);
                    store.saveActiveFile(nextActive);
                  }
                  refreshTree();
                  setDeleteTarget(null);
                } catch (err) {
                  setErrorMessage(err instanceof Error ? err.message : 'Could not delete item.');
                }
              }}
              className="rounded-md bg-[var(--studio-error)] px-3.5 py-1.5 text-xs font-semibold text-white"
            >
              Delete
            </button>
          </>
        }
      >
        <p className="text-sm text-[var(--studio-text-muted)]">
          Permanently delete <span className="font-mono text-[var(--studio-text)]">{deleteTarget}</span>
          {deleteTarget && directories.includes(deleteTarget) ? ' and all of its contents' : ''}? This cannot be undone.
        </p>
      </Dialog>

      <Dialog
        open={Boolean(closeConfirmFile)}
        title="Unsaved changes"
        onClose={() => setCloseConfirmFile(null)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setCloseConfirmFile(null)}
              className="rounded-md px-3 py-1.5 text-xs text-[var(--studio-text-muted)] hover:bg-[var(--studio-surface-variant)]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                if (!closeConfirmFile) return;
                const name = closeConfirmFile;
                setCloseConfirmFile(null);
                closeFile(name, true);
              }}
              className="rounded-md px-3 py-1.5 text-xs font-medium text-[var(--studio-error)] hover:bg-[var(--studio-error-container)]"
            >
              Discard
            </button>
            <button
              type="button"
              onClick={() => {
                if (!closeConfirmFile) return;
                const name = closeConfirmFile;
                saveFile(name);
                setCloseConfirmFile(null);
                closeFile(name, true);
              }}
              className="rounded-md bg-[var(--studio-primary)] px-3.5 py-1.5 text-xs font-semibold text-[var(--studio-on-primary)]"
            >
              Save and close
            </button>
          </>
        }
      >
        <p className="text-sm text-[var(--studio-text-muted)]">
          Save changes to <span className="font-mono text-[var(--studio-text)]">{closeConfirmFile}</span> before closing the tab?
        </p>
      </Dialog>

      <Dialog
        open={importOpen}
        title="Import project archive"
        onClose={() => setImportOpen(false)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setImportOpen(false)}
              className="rounded-md px-3 py-1.5 text-xs text-[var(--studio-text-muted)] hover:bg-[var(--studio-surface-variant)]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!importProjectName.trim()}
              onClick={() => zipInputRef.current?.click()}
              className="rounded-md bg-[var(--studio-primary)] px-3.5 py-1.5 text-xs font-semibold text-[var(--studio-on-primary)] disabled:opacity-40"
            >
              Choose archive
            </button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <input
            type="text"
            value={importProjectName}
            onChange={(e) => setImportProjectName(e.target.value)}
            placeholder="New project name"
            className="w-full rounded-md border border-[var(--studio-outline)] bg-[var(--studio-bg)] px-3 py-2 text-sm focus:border-[var(--studio-primary)] focus:outline-none"
            autoFocus
          />
          <p className="text-xs text-[var(--studio-text-muted)]">
            Select a ZIP archive. Imports are size-limited and extracted into browser-local storage.
          </p>
        </div>
      </Dialog>

      <Dialog
        open={Boolean(capabilityMessage)}
        title="Not available"
        onClose={() => setCapabilityMessage(null)}
        footer={
          <button
            type="button"
            onClick={() => setCapabilityMessage(null)}
            className="rounded-md bg-[var(--studio-primary)] px-4 py-1.5 text-xs font-semibold text-[var(--studio-on-primary)]"
          >
            OK
          </button>
        }
      >
        <p className="text-sm text-[var(--studio-text-muted)]">{capabilityMessage}</p>
      </Dialog>

      <GitHubWorkspaceDialog
        open={gitHubOpen}
        integration={gitHubIntegration}
        canSwitchProject={!isLoading && dirtyFiles.length === 0}
        onProjectCloned={(name) => {
          setGitHubOpen(false);
          loadSnapshot(name);
        }}
        onOpenConflictFile={(path) => {
          setGitHubOpen(false);
          openFile(path);
        }}
        onClose={() => setGitHubOpen(false)}
      />
    </div>
  );
}
