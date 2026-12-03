---
name: Short-clip watermark limits
description: Why the earlier PallyCon streaming-watermark recommendation was ruled out.
---

Do not recommend DoveRunner/PallyCon's documented streaming-watermark detection workflow for this sub-five-minute event without explicit provider confirmation of a different short-content solution.

**Why:** The official detection requirements checked on 2026-12-04 require five continuous minutes with two-second segments, ten minutes with four-second segments, or fifteen minutes with six-second segments. Combining shorter preprocessed sources does not satisfy that requirement. General marketing claims about screen-recording resilience obscure these practical limits.

**How to apply:** Before proposing any forensic-watermark provider, verify minimum recoverable clip duration and sample quality against the actual event. Do not assume that DRM availability means a usable watermark extraction service is included.

Source: https://docs.doverunner.com/content-security/forensic-watermarking/detecting/watermark-detection-service
