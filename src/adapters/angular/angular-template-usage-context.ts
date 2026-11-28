import * as angular from "@angular/compiler";
import ts from "typescript";

import type { PublicMember } from "../../domain/architecture/no-unused-public-members/member-declaration-utilities";

export type AngularTemplateNode = ReturnType<
  typeof angular.parseTemplate
>["nodes"][number];

export type TemplateLocals = ReadonlyMap<string, angular.AST | undefined>;

export interface TemplateMemberPath {
  root: "component" | "implicit";
  segments: MemberPathSegment[];
}

export type TemplateNodeVisitor = (
  nodes: AngularTemplateNode[],
  locals: TemplateLocals,
  usage: TemplateUsageContext,
) => boolean;

export interface TemplateUsageContext {
  checker: ts.TypeChecker;
  component: ts.ClassDeclaration;
  componentSymbol: ts.Symbol;
  member: PublicMember;
}

type MemberPathSegment = { call: true } | { name: string };

export const withNames = (
  locals: TemplateLocals,
  names: readonly string[],
): TemplateLocals => {
  const extended = new Map(locals);
  for (const name of names) {
    extended.set(name, undefined);
  }
  return extended;
};

export const withAlias = (
  locals: TemplateLocals,
  name: string,
  value: angular.AST,
): TemplateLocals => new Map([...locals, [name, value]]);
