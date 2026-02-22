# Prompt 09: Polymarket Client and Bet Execution Reporting

```text
You are implementing step 9/10.

Read first:
- specs/specs.md section 9.5.1
- specs/responses.md
- specs/schemas/polymarket.event.md
- specs/schemas/polymarket.market.md
- specs/exampleResponse/polymarket.event.md
- specs/exampleResponse/polymarket.market.md

Goal:
Implement the Polymarket integration path used after user confirms YES, including execution summary reporting.

Required work:
1. Build Polymarket API client methods for:
   - event-by-slug
   - market-by-slug
2. Add parsing/normalization for mixed field types (numeric strings, encoded JSON arrays, optional fields).
3. Implement bet execution service interface:
   - Input: AOI/market context + budget/shares strategy
   - Output: fill-level execution results
4. Create execution report payload for Discord including:
   - total shares bought
   - total USD spent
   - average price
   - per-fill breakdown (shares, price, subtotal)
   - execution start/end/duration
5. Send second Discord report after successful execution.

Constraints:
- Add `dryRun` mode defaulting to true to avoid accidental live trades.
- Handle API failures with retries/backoff and clear logs.
- Keep order execution module isolated and testable.

Deliverables:
- Polymarket client + normalizers.
- Bet execution service (real or mocked adapter boundary).
- Discord execution-report sender.
- Tests for parser and reporting.

Definition of done:
- Section 9.5.1 report contract is satisfied with deterministic output from test fixtures.
```

