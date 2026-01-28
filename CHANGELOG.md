# Changelog

All notable changes to this project will be documented in this file.

## [1.0.0] - 2024-01-28

### Added
- **Authentication System**: implemented a complete JWT-based authentication system.
  - Secured all API endpoints.
  - Secured WebSocket connections for terminal usage.
  - Added `SetupPage` for initial admin account creation.
  - Added `LoginPage` for secure access.
- **Persistence**: 
  - Added Docker volume support for `server/data` to persist user accounts across container restarts.
- **Documentation**:
  - Added comprehensive `README.md`.
  - Added deployment guide and implementation plans.
  - Added `CHANGELOG.md`.

### Improved
- **UI/UX**:
  - Added "Docker Manager" branding.
  - Added author credits (David Mejias).
  - Improved dark/light mode consistency.
- **Security**:
  - Identifying badges for "SELF" (the manager itself) to prevent accidental stopping/deletion.

### Fixed
- Fixed build syntax errors in `ComposeModal.tsx`, `ImageManagement.tsx`, and `SystemStats.tsx`.
- Fixed linting errors in `App.tsx` regarding unused imports.
- Fixed Docker healthcheck to target the correct public endpoint.
