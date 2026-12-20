# Verification and release notes

Verified locally on 20 December 2026 on macOS arm64 with Python 3.12.16, Django 5.2.20, DRF 3.17.2, PostgreSQL 17.12, Node 26.15.0, Vite 7.3.8, React 19.3.1 and headless Google Chrome. The baseline was an empty Git repository.

## Evidence

| Check | Result | Coverage |
| --- | --- | --- |
| Backend test suite | PASS, 20 tests | PostgreSQL test database, token rotation, replay, logout, reset, avatar conversion, disabled accounts, grants, audit access, attachments, links, statistics and concurrent issue keys |
| Frontend unit and integration | PASS, 2 tests | Validated credentials, API error display, issue title validation, label payload and navigation to the saved key |
| Production client build | PASS | Strict TypeScript and Vite. Split routes and chart dependencies. Largest emitted JS chunk about 494 kB before gzip. |
| Playwright on compiled client | PASS, 5 workflows | Real HTTP through Vite preview to the Django development server and an isolated PostgreSQL database |
| Clean workspace | PASS | Separate native development database. Signed in, verified zero-state prompts, opened and cancelled project creation, signed out and fetched Swagger HTML and schema |
| Migration drift and lint | PASS | No pending model changes. Ruff and pip check passed. |
| API contract | PASS | drf-spectacular validated 40 paths with zero errors and zero warnings |
| Django deployment checks | PASS with simulated HTTPS settings | Debug off, secure cookies, SSL redirect and one year HSTS including subdomains and preload enabled for the check only |
| Local Docker Compose | PASS | PostgreSQL and the API passed health checks. Migrations were current, all 20 backend tests passed in Docker, and nginx served the homepage and API docs on port 8081. |
| Production delivery | NOT RUN | No public deployment, SMTP server, external object storage, production TLS endpoint, penetration test or load test |
| Accessibility | PARTIAL | Keyboard global search, named controls, native dialogs, reduced motion CSS and responsive Chrome runs. No screen-reader or full WCAG audit. |

### Browser journeys

The [Playwright suite](../frontend/e2e/workspace.spec.ts) ran against the compiled client. The final run passed all five in 15.7 seconds.

1. Admin authentication, project creation, critical bug, status transition, comment and reload. Added a dashboard chart, resized, saved, reloaded and filtered by project. Added a team, viewed roles and audit history, switched theme, checked 390px overflow and signed out via the drawer.
2. Saved profile changes. Created and reloaded all eleven visualization types. Dragged a widget, verified its position after reload and checked offline/reconnect feedback.
3. Registered a user with no global grant, then assigned one project with the Viewer role. Verified limited project visibility and absence of administrative and issue mutation controls.
4. Created a group and custom role, changed dashboard visibility, published and unpublished it and exercised bug analytics with a date range.
5. Filtered the overview, used keyboard search, edited an issue, uploaded and downloaded an attachment, linked an issue and marked an assignment notification read.

The [overview capture](overview.png) shows an actual 1440 × 940 browser render from test records. Also inspected sign-in, project empty state, issue detail, dashboard, dark mode and 390 × 844 navigation. The logo and layer illustration are original SVGs. Interface references came from the project brief. Inter is bundled by Fontsource, icons by Lucide. No third-party product screenshots or product source code were copied.

### Findings and fixes

| Initial finding | Resolution and retest |
| --- | --- |
| Replayed refresh returned 403 | Restored the Bearer challenge and verified 401. Added revocation after password changes. |
| Aggregates returned inconsistent precision | Rounded scalar and grouped hours uniformly. Verified count, distinct, sum, average, minimum and maximum. |
| Issue creation navigated twice | Separated successful navigation from cancellation. Verified with the component test and Chrome. |
| Partial dashboard saves omitted nested configuration defaults | Reapplied defaults during input validation. Retested layout saves, version conflicts, duplicate and delete. |
| Dashboard drag assertion matched both bar chart titles | Inspected persisted grid coordinates and targeted the precise heading. Repeated the drag through reload. |
| Chart animation obscured readings on first paint | Removed chart entrance animations, filled missing calendar days in the overview and inspected fresh captures. |
| Heavy initial JavaScript and redundant queries | Split route and visualization chunks. Overview requests only three groupings and statistics. The overview query budget test allows eight statements including request overhead. Local widget drafts avoid cache-wide refetches. |
| Test setup previously depended on HTTP transactions | Added explicit atomic service boundaries and verified eight concurrent key allocations with four workers. |

## Reproduce

From the repository root with the documented local environments installed, run the following.

```sh
source .venv/bin/activate
python -m pip install ruff
(cd backend && ruff check . && python manage.py test --noinput)
python backend/manage.py makemigrations --check --dry-run
python backend/manage.py spectacular --file docs/openapi.yaml --validate --fail-on-warn
python -m pip check
(cd frontend && npm test && npm run build)
```

The Chrome suite writes test records. Use a **dedicated disposable database** with a name ending in `_e2e`, and do not point the suite at a live environment. Install Google Chrome. Stop the regular Django development server before starting the test server on port 8000. Create the separate database with the local PostgreSQL administrator, then run the test commands using the same shell so the randomly generated test password is available. Replace the database owner below if your role differs.

```sh
createdb --owner=defectra defectra_e2e
source .venv/bin/activate
export DEBUG=1 COOKIE_SECURE=0 POSTGRES_DB=defectra_e2e
export E2E_PASSWORD="$(python -c 'import secrets; print(secrets.token_urlsafe(32))')"
python backend/manage.py migrate
python backend/manage.py shell < backend/browser_fixtures.py
python backend/manage.py runserver 127.0.0.1:8000 --noreload &
api_pid=$!
cd frontend
npm run build
./node_modules/.bin/vite preview --host 127.0.0.1 --port 4173 --strictPort &
web_pid=$!
E2E_URL=http://127.0.0.1:4173 ./node_modules/.bin/playwright test
kill "$web_pid" "$api_pid"
unset POSTGRES_DB DEBUG COOKIE_SECURE E2E_PASSWORD E2E_URL
```

The fixture loader requires both DEBUG and the database suffix. It creates a browser test account and 96 issues on first use. The suite adds further records. Screenshots are written to the ignored .local directory.

### Docker Compose

With `.env` configured as in the README, verify that the non-root API user can read the source and write uploads even when the host checkout has owner-only permissions. Check both nginx routes on the published port.

```sh
docker compose config --quiet
docker compose up -d --build --wait
docker compose exec -T api sh -ec 'test "$(id -u)" != 0 && test -r manage.py && test -w media'
docker compose exec -T api python manage.py migrate --check
docker compose exec -T api python manage.py test
web_url="http://$(docker compose port web 8080)"
curl -fsS -o /dev/null "$web_url/"
curl -fsS -o /dev/null "$web_url/api/docs/"
```

## Release checklist

- Run container builds in CI and test Compose, nginx request limits, database persistence and restore. Provision a least-privileged runtime database role. For multiple API replicas, run migrations once in a release job.
- Set APP_URL to the real HTTPS origin, set ALLOWED_HOSTS, turn off DEBUG, enable COOKIE_SECURE and configure trusted TLS termination. The nginx example passes its own scheme to Django. If TLS ends upstream, adjust the proxy boundary before enabling SSL_REDIRECT. Choose HSTS subdomains and preload only after reviewing the entire domain.
- Use a secret manager, TLS SMTP, sender credentials and a monitored delivery path. Console mail contains reset URLs and is for development only. Validate delivery, redact tokens from proxy logs and apply shared rate limits before opening public access. Default throttling is process-local.
- Back up PostgreSQL and private media together. Add upload malware scanning, lifecycle cleanup, audit retention, monitoring and restore drills. Schedule Django's flushexpiredtokens management command.
- Test long histories, large directories and high-cardinality reports at expected load. Conduct an independent security and accessibility review. Add keyboard equivalents for grid positioning and further browser coverage before claiming enterprise readiness.
