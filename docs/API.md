# Defectra REST API

Base path `/api/`. Use trailing slashes. The [generated OpenAPI document](openapi.yaml) describes 40 paths. Browse the running application at `/api/docs/` or download `/api/schema/`. Request and response bodies use JSON except for multipart uploads and binary downloads.

## Sessions

Send the header `X-Defectra: web` on login, refresh and logout. The client and API must share an origin. Keep cross-origin credentialed requests disabled unless the session design is reviewed.

| Method and path relative to /api | Behavior |
| --- | --- |
| POST auth/login/ | Send username and password. Returns an access JWT and sets a path-limited HttpOnly refresh cookie. |
| POST auth/refresh/ | Send the cookie. Receives a new access JWT and replaces the refresh cookie. Serialize requests and discard the old credential. |
| POST auth/logout/ | Blacklists the refresh cookie and clears it. Discard local access tokens. |
| GET or PATCH auth/me/ | Read or change profile fields. Upload image via multipart PATCH. |
| GET auth/avatar/ | Download the signed-in user's normalized PNG, if present. |
| POST auth/reset/ | Send email. The generic success response is 204. The one-hour link points to APP_URL. |
| POST auth/confirm/ | Send uid, token and password to consume a reset link. |

For protected requests set `Authorization: Bearer <access>`. The web client retries a failed request once after a successful refresh. Swagger UI accepts the access token in **Authorize**. Never share a token, reset URL or a cookie jar. A rejected request returns an HTTP status and an `errors` object or array. A common validation response looks like this.

```json
{"errors":{"end_date":["End date precedes start date."]}}
```

List endpoints return count, next, previous and results. Default page size is 25 with a maximum of 100. Use page, limit, search and ordering as supported by each endpoint. Filter options, team rosters, statistics, widget queries and other dedicated actions return direct objects or arrays. A permission failure can be a 403 or a 404 for an object outside the caller's visible queryset.

## Administration and access

Use GET and POST on `users/`, `groups/`, `teams/` and `roles/`. Use PATCH on the corresponding detail path with an ID. Users have integer IDs. Projects, dashboards, teams and roles use UUIDs. Groups use integer IDs. User writes accept arrays of role, group and team IDs. Passwords are write-only. Deactivate accounts with `is_active=false`. A superuser is created through Django's bootstrap command.

`GET roles/catalog/` lists permission codes. Create a role by posting a name and a permissions array. Granting a role directly to a user is global. Project members receive only the project-scoped subset of their selected role. Give project contributors both projects.view and issues.view. Add analytics.view to allow aggregates. Add issues.assign for assignment and issues.edit for substantive edits. Grant administration only to trusted accounts. Membership management allows selecting the scope's project roles.

## Projects and issues

- POST `projects/` with name and key. PATCH `projects/{uuid}/` to change details or set status to Archived. DELETE requires an archived project and the `confirm` query parameter equal to its key.
- GET `projects/directory/` for the manager's user and role picker. GET or POST `projects/{uuid}/members/` with user and role to read or upsert a membership. DELETE `projects/{uuid}/members/{membership_uuid}/` to revoke it. The owner is separate.
- GET `projects/{uuid}/people/` for assignable members and `projects/{uuid}/statistics/` for issue totals, priorities, statuses and time measures.
- POST `issues/` with project UUID, title and optional fields. The server assigns the key and reporter. Labels use an array of names. GET, PATCH or DELETE `issues/{key}/`. The detail response includes history, links, comments and attachment metadata.
- GET `issues/?status=Open&severity=Critical&ordering=-updated_at&page=1&limit=15`. Additional filters include project, type, priority, assignee, reporter, labels__name and overdue=true. The search parameter looks at issue key, title, description and labels.
- POST `issues/{key}/comments/` with body, `issues/{key}/attachments/` with multipart file up to 10 MB, or `issues/{key}/links/` with kind and target key. Download via `issues/{key}/files/{attachment_uuid}/`. The API authorizes each download.
- GET `activity/` for readable audit events. GET `notifications/?read=false` for the signed-in user's assignments. PATCH `notifications/{id}/` with read=true to acknowledge a notification.

## Reporting semantics

GET `reports/?type=Bug` returns statistics and grouped results. Add `overview=true` to request only statistics, status, creation and resolution dates. GET `participants/` lists reporters and assignees visible to the caller. Day boundaries use UTC. Start and end are inclusive **creation** dates. Resolved-day trends describe that cohort by its current resolution date. A reopened issue clears its current resolution timestamp. Historical changes remain in the audit timeline.

| Metric | Definition |
| --- | --- |
| Open, in progress, reopened | Current exact workflow status |
| Critical | Severity equals Critical |
| High priority | Priority equals High or Highest |
| Overdue | Due before today and outside Resolved, Closed and Rejected |
| Resolution rate | 100 × (Resolved + Closed) / total, zero on empty input |
| Resolution time | Average hours from creation to the current resolution, excluding unresolved rows |
| First response | Average hours to first non-reporter comment, excluding issues without a response |

POST `query/` computes a widget from readable projects. This example counts open bugs by severity.

```json
{
  "source": "bugs",
  "metric": "issues",
  "aggregation": "count",
  "group": "severity",
  "sort": "descending",
  "filters": {"status": "Open"},
  "scope": {"start": "2026-01-01", "end": "2026-12-31"}
}
```

Widget filters and runtime scope are intersected. They accept project, start, end, status, severity, type, priority, reporter and assignee. Use created_day or resolved_day as the group for daily trends. Leave group empty for a scalar. Results are arrays of name and value objects. Supported aggregations are count, distinct, sum, average, minimum and maximum. The last four require resolution_hours or response_hours. Grouping by assignee or reporter uses the display name. The resolved_percent metric uses the rate formula directly.

## Dashboards

POST `dashboards/` with name and optional description. PATCH `dashboards/{uuid}/` with the last **version** and the changes. A stale version returns 409. Reload and reapply changes. A widgets array replaces the whole grid atomically and regenerates child row IDs. Scope filters are session state. The saved config holds the widget's own filters. POST `dashboards/{uuid}/duplicate/` creates an independent private draft. DELETE soft-deletes the dashboard.

The following request saves a widget on a newly created dashboard.

```json
{
  "version": 1,
  "widgets": [
    {
      "title": "Bugs by severity",
      "kind": "Bar",
      "x": 0, "y": 0, "w": 6, "h": 5,
      "config": {"source": "bugs", "metric": "issues", "aggregation": "count", "group": "severity"}
    }
  ]
}
```

The desktop grid has 12 columns and up to 40 widgets. Narrow screens stack widgets and preserve the desktop coordinates. Use a desktop-width grid to drag and resize. Dashboard owners and global editors control publication and named grants. Each grant contains user and edit. Private hides the dashboard from ordinary users. Shared allows published access to named viewers. Workspace allows all active accounts to see published dashboards. Named editors can work on non-private drafts. Data queries always use the viewer's issue and analytics permissions.
