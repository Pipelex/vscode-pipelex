import { HINTS_KEY_PATH } from "./hintsHeader";
import { PIPE_INPUTS_KEY_PATH } from "./pipeInputsHeader";

const BARE_KEY = `(?:[A-Za-z0-9_+-]+)`;
const QUOTED_KEY = `(?:"[^"]+")|(?:'[^']+')`;
const ANY_KEY = `(?:${BARE_KEY})|${QUOTED_KEY}`;
const MULTIPLICITY = '(\\[\\d*\\])?'; // multiplicity []/[N] (optional)

// 1. pipe.name = (pipe entry)
const pipeEntry = {
  name: "meta.entry.pipe.mthds",
  match: `^\\s*(pipe(?:\\.(?:[A-Za-z0-9_+-]+|"[^"]+"|'[^']+'))?)\\s*(=)`,
  captures: {
    1: {
      patterns: [
        {
          match: "pipe",
          name: "entity.name.tag.pipe.mthds",
        },
        {
          match: "\\.",
          name: "punctuation.separator.dot.mthds",
        },
        {
          match: `${ANY_KEY}`,
          name: "entity.name.tag.pipe.mthds",
        },
      ],
    },
    2: {
      name: "punctuation.eq.mthds",
    },
  },
};

// 2–3. output/refines = "ConceptType" or "domain.ConceptType" or "ConceptType[]"
function makeConceptRefEntry(keyword: 'output' | 'refines') {
  return {
    name: `meta.entry.${keyword}-type.mthds`,
    match:
      `\\s*(${keyword})\\s*(=)\\s*(")`
      + '(?:([a-z][a-z0-9_]*)(\\.))?' // domain + dot (optional)
      + '([A-Z][A-Za-z0-9]*)'         // ConceptName
      + MULTIPLICITY
      + '(")',
    captures: {
      1: { name: "support.type.property-name.mthds" },
      2: { name: "punctuation.eq.mthds" },
      3: { name: "punctuation.definition.string.begin.mthds" },
      4: { name: "punctuation.separator.namespace.mthds" },
      5: { name: "punctuation.separator.dot.mthds" },
      6: { name: "entity.name.type.concept.mthds" },
      7: { name: "punctuation.definition.multiplicity.mthds" },
      8: { name: "punctuation.definition.string.end.mthds" },
    },
  };
}
const outputEntry = makeConceptRefEntry('output');
const refinesEntry = makeConceptRefEntry('refines');

// 4. type = "PipeType" (NEW)
const typeEntry = {
  name: "meta.entry.type.mthds",
  match: '\\s*(type)\\s*(=)\\s*(")(Pipe[A-Z][A-Za-z0-9]*)(")',
  captures: {
    1: { name: "support.type.property-name.mthds" },
    2: { name: "punctuation.eq.mthds" },
    3: { name: "punctuation.definition.string.begin.mthds" },
    4: { name: "entity.name.tag.pipe-type.mthds" },
    5: { name: "punctuation.definition.string.end.mthds" },
  },
};

// 5. model = "$sigil-ref", or the same reference under its namespace ("preset:x", "alias:x",
// "waterfall:x", "handle:x"), read as the runtime reads it: there is no handle sigil, and the
// runtime takes any name after the prefix, so "handle:@named" is the handle "@named".
const modelEntry = {
  name: "meta.entry.model.mthds",
  match: '\\s*(model)\\s*(=)\\s*(")([$@~]|preset:|alias:|waterfall:|handle:)([^"\\s]+)(")',
  captures: {
    1: { name: "support.type.property-name.mthds" },
    2: { name: "punctuation.eq.mthds" },
    3: { name: "punctuation.definition.string.begin.mthds" },
    4: { name: "storage.modifier.mthds" },
    5: { name: "constant.other.symbol.mthds" },
    6: { name: "punctuation.definition.string.end.mthds" },
  },
};

// 5b. model = "bare-model-name" (no sigil): any name the runtime reads as a handle, "#gpt" included
const modelBareEntry = {
  name: "meta.entry.model.mthds",
  match: '\\s*(model)\\s*(=)\\s*(")([^"\\s$@~][^"\\s]*)(")',
  captures: {
    1: { name: "support.type.property-name.mthds" },
    2: { name: "punctuation.eq.mthds" },
    3: { name: "punctuation.definition.string.begin.mthds" },
    4: { name: "constant.other.symbol.mthds" },
    5: { name: "punctuation.definition.string.end.mthds" },
  },
};

// Template string includes for jinja2 fields (with htmlContent)
const jinja2Includes = [
  { include: "#jinjaTemplateContent" },
  { include: "#htmlContent" },
  { include: "#stringEscapes" },
  { include: "#dataInjection" },
  { include: "#templateVariable" },
];

// Template string includes for prompt_template fields (NO htmlContent)
const promptIncludes = [
  { include: "#jinjaTemplateContent" },
  { include: "#stringEscapes" },
  { include: "#dataInjection" },
  { include: "#templateVariable" },
];

// 6. jinja2 = """...""" (block)
const jinja2Block = {
  name: "meta.entry.jinja2-template.mthds",
  begin: '\\s*(jinja2)\\s*(=)\\s*(""")',
  end: '(""")',
  beginCaptures: {
    1: { name: "support.type.property-name.mthds" },
    2: { name: "punctuation.eq.mthds" },
    3: { name: "punctuation.definition.string.begin.mthds" },
  },
  endCaptures: {
    1: { name: "punctuation.definition.string.end.mthds" },
  },
  contentName: "string.quoted.triple.basic.block.jinja2.mthds",
  patterns: jinja2Includes,
};

// 7. jinja2 = "..." (single-line)
const jinja2Line = {
  name: "meta.entry.jinja2-template-line.mthds",
  begin: '\\s*(jinja2)\\s*(=)\\s*(")',
  end: '(")',
  beginCaptures: {
    1: { name: "support.type.property-name.mthds" },
    2: { name: "punctuation.eq.mthds" },
    3: { name: "punctuation.definition.string.begin.mthds" },
  },
  endCaptures: {
    1: { name: "punctuation.definition.string.end.mthds" },
  },
  contentName: "string.quoted.single.basic.line.jinja2.mthds",
  patterns: jinja2Includes,
};

// 8. prompt_template = """...""" (block)
const promptBlock = {
  name: "meta.entry.prompt-template.mthds",
  begin: '\\s*(prompt_template)\\s*(=)\\s*(""")',
  end: '(""")',
  beginCaptures: {
    1: { name: "support.type.property-name.mthds" },
    2: { name: "punctuation.eq.mthds" },
    3: { name: "punctuation.definition.string.begin.mthds" },
  },
  endCaptures: {
    1: { name: "punctuation.definition.string.end.mthds" },
  },
  contentName: "string.quoted.triple.basic.block.prompt.mthds",
  patterns: promptIncludes,
};

// 9. prompt_template = "..." (single-line)
const promptLine = {
  name: "meta.entry.prompt-template-line.mthds",
  begin: '\\s*(prompt_template)\\s*(=)\\s*(")',
  end: '(")',
  beginCaptures: {
    1: { name: "support.type.property-name.mthds" },
    2: { name: "punctuation.eq.mthds" },
    3: { name: "punctuation.definition.string.begin.mthds" },
  },
  endCaptures: {
    1: { name: "punctuation.definition.string.end.mthds" },
  },
  contentName: "string.quoted.single.basic.line.prompt.mthds",
  patterns: promptIncludes,
};

// 10a. pipe = "host/Owner/repo/package->domain.pipe_code" (full package ref)
const pipeRefPackageEntry = {
  name: "meta.entry.pipe-ref-package.mthds",
  match:
    '\\s*(pipe)\\s*(=)\\s*(")'
    + '([a-z][a-z0-9.-]*(?:/[A-Za-z][A-Za-z0-9_-]*){2})' // repo: host/owner/repo
    + '(/[a-z][a-z0-9_]*)'                                 // /package
    + '(->)'                                                // arrow
    + '(?:([a-z][a-z0-9_]*(?:\\.[a-z][a-z0-9_]*)*)(\\.))?'  // domain + dot (optional)
    + '([a-z][a-z0-9_]*)'                                      // pipe_code
    + '(")',
  captures: {
    1: { name: "support.type.property-name.mthds" },
    2: { name: "punctuation.eq.mthds" },
    3: { name: "punctuation.definition.string.begin.mthds" },
    4: { name: "punctuation.separator.namespace.mthds" },       // muted slate
    5: { name: "punctuation.separator.namespace.mthds" },       // muted slate
    6: { name: "keyword.operator.arrow.mthds" },               // pink
    7: { name: "punctuation.separator.namespace.mthds" },       // mid-gray
    8: { name: "punctuation.separator.dot.mthds" },            // dot before pipe_code
    9: { name: "entity.name.tag.pipe-name.mthds" },            // coral bold
    10: { name: "punctuation.definition.string.end.mthds" },
  },
};

// 10b. pipe = "domain.pipe_code" or pipe = "pipe_code" (local ref)
const pipeRefEntry = {
  name: "meta.entry.pipe-ref.mthds",
  match:
    '\\s*(pipe)\\s*(=)\\s*(")'
    + '(?:([a-z][a-z0-9_]*(?:\\.[a-z][a-z0-9_]*)*)(\\.))?'  // domain + dot (optional)
    + '([a-z][a-z0-9_]*)'                                     // pipe_code
    + '(")',
  captures: {
    1: { name: "support.type.property-name.mthds" },
    2: { name: "punctuation.eq.mthds" },
    3: { name: "punctuation.definition.string.begin.mthds" },
    4: { name: "punctuation.separator.namespace.mthds" },       // mid-gray (optional)
    5: { name: "punctuation.separator.dot.mthds" },             // dot before pipe_code
    6: { name: "entity.name.tag.pipe-name.mthds" },            // coral bold
    7: { name: "punctuation.definition.string.end.mthds" },
  },
};

// 11. key = "domain.ConceptType[]" (concept-type value, catch-all for inputs etc.)
// Matches any lowercase key whose value looks like a concept type reference.
// Placed before genericEntry so it wins when the value is PascalCase.
// Negative lookahead excludes keys that are NOT concept references but can have PascalCase values.
const NON_CONCEPT_KEYS = 'description|prompt|system_prompt|name|model_to_structure|unit|label|value|activity|action|output_filename|template_role|voice|language|pattern|format';
const conceptValueEntry = {
  name: "meta.entry.concept-value.mthds",
  match:
    `\\s*((?!(?:${NON_CONCEPT_KEYS})\\b)[a-z][a-z0-9_]*)\\s*(=)\\s*(")`
    + '(?:([a-z][a-z0-9_]*)(\\.))?' // domain + dot (optional)
    + '([A-Z][A-Za-z0-9]*)'         // ConceptName
    + MULTIPLICITY
    + '(")',
  captures: {
    1: { name: "support.type.property-name.mthds" },
    2: { name: "punctuation.eq.mthds" },
    3: { name: "punctuation.definition.string.begin.mthds" },
    4: { name: "punctuation.separator.namespace.mthds" },
    5: { name: "punctuation.separator.dot.mthds" },
    6: { name: "entity.name.type.concept.mthds" },
    7: { name: "punctuation.definition.multiplicity.mthds" },
    8: { name: "punctuation.definition.string.end.mthds" },
  },
};

// 11b. inputs = { slot = "Concept", ... } (a pipe's input slots, inline form)
// The string form of an input slot is always a concept reference, whatever the
// slot is called, so inside an inputs inline table a slot whose name is one of
// NON_CONCEPT_KEYS — `inputs = { language = "Text" }`, `inputs = { voice = "VoiceSample" }` —
// is still painted as the concept it names. A nested table (the expanded slot
// form, `notes = { concept = "Text", hints = { ... } }`) opens expandedSlotEntry,
// inside which #entryBegin and #value apply, so the exclusions apply again below
// the slot level and a `hints` table is read as one (11d).
// The section form, `[pipe.x.inputs]`, gets the same treatment from 11c.
const inputSlotConceptEntry = {
  name: "meta.entry.concept-value.mthds",
  match:
    '\\s*([a-z][a-z0-9_]*)\\s*(=)\\s*(")'
    + '(?:([a-z][a-z0-9_]*)(\\.))?' // domain + dot (optional)
    + '([A-Z][A-Za-z0-9]*)'         // ConceptName
    + MULTIPLICITY
    + '(")',
  captures: conceptValueEntry.captures,
};
// An expanded slot, `<slot> = { … }`, read as a slot whatever it is called: a slot
// named `hints` keeps its concept, where #entryBegin would take its table for a
// hints table (11d).
const expandedSlotEntry = {
  name: "meta.entry.input-slot.mthds",
  begin: '\\s*([a-z][a-z0-9_]*)\\s*(=)\\s*(\\{)',
  end: '(\\})',
  beginCaptures: {
    1: { name: "support.type.property-name.mthds" },
    2: { name: "punctuation.eq.mthds" },
    3: { name: "punctuation.definition.table.inline.mthds" },
  },
  endCaptures: {
    1: { name: "punctuation.definition.table.inline.mthds" },
  },
  contentName: "meta.table.inline.mthds",
  patterns: [
    { include: "#comment" },
    { match: ",", name: "punctuation.separator.table.inline.mthds" },
    { include: "#entryBegin" },
    { include: "#value" },
  ],
};
const inputsEntry = {
  name: "meta.entry.inputs.mthds",
  begin: '\\s*(inputs)\\s*(=)\\s*(\\{)',
  end: '(\\})',
  beginCaptures: {
    1: { name: "support.type.property-name.mthds" },
    2: { name: "punctuation.eq.mthds" },
    3: { name: "punctuation.definition.table.inline.mthds" },
  },
  endCaptures: {
    1: { name: "punctuation.definition.table.inline.mthds" },
  },
  contentName: "meta.table.inline.mthds",
  patterns: [
    { include: "#comment" },
    { match: ",", name: "punctuation.separator.table.inline.mthds" },
    inputSlotConceptEntry,
    expandedSlotEntry,
    { include: "#entryBegin" },
    { include: "#value" },
  ],
};

// 11c. [pipe.x.inputs] (a pipe's input slots, section form)
// The same slots as 11b, declared one per line under their own table header,
// written as TOML allows it (pipeInputsHeader.ts). Inside the region a line's
// leading `slot = "Concept"` is always a concept, whatever the slot is called. An
// expanded slot's inline table opens expandedSlotEntry, so the exclusions apply
// again below the slot level.
// The region closes before the next line that opens a table header, `[` or `[[`,
// and before a line of three or more `+` or `~`, the fence that closes MTHDS
// frontmatter in Markdown (mthds.frontmatter.tmLanguage.json): the wrapper's
// begin/end rule cannot end while this region is open inside it.
// The semantic-token provider colours the same slots under the same header
// (semanticTokenProvider.ts, INPUTS_TABLE_HEADER).
const sectionSlotConceptEntry = {
  ...inputSlotConceptEntry,
  match: `^${inputSlotConceptEntry.match}`,
};
const sectionExpandedSlotEntry = {
  ...expandedSlotEntry,
  begin: `^${expandedSlotEntry.begin}`,
};
export const pipeInputsSection = {
  name: "meta.table.pipe-inputs.mthds",
  begin: `^\\s*(\\[)(${PIPE_INPUTS_KEY_PATH})(\\])`,
  end: `(?=^\\s*(?:\\[|[+~]{3,}\\s*$))`,
  beginCaptures: {
    1: { name: "punctuation.definition.table.mthds" },
    2: {
      patterns: [
        { match: ANY_KEY, name: "support.type.property-name.table.mthds" },
        { match: "\\.", name: "punctuation.separator.dot.mthds" },
      ],
    },
    3: { name: "punctuation.definition.table.mthds" },
  },
  patterns: [
    { include: "#commentDirective" },
    { include: "#comment" },
    sectionSlotConceptEntry,
    sectionExpandedSlotEntry,
    { include: "#entryBegin" },
    { include: "#value" },
  ],
};

// 12. Generic entry (fallback)
const genericEntry = {
  name: "meta.entry.mthds",
  match: `\\s*((?:(?:${ANY_KEY})\\s*\\.?\\s*)+)\\s*(=)`,
  captures: {
    1: {
      patterns: [
        {
          match: ANY_KEY,
          name: "support.type.property-name.mthds",
        },
        {
          match: "\\.",
          name: "punctuation.separator.dot.mthds",
        },
      ],
    },
    2: {
      name: "punctuation.eq.mthds",
    },
  },
};

// 11d. hints = { key = "value", ... } and [<owner>.hints] (presentation hints)
// The hints of a pipe, a concept, a structure field or an input slot map any key to
// any string, so a value is never a concept, even a capitalised one such as
// `stage = "Review"`. Inside a hints table a key is painted as a key and a value as
// a plain string: neither conceptValueEntry nor any other value-reading entry
// applies there. The inline form is hintsEntry; the section form, under a header
// whose last segment is `hints` (hintsHeader.ts), is hintsSection, a region that
// ends as pipeInputsSection does. The inline form's key may be dotted, as in
// `notes.hints = { … }`. A dotted key into the table, such as
// `hints.stage = "Review"`, needs neither: genericEntry already takes it whole.
const hintsTablePatterns = [
  { include: "#comment" },
  { match: ",", name: "punctuation.separator.table.inline.mthds" },
  genericEntry,
  { include: "#value" },
];
const hintsEntry = {
  name: "meta.entry.hints.mthds",
  begin: `\\s*((?:(?:${ANY_KEY})\\s*\\.\\s*)*hints)\\s*(=)\\s*(\\{)`,
  end: '(\\})',
  beginCaptures: {
    1: genericEntry.captures[1],
    2: { name: "punctuation.eq.mthds" },
    3: { name: "punctuation.definition.table.inline.mthds" },
  },
  endCaptures: {
    1: { name: "punctuation.definition.table.inline.mthds" },
  },
  contentName: "meta.table.inline.mthds",
  patterns: hintsTablePatterns,
};
export const hintsSection = {
  name: "meta.table.hints.mthds",
  begin: `^\\s*(\\[)(${HINTS_KEY_PATH})(\\])`,
  end: `(?=^\\s*(?:\\[|[+~]{3,}\\s*$))`,
  beginCaptures: pipeInputsSection.beginCaptures,
  patterns: [{ include: "#commentDirective" }, ...hintsTablePatterns],
};

// Order matters — first match wins.
// Pipe ref entries must come before pipeEntry: they match the full
// `pipe = "value"` (more specific), while pipeEntry only matches `pipe =`.
export const entryBegin = {
  patterns: [
    pipeRefPackageEntry,
    pipeRefEntry,
    pipeEntry,
    outputEntry,
    refinesEntry,
    typeEntry,
    modelEntry,
    modelBareEntry,
    jinja2Block,
    jinja2Line,
    promptBlock,
    promptLine,
    inputsEntry,
    hintsEntry,
    conceptValueEntry,
    genericEntry,
  ],
};
