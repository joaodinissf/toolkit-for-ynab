# Fork branches

This file describes `joaodinissf/toolkit-for-ynab`, a fork of
`toolkit-for-ynab/toolkit-for-ynab`. It lives only on `personal`: never include
it in a pull request to upstream. For everything else about the codebase, see
[`CLAUDE.md`](./CLAUDE.md).

| Branch               | What it is                                                                                   |
| -------------------- | -------------------------------------------------------------------------------------------- |
| `personal`           | The fork's default branch and the daily build: `develop` plus the fork's own work.           |
| `develop`            | Follows `upstream/develop`, and is the base for feature and fix PRs in the fork.             |
| `main`               | Mirrors `upstream/main`, the released version. Don't commit to it.                           |
| `feature/*`, `fix/*` | One change each, branched from `develop`. May be merged into `personal` before its PR lands. |

`develop` was an exact mirror of upstream until fork PR 4 was merged into it on
2026-12-27, so it now carries a commit that upstream doesn't have. To see the
current difference:

```bash
git log --oneline upstream/develop..origin/develop
```

## Rules

- **Pull requests go to the fork.** Pass `--repo joaodinissf/toolkit-for-ynab`
  to `gh`, because `gh` can default to upstream in a fork. Don't open or change
  anything upstream unless the owner asks for it.
- **Upstream contributions start from `upstream/develop`**, not from the fork's
  `develop` or `personal`, so that fork-only commits don't come along.
- **Fork-only changes target `personal`.** Examples are this file and the
  `Toolkit (Personal)` name in `src/manifest.development.json`.
- **Bring changes into `personal` by merging**, not rebasing or force-pushing.

## Building `personal`

```bash
yarn build:development
```

Load `dist/extension` as an unpacked extension. It appears as
`Toolkit (Personal)`. After a rebuild, reload it in `chrome://extensions` and
then reload any open YNAB tabs.
