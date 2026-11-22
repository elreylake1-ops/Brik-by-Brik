# Android viewing handoff for Karlo

Implementation commit `52dcf65cd5934d0be8ed1e67faf2aa31f2070fbb` on `dev/android-viewing-handoff`.
Karlo owns device acceptance and retest. Jae approves hosted Preview and release.

## Source and baseline

- `origin/main` is `6d0981b4de7097b36e3995ff1733784a0c0fdaa5`. The development branch starts from Karlo's viewing feature tip `f97ce5b91a525eb89314b77e44a7c03060b2b3ba`, which already contains the video, review, refurbishment, contractor quote, Builder Pack, Deal Passport and Investor Shield integrations.
- `fbb9ebde9dbc4c92199b6cfda0a5000a90231862` introduced the checked-in November rehearsal suites. `ba86bbc3445b5e5b892c212b6bc19b3d6a03571e` hardened rehearsal isolation. `d3055024084a746ed14a1f490e3ee2cea46737bf` added bounded orchestration for the finance stage. The exact commit Karlo ran on desktop needs his run evidence or checkout SHA.
- Security PR #4 has head `6c7e860df8c1d79784458fba12e28d5b634339ef` and is open for review. It is based on main and includes session verification, saved-deal guards, CSRF checks and sanitized errors. The viewing branch has its own operator authentication paths. Reconcile those paths with the security review before any hosted testing.
- On the unchanged viewing tip, `npm test` passed 2,448 tests with 187 skipped. The isolated PostgreSQL baseline passed 163 tests, skipped 17 and failed the six rehearsal-cleanup regression cases. The failures concern calls lacking the ownership manifest required by the cleanup helper. Full baseline lint reported six errors and 29 warnings.

## Local setup

1. Use the implementation commit above in a clean checkout with Node, npm, Docker and FFmpeg/FFprobe. Run `npm ci`.
2. Run `npm run qa:pg -- up` and `npm run qa:pg -- migrate`. Migration `20261122_viewing_photo_evidence.sql` permits zero duration for JPEGs. The QA harness uses its disposable loopback PostgreSQL container and generates its own credentials.
3. Use the localhost identity simulator in `scripts/qa/idp-simulator.mjs`. Copy the environment wiring from the `beforeAll` in `e2e/november-6-rehearsal.spec.ts` and use the locally generated database URL, issuer, public certificate and operator account. Set `VIEWING_QA_CONFIRM_ISOLATED=I_CONFIRM_THIS_IS_NOT_PRODUCTION`, `VIEWING_BLOB_STORE=local-fs`, `VIEWING_AI_ENABLED=false`, and `VIEWING_AI_FIXTURE_SCENARIO=complete_flow`. For resumable video, copy the local storage and worker wiring from `e2e/local-video-upload-acceptance.spec.ts`. Use `npm run dev -- --webpack -H 127.0.0.1 -p 3141` for the app while production build type errors are open.
4. Create one fictional Saved Deal through the app or use the synthetic seed from the rehearsal harness. With Android USB debugging enabled, run `adb reverse tcp:3141 tcp:3141` and open `http://127.0.0.1:3141` in Android Chrome. Sign in using the ephemeral simulator account. Localhost is a secure context for browser hashing. When finished, run `adb reverse --remove tcp:3141` and stop the local app and simulator.

## Android acceptance checklist

Record commit, device, Android and Chrome versions, date, Saved Deal ID and assessment ID. Use synthetic footage, photos, measurements and quotations.

1. Open the canonical Saved Deal and create one viewing assessment. Reopen it from the same Deal ID after a refresh.
2. Record or select a synthetic MP4. Upload it, confirm the job, run extraction and open the frame gallery. Attach a frame to an appropriate check with a room label. Verify the thumbnail and source video timestamp.
3. In **Room photo**, enter the room and take a synthetic photo. Save and verify the stored JPEG, room and server registration timestamp after refresh. Where possible, interrupt the image upload after registration and retry it. Verify one evidence record.
4. Run simulated analysis. Confirm findings are provisional, and check that rejected or pending findings do not produce scope. Accept or edit selected findings. Verify the evidence and review history. Record manual measurements and scope levels, preview costs and confirm the plan. Verify unpriced and specialist items remain visible.
5. Review any synthetic contractor quote and approve the intended cost adjustment using the existing workflow. Check the authoritative, recalculated baseline and proposed **True MAO** rows at **15%, 20% and 25%**. Approve or decline the proposal. Verify the recorded decision and check the Saved Deal, Pipeline and Investor Shield for their expected recorded state. The existing proposal approval doesn't write revised figures back to the Saved Deal.
6. Open **Schedule of works**, **Builder pack** and **Lender condition brochure** from the confirmed scope. Check the programme, unscheduled items and tender scope. Print each to PDF. Check that the lender PDF has the property address and relevant reviewed images, and is free of branding, offers, MAO and profit. Use the print dialog with browser headers and footers disabled.
7. Change a reviewed finding or measurement and verify the schedule and brochure withhold stale output until the scope is confirmed again. Verify the builder pack marks the old plan stale.
8. Record any defect with reproduction steps, expected and actual output, and synthetic evidence. Retest on the exact fix commit Codex supplies.

## Developer verification and gaps

- The implementation suite passed 2,453 tests with 188 skipped. After tightening the brochure projection the five focused document and photo tests passed again. Changed files passed ESLint. Full lint retains four baseline errors and 28 warnings.
- Focused tests passed 130 of 130, including the unified workflow, financial recalculation, lender confidentiality and stale document checks. The isolated viewing PostgreSQL contract passed 31 of 31, including the photo timestamp.
- The Next.js production build compiled with Webpack after the environment's existing CA certificates were supplied. Generated route types failed on existing Next.js 16 route signatures such as the QA storage GET handler accepting synchronous or promised params. The production-mode browser rehearsal requires a build and remains blocked by these signatures.
- Isolated Chromium at a mobile viewport passed sign-in, assessment creation, photo upload and private retrieval, and upload and extraction of the synthetic MP4. The room-labelled attachment and source video timestamp were persisted. The checked-in video Playwright suite itself could not start because `e2e/local-upload-server-ownership.ts` is absent from the branch.
- A second isolated Chromium run submitted fixture analysis, accepted a provisional finding, saved measurements and confirmed scope on the same Saved Deal as the photo. It opened the schedule, quotation pack and lender brochure and verified that the brochure image loaded.
- Actual Android capture and browser print acceptance are Karlo's checks. The brochure is print-ready HTML with browser PDF export.
- Hosted Preview is pending Jae's approval, service isolation and reconciliation with PR #4. The private photo adapter requires a dedicated bucket in the isolated Preview project. Provision the hosted identity, database, storage and extraction worker in the isolated environment before running hosted acceptance. The working branch and commits are local.

## Protected Preview preparation

- The viewing branch already verifies operator sessions, restricts access to approved operators, checks the origin of session-authenticated mutations and guards investor review and viewing pages. These align with the corresponding rules in PR #4. The implementations differ. Keep its open security review and the branch's existing Postgres-backed session flow intact. Hosted viewing diagnostics now retain the route and trace ID with a generic error message.
- In an isolated Supabase project, create a private `viewing-photos` bucket, allow only JPEG files up to 2 MiB, and give browser roles no direct object access. The app checks bucket visibility before reading or writing. Its existing authenticated evidence route serves images.
- Configure the Vercel Preview scope with `VIEWING_BLOB_STORE=supabase-preview`, `VIEWING_PREVIEW_STORAGE_URL` set to the isolated project's HTTPS origin, and `VIEWING_PREVIEW_STORAGE_KEY` set to the isolated project's server-only Storage credential. Keep the service credential in Preview's secret store. The adapter is disabled outside Preview.
- Verify the separate Preview database, operator identity provider and video extraction worker are isolated. Apply migrations only to that database. Keep Preview protection enabled and use the synthetic fixture provider. The standard Turbopack build passed on 22 November 2026 with the system CA certificates supplied. It emitted a tracing warning for the local QA video worker. The earlier Webpack route type errors are specific to that build path.
