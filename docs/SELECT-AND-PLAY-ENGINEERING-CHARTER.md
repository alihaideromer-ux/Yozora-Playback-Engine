# Yozora Select & Play — First-Principles Engineering Charter

**Status:** Governing charter for the reconstruction branch  
**Branch:** `rebuild/select-and-play-first-principles`  
**Created:** 2027-01-02

## 1. Purpose

Reconstruct the Yozora Playback Engine's existing capabilities into a simpler, practical and efficient select-and-play experience.

This is not a greenfield project. The existing engine is the reference implementation and source of proven functionality, lessons, provider behavior, contracts and test cases. Reuse what is understood and works; simplify responsibilities, execution paths and handoffs where the current implementation has become unnecessarily complex.

The intended user experience is:

**Select an anime → Yozora identifies it, resolves a playable stream and prepares playback automatically → Play.**

The user should not need to operate discovery, identity mapping, provider selection or fallback manually.

## 2. Guiding principles

Every design and implementation decision must be guided by these principles, in this order:

1. **First principles:** Start with the actual user or system problem. Understand why a capability is needed before deciding how to implement it.
2. **Practicality:** Prefer the smallest solution that works reliably in the real playback journey.
3. **Necessity:** Add a feature, abstraction, dependency or processing step only when a demonstrated requirement justifies it.
4. **Efficiency:** Avoid unnecessary network requests, repeated lookups, duplicate work, excess processing and avoidable handoffs.
5. **Speed:** Optimize the time and number of steps between anime selection and playback, without sacrificing correctness or reliability.
6. **Brick by brick:** Implement, verify and stabilize each bounded unit before building dependent work on top of it.

These principles are decision criteria, not slogans. When a proposed change conflicts with them, explain the trade-off and choose the simpler option that satisfies the actual requirement.

## 3. Product and architecture intent

Yozora is one playback engine with cooperating capabilities. The capabilities are not separate user workflows.

The intended responsibility boundaries are:

- **Identity Mapping:** Establish the selected anime's canonical identity and initiate the automatic resolution journey.
- **Discovery:** Supply missing title or identity information when the selected item does not contain enough reliable information. Discovery should not force an unnecessary manual search-results step when the identity can be resolved automatically.
- **Providers:** Encapsulate provider-specific lookup and stream extraction behavior.
- **Stream Orchestration:** Coordinate provider resolution, prioritization, retries and fallback; it owns provider-management decisions rather than duplicating provider extraction logic.
- **Playback:** Receive a prepared playable source/session and own player initialization and playback behavior.
- **Session Recovery:** Preserve and restore the information needed to resume a session; do not persist expiring media URLs as durable identity.
- **Episode Navigation:** Carry the user's intended episode and mode into the next resolution cycle.
- **Diagnostics:** Make the journey observable with useful, structured state and failure information without polluting the workflow with irrelevant requests or logs.

These are responsibility boundaries to validate against the code. Do not create a new module for every label automatically. Keep a capability inside an existing module when that is the simplest clear ownership.

## 4. Target select-and-play journey

The target end-to-end journey is:

1. A consumer passes the selected anime and the user's episode/mode intent to Yozora.
2. Identity Mapping establishes or validates the canonical identity.
3. If required identity information is missing or ambiguous, Discovery supplies candidate evidence and the system resolves the best valid match. Ask the user only when ambiguity cannot be resolved safely.
4. Stream Orchestration coordinates the relevant provider adapters.
5. Providers perform their own provider-specific lookup and extraction.
6. Orchestration evaluates available results, applies the defined fallback behavior and prepares a normalized playable result.
7. Playback receives the prepared result through a stable contract and starts playback.
8. Session Recovery and Diagnostics support the active session.
9. Episode Navigation starts the same resolution journey for the next selected episode.

**Core interaction: select once, resolve automatically, play when ready.**

The exact internal sequence may vary when cached identity, known provider IDs or other reliable information allow work to be skipped. Do not perform discovery or identity lookups merely because a fixed sequence says they should happen.

## 5. Brick-by-brick development lifecycle

Every implementation unit follows this lifecycle:

### 5.1 Define
State the problem, expected behavior, scope and measurable completion criteria. Identify what is explicitly out of scope.

### 5.2 Inspect
Inspect the current branch, existing implementation, tests, contracts and evidence. Identify reusable code and known provider behavior before writing replacements.

### 5.3 Choose the smallest design
Define the owning component, inputs, outputs, dependencies and failure behavior. Avoid speculative abstractions and premature generalization.

### 5.4 Implement one bounded change
Make the smallest coherent change that delivers the defined behavior. Do not bundle unrelated cleanup or feature work.

### 5.5 Verify
Run the narrowest relevant tests first, then integration and regression tests appropriate to the affected behavior. Test meaningful failure paths as well as the happy path.

### 5.6 Stabilize
Fix failures caused by the change before proceeding. If a test exposes an existing unrelated issue, record it separately rather than silently expanding scope.

### 5.7 Record and lock the brick
Document what changed, its contract, test commands/results, known limitations and remaining work. Mark it complete only when its acceptance criteria are met.

### 5.8 Build the next brick
Start dependent work only after the current brick is verified and stable.

## 6. Quality and regression rules

A brick is complete only when:

- It has one clear responsibility and an understood owner.
- Its inputs, outputs and relevant state transitions are defined.
- It does not duplicate another component's responsibility.
- Its expected behavior is demonstrated by tests or reproducible evidence.
- Relevant failure behavior is understood and tested.
- Integration with previously completed bricks is verified.
- No unresolved regression caused by the change remains.
- Its completion and any limitations are documented.

Keep tests close to the behavior they protect. Preserve regression cases for previously solved problems. Prefer deterministic offline tests for contracts and logic; use live provider tests only where live behavior is genuinely required and clearly distinguish their results from offline verification.

No process can promise zero bugs. The engineering goal is to reduce defect risk through small changes, explicit contracts, focused tests, regression protection and early detection.

## 7. Complexity controls

Do not introduce the following without a demonstrated need:

- Extra orchestration layers or multiple coordinators for the same journey.
- Duplicate title searches, identity lookups or provider requests.
- Multiple sources of truth for selected title, episode or session state.
- Provider-specific extraction logic in consumer applications or the playback UI.
- Abstractions that have only one caller and no real isolation benefit.
- Configuration switches for behavior that should have one reliable default.
- Manual user steps that the engine can resolve safely.
- Unrelated refactors bundled into a feature brick.
- New features before the minimum complete playback journey works.

When complexity is discovered, trace the actual responsibility and data flow before removing or consolidating anything. Do not delete proven behavior simply to reduce file count or lines of code.

## 8. Branch isolation and reuse

This reconstruction lives on its own branch:

`rebuild/select-and-play-first-principles`

Rules:

- The existing `main` implementation remains the reference and is not modified by this reconstruction.
- Reuse proven code selectively, after inspecting its behavior and dependencies.
- Keep the reconstruction independently testable.
- Do not change consumer integrations, stable APIs or production deployments as part of isolated branch work unless explicitly authorized.
- Do not merge, promote or replace the existing implementation without explicit review and approval.
- Record any behavior intentionally changed or not carried forward.

The branch is an isolated implementation path, not permission to alter production or consumer projects.

## 9. Milestone strategy

### Milestone 1 — Minimum complete select-and-play path

Demonstrate one complete journey:

**Select → Identify → Resolve → Prepare Stream → Play**

Keep the scope narrow. Use a known working title/provider path first. The milestone is complete only when the journey works end to end and its important failure behavior is understood.

### Subsequent milestones

Add or refine capabilities only when the working journey demonstrates the need. Potential areas include:

- Broader title and identity matching.
- Additional provider adapters and fallback cases.
- Episode navigation and sub/dub handling.
- Session persistence and refresh recovery.
- Subtitle and quality behavior.
- Additional playback recovery and diagnostics.

This list is not a commitment to implement every item immediately. Each item requires its own problem statement, necessity and acceptance criteria.

## 10. Project source of truth

Git project documentation governs the work. Chat is for execution, discussion and review; it is not the only record of project state.

Maintain and update the relevant project documents as they are established:

- **Architecture:** Actual modules, ownership, contracts and data flow.
- **Roadmap:** Bounded milestones, dependencies and completion criteria.
- **Progress:** Completed work, active brick, blockers and what remains.
- **Decisions:** Explicit technical choices and their reasons.
- **Evidence:** Test commands, results and reproducible acceptance evidence.
- **Tasks:** The next small, actionable implementation steps.

After each completed brick, update progress and evidence. Keep the roadmap finite and make the next step explicit. Do not claim a capability is complete based only on code being present.

## 11. Definition of success

The reconstruction is successful when a consumer can provide an anime selection and user intent through a clear interface, and Yozora reliably carries out identity resolution, provider coordination, stream preparation and playback without requiring the consumer to recreate those workflows.

The implementation should be simpler to understand, faster along the normal path, efficient in its use of requests and processing, testable in small units, and safe to extend without destabilizing verified behavior.

## 12. Governing principle

**Build something that works. Verify it. Stabilize it. Document it. Then build the next thing on top of it.**

We are not rebuilding Yozora to make it bigger or to replace every existing line of code. We are using what the existing system has taught us to create a simpler, more practical and more predictable select-and-play engine.

**One engine. One unified journey. Necessary capabilities. One verified brick at a time.**
