# YouTube uploads and scheduling

Open https://socials.zenithassurecaregroup.com/api/publishing/youtube using the Zenith Microsoft owner account.

1. Select an MP4 video, at most 256 MiB. Watch the preview and keep the page open during upload.
2. Enter the title and description, choose the audience and realistic altered/synthetic-content disclosure.
3. Choose a private upload or a public schedule. Scheduled dates and times use Europe/London, including daylight saving. Allow at least three hours before publication.
4. Review the exact video, title, description, audience and time. Tick approval and submit.
5. Refresh delivery status. The minute worker transfers the approved bytes using Google's resumable upload protocol. The page reports processing, the accepted schedule and the YouTube Studio link.

Before transfer starts, Cancel prevents the worker claiming the video. Once transfer starts, manage any accepted video or schedule in YouTube Studio. YouTube holds scheduled videos privately and publishes them at its accepted time, independently of Command Centre availability. Existing Meta scheduler controls do not cancel native YouTube schedules. Subscriber notifications are currently disabled for uploads.

An uncertain upload initiation is never repeated automatically. Inspect Studio before creating another submission. Interrupted video transfers are reconciled using Google's accepted offset, without initiating another video. Stored bytes are immutable and checked against the approved ordered chunk hashes before transfer. Missing or changed bytes stop transfer. Failed processing and missing or mismatched publish times are shown as requiring attention.

Google OAuth Testing mode may expire the refresh grant after seven days. Use Connection > Reauthorise Google access. Unstarted jobs waiting for connection are retried by the worker. If an initiation outcome is uncertain, check Studio first. Long-term unattended operation requires moving the Google consent application out of Testing and completing any Google requirements shown for that project.

The owner-only technical-test control prepares the established ten-second silent H264/AAC colour card for review through the regular delivery path. Choose Private upload for this check. This is separate from the earlier connection-only test.

## Implementation and checks

The video UI and API are `/api/publishing/youtube`. The independent `youtube-scheduler` function runs every minute; it does not change existing Meta delivery. Upload chunks are 3 MiB, below the function binary request limit. Video manifests, review snapshots and upload-session URLs use authenticated encryption in the existing private connection store. Video bytes have no anonymous serving endpoint. Playback uses authenticated, bounded byte ranges.

Tests cover authentication, production/origin guards, immutable chunk sealing, partial playback, exact approval, London time conversion, lead time, cancellation/start exclusion, duplicate worker exclusion, scheduled API payloads, private processing verification, altered bytes, interrupted final response reconciliation, and resumed multi-chunk offsets. A live private regular-workflow test must be verified separately; automated API mocks do not prove a public post was published.
