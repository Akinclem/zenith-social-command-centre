# Approved media publishing

Content creation takes place in ChatGPT or the owner's Google tools. This release makes no AI-generation API calls and adds no AI API subscription.

The owner uploads still JPEG, PNG or WebP images (3 MiB maximum), or imports the site's existing public brand banner. Sharp decodes supported formats, strips metadata and fits images to a 1080-square JPEG canvas without cropping. Each image has an immutable SHA-256 identity. The library uses a dedicated private Netlify Blobs store in eu-central-1. Meta can retrieve one exact image using an expiring, signed URL; the URL is a bearer capability for that image, never for tokens or other files.

The owner selects an Oracle caption, one to ten distinct images in order, and a Europe/London time. Preview and explicit approval bind all these values and the source revision. The server audits the final approved snapshot through Oracle's existing package and saves an encrypted immutable queue document. Editing content or changing its revision invalidates the queued approval. Old planning approvals cannot enqueue posts. The old text-only Facebook endpoint is retired.

The scheduler runs once per UTC minute in production only. It defaults to paused. The owner enables or pauses it in the studio. Preparations can begin 30 minutes before the scheduled time. One media preparation phase is processed per invocation; leave at least 30 minutes before carousel delivery. It attaches unpublished Facebook photo IDs to one feed post, or creates Instagram image containers and an optional carousel parent before media_publish. Meta processing, API failures and queue contention can delay delivery. Jobs more than six hours late expire.

Every external write has a create-only attempt claim and a separate immutable receipt. Ambiguous outcomes require human reconciliation and are never automatically retried. The prior Facebook claim namespace also prevents re-posting previously published content. Cancelling a job prevents its future public write but does not delete media already staged at Meta. Reusing a draft after preparation has claimed it currently requires authorised manual reconciliation, rather than automatically deleting claims or risking duplicates.

This release supports still images, Instagram carousels and Facebook multi-image posts. Video upload and video publishing are not implemented. Live platform delivery must be checked separately from local integration tests; do not infer successful delivery from an approval or queue entry. Published status means Meta returned a post identifier and the local receipt was stored, not that every audience can see the post.

Validation covers upload bounds/formats, owner and origin gates, DST transitions, exact approval integrity, changed drafts, media inclusion, Instagram container sequencing, Facebook attachments, duplicates and ambiguous failures. The global scheduler remains paused for the initial owner-reviewed live delivery test.

## Visual review update, 24 October 2026

Content studio now opens on a platform-style preview rather than the caption form. The owner can preview Instagram, Facebook and LinkedIn layouts, switch preview widths, expand captions, navigate ordered slides and reorder selected assets. Edits update the preview before saving. Caption and proposed date/time editing remains available below the visual workspace. The approval screen uses the same renderer, and the scheduler continues to bind the approved exact media and text rather than a screenshot.

These are explicitly labelled layout approximations, not official platform rendering. Facebook's multi-image feed arrangement is previewed as a collage with separate full-size inspection. Instagram uses a navigable image carousel. There are no invented likes, reach or follower counts. LinkedIn rendering is preview-only while API approval remains pending.

Portrait uploads use 1080 x 1350 (4:5); square/landscape inputs use 1080 square with containment. Images are never silently cropped by the app. Prepared image packs can be imported through the protected owner form, with topic and slide metadata for recommendations. Pack imports never approve, schedule or publish posts.

The owner's newer instruction permits occasional text-led statements. Facebook supports an explicitly selected text-led format with no images; Instagram still requires media. The legacy text publisher remains retired: all new Facebook text-led posts go through the same visual-review and exact-approval workflow.
