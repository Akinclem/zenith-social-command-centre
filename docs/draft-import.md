# Draft-only content import

Open **Import drafts** in the sidebar or **New / import drafts** in Content studio. Create a single draft, optionally attaching existing images in numbered slide order, or choose/paste a prepared JSON package. Imported posts appear in Content studio, Awaiting review and the planning calendar. Dates are Europe/London proposals, not publishing jobs. Instagram text-only drafts may be reviewed but cannot be published until images are attached.

## Agent contract

`POST /api/content/import` with `Content-Type: application/json`, an existing authorised owner session and the exact app Origin. This endpoint grants no additional credentials or privileges. An unattended external research process still needs a separately designed authenticated integration; this change supports the owner's authorised session and package-file handoff.

Use `public/draft-import-example.json` as the text schema. Platforms: Facebook, Instagram, LinkedIn. One to twenty items per package; each requires key, platform, title, caption, date and time. Optional risk defaults to AMBER. Optional source, pillar, funnel, asset_brief, utm_campaign and utm_content are preserved. Status is always review and asset_ready is always false, regardless of supplied approval fields. Scheduling and approval fields are never trusted or stored by this endpoint.

`slides` is an ordered array of up to ten distinct existing owner image IDs, or objects `{"name":"Slide 1","data":"BASE64_IMAGE_BYTES"}`. New images are decoded and prepared with the existing JPEG/PNG/WebP processing rules. No remote URLs are fetched. For larger image sets, upload images to the existing library first and reference their IDs. Total request limit is 3,500,000 bytes, including JSON/form overhead.

Keep package_id + item key + platform unchanged on retry. Identical imports skip existing records even after owner edits. A changed item under the same identity returns HTTP 409; use a new item key to create a new draft or edit the existing draft normally. Do not generate a new package ID on automatic retry.

Success returns `{created,skipped,results:[{id,created}],status:"review",publicationScheduled:false}`. Validation happens before storage writes. A storage failure can leave some complete drafts or unreferenced private images: error responses include completed results; retry the exact package safely. Nothing is queued, scheduled or published by the importer.

## Storage and review

Original drafts remain in Oracle. Imported records use the private `zenith-imported-drafts` Netlify store, partitioned by authenticated owner, with immutable numbered revisions. New IDs use `ZDI-<20 hexadecimal characters>-FA/IN/LI`, compatible with Oracle's 30-character identity size if migrated later. Read/update adapters merge both sources so the normal editor, previews and publishing gates operate consistently. A create-only next-revision write prevents stale/concurrent overwrites. Content edits reset approval to draft; status-only changes preserve content.

Include this private store as well as Oracle and the media store in recovery procedures. No database grants, OAuth scopes, scheduler settings or existing draft contents are changed by import. Once the owner separately approves an exact caption/media/time in Publishing studio, the existing queue and worker perform delivery.
