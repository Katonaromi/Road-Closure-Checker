# Road Closure Checker System

Responsive React + TypeScript university prototype built against the approved final SRS. Public users browse demonstration closures without an account; provisioned administrators submit and review records. Google supplies the basemap, not closure information. GPS fixes remain in device memory; alerts are visible only while the page is in the foreground.

Requirements, conflicts and architecture: [implementation plan](docs/IMPLEMENTATION_PLAN.md). Test evidence and remaining acceptance work: [verification record](docs/VERIFICATION.md). Module contracts for the SDD: [architecture](docs/ARCHITECTURE.md).

## Windows prerequisites

- Windows 10/11, Git for Windows, VS Code or another editor.
- **Node.js 22 LTS** and npm (Functions runtime is Node 22). Verify `node --version` and `npm --version` in PowerShell. This task also compiled successfully on Node 24; use 22 for deployment parity.
- **Java JDK 21** on PATH for Firestore Emulator. Verify `java -version`.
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

## Local Firebase workflow without production credentials

Use a separate `.env` for local development (all keys below are **emulator placeholders**):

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

The seed command refuses to run unless both emulator variables are set. It provisions a local-only administrator `admin@example.test` / `Local-demo-only-123!` and 50 demonstration records covering review states, future, expired and deleted records. Seeding uses the trusted Admin SDK; application writes use Rules-enforced client transactions. Emulator UI: `http://127.0.0.1:4000`. Local emulator data resets when stopped unless you explicitly export/import it. Remove emulator variables before using production operator tools.

## Try the workflows

- Public: open the map anonymously; pan/zoom; select a marker or read the closure cards. Check road, affected section, reason, source, Saudi times, verification and Demonstration data label. Refresh requests the server; expired records disappear locally within the 1-second acceptance sweep (actual tick 250ms). Empty data and failed reads have different messages. The textual view remains usable during a map-only outage.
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
- `npm run test:rules`: starts Firestore Emulator and tests valid admin operations plus denied anonymous/non-admin requests, reads of protected data, unreviewed publication, forged input, missing audit, stale versions and hard deletion. Uses `demo-road-closure`; no real project credentials required. Requires a downloadable emulator JAR and Java 21. Do not accept the security implementation until these tests pass on your machine.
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

Acceptance drill: seed the 50-record emulator dataset, export, stop/restart the emulator with empty data, restore, record duration and the script's equality result. Require 50 records with matching IDs/states/dates and completion within 1 hour. Schedule weekly runs via Windows Task Scheduler under the approved operator identity and record export dates. This task could not perform the drill because the emulator download was blocked; it cannot establish historical backup cadence.

## Remaining acceptance work

See `docs/VERIFICATION.md` for actual results. Before final acceptance: run Rules tests and full emulator admin workflow; verify restricted Maps key, real Google/Firebase integration, production TLS/IAM; run 20 cold map opens and writes under SRS network conditions and 20 timed alert trials; perform iPhone 13 Pro Max GPS/permission/background tests and the 50-record restore drill. Record OS/browser/client versions, inputs and evidence. Link failures and corrective changes to requirement IDs in GitHub Issues; review weekly as required by the project plan.
