import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';

export type StudioRoute =
  | 'home'
  | 'projects'
  | 'new-project'
  | 'ai-studio'
  | 'source-control'
  | 'extensions'
  | 'development'
  | 'build-deploy'
  | 'settings';

export const STUDIO_DESTINATIONS: ReadonlyArray<{ route: StudioRoute; title: string }> = [
  { route: 'home', title: 'Home' },
  { route: 'projects', title: 'Projects' },
  { route: 'new-project', title: 'New Project' },
  { route: 'ai-studio', title: 'AI Studio' },
  { route: 'source-control', title: 'Source Control' },
  { route: 'extensions', title: 'Extensions' },
  { route: 'development', title: 'Development' },
  { route: 'build-deploy', title: 'Build & Deploy' },
  { route: 'settings', title: 'Settings' },
];

interface StudioNavigationMenuProps {
  currentRoute: StudioRoute;
  onNavigate: (route: StudioRoute) => void;
}

export function StudioNavigationMenu({
  currentRoute,
  onNavigate,
}: StudioNavigationMenuProps) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', onMouseDown);
    return () => window.removeEventListener('mousedown', onMouseDown);
  }, [open]);

  return (
    <div ref={menuRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Main navigation"
        className="inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium text-[var(--studio-primary)] transition-colors hover:bg-[var(--studio-surface-variant)] whitespace-nowrap shrink-0"
      >
        Navigate
        <ChevronDown className="h-3.5 w-3.5" />
      </button>
      {open && (
        <div className="absolute top-full left-0 z-40 mt-1 w-48 rounded-lg border border-[var(--studio-outline)] bg-[var(--studio-surface)] py-1 shadow-lg">
          {STUDIO_DESTINATIONS.map((dest) => {
            const active = dest.route === currentRoute;
            return (
              <button
                key={dest.route}
                type="button"
                onClick={() => {
                  setOpen(false);
                  onNavigate(dest.route);
                }}
                className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs transition-colors ${
                  active
                    ? 'bg-[var(--studio-primary-container)] font-semibold text-[var(--studio-on-primary-container)]'
                    : 'text-[var(--studio-text)] hover:bg-[var(--studio-surface-variant)]'
                }`}
              >
                <span>{dest.title}</span>
                {active && <span aria-hidden="true">•</span>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface StudioRouteFrameProps {
  currentRoute: StudioRoute;
  onNavigate: (route: StudioRoute) => void;
  children: React.ReactNode;
}

export function StudioRouteFrame({
  currentRoute,
  onNavigate,
  children,
}: StudioRouteFrameProps) {
  const title = STUDIO_DESTINATIONS.find((d) => d.route === currentRoute)?.title ?? '';
  return (
    <div className="flex h-full flex-col bg-[var(--studio-bg)] text-[var(--studio-text)]">
      <header className="flex h-12 shrink-0 items-center gap-3 border-b border-[var(--studio-outline)] bg-[var(--studio-surface)] px-3">
        <StudioNavigationMenu currentRoute={currentRoute} onNavigate={onNavigate} />
        <span className="text-sm font-semibold whitespace-nowrap">{title}</span>
      </header>
      <main className="min-h-0 flex-1 overflow-y-auto">{children}</main>
    </div>
  );
}
