# `codeperfect/prefer-inline-exports`

## Summary

Prefer exporting local declarations inline instead of using a separate named or default export statement.

## Enabled by

- `core`
- `all`
- internal `codeperfect` plugin registry

## Why this rule exists

Inline exports keep a declaration and its module visibility in one place. That makes it easier to see which top-level declarations form a module's public surface.

## Rule Details

- Checks top-level local declarations followed by `export { ... }` or `export default local`
- Supports variables, functions, classes, interfaces, type aliases, and enums
- Ignores re-exports, imported bindings, nested declarations, and declarations already exported inline
- Reports renamed exports and default exports of function or class declarations without an autofix
- Fixes a named export only when the declaration's every binding is already exported under the same name
- Preserves aliased exports and avoids autofixing export lists that contain comments

## Invalid

```typescript
const value = 1;
export { value };
```

```typescript
function createValue() {
  return 1;
}

export { createValue };
```

```typescript
interface User {
  id: string;
}

export type { User };
```

## Valid

```typescript
export const value = 1;
```

```typescript
export function createValue() {
  return 1;
}
```

```typescript
export interface User {
  id: string;
}
```

## Autofix

The rule adds `export` to the local declaration and removes its matching same-name export specifier. When a declaration binds multiple names, every bound name must already appear as a same-name specifier in that export list; otherwise the rule reports without fixing so the module does not gain new exports.

For example:

```typescript
const first = 1;
const second = 2;
export { first, second };
```

becomes:

```typescript
export const first = 1;
export const second = 2;
```

Renamed exports such as `export { value as publicValue }`, `export { value as default }`, and `export default value` are reported without a fix because converting them could change the module's public names or binding behavior. `export default value` is only reported when `value` is a function or class declaration, since those are the only declarations with an inline default-export form. Type-only exports of value declarations are also left for manual refactoring.
