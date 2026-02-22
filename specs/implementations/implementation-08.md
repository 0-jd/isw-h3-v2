# Prompt 08: AOI Evaluation, Coverage Metrics, and Confirmation UX

```text
You are implementing step 8/10.

Read first:
- specs/specs.md section 9
- docs/vanta/README.md

Goal:
Implement AOI-level candidate evaluation, coverage computation, and the Discord info-channel report with YES/NO confirmation handling.

Required work:
1. Implement `evaluateAOI({ aoiID, layerID })`:
   - Resolve AOI and layer.
   - Handle AOI targeting modes:
     - direct layer
     - layer group (`layerGrp`) with membership check
   - Build RBush from active cache entries relevant to this AOI.
   - Exit early when no candidates.
2. Compute AOI coverage using H3 intersections:
   - Use `aoi.H3IndicesAOI` and candidate `featureCache.H3IndicesAOI`.
   - Support union across candidates before ratio.
   - Compute coverage ratio and area-based metrics.
3. Send Discord embed to info channel including:
   - coverage metrics
   - timing metrics
   - timestamps
   - trigger condition YES/NO
4. If trigger condition met, append `**Place Bet?**` and YES/NO buttons.
5. Implement 30-second confirmation window:
   - YES: invoke bet execution service hook.
   - NO: post cancellation follow-up.
   - timeout: post timeout cancellation follow-up.

Constraints:
- Do not execute real bet logic here; call a service interface.
- Include session IDs and rich context in logs.
- Keep Discord client/service abstraction isolated from core logic.

Deliverables:
- `evaluateAOI` implementation.
- Discord embed/interaction service for info channel.
- Tests for YES/NO/timeout behavior.

Definition of done:
- Section 9.1-9.5 behavior works end-to-end with mocked Discord + mocked bet service.
```

