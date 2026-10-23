# Manual Facebook publishing checkpoint, 23 October 2026

The guarded text-post adapter is connected to a production-only owner-authenticated Function at /api/publishing/facebook. Automatic scheduling is not implemented or enabled. Manual mode requires MANUAL_FACEBOOK_PUBLISHING=manual.

GET loads Oracle content server-side, displays the exact Page, title and text-only caption, and signs an owner/revision/hash-bound confirmation valid for 10 minutes. GET never publishes. POST requires the exact configured Origin, a valid one-use confirmation and an explicit approve-and-publish checkbox.

On confirmation, the handler rereads the current Oracle revision, rejects changed content, verifies the exact linked Zenith Meta assets, saves the approved status through the existing Oracle package with its atomic audit entry, and stores an encrypted immutable approval snapshot. It then calls the guarded adapter. Confirmation means dispatch of that frozen snapshot begins; editing a draft afterwards cannot cancel an already-submitted dispatch.

The adapter requires exact target/owner/permissions and recent verification. It reserves a permanent create-only attempt record and writes a separate receipt after Meta responds. Timeouts and receipt errors block automatic retries and require human reconciliation. This is at-most-one automatic attempt, not exactly-once delivery. No claim record is automatically removed.

47 local tests passed, including five new authenticated workflow cases. TypeScript and production build passed. Meta and storage responses in these tests were simulated.

Remaining live checks: new-domain sign-in; canonical Oracle review; atomic hosted claim behaviour; owner-confirmed first Facebook text post; independent post readback. Instagram image/container publishing and the recurring queue remain outstanding. Oracle records the approval audit, while the post receipt lives in private hosting storage. Cross-service state is not transactional.

References:
- https://developers.facebook.com/documentation/pages-api/posts
- https://docs.netlify.com/build/data-and-storage/netlify-blobs/
