import type { ExplicitNull } from "../../../explicit-null";

/** Minimal parser node shape used by this rule. */
export interface AstNode {
  /** Child nodes that contain this node. */
  parent?: AstNode | ExplicitNull;
  /** Source offsets for this node. */
  range?: SourceRange;
  /** Parser node name. */
  type: string;
}

/** One declaration that can be matched to a local export specifier. */
export interface DeclarationCandidate {
  /** All names introduced by the declaration. */
  boundNames: readonly string[];
  /** Whether its declaration syntax belongs to the type or value namespace. */
  namespace: "type" | "value";
  /** Source declaration node. */
  node: AstNode;
}

/** Default export whose value is a local identifier. */
export interface ExportDefaultDeclarationNode extends AstNode {
  /** Default export value expression. */
  declaration: AstNode;
  /** Parser node name. */
  type: "ExportDefaultDeclaration";
}

/** Local named export declaration. */
export interface ExportNamedDeclarationNode extends AstNode {
  /** TypeScript type-only export modifier. */
  exportKind?: string;
  /** Optional module source for re-exports. */
  source?: AstNode | ExplicitNull;
  /** Exported specifiers. */
  specifiers: ExportSpecifierNode[];
  /** Parser node name. */
  type: "ExportNamedDeclaration";
}

/** An identifier reference in an export list. */
export interface ExportSpecifierNode extends AstNode {
  /** Name exposed by the module. */
  exported: AstNode;
  /** Local binding referenced by the specifier. */
  local: AstNode;
}

/** Identifier-like parser node. */
export interface IdentifierNode extends AstNode {
  /** Identifier spelling. */
  name: string;
  /** Parser node name. */
  type: "Identifier";
}

/** Named declaration node supported by the rule. */
export interface NamedDeclarationNode extends AstNode {
  /** Declared local name. */
  id: ExplicitNull | IdentifierNode;
}

/** Program node containing top-level statements. */
export interface ProgramNode extends AstNode {
  /** Statements in source order. */
  body: AstNode[];
  /** Parser node name. */
  type: "Program";
}

/** Minimal Program scope view needed for resolving local exports. */
export interface ProgramScope {
  /** Program block owned by this scope. */
  block?: AstNode;
  /** Variables visible directly in the Program scope. */
  set?: ReadonlyMap<string, ScopeVariable>;
  /** ESLint scope category. */
  type?: string;
}

/** Local export paired with the declaration it resolves to. */
export interface ResolvedSpecifier {
  /** Candidate local declaration. */
  candidate: DeclarationCandidate;
  /** Whether every scope definition for this binding is supported. */
  hasOnlySupportedDefinitions: boolean;
  /** Export syntax node. */
  specifier: ExportSpecifierNode;
}

/** One scope definition supplied by ESLint or typescript-eslint. */
export interface ScopeDefinition {
  /** Declaring AST node. */
  node?: AstNode;
  /** Parent AST node for definition forms that use a declarator node. */
  parent?: AstNode;
}

/** Minimal scope manager view needed to locate the Program scope. */
export interface ScopeManagerView {
  /** All scopes created for the source file. */
  scopes?: readonly ProgramScope[];
}

/** Source range attached to parser nodes and ESLint comments. */
export type SourceRange = [number, number];

/** Top-level variable declaration. */
export interface VariableDeclarationNode extends AstNode {
  /** Individual bindings in this statement. */
  declarations: VariableDeclaratorNode[];
  /** Variable declaration kind (`var`, `let`, or `const`). */
  kind: string;
  /** Parser node name. */
  type: "VariableDeclaration";
}

/** One module-scope binding from ESLint's scope manager. */
interface ScopeVariable {
  /** Definition nodes associated with this binding. */
  defs?: readonly ScopeDefinition[];
}

/** Variable declarator with a binding pattern. */
interface VariableDeclaratorNode extends AstNode {
  /** Binding pattern that introduces one or more names. */
  id: AstNode;
  /** Parser node name. */
  type: "VariableDeclarator";
}
