# Road Closure Checker System

Responsive React + TypeScript university prototype built against the approved final SRS. Public users browse demonstration closures without an account; provisioned administrators submit and review records. Google supplies the basemap, not closure information. GPS fixes remain in device memory; alerts are visible only while the page is in the foreground.

Requirements, conflicts and architecture: [implementation plan](docs/IMPLEMENTATION_PLAN.md). Test evidence and remaining acceptance work: [verification record](docs/VERIFICATION.md). Module contracts for the SDD: [architecture](docs/ARCHITECTURE.md).

## One-command local demo on Windows (PR #1)

Your **Node.js 24.13.0** (including npm) and **Java 26.0.1** are supported by the launcher; keep both on PATH. You do not need to downgrade either runtime. The Functions package now also targets Node 24; Java 21+ is supported. Windows PowerShell 5.1 (included with Windows 10/11) is sufficient. Open a new terminal after installation and check `node --version`, `npm --version`, and `java -version`. No Firebase account, Google Maps key, Firebase CLI installation, paid service or manual `.env` setup is required for this local demo. The first launch needs internet access for npm packages and the official Firebase emulator downloads.

Get the PR branch once (Git for Windows is needed for these commands):

```powershell
git clone --branch feat/road-closure-checker-app https://github.com/Katonaromi/Road-Closure-Checker.git
cd Road-Closure-Checker
```

If you already have the repository, fetch/switch to `feat/road-closure-checker-app` and pull its latest changes instead. From that repository directory, start everything with **one command**:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\Start-LocalDemo.ps1
```

Open **http://127.0.0.1:5173** when the terminal prints **LOCAL DEMO READY**. Keep the terminal open; press **Ctrl+C** to stop the demo and its child services. The execution-policy option applies only to this invocation. The script works when the repository path contains spaces and does not need administrator privileges.

The launcher:

1. Checks Node/npm/Java and refuses occupied demo ports, without killing existing processes.
2. Installs locked dependencies on first run or when lockfiles change, builds Functions, and caches downloads under ignored `work/local-demo/`.
3. Writes **only** `work/local-demo/env/.env`; an existing root `.env` is preserved and not loaded by demo mode. Inherited Vite production settings and privileged credential variables are excluded from the demo services.
4. Starts localhost-only Auth (9099), Firestore (8080), Functions (5001) and Emulator UI (4000) using the fixed `demo-road-closure` project.
5. Waits for `http://127.0.0.1:5001/demo-road-closure/us-central1/publicClosures`, seeds six fictional records, checks that exactly three active public closures are returned, then starts Vite on port 5173. Failed services never produce a ready message.

The text view shows **DEMO - King Fahd Road**, **DEMO - Prince Mohammed Road**, and **DEMO - Corniche Road**, all explicitly fictional and labeled as demonstration data. Three extra records illustrate Pending, Closed and Rejected states and remain unpublished. Two driver report groups are seeded: **DEMO - Abu Bakr Al-Siddiq Road** has 3 reports and appears under Driver reports in the administrator panel; **DEMO - Dhahran Street** has 1 report and stays below the threshold. Google Maps is intentionally unconfigured; the full textual closure details remain usable. Data is temporary and is reseeded on each launch. Closures have no start or end date: they stay public until an administrator closes or removes them. This does not simulate an official road feed.

For the administrator workflow, open **Administrator** and use the local-only account `admin@example.test` / `Local-demo-only-123!`. Pending records can be reviewed/approved; edits, close and removal use the same Firestore Rules and transactions as the application. These credentials exist only in the Auth Emulator. Emulator UI: **http://127.0.0.1:4000**.

### Windows Functions discovery timeout

The earlier release used Firebase's default **10-second function discovery deadline**. Slower first-run module/file loading can exceed that deadline even while the dashboard says “All emulators ready”. That dashboard message does not prove `publicClosures` loaded. A Node runtime mismatch warning by itself does not establish the cause of a discovery timeout.

The launcher now uses pinned **firebase-tools 15.36.0**, **firebase-functions 7.4.0**, and compatible **firebase-admin 13.10.0**, with Functions targeting **Node 24**. It warms local runtime imports without database calls, checks the actual SDK function manifest before starting the emulators, and sets **`FUNCTIONS_DISCOVERY_TIMEOUT=120` (seconds)** for the CLI. Function discovery itself does not initialize an Admin app or load the Firestore client. Admin initialization happens lazily when an actual request needs the database. Local-only processes skip GCP metadata-server detection because the demo never needs a cloud account.

Allow several minutes for a cold first run: packages, the updated emulator JAR/UI, antivirus scanning and Java startup can all take time. After the preflight check, public endpoint readiness has a **10-minute overall budget**, with progress messages every 15 seconds. The launcher requires a successful JSON response, then the three exact active demo record IDs, and a responding frontend before it prints **LOCAL DEMO READY**. HTTP 404/503, HTML from a dashboard, missing seed data, or a logged function-loading error cannot produce that message. A function-loading error stops this launch and is saved to **`work/local-demo/firebase-emulators.log`**.

For exceptionally slow machines, before the normal startup command you may set `$env:ROAD_CLOSURE_DISCOVERY_TIMEOUT_SECONDS="180"`. Supported values are 30–600 seconds; the default 120 normally needs no manual configuration. This is a startup/discovery budget, not an increase to normal user request timeouts. An import/syntax/dependency error must be corrected, not hidden by an unlimited wait.

If retrying after the old failed release, stop its terminal/emulators first and use a freshly extracted updated ZIP. The launcher installs the exact updated lockfiles; do not install a separate global Firebase CLI or edit `node_modules` by hand. If it still fails, the useful diagnostics are the complete launcher output, `work/local-demo/firebase-emulators.log`, and `firebase-debug.log` from the updated folder.

Troubleshooting:

- Missing prerequisites: ensure Node 24, npm, and Java 21+ are on PATH, then reopen PowerShell. Node 24.13.0 and Java 26.0.1 are accepted. Java must be visible to `java -version`.
- Ports in use: stop a previous Vite/emulator/demo terminal before retrying. Ports checked are 4000, 4400, 4500, 5001, 5173, 8080, 9099 and 9150.
- An interrupted/crashed launcher may leave `work/local-demo/launcher.lock`. After confirming its services have stopped and the ports are free, remove that file and rerun the command. Normal shutdown removes it automatically.
- Network/download failure: the launcher prints the actual error and stops its services. Permit the official npm registry and Firebase emulator artifact source (`storage.googleapis.com`) on your network, then retry. It does not replace Firebase with a mock server.
- To reinstall dependencies, remove the `*-dependencies.sha256` files under `work/local-demo/` and rerun. Existing downloads are cached. Stop the launcher first.
- The shared launcher also runs as `npm run demo` after Node and Java are installed. The PowerShell entry point adds Windows prerequisite checks; it does not require PowerShell 7.

For the complete live local acceptance smoke test, first run `npx playwright install chromium`, then `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\Start-LocalDemo.ps1 -SmokeTest`. This starts real emulators and Vite, checks the actual public endpoint and administrator transactions, drives the actual browser UI at desktop/phone widths, and runs the 50-record export/empty/restore drill before stopping services. **SmokeTest resets the fixed local emulator dataset**; normal startup does not run the acceptance drill. No live Firebase project is touched.

Demo-specific browser checks: `npm run test:demo` (install Playwright Chromium first as described below). They exercise demo mode and the exact seed fixture with a mocked public response at desktop/phone widths; they do not establish a successful live emulator startup. Actual results and environment limits are in `docs/VERIFICATION.md`.

## Windows prerequisites

- Windows 10/11, Git for Windows, VS Code or another editor.
- **Node.js 24.13.0** with npm works for the local demo. Both the launcher and Functions package now target **Node 24**, avoiding the previous Node 22/24 fallback. Verify `node --version` and `npm --version` in PowerShell.
- **Java 21 or newer** on PATH for Firestore Emulator; **Java 26.0.1 is accepted**. Verify `java -version`.
- Chrome/Edge for desktop; Safari on the team's iPhone 13 Pro Max for actual GPS acceptance. Browser geolocation requires localhost or HTTPS; opening a PC's plain HTTP LAN address on an iPhone does not qualify.
- Internet for npm, emulator/browser downloads and Google Maps. Production needs a Firebase project with Firestore, Email/Password Authentication, Functions access/billing, and a Google Cloud project with billing and Maps JavaScript API enabled.

## Install and start (PowerShell)

```powershell
git clone https://github.com/Katonaromi/Road-Closure-Checker.git
cd Road-Closure-Checker
npm ci
npm --prefix functions ci
Copy-Item .env.example .env
```

Edit `.env` with your Firebase **web app** configuration, restricted browser Maps key, and public endpoint URL. Do not paste a service-account private key or password into `.env`; all `VITE_` values are public in the browser bundle. Restart Vite after changing environment variables.

```powershell
npm run dev
```

Open `http://localhost:5173`. Without configuration the app shows explicit service errors and retry controls; it does not invent successful service responses or silently substitute sample data. `npm run build` produces `dist/`; `npm --prefix functions run build` compiles the endpoint.

## Firebase and Google Maps configuration

1. Create a Firebase project, register a web app and create Firestore. Set the four `VITE_FIREBASE_*` values from that web app. Enable **Email/Password** in Authentication; there is no public registration flow.
2. In Google Cloud enable **Maps JavaScript API**. Restrict the browser key by API and HTTP referrer (your HTTPS hosting origin and explicitly allowed localhost origin). Set quotas/budget alerts. Restrict the Firebase web API key to necessary Firebase APIs as documented by Firebase; ensure authorized Auth domains match the application origin. Web API keys identify an app; authorization is enforced separately by Auth claims and Rules.
3. Production: use HTTPS hosting and standard Google/Firebase TLS endpoints (TLS 1.2+). Keep privileged credentials out of Git. The trusted function uses its runtime service identity. Operator scripts use Application Default Credentials or a service-account file stored outside the repository with minimum necessary IAM.
4. Deploy only after reviewing the rules and running the emulator tests below:

```powershell
npx firebase login
npm --prefix functions run build
npx firebase deploy --project YOUR_PROJECT_ID --only firestore,functions
```

5. Set `VITE_PUBLIC_CLOSURES_URL` to the printed `publicClosures` URL (default `us-central1`). The GET endpoint intentionally permits anonymous reads/CORS and exposes only active public fields. It never accepts a user location. No public client can read Firestore management records directly.
6. Create a team user in Firebase Authentication. Grant its custom claim through the trusted operator script; **a signed-in account alone has no management rights**:

```powershell
$env:GCLOUD_PROJECT="YOUR_PROJECT_ID"
# Configure ADC with your approved Google Cloud tooling, or point to a key OUTSIDE this repo:
$env:GOOGLE_APPLICATION_CREDENTIALS="C:\secure\operator-service-account.json"
cd functions
node scripts/manage.mjs admin EXISTING_FIREBASE_AUTH_UID
cd ..
```

Sign out/in to refresh the claim. Client users cannot grant themselves roles. Do not use emulator users/keys in production. Remove operator credential environment variables when finished.

7. Build and host the client:

```powershell
npm run build
npx firebase deploy --project YOUR_PROJECT_ID --only hosting
```

Deployment is an operator step; it was not performed in this task. Use the HTTPS Hosting URL on iPhone. Never expose the local emulators to the public internet.

## Manual emulator setup (50-record acceptance dataset)

The one-command launcher above is the easiest way to try the app. For a manually controlled 50-record acceptance dataset, stop the launcher first and use a separate `.env` for local development (all keys below are **emulator placeholders**):

```dotenv
VITE_FIREBASE_API_KEY=demo-key
VITE_FIREBASE_AUTH_DOMAIN=demo-road-closure.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=demo-road-closure
VITE_FIREBASE_APP_ID=demo
VITE_GOOGLE_MAPS_API_KEY=
VITE_PUBLIC_CLOSURES_URL=http://127.0.0.1:5001/demo-road-closure/us-central1/publicClosures
VITE_USE_EMULATORS=true
```

A real restricted Maps key is still needed for the basemap; otherwise the textual view works. In PowerShell terminal 1:

```powershell
npm run emulators
```

Terminal 2, repository root:

```powershell
$env:FIRESTORE_EMULATOR_HOST="127.0.0.1:8080"
$env:FIREBASE_AUTH_EMULATOR_HOST="127.0.0.1:9099"
$env:GCLOUD_PROJECT="demo-road-closure"
cd functions
node scripts/manage.mjs seed
cd ..
npm run dev
```

The seed command refuses to run unless both emulator variables are set. It provisions a local-only administrator `admin@example.test` / `Local-demo-only-123!` and 50 demonstration records covering review states and deleted records, plus 5 driver report groups. Seeding uses the trusted Admin SDK; application writes use Rules-enforced client transactions. Emulator UI: `http://127.0.0.1:4000`. Local emulator data resets when stopped unless you explicitly export/import it. Remove emulator variables before using production operator tools.

## Try the workflows

- Public: open the map anonymously; pan/zoom; select a marker or read the closure cards. Check road, affected section, reason, source, verification time and Demonstration data label. Refresh requests the server; closed or removed records disappear on the next refresh. Use "Report a closed road" to send an anonymous report; after 3 reports for the same road it appears under Driver reports for the administrator, who can create a Pending closure from it or dismiss it. Empty data and failed reads have different messages. The textual view remains usable during a map-only outage.
- Location: choose **Use my location**, read the disclosure, then continue to the browser permission prompt. Denial leaves manual browsing available. Only fixes with accuracy 0–100m and age 0–30s are accepted. Disable location to clear the fix and stop requests. Google may infer the viewed area from map use; the project backend never receives the fix.
- Alerts: disabled by default. Enable explicitly, approve location use and keep the tab visible. With a fresh snapshot and good fix, a point at most 500m away produces a dismissible alert with ID and approximate straight-line distance. It does not establish route relevance. A dismissed alert stays suppressed until a good fix is more than 600m away or the client session restarts. Leaving the foreground clears the fix/stops watching; returning requires a new fix and server refresh.
- Administration: open **Administrator**, sign in using a provisioned role-bearing account, enter the required fields and Saudi local dates. Submit creates Pending and a unique ID. Inspect source/metadata; approve to make an in-window record public, or supply a reason and reject. Editing a Pending/Rejected/Approved record returns it to Pending; editing Approved withdraws it. Closed/deleted records cannot be edited. Close/Remove require confirmation; Cancel changes nothing. Removed records remain visible as protected tombstones.
- Concurrency: load the same record in two browser sessions, edit/save in one, then save the old version in the other. The stale update must fail; reload and review before resubmitting. An uncertain write retains its operation ID and record ID. **Retry same operation** checks the immutable audit receipt and cannot create a duplicate. Never treat a timeout as evidence the write did not commit. Transactions do not queue offline writes.

## Automated checks

```powershell
npm test
npm run build
npm --prefix functions run build
npm run test:rules
npx playwright install chromium
npm run test:e2e
```

- `npm test`: pure publication, validation, GPS, proximity/hysteresis and safe public projection tests.
- `npm run test:rules`: starts Firestore Emulator and tests valid admin operations plus denied anonymous/non-admin requests, reads of protected data, unreviewed publication, forged input, missing audit, stale versions and hard deletion. Uses `demo-road-closure`; no real project credentials required. Requires a downloadable emulator JAR and Java 21+. These tests now run in CI on Linux and Windows, including Node 24.13.0 / Java 26.0.1; consult the PR checks for the exact commit results.
- `npm run test:e2e`: starts Vite and tests desktop and iPhone-sized Chromium with mocked public data and simulated geolocation. Covers permission disclosure, alerts, suppression, request payload minimization and read-failure recovery. These are **not** actual Safari/iPhone or real Maps/Firebase integration tests. Stop a manually running Vite server first so the test runner controls its test-only endpoint setting. If Chromium is already installed, set `$env:CHROMIUM_PATH="C:\path\to\chrome.exe"` instead of downloading Playwright Chromium.

If a restricted environment prevents caches, choose writable directories in PowerShell before invoking npm/Firebase:

```powershell
$env:npm_config_cache="$PWD\work\npm-cache"
$env:XDG_CONFIG_HOME="$PWD\work\firebase-config"
$env:FIREBASE_EMULATORS_PATH="$PWD\work\firebase-emulators"
```

A blocked `storage.googleapis.com` emulator download needs network access to the official artifact source; the Rules suite cannot run without it. Use a permitted Windows environment rather than assuming the suite passed.

## Backup and restore (REL-03)

The database owner must run and retain a **protected** export at least every seven days during implementation and before final submission. Exports include administrator IDs and internal review notes: never commit or publish them. This tool exports only `closures` and `audit`, which contain no live user fixes. Configure ADC/IAM for the intended project as above; for local trials retain emulator host variables instead. From `functions/`:

```powershell
node scripts/manage.mjs export ../backups/weekly.json
# First restore into a fresh isolated test project or emulator:
node scripts/manage.mjs restore ../backups/weekly.json
```

Restore preserves document IDs and Firestore timestamp seconds/nanoseconds and reads every restored document back for equality verification. It upserts exported records and does not remove unrelated target records. On production it additionally requires `$env:CONFIRM_RESTORE` to equal `$env:GCLOUD_PROJECT`; review the target before setting it. Use approved encrypted backup storage and least-privilege IAM. Firebase managed export/import to Cloud Storage is an alternative when configured, but include both collections.

Acceptance drill: seed the 50-record emulator dataset, export, stop/restart the emulator with empty data, restore, record duration and the script's equality result. Require 50 records with matching IDs/states/dates and completion within 1 hour. Schedule weekly runs via Windows Task Scheduler under the approved operator identity and record export dates. The CI smoke test runs this drill in an empty test emulator and verifies all fields, including timestamp nanoseconds. Production backup credentials and the historical weekly backup cadence remain the database owner’s responsibility.

## Remaining acceptance work

See `docs/VERIFICATION.md` for actual results. Before final acceptance: review the passing Rules and live-emulator admin workflow checks on this PR; verify restricted Maps key, real Google/Firebase integration, production TLS/IAM; run 20 cold map opens and writes under SRS network conditions and 20 timed alert trials; perform iPhone 13 Pro Max GPS/permission/background tests and the 50-record restore drill. Record OS/browser/client versions, inputs and evidence. Link failures and corrective changes to requirement IDs in GitHub Issues; review weekly as required by the project plan.
