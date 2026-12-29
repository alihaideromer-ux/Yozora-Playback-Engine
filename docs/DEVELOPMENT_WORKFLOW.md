# Development Workflow and Continuity Protocol

## Source of truth

GitHub is the durable source of truth. Chat conversations are working sessions and must not be the only place where project state, decisions, or test results exist.

## Start of every session

Before making changes:
1. Read `PROJECT_STATUS.md`.
2. Read the latest relevant checkpoint under `docs/`.
3. Inspect the active PR, including head branch, base branch, and latest head SHA.
4. Inspect recent commits and the latest relevant CI runs.
5. Check the repository branch list when branch identity or lineage matters.
6. State the current goal and planned smallest next test to the user.

Never assume a branch, commit, PR, build, or test result from an earlier chat is still current. Verify it.

## During work

- Keep one clearly named active branch per workstream.
- Do not silently switch branches or retarget PRs.
- Before editing, confirm the exact branch and current file version/SHA.
- Make focused commits with descriptive messages.
- Separate experimental POCs from production engine changes.
- Record important architecture choices and rejected approaches in `DECISIONS.md`.
- Test the riskiest assumption before broad implementation.
- Do not report a build or test as passed until its actual run result is checked.
- Never include secrets, live tokens, or unredacted captures in commits.

## End of every milestone or session

Update:
- `PROJECT_STATUS.md`: active branch, PR, latest commit, goal, next milestone, verified/pending state.
- Relevant checkpoint in `docs/`: exact test setup, observations, results, reproduction steps.
- `DECISIONS.md`: durable decisions and reasons.

Then provide the user a compact handoff:
- Current branch and PR.
- Latest commit.
- What changed.
- What is verified.
- What remains unknown.
- Exact next action.
- Links to the GitHub records.

## Branch and PR discipline

- A branch is a workstream, not a chat thread.
- A PR is the review boundary for that workstream.
- Keep POCs as drafts until the user explicitly agrees the milestone is ready for review/merge.
- Before merge, verify base branch, head SHA, CI status, changed files, and regression coverage.
- Do not merge or delete branches without explicit authorization.
- Do not infer that similarly named branches are interchangeable; inspect their commit ancestry.

## Recovery when context is lost

Reconstruct state from GitHub in this order:
1. `PROJECT_STATUS.md`
2. Active PR and its head/base SHA
3. Latest relevant checkpoint document
4. `DECISIONS.md`
5. Recent commits and CI runs
6. Branch list/history if necessary

If records conflict, trust the current repository state and CI over stale chat summaries, then reconcile the documentation.
