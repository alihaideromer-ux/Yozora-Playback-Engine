# Yozora Lab Index

## Purpose

Yozora Lab is the evidence workspace for investigating streaming behavior and developing playback/provider capabilities. The existing HLS Lab remains the working playback and provider test environment; the Investigation Lab is an internal module opened from within that workspace. It adds durable project, investigation, capture, evidence, decision, and checkpoint organization around the existing tools.

**Primary rule:** manage states and evidence, not conversations. A fresh session must be able to recover why work exists, where it stands, what evidence supports it, and the exact next action.

## Lab project register

| ID | Project | Lifecycle | Purpose achievement | Current location |
|---|---|---|---|---|
| LAB-001 | Investigation Lab foundation | Active | Partially achieved | M1 and M2 complete; M3 parser reuse defined; real Anixio playlist evidence pending. See [PROJECT_STATUS.md](PROJECT_STATUS.md) |
| INV-ANIXIO-001 | Anixio playback-resolution investigation | Active | Partially achieved | Capture inventory and current checkpoint below |

Lifecycle and purpose achievement are independent. A project may be paused while its purpose is partially achieved, or completed while a broader objective remains unachieved.

### Lifecycle values

- Project: Created, Active, Paused, Blocked, Completed, Abandoned.
- Investigation: Created, Active, Paused, Blocked, Completed, Abandoned.
- Experiment/capture: Planned, In progress, Incomplete, Validated, Rejected, Archived.

### Purpose-achievement values

- Not evaluated
- Not yet achieved
- Partially achieved
- Achieved

## Investigation register

### INV-ANIXIO-001 — How Anixio resolves and delivers SUB/DUB playback

- **Parent project:** LAB-001
- **Question:** How does Anixio resolve and deliver subtitle and dub playback, and what evidence can Yozora use to represent the behavior?
- **Lifecycle:** Active
- **Purpose achievement:** Partially achieved
- **Current stage:** Initial HLS request/response behavior captured; matched SUB/DUB comparison remains open.
- **Evidence quality rule:** Page-path track labels are LOW confidence unless independently confirmed by player track events or equivalent direct evidence.
- **Detailed capture inventory:** [PROJECT_STATUS.md](PROJECT_STATUS.md)
- **Recovery instructions:** [CHECKPOINT.md](CHECKPOINT.md)

## Current capture inventory

| Capture ID | Episode | Track | State | Completeness | Notes |
|---|---:|---|---|---|---|
| ANX-E02-SUB-001 | 2 | SUB | Validated | Complete | Earlier controlled SUB capture; HLS master/media data inspected. |
| ANX-E01-DUB-001 | 1 | DUB | Validated | Complete, 42/42 parts | Current DUB capture; track classification comes from page path and is LOW confidence. |
| ANX-E01-SUB-001 | 1 | SUB | Planned | Not captured | Required matched comparison against Episode 1 DUB. |

Do not compare Episode 2 SUB against Episode 1 DUB as if episode were a controlled variable. The next matched capture must use Episode 1 SUB with the same selectable server/settings as Episode 1 DUB.

## Evidence and record conventions

- Assign stable IDs; display names may change without changing identity.
- Preserve original capture exports and metadata. Never overwrite raw evidence with normalized analysis.
- Structured findings must link to the evidence that supports them and state confidence.
- Keep secrets, cookies, signed tokens, and unrelated telemetry out of durable records.
- Cross-link records instead of copying the same detailed facts into multiple documents.
- Record negative results and missing evidence explicitly; absence of evidence is not proof of absence.

## Continuity documents

- [PROJECT_STATUS.md](PROJECT_STATUS.md) — current objective, scope, status, milestones, and evidence inventory.
- [DECISIONS.md](DECISIONS.md) — durable decisions and their rationale.
- [CHECKPOINT.md](CHECKPOINT.md) — exact session recovery and next action.
- [M1_PLAN.md](M1_PLAN.md) — first vertical slice, record model, feasibility probe, and exit criteria.
- [M3_PLAN.md](M3_PLAN.md) — first structured-analysis slice, parser reuse, validation gates, and exact next action.

## Engineering learnings

- [MEGAVID_PROVIDER_INTEGRATION_LEARNINGS.md](docs/MEGAVID_PROVIDER_INTEGRATION_LEARNINGS.md) — lessons from integrating an AniList-ID-based MP4 resolver into shared provider orchestration, plus concrete Lab improvement opportunities and a reusable provider checklist.

## Change log

- 2026-12-28: Initial index created on `feat/lab-investigation-workspace-v1`.
- 2026-12-28: Added M1 vertical-slice plan and storage feasibility criteria.
- 2026-12-29: M1 capture workflow verified end-to-end, including import of the downloaded workspace JSON in Incognito and recovery of both raw parts with complete integrity status.
- 2026-12-29: Added and verified the Investigation Lab entry inside the HLS Lab navigation and Engineering tools grid; M2 complete.
- 2026-12-29: M3 feasibility review found an existing reusable HLS playlist parser and regression tests; real Anixio playlist analysis awaits importing the actual playlist body as raw evidence.
- 2027-01-02: Added MegaVid provider integration learnings and a reusable provider/Lab improvement checklist.
