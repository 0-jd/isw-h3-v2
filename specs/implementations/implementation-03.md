# Prompt 03: ArcGIS Client and Response Validation

```text
You are implementing step 3/10.

Read first:
- specs/specs.md sections 2 and 3
- specs/responses.md
- specs/schemas/featureServer.md
- specs/schemas/featureServer.query.md
- specs/exampleResponse/featureServer.md
- specs/exampleResponse/featureServer.query.md

Goal:
Implement ArcGIS API client modules for layer metadata and feature query with strict response validation.

Required work:
1. Implement `fetchLayerMetadata(layer)`:
   - GET FeatureServer layer metadata.
   - Validate required fields (`editingInfo.lastEditDate`, `fields`, etc.).
2. Implement primary key resolution exactly as spec section 2.1 priority:
   - GlobalID field first.
   - OID field second.
   - Fallback `*`.
3. Implement `queryLayerFeatures(layer, primaryKey, preStringifiedUnionGeom)`:
   - Use payload contract from section 2.3.
   - Send query to `/query` endpoint.
4. Validate query response:
   - Reject invalid payload if `spatialReference` is missing.
   - Return typed data for downstream processing.
5. Add robust error handling and contextual logs for URL, layer ID, timing, and failure reason.

Constraints:
- Do not implement polling loop yet.
- Keep client code isolated in `src/services/arcgis`.
- Do not guess schema fields beyond provided docs.

Deliverables:
- ArcGIS client module(s).
- Runtime validators/type guards.
- Unit tests with fixture-driven success/failure cases.

Definition of done:
- Metadata and query client methods work independently with typed outputs.
- Invalid responses fail clearly and are logged with enough context for debugging.
```

