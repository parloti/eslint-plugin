# `codeperfect/no-import-from-sibling-tests`

## Summary

Disallow imports from a `tests` directory that is a sibling of an enclosing `src` directory.

## Enabled by

- `architecture`
- `all`
- internal `codeperfect` plugin registry

## Rule Details

For every `src` directory containing the importing file, the rule checks whether the resolved import target is inside the `tests` directory next to that `src` directory. Workspace grouping directory names do not matter. TypeScript compiler options are used to resolve imports, including `paths` aliases; unresolved imports are ignored.

The rule checks static imports, re-exports, literal dynamic imports, literal `require()` calls, TypeScript import-equals declarations, and import types. Static no-substitution template literals are checked for dynamic imports and `require()` calls.

## Invalid

Given this directory layout:

```text
packages/
  billing/
    src/
      service.ts
    tests/
      fixtures.ts
```

```typescript
// packages/billing/src/service.ts
import { fixture } from "../tests/fixtures";
```

The same restriction applies under any grouping directory name:

```text
arbitrary-group/
  billing/
    src/
    tests/
```

## Valid

The rule allows importing from a nested `src/tests` directory because it is not a sibling of the enclosing `src` directory:

```typescript
// src/path/service.ts
import { helper } from "../tests/helper";
```

It also allows imports from another workspace's `tests` directory because that directory is not a sibling of the importing `src` directory.

## Notes

- Paths and aliases are resolved with the active TypeScript program when parser services are available, or the nearest `tsconfig.json` otherwise.
- Relative imports can still be checked when no TypeScript project is available, using standard TypeScript module resolution.
- Computed dynamic imports and `require()` arguments are not analyzed.
