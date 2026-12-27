import { Linter } from "eslint";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import ts from "typescript";
import { parser } from "typescript-eslint";

import { noImportFromSiblingTestsRule } from "../rule";

/** Options for one temporary rule test project. */
export interface RuleCaseOptions {
  /** Source text for the importer. */
  code: string;

  /** Importer path relative to the temporary project root. */
  filename: string;

  /** Additional files written into the project. */
  files?: Record<string, string>;

  /** TypeScript path aliases used by the project. */
  paths?: Record<string, string[]>;

  /** Whether to write a tsconfig for untyped parser cases. */
  tsconfig?: boolean;

  /** Exact tsconfig contents used to exercise malformed project metadata. */
  tsconfigContent?: null | string;

  /** Whether to run with TypeScript parser services. */
  typed?: boolean;
}

/**
 * Writes the project tsconfig used for module resolution.
 * @param projectRoot Temporary project root.
 * @param paths TypeScript path aliases used by the project.
 * @example
 * ```typescript
 * writeTsConfig("/tmp/project", { "@app/*": ["src/*"] });
 * ```
 */
const writeTsConfig = (
  projectRoot: string,
  paths: RuleCaseOptions["paths"],
): void => {
  writeFileSync(
    path.join(projectRoot, "tsconfig.json"),
    JSON.stringify({
      compilerOptions: {
        baseUrl: ".",
        module: "ESNext",
        moduleResolution: "Bundler",
        paths,
        target: "ESNext",
      },
    }),
  );
};

/**
 * Parses the project tsconfig into TypeScript compiler options.
 * @param projectRoot Temporary project root.
 * @returns Parsed compiler options.
 * @example
 * ```typescript
 * const compilerOptions = getProjectCompilerOptions("/tmp/project");
 * ```
 */
const getProjectCompilerOptions = (projectRoot: string): ts.CompilerOptions =>
  ts.getParsedCommandLineOfConfigFile(
    path.resolve(projectRoot, "tsconfig.json").replaceAll("\\", "/"),
    {},
    { ...ts.sys, onUnRecoverableConfigFileDiagnostic: (): void => void 0 },
  )?.options ?? {};

/**
 * Runs the rule in a temporary TypeScript project and cleans up its files.
 * @param options Rule case files and source.
 * @returns ESLint message identifiers.
 * @example
 * ```typescript
 * const messageIds = runRuleCase({ filename: "src/index.ts", code: "export {};" });
 * ```
 */
export const runRuleCase = (options: RuleCaseOptions): string[] => {
  const projectRoot = mkdtempSync(
    path.join(tmpdir(), "codeperfect-sibling-tests-"),
  );

  try {
    const files = { ...options.files, [options.filename]: options.code };

    for (const [relativePath, contents] of Object.entries(files)) {
      const absolutePath = path.join(projectRoot, relativePath);
      mkdirSync(path.dirname(absolutePath), { recursive: true });
      writeFileSync(absolutePath, contents);
    }

    const filename = path.join(projectRoot, options.filename);
    const typed = options.typed !== false;

    if (
      (typed || options.tsconfig !== false) &&
      options.tsconfigContent !== null
    ) {
      if (options.tsconfigContent === void 0) {
        writeTsConfig(projectRoot, options.paths);
      } else {
        writeFileSync(
          path.join(projectRoot, "tsconfig.json"),
          options.tsconfigContent,
        );
      }
    }

    const linter = new Linter({ configType: "flat", cwd: projectRoot });

    if (typed) {
      const program = ts.createProgram(
        [filename],
        getProjectCompilerOptions(projectRoot),
      );
      const config = [
        {
          files: ["**/*.ts"],
          languageOptions: {
            parser,
            parserOptions: {
              programs: [program],
              tsconfigRootDir: projectRoot,
            },
            sourceType: "module",
          },
          plugins: {
            codeperfect: {
              rules: {
                "no-import-from-sibling-tests": noImportFromSiblingTestsRule,
              },
            },
          },
          rules: { "codeperfect/no-import-from-sibling-tests": "error" },
        },
      ] as Parameters<typeof linter.verify>[1];

      return linter
        .verify(options.code, config, filename)
        .map((message) => message.messageId ?? "");
    }

    const config = [
      {
        files: ["**/*.ts"],
        languageOptions: { ecmaVersion: "latest", sourceType: "module" },
        plugins: {
          codeperfect: {
            rules: {
              "no-import-from-sibling-tests": noImportFromSiblingTestsRule,
            },
          },
        },
        rules: { "codeperfect/no-import-from-sibling-tests": "error" },
      },
    ] as Parameters<typeof linter.verify>[1];

    return linter
      .verify(options.code, config, filename)
      .map((message) => message.messageId ?? "");
  } finally {
    rmSync(projectRoot, { force: true, recursive: true });
  }
};
