# Oracle provisioning and recovery · Zenith Social

Status 22 October 2026: source adapted, database not created. Owner authorised Oracle. No existing service paused/deleted/upgraded.

## 1. Dedicated free database

In Oracle London, create ZENITHSOCIAL with display name Zenith-Social-Command-Centre, Transaction Processing and Always Free switched ON. Developer paid tier OFF. The exact available database version is still unverified. Retain required mTLS. No app is deployed and no credentials or data exist yet.

The owner enters and confirms a unique ADMIN password privately, saves it in the password manager and completes submission. Never put ADMIN credentials into app settings. If a paid estimate or legal acceptance appears, stop and review that screen before proceeding. The current account is a trial; only Always Free selection establishes the requested free resource type. Creation success and availability must be checked afterward.

## 2. Schema and runtime identity

Open Database Actions as ADMIN. Review and execute database/oracle-bootstrap.sql in the new ZENITHSOCIAL database only. This SQL has not been live-compiled. Inspect ALL_ERRORS and resolve before proceeding. SOCIAL_OWNER is a no-authentication schema account, not an administrator login.

Through Database Actions user administration, create SOCIAL_RUNTIME with a privately entered password. Grant CREATE SESSION, then EXECUTE on SOCIAL_OWNER.SOCIAL_API only. Do not grant DBA, RESOURCE, CREATE ANY TABLE, direct table access or REST enablement. The app must never use ADMIN.

After Clement’s actual Entra object ID is verified, run:

    node scripts/oracle-seed.mjs <verified-owner-object-id>

Then review and execute generated database/oracle-seed.sql as ADMIN. It inserts the owner configuration and 42 draft records, once. No approval or live schedule is seeded. No DELETE/TRUNCATE scripts are provided.

## 3. Microsoft 365 sign-in

Create a dedicated single-tenant Entra Web app for Zenith Social, not an SPA. Its callback is exactly https://<staging-host>/api/auth/callback. Request only openid/profile/email. No Microsoft Graph delegated scopes or mailbox access are needed. Confirm registration and credential actions when required. The owner creates and saves the client secret privately.

Copy tenant ID, application/client ID and Clement's object ID from verified directory entries. Set ENTRA_TENANT_ID, ENTRA_CLIENT_ID, ENTRA_OWNER_OBJECT_ID. Immutable tenant/object IDs, not email, authorise the sole owner. Set ENTRA_CLIENT_SECRET privately in Functions-scoped settings. Set APP_ORIGIN to the exact HTTPS staging origin, no path/trailing slash. Set a cryptographically random SESSION_SIGNING_KEY (at least 32 random bytes represented as base64url) privately. Never use a sample key in production.

Login uses a short-lived flow cookie and OIDC nonce/state/PKCE. The server checks Microsoft signature, issuer, audience and the allowlisted owner. The browser receives only a two-hour signed HttpOnly session cookie, not the client secret. Sign-out clears that cookie. Rotate SESSION_SIGNING_KEY to invalidate all app sessions in an incident. Microsoft MFA/Conditional Access remains managed by the company tenant; this code does not independently enforce an MFA claim.

## 4. Mutual TLS and wallet

Owner downloads an instance wallet from the new database only and enters its wallet password privately. Treat the encrypted wallet as credential material. Do not upload it to chat, Library or GitHub.

Place only encrypted ewallet.pem in a dedicated private Netlify Blob store, eu-central-1, under oracle-ewallet.pem. ORACLE_SECRET_STORE selects that store. No public serving endpoint is implemented. Staging and production must use different stores/settings; preview contexts must not inherit production secrets. Other wallet files stay private. No secrets are bundled in this source archive.

Set ORACLE_USER=SOCIAL_RUNTIME, its private password, the full TCPS low-service descriptor from tnsnames.ora and ORACLE_WALLET_PASSWORD privately. The driver reads the encrypted PEM only inside a server function and validates server DN. Wallet transfer and server credential provisioning remain owner-controlled setup, not completed here.

## 5. Dedicated hosting

Create a dedicated private GitHub source repo and Netlify staging site. No existing operations or website project is repurposed. Deploy out/ and netlify/functions according to netlify.toml. Secrets must be Functions-scoped and isolated from preview deploys. Use modern Functions; large wallet contents belong in the private store, not environment-variable payloads.

Before launch: test OIDC happy path and wrong-user denial; anonymous GET/PUT denial; forged/expired session rejection; matching-origin writes only; stale-revision 409; atomic audit append; owner-only cloud read/update; no public wallet/config; SQL compile errors empty. Verify the Netlify function region and hosting plan before promising UK-only processing. The Oracle database being in London does not establish end-to-end UK data residency.

## 6. Backup and restoration

Always Free Autonomous has backup/restore limitations and inactivity stop/reclamation rules. Do not treat it as a production recovery service. Before seeding substantive records, configure encrypted external backups with retention and test restoration to a separate staging database. Use Oracle-supported export/Data Pump for schema, configuration, content and audit, plus a manifest and checksum. Current browser JSON export contains content only, not the audit/config/schema; it is not a full database backup.

For the initial draft-only stage, retain the source archive and seed. For a recoverable cloud service, verify the export/import runbook with actual Oracle tooling and a restore drill before marking this stage complete. No automatic export, restore or scheduling is enabled yet. Do not simulate usage to evade idle policies.

## Pending owner actions

ADMIN password and create submission; runtime password; wallet download/password; Entra app/client secret; private hosting settings. No passwords, recovery codes, wallets or tokens should be sent in chat.
