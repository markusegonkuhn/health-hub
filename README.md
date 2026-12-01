# Health Hub

A cardiovascular dashboard (PWA) that answers four questions from wearable and home
measurements, using only markers with solid evidence behind them. Host it yourself for one
person, or run it for a group with invitations:

1. **How is my heart doing?** Home blood pressure (ESH protocol), resting heart rate, heart
   rhythm (premature-beat pattern from Polar H10 RR intervals), body weight, lipids and glucose.
2. **How fit am I right now?** VO2max (Åstrand-Rhyming cycle test with the H10, otherwise
   estimated from resting and maximum heart rate), heart rate recovery after exercise (HRR60),
   weekly activity against the WHO targets.
3. **Is something off?** An early warning when several night signals (resting heart rate, HRV,
   skin temperature, respiratory rate) deviate from *your own* normal at the same time, plus sleep
   duration and regularity.
4. **How am I developing over months?** Long-term comparisons against your own baseline and
   against absolute risk limits.

Each question is answered with one sentence and a traffic light; the details show the values,
the thresholds and, where there is one, the study behind them. Night values are judged against
your own normal range; blood pressure, lipids, fitness and activity against fixed limits. Most
limits come from guidelines and studies, a few (such as the 45-minute sleep deficit) are our own.

<p>
  <img src="docs/screenshots/01-today.png" width="200" alt="Today: four answers with a traffic light each">
  <img src="docs/screenshots/02-answer-details.png" width="200" alt="Details of one answer: values, limits and sources">
  <img src="docs/screenshots/04-trends.png" width="200" alt="Trends against your own normal range">
  <img src="docs/screenshots/05-h10-session.png" width="200" alt="Polar H10 recording: beat-to-beat intervals and Poincaré plot">
</p>

<sub>Screenshots with invented demo data (`npm run seed:demo`, see below).</sub>

> **Not a medical device.** Health Hub is for self-observation. It does not diagnose anything.
> If something looks unusual, talk to a doctor.

**Don't want to host it?** There is a hosted instance at
[health.markus-egon-kuhn.de](https://health.markus-egon-kuhn.de), open to a small group by
invitation. Request one on its start page.

The user interface is available in **English** and **German**. It follows the browser language
(English for anything other than German) and can be switched under *Connections*.

## Why I built this

Whoop is honestly way too expensive for what I wanted. And Google Health Premium is too, at least for information I don't really need. I already had a Fitbit Air, a Polar H10 and a blood pressure monitor at home. So the data was there anyway.

What I was missing were clear guidelines on a big level. Is my heart doing fine, how fit am I, is something off right now, and where am I heading over the next months? Four questions, answered with what the studies actually back up. The night values are compared with my own normal range, the rest with the usual limits.

So we built it for me first. Since it might help others with the same devices, it's open source now. If you use it or want to add a device, just open an issue or a pull request. Happy about that.

## Data sources

| Source | How | Data |
|---|---|---|
| Fitbit (tested with Fitbit Air) | Google Health API (OAuth), hourly sync | Resting heart rate, HRV, sleep, skin temperature, SpO2, respiratory rate, steps, workouts |
| Polar H10 chest strap | Web Bluetooth straight from the PWA (Chrome on Android or desktop) | Heart rate, RR intervals → RMSSD, rhythm, HRR60, cycle test |
| Blood pressure monitor | Photo of the display, read by the Claude API and always confirmed by you; or typed in | Systolic, diastolic, pulse |
| Manual entries | Forms in the app | Body weight, lab results, day tags (alcohol, late training, …) |

The reasoning behind every metric and threshold, with sources, is in
[docs/concept.md](docs/concept.md) and [docs/auswertung.md](docs/auswertung.md) (German).

## Stack

Angular 22 (standalone components, signals, PWA) · Node.js / Express / TypeScript ·
MongoDB (Mongoose) · JWT auth for a single owner account.

```
server/    Express API: modules/<feature>/{router,controller,service}.ts, pure math in utilities/
frontend/  Angular PWA: thin components, logic in core/services, pure functions in core/helpers
docs/      Concept and evidence notes
```

## Getting started

Requirements: Node.js ≥ 22.22, MongoDB, Chrome for the H10 features.

```bash
npm install && npm run install:all
cp server/.env.example server/.env   # set JWT_SECRET (openssl rand -hex 48), OWNER_EMAIL, OWNER_PASSWORD
npm start                            # PWA on :4200, API on :4330 (proxied under /api)
npm test                             # backend unit tests
```

To look around without devices, fill a separate demo database with ~200 days of invented data
and point `MONGO_URI` at it (the script refuses any database whose name lacks `demo`):

```bash
cd server && MONGO_URI=mongodb://127.0.0.1:27017/healthhub_demo npm run seed:demo
```

Then sign in with `demo@example.com` and the password the script prints (`DEMO_PASSWORD` to change it).

The server refuses to start without a random `JWT_SECRET` of at least 32 characters.
The owner account is created on first start from `OWNER_EMAIL` / `OWNER_PASSWORD`. The year of
birth for the age-based fitness thresholds is set in the app under *Connections → Account*.
All settings are documented in [server/.env.example](server/.env.example).

### Self-hosted or hosted for others

`REGISTRATION_MODE` decides who may sign in:

| Mode | For | Sign-in |
|---|---|---|
| `owner` (default) | self-hosting for yourself | only `OWNER_EMAIL` |
| `invite` | a small group | Google addresses the owner invites under *Connections → Invitations* |
| `open` | a public instance | anyone with a verified Google account |

In `invite` and `open` mode, visitors see a landing page with both ways in: request an
invitation (the owner sees new requests on *Today* and invites with one tap, then sends a
prepared email) or host it yourself. Unanswered requests are deleted after 90 days.

Every account only ever sees its own data. Members accept a health data consent before the app
opens (Art. 9 GDPR), and can download all their data or delete their account with everything in
it at any time. Set `IMPRINT_URL` and `PRIVACY_URL` before you let others in.

While your Google Cloud project is in *Testing*, Google only lets in the test users you list in
the console (up to 100), and their Fitbit authorisation expires after 7 days. `open` only makes
sense once Google has verified the app for the Health API scopes. The time zone (`TZ_NAME`)
applies to the whole instance.

### Fitbit via the Google Health API (optional)

The old Fitbit Web API was shut down in November 2026; data now comes through Google.
You need your own Google Cloud project:

1. Create a project and enable the **Google Health API** (`health.googleapis.com`).
2. OAuth consent screen: type *External*, status *Testing*, add your Google account as a test user.
3. Create an OAuth client of type *Web application* with the redirect URI
   `<APP_URL>/api/google-health/callback` (locally `http://localhost:4200/api/google-health/callback`).
4. Put `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` into `server/.env`.
5. Sign in to the Google Health app once, then connect under *Connections* in the PWA.

In testing mode Google expires the refresh token after 7 days; the PWA then asks you to
reconnect. Raw API responses are archived per source and day, so metrics can be recomputed later.

### Polar H10

Open *H10*, put on the strap (moisten the electrodes), connect and pick a session type
(training, rest, morning measurement, cycle test). The screen stays on while recording (Wake
Lock), and only the app in the foreground holds the strap, so it can be shared with a second app.
Web Bluetooth works in Chrome on Android and desktop, not on iOS.

### Blood pressure from a photo (optional)

With `ANTHROPIC_API_KEY` set, the server reads the monitor's display from a photo (model
`ANTHROPIC_MODEL`, default `claude-opus-5-5`). The result is only a suggestion and is always
confirmed in the app. Without a key, values are typed in by hand. Only the owner (admin) can use
it: members type their values, so their health data never goes to an outside service.

## API

All endpoints except login and `/api/account/instance` live behind the JWT and are filtered by user.
Members without the current consent only reach `/api/auth` and `/api/account`.

| Prefix | Purpose |
|---|---|
| `/api/auth` | Login (password or Google), current user, sign out everywhere |
| `/api/account` | Instance info, profile, consent, export, account deletion |
| `/api/invitations` | Invitations (admin, invite mode) |
| `/api/access-requests` | Public request form; listing, inviting, declining for the admin |
| `/api/status` | The four answers with level, sentence and facts |
| `/api/blood-pressure` | Measurements, photo recognition, ESH weekly summary |
| `/api/polar-sessions` | H10 recordings with RR intervals and derived summary |
| `/api/google-health` | Connection status, OAuth, manual sync |
| `/api/metrics` | Metrics with personal normal range, early warning |
| `/api/history` | Trends, day view, workouts |
| `/api/load` | Training load against recovery |
| `/api/journal` | Day tags and their effect on the following night |
| `/api/body-weight` · `/api/lab-results` | Manual entries |

## Translations

Every user-facing string lives in `frontend/src/app/core/i18n/translations.<lang>.ts`; the backend
only returns `{ errorKey }`. The German catalogue defines the keys and the compiler checks that
every other catalogue has exactly the same ones. Adding a language means adding one file and
registering it in `i18n.service.ts` and `language.helper.ts`.

## Security

- Registration only as `REGISTRATION_MODE` allows (see above). An account stays bound to the Google
  account that first used it. Passwords are hashed with bcrypt, login is rate limited.
- Sessions are HS256 JWTs (`JWT_EXPIRES_IN`, default 30 days). *Sign out* ends the sessions on
  every device.
- Both OAuth flows are bound to the browser that started them (cookie nonce in the signed state,
  PKCE), the Fitbit connection also to the signed-in account. No link ever carries a session token.
- The API binds to `127.0.0.1` by default and expects a reverse proxy in front (`TRUST_PROXY=1`).
  Only set `HOST=0.0.0.0` if nothing else is in front, and then `TRUST_PROXY=0`.
- Helmet with a strict Content Security Policy, CORS allowlist, request size limits.
- Uploaded photos are checked by their bytes, stored under generated names, deleted together with
  their reading, and removed after a day if no reading was saved for them.
- The Google refresh token is stored unencrypted in MongoDB, so keep the database local and
  not reachable from outside.

Found a security issue? Please open a private security advisory on GitHub instead of a public issue.

## Privacy

Health data is special-category data under GDPR (Art. 9). The PWA makes no third-party requests,
has no analytics and ships its fonts itself. Measurements are never logged; unknown provider
responses are logged as field names only. The only external
services are the Google Health API and, if enabled, the Claude API for photo recognition.
Blood pressure photos are stored in `server/data/` (gitignored).

## Backups

`scripts/backup.sh` writes a gzipped `mongodump` archive of the database and a tarball of the
photos, and deletes archives older than `BACKUP_RETENTION_DAYS` (default 7), so a deleted account
also disappears from the backups within a week. Run it nightly from cron; set `MONGO_CONTAINER`
if MongoDB runs in Docker. The restore commands are at the top of the script.

## Deployment

Any Node host with MongoDB and a reverse proxy works. The repository contains two scripts for a
PM2 setup: `update.sh` runs on the server (pull, `npm ci`, build, `pm2 restart`), and
`deploy-remote.sh` pushes and then runs it over SSH. Copy `deploy.env.example` to `deploy.env`
(gitignored) and fill in your server.

## License

[MIT](LICENSE)
