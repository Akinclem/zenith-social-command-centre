# Approved draft-only content importer

Add captions and platform-associated ordered carousels without replacing existing drafts. Imports receive unique identifiers and Awaiting Review status. Proposed Europe/London dates populate the calendar only. Importing must never create queue, approval, publication or scheduler records. Reimporting identical package items skips duplicates; changed content with the same import key is a conflict. Existing owner authentication, source checks and explicit publishing approval remain mandatory.

Implementation choice: restricted Oracle package updates existing records only. Store new imported drafts in a dedicated private Netlify store, merged through the content adapter, with immutable revision records and create-only concurrency checks. Original Oracle content remains untouched. No new agent credential is created: the authenticated owner endpoint is available for the research agent's authorised browser session.
