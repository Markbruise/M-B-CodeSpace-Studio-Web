import React, { useMemo, useRef, useState } from 'react';
import { GitHubIntegration } from '../core/gitHubAndGit';
import { StudioProjectStore } from '../core/projectStore';
import { PROJECT_LANGUAGES } from '../core/projectTemplates';
import { GitHubWorkspaceDialog } from '../components/GitHubWorkspaceDialog';

interface ProjectCreationScreenProps {
  store: StudioProjectStore;
  gitHubIntegration: GitHubIntegration;
  onBack: () => void;
  onProjectReady: () => void;
  onOpenAiStudio: (prompt: string) => void;
}

export function ProjectCreationScreen({
  store,
  gitHubIntegration,
  onBack,
  onProjectReady,
  onOpenAiStudio,
}: ProjectCreationScreenProps) {
  const [projectName, setProjectName] = useState('');
  const [location, setLocation] = useState('');
  const [archiveUrl, setArchiveUrl] = useState('');
  const [selectedTemplateId, setSelectedTemplateId] = useState('empty');
  const [selectedLanguage, setSelectedLanguage] = useState('Other');
  const [showGitHub, setShowGitHub] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const templates = useMemo(() => store.availableProjectTemplates(), [store]);
  const selectedTemplate = templates.find((t) => t.id === selectedTemplateId);
  const languageMismatch =
    selectedTemplate &&
    selectedTemplate.language !== 'Other' &&
    selectedTemplate.language !== selectedLanguage;

  const handleCreateTemplate = () => {
    const name = projectName.trim();
    if (!name) {
      setErrorMessage('Enter a project name.');
      return;
    }
    setBusy(true);
    setErrorMessage(null);
    try {
      store.createProjectFromTemplate(name, location, selectedTemplateId, selectedLanguage);
      onProjectReady();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not create the project.');
    } finally {
      setBusy(false);
    }
  };

  const handleImportUrl = async () => {
    const name = projectName.trim();
    if (!name) {
      setErrorMessage('Enter a project name before importing.');
      return;
    }
    setBusy(true);
    setErrorMessage(null);
    try {
      await store.importProjectFromUrl(name, location, archiveUrl);
      const target = location.trim()
        ? `${location.trim().replace(/\/+$/, '')}/${name}`
        : name;
      store.openProject(target);
      onProjectReady();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not import archive URL.');
    } finally {
      setBusy(false);
    }
  };

  const handleStartAiBuilder = () => {
    const name = projectName.trim();
    if (!name) {
      setErrorMessage('Enter a project name before starting the AI Project Builder.');
      return;
    }
    setBusy(true);
    setErrorMessage(null);
    try {
      store.createProjectFromTemplate(name, location, 'empty', selectedLanguage);
      setSelectedTemplateId('ai-builder');
      onOpenAiStudio(
        `Build a ${selectedLanguage} project named "${name}". Ask me for missing requirements, then propose a file structure and complete starter code as JSON project files.`,
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not create AI workspace.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 p-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="rounded-md px-2.5 py-1.5 text-xs font-medium text-[var(--studio-primary)] hover:bg-[var(--studio-surface-variant)]"
        >
          Back
        </button>
        <div>
          <h1 className="text-xl font-semibold tracking-tight">New Project</h1>
          <p className="text-xs text-[var(--studio-text-muted)]">
            Create a local project or import an existing one.
          </p>
        </div>
      </div>

      <div className="grid gap-3">
        <label className="grid gap-1 text-xs">
          <span className="font-medium">Project name</span>
          <input
            type="text"
            value={projectName}
            disabled={busy}
            onChange={(e) => setProjectName(e.target.value.slice(0, 100))}
            placeholder="MyProject"
            className="rounded-md border border-[var(--studio-outline)] bg-[var(--studio-surface)] px-3 py-2 text-sm focus:border-[var(--studio-primary)] focus:outline-none"
          />
        </label>

        <label className="grid gap-1 text-xs">
          <span className="font-medium">Location inside Projects (optional)</span>
          <input
            type="text"
            value={location}
            disabled={busy}
            onChange={(e) => setLocation(e.target.value.slice(0, 200))}
            placeholder="e.g. demos/web"
            className="rounded-md border border-[var(--studio-outline)] bg-[var(--studio-surface)] px-3 py-2 text-sm focus:border-[var(--studio-primary)] focus:outline-none"
          />
          <span className="text-[11px] text-[var(--studio-text-muted)]">
            Stored under projects/&lt;location&gt;/&lt;project name&gt;. GitHub clones use the default Projects folder.
          </span>
        </label>

        <label className="grid gap-1 text-xs">
          <span className="font-medium">Programming language</span>
          <select
            value={selectedLanguage}
            disabled={busy}
            onChange={(e) => setSelectedLanguage(e.target.value)}
            className="rounded-md border border-[var(--studio-outline)] bg-[var(--studio-surface)] px-3 py-2 text-sm focus:border-[var(--studio-primary)] focus:outline-none"
          >
            {PROJECT_LANGUAGES.map((lang) => (
              <option key={lang} value={lang}>
                {lang}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold">Choose a template</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          {templates.map((template) => {
            const selected = selectedTemplateId === template.id;
            return (
              <button
                key={template.id}
                type="button"
                disabled={busy}
                onClick={() => {
                  setSelectedTemplateId(template.id);
                  setSelectedLanguage(template.language);
                }}
                className={`rounded-xl border p-3.5 text-left transition-colors ${
                  selected
                    ? 'border-[var(--studio-primary)] bg-[var(--studio-secondary-container)]'
                    : 'border-[var(--studio-outline)] bg-[var(--studio-surface)] hover:bg-[var(--studio-surface-variant)]/50'
                }`}
              >
                <div className="text-sm font-semibold">{template.title}</div>
                <div className="mt-0.5 text-xs text-[var(--studio-text-muted)]">
                  {template.description}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => setShowGitHub(true)}
          className="rounded-xl border border-[var(--studio-outline)] bg-[var(--studio-surface)] p-3.5 text-left hover:bg-[var(--studio-surface-variant)]/50"
        >
          <div className="text-sm font-semibold">Import from GitHub</div>
          <div className="mt-0.5 text-xs text-[var(--studio-text-muted)]">
            Connect GitHub and clone a repository into this workspace.
          </div>
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={() => fileInputRef.current?.click()}
          className="rounded-xl border border-[var(--studio-outline)] bg-[var(--studio-surface)] p-3.5 text-left hover:bg-[var(--studio-surface-variant)]/50"
        >
          <div className="text-sm font-semibold">Import from Device</div>
          <div className="mt-0.5 text-xs text-[var(--studio-text-muted)]">
            Import a ZIP archive from your device.
          </div>
        </button>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".zip,application/zip"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          const name = projectName.trim();
          if (!name) {
            setErrorMessage('Enter a project name before importing.');
            return;
          }
          setBusy(true);
          setErrorMessage(null);
          try {
            const buffer = await file.arrayBuffer();
            await store.importProjectFromZip(name, buffer, location);
            const target = location.trim()
              ? `${location.trim().replace(/\/+$/, '')}/${name}`
              : name;
            store.openProject(target);
            onProjectReady();
          } catch (err) {
            setErrorMessage(err instanceof Error ? err.message : 'Could not import archive.');
          } finally {
            setBusy(false);
          }
        }}
      />

      <div className="grid gap-2 rounded-xl border border-[var(--studio-outline)] bg-[var(--studio-surface)] p-4">
        <div className="text-sm font-semibold">Import from URL</div>
        <div className="flex gap-2">
          <input
            type="url"
            value={archiveUrl}
            disabled={busy}
            onChange={(e) => setArchiveUrl(e.target.value.slice(0, 2000))}
            placeholder="https://example.com/project.zip"
            className="flex-1 rounded-md border border-[var(--studio-outline)] bg-[var(--studio-bg)] px-3 py-1.5 text-xs focus:border-[var(--studio-primary)] focus:outline-none"
          />
          <button
            type="button"
            disabled={busy || !archiveUrl.trim()}
            onClick={handleImportUrl}
            className="rounded-md bg-[var(--studio-surface-variant)] px-3 py-1.5 text-xs font-medium text-[var(--studio-primary)] disabled:opacity-40 whitespace-nowrap"
          >
            Import archive URL
          </button>
        </div>
      </div>

      <button
        type="button"
        disabled={busy}
        onClick={handleStartAiBuilder}
        className={`rounded-xl border p-3.5 text-left transition-colors ${
          selectedTemplateId === 'ai-builder'
            ? 'border-[var(--studio-primary)] bg-[var(--studio-secondary-container)]'
            : 'border-[var(--studio-outline)] bg-[var(--studio-surface)] hover:bg-[var(--studio-surface-variant)]/50'
        }`}
      >
        <div className="text-sm font-semibold">AI Project Builder</div>
        <div className="mt-0.5 text-xs text-[var(--studio-text-muted)]">
          Open AI Studio to plan and generate project content with a configured provider.
        </div>
      </button>

      {errorMessage && (
        <div className="rounded-md bg-[var(--studio-error-container)] p-3 text-xs text-[var(--studio-on-error-container)]">
          {errorMessage}
        </div>
      )}

      {selectedTemplateId !== 'ai-builder' && selectedTemplate && (
        <div className="flex flex-col gap-2">
          {languageMismatch && (
            <p className="text-xs text-[var(--studio-error)]">
              {selectedTemplate.title} uses {selectedTemplate.language}. Select the matching language or choose another template.
            </p>
          )}
          <button
            type="button"
            disabled={busy || !projectName.trim() || Boolean(languageMismatch)}
            onClick={handleCreateTemplate}
            className="w-full rounded-md bg-[var(--studio-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--studio-on-primary)] transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            Create {selectedTemplate.title}
          </button>
        </div>
      )}

      <GitHubWorkspaceDialog
        open={showGitHub}
        integration={gitHubIntegration}
        canSwitchProject={true}
        onProjectCloned={() => onProjectReady()}
        onOpenConflictFile={() =>
          setErrorMessage('Resolve Git conflicts from Source Control after opening the project.')
        }
        onClose={() => setShowGitHub(false)}
      />
    </div>
  );
}
