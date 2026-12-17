/**
 * Compile-time checks that a Zod schema and a TypeScript interface describe the same shape.
 *
 * `Same` is mutual assignability: a field missing from the schema, a wrong type, or an optional
 * field where the interface requires one all fail `tsc`. Usage:
 *   type _Check = Assert<Same<z.output<typeof ConceptFileSchema>, ConceptFile>>;
 */

export type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;

export type Assert<T extends true> = T;
