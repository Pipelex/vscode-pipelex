import { describe, it, expect, beforeAll } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import * as vsctm from 'vscode-textmate';
import * as oniguruma from 'vscode-oniguruma';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const GRAMMAR_PATH = path.resolve(__dirname, '../../../mthds.tmLanguage.json');
const WASM_PATH = path.resolve(
  __dirname,
  '../../../node_modules/vscode-oniguruma/release/onig.wasm',
);

let registry: vsctm.Registry;
let grammar: vsctm.IGrammar;

/** Tokenize a single line using the loaded MTHDS grammar. */
function tokenizeLine(line: string) {
  const result = grammar.tokenizeLine(line, vsctm.INITIAL);
  return result.tokens;
}

/**
 * Find every token whose scopes include `scope` and return the matched text
 * fragments together with their full scope list.
 */
function findTokensByScope(line: string, scope: string) {
  const tokens = tokenizeLine(line);
  return tokens
    .filter((t) => t.scopes.some((s) => s.includes(scope)))
    .map((t) => ({
      text: line.substring(t.startIndex, t.endIndex),
      scopes: t.scopes,
    }));
}

/**
 * Like {@link findTokensByScope}, over a document of several lines: each line is
 * tokenized with the rule stack the previous one ended on, so a rule that spans
 * lines (a `[pipe.x.inputs]` section, a block string) is honoured.
 */
function findTokensByScopeInLines(text: string, scope: string) {
  let ruleStack = vsctm.INITIAL;
  const found: { text: string; scopes: string[] }[] = [];
  for (const line of text.split('\n')) {
    const result = grammar.tokenizeLine(line, ruleStack);
    ruleStack = result.ruleStack;
    for (const t of result.tokens) {
      if (t.scopes.some((s) => s.includes(scope))) {
        found.push({ text: line.substring(t.startIndex, t.endIndex), scopes: t.scopes });
      }
    }
  }
  return found;
}

/**
 * Hold a line's concept-reference captures to the expected text of each part,
 * `null` meaning the part is absent from the line.
 */
function expectConceptCaptures(
  line: string,
  domain: string | null,
  dot: string | null,
  concept: string,
  multiplicity: string | null,
) {
  const texts = (scope: string) => findTokensByScope(line, scope).map((t) => t.text);
  expect(texts('punctuation.separator.namespace.mthds')).toEqual(domain === null ? [] : [domain]);
  expect(texts('punctuation.separator.dot.mthds')).toEqual(dot === null ? [] : [dot]);
  expect(texts('entity.name.type.concept.mthds')).toEqual([concept]);
  expect(texts('punctuation.definition.multiplicity.mthds')).toEqual(
    multiplicity === null ? [] : [multiplicity],
  );
}

// ---------------------------------------------------------------------------
// Setup — load Oniguruma WASM and create the TextMate registry once.
// ---------------------------------------------------------------------------

beforeAll(async () => {
  const wasmBin = fs.readFileSync(WASM_PATH).buffer;
  await oniguruma.loadWASM(wasmBin);

  registry = new vsctm.Registry({
    onigLib: Promise.resolve({
      createOnigScanner: (patterns: string[]) =>
        new oniguruma.OnigScanner(patterns),
      createOnigString: (s: string) => new oniguruma.OnigString(s),
    }),
    loadGrammar: async (scopeName: string) => {
      if (scopeName === 'source.mthds') {
        const grammarJson = fs.readFileSync(GRAMMAR_PATH, 'utf-8');
        return vsctm.parseRawGrammar(grammarJson, GRAMMAR_PATH);
      }
      return null;
    },
  });

  const g = await registry.loadGrammar('source.mthds');
  if (!g) throw new Error('Failed to load MTHDS grammar');
  grammar = g;
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('MTHDS TextMate grammar — pipe ref patterns', () => {
  // 1. Bare pipe ref
  it('tokenizes a bare pipe ref', () => {
    const line = 'pipe = "extract_invoice"';

    const pipeKey = findTokensByScope(line, 'support.type.property-name');
    expect(pipeKey.length).toBeGreaterThan(0);
    expect(pipeKey[0].text).toBe('pipe');

    const pipeName = findTokensByScope(line, 'entity.name.tag.pipe-name.mthds');
    expect(pipeName.length).toBe(1);
    expect(pipeName[0].text).toBe('extract_invoice');
  });

  // 2. Domain pipe ref
  it('tokenizes a domain-qualified pipe ref', () => {
    const line = 'pipe = "documents.extraction.extract_invoice"';

    const domain = findTokensByScope(line, 'punctuation.separator.namespace.mthds');
    expect(domain.length).toBe(1);
    expect(domain[0].text).toBe('documents.extraction');

    const dot = findTokensByScope(line, 'punctuation.separator.dot.mthds');
    expect(dot.length).toBe(1);
    expect(dot[0].text).toBe('.');

    const pipeName = findTokensByScope(line, 'entity.name.tag.pipe-name.mthds');
    expect(pipeName.length).toBe(1);
    expect(pipeName[0].text).toBe('extract_invoice');
  });

  // 3. Full package ref (with domain)
  it('tokenizes a full package pipe ref with domain', () => {
    const line =
      'pipe = "github.com/Pipelex/methods/documents->documents.extraction.extract_page_contents_and_views"';

    // Package address, /package, and domain all share the namespace scope
    const namespace = findTokensByScope(line, 'punctuation.separator.namespace.mthds');
    expect(namespace.length).toBe(3);
    expect(namespace[0].text).toBe('github.com/Pipelex/methods');
    expect(namespace[1].text).toBe('/documents');
    expect(namespace[2].text).toBe('documents.extraction');

    const arrow = findTokensByScope(
      line,
      'keyword.operator.arrow.mthds',
    );
    expect(arrow.length).toBe(1);
    expect(arrow[0].text).toBe('->');

    const dot = findTokensByScope(line, 'punctuation.separator.dot.mthds');
    expect(dot.length).toBe(1);
    expect(dot[0].text).toBe('.');

    const pipeName = findTokensByScope(line, 'entity.name.tag.pipe-name.mthds');
    expect(pipeName.length).toBe(1);
    expect(pipeName[0].text).toBe('extract_page_contents_and_views');
  });

  // 4. Bare pipe ref (no domain)
  it('tokenizes a package pipe ref without domain', () => {
    const line =
      'pipe = "github.com/Pipelex/methods/documents->extract_invoice"';

    // Package address parts still get namespace scope (no domain though)
    const namespace = findTokensByScope(line, 'punctuation.separator.namespace.mthds');
    expect(namespace.length).toBe(2);
    expect(namespace[0].text).toBe('github.com/Pipelex/methods');
    expect(namespace[1].text).toBe('/documents');

    const pipeName = findTokensByScope(line, 'entity.name.tag.pipe-name.mthds');
    expect(pipeName.length).toBe(1);
    expect(pipeName[0].text).toBe('extract_invoice');
  });
});

describe('MTHDS TextMate grammar — output/refines concept patterns', () => {
  it.each([
    ['output = "Text"', null, null, 'Text', null],
    ['output = "Text[]"', null, null, 'Text', '[]'],
    ['output = "legal.Contract"', 'legal', '.', 'Contract', null],
    ['output = "InvoiceDetails[5]"', null, null, 'InvoiceDetails', '[5]'],
    ['output = "legal.Contract[]"', 'legal', '.', 'Contract', '[]'],
    ['refines = "images.ImgGenPrompt"', 'images', '.', 'ImgGenPrompt', null],
  ])('tokenizes %s', (line, domain, dot, concept, multiplicity) => {
    expectConceptCaptures(line, domain, dot, concept, multiplicity);
  });
});

describe('MTHDS TextMate grammar — concept-value entry patterns (inputs etc.)', () => {
  it.each([
    ['bar = "foo.Bar"', 'foo', '.', 'Bar', null],
    ['names = "Text[]"', null, null, 'Text', '[]'],
    ['contract = "legal.Contract[]"', 'legal', '.', 'Contract', '[]'],
  ])('tokenizes %s', (line, domain, dot, concept, multiplicity) => {
    expectConceptCaptures(line, domain, dot, concept, multiplicity);
  });

  it.each([
    ['description', 'description = "SomeText"'],
    ['prompt', 'prompt = "Analyze"'],
    ['system_prompt', 'system_prompt = "You"'],
    ['name', 'name = "MyPipeline"'],
    ['template_role', 'template_role = "Letterhead"'],
    ['a one-word activity', 'activity = "Summarizing"'],
    ['a one-word action', 'action = "Summarize"'],
    ['a PipeSpeechGen voice', 'voice = "Kore"'],
    ['a voice in an inline model setting', 'model = { model = "gemini-tts", voice = "Kore" }'],
    ['a PipeTranscribe language', 'language = "FR"'],
    ['PipeTranscribe vocabulary entries', 'vocabulary = ["Kore", "Pipelex", "Saint-Malo"]'],
  ])('does NOT apply concept coloring to %s', (_label, line) => {
    expect(findTokensByScope(line, 'entity.name.type.concept.mthds')).toEqual([]);
  });

  it('paints action as a property name', () => {
    const line = 'action = "Read the NDA"';

    const key = findTokensByScope(line, 'support.type.property-name.mthds');
    expect(key.map((t) => t.text)).toEqual(['action']);
  });

  it('paints a pipe hints table as keys and strings, never as concepts', () => {
    const line = 'hints = { stage = "intake", task = "extraction", focus = "key", stakes = "high" }';

    const concept = findTokensByScope(line, 'entity.name.type.concept.mthds');
    expect(concept.length).toBe(0);

    const keys = findTokensByScope(line, 'support.type.property-name.mthds');
    expect(keys.map((t) => t.text)).toEqual(['hints', 'stage', 'task', 'focus', 'stakes']);
  });

  it('paints file_formats as a key with an array of strings, never as concepts', () => {
    const line = 'file_formats = ["xlsx", "csv"]';

    const concept = findTokensByScope(line, 'entity.name.type.concept.mthds');
    expect(concept.length).toBe(0);

    const keys = findTokensByScope(line, 'support.type.property-name.mthds');
    expect(keys.map((t) => t.text)).toEqual(['file_formats']);
  });
});

describe('MTHDS TextMate grammar — input slots', () => {
  // A slot can be called anything, a key that never holds a concept elsewhere
  // included, in both the inline `inputs = { … }` form and the `[pipe.x.inputs]`
  // section form. Below the slot level the exclusions apply again.
  it.each([
    ['an inline slot named action', 'inputs = { action = "Text" }', ['Text']],
    ['an inline slot named text', 'inputs = { text = "Text" }', ['Text']],
    [
      'inline slots named voice, language and name',
      'inputs = { language = "Text", voice = "speech.VoiceSample", name = "Text[]" }',
      ['Text', 'VoiceSample', 'Text'],
    ],
    [
      'the concept of an expanded inline slot, not its description',
      'inputs = { notes = { concept = "Text", description = "Notes" } }',
      ['Text'],
    ],
    [
      'the concept of an expanded inline slot that carries file_formats and hints',
      'inputs = { cvs = { concept = "Document[]", file_formats = ["pdf", "docx"], hints = { intent = "webpage" } } }',
      ['Document'],
    ],
    [
      'every excluded key used as a slot name in a [pipe.x.inputs] section',
      [
        '[pipe.speak.inputs]',
        'action = "Text"',
        'activity = "Text"',
        'description = "Text"',
        'name = "Text[]"',
        'voice = "speech.VoiceSample"',
        'language = "Text"',
      ].join('\n'),
      ['Text', 'Text', 'Text', 'Text', 'VoiceSample', 'Text'],
    ],
    [
      'the concept of an expanded slot in a [pipe.x.inputs] section, not its description',
      ['[pipe.x.inputs]', 'notes = { concept = "Text", description = "Notes" }'].join('\n'),
      ['Text'],
    ],
    [
      'slots in a [pipe.x.inputs] section, and no excluded key after the section ends',
      [
        '[pipe.speak.inputs]',
        'voice = "VoiceSample"',
        '',
        '[pipe.speak]',
        'voice = "Kore"',
        'action = "Speak"',
        '',
        '[pipe.other.inputs]',
        'action = "Text"',
        '[[pipe.other.steps]]',
        'action = "Summarize"',
      ].join('\n'),
      ['VoiceSample', 'Text'],
    ],
    ...[
      '[pipe.x.inputs ]',
      '[ pipe.x.inputs ]',
      '[pipe . x . inputs]',
      '[pipe.x.inputs] # the slots',
      '[pipe."x".inputs]',
      "['pipe'.x.\"inputs\"]",
    ].map((header): [string, string, string[]] => [
      `a slot named action under the header ${header}`,
      [header, 'action = "Text"'].join('\n'),
      ['Text'],
    ]),
    [
      'no slot under a slot\'s own sub-table, [pipe.x.inputs.notes]',
      ['[pipe.x.inputs.notes]', 'action = "Text"'].join('\n'),
      [],
    ],
  ])('colours %s', (_label, text, expected) => {
    const concepts = findTokensByScopeInLines(text, 'entity.name.type.concept.mthds');
    expect(concepts.map((t) => t.text)).toEqual(expected);
  });

  it('paints a #: directive under a [pipe.x.inputs] section as a directive', () => {
    const text = ['[pipe.x.inputs]', '#: a directive', 'notes = "Text"'].join('\n');
    const directives = findTokensByScopeInLines(text, 'meta.preprocessor.mthds');
    expect(directives.map((t) => t.text).join('')).toBe('#: a directive');
  });

  it('paints a [pipe.x.inputs] section header as a table header', () => {
    const tokens = findTokensByScopeInLines('[pipe.speak.inputs]', 'support.type.property-name.table.mthds');
    expect(tokens.map((t) => t.text)).toEqual(['pipe', 'speak', 'inputs']);

    const brackets = findTokensByScopeInLines('[pipe.speak.inputs]', 'punctuation.definition.table.mthds');
    expect(brackets.map((t) => t.text)).toEqual(['[', ']']);
  });
});

describe('MTHDS TextMate grammar — hints tables', () => {
  // A hints table maps any key to any string, so a capitalised value is a plain
  // string, never a concept, in the inline form and in the section form alike.
  it.each([
    ['a pipe\'s inline hints', ['[pipe.x]', 'hints = { stage = "Review", tone = "Formal" }'], []],
    // The header [concept.Report] declares the concept, so its two segments are coloured.
    ['a concept\'s inline hints', ['[concept.Report]', 'hints = { stage = "Review" }'], ['concept', 'Report']],
    [
      'a structure field\'s inline hints',
      ['[concept.Report.structure]', 'summary = { type = "text", hints = { stage = "Review" } }'],
      [],
    ],
    [
      'a slot\'s inline hints, but not its concept',
      ['[pipe.x]', 'inputs = { notes = { concept = "Text", hints = { stage = "Review" } } }'],
      ['Text'],
    ],
    [
      'a slot\'s inline hints under a [pipe.x.inputs] section, but not its concept',
      ['[pipe.x.inputs]', 'notes = { concept = "Text", hints = { stage = "Review" } }'],
      ['Text'],
    ],
    ['hints under a dotted key', ['[pipe.x]', 'inputs.notes.hints = { stage = "Review" }'], []],
    ['a hint keyed like a concept field', ['[pipe.x]', 'hints = { output = "Review", refines = "Draft" }'], []],
    ...[
      '[pipe.x.hints]',
      '[ pipe . x . hints ]',
      '[pipe."x".hints]',
      '[concept.Report.hints]',
      '[concept.Report.structure.summary.hints]',
      '[pipe.x.inputs.notes.hints]',
    ].map((header): [string, string[], string[]] => [
      `the section ${header}`,
      [header, 'stage = "Review"', 'output = "Review"', '#: a directive'],
      [],
    ]),
    [
      'again after a hints section ends',
      ['[pipe.x.hints]', 'stage = "Review"', '[pipe.y]', 'output = "Report"'],
      ['Report'],
    ],
    [
      'a structure field called hints',
      ['[concept.Report.structure.hints]', 'type = "concept"', 'concept_ref = "Draft"'],
      ['Draft'],
    ],
    ['an expanded input slot called hints', ['[pipe.x]', 'inputs = { hints = { concept = "Text" } }'], ['Text']],
    ['an expanded input slot called hints under a [pipe.x.inputs] section', ['[pipe.x.inputs]', 'hints = { concept = "Text" }'], ['Text']],
  ])('colours no hint value as a concept in %s', (_label, lines, expected) => {
    const concepts = findTokensByScopeInLines(lines.join('\n'), 'entity.name.type.concept.mthds');
    expect(concepts.map((t) => t.text)).toEqual(expected);
  });

  it('paints a hint\'s key as a key and its value as a string', () => {
    const text = ['[pipe.x.hints]', 'stage = "Review"'].join('\n');
    expect(findTokensByScopeInLines(text, 'support.type.property-name.mthds').map((t) => t.text)).toEqual(['stage']);
    expect(findTokensByScopeInLines(text, 'string.quoted').map((t) => t.text)).toContain('Review');
  });

  it('paints a #: directive under a hints section as a directive', () => {
    const text = ['[pipe.x.hints]', '#: a directive'].join('\n');
    const directives = findTokensByScopeInLines(text, 'meta.preprocessor.mthds');
    expect(directives.map((t) => t.text).join('')).toBe('#: a directive');
  });

  it('paints a hints section header as a table header', () => {
    const tokens = findTokensByScopeInLines('[pipe.x.hints]', 'support.type.property-name.table.mthds');
    expect(tokens.map((t) => t.text)).toEqual(['pipe', 'x', 'hints']);
  });
});

describe('MTHDS TextMate grammar — model reference patterns', () => {
  /** The prefix the line's model reference is highlighted with, and its highlighted name. */
  function modelParts(line: string) {
    const prefix = findTokensByScope(line, 'storage.modifier.mthds').map((t) => t.text);
    const name = findTokensByScope(line, 'constant.other.symbol.mthds').map((t) => t.text);
    return { prefix, name };
  }

  it.each([
    ['$writing-factual', '$', 'writing-factual'],
    ['@default-text-from-pdf', '@', 'default-text-from-pdf'],
    ['~premium-llm', '~', 'premium-llm'],
    ['preset:writing-factual', 'preset:', 'writing-factual'],
    ['alias:best-claude', 'alias:', 'best-claude'],
    ['waterfall:premium-llm', 'waterfall:', 'premium-llm'],
    ['handle:gpt-4o', 'handle:', 'gpt-4o'],
    ['handle:@named', 'handle:', '@named'],
  ])('highlights the prefix and the name of model = "%s"', (reference, prefix, name) => {
    expect(modelParts(`model = "${reference}"`)).toEqual({ prefix: [prefix], name: [name] });
  });

  it.each(['gpt-4o-mini', 'claude-4.5-sonnet', '#gpt'])(
    'highlights the bare handle model = "%s" whole, with no prefix',
    (reference) => {
      expect(modelParts(`model = "${reference}"`)).toEqual({ prefix: [], name: [reference] });
    },
  );
});

describe('MTHDS TextMate grammar — inside Markdown frontmatter', () => {
  // The frontmatter wrapper embeds source.mthds between `+++` lines with a begin/end
  // rule, and a begin/end rule cannot end while a region it contains is open, so
  // every MTHDS region that spans lines must close before a `+++` line.
  const FRONTMATTER_PATH = path.resolve(__dirname, '../../../mthds.frontmatter.tmLanguage.json');
  let markdown: vsctm.IGrammar;

  beforeAll(async () => {
    const frontmatterRegistry = new vsctm.Registry({
      onigLib: Promise.resolve({
        createOnigScanner: (patterns: string[]) => new oniguruma.OnigScanner(patterns),
        createOnigString: (s: string) => new oniguruma.OnigString(s),
      }),
      loadGrammar: async (scopeName: string) => {
        if (scopeName === 'text.html.markdown') {
          // A stand-in for VS Code's Markdown grammar: only the injection matters here.
          return vsctm.parseRawGrammar(
            JSON.stringify({ scopeName: 'text.html.markdown', patterns: [] }),
            'markdown.json',
          );
        }
        if (scopeName === 'markdown.mthds.frontmatter.codeblock') {
          return vsctm.parseRawGrammar(fs.readFileSync(FRONTMATTER_PATH, 'utf-8'), FRONTMATTER_PATH);
        }
        if (scopeName === 'source.mthds') {
          return vsctm.parseRawGrammar(fs.readFileSync(GRAMMAR_PATH, 'utf-8'), GRAMMAR_PATH);
        }
        return null;
      },
      getInjections: (scopeName: string) =>
        scopeName === 'text.html.markdown' ? ['markdown.mthds.frontmatter.codeblock'] : undefined,
    });
    const g = await frontmatterRegistry.loadGrammar('text.html.markdown');
    if (!g) throw new Error('Failed to load the Markdown stand-in');
    markdown = g;
  });

  it('ends the frontmatter after a [pipe.x.inputs] section that closes it', () => {
    const lines = ['+++', '[pipe.x.inputs]', 'action = "Text"', '+++', '# A heading', 'voice = "Text"'];
    let ruleStack = vsctm.INITIAL;
    const scopesByLine = lines.map((line) => {
      const result = markdown.tokenizeLine(line, ruleStack);
      ruleStack = result.ruleStack;
      return result.tokens.flatMap((t) => t.scopes);
    });

    expect(scopesByLine[2]).toContain('entity.name.type.concept.mthds');
    for (const scopes of scopesByLine.slice(4)) {
      expect(scopes.filter((scope) => scope.endsWith('.mthds') || scope.includes('frontmatter'))).toEqual([]);
    }
  });
});
