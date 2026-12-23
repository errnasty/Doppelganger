## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- For codebase questions, first run `graphify query "<question>"` when graphify-out/graph.json exists. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).

## Changelog (user-facing "What's New")

The app shows users what changed since their last visit, sourced from `src/data/changelog.ts` (newest first). The newest entry's `id` is the watermark that drives the in-app "What's New" panel (`LATEST_CHANGELOG_ID`).

Before committing a **user-facing** change — a new feature, a visible behavior/UX change, or a notable fix — PREPEND a `ChangelogEntry` to `src/data/changelog.ts`:
- `id`: today's date, `"YYYY-MM-DD"` (append a letter suffix like `-a`/`-b` for multiple same-day entries so ids stay unique and sortable).
- `date`: human display date, e.g. `"July 13, 2026"`.
- `tag`: `"feature"`, `"improvement"`, or `"fix"`.
- `title` + `summary` (1–2 sentences) in plain, user-facing language — **no file paths, code, or internal jargon**. Optional `items` for bullets.

Purely internal work (refactors, tests, infra, dependency bumps, perf with no visible change) can be skipped. Keep `AGENTS.md` and `CLAUDE.md` identical.

## Modern web guidance

Before writing or changing anything that runs in the browser (HTML, CSS, client-side code, forms, animation, accessibility), check the current best practice in [Modern Web Guidance](https://github.com/GoogleChrome/modern-web-guidance), run from the repository root:

```sh
npx -y modern-web-guidance@latest search "<2-5 words for one UI pattern>"
npx -y modern-web-guidance@latest retrieve "<guide id>"
```

- Adapt the guides to React, Tailwind and Astryx. Follow each guide's fallback advice for features that aren't Baseline Widely available; don't add a polyfill or dependency for one without asking.
- `.mwgrc` turns off the tool's usage reporting. Keep it off, and keep personal or project details out of searches.
- Text fields: use `isEnter` from `@/lib/ui/keys`, never `e.key === "Enter"`. Small controls on touch screens: use the `tap-area` class.

## Design check

After changing how a screen looks, open it signed in at 390px and 1280px wide, in light and dark, and check it against two references:

- [Impeccable](https://github.com/pbakaus/impeccable) finds measurable problems (contrast, tiny text, skipped headings). On a source folder it only sees patterns, so point it at the running app too. `DO_NOT_TRACK=1` turns off its usage reporting; keep it on:

  ```sh
  DO_NOT_TRACK=1 npx -y impeccable detect src
  DO_NOT_TRACK=1 npx -y impeccable detect http://localhost:3000/login
  ```

- [Taste Skill](https://github.com/Leonxlnx/taste-skill) is for judgement: hierarchy, spacing, wording, and the habits that make a page look generated.

Use both as references. Don't run their `install` commands or add their hooks without asking. Where they disagree with this file or Astryx, this file wins.

House rules:

- People can change the fonts, colours, sizes, spacing, corners and shortcuts in Settings, so take them from tokens and never write a hex colour, pixel size or key by hand. `docs/customization.md` lists the tokens and shows how to add a setting.
- Controls, labels and lists use `--app-font-ui` (DM Sans unless changed). Headings use `editorial-display` (Source Serif 4 unless changed). The reading font from Settings is only for text people read at length (`prose-*`).
- Nothing smaller than 11px, and no all-capitals labels, section numbers or decorative lines above a heading.
- Text on `--brand` uses `text-brand-foreground`, never `text-white`. Every palette needs 4.5:1 in light and dark.
- Icons inside `Button` need no margin; the button spaces them.
- Every screen has one `h1`, visible or `sr-only`.
