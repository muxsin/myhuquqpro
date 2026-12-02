# 0015 · No Firebase, start from zero

**Context.** The owner does not want Firebase or its data.

**Decision.**
- No Firebase SDK, no data migration. Users register again in the new system.
- Firestore-only content (admin-added articles, videos, site settings) is not carried over.
- Google Analytics (GA4) stays; measurement id from env.

**Consequences.** Launch announcement should tell users to sign up again.
