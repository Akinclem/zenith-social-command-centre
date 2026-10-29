# Ledger: 2026-10-29-linkedin.md

Task 1 complete: encrypted OAuth client and token storage, signed owner/state binding, callback replay claim, exact organization verification, status and expiry checks. Tests observed failing before implementation and passing after.

Task 2 complete: exact preview approval, durable jobs and global draft publication claims, ordered bounded image steps, existing-post discovery and receipt links. Tests observed failing before implementation and passing after.

Task 3 in progress: UI wired; final full suite 164/164, TypeScript and production build passed. Deployment and live checks pending.

Fresh review: linkedin_review identified name-only organization binding, stale approval during final discovery, immutable-job reapproval, long scans and interrupted image preparation. Fixed with pinned live-verified organization 146767365, final approval reread, approval generations with global draft claims, checkpointed one-page scans and persisted initialization before idempotent image PUT retry. Regression tests observed RED then GREEN. No second review dispatched.

Ruling: Use inline execution because the user authorised build/deploy and no delegation preference was supplied. A fresh reviewer checked the complete integration as required by the execution skill.

Ruling: Backlog automatic discovery is limited to verified stored receipts and exact captions in up to 100 recent posts per Meta platform. Older or unmatched external posts require direct evidence, preventing speculative matching.
