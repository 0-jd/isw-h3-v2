# Prompt 01: Foundation and Runtime Setup

```text
You are implementing step 1/10 of this project.

Read first:
- specs/specs.md (overview and section headings)
- specs/agent.md
- docs/vanta/README.md

Goal:
Set up a clean TypeScript service foundation only. Do not implement ArcGIS business logic yet.

Required work:
1. Initialize the Node + TypeScript project if missing (`package.json`, `tsconfig.json`).
2. Add core runtime/dev tooling needed for later steps (TypeScript build + test runner).
3. Create a logger module using `vanta-logger` with scoped loggers and contextual fields.
4. Create config loading with validation (environment + app config object).
5. Create baseline folder structure:
   - `src/config`
   - `src/logger`
   - `src/types`
   - `src/services`
   - `src/pipeline`
6. Create `src/main.ts` bootstrap with startup logging and graceful shutdown hooks.
7. Add scripts in `package.json` for `build`, `dev`, `start`, and `test`.

Constraints:
- TypeScript only.
- Keep it minimal and modular.
- Prefer async/non-blocking patterns by default.
- Include rich logs for startup/config validation failures.

Deliverables:
- All foundation files committed.
- A short `README` section describing how to run the service.

Definition of done:
- `npm run build` succeeds.
- `npm run test` runs (placeholder test is acceptable at this stage).
- Running the app prints structured startup logs via vanta logger.
```

