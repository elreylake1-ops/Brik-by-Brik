# Brik by Brik: pilot readiness and verified launch gaps

Assessment date: 26 December 2026. Base: `dev/android-viewing-handoff` at
`0f80ef357a9fd4316ba5b5de369f54e046f9d686`. This is a source-code assessment and
local verification, not a claim of hosted or Android acceptance.

## What this change closes

1. Hosted video storage no longer falls back to an ephemeral in-memory provider
   when either storage configuration value is absent or blank. Production,
   Preview markers, CI and APP_ENV=production refuse that fallback. Local/test
   fallback remains available only under the existing isolated QA rules.
2. Viewing routes return a generic recoverable HTTP 503 when durable video
   storage is not configured. No provider URLs or credentials are returned.
3. The video browser acceptance suite loads without its missing
   local-upload-server-ownership import. It now always starts and owns its own
   local runtime and ephemeral identity provider. Unsupported external-server
   reuse is removed. Authentication bypass is disabled in that suite.
4. Four baseline lint errors are repaired without disabling rules: the viewing
   page uses a typed block-scoped quote list; tests use a supported bathroom
   scope, a real investor-summary fixture and an explicit confidentiality check.
5. Automatic Vercel builds are disabled for codex/pilot-readiness, as they already
   were for its viewing baseline. No deployment is part of this change.

## Verification

- Baseline unit suite: 2,457 passed; 188 skipped.
- Updated unit suite: 2,470 passed; 188 skipped; 193 passing test files.
- Focused storage and finance/quote regressions: 25 passed, including 13 new
  storage configuration cases.
- ESLint: zero errors, 27 existing warnings (baseline: four errors, 28 warnings).
- Production build: passed; existing Turbopack file-tracing warning remains.
- Playwright collection: desktop and mobile video cases both load. Collection is
  not browser execution.
- A full standalone TypeScript check reports 141 errors in test fixtures, down
  from 149 in a clean checkout of the baseline. The missing browser helper and
  its seven possibly-undefined simulator errors are removed. This check must not
  be represented as passing merely because unit tests and the build pass.
- Isolated PostgreSQL/browser execution was not performed: Docker is not
  installed in this workspace. Real Android capture, printing and hosted
  integrations have not been verified here.

## Existing features found on the viewing branch

Authenticated operator sign-in; Saved Deals; viewing assessments; video upload,
extraction and frame linkage; photo evidence; provisional finding review;
measurements; refurbishment plans; financial proposals; quotation overrides;
Builder Pack; lender brochure; Deal Passport; and Investor Shield integration.
Their existence is not proof of a working hosted deployment. The authoritative
financial engine and approval boundaries are unchanged by this patch.

## Remaining gates, in implementation order

| Gate | Code evidence / current limitation | Next concrete deliverable |
| --- | --- | --- |
| Release baseline | main, security/production-auth-hardening, viewing and December conversion branches differ | Select the viewing release candidate, reconcile security changes, and test December features in that lineage; do not blindly merge all branches into main |
| Isolated hosted runtime | Android handoff requires isolated database, identity provider, private media storage and extraction worker | Protected Preview with synthetic fixtures; verify project identities without copying secrets into reports |
| Durable media acceptance | This patch refuses missing configuration; it does not prove bucket privacy, uploads, retention or worker connectivity | Upload/retry/extract/reopen one synthetic video and photo in Preview; demonstrate private retrieval and retention |
| Customer data isolation | require-saved-deal-read-access.ts explicitly permits every active operator to use every deal; dealId is not an ownership boundary | Define customer/workspace ownership, migrate only isolated QA initially, enforce it across every read/write/media/document route and prove two-account isolation before customer access |
| Paid video AI | ai/select-provider.ts always includes an atomic-budget-reservation blocker for paid selection | Integrate and test atomic reservation/dispatch/settlement; obtain provider, budget and wording permission before enabling any paid calls |
| Financial write-back | Existing financial approval records proposals without updating Saved Deal values | Show current/proposed values clearly; separately implement an audited, idempotent confirmed write-back if included in the paid promise |
| Commerce | No billing/checkout/entitlement workflow found on the selected branch | Choose one paid package and price; implement test-mode checkout, verified webhook, access entitlement, failed payment and refund/revocation tests |
| Customer onboarding and support | Operator sign-in is not public customer registration or recovery | Customer invitation/recovery, onboarding, support contact and account deletion/retention flow |
| Evidence and commercial rights | Data provenance exists as a design requirement; checklist permission is explicitly gated | Confirm lawful source access and checklist reuse, surface missing evidence and publish the approved customer-facing terms/privacy/refund information |
| Release and recovery | Prior handoff has unresolved live service and restoration checks | Isolated restore demonstration, rollback procedure, monitoring and final owner approval before Production |

## Practical first paid offering

An owner-operated analysis service can be piloted before self-service SaaS: the
owner uses the internal application and supplies reviewed reports to buyers.
Customers must not receive operator accounts while those accounts share access
to every deal. The offer must describe manual review and evidence limitations.
This patch neither takes payment nor authorizes publication of a sales offer.

## Acceptance sequence

1. Test one ordinary renovation, one structural-risk case and one short lease on
   the same release candidate. Preserve sources and missing-data flags.
2. On Android, sign in, create/reopen a deal, upload synthetic media, review
   findings, confirm scope and measurements, inspect financial proposals, and
   export the intended documents. Change an input and verify stale-output locks.
3. Test signed-out access, cross-origin mutations and private media access.
   Add two-customer isolation tests before any customer-facing release.
4. Test checkout and entitlement with test credentials once the paid package is
   defined. Never use production keys in a development or Preview environment.
5. Record known limits, release commit and recovery evidence. Obtain Production
   release approval only after the candidate is concrete and reviewable.
