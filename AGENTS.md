# Project Agent Guidance

## Unused-Code Analysis

- Keep the unused-export and unused-public-member rules independently usable.
  Share analysis internally without relying on ESLint rule execution order or
  changing the export rule's behavior.
- Keep shared syntax, reference-symbol, and dependency facts independent of rule
  options. Apply API, test, and production-scope classifications in the owning rule.
- Follow [the approved member-analysis requirements](.specs/SPEC.md) when changing
  consumer scope or pruning searches; preserve local-member checks and public API
  exemptions.
- Follow the repository's [current architecture](docs/design/architecture.md);
  folder-based pruning must not hide actual usages that violate architecture rules.

## E2E Test Boundaries

- E2E tests must consume package-owned rules through public exports such as
  `codeperfectPlugin` or its presets; do not import concrete rule
  implementations from internal modules or rely on unexported symbols.

## Generated files

This section is managed by the repository tooling; edits inside it are
reverted on the next run.

The tooling generates and maintains the following files. Do not edit
them by hand; changes are overwritten on the next run:

- `.czrc`
- `.editorconfig`
- `.github/FUNDING.yml`
- `.github/ISSUE_TEMPLATE/bug_report.md`
- `.github/ISSUE_TEMPLATE/docs_request.md`
- `.github/ISSUE_TEMPLATE/feature_request.md`
- `.github/PULL_REQUEST_TEMPLATE/bug_fix.md`
- `.github/PULL_REQUEST_TEMPLATE/docs_update.md`
- `.github/PULL_REQUEST_TEMPLATE/feature.md`
- `.github/workflows/feature-pr.yml`
- `.github/workflows/release-pr.yml`
- `.github/workflows/release.yml`
- `.gitignore`
- `.husky/commit-msg`
- `.husky/post-merge`
- `.husky/pre-commit`
- `.nvmrc`
- `.prettierignore`
- `commitlint.config.ts`
- `eslint.config.ts`
- `lint-staged.config.ts`
- `patches/eslint-plugin-import-x+4.20.4.patch`
- `prettier.config.ts`
- `release.config.ts`
- `scripts/lint-staged.ts`
- `scripts/linux.ts`
- `scripts/nuke.ts`
- `stryker.config.json`
- `task-runner.json`
- `tsconfig.app.json`
- `tsconfig.base.json`
- `tsconfig.e2e.json`
- `tsconfig.json`
- `tsconfig.spec.json`
- `tsconfig.types.json`
- `typedoc.json`
- `vitest.config.e2e.ts`
- `vitest.config.ts`
- `vitest.setup.ts`

Managed `package.json` fields (`scripts`, `imports`, `exports`,
`engines`, and pinned dev dependencies) are rewritten by the tooling as well.

If you find a bug or incompatibility in a generated file, do not patch
the file. Report the problem to the user or the repository tooling
owner so the generator can be fixed instead.
