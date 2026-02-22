# Prompt 04: Layer Polling and Change Detection

```text
You are implementing step 4/10.

Read first:
- specs/specs.md section 1 and section 3
- specs/agent.md

Goal:
Build the periodic layer monitoring loop with first-run handling and no-change short-circuit behavior.

Required work:
1. Implement scheduler/poller that iterates all configured layers on a fixed interval.
2. For each layer processing cycle:
   - Set `isBusy = true` at start.
   - Fetch metadata and read `editingInfo.lastEditDate`.
   - Handle first-run initialization (`layer.lastEditDate` null/empty).
   - If unchanged timestamp: set `isBusy = false` and stop this layer immediately.
   - If changed timestamp: continue to feature query path.
3. Integrate ArcGIS client from step 3 for changed layers.
4. Query response handling:
   - If invalid response: set `isBusy = false`, stop layer.
   - If zero features: update `layer.lastEditDate`, set `isBusy = false`, stop layer.
   - If non-empty features: hand off to a placeholder feature processor function.
5. Ensure each layer failure is isolated (one bad layer must not crash the whole cycle).

Constraints:
- Keep processing non-blocking and efficient.
- Include detailed logs for each branch (first run, no change, changed, invalid, empty).
- Do not implement feature cache internals in this step (use placeholder).

Deliverables:
- Polling/orchestration module.
- Clear per-layer lifecycle logs.
- Tests for branch behavior.

Definition of done:
- Poll loop behaves exactly per section 1 and section 3 state transitions.
- `isBusy` is correctly reset in all terminal branches.
```

