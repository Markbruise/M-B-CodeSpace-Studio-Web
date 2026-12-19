import React from 'react';

interface StudioCapabilityScreenProps {
  route: 'development' | 'build-deploy';
  onOpenHome: () => void;
}

export function StudioCapabilityScreen({
  route,
  onOpenHome,
}: StudioCapabilityScreenProps) {
  const isDev = route === 'development';
  const title = isDev ? 'Development' : 'Build & Deploy';
  const description = isDev
    ? 'The integrated workspace supports code editing and a bounded local HTML/CSS/JavaScript preview.'
    : 'Build and deployment workflows are not enabled in this version.';
  const status = isDev
    ? 'An operating-system terminal, Python/Java/Kotlin runtimes, debugger, and Android build runtime are not enabled.'
    : 'No build is simulated. Android build execution and app deployment require a verified isolated runtime.';

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 p-6">
      <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
      <p className="text-sm text-[var(--studio-text-muted)]">{description}</p>
      <div className="rounded-xl border border-[var(--studio-outline)] bg-[var(--studio-surface)] p-4 text-sm text-[var(--studio-tertiary)]">
        {status}
      </div>
      <button
        type="button"
        onClick={onOpenHome}
        className="self-start rounded-md bg-[var(--studio-primary)] px-4 py-2 text-xs font-semibold text-[var(--studio-on-primary)]"
      >
        Open workspace
      </button>
    </div>
  );
}
