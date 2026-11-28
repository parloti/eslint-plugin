import type * as ts from "typescript";

import { getDeclarationKeys } from "../no-unused-exports/no-unused-exports-symbol-utilities";

export type SymbolIndex = Set<string | ts.Symbol>;

export const addIndexedSymbol = (
  index: SymbolIndex,
  symbol: ts.Symbol,
): void => {
  index.add(symbol);
  for (const key of getDeclarationKeys(symbol)) {
    index.add(key);
  }
};

export const hasIndexedSymbol = (
  index: SymbolIndex,
  symbol: ts.Symbol,
): boolean =>
  index.has(symbol) || !index.isDisjointFrom(getDeclarationKeys(symbol));
