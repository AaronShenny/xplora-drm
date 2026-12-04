---
name: Screenshot attribution limits
description: Why OCR corrections must never silently turn into viewer accusations
---

Match visible viewer IDs exactly; never silently select the nearest registered ID or correct ambiguous characters to fit the registry. A visible ID match identifies a marked copy, not the person who captured it.

**Why:** Even a clear, large synthetic screenshot produced a plausible hexadecimal ID with `f` misread as `1`. Fuzzy correction can turn OCR uncertainty into an accusation. Visible IDs can also be copied or edited, so exact matches are not forensic proof.

**How to apply:** Keep unmatched and unreadable outcomes explicit, show the detected ID, and offer manual lookup after visual inspection. Do not infer an identity when the watermark is absent or claim invisible tracing from the current shared visible-watermark video.
