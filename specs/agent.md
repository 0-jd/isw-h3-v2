The `./specs.md` file serves as a **guiding reference**, not a strict implementation contract. It is meant to convey intent and direction rather than be followed verbatim. You are free to rename variables or adjust structure where it improves clarity or design.

Not all edge cases or implementations are covered. You are expected to complete them **faithfully**, without breaking existing behavior.

### Logging & Debugging

Logging is a **core requirement**.

* This project uses a logging library documented at `../docs/vanta/README.md`.
* Logging must be applied consistently and thoroughly.
* Provide as much contextual information as possible to aid debugging.
* Debuggability is a top priority.

### Guidelines, Schemas, and Documentation

Although `specs.md` provides guidance on logic and flow, it does **not** guarantee full coverage. Do not follow it blindly—new logic, functions, or ideas may be required as implementation evolves.

* Review the documentation for every package and tool used.
* Schemas and example responses are provided for most API calls.
* Do **not** guess response structures.
* Refer to `./responses.md` for schemas and examples.
* When in doubt, check the schema first; if it’s insufficient, refer to the example response.

### Priorities

* **Primary priority:** Speed
* All other concerns are lower priority.
* Use non-blocking code wherever possible.

---

Below are the **dos and don’ts** for this project:

### Code Quality & Structure

* **Keep the code simple.** Avoid over-engineering.
* **Do not write unnecessary code blocks.** Every line should have a clear purpose.
* **Write modular functions** that are easy to isolate, reuse, and test.
* If the **same logic appears verbatim in more than 5 lines across different places**, extract it into its own function.

### Comments & Readability

* **Avoid excessive comments.**
  Comment *only* when the intent is not obvious from the code itself.
* The code should be **self-documenting by default**—names and structure should explain the logic.
* Do **not** clutter the codebase with redundant or obvious comments.

### Language & Style

* **Use TypeScript exclusively.**
* **Do not use emojis** anywhere in the codebase.
* Maintain consistent formatting and naming conventions throughout.

### Performance & Intent

* **Prioritize speed and efficiency.**
* Not everything is fully documented in `specs.md`—you’re expected to **reason through the gaps** and ensure the implementation matches the intended behavior and requirements.

### Dependencies

* **Install New/Extra Node.js packages** when appropriate.
* Do not reinvent the wheel unless there is a clear, justified reason.

### Additional Guidelines

* Fail fast and clearly when something goes wrong.
* Avoid hidden side effects—functions should do one thing and do it predictably.
* Keep configuration and logic cleanly separated.
* Contents market with (IMPORANT!) are important and must be followed and read everytime in each new session.

That’s the standard. Stick to it.
