// The key path of a `[pipe.<name>.inputs]` table header, between its brackets, as
// TOML allows it to be written: whitespace around the brackets and the dots, and
// each segment bare or quoted (`[pipe . x . inputs ]`, `[pipe."x".inputs]`). A
// deeper header such as `[pipe.x.inputs.notes]` does not match.
//
// Both readers of that header use this one source: the TextMate grammar's
// `pipeInputsSection` (Oniguruma, entry.ts) and the semantic-token provider's
// INPUTS_TABLE_HEADER (JavaScript, semanticTokenProvider.ts). It is written in the
// syntax both engines share: plain and non-capturing groups, no lookbehind.

const quotedOrBare = (bare: string) => `(?:${bare}|"${bare}"|'${bare}')`;

export const PIPE_INPUTS_KEY_PATH =
  `\\s*${quotedOrBare('pipe')}`
  + `\\s*\\.\\s*${quotedOrBare('[a-z][a-z0-9_]*')}`
  + `\\s*\\.\\s*${quotedOrBare('inputs')}\\s*`;
