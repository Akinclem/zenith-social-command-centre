# Facebook publishing adapter checkpoint, 23 October 2026

## Delivered
server/facebook-publisher.mjs is a dormant server module for one manually confirmed Facebook text post. No Function, scheduler or UI imports it. No environment switch was enabled and no live POST was made.

The adapter validates canonical content with validateContent, requires approved non-RED Facebook content, a positive current revision, matching full-document approval and confirmation hashes, exact Zenith Page and linked Instagram IDs, the intended owner's connection, pages_manage_posts and a live-read timestamp within 15 minutes. It defaults to stopped and disabled, requires the production context, uses a private bearer token and appsecret proof, refuses redirects and limits external requests to 15 seconds.

A permanent claim is keyed by owner, exact Page and content ID, independent of revision. The backing store must provide atomic create-only setJSON with onlyIfNew and modified. Receipt data contains content ID, revision, hash, Page and post ID, never tokens. After any ambiguous API or receipt failure, automatic retries remain blocked and manual reconciliation is required. This provides at most one automatic attempt per content ID, not a promise of exactly-once delivery.

## Validation
Eight new tests cover disabled/default/preview controls, content/approval/asset mismatches, full-document revision hashes, exact HTTP target/body/credential handling, concurrent duplicate attempts, network uncertainty, failed receipt storage and failed claim storage. Complete local suite: 42 passed. TypeScript and production build passed.

Meta and storage responses were simulated. Real publication and hosted storage concurrency were not tested.

## Required integration before any live publishing
1. Add an authenticated owner-only production Function with exact-origin POST checks.
2. Load canonical content, revision, approval record and connection entirely server-side. Client-supplied approval hashes or tokens are never trusted.
3. Save approval for the exact immutable snapshot and bind an expiring, one-use owner confirmation to that revision. Coordinate editing/withdrawal with dispatch so a changed or withdrawn approval cannot race a post.
4. Connect the claim and receipt store with a consistent eu-central-1 region and strong reads. Verify create-only semantics using isolated non-publishing test records. Do not build transactional counters or read-modify-write loops in Blobs.
5. Integrate Oracle audit and show reconciliation-required outcomes to the owner. Never clear an uncertain claim automatically.
6. Present one exact caption and target for owner approval. Only after that, enable a controlled live text-post test and verify the resulting Page post.
7. Keep global publishing paused until the test is independently confirmed. Instagram media upload/container publication and scheduling are separate, still pending.

## Sources
- Meta Page posts: https://developers.facebook.com/documentation/pages-api/posts
- Netlify Blobs: https://docs.netlify.com/build/data-and-storage/netlify-blobs/
- Installed @netlify/blobs 11.1.6 type definitions confirm onlyIfNew and modified result support.
