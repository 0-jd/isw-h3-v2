# Prompt 10: Rendering Pipeline, Image Embeds, and Final Hardening

```text
You are implementing step 10/10.

Read first:
- specs/specs.md section 10
- specs/agent.md

Goal:
Implement image rendering and image-channel publishing, then harden the full pipeline with integration coverage.

Required work:
1. Implement map tile provider abstraction:
   - MapTiler provider
   - generic unauthenticated provider (e.g., OSM-compatible)
   - provider selected via config
2. Implement `renderImage({ candidates, aoiID, layerID })`:
   - Generate one image per candidate.
   - Merge geometry from `H3IndicesAOI ∪ H3IndicesBBOX`.
   - Draw AOI boundary, non-candidate features, and highlighted candidate style.
   - Apply framing logic:
     - candidate-centered if candidate area < 30% AOI area
     - AOI-centered otherwise
3. Send one embed per image to configured Discord image channel with required fields:
   - session ID
   - coordinates (DMS)
   - affected AOI
   - feature attributes
   - statistics blocks
   - image attachment in embed
4. Add integration tests for the full changed-layer path:
   - layer change detected
   - cache update + trigger
   - AOI eval + render dispatch
   - Discord send calls
5. Add operational docs:
   - run instructions
   - required env vars
   - dry-run behavior
   - troubleshooting notes

Constraints:
- Keep rendering and Discord concerns modular.
- Prioritize speed and non-blocking behavior.
- Maintain detailed structured logging across the full flow.

Deliverables:
- Rendering service + provider adapters.
- Image-channel embed sender.
- End-to-end integration test(s) and updated docs.

Definition of done:
- Section 10 requirements are implemented and validated with automated tests/mocks.
- Full pipeline from polling to reporting is runnable in a local dry-run environment.
```

