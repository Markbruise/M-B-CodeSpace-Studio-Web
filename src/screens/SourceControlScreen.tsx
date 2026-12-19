import React, { useState } from 'react';
import { GitHubIntegration } from '../core/gitHubAndGit';
import { Dialog } from '../components/Dialog';
import { GitHubWorkspaceDialog } from '../components/GitHubWorkspaceDialog';

interface SourceControlScreenProps {
  integration: GitHubIntegration;
  onProjectCloned: () => void;
}

export function SourceControlScreen({
  integration,
  onProjectCloned,
}: SourceControlScreenProps) {
  const [showGit, setShowGit] = useState(false);
  const [conflictFile, setConflictFile] = useState<string | null>(null);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 p-6">
      <h1 className="text-xl font-semibold tracking-tight">Source Control</h1>
      <p className="text-sm text-[var(--studio-text-muted)]">
        Git operations manage local branches, commits, history, and diffs in browser storage, and connect to GitHub repositories over HTTPS with your personal access token.
      </p>
      <button
        type="button"
        onClick={() => setShowGit(true)}
        className="self-start rounded-md bg-[var(--studio-primary)] px-4 py-2 text-xs font-semibold text-[var(--studio-on-primary)]"
      >
        Open GitHub and Git
      </button>

      <GitHubWorkspaceDialog
        open={showGit}
        integration={integration}
        canSwitchProject={true}
        onProjectCloned={onProjectCloned}
        onOpenConflictFile={(path) => {
          setShowGit(false);
          setConflictFile(path);
        }}
        onClose={() => setShowGit(false)}
      />

      <Dialog
        open={Boolean(conflictFile)}
        title="Resolve conflict"
        onClose={() => setConflictFile(null)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setConflictFile(null)}
              className="rounded-md px-3 py-1.5 text-xs text-[var(--studio-text-muted)] hover:bg-[var(--studio-surface-variant)]"
            >
              Close
            </button>
            <button
              type="button"
              onClick={() => {
                setConflictFile(null);
                onProjectCloned();
              }}
              className="rounded-md bg-[var(--studio-primary)] px-3.5 py-1.5 text-xs font-semibold text-[var(--studio-on-primary)]"
            >
              Go to workspace
            </button>
          </>
        }
      >
        <p className="text-sm text-[var(--studio-text-muted)]">
          Open <span className="font-mono text-[var(--studio-text)]">{conflictFile}</span> from the workspace explorer and resolve the conflict manually.
        </p>
      </Dialog>
    </div>
  );
}
