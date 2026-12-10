import { describe, it, expect, vi, beforeEach } from 'vitest';

// ---------- vscode mock ----------
// vi.mock is hoisted — factory must be self-contained (no references to outer variables)

vi.mock('vscode', () => {
  class SemanticTokensLegend {
    tokenTypes: string[];
    tokenModifiers: string[];
    constructor(tokenTypes: string[], tokenModifiers: string[]) {
      this.tokenTypes = tokenTypes;
      this.tokenModifiers = tokenModifiers;
    }
  }

  class SemanticTokensBuilder {
    tokens: any[] = [];
    legend: any;
    constructor(legend: any) {
      this.legend = legend;
    }
    push(line: number, char: number, length: number, tokenType: number, tokenModifiers: number = 0) {
      this.tokens.push({ line, char, length, tokenType, tokenModifiers });
    }
    build() {
      return { data: this.tokens };
    }
  }

  return { SemanticTokensLegend, SemanticTokensBuilder };
});

import { PipelexSemanticTokensProvider } from '../semanticTokenProvider';

// ---------- helpers ----------

interface PushedToken {
  line: number;
  char: number;
  length: number;
  tokenType: number;
  tokenModifiers: number;
}

// Token type indices (must match semanticTokenProvider.ts TOKEN_TYPES)
const TOKEN = {
  mthdsConcept: 0,
  mthdsPipeType: 1,
  mthdsDataVariable: 2,
  mthdsPipeName: 3,
  mthdsPipeSection: 4,
  mthdsConceptSection: 5,
  mthdsModelRef: 6,
} as const;

const DECLARATION_FLAG = 1; // 1 << 0

function makeDocument(lines: string[]) {
  return {
    lineCount: lines.length,
    lineAt: (n: number) => ({ text: lines[n] }),
  } as any;
}

const cancelToken = {} as any;

let provider: PipelexSemanticTokensProvider;

async function getTokens(lines: string[]): Promise<PushedToken[]> {
  const doc = makeDocument(lines);
  const result = await provider.provideDocumentSemanticTokens(doc, cancelToken);
  return (result as any).data;
}

// ---------- tests ----------

beforeEach(() => {
  provider = new PipelexSemanticTokensProvider();
});

describe('Table headers with declaration modifier', () => {
  it('colors [concept.FeatureAnalysis] with declaration flag', async () => {
    const tokens = await getTokens(['[concept.FeatureAnalysis]']);

    expect(tokens).toHaveLength(2);

    // "concept" keyword
    expect(tokens[0]).toEqual({
      line: 0,
      char: 1, // after '['
      length: 7, // "concept"
      tokenType: TOKEN.mthdsConceptSection,
      tokenModifiers: DECLARATION_FLAG,
    });

    // "FeatureAnalysis" name
    expect(tokens[1]).toEqual({
      line: 0,
      char: 9, // after "[concept."
      length: 15, // "FeatureAnalysis"
      tokenType: TOKEN.mthdsConcept,
      tokenModifiers: DECLARATION_FLAG,
    });
  });

  it('colors [pipe.analyze_features] with declaration flag', async () => {
    const tokens = await getTokens(['[pipe.analyze_features]']);

    expect(tokens).toHaveLength(2);

    // "pipe" keyword
    expect(tokens[0]).toEqual({
      line: 0,
      char: 1,
      length: 4, // "pipe"
      tokenType: TOKEN.mthdsPipeSection,
      tokenModifiers: DECLARATION_FLAG,
    });

    // "analyze_features" name
    expect(tokens[1]).toEqual({
      line: 0,
      char: 6, // after "[pipe."
      length: 16, // "analyze_features"
      tokenType: TOKEN.mthdsPipeName,
      tokenModifiers: DECLARATION_FLAG,
    });
  });

  it('colors [concept] alone (no name part)', async () => {
    const tokens = await getTokens(['[concept]']);

    expect(tokens).toHaveLength(1);
    expect(tokens[0]).toEqual({
      line: 0,
      char: 1,
      length: 7,
      tokenType: TOKEN.mthdsConceptSection,
      tokenModifiers: DECLARATION_FLAG,
    });
  });

  it('colors [pipe] alone (no name part)', async () => {
    const tokens = await getTokens(['[pipe]']);

    expect(tokens).toHaveLength(1);
    expect(tokens[0]).toEqual({
      line: 0,
      char: 1,
      length: 4,
      tokenType: TOKEN.mthdsPipeSection,
      tokenModifiers: DECLARATION_FLAG,
    });
  });

  it('handles leading whitespace in table headers', async () => {
    const tokens = await getTokens(['  [concept.Name]']);

    expect(tokens).toHaveLength(2);
    expect(tokens[0]).toEqual({
      line: 0,
      char: 3, // 2 spaces + '['
      length: 7,
      tokenType: TOKEN.mthdsConceptSection,
      tokenModifiers: DECLARATION_FLAG,
    });
    expect(tokens[1]).toEqual({
      line: 0,
      char: 11, // 2 spaces + '[' + 'concept' + '.'
      length: 4, // "Name"
      tokenType: TOKEN.mthdsConcept,
      tokenModifiers: DECLARATION_FLAG,
    });
  });
});

describe('Output/refines concept references (no modifier)', () => {
  it('colors output = "FeatureAnalysis"', async () => {
    const tokens = await getTokens(['output = "FeatureAnalysis"']);

    expect(tokens).toHaveLength(1);
    expect(tokens[0]).toEqual({
      line: 0,
      char: 10, // len('output = "')
      length: 15, // "FeatureAnalysis"
      tokenType: TOKEN.mthdsConcept,
      tokenModifiers: 0,
    });
  });

  it('colors refines = "images.ImgGenPrompt" — concept only (domain handled by grammar)', async () => {
    const tokens = await getTokens(['refines = "images.ImgGenPrompt"']);

    expect(tokens).toHaveLength(1);
    expect(tokens[0]).toEqual({
      line: 0,
      char: 18, // len('refines = "images.')
      length: 12, // "ImgGenPrompt"
      tokenType: TOKEN.mthdsConcept,
      tokenModifiers: 0,
    });
  });

  it('colors output = "Text[]" — concept only, ignores multiplicity', async () => {
    const tokens = await getTokens(['output = "Text[]"']);

    expect(tokens).toHaveLength(1);
    expect(tokens[0]).toEqual({
      line: 0,
      char: 10, // len('output = "')
      length: 4, // "Text"
      tokenType: TOKEN.mthdsConcept,
      tokenModifiers: 0,
    });
  });

  it('colors output = "legal.Contract" — concept only (domain handled by grammar)', async () => {
    const tokens = await getTokens(['output = "legal.Contract"']);

    expect(tokens).toHaveLength(1);
    expect(tokens[0]).toEqual({
      line: 0,
      char: 16, // len('output = "legal.')
      length: 8, // "Contract"
      tokenType: TOKEN.mthdsConcept,
      tokenModifiers: 0,
    });
  });

  it('colors output = "InvoiceDetails[5]" — concept only, ignores specific multiplicity', async () => {
    const tokens = await getTokens(['output = "InvoiceDetails[5]"']);

    expect(tokens).toHaveLength(1);
    expect(tokens[0]).toEqual({
      line: 0,
      char: 10, // len('output = "')
      length: 14, // "InvoiceDetails"
      tokenType: TOKEN.mthdsConcept,
      tokenModifiers: 0,
    });
  });

  it('colors inputs = { page = "Page[4]" } — concept only, ignores specific multiplicity', async () => {
    const tokens = await getTokens(['inputs = { page = "Page[4]" }']);

    expect(tokens).toHaveLength(2);

    expect(tokens[0]).toEqual({
      line: 0,
      char: 11, // after 'inputs = { '
      length: 4, // "page"
      tokenType: TOKEN.mthdsDataVariable,
      tokenModifiers: 0,
    });

    expect(tokens[1]).toEqual({
      line: 0,
      char: 19, // after 'inputs = { page = "'
      length: 4, // "Page"
      tokenType: TOKEN.mthdsConcept,
      tokenModifiers: 0,
    });
  });

  it('colors output with trailing comment', async () => {
    const tokens = await getTokens(['output = "FeatureAnalysis" # comment']);

    expect(tokens).toHaveLength(1);
    expect(tokens[0]).toEqual({
      line: 0,
      char: 10,
      length: 15,
      tokenType: TOKEN.mthdsConcept,
      tokenModifiers: 0,
    });
  });

  it('colors output with leading whitespace', async () => {
    const tokens = await getTokens(['    output = "Text"']);

    expect(tokens).toHaveLength(1);
    expect(tokens[0]).toEqual({
      line: 0,
      char: 14, // len('    output = "')
      length: 4, // "Text"
      tokenType: TOKEN.mthdsConcept,
      tokenModifiers: 0,
    });
  });
});

describe('Single-line inputs', () => {
  it('colors inputs = { photo = "native.Image" }', async () => {
    const tokens = await getTokens(['inputs = { photo = "native.Image" }']);

    expect(tokens).toHaveLength(2);

    // "photo" variable
    expect(tokens[0]).toEqual({
      line: 0,
      char: 11, // after 'inputs = { '
      length: 5, // "photo"
      tokenType: TOKEN.mthdsDataVariable,
      tokenModifiers: 0,
    });

    // "Image" concept type (domain "native" handled by grammar)
    expect(tokens[1]).toEqual({
      line: 0,
      char: 27, // after 'inputs = { photo = "native.'
      length: 5, // "Image"
      tokenType: TOKEN.mthdsConcept,
      tokenModifiers: 0,
    });
  });

  it('colors inputs = { names = "Text[]" } — variable + concept only', async () => {
    const tokens = await getTokens(['inputs = { names = "Text[]" }']);

    expect(tokens).toHaveLength(2);

    // "names" variable
    expect(tokens[0]).toEqual({
      line: 0,
      char: 11, // after 'inputs = { '
      length: 5, // "names"
      tokenType: TOKEN.mthdsDataVariable,
      tokenModifiers: 0,
    });

    // "Text" concept (not "Text[]")
    expect(tokens[1]).toEqual({
      line: 0,
      char: 20, // after 'inputs = { names = "'
      length: 4, // "Text"
      tokenType: TOKEN.mthdsConcept,
      tokenModifiers: 0,
    });
  });

  it('colors inputs = { contract = "legal.Contract" } — variable + concept only', async () => {
    const tokens = await getTokens(['inputs = { contract = "legal.Contract" }']);

    expect(tokens).toHaveLength(2);

    // "contract" variable
    expect(tokens[0]).toEqual({
      line: 0,
      char: 11, // after 'inputs = { '
      length: 8, // "contract"
      tokenType: TOKEN.mthdsDataVariable,
      tokenModifiers: 0,
    });

    // "Contract" concept only (domain "legal" handled by grammar)
    expect(tokens[1]).toEqual({
      line: 0,
      char: 29, // after 'inputs = { contract = "legal.'
      length: 8, // "Contract"
      tokenType: TOKEN.mthdsConcept,
      tokenModifiers: 0,
    });
  });

  it('colors multiple input entries', async () => {
    const tokens = await getTokens(['inputs = { a = "TypeA", b = "TypeB" }']);

    expect(tokens).toHaveLength(4);

    // "a" variable
    expect(tokens[0].tokenType).toBe(TOKEN.mthdsDataVariable);
    expect(tokens[0].length).toBe(1);

    // "TypeA" concept
    expect(tokens[1].tokenType).toBe(TOKEN.mthdsConcept);
    expect(tokens[1].length).toBe(5);

    // "b" variable
    expect(tokens[2].tokenType).toBe(TOKEN.mthdsDataVariable);
    expect(tokens[2].length).toBe(1);

    // "TypeB" concept
    expect(tokens[3].tokenType).toBe(TOKEN.mthdsConcept);
    expect(tokens[3].length).toBe(5);
  });
});

describe('Multi-line inputs (state machine)', () => {
  it('colors entries across multiple lines', async () => {
    const tokens = await getTokens([
      'inputs = {',
      '    photo = "native.Image",',
      '    text = "Text"',
      '}',
    ]);

    expect(tokens).toHaveLength(4);

    // Line 1: "photo" variable
    expect(tokens[0]).toEqual({
      line: 1,
      char: expect.any(Number),
      length: 5,
      tokenType: TOKEN.mthdsDataVariable,
      tokenModifiers: 0,
    });

    // Line 1: "Image" concept (domain "native" handled by grammar)
    expect(tokens[1]).toEqual({
      line: 1,
      char: expect.any(Number),
      length: 5, // "Image" only
      tokenType: TOKEN.mthdsConcept,
      tokenModifiers: 0,
    });

    // Line 2: "text" variable
    expect(tokens[2]).toEqual({
      line: 2,
      char: expect.any(Number),
      length: 4,
      tokenType: TOKEN.mthdsDataVariable,
      tokenModifiers: 0,
    });

    // Line 2: "Text" concept
    expect(tokens[3]).toEqual({
      line: 2,
      char: expect.any(Number),
      length: 4,
      tokenType: TOKEN.mthdsConcept,
      tokenModifiers: 0,
    });
  });

  it('stops tracking after closing brace', async () => {
    const tokens = await getTokens([
      'inputs = {',
      '    photo = "native.Image"',
      '}',
      'output = "Result"',
    ]);

    // Should have: photo var, native.Image concept, Result concept
    expect(tokens).toHaveLength(3);

    // Last token should be on line 3 (output line)
    expect(tokens[2]).toEqual({
      line: 3,
      char: 10, // len('output = "')
      length: 6, // "Result"
      tokenType: TOKEN.mthdsConcept,
      tokenModifiers: 0,
    });
  });

  it('does not enter multi-line state when closing brace is on the same line (with trailing comment)', async () => {
    const tokens = await getTokens([
      'inputs = { a = "TypeA" } # comment',
      'output = "FeatureAnalysis"',
    ]);

    // inputs line: a variable + TypeA concept (matched by multi-line fallback, which parses the content)
    // output line: FeatureAnalysis concept (must NOT be swallowed by multi-line state)
    expect(tokens).toHaveLength(3);

    expect(tokens[0].tokenType).toBe(TOKEN.mthdsDataVariable);
    expect(tokens[0].line).toBe(0);

    expect(tokens[1].tokenType).toBe(TOKEN.mthdsConcept);
    expect(tokens[1].line).toBe(0);

    expect(tokens[2]).toEqual({
      line: 1,
      char: 10,
      length: 15, // "FeatureAnalysis"
      tokenType: TOKEN.mthdsConcept,
      tokenModifiers: 0,
    });
  });

  it('does not enter multi-line state for empty inputs = {}', async () => {
    const tokens = await getTokens([
      'inputs = {}',
      'output = "Result"',
    ]);

    // inputs = {} has no entries inside
    // output line must still be processed
    expect(tokens).toHaveLength(1);
    expect(tokens[0]).toEqual({
      line: 1,
      char: 10,
      length: 6, // "Result"
      tokenType: TOKEN.mthdsConcept,
      tokenModifiers: 0,
    });
  });
});

describe('Result variables', () => {
  it('colors result = "first_result"', async () => {
    const tokens = await getTokens(['{ pipe = "step_one", result = "first_result" }']);

    expect(tokens).toHaveLength(1);
    expect(tokens[0]).toEqual({
      line: 0,
      char: 31, // position of "first_result" in the string
      length: 12,
      tokenType: TOKEN.mthdsDataVariable,
      tokenModifiers: 0,
    });
  });

  it('colors batch_over and batch_as variables', async () => {
    const tokens = await getTokens([
      '{ pipe = "step", batch_over = "items", batch_as = "item", result = "out" }',
    ]);

    expect(tokens).toHaveLength(3);

    // batch_over -> "items"
    expect(tokens[0].tokenType).toBe(TOKEN.mthdsDataVariable);
    expect(tokens[0].length).toBe(5); // "items"

    // batch_as -> "item"
    expect(tokens[1].tokenType).toBe(TOKEN.mthdsDataVariable);
    expect(tokens[1].length).toBe(4); // "item"

    // result -> "out"
    expect(tokens[2].tokenType).toBe(TOKEN.mthdsDataVariable);
    expect(tokens[2].length).toBe(3); // "out"
  });

  it('colors a dotted batch_over path as one variable', async () => {
    const tokens = await getTokens(['{ pipe = "describe_page", batch_over = "catalog.pages", batch_as = "page" }']);

    expect(tokens).toHaveLength(2);
    expect(tokens[0]).toEqual({
      line: 0,
      char: 40, // "catalog.pages"
      length: 13,
      tokenType: TOKEN.mthdsDataVariable,
      tokenModifiers: 0,
    });
  });
});

describe('Binding steps', () => {
  /** The text each token covers, in push order. */
  function covered(lines: string[], tokens: PushedToken[]): string[] {
    return tokens.map(t => lines[t.line].slice(t.char, t.char + t.length));
  }

  it('colors the from path and the result of a binding step in a multi-line steps array', async () => {
    const lines = [
      'steps = [',
      '  { from = "invoice.total", result = "total_amount" },',
      '  { pipe = "write_receipt", result = "receipt" },',
      ']',
    ];
    const tokens = await getTokens(lines);

    expect(tokens).toEqual([
      // result -> "total_amount" (the step-variable pass runs before the steps scanner)
      { line: 1, char: 38, length: 12, tokenType: TOKEN.mthdsDataVariable, tokenModifiers: 0 },
      // from -> "invoice.total"
      { line: 1, char: 12, length: 13, tokenType: TOKEN.mthdsDataVariable, tokenModifiers: 0 },
      // result -> "receipt"
      { line: 2, char: 38, length: 7, tokenType: TOKEN.mthdsDataVariable, tokenModifiers: 0 },
    ]);
  });

  it('colors every binding step on a single-line steps array', async () => {
    const lines = ['steps = [{ from = "invoice.total", result = "total" }, { from = "invoice.date", result = "date" }]'];
    expect(covered(lines, await getTokens(lines))).toEqual(['total', 'date', 'invoice.total', 'invoice.date']);
  });

  it('colors a field name that carries capitals', async () => {
    const lines = ['steps = [{ from = "order.lineItems", result = "lines" }]'];
    expect(covered(lines, await getTokens(lines))).toEqual(['lines', 'order.lineItems']);
  });

  it('does not color a from key in an input slot\'s hints', async () => {
    const lines = ['inputs = { notes = { concept = "Text", hints = { from = "sender" } } }'];
    // the slot name and its concept, never the hint value
    expect(covered(lines, await getTokens(lines))).toEqual(['notes', 'Text']);
  });

  it('does not color a from key in a table nested inside a step', async () => {
    const lines = ['steps = [{ pipe = "ask", result = "answer", meta = { from = "sender" } }]'];
    expect(covered(lines, await getTokens(lines))).toEqual(['answer']);
  });

  it('does not color a from key in a PipeParallel branch', async () => {
    const lines = ['branches = [{ from = "invoice.total", result = "total" }]'];
    expect(covered(lines, await getTokens(lines))).toEqual(['total']);
  });

  it('counts brackets and braces outside strings and comments only', async () => {
    const lines = [
      'steps = [ # a ] or } here closes nothing',
      '  { pipe = "odd]}name", result = "first" }, { from = "invoice.total", result = "total" },',
      ']',
    ];
    expect(covered(lines, await getTokens(lines))).toEqual(['first', 'total', 'invoice.total']);
  });

  it('abandons a steps array left open when a table header follows', async () => {
    const lines = ['steps = [', '[pipe.next]', '{ from = "invoice.total" }'];
    const tokens = await getTokens(lines);
    expect(tokens.filter(t => t.line === 2)).toHaveLength(0);
  });

  it('does not color a top-level from key, as a concept structure field would write it', async () => {
    const tokens = await getTokens(['[concept.Email.structure]', 'from = "sender"']);
    expect(tokens).toHaveLength(0);
  });
});

describe('False positives (should produce NO tokens)', () => {
  it('does not color plain definition strings', async () => {
    const tokens = await getTokens(['definition = "Some description"']);
    expect(tokens).toHaveLength(0);
  });

  it('does not color structure field type = "text"', async () => {
    const tokens = await getTokens(['{ type = "text", required = true }']);
    expect(tokens).toHaveLength(0);
  });

  it('does not color lines inside template strings', async () => {
    const tokens = await getTokens([
      'prompt_template = """',
      'This is a template with @injection',
      'And $template_variable',
      '"""',
    ]);
    expect(tokens).toHaveLength(0);
  });

  it('does not color comment lines', async () => {
    const tokens = await getTokens(['# output = "SomeType"']);
    expect(tokens).toHaveLength(0);
  });

  it('does not color empty lines', async () => {
    const tokens = await getTokens(['', '  ', '']);
    expect(tokens).toHaveLength(0);
  });

  it('does not color generic table headers', async () => {
    const tokens = await getTokens(['[concept.FeatureAnalysis.structure]']);
    expect(tokens).toHaveLength(0);
  });
});

describe('Integration: multi-element document', () => {
  it('colors a complete pipe definition', async () => {
    const tokens = await getTokens([
      '[pipe.analyze_features]',
      'type = "PipeLLM"',
      'definition = "Analyze features"',
      'inputs = { photo = "native.Image" }',
      'output = "FeatureAnalysis"',
      'model = "$gpt-4o"',
    ]);

    // [pipe.analyze_features] -> pipe section + pipe name (both declaration)
    // inputs = { photo = "native.Image" } -> variable + concept
    // output = "FeatureAnalysis" -> concept
    // type, definition, model -> not handled by semantic provider
    expect(tokens).toHaveLength(5);

    // Pipe section header
    expect(tokens[0].tokenType).toBe(TOKEN.mthdsPipeSection);
    expect(tokens[0].tokenModifiers).toBe(DECLARATION_FLAG);

    expect(tokens[1].tokenType).toBe(TOKEN.mthdsPipeName);
    expect(tokens[1].tokenModifiers).toBe(DECLARATION_FLAG);

    // Input variable
    expect(tokens[2].tokenType).toBe(TOKEN.mthdsDataVariable);
    expect(tokens[2].line).toBe(3);

    // Input concept type
    expect(tokens[3].tokenType).toBe(TOKEN.mthdsConcept);
    expect(tokens[3].line).toBe(3);

    // Output concept
    expect(tokens[4].tokenType).toBe(TOKEN.mthdsConcept);
    expect(tokens[4].line).toBe(4);
  });

  it('colors a sequence pipe with steps', async () => {
    const tokens = await getTokens([
      '[pipe.gen_sequence]',
      'type = "PipeSequence"',
      'inputs = { data = "InputData" }',
      'output = "FinalResult"',
      'steps = [',
      '    { pipe = "step_one", result = "first_result" },',
      '    { pipe = "step_two", batch_over = "items", batch_as = "item", result = "second_result" },',
      ']',
    ]);

    // Table header: pipe section + pipe name
    // inputs: variable + concept
    // output: concept
    // step_one result: variable
    // step_two: batch_over + batch_as + result = 3 variables
    // Total: 2 + 2 + 1 + 1 + 3 = 9
    expect(tokens).toHaveLength(9);

    // Verify step result tokens
    const stepTokens = tokens.filter(t => t.line >= 5);
    expect(stepTokens).toHaveLength(4);
    expect(stepTokens.every(t => t.tokenType === TOKEN.mthdsDataVariable)).toBe(true);
  });
});

describe('getSemanticTokensLegend', () => {
  it('returns the correct legend', () => {
    const legend = provider.getSemanticTokensLegend();

    expect(legend.tokenTypes).toEqual([
      'mthdsConcept',
      'mthdsPipeType',
      'mthdsDataVariable',
      'mthdsPipeName',
      'mthdsPipeSection',
      'mthdsConceptSection',
      'mthdsModelRef',
    ]);
    expect(legend.tokenModifiers).toEqual(['declaration']);
  });
});

describe('Expanded input slots', () => {
  // MTHDS gives a slot two equivalent forms: `notes = "Text"` and
  // `notes = { concept = "Text", hints = { intent = "prose" } }`. In the expanded form
  // the slot name is still the thing to colour — `concept` is a schema keyword the
  // TextMate grammar already paints as a property name — and the hints are presentation
  // intent, which the semantic layer must leave alone entirely.

  it('colors the corpus line: slot names and concepts only, never the schema keywords', async () => {
    // The `inputs` line of test-data/mthds-corpus/entries/
    // feature_intent_hints_reading_circle/bundle.mthds, verbatim.
    const tokens = await getTokens([
      'inputs = { title = "BookTitle", notes = { concept = "Text", hints = { intent = "prose" } } }',
    ]);

    expect(tokens).toEqual([
      // string form: slot name + concept
      { line: 0, char: 11, length: 5, tokenType: TOKEN.mthdsDataVariable, tokenModifiers: 0 },
      { line: 0, char: 20, length: 9, tokenType: TOKEN.mthdsConcept, tokenModifiers: 0 },
      // expanded form: the slot name, then the concept out of the slot table.
      // Nothing on `concept`, `hints`, `intent` or `prose`.
      { line: 0, char: 32, length: 5, tokenType: TOKEN.mthdsDataVariable, tokenModifiers: 0 },
      { line: 0, char: 53, length: 4, tokenType: TOKEN.mthdsConcept, tokenModifiers: 0 },
    ]);
  });

  it('keeps the block open past an expanded slot so later slots are still colored', async () => {
    // The shape from the ledger item: before the scanner, the hints table's `}` ended
    // the block and `extra` went uncolored.
    const tokens = await getTokens([
      'inputs = {',
      '    notes = { concept = "Text", hints = { intent = "prose" } },',
      '    extra = "Other"',
      '}',
      'output = "Result"',
    ]);

    expect(tokens).toEqual([
      { line: 1, char: 4, length: 5, tokenType: TOKEN.mthdsDataVariable, tokenModifiers: 0 },
      { line: 1, char: 25, length: 4, tokenType: TOKEN.mthdsConcept, tokenModifiers: 0 },
      { line: 2, char: 4, length: 5, tokenType: TOKEN.mthdsDataVariable, tokenModifiers: 0 },
      { line: 2, char: 13, length: 5, tokenType: TOKEN.mthdsConcept, tokenModifiers: 0 },
      { line: 4, char: 10, length: 6, tokenType: TOKEN.mthdsConcept, tokenModifiers: 0 },
    ]);
  });

  it('follows a slot table spread over several lines', async () => {
    const tokens = await getTokens([
      'inputs = {',
      '    notes = {',
      '        concept = "Text",',
      '        hints = { intent = "prose" }',
      '    },',
      '    extra = "Other"',
      '}',
    ]);

    expect(tokens).toEqual([
      // the slot name, on the line that opens its table
      { line: 1, char: 4, length: 5, tokenType: TOKEN.mthdsDataVariable, tokenModifiers: 0 },
      // the concept, a line later, with no token on the `concept` keyword
      { line: 2, char: 19, length: 4, tokenType: TOKEN.mthdsConcept, tokenModifiers: 0 },
      { line: 5, char: 4, length: 5, tokenType: TOKEN.mthdsDataVariable, tokenModifiers: 0 },
      { line: 5, char: 13, length: 5, tokenType: TOKEN.mthdsConcept, tokenModifiers: 0 },
    ]);
  });

  it('emits nothing for a hints table on its own line', async () => {
    const tokens = await getTokens([
      'inputs = {',
      '    notes = {',
      '        hints = { intent = "prose", widget = "Textarea" }',
      '    }',
      '}',
      'output = "Result"',
    ]);

    // `Textarea` is PascalCase, so a depth-blind scan would have colored it as a
    // concept. At depth 3 nothing is emitted, and the slot name is the only token.
    expect(tokens).toEqual([
      { line: 1, char: 4, length: 5, tokenType: TOKEN.mthdsDataVariable, tokenModifiers: 0 },
      { line: 5, char: 10, length: 6, tokenType: TOKEN.mthdsConcept, tokenModifiers: 0 },
    ]);
  });

  it('ignores a closing brace inside a quoted value', async () => {
    const tokens = await getTokens([
      'inputs = {',
      '    notes = { concept = "Text", hints = { intent = "a } b" } },',
      '    extra = "Other"',
      '}',
      'output = "Result"',
    ]);

    expect(tokens).toEqual([
      { line: 1, char: 4, length: 5, tokenType: TOKEN.mthdsDataVariable, tokenModifiers: 0 },
      { line: 1, char: 25, length: 4, tokenType: TOKEN.mthdsConcept, tokenModifiers: 0 },
      { line: 2, char: 4, length: 5, tokenType: TOKEN.mthdsDataVariable, tokenModifiers: 0 },
      { line: 2, char: 13, length: 5, tokenType: TOKEN.mthdsConcept, tokenModifiers: 0 },
      { line: 4, char: 10, length: 6, tokenType: TOKEN.mthdsConcept, tokenModifiers: 0 },
    ]);
  });

  it('ignores a closing brace in a trailing comment', async () => {
    const tokens = await getTokens([
      'inputs = {',
      '    notes = "Text", # the } here must not close the block',
      '    extra = "Other"',
      '}',
      'output = "Result"',
    ]);

    expect(tokens).toEqual([
      { line: 1, char: 4, length: 5, tokenType: TOKEN.mthdsDataVariable, tokenModifiers: 0 },
      { line: 1, char: 13, length: 4, tokenType: TOKEN.mthdsConcept, tokenModifiers: 0 },
      { line: 2, char: 4, length: 5, tokenType: TOKEN.mthdsDataVariable, tokenModifiers: 0 },
      { line: 2, char: 13, length: 5, tokenType: TOKEN.mthdsConcept, tokenModifiers: 0 },
      { line: 4, char: 10, length: 6, tokenType: TOKEN.mthdsConcept, tokenModifiers: 0 },
    ]);
  });

  it('colors a domain-prefixed concept inside an expanded slot', async () => {
    const tokens = await getTokens(['inputs = { photo = { concept = "native.Image" } }']);

    expect(tokens).toEqual([
      { line: 0, char: 11, length: 5, tokenType: TOKEN.mthdsDataVariable, tokenModifiers: 0 },
      // "Image" only — the domain is the grammar's job, as in the string form
      { line: 0, char: 39, length: 5, tokenType: TOKEN.mthdsConcept, tokenModifiers: 0 },
    ]);
  });

  it('emits no concept token for a slot table key that is not `concept`', async () => {
    const tokens = await getTokens(['inputs = { notes = { description = "Text" } }']);

    // The slot name is still colored — it is a slot — but `description` carries no
    // concept reference, so no concept token follows.
    expect(tokens).toEqual([
      { line: 0, char: 11, length: 5, tokenType: TOKEN.mthdsDataVariable, tokenModifiers: 0 },
    ]);
  });
});

describe('Recovery from an unclosed inputs block', () => {
  it('abandons the block at a table header so the rest of the file is still colored', async () => {
    const tokens = await getTokens([
      '[pipe.first]',
      'inputs = {',
      '    notes = "Text"',
      // the closing brace never arrives — the user is still typing
      '[pipe.second]',
      'inputs = { extra = "Other" }',
      'output = "Result"',
    ]);

    expect(tokens).toEqual([
      // [pipe.first]
      { line: 0, char: 1, length: 4, tokenType: TOKEN.mthdsPipeSection, tokenModifiers: DECLARATION_FLAG },
      { line: 0, char: 6, length: 5, tokenType: TOKEN.mthdsPipeName, tokenModifiers: DECLARATION_FLAG },
      // the one slot that did get written
      { line: 2, char: 4, length: 5, tokenType: TOKEN.mthdsDataVariable, tokenModifiers: 0 },
      { line: 2, char: 13, length: 4, tokenType: TOKEN.mthdsConcept, tokenModifiers: 0 },
      // [pipe.second] — reached because the header closed the abandoned block
      { line: 3, char: 1, length: 4, tokenType: TOKEN.mthdsPipeSection, tokenModifiers: DECLARATION_FLAG },
      { line: 3, char: 6, length: 6, tokenType: TOKEN.mthdsPipeName, tokenModifiers: DECLARATION_FLAG },
      { line: 4, char: 11, length: 5, tokenType: TOKEN.mthdsDataVariable, tokenModifiers: 0 },
      { line: 4, char: 20, length: 5, tokenType: TOKEN.mthdsConcept, tokenModifiers: 0 },
      { line: 5, char: 10, length: 6, tokenType: TOKEN.mthdsConcept, tokenModifiers: 0 },
    ]);
  });
});

describe('Standard-table inputs', () => {
  // `[pipe.x.inputs]` declares the same slots as `inputs = { … }`, so under this
  // header a slot gets its data-variable and concept tokens whatever it is called,
  // `voice` and `language` included, as in the inline form.

  it.each([
    '[pipe.speak.inputs ]',
    '[ pipe.speak.inputs ]',
    '[pipe . speak . inputs]',
    '[pipe.speak.inputs] # the slots',
    '[pipe."speak".inputs]',
    "['pipe'.speak.\"inputs\"]",
  ])('reads the header %s as the inputs table', async (header) => {
    const tokens = await getTokens([header, 'voice = "VoiceSample"']);

    expect(tokens).toEqual([
      { line: 1, char: 0, length: 5, tokenType: TOKEN.mthdsDataVariable, tokenModifiers: 0 },
      { line: 1, char: 9, length: 11, tokenType: TOKEN.mthdsConcept, tokenModifiers: 0 },
    ]);
  });

  it('colors every slot under [pipe.x.inputs], voice and language included', async () => {
    const tokens = await getTokens([
      '[pipe.speak.inputs]',
      'voice = "VoiceSample"',
      'language = "Text"',
      'notes = { concept = "Text" }',
    ]);

    expect(tokens).toEqual([
      { line: 1, char: 0, length: 5, tokenType: TOKEN.mthdsDataVariable, tokenModifiers: 0 },
      { line: 1, char: 9, length: 11, tokenType: TOKEN.mthdsConcept, tokenModifiers: 0 },
      { line: 2, char: 0, length: 8, tokenType: TOKEN.mthdsDataVariable, tokenModifiers: 0 },
      { line: 2, char: 12, length: 4, tokenType: TOKEN.mthdsConcept, tokenModifiers: 0 },
      { line: 3, char: 0, length: 5, tokenType: TOKEN.mthdsDataVariable, tokenModifiers: 0 },
      { line: 3, char: 21, length: 4, tokenType: TOKEN.mthdsConcept, tokenModifiers: 0 },
    ]);
  });

  it('stops at the next table header, so a pipe\'s own voice stays a plain string', async () => {
    const tokens = await getTokens([
      '[pipe.speak.inputs]',
      'text = "Text"',
      '[pipe.other]',
      'voice = "Kore"',
      'output = "Audio"',
    ]);

    expect(tokens).toEqual([
      { line: 1, char: 0, length: 4, tokenType: TOKEN.mthdsDataVariable, tokenModifiers: 0 },
      { line: 1, char: 8, length: 4, tokenType: TOKEN.mthdsConcept, tokenModifiers: 0 },
      { line: 2, char: 1, length: 4, tokenType: TOKEN.mthdsPipeSection, tokenModifiers: DECLARATION_FLAG },
      { line: 2, char: 6, length: 5, tokenType: TOKEN.mthdsPipeName, tokenModifiers: DECLARATION_FLAG },
      { line: 4, char: 10, length: 5, tokenType: TOKEN.mthdsConcept, tokenModifiers: 0 },
    ]);
  });

  it('does not treat a slot\'s own sub-table as the inputs table', async () => {
    const tokens = await getTokens(['[pipe.speak.inputs.notes]', 'voice = "Kore"']);
    expect(tokens).toEqual([]);
  });
});

describe('Hints tables', () => {
  // A hints table maps any key to any string, so a capitalised value is no concept,
  // even under a key that holds one elsewhere, such as `output`.

  it.each([
    '[pipe.review.hints]',
    '[ pipe . review . hints ]',
    '[pipe."review".hints]',
    '[concept.Report.hints]',
    '[concept.Report.structure.summary.hints]',
    '[pipe.review.inputs.notes.hints]',
  ])('colors nothing under the header %s', async (header) => {
    const tokens = await getTokens([header, 'stage = "Review"', 'output = "Review"', 'refines = "Draft"']);
    expect(tokens).toEqual([]);
  });

  it('colors again after the hints table ends', async () => {
    const tokens = await getTokens(['[pipe.review.hints]', 'output = "Review"', '[pipe.other]', 'output = "Report"']);

    expect(tokens).toEqual([
      { line: 2, char: 1, length: 4, tokenType: TOKEN.mthdsPipeSection, tokenModifiers: DECLARATION_FLAG },
      { line: 2, char: 6, length: 5, tokenType: TOKEN.mthdsPipeName, tokenModifiers: DECLARATION_FLAG },
      { line: 3, char: 10, length: 6, tokenType: TOKEN.mthdsConcept, tokenModifiers: 0 },
    ]);
  });

  it('keeps an input slot called hints a slot', async () => {
    const tokens = await getTokens(['[pipe.y.inputs]', 'hints = "Text"']);

    expect(tokens).toEqual([
      { line: 1, char: 0, length: 5, tokenType: TOKEN.mthdsDataVariable, tokenModifiers: 0 },
      { line: 1, char: 9, length: 4, tokenType: TOKEN.mthdsConcept, tokenModifiers: 0 },
    ]);
    const inline = await getTokens(['inputs = { hints = { concept = "Text" } }']);
    expect(inline).toEqual([
      { line: 0, char: 11, length: 5, tokenType: TOKEN.mthdsDataVariable, tokenModifiers: 0 },
      { line: 0, char: 32, length: 4, tokenType: TOKEN.mthdsConcept, tokenModifiers: 0 },
    ]);
  });

  it('colors nothing in a slot\'s inline hints, capitalised values included', async () => {
    const tokens = await getTokens(['inputs = { notes = { concept = "Text", hints = { stage = "Review", concept = "Draft" } } }']);

    expect(tokens).toEqual([
      { line: 0, char: 11, length: 5, tokenType: TOKEN.mthdsDataVariable, tokenModifiers: 0 },
      { line: 0, char: 32, length: 4, tokenType: TOKEN.mthdsConcept, tokenModifiers: 0 },
    ]);
  });
});

describe('Dotted keys in a slot', () => {
  // `notes.concept = "Text"` is valid TOML for the expanded slot form: the slot is the
  // first segment, and `concept` is the schema keyword one table below it.

  it('colors the slot and the concept of a dotted key under [pipe.x.inputs], not the keyword', async () => {
    const tokens = await getTokens(['[pipe.x.inputs]', 'notes.concept = "Text"']);

    expect(tokens).toEqual([
      { line: 1, char: 0, length: 5, tokenType: TOKEN.mthdsDataVariable, tokenModifiers: 0 },
      { line: 1, char: 17, length: 4, tokenType: TOKEN.mthdsConcept, tokenModifiers: 0 },
    ]);
  });

  it('reads a dotted key the same way inside an inputs = { … } block', async () => {
    const tokens = await getTokens(['inputs = { notes . concept = "Text" }']);

    expect(tokens).toEqual([
      { line: 0, char: 11, length: 5, tokenType: TOKEN.mthdsDataVariable, tokenModifiers: 0 },
      { line: 0, char: 30, length: 4, tokenType: TOKEN.mthdsConcept, tokenModifiers: 0 },
    ]);
  });

  it('colors nothing for a dotted key that reaches below the concept level', async () => {
    const tokens = await getTokens(['[pipe.x.inputs]', 'notes.hints.intent = "Prose"']);
    expect(tokens).toEqual([]);
  });
});
