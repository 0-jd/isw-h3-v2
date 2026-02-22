# Prompt 05: Feature Signatures, H3 Compute, and Cache Insertions

```text
You are implementing step 5/10.

Read first:
- specs/specs.md sections 4, 5, 6
- specs/exampleResponse/featureServer.query.md

Goal:
Implement feature-level processing for changed layers: signature checks, H3 computation/filtering, and cache entry creation.

Required work:
1. Implement per-layer LRU cache manager keyed by feature signature.
2. Implement `makeSignature(feature)` with deterministic output.
   - If signature is null, skip feature.
3. Processing rules per feature:
   - If signature exists in cache: increment `epoch`, skip heavy compute.
   - If missing: compute H3 and create new cache entry.
4. Implement polygon-to-H3 conversion (`H3.polygonToCells`) and record `computeTime`.
5. Filter generated H3 indices against precomputed global sets:
   - Keep matches for `H3IndicesAOI`.
   - Keep matches for `H3IndicesBBOX`.
6. Build `FeatureCache` entry fields exactly from section 6 + 6.1 and 6.2 bbox normalization.
7. Insert new entries into cache with status `active` and correct timestamps.

Constraints:
- Keep arrays compact and efficient (`Uint32Array` where specified).
- Preserve source geometry/centroid/attributes in cache entry feature payload.
- Add logs for counts, skipped features, and compute timing.

Deliverables:
- Feature processing module.
- Cache manager abstraction.
- Unit tests for new/duplicate/null-signature scenarios.

Definition of done:
- New and existing features follow the exact section 4-6 behavior.
- Cache entries contain required fields and valid bbox values.
```

