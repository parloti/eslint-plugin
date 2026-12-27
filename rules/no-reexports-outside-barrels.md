# `codeperfect/no-reexports-outside-barrels`

## Summary

Disallow re-exporting values or types from other modules outside configured barrel files.

## Enabled by

- `barrel-files`
- internal `codeperfect` plugin registry

## Why this rule exists

Re-exports should be centralized in designated barrel files. Allowing them in regular modules makes module boundaries harder to follow and weakens the intended architecture.

Non-barrel modules should only export values and types they define locally.

## Options

```typescript
type Options = {
  allowedBarrelNames?: string[]; // default: ["index"]
};
```

- `allowedBarrelNames`
  - Defines which filenames are treated as barrel files

## Rule Details

- A **re-export** is any export that forwards values or types from another module:
  - `export * from "./x"`
  - `export { foo } from "./x"`
  - `export { foo as bar } from "./x"`
  - `export type Alias = ImportedType` when `ImportedType` is imported
  - `export type Alias = Namespace.ImportedType` when `Namespace` is imported
  - `type Alias = ImportedType; export { Alias }` when `ImportedType` is imported
- An exported type alias is reported only when its right-hand side is a single imported type reference without type arguments. For example, `ImportedType<T>` is not reported as a direct re-export.

- Re-exports are only allowed in files whose name matches `allowedBarrelNames`
- Non-barrel files must not:
  - re-export from another module
  - import a value and immediately export it
  - export a type alias whose right-hand side is a single imported type reference without type arguments

### Allowed in non-barrel files

- exporting locally defined values and types
- exporting locally declared functions, classes, constants, or type aliases

### Allowed in barrel files

- all forms of re-export

## Invalid

### Re-export in non-barrel file

```typescript
export * from "./dependency";
```

```typescript
export { feature } from "./dependency";
```

### Import + export (re-export pattern)

```typescript
import { feature } from "./dependency";
export { feature };
```

```typescript
import { feature as baseFeature } from "./dependency";
export { baseFeature as feature };
```

```typescript
import type { FeatureOptions as ImportedFeatureOptions } from "./dependency";
export type FeatureOptions = ImportedFeatureOptions;
```

## Valid

### Barrel file (e.g. index.ts)

```typescript
// index.ts
export * from "./feature";
```

```typescript
// index.ts
export { feature } from "./feature";
```

### Local exports

```typescript
export const feature = 1;
```

```typescript
function createFeature() {
  return 1;
}

export { createFeature };
```

```typescript
export function run() {
  return 1;
}
```

### Type aliases that add type arguments

```typescript
import type { FeatureOptions } from "./dependency";
export type FeatureOptionsCollection<T> = FeatureOptions<T>;
```
