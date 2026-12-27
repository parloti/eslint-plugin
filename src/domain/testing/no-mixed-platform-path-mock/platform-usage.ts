import type * as ESTree from "estree";

/** Platform-specific `node:path` implementations. */
type PathPlatform = "posix" | "win32";

/** Source taken from a platform-specific implementation. */
interface PlatformSource {
  /** Node reported by the rule. */
  node: ESTree.Node;

  /** Platform that owns the member. */
  platform: PathPlatform;

  /** Description of the platform source used in the diagnostic. */
  source: string;
}

/** Platform sources discovered in one object literal. */
interface PlatformUsage {
  /** Whether a property reads a member from the host implementation. */
  hasHostMember: boolean;

  /** Whether a spread copies members from a non-platform (host) source. */
  hasHostSpread: boolean;

  /** First property whose value comes from a platform implementation. */
  platformMember: PlatformSource | undefined;

  /** Platforms referenced by members and spreads. */
  platforms: Set<PathPlatform>;

  /** First spread that copies a platform implementation. */
  platformSpread: PlatformSource | undefined;
}

/** Identifiers that commonly hold the host `node:path` module inside mock factories. */
const hostModuleNames = new Set(["actual", "nodePath", "path", "pathModule"]);

/**
 * Collects the platform sources used by an object literal.
 * @param node Object literal to inspect.
 * @returns Platform usage summary.
 * @example
 * ```typescript
 * const usage = collectPlatformUsage(objectExpression);
 * ```
 */
export function collectPlatformUsage(
  node: ESTree.ObjectExpression,
): PlatformUsage {
  const usage: PlatformUsage = {
    hasHostMember: false,
    hasHostSpread: false,
    platformMember: void 0,
    platforms: new Set(),
    platformSpread: void 0,
  };

  for (const property of node.properties) {
    if (property.type === "SpreadElement") {
      const platform = getPlatformNamespace(property.argument);
      if (platform === void 0) {
        usage.hasHostSpread = true;
      } else {
        usage.platformSpread ??= {
          node: property,
          platform,
          source: `...${platform}`,
        };
        usage.platforms.add(platform);
      }
      continue;
    }

    const platformMember = getPlatformMember(property);
    if (platformMember !== void 0) {
      usage.platformMember ??= platformMember;
      usage.platforms.add(platformMember.platform);
    } else if (isHostMemberRead(property)) {
      usage.hasHostMember = true;
    }
  }

  return usage;
}

/**
 * Reads a static property name from a member expression.
 * @param node Member expression to inspect.
 * @returns Property name when statically known.
 * @example
 * ```typescript
 * const name = getStaticPropertyName(memberExpression);
 * ```
 */
export function getStaticPropertyName(
  node: ESTree.MemberExpression,
): string | undefined {
  if (!node.computed && node.property.type === "Identifier") {
    return node.property.name;
  }

  return node.property.type === "Literal" &&
    typeof node.property.value === "string"
    ? node.property.value
    : void 0;
}

/**
 * Resolves a property value read from a platform implementation, such as `path.posix.relative`.
 * @param property Object property to inspect.
 * @returns Platform member details, if any.
 * @example
 * ```typescript
 * const member = getPlatformMember(property);
 * ```
 */
function getPlatformMember(
  property: ESTree.Property,
): PlatformSource | undefined {
  const { value } = property;
  if (value.type !== "MemberExpression") {
    return void 0;
  }

  const platform = getPlatformNamespace(value.object);
  const member = getStaticPropertyName(value);

  return platform === void 0 || member === void 0
    ? void 0
    : { node: property, platform, source: `${platform}.${member}` };
}

/**
 * Resolves the platform referenced by `x.posix`, `x.win32`, `posix`, or `win32`.
 * @param node Expression to inspect.
 * @returns Referenced platform, if any.
 * @example
 * ```typescript
 * const platform = getPlatformNamespace(expression);
 * ```
 */
function getPlatformNamespace(node: ESTree.Node): PathPlatform | undefined {
  if (node.type === "Identifier") {
    return toPlatform(node.name);
  }

  return node.type === "MemberExpression"
    ? toPlatform(getStaticPropertyName(node))
    : void 0;
}

/**
 * Checks whether a property reads a member from a likely host `node:path` binding,
 * such as `actual.sep`, `actual.default.sep`, or `path.sep`.
 * @param property Object property to inspect.
 * @returns Whether the value is a member read off a host module binding.
 * @example
 * ```typescript
 * const host = isHostMemberRead(property); // `sep: actual.sep`
 * ```
 */
function isHostMemberRead(property: ESTree.Property): boolean {
  const { value } = property;
  if (value.type !== "MemberExpression") {
    return false;
  }

  const member = getStaticPropertyName(value);
  if (member === "posix" || member === "win32") {
    return false;
  }

  let root: ESTree.Node = value;
  while (root.type === "MemberExpression") {
    root = root.object;
  }

  return root.type === "Identifier" && hostModuleNames.has(root.name);
}

/**
 * Narrows a name to a platform-specific path implementation.
 * @param name Candidate name.
 * @returns Platform name when the input is `posix` or `win32`.
 * @example
 * ```typescript
 * const platform = toPlatform("posix");
 * ```
 */
function toPlatform(name: string | undefined): PathPlatform | undefined {
  return name === "posix" || name === "win32" ? name : void 0;
}
