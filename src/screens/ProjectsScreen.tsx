import React, { useEffect, useState } from 'react';
import { StudioProjectStore } from '../core/projectStore';
import { Dialog } from '../components/Dialog';

interface ProjectsScreenProps {
  store: StudioProjectStore;
  onOpenProject: (name: string) => void;
}

export function ProjectsScreen({ store, onOpenProject }: ProjectsScreenProps) {
  const [projects, setProjects] = useState<string[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    try {
      setProjects(store.projectNames());
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not load projects.');
    }
  }, [store]);

  const active = store.activeProject();

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 p-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Projects on this device</h1>
        <p className="mt-1 text-xs text-[var(--studio-text-muted)]">
          Stored in local browser storage. Export a ZIP from the workspace to move a project to another device.
        </p>
      </div>

      {projects.length === 0 && !errorMessage && (
        <p className="text-sm text-[var(--studio-text-muted)]">
          No projects yet. Create one from New Project.
        </p>
      )}

      <div className="flex flex-col gap-2">
        {projects.map((name) => (
          <div
            key={name}
            onClick={() => setSelected(name)}
            className="flex cursor-pointer items-center justify-between rounded-xl border border-[var(--studio-outline)] bg-[var(--studio-surface)] px-4 py-3 transition-colors hover:bg-[var(--studio-surface-variant)]/50"
          >
            <div>
              <div className="text-sm font-semibold">{name}</div>
              <div className="text-xs text-[var(--studio-text-muted)]">
                {name === active ? 'Currently open' : 'Local project'}
              </div>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setSelected(name);
              }}
              className="rounded-md px-3 py-1.5 text-xs font-medium text-[var(--studio-primary)] hover:bg-[var(--studio-surface-variant)]"
            >
              Open
            </button>
          </div>
        ))}
      </div>

      {errorMessage && (
        <div className="rounded-md bg-[var(--studio-error-container)] p-3 text-xs text-[var(--studio-on-error-container)]">
          {errorMessage}
        </div>
      )}

      <Dialog
        open={Boolean(selected)}
        title={`Open ${selected ?? ''}?`}
        onClose={() => setSelected(null)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setSelected(null)}
              className="rounded-md px-3 py-1.5 text-xs text-[var(--studio-text-muted)] hover:bg-[var(--studio-surface-variant)]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                if (!selected) return;
                try {
                  store.openProject(selected);
                  const target = selected;
                  setSelected(null);
                  onOpenProject(target);
                } catch (err) {
                  setErrorMessage(err instanceof Error ? err.message : 'Could not open project.');
                }
              }}
              className="rounded-md bg-[var(--studio-primary)] px-3.5 py-1.5 text-xs font-semibold text-[var(--studio-on-primary)]"
            >
              Open project
            </button>
          </>
        }
      >
        <p className="text-sm text-[var(--studio-text-muted)]">
          Unsaved documents should be saved before switching projects.
        </p>
      </Dialog>
    </div>
  );
}
