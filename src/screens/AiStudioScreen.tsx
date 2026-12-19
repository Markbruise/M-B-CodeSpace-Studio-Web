import React, { useEffect, useState } from 'react';
import { AI_MAX_CONTEXT_LENGTH, AiAssistantService } from '../core/aiAssistant';
import { parseAiGeneratedProject } from '../core/aiGeneratedProjectParser';
import { StudioProjectStore } from '../core/projectStore';
import { AiAssistantPanel } from '../components/AiAssistantPanel';
import { Dialog } from '../components/Dialog';

interface AiStudioScreenProps {
  service: AiAssistantService;
  projectStore: StudioProjectStore;
  onBack: () => void;
  initialPrompt?: string;
  onProjectFilesChanged: () => void;
}

export function AiStudioScreen({
  service,
  projectStore,
  onBack,
  initialPrompt = '',
  onProjectFilesChanged,
}: AiStudioScreenProps) {
  const [files, setFiles] = useState<string[]>([]);
  const [selectedFile, setSelectedFile] = useState<string>('');
  const [fileContext, setFileContext] = useState(initialPrompt);
  const [editedContents, setEditedContents] = useState<string | null>(null);
  const [pendingGenerated, setPendingGenerated] = useState<Record<string, string> | null>(null);
  const [generatedFolderName, setGeneratedFolderName] = useState('ai-generated');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  useEffect(() => {
    setFiles(projectStore.listFiles());
  }, [projectStore]);

  const handleLoadContext = () => {
    if (!selectedFile) return;
    setErrorMessage(null);
    try {
      const content = projectStore.readFile(selectedFile);
      if (content.length > AI_MAX_CONTEXT_LENGTH) {
        throw new Error(
          'This file is larger than the AI context limit. Paste only the relevant section.',
        );
      }
      setFileContext(content);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not read the selected file.');
    }
  };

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
          <h1 className="text-xl font-semibold tracking-tight">AI Studio</h1>
          <p className="text-xs text-[var(--studio-text-muted)]">
            Provider configuration, chat, coding tasks, and reviewed file edits
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <select
          value={selectedFile}
          onChange={(e) => {
            setSelectedFile(e.target.value);
            setEditedContents(null);
            setInfoMessage(null);
          }}
          className="rounded-md border border-[var(--studio-outline)] bg-[var(--studio-surface)] px-3 py-1.5 text-xs focus:border-[var(--studio-primary)] focus:outline-none"
        >
          <option value="">Choose project file</option>
          {files.map((path) => (
            <option key={path} value={path}>
              {path}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={!selectedFile}
          onClick={handleLoadContext}
          className="rounded-md bg-[var(--studio-surface-variant)] px-3 py-1.5 text-xs font-medium text-[var(--studio-primary)] disabled:opacity-40"
        >
          Load context
        </button>
      </div>

      <p className="text-xs text-[var(--studio-text-muted)]">
        Project: <span className="font-mono text-[var(--studio-text)]">{projectStore.activeProject()}</span>. Loading a file is local; it is sent only after you review the exact request.
      </p>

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

      <div className="rounded-xl border border-[var(--studio-outline)] bg-[var(--studio-surface)] p-4">
        <AiAssistantPanel
          service={service}
          initialContext={fileContext}
          currentFileName={selectedFile || null}
          onApplyResponse={(next) => setEditedContents(next)}
          onCreateProject={(raw) => {
            try {
              const parsed = parseAiGeneratedProject(raw);
              setPendingGenerated(parsed);
              setErrorMessage(null);
            } catch (err) {
              setErrorMessage(
                err instanceof Error ? err.message : 'Could not parse generated project files.',
              );
            }
          }}
        />
      </div>

      {editedContents !== null && (
        <div className="flex flex-col gap-2 rounded-xl border border-[var(--studio-outline)] bg-[var(--studio-surface)] p-4">
          <div className="text-sm font-semibold">Review generated file contents</div>
          <textarea
            value={editedContents}
            onChange={(e) => setEditedContents(e.target.value)}
            rows={12}
            className="w-full rounded-md border border-[var(--studio-outline)] bg-[var(--studio-bg)] p-3 font-mono text-xs focus:border-[var(--studio-primary)] focus:outline-none"
          />
          <button
            type="button"
            disabled={!selectedFile}
            onClick={() => {
              if (!selectedFile) return;
              try {
                projectStore.saveFile(selectedFile, editedContents);
                setFileContext(editedContents);
                setEditedContents(null);
                setInfoMessage(
                  `Saved ${selectedFile}. Review changes in the workspace before running it.`,
                );
                onProjectFilesChanged();
              } catch (err) {
                setErrorMessage(err instanceof Error ? err.message : 'Could not save file.');
              }
            }}
            className="self-start rounded-md bg-[var(--studio-primary)] px-4 py-2 text-xs font-semibold text-[var(--studio-on-primary)]"
          >
            Save reviewed file
          </button>
        </div>
      )}

      <p className="text-xs text-[var(--studio-text-muted)]">
        Agent mode is limited to one approved provider response. It cannot run commands or modify files without review.
      </p>

      <Dialog
        open={Boolean(pendingGenerated)}
        title="Review generated project files"
        onClose={() => setPendingGenerated(null)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setPendingGenerated(null)}
              className="rounded-md px-3 py-1.5 text-xs text-[var(--studio-text-muted)] hover:bg-[var(--studio-surface-variant)]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!generatedFolderName.trim()}
              onClick={() => {
                if (!pendingGenerated) return;
                try {
                  projectStore.createGeneratedProject(generatedFolderName, pendingGenerated);
                  setFiles(projectStore.listFiles());
                  setInfoMessage(
                    `Created ${Object.keys(pendingGenerated).length} files in ${generatedFolderName}.`,
                  );
                  setPendingGenerated(null);
                  onProjectFilesChanged();
                } catch (err) {
                  setErrorMessage(
                    err instanceof Error ? err.message : 'Could not create generated files.',
                  );
                }
              }}
              className="rounded-md bg-[var(--studio-primary)] px-3.5 py-1.5 text-xs font-semibold text-[var(--studio-on-primary)] disabled:opacity-40"
            >
              Create files
            </button>
          </>
        }
      >
        {pendingGenerated && (
          <div className="flex flex-col gap-3 text-xs">
            <div>
              {Object.keys(pendingGenerated).length} files will be created in the current project.
            </div>
            <input
              type="text"
              value={generatedFolderName}
              onChange={(e) => setGeneratedFolderName(e.target.value.slice(0, 100))}
              placeholder="New folder name"
              className="rounded-md border border-[var(--studio-outline)] bg-[var(--studio-bg)] px-3 py-2 text-xs focus:border-[var(--studio-primary)] focus:outline-none"
            />
            <div className="max-h-48 overflow-y-auto rounded-md border border-[var(--studio-outline)] bg-[var(--studio-surface-variant)]/50 p-2 font-mono text-[11px]">
              {Object.keys(pendingGenerated).map((p) => (
                <div key={p}>{p}</div>
              ))}
            </div>
            <p className="text-[var(--studio-tertiary)]">
              AI output is untrusted. Review the response above and inspect files before running them.
            </p>
          </div>
        )}
      </Dialog>
    </div>
  );
}
