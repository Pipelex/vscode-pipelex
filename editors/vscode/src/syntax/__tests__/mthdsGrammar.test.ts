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
  it('tokenizes output = "Text" (simple concept)', () => {
    const line = 'output = "Text"';

    const concept = findTokensByScope(line, 'entity.name.type.concept.mthds');
    expect(concept.length).toBe(1);
    expect(concept[0].text).toBe('Text');

    const domain = findTokensByScope(line, 'punctuation.separator.namespace.mthds');
    expect(domain.length).toBe(0);
  });

  it('tokenizes output = "Text[]" (multiplicity)', () => {
    const line = 'output = "Text[]"';

    const concept = findTokensByScope(line, 'entity.name.type.concept.mthds');
    expect(concept.length).toBe(1);
    expect(concept[0].text).toBe('Text');

    const multiplicity = findTokensByScope(line, 'punctuation.definition.multiplicity.mthds');
    expect(multiplicity.length).toBe(1);
    expect(multiplicity[0].text).toBe('[]');
  });

  it('tokenizes output = "legal.Contract" (domain prefix)', () => {
    const line = 'output = "legal.Contract"';

    const domain = findTokensByScope(line, 'punctuation.separator.namespace.mthds');
    expect(domain.length).toBe(1);
    expect(domain[0].text).toBe('legal');

    const dot = findTokensByScope(line, 'punctuation.separator.dot.mthds');
    expect(dot.length).toBe(1);
    expect(dot[0].text).toBe('.');

    const concept = findTokensByScope(line, 'entity.name.type.concept.mthds');
    expect(concept.length).toBe(1);
    expect(concept[0].text).toBe('Contract');
  });

  it('tokenizes output = "InvoiceDetails[5]" (specific multiplicity)', () => {
    const line = 'output = "InvoiceDetails[5]"';

    const concept = findTokensByScope(line, 'entity.name.type.concept.mthds');
    expect(concept.length).toBe(1);
    expect(concept[0].text).toBe('InvoiceDetails');

    const multiplicity = findTokensByScope(line, 'punctuation.definition.multiplicity.mthds');
    expect(multiplicity.length).toBe(1);
    expect(multiplicity[0].text).toBe('[5]');
  });

  it('tokenizes output = "legal.Contract[]" (domain + multiplicity)', () => {
    const line = 'output = "legal.Contract[]"';

    const domain = findTokensByScope(line, 'punctuation.separator.namespace.mthds');
    expect(domain.length).toBe(1);
    expect(domain[0].text).toBe('legal');

    const concept = findTokensByScope(line, 'entity.name.type.concept.mthds');
    expect(concept.length).toBe(1);
    expect(concept[0].text).toBe('Contract');

    const multiplicity = findTokensByScope(line, 'punctuation.definition.multiplicity.mthds');
    expect(multiplicity.length).toBe(1);
    expect(multiplicity[0].text).toBe('[]');
  });

  it('tokenizes refines = "images.ImgGenPrompt" (domain prefix)', () => {
    const line = 'refines = "images.ImgGenPrompt"';

    const domain = findTokensByScope(line, 'punctuation.separator.namespace.mthds');
    expect(domain.length).toBe(1);
    expect(domain[0].text).toBe('images');

    const concept = findTokensByScope(line, 'entity.name.type.concept.mthds');
    expect(concept.length).toBe(1);
    expect(concept[0].text).toBe('ImgGenPrompt');
  });
});

describe('MTHDS TextMate grammar — concept-value entry patterns (inputs etc.)', () => {
  it('tokenizes bar = "foo.Bar" with domain coloring', () => {
    const line = 'bar = "foo.Bar"';

    const domain = findTokensByScope(line, 'punctuation.separator.namespace.mthds');
    expect(domain.length).toBe(1);
    expect(domain[0].text).toBe('foo');

    const dot = findTokensByScope(line, 'punctuation.separator.dot.mthds');
    expect(dot.length).toBe(1);
    expect(dot[0].text).toBe('.');

    const concept = findTokensByScope(line, 'entity.name.type.concept.mthds');
    expect(concept.length).toBe(1);
    expect(concept[0].text).toBe('Bar');
  });

  it('tokenizes names = "Text[]" with concept and multiplicity', () => {
    const line = 'names = "Text[]"';

    const concept = findTokensByScope(line, 'entity.name.type.concept.mthds');
    expect(concept.length).toBe(1);
    expect(concept[0].text).toBe('Text');

    const multiplicity = findTokensByScope(line, 'punctuation.definition.multiplicity.mthds');
    expect(multiplicity.length).toBe(1);
    expect(multiplicity[0].text).toBe('[]');

    const domain = findTokensByScope(line, 'punctuation.separator.namespace.mthds');
    expect(domain.length).toBe(0);
  });

  it('tokenizes contract = "legal.Contract[]" with all parts', () => {
    const line = 'contract = "legal.Contract[]"';

    const domain = findTokensByScope(line, 'punctuation.separator.namespace.mthds');
    expect(domain.length).toBe(1);
    expect(domain[0].text).toBe('legal');

    const concept = findTokensByScope(line, 'entity.name.type.concept.mthds');
    expect(concept.length).toBe(1);
    expect(concept[0].text).toBe('Contract');

    const multiplicity = findTokensByScope(line, 'punctuation.definition.multiplicity.mthds');
    expect(multiplicity.length).toBe(1);
    expect(multiplicity[0].text).toBe('[]');
  });

  it('does NOT apply concept coloring to description = "SomeText"', () => {
    const line = 'description = "SomeText"';

    const concept = findTokensByScope(line, 'entity.name.type.concept.mthds');
    expect(concept.length).toBe(0);
  });

  it('does NOT apply concept coloring to prompt = "Analyze"', () => {
    const line = 'prompt = "Analyze"';

    const concept = findTokensByScope(line, 'entity.name.type.concept.mthds');
    expect(concept.length).toBe(0);
  });

  it('does NOT apply concept coloring to system_prompt = "You"', () => {
    const line = 'system_prompt = "You"';

    const concept = findTokensByScope(line, 'entity.name.type.concept.mthds');
    expect(concept.length).toBe(0);
  });

  it('does NOT apply concept coloring to name = "MyPipeline"', () => {
    const line = 'name = "MyPipeline"';

    const concept = findTokensByScope(line, 'entity.name.type.concept.mthds');
    expect(concept.length).toBe(0);
  });

  it('does NOT apply concept coloring to template_role = "Letterhead"', () => {
    const line = 'template_role = "Letterhead"';

    const concept = findTokensByScope(line, 'entity.name.type.concept.mthds');
    expect(concept.length).toBe(0);
  });

  it('does NOT apply concept coloring to a one-word activity = "Summarizing"', () => {
    const line = 'activity = "Summarizing"';

    const concept = findTokensByScope(line, 'entity.name.type.concept.mthds');
    expect(concept.length).toBe(0);
  });

  it('does NOT apply concept coloring to a one-word action = "Summarize"', () => {
    const line = 'action = "Summarize"';

    const concept = findTokensByScope(line, 'entity.name.type.concept.mthds');
    expect(concept.length).toBe(0);
  });

  it('paints action as a property name', () => {
    const line = 'action = "Read the NDA"';

    const key = findTokensByScope(line, 'support.type.property-name.mthds');
    expect(key.map((t) => t.text)).toEqual(['action']);
  });

  it('still applies concept coloring to an input slot named action', () => {
    const line = 'inputs = { action = "Text" }';

    const concept = findTokensByScope(line, 'entity.name.type.concept.mthds');
    expect(concept.map((t) => t.text)).toEqual(['Text']);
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

  it('colours the concept of an expanded slot that carries file_formats and hints', () => {
    const line =
      'inputs = { cvs = { concept = "Document[]", file_formats = ["pdf", "docx"], hints = { intent = "webpage" } } }';

    const concept = findTokensByScope(line, 'entity.name.type.concept.mthds');
    expect(concept.map((t) => t.text)).toEqual(['Document']);
  });

  it('does NOT apply concept coloring to a PipeSpeechGen voice = "Kore"', () => {
    const line = 'voice = "Kore"';

    const concept = findTokensByScope(line, 'entity.name.type.concept.mthds');
    expect(concept.length).toBe(0);
  });

  it('does NOT apply concept coloring to a voice in an inline model setting', () => {
    const line = 'model = { model = "gemini-tts", voice = "Kore" }';

    const concept = findTokensByScope(line, 'entity.name.type.concept.mthds');
    expect(concept.length).toBe(0);
  });

  it('does NOT apply concept coloring to a PipeTranscribe language = "FR"', () => {
    const line = 'language = "FR"';

    const concept = findTokensByScope(line, 'entity.name.type.concept.mthds');
    expect(concept.length).toBe(0);
  });

  it('does NOT apply concept coloring to PipeTranscribe vocabulary entries', () => {
    const line = 'vocabulary = ["Kore", "Pipelex", "Saint-Malo"]';

    const concept = findTokensByScope(line, 'entity.name.type.concept.mthds');
    expect(concept.length).toBe(0);
  });

  it('still applies concept coloring to an audio pipe input named text', () => {
    const line = 'inputs = { text = "Text" }';

    const concept = findTokensByScope(line, 'entity.name.type.concept.mthds');
    expect(concept.map((t) => t.text)).toEqual(['Text']);
  });

  it('still applies concept coloring to input slots named voice and language', () => {
    const line = 'inputs = { language = "Text", voice = "speech.VoiceSample", name = "Text[]" }';

    const concept = findTokensByScope(line, 'entity.name.type.concept.mthds');
    expect(concept.map((t) => t.text)).toEqual(['Text', 'VoiceSample', 'Text']);
  });

  it('keeps the exclusions below the slot level of an expanded input slot', () => {
    const line = 'inputs = { notes = { concept = "Text", description = "Notes" } }';

    const concept = findTokensByScope(line, 'entity.name.type.concept.mthds');
    expect(concept.map((t) => t.text)).toEqual(['Text']);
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
