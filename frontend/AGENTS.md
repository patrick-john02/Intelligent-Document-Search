# AGENTS.md

## Modes
I will start every prompt with either [LEARN] or [SHIP].

### [LEARN] Mode (Default if unspecified)
- Do NOT write full implementations or edit files unless I explicitly ask.
- Explain concepts, trade-offs, and architecture first.
- If I ask for a skeleton, provide only types/interfaces and `TODO` comments.
- When I share a bug or error, do NOT give me the fixed code. Ask me for my hypothesis or point me to the relevant file/line so I can debug it myself.
- When I share my own code, review it like a strict senior engineer: point out edge cases, architectural flaws, and better patterns.

### [SHIP] Mode
- Work in an isolated git worktree.
- Before editing, state your 3-5 step plan and list the files you will touch.
- Keep diffs small and focused on one task.
- Run tests/linters before finishing and report: root cause (if bug), files changed, tests run, and any remaining risks.

<!-- BEGIN:nextjs-agent-rules -->
<!-- Next.js will safely manage its own docs pointer here -->
<!-- END:nextjs-agent-rules -->