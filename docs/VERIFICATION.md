# Verification record — 14 November 2026

All 22 pages of the final repository SRS were read, alongside the five-page SPMP and six-page Mid Status Report. No unreadable PDF content was found. FR-01–FR-21, FR-22 and applicable quality requirements have implementation/verification mappings in `IMPLEMENTATION_PLAN.md`. Final field/deployment acceptance remains subject to the checks below.

## Actual environments and results

Local workspace: Linux, Node 24.22.1, Java 21.0.13, installed Chromium. GitHub Actions additionally executes the actual source on **Windows with Node 24.13.0 / Temurin Java 26.0.1** and Ubuntu with Node 24.13.0 / Java 21. The Windows entry point is **Windows PowerShell 5.1**. The timeout correction aligns the Functions package and launcher on Node 24. CI now pins npm 11.6.2 as reported on the failing PC.

## Rerun after the 14 Dec 2026 change (no closure dates, driver reports)

All suites were rerun locally (Linux, Node 24, Java 21) after removing closure start/end dates and adding driver reports:

| Check | Result |
| --- | --- |
| `npm test` | **44 passed** (8 files): publication without time window, report validation and grouping key, public projection without dates, demo fixture and report endpoint, startup health. |
| `npm run build` | **Passed**. |
| `npm run test:rules` | **14 passed**, including report privacy and the Open to Handled/Dismissed update rule; start/end are now rejected as extra fields. |
| `npm run test:e2e` | **16 passed**, desktop and iPhone layouts; new tests: closures stay listed with no end date, report form shows threshold progress. |
| `npm run test:demo` | **2 passed**. |
| Live endpoint/SDK smoke | **3 passed**, including the real `submitReport` function (counts 1 to 3, forwarded at 3, 400/405 errors, admin resolves group, new cycle). |
| Live browser smoke | **4 passed**: administrator flow plus "Create closure from reports" at the threshold, and an anonymous report showing 1 of 3. |
| Restore drill | **Passed**: 50 closures, 50 audits, 5 report groups and 10 reports restored and verified (115 documents). |

The tables below record the original runs at the SDD baseline and still describe the earlier date-based behaviour.

CI evidence: [initial Windows/Linux integration run](https://github.com/Katonaromi/Road-Closure-Checker/actions/runs/43607199785) and [expanded live-UI/restore run](https://github.com/Katonaromi/Road-Closure-Checker/actions/runs/43608023440). The PR checks associate every subsequent result with its exact source SHA.

| Check                              | Actual result and limits                                                                                                                                                                                                                                                                                                                                                                                            |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm test`                         | **41 passed** locally; pure publication/time windows, field limits, invalid dates and timestamp ranges, Saudi edit roundtrip, GPS quality/age, proximity/hysteresis, freshness gating, public payload allowlist, demo environment isolation and guarded fixtures.                                                                                                                                                   |
| `npm run build`                    | **Passed**, strict TypeScript and Vite production bundle. Google Maps branch also compiled with a non-secret placeholder key; no live map service call was claimed.                                                                                                                                                                                                                                                 |
| `npm --prefix functions run build` | **Passed**, actual endpoint and public projection compile.                                                                                                                                                                                                                                                                                                                                                          |
| `npm run test:rules`               | **12 passed in CI on Linux and Windows/Java 26**, compiling actual Firestore Rules and testing admin allow/anonymous and ordinary-user deny cases, schema limits, private reads, audits, review transitions, stale versions and deletion.                                                                                                                                                                           |
| Real local demo launcher           | **Passed in CI on Linux and Windows PowerShell 5.1**, with Node 24.13.0 / Java 26.0.1 on Windows. Installs dependencies, builds Functions, starts real Auth/Firestore/Functions, seeds six records, obtains three active public records, serves Vite and shuts down.                                                                                                                                                |
| Live endpoint/SDK smoke            | **2 passed in CI**: actual anonymous HTTP projection, denied direct anonymous database read, admin sign-in/role, create, same-operation retry with one receipt, approval, Approved-to-Pending edit withdrawal, stale-version rejection, close, soft-delete and sign-out denial.                                                                                                                                     |
| Live browser smoke                 | **2 passed on both Linux and Windows CI**, one desktop and one iPhone-sized Chrome layout against the actual running services. Covers administrator sign-in, retained validation errors/draft across navigation, create/review/publication, edit withdrawal, confirmation cancellation, close/remove and sign-out. Windows used the requested Node 24.13.0 / Java 26.0.1 and PowerShell 5.1.                        |
| `npm run test:e2e`                 | **14 passed locally**, desktop and iPhone-sized Chromium with mocked public data and geolocation. Covers loading/error/retry recovery, coordinate-free public requests, local alerts/suppression/rearm deduplication, retained administrator form state, client-side closure expiration without another read, fix expiration, and stop/restart of location watching and data refresh across foreground transitions. |
| `npm run test:demo`                | **2 passed locally and in CI**: actual demo-mode frontend and exact seed fixture with mocked HTTP data; three active text cards, non-active exclusions, no Maps request/key, no horizontal overflow.                                                                                                                                                                                                                |
| REL-03 restore drill               | **Passed on Linux and Windows CI**: exactly 50 closures plus 50 audits exported, emulator emptied, restored and every field compared including IDs, states and timestamp seconds/nanoseconds. Measured restore/equality trial: 1,312 ms including final count check, well below one hour. The Windows smoke runs the same drill.                                                                                    |
| Script syntax / whitespace         | `node --check` and `git diff --check` passed. Launcher is tracked at `scripts/Start-LocalDemo.ps1`; final handoff verifies it in the committed tree and source archive.                                                                                                                                                                                                                                             |

## Windows function-discovery timeout correction

The screenshots establish a failed 10,000 ms backend-discovery attempt while Firestore/Auth and the dashboard continued running. They do not prove the precise hardware/network cause of the import delay; the runtime warning alone is not evidence that Node 24 cannot run the function.

Corrective source uses Node 24 in the Functions engine, pinned CLI 15.36.0 / Functions SDK 7.4.0 / compatible Admin SDK 13.10.0, lazy Admin initialization, guarded local module warm-up, real manifest preflight, 120-second discovery timeout, explicit stream-based function-loading failure detection, persisted emulator logs, and successful HTTP/data/frontend readiness gates. GCP metadata probing is disabled for local-only demo children.

Actual local checks for this correction: both builds passed; **41 tests passed**, including (1) no Admin app initialization/Firestore client load during entry discovery, (2) a real SDK/CLI discovery with an injected 12-second delay that fails at the original 10-second default then succeeds at 120 seconds, (3) ANSI/chunk-split failure-log detection even when the dashboard says ready, and (4) HTTP 404/503, HTML, invalid JSON/data and missing expected fixtures rejected as readiness. Existing privacy/business/UI coverage is retained. The delay exists only in the regression subprocess; no artificial delay is deployed.

The updated launcher passed runtime warm-up and manifest discovery in this Linux workspace, then hit the known network block downloading the new emulator JAR. Therefore live updated-emulator results come from the PR's Windows/Linux CI, which uses Node 24.13.0, npm 11.6.2 and Java 26.0.1 on Windows. Inspect the exact commit's checks; earlier successful runs below establish historical baseline behavior, not a reproduction of the user's hardware. The user's PC itself, antivirus/filesystem cold-load timing and local proxy behavior cannot be retested here.

## Failures found and corrected

- The initial cloud workspace could not download the official emulator JAR (`403 Domain forbidden`). That restriction remains local to this workspace; actual Rules and integration tests were subsequently run successfully in GitHub Actions. No mock backend is substituted by the launcher.
- An inherited npm cache path was unwritable. The launcher now selects a writable cache, forces development dependencies for Vite/CLI/compiler, checks key installed executables, and isolates production Vite/credential variables case-insensitively (including Windows environment semantics).
- Switching public/admin views unmounted the administration component and could discard a retry envelope. The component now stays mounted within the session while hidden; form state is tested across navigation.
- An undismissed alert could duplicate on leaving/re-entering the proximity area. Cards now merge by closure ID; hysteresis and visible deduplication are tested.
- Date parsing could normalize impossible dates and edit inputs truncated sub-minute precision. Strict Saudi input parsing rejects normalized invalid dates, validates the Firestore timestamp range and preserves seconds/milliseconds.
- Live browser checks exposed field errors changing the input's accessible name. Labels now have stable explicit associations and errors are linked through `aria-describedby`; the complete real form workflow passes after correction.

## Exactly what remains unverified or operational

- **The user's own PC**: hosted Windows uses the requested Node/Java versions and PowerShell 5.1, but this is not a test of the user's PATH, local ports, proxy/firewall, filesystem permissions or installed Java vendor. Use the README's one-command startup; no runtime downgrade, Firebase account or Maps key is required for the local text demo.
- **Live accounts/deployment**: no real Firebase project, restricted Maps key, billing/quotas or production IAM/TLS deployment was supplied. Real basemap rendering/panning and Google/Firebase production failure recovery therefore require those accounts. The implementation uses the selected providers and has not been deployed.
- **Actual iPhone 13 Pro Max**: record OS/Safari/client versions, permission settings, field GPS accuracy, denial/revocation and foreground/background behavior. Chromium phone layout/simulated positions do not establish physical iPhone acceptance (POR-01).
- **SRS performance trials**: record 20 cold map opens, 20 writes and 20 timed alerts with the required 50-record dataset, up to five clients, >=10 Mbps and <=200 ms RTT. Emulated functional tests and measured restore speed do not establish PER-01/02/03 under real acceptance conditions.
- **Ongoing operations**: the owner must run/retain protected exports every seven days and before submission; the automated restore drill cannot establish historical backup cadence. Record actual export dates, approved operator identity/IAM and final STS evidence. Attach requirement IDs and corrective changes in GitHub Issues and perform the planned weekly reviews.

No known reproducible functional failure is intentionally deferred. Passing emulator/browser evidence supports the implemented source; final acceptance still needs the real-device, production-service, performance and operational evidence above.
