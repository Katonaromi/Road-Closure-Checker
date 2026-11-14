# Verification record — 14 November 2026

Baseline: final repository SRS, all 22 pages read; SPMP 5 pages and Mid Status Report 6 pages read. No unreadable content identified. This is an implementation verification record, not a claim that final SRS acceptance is complete.

Environment: Linux cloud workspace; Node 24.22.1; Java 21.0.13; installed Chromium. Windows commands are documented but were not executed on Windows. Runtime target is Node 22. Browser automation uses desktop 1440×900 and iPhone-sized 390×844 Chromium, not an actual iPhone.

| Check                                              | Actual result                   | Evidence / limits                                                                                                                                                                                                                                            |
| -------------------------------------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `npm test`                                         | PASS, 32 tests                  | publication, exact validation limits, GPS quality/age, 500/600m, snapshot age/failure/background/disabled gating, multi-closure IDs, public projection allowlist; admin transition eligibility and form metadata isolation; public transport/schema failures |
| `npm run build`                                    | PASS                            | TypeScript strict check + Vite assets; public entry 234.70kB, lazy admin 478.48kB; no final bundle-size warning; configured branch also built with a non-secret placeholder key (Maps chunk 154.37kB, no real service call)                                  |
| `npm --prefix functions run build`                 | PASS                            | endpoint and public projection compile                                                                                                                                                                                                                       |
| `CHROMIUM_PATH=/usr/bin/chromium npm run test:e2e` | PASS, 6 tests                   | three scenarios at each viewport: errors/disclosure/admin entry, data/alerts/suppression/privacy, failure/clearing/retry; mocked public service and browser location                                                                                         |
| `npm run test:rules`                               | BLOCKED, no assertions executed | official Firestore Emulator JAR download returns HTTP 403 `Domain forbidden`; retry with writable cache fixed filesystem issue but not network block                                                                                                         |
| Real Firebase/Maps integration                     | NOT RUN                         | no project credentials/restricted map key/deployment supplied                                                                                                                                                                                                |
| Real iPhone 13 Pro Max                             | NOT RUN                         | no physical device available                                                                                                                                                                                                                                 |
| REL-03 50-record restore                           | NOT RUN                         | emulator blocked; seed/export/restore tool and runbook provided                                                                                                                                                                                              |

## Local demo increment (same PR)

- Added `scripts/Start-LocalDemo.ps1` (Windows PowerShell 5.1+) and the shared Node launcher `scripts/local-demo.mjs`. Added isolated ignored demo config, localhost-bound emulators, dependency caching, readiness checks, fixed demo project, guarded six-record fixture and service-tree cleanup.
- `npm test`: **32 passed**, including demo configuration isolation, refusing remote/production seed targets, and six valid fixture records with exactly three active.
- `npm run build` and `npm --prefix functions run build`: **passed** after demo changes.
- `CHROMIUM_PATH=/usr/bin/chromium npm run test:demo`: **2 passed**, desktop and iPhone-sized Chromium in real demo-mode Vite with the exact seed fixture projected into a **mocked** public HTTP response. All three active text cards display, non-active examples are absent, no Maps API request/key is needed, and both widths have no horizontal overflow. Screenshots inspected locally.
- `CHROMIUM_PATH=/usr/bin/chromium npm run test:e2e`: existing **6 passed** after changes.
- Shared launcher run on Linux: dependency installation and Functions compilation **passed**; generated config contains only demo placeholders and the loopback endpoint. Actual Firebase startup was **blocked** at the official Firestore Emulator JAR download (`403 Domain forbidden`). The launcher returned exit code 1, stopped its child services, removed `launcher.lock`, and did not print `LOCAL DEMO READY`. No live public endpoint or live seeding success is claimed.
- Initial launcher trial found an inherited npm default cache pointing outside the writable workspace. The launcher now selects a writable local cache; the retry installed both locked dependency trees successfully.
- No PowerShell executable or Windows machine is available here: the PowerShell wrapper and Windows process-tree shutdown were reviewed but **not executed on Windows**. Actual Windows startup, Auth/Firestore/Functions integration, admin login and mutations remain to be tried using the README one-command workflow on a network that permits emulator downloads.
- `node --check` passed for the new Node launcher/config/seed helper. `git diff --check` passed.

## Coverage and acceptance disposition

FR-01–FR-21 have implementation paths and verification mappings in `IMPLEMENTATION_PLAN.md`. FR-22 and USA-01 are also implemented. Pure business rules and simulated public workflows pass; administrator mutations and boundary authorization are implemented but remain **unverified at runtime** until the emulator suite runs. All Must requirements therefore do not yet have passing acceptance evidence.

The Firestore suite includes allow and deny tests for private reads and every management action, schema limits, server audit requirement, immutable metadata, stale versions, expired approval and edit/close/deletion transitions. This is authored coverage, not passing evidence. Full Auth Emulator/UI workflows and duplicate uncertain-operation recovery still need the local integration trial.

SEC-03/04: code inspection finds location only in the in-memory hook/render/evaluation path, no analytics and no project location payload. Browser checks confirm no coordinates in intercepted public-data requests and no location-named localStorage entries. These checks do not replace full production network/storage inspection or a device retention/permission test.

MAI-01: separate provider adapters/domain/UI modules and contracts are documented. MAI-02: mapping and executable tests exist; owner must attach final STS evidence and GitHub Issue links. No GitHub Issues or external publications were created in this task.

## Remaining STS/device checklist (record expected and actual results)

- VT-01: seed 50 records; pending/rejected/closed/future/expired/deleted excluded; start inclusive/end exclusive; marker/detail parity; observe automatic refresh <=60s and expiration <=5s. Cold basemap/markers <=5s in 19/20 trials with 5 clients, >=10Mbps and <=200ms RTT (PER-01).
- VT-02/07: record iPhone model, OS/Safari/client versions and permission settings; grant/deny/revoke; 100/101m accuracy, 30/31s age and missing metadata. Verify marker removal <=5s, fix memory retention <=30s, disable/hide clears, no location requests in background and no network/log/persistent GPS data. Repeat seeded decisions on laptop.
- VT-03: 499/500/501/600/601m coordinates; multiple IDs, disable/re-enable, dismissal/rearm and new session. Fresh receipt required on return. Snapshot >120s or failed read suspends. Run 20 timed alerts <=2s (PER-03).
- VT-04/05: provisioned Auth Emulator administrator and ordinary account; valid/invalid credentials; submit Pending; invalid fields retain values; approve checked source; reject reason; approved edit withdraws; cancel close/remove; tombstone retains metadata; two-client stale update; disconnect during transaction then retry same ID and verify one record/action. Run 20 acknowledged writes/validation rejections, 19/20 <=3s (PER-02).
- VT-06: run `npm run test:rules`; extend if deployment differs. Verify HTTPS, actual Maps API/referrer restrictions and Firebase IAM. Anonymous GET payload has no private fields. Anonymous/non-admin direct reads/writes denied.
- VT-08: fail each service separately; loader ends/error/retry <=10s, no false write success/no silent offline queue, failed read clears all public data; restore and refresh; map-only failure retains text/admin.
- VT-09: seed/export/empty/restore 50 records, compare IDs/states/dates, <=1 hour. Record weekly export dates and pre-submission export. Link requirement defects/corrective changes in GitHub; track owners and review weekly.
- VT-10: readable states, field errors, Saudi times, confirmation and return controls at desktop and iPhone sizes. Real map pan/zoom and permission dialogs need real services/device.

Risks: credentials/service limits and deployment are not yet configured; authorization Rules have not been compiled by the blocked emulator; backup cadence/performance/iPhone evidence remain outstanding. Do not mark final acceptance complete until each Must scenario has evidence.
