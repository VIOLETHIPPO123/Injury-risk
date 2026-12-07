# SIDELINED

## Run locally against the dev database

**Never point a local `.env` at production.** Starting the backend changes the database it connects to: Hibernate
updates the tables, and the nflverse jobs write to them. Production's values are set only in Render; locally, use
the team's **dev Supabase project** or a Postgres on your own computer.

1. Copy the example file and fill it in:

   ```bash
   cd backend
   cp .env.example .env
   ```

   - **Dev Supabase project:** get its values from the team privately (not over a public channel).
   - **Local Postgres:** start one with Docker, then use the values below. Sign-in still needs the dev Supabase
     project's `SUPABASE_URL` and `SUPABASE_ANON_KEY`; everything else works with the placeholders.

     ```bash
     docker network create sidelined
     docker run -d --name sidelined-db --network sidelined -p 127.0.0.1:5432:5432 \
       -e POSTGRES_PASSWORD=postgres postgres:17
     ```

     ```
     DB_URL=jdbc:postgresql://localhost:5432/postgres
     DB_USERNAME=postgres
     DB_PASSWORD=postgres
     SUPABASE_URL=https://example.supabase.co
     SUPABASE_ANON_KEY=placeholder
     ```

2. Start the backend from the `backend` folder, which is where it looks for `.env`. It runs at
   http://localhost:8080; http://localhost:8080/health answers `{"status":"ok"}` once it's up.

   ```bash
   ./mvnw spring-boot:run
   ```

3. In another terminal, start the frontend. It runs at http://localhost:5173.

   ```bash
   cd frontend
   npm install
   npm run dev
   ```

`.env` is gitignored, so it never gets committed. Variables exported in your shell take precedence over it.

### Environment variables

| Variable | Where | Default | What it is |
|---|---|---|---|
| `DB_URL` | backend | required | JDBC URL, e.g. `jdbc:postgresql://<host>:5432/postgres?sslmode=require` |
| `DB_USERNAME` | backend | required | Database user |
| `DB_PASSWORD` | backend | required | Database password |
| `SUPABASE_URL` | backend | required | Supabase project URL, no trailing slash |
| `SUPABASE_ANON_KEY` | backend | required | Supabase anon public key |
| `FRONTEND_URL` | backend | `http://localhost:5173` | The only origin CORS allows, and where Google sign-in returns to. No path or trailing slash |
| `PORT` | backend | `8080` | Port to listen on. Render sets it |
| `SCHEDULING_ENABLED` | backend | `true` | `false` turns every scheduled job off (below) |
| `VITE_API_URL` | frontend | `http://localhost:8080` | The backend's address. Read when the frontend is **built**, so changing it means building again |

`backend/.env.example` and `frontend/.env.example` list them too.

### Pause the scheduled jobs

With `SCHEDULING_ENABLED=false` (the `app.scheduling.enabled` property), no scheduled job runs, so the data stays
fixed for the showcase. It doesn't stop an admin's **Refresh player data** button, or the startup load, which only
ever fills tables that are empty.

## Run the container

`backend/Dockerfile` is what Render runs. To build and run it locally, with the settings in `backend/.env`
(the dev database, never production) and the free tier's memory limit:

```bash
cd backend
docker build -t sidelined-backend .
docker run --rm -m 512m -p 8080:8080 --env-file .env sidelined-backend
```

With the local Postgres from above, the container has to reach it by name instead of at `localhost`:

```bash
docker run --rm -m 512m -p 8080:8080 --env-file .env --network sidelined \
  -e DB_URL=jdbc:postgresql://sidelined-db:5432/postgres sidelined-backend
```

Then check it:

```bash
curl http://localhost:8080/health
curl http://localhost:8080/teams
```

`/health` answers before the startup load has finished, so on an empty database `/teams` can be empty for a moment.
The image holds no settings or secrets: `.dockerignore` keeps `.env` out, and everything comes from environment
variables when it starts.

## Deployment

Production runs on [Render](https://render.com) as two services, with the **production Supabase project** for the
database and sign-in. This repo is public: secrets live only in Render, Supabase and GitHub's Actions secrets,
never in a file, a workflow or a log.

A push to `main` (normally a merged pull request) deploys:

| Workflow | Must pass | Then deploys |
|---|---|---|
| `maven.yml` | `build` (the backend's tests) | the backend (`deploy-backend`) |
| `frontend.yml` | `test` (the frontend's tests) | the frontend (`deploy-frontend`) |

Pull requests, other branches and failing tests deploy nothing. The two workflows are separate, so a failing backend
test doesn't hold back the frontend, or the other way round. Each deploy job asks Render for exactly the commit that
was tested. A green deploy job means Render accepted the request; see the result in Render under the service's
**Deploys**. A deploy that fails there leaves the previous version running.

### The Render services

Both are created in the Render dashboard from this GitHub repo, branch `main`. Replace `<backend>` and `<frontend>`
with the service names; check the real addresses in Render, which adds characters to a name that's taken.

| Setting | Backend | Frontend |
|---|---|---|
| Type | Web Service | Static Site |
| Runtime | Docker | - |
| Root Directory | `backend` | `frontend` |
| Build Command | - (uses `Dockerfile`) | `npm ci && npm run build` |
| Publish Directory | - | `dist` (that is, `frontend/dist`) |
| Instance type | Free | - |
| Health Check Path | `/health` | - |
| **Auto-Deploy** | **Off** | **Off** |

### Production environment variables

Backend (Render > the web service > Environment):

| Variable | Value |
|---|---|
| `DB_URL` | `jdbc:postgresql://<pooler host>:5432/postgres?sslmode=require` |
| `DB_USERNAME` | `postgres.<project ref>` |
| `DB_PASSWORD` | The production database password |
| `SUPABASE_URL` | `https://<production project>.supabase.co` |
| `SUPABASE_ANON_KEY` | The production project's anon public key |
| `FRONTEND_URL` | `https://<frontend>.onrender.com`, with no trailing slash |
| `JAVA_TOOL_OPTIONS` | `-XX:TieredStopAtLevel=1`, which roughly halves the start-up time on the free tier |
| `SCHEDULING_ENABLED` | `true`, or `false` to keep the data fixed for the showcase |

Don't set `PORT`; Render does. The database values are the **Session pooler's**: in Supabase, Connect > Session
pooler. Copy the host from there, it can't be guessed. The direct connection doesn't work from Render's network,
because on the free plan it is IPv6 only. The pooler allows 15 connections, so the backend uses at most 5.

Frontend (Render > the static site > Environment):

| Variable | Value |
|---|---|
| `VITE_API_URL` | `https://<backend>.onrender.com` |
| `NODE_VERSION` | `22`, the version GitHub Actions tests with |

After changing a backend variable choose **Save and deploy**. After changing a frontend one choose
**Save, rebuild, and deploy**, because `VITE_API_URL` is built into the site.

### GitHub secrets

In GitHub, Settings > Secrets and variables > Actions > New repository secret. Each value is the Deploy Hook from
that Render service's Settings page. Anyone who has a hook can deploy, so if one leaks, regenerate it there.

| Secret | Value |
|---|---|
| `RENDER_BACKEND_DEPLOY_HOOK` | The web service's deploy hook |
| `RENDER_FRONTEND_DEPLOY_HOOK` | The static site's deploy hook |

Until both are set, the deploy jobs fail with a message that names the missing secret.

### Sign-in on the live site

In the **production** Supabase project, under Authentication > URL Configuration:

- **Site URL:** `https://<frontend>.onrender.com`. Sign-up confirmation emails link here.
- **Redirect URLs:** add `https://<frontend>.onrender.com`. Google sign-in returns here.

It also needs its own Google setup: see [Google sign-in](#google-sign-in-one-time-setup).

### Roll back

1. In Render, open the service > **Deploys**, find the last good deploy and choose **Rollback**. Nothing is rebuilt.
   On the free plan the backend can go back to its two most recent previous deploys.
2. Revert the bad commit on `main` too. Otherwise the next push to `main` deploys it again.

A rollback also brings back that deploy's environment variables. It doesn't undo changes to the database. Roll the
other service back as well if the two no longer fit together. Rolling back keeps Auto-Deploy off, which is how it
should stay.

### Free-tier sleep

Render puts a free web service to sleep after 15 minutes without traffic. The next visitor waits for it to start
again, which can take several minutes at the free tier's 0.1 CPU, and a sleeping backend misses its scheduled jobs.
The static site doesn't sleep, but has no data to show until the backend is up.

**Workaround:** a free [cron-job.org](https://cron-job.org) job requests `https://<backend>.onrender.com/health` with
GET every 10 minutes. `/health` doesn't touch the database. Use GET: a HEAD request gets a 401.

Running all month takes up to 744 of the 750 free hours that **all** free web services in the Render workspace share,
so keep no other free web service there: at 750, Render suspends them until the next month. Render may also restart a
free service at any time, so open the site ahead of the showcase.

## Database and nflverse jobs

On startup Hibernate creates or updates the `teams`, `players`, `profiles`, `roster_entries`,
`user_roster_settings`, `roster_formats` and `roster_format_slots` tables. It loads the 32 teams and the
three roster formats, adding only what's missing, so a restart never duplicates them. A format already in
the table isn't updated from the code; to change one, edit or delete its row.

Each signed-in user has their own roster (`roster_entries.profile_id`) and their own format choice (one
`user_roster_settings` row, added the first time they pick a format; until then they're on ESPN Standard).

**Upgrading a database from before DEV-106:** Hibernate can't add the new `profile_id NOT NULL` column to a
`roster_entries` table that already has rows, because those rows have no owner. Before the first start on
DEV-106, in the Supabase SQL editor run `delete from roster_entries;` (old test data only) and, since nothing
uses it any more, `drop table roster_settings;`.
The `players` table is filled from [nflverse](https://github.com/nflverse/nflverse-data) by `PlayerSyncJob`:
everyone on a team's current depth chart, plus one `DEF` row per team. It runs every Tuesday at 2pm Central,
and at startup if the table is empty (the first start takes a few seconds longer and needs internet access).
Players are matched on `gsis_id`, so a run updates rows in place and never changes an id.
Each run also stores every player's `depth_rank` at their position (1 is the starter), and clears it for anyone no
longer on a depth chart. The team pages lay out only rank-1 players. A nickel back gets no rank, since he isn't in
the base defense. The sync logs any team whose base defense doesn't come to 11 starters.

Right after it, `WorkloadSyncJob` loads the current season's snap counts from nflverse into `workload_entries`
(one row per player per week) and recalculates every player's two snap-count columns from them. It too runs at
startup if its table is empty; that first load is about 12,000 rows, so allow it a minute or two. A player needs
four games before they have an ACWR, on the player page and on the trend chart alike.

A game the player's team played without him is stored as **0 snaps**, from his first game of the season on, so it
counts toward his ACWR (his first game back shows the spike). His team each week comes from nflverse's weekly
rosters, so a traded player's missed games follow the team he was on at the time, and a week he was cut doesn't
count. A team counts as having played a week once that game's snap counts are published, so a game that has just
ended doesn't mark everyone as missing it. A bye has no row. `GET /players/{id}/workload` returns every week from the
player's first game, each `PLAYED`, `MISSED` (0 snaps) or `BYE` (no snaps), and the chart labels them "Out" and "Bye".

An admin can run every job at any time with **Refresh player data** on the Admin page (it asks first), which calls
`POST /admin/players/refresh`: players, then snap counts, injury reports and availability, in that order. The
button only shows for an admin, and the endpoint checks the role itself: a signed-in non-admin gets 403 and a
request with no token gets 401.

**Making an account an admin:** sign in with it once (that creates its `profiles` row), then in the Supabase
Table Editor open `profiles`, find the row whose `id` is the user's id (Authentication > Users lists them by
email) and change `role` from `USER` to `ADMIN`. Reload the app to see the button.

`InjuryReportSyncJob` loads nflverse's weekly NFL injury reports for the current season and the two before it into
`injury_reports` (one row per player per week: injury, game status, practice status). It runs every day at 2am
Central, and at startup (after the players) if the table is empty; that first load is about 15,000 rows. Reports
are matched to players on `gsis_id`. Reports for players not in `players` (mostly ones no longer on a depth chart)
aren't stored; each run logs how many there were.

Right after it, `AvailabilitySyncJob` sets each player's `availability` and `current_injury`:

| Availability | From |
|---|---|
| `IR` | His status in the newest week of nflverse's weekly rosters is `RES` (injured reserve, PUP or non-football injury) |
| `OUT`, `DOUBTFUL`, `QUESTIONABLE` | His game status on the current week's injury report. A rest day or personal matter ("Not injury related") doesn't count |
| `AVAILABLE` | Everyone else, including a player who has just come off IR |

Players on IR drop off the weekly report, so an IR player's latest injury stays **Active** in his injury history.
IR, Out and Doubtful players show an injury tag instead of an ACWR everywhere, sort to the bottom of the risk sort,
are never suggested as starters and never win a comparison. `GET /injuries/latest-report` gives the week of the
newest report (`{ "season": 2026, "week": 13 }`); the player page shows it. nflverse's injury file has no report
dates, so the page names the week. `GET /data-freshness` gives the latest week of snap counts and of injury reports
(`{ "snapsSeason", "snapsWeek", "injurySeason", "injuryWeek" }`), shown under the header of every page but home.

**After upgrading,** the first start fills the new columns once: the player sync runs if no player has a depth chart
rank yet, and the availability job if no player has an availability yet. That start takes a few minutes longer.

### Cleaning up inactive rosters

Each user's `profiles.last_active_at` moves on with their signed-in requests, at most once a day. At startup, a
profile from before this existed gets the current time, so no one counts as inactive the day it ships. An admin's
**Admin** page (in the menu, for admins only; it also holds **Refresh player data**) lists users away longer than a threshold (60 days by
default) with their last-active date, roster size and format.

| Endpoint | What it does |
|---|---|
| `GET /admin/rosters/inactive?days=60` | The list, longest inactive first |
| `DELETE /admin/rosters/{profileId}?days=60` | Deletes that user's roster entries and format choice in one transaction, and writes one row to `admin_audit_log` (who, whose, when, how many entries) |

The delete answers 401 without a token, 403 for a non-admin, 404 for an unknown user and 409 for a user active within
the threshold. It never deletes the Supabase sign-in account (that needs the service-role key, which stays out of the
app) or the profile, so a returning user starts over with an empty roster.

Tests and GitHub Actions don't need any of this: `./mvnw test` uses an in-memory H2 database
(the `test` profile in `backend/src/test/resources/application-test.properties`).

## Frontend design system

Every color, size, space, radius and shadow is a token in `frontend/src/styles/tokens.css`, defined once for light
mode and once for dark. `src/styles/tokens.test.js` fails the build if any other file writes a raw color, or if a
text color misses WCAG AA contrast (4.5:1) on its background in either theme. The shared pieces are in
`src/components/ui`: `PageLayout` (the frame every sub-page uses: the menu, a back link, the title area and the
content width), `Card`, `StatTile`, `Tag`, `Button` (secondary, primary, ghost, danger), `Table` (scrolls inside its
own box on a phone) and `EmptyState`. A new page starts from `PageLayout` and these, not one-off styles.

## Google sign-in: one-time setup

"Sign in with Google" goes frontend → our backend (`GET /auth/google`) → Supabase → Google, then back to
the frontend with the session in the URL fragment. The frontend stores the token exactly like an email
sign-in and removes it from the address bar. A Google user's first request to `/me` creates their profile
as `USER`, and admin promotion and the 403 check work the same as for anyone.

The Google **client secret lives only in Supabase.** It is never in this repo, `.env`, the backend or the
frontend.

1. **Google Cloud Console** (console.cloud.google.com), APIs & Services:
   - OAuth consent screen: set it up (External), with the app name and a support email.
   - Credentials → Create credentials → **OAuth client ID** → type **Web application**.
   - Authorized redirect URIs: `https://<project>.supabase.co/auth/v1/callback`
     (the Supabase project URL, as in `SUPABASE_URL`), once for the dev project and once for production.
   - While the consent screen is in Testing, only its listed test users can sign in. Publish it for the live site.
   - Copy the **Client ID** and **Client secret**.
2. **Supabase dashboard**, in the dev project and again in production:
   - Authentication → Sign In / Providers → **Google**: turn it on, paste the Client ID and Client secret, save.
   - Authentication → URL Configuration → **Redirect URLs**: add `http://localhost:5173`
     (dev project) or the deployed frontend URL (production project).
3. **Backend**: nothing to add for local runs. `FRONTEND_URL` (default `http://localhost:5173`) is where
   Supabase sends the browser back; set it when the frontend runs somewhere else, and add that URL to the
   Redirect URLs above too.
