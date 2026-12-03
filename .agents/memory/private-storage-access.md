---
name: Server-side private storage access
description: Why signed object access is used for private processing instead of ambient Google project discovery.
---

Use Replit's object-storage signer for server-side private source reads and deletion. Keep signed read URLs server-only.

**Why:** Browser uploads signed through the sidecar worked, but the installed Google Storage client's reads failed with "Unable to detect a Project Id in the current environment." A successful browser upload therefore did not prove that server processing could read the object. Do not hardcode a Google project or change sidecar credentials to work around this.

**How to apply:** Preserve the canonical client configuration. Use the existing server-only signed-access helper for processing and cleanup, enforce the declared file-size limit while streaming, and never log signed URLs. Re-evaluate ambient client access only after verifying it on the running Replit environment.
