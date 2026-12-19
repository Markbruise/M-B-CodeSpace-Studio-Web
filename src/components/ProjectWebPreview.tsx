import React, { useEffect, useMemo } from 'react';
import { StudioProjectStore } from '../core/projectStore';

interface ProjectWebPreviewProps {
  store: StudioProjectStore;
  projectName: string;
  entryPoint: string | null;
  reloadKey: number;
  onConsoleOutput: (text: string, isError: boolean) => void;
}

const CONSOLE_BRIDGE_SCRIPT = `
<script>
(function () {
  function send(level, args) {
    try {
      var text = Array.prototype.slice.call(args).map(function (a) {
        if (typeof a === 'object') {
          try { return JSON.stringify(a); } catch (e) { return String(a); }
        }
        return String(a);
      }).join(' ');
      parent.postMessage({ source: 'mb-studio-preview', level: level, text: text }, '*');
    } catch (e) {}
  }
  ['log', 'warn', 'info', 'error'].forEach(function (level) {
    var orig = console[level];
    console[level] = function () {
      send(level, arguments);
      if (orig) orig.apply(console, arguments);
    };
  });
  window.addEventListener('error', function (ev) {
    send('error', [ev.message || 'Runtime error']);
  });
  window.addEventListener('unhandledrejection', function (ev) {
    send('error', ['Unhandled promise rejection: ' + (ev.reason && ev.reason.message ? ev.reason.message : ev.reason)]);
  });
})();
</script>
`;

function resolveRelativeAssetPath(entryPoint: string, href: string): string {
  const clean = href.split('?')[0].split('#')[0].replace(/^\.\//, '');
  if (!clean || clean.startsWith('http://') || clean.startsWith('https://') || clean.startsWith('data:')) {
    return '';
  }
  if (clean.startsWith('/')) return clean.slice(1);
  const slashIdx = entryPoint.lastIndexOf('/');
  const baseDir = slashIdx >= 0 ? entryPoint.slice(0, slashIdx + 1) : '';
  return `${baseDir}${clean}`;
}

export function ProjectWebPreview({
  store,
  projectName,
  entryPoint,
  reloadKey,
  onConsoleOutput,
}: ProjectWebPreviewProps) {
  useEffect(() => {
    const handler = (event: MessageEvent) => {
      const data = event.data;
      if (data && data.source === 'mb-studio-preview' && typeof data.text === 'string') {
        const isError = data.level === 'error';
        const prefix = data.level === 'log' ? '' : `[${data.level}] `;
        onConsoleOutput(`${prefix}${data.text}`, isError);
      }
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [onConsoleOutput]);

  const srcDoc = useMemo(() => {
    if (!entryPoint) return null;
    const files = store.readProjectFilesMap(projectName);
    let html = files[entryPoint];
    if (typeof html !== 'string') return null;

    // Inline local CSS <link rel="stylesheet" href="...">
    html = html.replace(
      /<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*>/gi,
      (match, href) => {
        const resolved = resolveRelativeAssetPath(entryPoint, href);
        if (resolved && files[resolved] !== undefined) {
          return `<style>\n${files[resolved]}\n</style>`;
        }
        return match;
      },
    );

    // Inline local JS <script src="..."></script>
    html = html.replace(
      /<script\b[^>]*src=["']([^"']+)["'][^>]*><\/script>/gi,
      (match, src) => {
        const resolved = resolveRelativeAssetPath(entryPoint, src);
        if (resolved && files[resolved] !== undefined) {
          return `<script>\n${files[resolved]}\n</script>`;
        }
        return match;
      },
    );

    if (html.includes('<head>')) {
      return html.replace('<head>', `<head>${CONSOLE_BRIDGE_SCRIPT}`);
    }
    return `${CONSOLE_BRIDGE_SCRIPT}${html}`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store, projectName, entryPoint, reloadKey]);

  if (!entryPoint || srcDoc === null) {
    return (
      <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-[var(--studio-outline)] p-4 text-center text-xs text-[var(--studio-text-muted)]">
        No HTML file is available to preview. Create an HTML file or select the Web Project template.
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="text-[11px] text-[var(--studio-text-muted)]">
        Entry: <span className="font-mono text-[var(--studio-text)]">{entryPoint}</span>
      </div>
      <iframe
        key={`${projectName}:${entryPoint}:${reloadKey}`}
        title="Project web preview"
        sandbox="allow-scripts"
        srcDoc={srcDoc}
        className="min-h-[220px] flex-1 w-full rounded-lg border border-[var(--studio-outline)] bg-white"
      />
    </div>
  );
}
