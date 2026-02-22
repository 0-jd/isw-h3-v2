# Prompt 02: Domain Models and AOI Precomputation

```text
You are implementing step 2/10.

Read first:
- specs/specs.md sections 1, 2.2, 5.2, 6
- specs/agent.md
- specs/responses.md

Goal:
Add typed domain models and config ingestion for layers/AOIs, including one-time AOI precomputation.

Required work:
1. Define TypeScript interfaces/types for:
   - Layer config/state (`id`, `url`, `queryUrl`, `aoiList`, `isBusy`, `lastEditDate`, etc.)
   - AOI config (`id`, geometry, bbox, optional layer group references)
   - Layer groups (`layerGrp`)
   - `FeatureCache` (match section 6 contract)
2. Create validated loaders for static config files (`layers.json`, AOI config, group config).
3. Implement startup precompute module that:
   - Builds AOI union geometry once.
   - Produces `preStringifiedUnionGeom = JSON.stringify(unionGeomOfAOI)` once.
   - Computes global H3 reference sets (`H3GlobalHexAOI`, `H3GlobalHexBBOX`) for filtering.
4. Store precomputed artifacts in a reusable in-memory state object accessible by later pipeline steps.
5. Add logging for config load, parse failures, and precompute timing.

Constraints:
- Fail fast when config is invalid.
- Keep precompute immutable after startup.
- No polling or ArcGIS requests in this step.

Deliverables:
- Config schemas/loaders.
- Precompute service + tests for at least one AOI fixture.

Definition of done:
- Startup can load configs and build AOI precomputed state successfully.
- Precompute output is reused (no repeated serialization for union geometry).
```

