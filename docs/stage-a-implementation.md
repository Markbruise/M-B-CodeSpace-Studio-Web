# Stage A — Security and reliability

Working branch: `feat/stage-a-security-reliability`

Base: `main` at commit `e27a987d1a1bad3afd14fd6dfb240154453e2976`

## Implemented in this branch

- [x] Create an isolated feature branch; leave `main` unchanged.
- [x] Harden extension marketplace and package URL validation.
- [x] Reject redirects when retrieving extension catalogs and packages.
- [x] Add GitHub Actions CI for TypeScript checking and production builds.
- [x] Record security boundaries and required release gates.

## Remaining before Stage A can be called complete

- [ ] Implement a trusted GitHub OAuth/backend or local credential-vault design; do not claim browser localStorage/sessionStorage is secure.
- [ ] Implement non-persistent-by-default AI key handling or a trusted provider proxy, with a clear reconnect flow.
- [ ] Implement versioned IndexedDB project storage and migration from existing localStorage data.
- [ ] Implement whole-workspace backup and restore, including recovery snapshots.
- [ ] Add automated unit/integration tests for security-sensitive paths.
- [ ] Run CI and verify Android and desktop workflows before proposing merge.

## Preservation rules

- Do not force-push.
- Do not modify or merge into `main` directly.
- Do not remove existing project data or credentials as part of migration.
- Keep existing ZIP import/export and project workflows working.
- Submit the changes as a pull request for review; merge only after the checks and manual acceptance tests pass.
