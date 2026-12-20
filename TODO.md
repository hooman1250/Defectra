# Defectra implementation plan

## Phase 1 • Architecture and decisions

- [x] Inspect baseline. Empty Git repository on main, no commits, files, tests, lockfiles, or existing application behavior.
- [x] Inventory. macOS arm64, Python 3.12, Node 26, npm 11, Chrome and PostgreSQL 17 installed. Need Django 5.2, DRF, Simple JWT, psycopg, django-filter, Pillow, drf-spectacular, Gunicorn, React, TypeScript, Router, Query, Vite, Tailwind, Recharts, react-grid-layout, Markdown rendering, icons and test tools. Docker CLI and Compose unavailable locally.
- [x] Design a modular monolith with transactional writes, foreign keys, UUID domain records and one same-origin /api boundary. Vite proxies in development and nginx in Compose. No separate cache or job service until asynchronous work warrants Redis/Celery.
- [x] Define schema and boundaries below. First slice is sign-in → project → issue → status change → history and statistics.
- [x] Verify plan includes all nine phases before source creation.

### Data and access model

Accounts own the custom user, teams, roles, configurable permission catalog and global user-role grants. A project has an owner, unique immutable uppercase key, counter and unique member-role assignments. Global grants apply everywhere. Membership grants apply only within that project. Dashboard owner, named viewer/editor grants and publication scope gate dashboard access separately. Shared charts always aggregate only the caller's readable issues. Superusers bootstrap via Django's management command. No public sign-up.

Issues belong to projects. Allocate consecutive keys inside a row lock. Track lifecycle timestamps and first response. Normalize comments, attachments, labels, directional links and immutable field history. Soft delete issues and projects. Require archival before deleting a project. Private files are served through authorized endpoints. Activity records reference the actor and optional project/dashboard scopes. Notifications belong to a single recipient. Dashboards have a versioned grid, widgets and named grants. Analytics accepts allow-listed filters, metrics and dimensions, never arbitrary expressions. Reporting and statistics use ORM aggregates.

### UI direction

Use the supplied product brief for original work. High-density, legible Inter typography, restrained navy text, blue selection, cool gray canvas, fine dividers, 4px spacing scale and 8–12px radii. Use Lucide line icons and an original geometric Defectra mark. Desktop sidebar and compact top bar collapse to a drawer. On mobile, stack charts and forms and contain table overflow. Emphasize issue creation and drill-down from statistics. Use semantic status colors with text, visible focus, short feedback transitions and reduced motion. Show pending, empty, offline, failure, forbidden, confirmation and saved states. No stock imagery or fabricated production charts.

## Phase 2 • Backend foundation

- [x] Configure environments, PostgreSQL, JWT access with protected refresh, logout, reset email, current profile and password handling.
- [x] Implement users, teams, role catalog, global assignments and admin-only registration. Migrate and test sign-in, scope boundaries and reset.

Verified on PostgreSQL 17 with manage.py test accounts, 3 passed. Fixed the refresh replay response from HTTP 403 to 401. SMTP delivery and browser profile upload remain for integration checks.

## Phase 3 • Projects and issues

- [x] Project CRUD, archive and deletion guard, member roles, visibility.
- [x] Issue fields, key assignment, search, filters, ordering, pagination, workflow and history.
- [x] Comments, labels, private files, relationships, activity and assignment notifications. Test cross-project access and mutations.

Verified with manage.py test issues, 4 passed on PostgreSQL. Cross-project links are intentionally limited to the same project. Status choices allow direct transitions. Workflow configuration is deferred.

## Phase 4 • Analytics backend

- [x] Compute project statistics, bug dimensions, trends, response, resolution and overdue metrics. Validate widget configuration, filtering and aggregates.
- [x] Check database results against known test records and verify permission isolation.

Verified all 9 backend tests on PostgreSQL. Standardized hour aggregates to two decimals after the first metric assertion failed. Time to first response means the first non-reporter comment.

## Phase 5 • Frontend foundation

- [x] Bootstrap typed Vite client, shared requests and refresh, routes, navigation, responsive theme, forms, feedback, login, reset and overview. Build and test.

Login component validation test and npm run build passed after resolving strict typing for empty responses and route visibility. Vite reported a bundle size warning. Route splitting and browser coverage remain for phase 9.

## Phase 6 • Project and issue UI

- [x] Project overview and membership, issue filters and pagination, full editor, timeline, comments, links and attachment actions. Build and test.

Two component tests and strict production build passed. Fixed issue save navigation caught by the integration test. Live browser verification is scheduled in phase 9.

## Phase 7 • Dashboard builder

- [x] Dashboard and widget persistence, CRUD, duplication, publication, visibility and grants. Test concurrent updates and viewer boundaries.
- [x] Add visualization types, config and filters, responsive move/resize and save/restore. Build and test.

Dashboard API tests passed for grants, privacy, version conflicts, layout bounds, copying and deletion. Corrected missing aggregation defaults on partial writes. Build and two existing UI tests passed. Browser grid and chart checks remain.

## Phase 8 • Administration

- [x] Users, teams, roles, permissions, activity, profile, themes and notifications. Test controls and authorization.

All 13 backend tests passed including custom role assignment, restricted activity and notification access. Client build and two tests passed. OpenAPI generation produced warnings to address in phase 9.

## Phase 9 • Verification and handoff

- [x] Run regression suites, schema validation, production build, permission review, query review and browser workflows at desktop/mobile widths.
- [x] Supply Docker configuration, .env.example, migrations, setup, API reference and verification ledger. Document unverified items and remaining work.
Verified 20 PostgreSQL tests, 2 frontend tests and 5 Chrome workflows against the compiled client. Production build, migration drift, Ruff, dependency consistency and OpenAPI validation passed. Local bootstrap sign-in and clean empty state verified. See docs/VERIFICATION.md for methods and gaps.

## Remaining validation and future work

- [x] Verify Compose startup, migrations, backend tests and nginx routing on a Docker host.
- [ ] Verify PostgreSQL and upload persistence across container recreation.
- [ ] Configure production secrets, hostnames, TLS, SMTP and shared rate limits. Exercise external reset delivery. Verify backups, restore and file scanning before public use.
- [ ] Test accessibility with screen readers, keyboard grid positioning and additional browsers. Load-test large issue histories and directories.
- [ ] Consider configurable transitions, granular issue exceptions, notification preferences, saved filter presets, and asynchronous report scheduling in later iterations.
