# Security hardening plan

This document records the security boundary of the current browser-based build and the work required before a public production release.

## Current risks confirmed in source

- GitHub personal access tokens are serialized into browser local storage by `src/core/gitHubAndGit.ts`.
- AI provider API keys are serialized into browser local storage by `src/core/aiAssistant.ts`.
- Project files, recovery content, and workspace metadata are stored together in a local-storage record by `src/core/projectStore.ts`.
- Extension marketplace URLs are user-controlled. HTTPS alone does not establish publisher identity or prevent a hostname from resolving to an internal address.

## Changes in this branch

- Extension marketplace and package URLs now reject non-HTTPS schemes, embedded URL credentials, IP-literal hosts, and common local/private development hostnames.
- Extension catalog and package downloads reject redirects so a validated URL cannot silently redirect to a different destination.
- A GitHub Actions workflow checks TypeScript and creates the production Vite build on pushes to the main/feature/fix branches and on pull requests targeting main.

These URL checks are defence in depth, not a complete network isolation boundary. DNS rebinding and browser-specific network behaviour require server-side controls if marketplace downloads are moved to a backend.

## Credential protection: required architecture work

The current application has no trusted application server or OAuth callback/token-broker service. A browser-only application cannot keep a provider secret safe from scripts executing in the same origin. Moving a token from localStorage to sessionStorage would reduce persistence after the tab closes, but would not protect it from cross-site scripting or malicious same-origin code; it is not considered a complete security fix.

Before describing credentials as securely stored, implement and review one of these supported models:

1. GitHub OAuth through a trusted backend, with short-lived server-managed sessions and least-privilege scopes.
2. A local companion agent that stores credentials in the operating system credential vault and exposes a narrowly scoped authenticated local API.
3. For direct AI-provider use, clearly label browser-entered API keys as user-managed secrets, avoid persisting them by default, and prefer a trusted server-side provider proxy where feasible.

Do not silently migrate or delete existing credentials until the replacement flow is implemented and the user has a clear reconnect path.

## Project data protection: required work

- Keep the existing ZIP import/export path available.
- Add an explicit whole-workspace backup/restore format covering every project, recovery snapshots, and relevant metadata.
- Move large project payloads from a single localStorage JSON value to IndexedDB with schema versioning and transactional writes.
- Validate imported backup manifests, paths, entry counts, and aggregate sizes before replacing any stored data.
- Preserve the existing project store as a migration source until import/export and recovery tests pass.

## Extension trust requirements

- Keep executable extension entry points disabled until a permissioned, isolated runtime exists.
- Require SHA-256 package integrity checks and display publisher/source information before installation.
- Treat a valid hash as integrity evidence only; it does not prove publisher identity. A signed publisher identity/trust model is still required.

## Release gates

- CI type-check and production build pass.
- Add unit tests for URL validation, archive limits/path traversal, project backup/restore, and credential migration before enabling those paths.
- Perform a manual browser test on Android-sized screens and desktop.
- Never merge a security-sensitive change solely because the TypeScript build passes.
