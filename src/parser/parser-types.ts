/**
 * Shared parser-internal types + tiny Result helper.
 * Ported from Exiled Exchange 2 (MIT) renderer/src/parser/Parser.ts; EE2 used
 * the `neverthrow` package, replaced by this dependency-free equivalent.
 */
import type { BaseType } from "../assets/data";
import type { ParsedItem } from "./parsed-item";

export type SectionParseResult = "SECTION_PARSED" | "SECTION_SKIPPED" | "PARSER_SKIPPED";

export interface ParserState extends ParsedItem {
  name: string;
  baseType: string | undefined;
  infoVariants: BaseType[];
}

export type ParserFn = (section: string[], item: ParserState) => SectionParseResult;
export type VirtualParserFn = (item: ParserState) => Err | void;

export interface Ok<T> {
  ok: true;
  value: T;
}
export interface Err {
  ok: false;
  error: string;
}
export type Result<T> = Ok<T> | Err;

export const ok = <T>(value: T): Ok<T> => ({ ok: true, value });
export const err = (error: string): Err => ({ ok: false, error });
