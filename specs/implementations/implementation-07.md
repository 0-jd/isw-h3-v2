# Prompt 07: Trigger Pipeline and AOI Prefiltering

```text
You are implementing step 7/10.

Read first:
- specs/specs.md section 8

Goal:
Implement `evaluateTrigger(layerId, lastEditDate)` with RBush prefiltering and AOI fan-out.

Required work:
1. Resolve AOI IDs from `layer.aoiList`.
2. Build triggered feature set:
   - Include cache entries where `updatedAt === lastEditDate`.
3. Load triggered features into an RBush index using feature bbox.
4. For each AOI:
   - Query RBush with AOI bbox.
   - If no candidates: continue.
   - If candidates found: run in parallel:
     - `evaluateAOI({ aoiID, layerID })`
     - `renderImage({ candidates, aoiID, layerID })`
5. Keep this function focused on orchestration and spatial prefiltering only.

Constraints:
- Preserve non-blocking behavior.
- Add per-AOI logs for candidate counts and execution timing.
- `evaluateAOI` and `renderImage` can be stubs if not implemented yet, but contract must match.

Deliverables:
- `evaluateTrigger` implementation.
- RBush integration utilities.
- Tests for candidate/no-candidate AOI branches.

Definition of done:
- Section 8 flow executes correctly and dispatches AOI tasks only when candidates exist.
```

