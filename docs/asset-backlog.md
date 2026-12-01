# Engine Asset Backlog (Part 8)

When a story's visual beat needs a set, prop, action, expression, VFX, or on-screen text type that is not yet in `engine/catalog.json`:
1. Use a **literal fallback** for the episode (similar prop insert, silhouette, one of the 10 Neon Noir `screenTextTypes`, or kinetic keyword text over a matching action).
2. Log the missing reusable asset below.
3. During a **Backlog Session**, implement the most-requested items as reusable functions inside `engine/src/core/`, re-run `node engine/tools/export-catalog.mjs`, and remove the completed rows from this table.

## Open Requests

| Requested Asset | Category | Episode(s) | Fallback Used | Count |
| --- | --- | --- | --- | --- |
| `gold_bars` | `prop` | `test-vault-heist-60s` | `briefcase` (open) + `screenText` (`tv_news` / `monitor`) | 1 |
| `security_shutter` | `prop` | `test-vault-heist-60s` | `door_sign` (`LOCKDOWN`) + `shutter` SFX | 1 |
