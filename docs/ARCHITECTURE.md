# SDD starting points

## Modules and contracts

| Module                              | Inputs                                                                  | Outputs / ownership                                                                                                        |
| ----------------------------------- | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `src/domain/rules.ts`               | closure fields, UTC milliseconds, numeric WGS84 coordinates, latest fix | validation error map, publication predicate, fix eligibility, metres, new alerts; no provider/network/storage dependencies |
| `src/services/closures.ts`          | stable `Operation {id,closureId,version,action,input?,reason?}`         | acknowledged atomic transaction or error; `listAdmin()` server-only snapshot                                               |
| `src/services/publicFeed.ts`        | configured public URL                                                   | `fetchPublic()` safe validated public DTOs; HTTP timeout, no cache and no location input                                   |
| `src/domain/management.ts`          | input fields, stored review state/action                                | allowlisted trimmed form input and eligible transition/reason checks; Rules independently enforce these                    |
| `src/services/firebase.ts`          | Vite public config                                                      | Auth/Firestore instances, emulator wiring and 9s deadline helper                                                           |
| `src/services/useFeed.ts`           | foreground flag / explicit refresh                                      | public DTOs, loading/error, monotonic receipt time and server-clock offset; clears on failed reads; 60s refresh            |
| `src/services/useLocation.ts`       | explicit enable and foreground flags                                    | single in-memory validated fix and human-readable status; owns watch, permission observer, expiry timer and cleanup        |
| `src/components/MapPanel.tsx`       | public records and temporary current fix                                | Google map/markers, selection callback, independent map failure/retry                                                      |
| `src/components/AdminPanel.tsx`     | Firebase session/role, retained form values                             | sign-in/out, field errors, protected review/edit actions, stable uncertain operation retry                                 |
| `src/main.tsx`                      | hooks and pure domain rules                                             | public interface, disclosure, session-only suppression and visible alerts; no persistent location storage                  |
| `functions/src/publicProjection.ts` | private stored record and server time                                   | allowlisted active public DTO or null; excludes identities, review notes, version and action metadata                      |
| `functions/src/index.ts`            | anonymous HTTPS GET with no location input                              | `{closures, serverTime}` JSON, no-store; sanitized 503 on database failure                                                 |
| `firestore.rules`                   | authenticated identity/custom claims and atomic transaction             | denies unauthorized/private reads; validates all application writes and immutable audit receipt                            |
| `functions/scripts/manage.mjs`      | trusted operator ADC or local emulator                                  | role grant, local-only fixture, protected export/restore; never bundled into frontend                                      |

## Data boundaries

`closures/{closureId}` contains road/section/reason/source, lat/lng, status, deleted flag, creator, createdAt/modifiedAt, reviewer/reviewReason/verifiedAt, integer version, lastOperation and action. IDs are assigned before first create. New/edit records are Pending; approval/rejection is Pending-only; close is Approved-only; deletion is a tombstone. End time is checked against `request.time` on approval. Reviewer and creator can be the same administrator (SRS Appendix B). Closures have no start or end date (change of 14 Dec 2026): an Approved record stays public until an administrator closes or removes it.

`audit/{operationId}` contains closureId, action, authenticated actor UID, server time and resulting version. It is created in the same transaction as the record, immutable and administrator-only. A transaction first reads its receipt; if already acknowledged, it returns without another write. Otherwise it checks the expected version; Rules independently require version+1, valid transition and matching new audit. Transactions use `maxAttempts: 1` so retry is explicit. Deadlines do not cancel a remote write: the UI reports uncertainty and retains the same envelope for retry.

Public access is through the HTTPS function's explicit projection. All direct Firestore public/ordinary-user reads and all hard deletes are denied. Unapproved/closed/deleted records and internal metadata cannot leak via public queries. Functions Admin SDK bypasses Rules by design and is used only for read projection; operator tooling is a separately trusted provisioning/recovery path. Do not deploy any generic Admin SDK write endpoint.

The app never requests an official road feed, route, navigation or notification delivery service. Google Maps receives map-view requests; GPS is consumed only by the local map renderer/proximity engine. No project network call, analytics, persistent storage or audit contains a live user fix. Firebase Auth may persist its own session; location and alert suppression are not persisted.

## Timing and recovery

- UTC comparisons; Saudi `Asia/Riyadh` display and explicit +03:00 input conversion.
- Server time from each public response calibrates client publication clock; synchronization/latency remain acceptance assumptions. Receipt freshness uses `performance.now()`.
- Public expiry/position quality/alerts checked every 250ms; refresh every 60s while foreground/online. Snapshot failure clears records immediately and prevents new alerts. Alerts suspend after 120s without successful server receipt.
- Position is cleared on expiry, disable, revoked permission, foreground exit and unmount. Foreground return creates a new watch and requests new public data; old receipt is invalidated.
- Haversine distance uses Earth radius 6,371,000m and rounds computational noise to a micrometre before exact 500/600m threshold comparisons. This is numerical stabilization, not a GPS tolerance.
- Service deadlines are 8–9 seconds. Public retries and uncertain admin retries are explicit. A pending uncertain operation prevents conflicting form/actions until resolved. Stale-version rejection permits reloading and a fresh operation.

## Design limits to record in the final SDD

Public endpoint scans Approved records and filters time/deletion server-side, appropriate to the SRS 50-record prototype; larger deployments need indexed lifecycle/publication design and abuse controls. It is a read-only public endpoint with bounded instances, not a private-data transport. Client key restrictions, service IAM, device GPS behavior, browser suspension timing, performance and backup cadence require deployment evidence. No claim of production availability is made.

## Local demo launcher

`Start-LocalDemo.ps1` checks Windows Node/npm and Java prerequisites, then invokes the dependency-free Node orchestrator. `scripts/demo-config.mjs` defines the fixed demo project and loopback endpoint, isolates inherited Vite/credential variables, and generates an ignored env directory. Vite's `ROAD_CLOSURE_ENV_DIR` points only this launch at that directory; normal project configuration is untouched. `local-demo.mjs` checks ports/lock ownership, installs locked packages when needed, builds Functions, starts localhost-only Firebase services, verifies readiness, invokes guarded `seed-demo`, verifies three active public records, then serves the frontend. Child services stop on interrupt or failure; the launcher does not reuse or terminate unrelated listeners.

`functions/scripts/demo-seed.mjs` supplies six fictional records with stable IDs and two driver report groups. `manage.mjs seed-demo` refuses anything except the fixed local project and exact loopback emulator hosts. It provisions only an Auth Emulator administrator and writes fixtures through the trusted Admin SDK. The existing 50-record `seed` command remains available for acceptance/restore drills. Runtime application writes continue through the unchanged Rules-enforced transaction boundary. The small fixture contains three Approved records, one Pending, one Closed and one Rejected, plus one report group at the threshold (3 reports) and one below it (1 report).

## Completion review contracts

`src/domain/time.ts` validates the Firestore timestamp range and strictly parses/roundtrips Saudi local input without normalizing impossible dates or dropping sub-minute precision. Administration labels use explicit `htmlFor`/`id` associations and separate error descriptions. The administration component remains mounted while hidden so navigation cannot discard an uncertain operation envelope; sign-out/identity changes still remove management access. Visible alert state merges by closure ID after hysteresis rearming.

`.github/workflows/verify.yml` runs actual Rules tests and the local launcher on Ubuntu and Windows (Node 24.13.0, Java 26.0.1 on Windows). The `-SmokeTest` switch/`--smoke` argument adds real SDK/HTTP tests, desktop/phone browser workflows against the running services, and `functions/scripts/restore-drill.mjs`. The drill explicitly guards the demo project/loopback hosts before resetting only the test emulator, then validates a 50-record/50-audit export and restore. Normal demo startup does not reset data for the drill or require a browser automation download. CI uses the runner's installed Chrome; developer smoke checks can install Playwright Chromium.

## Windows cold-start discovery correction

The function entry point exports only the HTTPS definition and pure projection logic. `functions/src/store.ts` memoizes dynamic Admin SDK loading/application initialization on the first real request; module discovery initializes no Admin app and loads no Firestore client. A separate guarded local warm-up process loads runtime modules without database requests to warm filesystem caches outside discovery/request timers. The package targets Node 24 and pins Functions SDK 7.4.0 / Admin 13.10.0; CLI 15.36.0 supports that runtime.

`scripts/startup-health.mjs` defines a 120-second discovery budget (official CLI variable uses seconds), ten-minute public readiness budget, valid-public-payload checks, and a streaming failure monitor. The launcher preflights the actual SDK manifest and validates the public HTTPS export. It then supervises both emulator output streams and persists them to `work/local-demo/firebase-emulators.log`. The CLI can remain alive after failed trigger discovery; this is explicitly detected and treated as failed startup. Ready requires valid HTTP JSON, exact expected active fixture IDs, and a responding frontend. The dashboard is never a readiness signal. Normal HTTP execution/client deadlines remain unchanged.

The deterministic regression fixture is a test-only Node preload, never enabled by normal startup or deployed function code. It injects a 12-second entry-module delay: actual CLI discovery fails under its original 10-second default and succeeds with the launcher's 120-second setting. CI additionally uses the reported npm 11.6.2 alongside Node 24.13.0 and Windows Java 26.0.1.

## Driver reports (added 14 Dec 2026)

Anyone can report a road they found closed with the public "Report a closed road" form (road, section/direction, optional note; no account and no location). The form posts to the `submitReport` HTTPS function, which validates the fields and, in one transaction, writes `reports/{id}` and updates `reportGroups/{sha256(road)}` (count, sections, first/last time). When a group reaches `REPORT_THRESHOLD` (3) reports it is forwarded: the administrator panel lists it under "Driver reports". The administrator checks the road and either uses "Create closure from reports" (prefills the closure form; the new record is Pending and goes through normal review) or "Dismiss". Rules let only an administrator read reports and groups, and only allow an Open group to become Handled or Dismissed. A handled or dismissed road starts a new count with its next report. Reports never publish anything by themselves.
