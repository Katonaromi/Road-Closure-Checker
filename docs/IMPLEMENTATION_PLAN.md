# Approved baseline and implementation plan

Authority: repository `Road_Closure_Checker_SRS_Group_1_Final#.pdf` (22 pages). Context: SPMP (5 pages), Mid Status Report (6 pages). All pages extracted successfully with pdftotext; no unreadable PDF content identified. Uploaded assignment handouts are not instructions to the application or substitutes for the approved SRS.

## Conflicts resolved before implementation

- Original SPMP Weeks 2/4/8 milestones and Week 13 final delivery conflict with SRS course dates; Mid Status Report explicitly supersedes these with Weeks 13/15/16/17 milestones.
- SPMP mentions user data and a notification service. SRS SEC-03 prohibits live user location collection and limits fixes to memory for 30 seconds; use local foreground visual alerts and no user database.
- SPMP permits alternate services/tolerance. SRS fixes Google Maps, Firestore, Firebase Auth, exact 500/600m boundaries and accuracy/age limits; no substitution or relaxed thresholds.
- User's React/TypeScript web direction fits SRS, which leaves packaging to design. iPhone Safari requires HTTPS and foreground operation.

## Architecture and trust

React components render state; pure domain functions decide validation/publication/location/proximity. Firebase adapter handles auth and versioned transactions. Google Maps adapter only renders markers. Location hook owns a single in-memory fix and stops on foreground exit. Public HTTP Cloud Function queries management records using server time, returns only explicit public fields, and never accepts coordinates. No public direct Firestore access: Firestore cannot hide individual fields in a readable document and time-window queries must not expose future/private records. Admin transactions are enforced by Firestore Rules, not UI checks. No service account goes into the frontend.

Collections: `closures/{id}` holds input, status, creator/reviewer, timestamps, version, deletion metadata and last operation. `audit/{operationId}` is immutable protected action metadata. Atomic transactions require matching audit entry via getAfter; rules enforce exact keys, immutable creator, server times, version increments, valid transitions. Admin role is a Firebase Auth custom claim `admin: true`, provisioned with trusted Admin SDK only. Public endpoint exposes no metadata. It returns server time for clock offset; refresh receipt time remains monotonic local time.

## Requirement traceability / phases

| Requirement   | Components/services                           | Verification / expected result                                           |
| ------------- | --------------------------------------------- | ------------------------------------------------------------------------ |
| FR-01         | MapPanel                                      | anonymous pan/zoom desktop and phone manual                              |
| FR-02         | publication domain, public endpoint           | state/time boundary unit tests; only active records                      |
| FR-03         | ClosureCard, public projection                | required details Saudi time; no identities/notes                         |
| FR-04         | public feed hook                              | 60s refresh, foreground refresh (closures have no end date since 14 Dec 2026)                      |
| FR-05         | location controls/hook                        | disclosure before explicit permission request; denial preserves browsing |
| FR-06         | acceptableFix                                 | exact coordinates/accuracy/age boundary tests                            |
| FR-07         | location hook                                 | 1s stale sweep and permission watch removes fix                          |
| FR-08         | proximity engine                              | fresh snapshot <=120s, no error, foreground and valid fix only           |
| FR-09         | alert cards                                   | road/section/metres/ID/dismiss; straight-line disclaimer                 |
| FR-10         | session suppression Set                       | 500/600m boundary tests, dismiss doesn't rearm                           |
| FR-11         | location hook, visibility handler             | disabled default; stop/clear on hide; fresh read/fix on return           |
| FR-12         | AuthPanel, auth service, rules                | provisioned role; generic failure; sign out clears management            |
| FR-13         | AdminPanel, transaction adapter               | Pending unique stable ID and creator/server time                         |
| FR-14         | validation domain, rules                      | per-field retained errors; exact limits and invalid dates                |
| FR-15         | AdminPanel, rules                             | admin list including tombstones/notes; public reads denied               |
| FR-16         | transaction adapter, rules                    | Pending only; future end approval; nonblank rejection                    |
| FR-17         | editor, transactions/rules                    | edited Approved withdrawn; stale version denied                          |
| FR-18         | confirmed close                               | Approved only, cancel leaves unchanged                                   |
| FR-19         | confirmed soft delete                         | retain ID and audit; public endpoint excludes                            |
| FR-20         | stable operation envelope, transaction        | server acknowledgement only, explicit retry, no offline queue            |
| FR-21         | MapPanel/details/alerts                       | visible Demonstration data labels                                        |
| FR-22, USA-01 | textual cards/forms                           | map-independent readable labels/errors                                   |
| PER-01/02/03  | timing harness/manual acceptance              | 20 cold loads/writes/alerts on stated SRS conditions                     |
| SEC-01/02/05  | rules/auth/audit                              | emulator allow/deny bypass tests, exact payload validation               |
| SEC-03/04     | location module                               | inspect network/storage; stop/clear <=30s; disclosure                    |
| REL-01/02     | deadlines/retry hooks                         | <=9s failure states; clear markers; no false write success               |
| REL-03        | backup script/runbook                         | weekly exports; 50-record restore <=1h preserving IDs/states/dates       |
| MAI-01/02     | module contracts, this matrix, acceptance log | inspect boundaries; record tests and link corrective Issues              |
| POR-01        | responsive CSS/domain                         | same fixture laptop/iPhone; actual iPhone GPS still required             |

Phases: (1) baseline/domain/foundation; (2) rules and transactions/public endpoint; (3) responsive map/location/alerts/admin UI; (4) build, unit/emulator/browser verification and Windows operations docs. Each phase is checked before final reporting.

Risks/unresolved external decisions: deployment region, Firebase billing/service access, restricted map key, production domains and actual iPhone OS/version are owner configuration, not blockers to local work. Trusted server clock offset assumes synchronized client/server and short network latency. Performance requires actual SRS bandwidth/device trials. Backups require owner IAM and weekly execution; software cannot establish a historical seven-day cadence retroactively. No official road feed, navigation, background/push alerts or ordinary user accounts are implemented.

## Completion review

The implementation review retained the approved service/privacy baseline. Corrective changes address FR-08/10 (one visible alert per ID after rearming), FR-14/17 (strict valid dates and lossless Saudi edit fields), FR-20 (retain the operation envelope across public/admin navigation), and USA-01 (stable labels with described field errors). Added real endpoint/Auth/transaction and desktop/phone UI smoke tests, Windows PowerShell 5.1 CI on Node 24.13.0/Java 26.0.1, and a guarded 50-record empty-emulator restore drill for REL-03. See `VERIFICATION.md` and PR checks for executed evidence; real Maps/account/device/performance and ongoing backup/review activities remain explicit acceptance steps.
