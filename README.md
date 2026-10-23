# Zenith Social Command Centre · Oracle foundation v0.2

Owner-approved Oracle adaptation of the canonical Social Command Centre. Frontend: Next.js/TypeScript static export on Netlify. Backend: Netlify Functions, Microsoft Entra single-owner sign-in and Oracle Autonomous Database over mutual TLS.

## What works locally

- Branded dashboard, editor, 14-day calendar, approvals, enquiry guidance and recovery checklist.
- 42 draft captions, 26 October–8 November 2026, Europe/London. First topics: welcome, values, founder. Registration remains pending in company claims.
- Browser-local drafts plus JSON/CSV exports. Local persistence is not a cloud backup.
- Oracle adapter implements read/update through a restricted PL/SQL package; SQL bind variables, optimistic revisions and atomic content/audit writes.
- Microsoft owner sign-in implementation uses server-side OIDC code exchange, PKCE, state, nonce, signed/expiring HttpOnly cookies and an exact tenant/object-ID allowlist. No Graph permissions requested. Email is display information, never an access-control decision.
- API rejects unsigned/expired/wrong-owner sessions and non-matching write origins. Database secrets never reach frontend code. A dedicated runtime account has only package execution, no direct table/DDL rights.
- Unit tests and mock publishing gate. Real social publishing is disabled.

## Verified staging state, 23 October 2026

The dedicated Netlify staging site is deployed from this private repository. Microsoft single-owner sign-in and direct private encrypted wallet upload have passed. Oracle ZENITHSOCIAL is Available / Always Free in London, with mTLS required. The restricted SOCIAL_RUNTIME account has CREATE SESSION and package EXECUTE only. The database contains 42 draft captions. Live load, one unchanged draft save, audit creation and cloud reload passed.

Facebook and Instagram owner authorisation is saved in authenticated encrypted private storage. Exact Zenith asset IDs matched and live API reads passed again on 23 October. The dashboard reads safe metadata from an owner-only endpoint; a saved authorisation and a dated successful read do not establish successful publishing. Credentials are never returned by the summary.

LinkedIn Community Management API Development Tier application was submitted. The developer Products page still showed Review in progress on 23 October. No LinkedIn API token is configured.

Meta native enquiry auto-reply is enabled for both Messenger and Instagram. Messenger inbound delivery passed. Instagram inbound delivery remains pending personal-account MFA sign-in.

A guarded Facebook text-post adapter implements exact-owner/Page checks, revision-bound content hashes, explicit stop/enabled gates and a create-only duplicate-attempt claim with a receipt. An authenticated production-only manual publishing Function now loads canonical Oracle drafts, issues an owner/revision-bound 10-minute confirmation, audits approval in Oracle, saves an encrypted immutable approval snapshot, verifies the exact Meta assets and dispatches one text post. No scheduler is enabled. Manual publishing requires MANUAL_FACEBOOK_PUBLISHING=manual; it defaults to paused. The owner must confirm each exact caption. Automated tests use simulated Meta/storage responses. Hosted end-to-end publication, live claim verification, scheduler and Instagram media handling remain to be verified. No post has been published or scheduled by this app. Oracle live concurrency and backup restoration tests remain outstanding.

Supabase dependencies and cloud sign-in UI have been removed. The earlier unapplied SQL is archived under database/archive for provenance only. Existing Supabase projects and the operations VM were untouched.

## Local use

Node 22+, pinned packages and lockfile:

```sh
npm ci
npm test
npm run build
npm run dev
```

The preview serves the production static output at port 4173. It does not emulate Netlify APIs. Use Netlify Dev for backend integration testing after private configuration. Static deploy files are in out/. Functions live outside that directory. netlify.toml configures both. The Oracle driver uses JavaScript Thin mode; no Oracle client installation required.

## Provision in order

Follow docs/Oracle_Provisioning_and_Recovery.md. First create the dedicated Always Free database, then its schema and restricted runtime account, Microsoft owner authentication, private wallet storage and Netlify staging. Apply the schema only to ZENITHSOCIAL. Keep the operations VM and both Supabase projects intact.

All configuration names are documented in .env.example; values are empty. Keep credentials in Functions-scoped private settings, never source, Library files, chat or NEXT_PUBLIC variables.

## Remaining engine work

Meta owner OAuth and encrypted token storage are implemented. LinkedIn approval, real publisher, queues, schedules, retries, metrics, lead attribution, consent workflows and AI/media generation remain outstanding. Draft approval is for manual-publication planning. A future publisher must check current approved hashes and all server-side gates. Publishing remains paused.

## Validation

Production build, governance tests and owner-session/input security tests must pass. Before deployment, also compile Oracle SQL, inspect ALL_ERRORS, test owner/anonymous/wrong-owner API access, simulate concurrent saves (one succeeds, other gets 409), verify audit snapshots, export and restore a database backup, and complete the Microsoft OIDC round trip. These live checks remain outstanding.

Official references, checked 22 October 2026:
- Oracle connection handling: https://node-oracledb.readthedocs.io/en/latest/user_guide/connection_handling.html
- Oracle driver API: https://node-oracledb.readthedocs.io/en/latest/api_manual/oracledb.html
- Always Free: https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm
- Microsoft OIDC flow: https://learn.microsoft.com/en-us/entra/identity-platform/v2-protocols-oidc
- Microsoft token validation: https://learn.microsoft.com/en-us/entra/identity-platform/claims-validation
- Netlify Functions and Blobs guidance retrieved from current connected coding context.

## Custom domain and manual workflow

Owner-selected address: https://socials.zenithassurecaregroup.com . DNS and HTTPS provisioned 23 October 2026. Microsoft callback was added for /api/auth/callback. APP_ORIGIN updated to this HTTPS origin. Validate new-domain owner sign-in after deploy. The Meta OAuth callback must also include /api/social/meta/callback on this origin before reconnection.

Manual text publishing: /api/publishing/facebook. Review requires owner sign-in. Submission explicitly confirms immediate public publication of the displayed immutable snapshot, not a proposed calendar date. Subsequent draft edits do not cancel submitted dispatch. Nonces and attempt claims prevent automatic replay. Do not delete uncertain attempt records. The public app privacy notice is /privacy.

Local checks: 47 tests, TypeScript and production build passed. LinkedIn approval, Instagram delivery and first live publication are separate checks; do not infer them from a green build.
