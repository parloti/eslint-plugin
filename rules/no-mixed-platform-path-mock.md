# `codeperfect/no-mixed-platform-path-mock`

## Summary

Disallow `node:path` mocks that mix members of `path.posix` or `path.win32`
with members of the host `node:path` implementation.

## Enabled by

- `all`
- `testing`

## Why this rule exists

`node:path` behaves differently on each operating system. On Windows the host
implementation is `path.win32` (`sep` is `\`); on Linux CI it is `path.posix`
(`sep` is `/`).

A test that simulates another platform by replacing only some members, for
example `relative: actual.posix.relative` on top of `...actual`, mixes two
implementations. The mix differs per machine, so a test can pass on a Windows
workstation and fail in a Linux pipeline (or the reverse). This rule catches
that pattern during local lint, before the change reaches CI.

## Rule Details

The rule inspects object literals inside the factory of `vi.mock`,
`vi.doMock`, `vi.unstable_mockModule`, or `jest.mock` when the mocked module is
`path` or `node:path` (including `import("node:path")`).

An object is reported when it uses a platform implementation — a property
read from one (`x.posix.member`, `x.win32.member`, `posix.member`, or
`win32.member`) or a spread of one (`...x.posix`, `...posix`) — and also:

- spreads a non-platform source, such as `...actual` or `...actual.default`;
- reads a member from a likely host binding such as `actual.sep`,
  `actual.default.sep`, or `path.sep`; or
- mixes `posix` and `win32` sources.

Member reads off bindings the rule cannot recognize as host `node:path`
(such as `helpers.custom`) are not treated as host members.

### Non-goals

- Mocks that replace members with custom functions such as `vi.fn()`.
- `vi.spyOn(path, ...)` and other non-factory mocks.
- Other OS differences (line endings, case sensitivity, file locking). A Linux
  validation run remains the broad check for those.

## Invalid

```typescript
vi.doMock("node:path", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:path")>();
  return {
    ...actual,
    default: {
      ...(actual.default ?? actual),
      relative: actual.posix.relative, // ❌ host `sep`, posix `relative`
    },
  };
});
```

```typescript
vi.mock("node:path", () => ({ ...path.win32, join: path.posix.join })); // ❌
```

```typescript
vi.mock("node:path", () => ({ ...path, ...path.posix })); // ❌
```

## Valid

```typescript
vi.doMock("node:path", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:path")>();
  return { ...actual.posix, default: actual.posix };
});
```

```typescript
vi.mock("node:path", () => ({ ...path.posix, relative: path.posix.relative }));
```
