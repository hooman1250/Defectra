# Defectra

A Django and React workspace for tracking software defects, managing project access and publishing dashboards from live PostgreSQL queries.

![Defectra overview with browser-test records](docs/overview.png)

The screenshot uses an isolated browser-test database. Fresh installations contain the permission catalog and seven default roles. Projects, issues, dashboards and user accounts start empty.

## Start with Docker Compose

Run from the repository root with Docker Compose v2 and Python 3 available. The first command generates two random local secrets and preserves any existing configuration. You can also copy `.env.example` and supply both values yourself.

```sh
python3 scripts/init_env.py
docker compose up --build -d
docker compose exec api python manage.py createsuperuser
```

Open [Defectra](http://localhost:8080) or [Swagger UI](http://localhost:8080/api/docs/). The web service binds to loopback. Compose starts PostgreSQL 17, waits for health, runs migrations and starts Gunicorn, then serves the compiled client and API through nginx. PostgreSQL and uploads use named volumes. Stop with `docker compose down` to retain those volumes.

For an existing local environment, set `APP_URL=http://localhost:8080`, supply `POSTGRES_PASSWORD` and keep `COOKIE_SECURE=0` for local HTTP. The Compose database is independent of databases running directly on the host.

If port 8080 is busy, add these lines to `.env` and open [Defectra on port 8081](http://localhost:8081). The API in Docker uses `DOCKER_APP_URL` for password reset links. Native development still uses `APP_URL`.

```dotenv
DOCKER_WEB_PORT=8081
DOCKER_APP_URL=http://localhost:${DOCKER_WEB_PORT}
```

## Native development

Use Python 3.12, PostgreSQL 17 and a modern Node release with npm. The container targets Node 24. Local verification used Node 26. Create a dedicated database role and database with your local PostgreSQL administrator. The Django test runner also needs permission to create a test database.

```sh
createuser --pwprompt --createdb defectra
createdb --owner=defectra defectra
python3 scripts/init_env.py
```

Set `POSTGRES_PASSWORD` to the password for this role. Set `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_DB` and `POSTGRES_USER` as appropriate. Set `APP_URL=http://127.0.0.1:5173`, `DEBUG=1` and `COOKIE_SECURE=0` for development.

```sh
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r backend/requirements.txt
python backend/manage.py migrate
python backend/manage.py createsuperuser
python backend/manage.py runserver 127.0.0.1:8000
```

In a second terminal from the repository root run the following.

```sh
cd frontend
npm ci
npm run dev -- --host 127.0.0.1
```

Open [the development client](http://127.0.0.1:5173). Vite proxies `/api` to port 8000. Keep client and API on one origin. Django reads the root `.env` and process variables take precedence.

## First workflow

1. Sign in as the bootstrap administrator. Create a project using a permanent key of 2–12 letters or digits starting with a letter.
2. In **Users**, create accounts, teams and groups. Leave global roles empty for people who should only see specific projects. In **Projects**, open a project and use **Add member** to assign its local role.
3. Create an issue, add reproduction details, assign it to an active member, and update its status. The detail page shows its field history, comments, related issues and files.
4. Open **Dashboards** and create a private dashboard. Add a bar chart with Bugs as the source, Issues as the metric, Count as the aggregation and Severity as the grouping. Drag the handle or resize from the lower right. Choose **Save layout**.
5. In dashboard settings choose Shared and name viewers or editors, then publish. Each viewer's data is limited to the issues they may analyze. Check **Analytics** for bugs across accessible projects.

## Structure and decisions

| Location | Responsibility |
| --- | --- |
| backend/core | Django settings, routing, pagination, API errors and shared records |
| backend/accounts | Custom user, JWT sessions, password reset, groups, teams, roles and global grants |
| backend/projects | Project lifecycle, membership and scoped permission queries |
| backend/issues | Transactional key allocation, workflow, field history, comments, private files and directional links |
| backend/reports | Validated query dimensions, calendar filters, statistics and aggregate expressions |
| backend/boards | Dashboard grants, publication and version-checked widget layout writes |
| backend/activity and backend/notifications | Scope-filtered audit records and personal assignment inbox |
| frontend/src | Routes, API client, shared UI and feature modules using TanStack Query, Recharts and react-grid-layout |

The API is a modular monolith. Database transactions cover mutations and the associated audit records. Project row locks prevent concurrent key reuse. A deleted issue never returns its number to the counter. Soft-deleted records remain in the database. Projects require archival and key confirmation before removal. Issue relations stay inside a single project. Workflow statuses allow direct transitions.

Global role permissions apply to all projects. The project owner holds every project-scoped permission. Membership adds just the project's applicable permissions. Teams and groups organize people. They do not automatically grant access. A user with global dashboard viewing rights can inspect private dashboards. Restrict global administrative roles to trusted administrators.

Authentication uses Django password hashing, a ten-minute JWT access token in browser memory and a seven-day rotating HttpOnly refresh cookie. Logout blacklists the refresh token. An issued access token can remain valid until expiry. Password changes invalidate existing credentials. Inactive users cannot authenticate. Administrative account creation is the only registration path.

The MVP uses synchronous mail delivery, database aggregation and in-app assignment notifications. There is no queue worker. Consider Redis for shared throttling and Celery for scheduled reports or slow delivery once those workloads are measured.

## Verification and release

- See [the API guide](docs/API.md), [generated OpenAPI](docs/openapi.yaml), [phase ledger](TODO.md) and [test and release notes](docs/VERIFICATION.md).
- For dependency updates, edit `backend/requirements.in`, resolve in a fresh virtual environment and regenerate the pinned `backend/requirements.txt`. Commit the npm lockfile with frontend dependency changes.
- The Dockerfiles pin Python, Node and nginx by digest. Refresh the digests when updating base images, then run the [Compose checks](docs/VERIFICATION.md#docker-compose).
- Before hosting, supply separate production secrets, turn off debug, configure trusted hosts, HTTPS, secure cookies, a real mail backend, backups, upload policy and operational monitoring. The supplied Compose configuration is for local HTTP. Review the release checklist before exposing it.
