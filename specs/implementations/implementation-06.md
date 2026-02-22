# Prompt 06: Cache Reconciliation and Trigger Dispatch

```text
You are implementing step 6/10.

Read first:
- specs/specs.md section 7

Goal:
Implement epoch-based reconciliation, trigger flag logic, and deferred removal cleanup.

Required work:
1. At start of layer-change processing initialize `trigger = false`.
2. Set `trigger = true` when:
   - A new feature signature is inserted.
   - A cache entry transitions `active -> removed`.
3. After processing all returned features, reconcile full layer cache:
   - Any entry with stale `epoch` becomes `status = "removed"`.
   - Set its `updatedAt` to current edit timestamp.
4. If `trigger === true`, call and `await evaluateTrigger(layerId, lastEditDate)`.
5. After `evaluateTrigger` resolves, permanently delete all `status === "removed"` entries.

Constraints:
- Removed entries must remain available during trigger evaluation.
- Cleanup must happen strictly after awaited trigger evaluation.
- Add structured logs for reconciliation counts and trigger decisions.

Deliverables:
- Reconciliation function integrated into layer pipeline.
- Tests for:
  - no trigger path
  - trigger by insertion
  - trigger by removal transition
  - deferred cleanup ordering

Definition of done:
- Section 7 behavior is fully implemented and validated by tests.
```

