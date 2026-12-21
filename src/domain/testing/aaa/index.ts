export { analyzeTestBlock } from "./analyzer.analysis";

export {
  aaaPhaseOrder,
  countActStatements,
  getActTopLevelStatements,
  getFlattenedSections,
  getLineStartRange,
  getPhaseBoundaryComments,
} from "./analyzer.analysis.helpers";
export {
  getAssertDeclaredIdentifiers,
  getAssertionIdentifiers,
  hasAssertion,
  isValidAssertStatement,
  usesPrefix,
} from "./analyzer.assertions.helpers";
export {
  hasAsyncLogic,
  hasAwait,
  hasBlankLineBeforeComment,
  hasCapturableActResult,
  hasMutation,
  isMeaningfulActStatement,
  isSetupLikeStatement,
} from "./analyzer.classification.helpers";
export type {
  AaaPhase,
  LocatedComment,
  LocatedNode,
  SourceComment,
  TestBlockAnalysis,
} from "./types";
