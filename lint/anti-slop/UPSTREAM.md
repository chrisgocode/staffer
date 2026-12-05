# anti-slop (vendored)

Copied from [dmmulroy/anti-slop](https://github.com/dmmulroy/anti-slop) at commit `63dbb09f73438e550a6991dc6d778f979ffbf183` (2026-11-20). The project has no npm package and expects to be copied in.

Copied: `src/index.ts`, `src/rules/*.ts` (without the tests), `src/shared/`, `src/vendor/`, and `LICENSE`. The opt-in Effect rules (`src/effect/`) were left out because this repo doesn't use Effect. The upstream rule tests use `RuleTester` from `oxlint/plugins-dev`, which doesn't run under Bun.

`package.json` here only marks the folder as an ES module so Node loads the `.ts` files without a warning. The folder is excluded from `tsc` and from oxlint, because it follows upstream's settings, not ours.

To update, copy the same paths from a newer upstream commit, review the diff, and update the commit above. Every rule is enabled in `.oxlintrc.json` under `anti-slop/`.
