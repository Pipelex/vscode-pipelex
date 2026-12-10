# Semantic tokens for MTHDS

The TextMate grammar (`editors/vscode/src/syntax/mthds/`) colours `.mthds` files from patterns alone. The semantic-token provider adds the colouring that needs a little context — which identifier is a concept name, which is a data variable, which table header declares a pipe — by walking the document line by line and pushing tokens VS Code layers over the grammar's.

The grammar's own concept colouring is a catch-all, `conceptValueEntry` in `entry.ts`: any lowercase key whose quoted value looks like `domain.Concept[]` is painted as a concept, except the keys in `NON_CONCEPT_KEYS`, whose values may be capitalised without naming a concept (`description`, `voice = "Kore"`, `language = "FR"` and the rest). A pipe's `activity` and `action` are among them, since a one-word step title such as `action = "Summarize"` is no concept. Keys whose values are lowercase words, such as the format tokens of `file_formats = ["pdf", "docx"]`, need no listing: the catch-all only fires on a PascalCase value. A `hints` table is different: it maps any key to any string, so `stage = "Review"` or even `output = "Review"` there is no concept. The grammar reads it as a table of its own, `hintsEntry` for the inline form `hints = { … }` (its key bare or dotted, as in `notes.hints = { … }`) and `hintsSection` for a section under a header whose last segment is `hints`, such as `[pipe.x.hints]`, `[concept.X.hints]`, `[concept.X.structure.field.hints]` or `[pipe.x.inputs.notes.hints]`: inside either, a key is painted as a key and a value as a plain string, and no concept-reading entry applies. The header is the key path of `editors/vscode/src/syntax/mthds/hintsHeader.ts`, written with the whitespace and quoting TOML allows, and the segment before `hints` is never `structure` or `inputs`, since `[concept.X.structure.hints]` is a structure field called `hints` and `[pipe.x.inputs.hints]` an input slot called `hints`. The section closes as `pipeInputsSection` does, below. An input slot can be called anything, one of those keys included, so an `inputs = { … }` inline table gets its own pattern, `inputsEntry`, inside which a slot's string value is always painted as a concept: `inputs = { language = "Text" }` still colours `Text`. Below the slot level, in an expanded slot's table (`expandedSlotEntry`, which also keeps a slot called `hints` a slot rather than a hints table), the exclusions apply again. The section form gets the same treatment from `pipeInputsSection`, a region that opens on a `[pipe.<name>.inputs]` header, written with any whitespace TOML allows around its brackets and dots and with each segment bare or quoted (`[pipe . x . inputs ]`, `[pipe."x".inputs]`), and closes before the next line opening a table header, `[` or `[[`, or a line of three or more `+` or `~`, the fence that closes MTHDS frontmatter in Markdown, whose wrapper rule could not end while the region stayed open: inside it a line's leading `slot = "Concept"` is always a concept, so `action = "Text"`, `language = "Text"` and `voice = "VoiceSample"` are coloured there even with semantic tokens off, and an expanded slot's inline table keeps the exclusions below the slot level. A `#:` directive comment keeps its `meta.preprocessor.mthds` scope inside both section regions, as it has at the top level. The semantic-token provider also scans that form, under the same header pattern, as an `inputs = { … }` block (see below).

The provider lives in `editors/vscode/src/pipelex/semanticTokenProvider.ts` and is registered for the `mthds` language in `pipelexExtension.ts`, gated on the `pipelex.mthds.semanticTokens` setting (default on). It is a **text scanner, not a parser**: it never consults the LSP or taplo. That is a deliberate trade — it colours a document that is mid-edit and not yet valid TOML, where a parse-based approach would have nothing to say.

## The token types

The legend is seven types and one modifier, `declaration`:

| Type | What it marks |
|---|---|
| `mthdsConceptSection` / `mthdsPipeSection` | the `concept` / `pipe` keyword in a `[concept.X]` / `[pipe.x]` header (with `declaration`) |
| `mthdsConcept` | a concept name — in a header (with `declaration`), or referenced from `output`, `refines`, or an input slot |
| `mthdsPipeName` | a pipe name in a `[pipe.x]` header (with `declaration`) |
| `mthdsDataVariable` | an input slot name, the value of `result`, `batch_as` and `batch_over`, and a binding step's `from` path |
| `mthdsPipeType`, `mthdsModelRef` | in the legend, currently unused by the provider |

A working-memory **path** — a binding step's `from = "invoice.total"`, or a dotted `batch_over = "catalog.pages"` — is coloured whole, as one data variable: a lowercase name, then field names after dots, which may carry capitals as the structure that declares them does. `from` is a common word, so the key alone says nothing; the steps array scanner below decides where it counts.

A concept **value** is coloured on its bare name only: the domain prefix and the multiplicity suffix in `legal.Contract[]` are the grammar's job. The one place that grammar is written is the `CONCEPT_VALUE` regex, shared by every position that reads a concept value.

## The inputs block scanner

Everything but `inputs` is a single-line regex pass. `inputs` needs state, because a slot can be written in either of two forms and either can span lines:

```toml
inputs = { title = "BookTitle", notes = { concept = "Text", hints = { intent = "prose" } } }
```

`title` is the **string form**, whose value is the concept. `notes` is the **expanded form**, whose concept sits under the slot table's `concept` key beside presentation hints. In both, the thing to colour as a data variable is the *slot name* — `concept` is a schema keyword, which the grammar already paints as a property name.

`scanInputsBlock` walks a line character by character carrying a **brace depth**, and the depth is what tells the forms apart:

| Depth | Where | What is emitted |
|---|---|---|
| 1 | directly inside `inputs = { … }` | `slot = "Concept"` → the slot name and the concept; `slot = {` → the slot name, and descend |
| 2 | inside a slot table | `concept = "Concept"` → the concept only; every other key is ignored |
| 3+ | inside `hints` | nothing — presentation intent is not a reference |

The block opens on a line matching `INPUTS_BLOCK_START` (`^\s*inputs\s*=\s*\{`), scanning from just after the `{` at depth 1, and closes when the depth returns to 0 — on whatever line that happens. While a block is open it owns the whole line, and the other passes are skipped for it.

Two details keep the depth honest. Braces are counted **outside strings only**, so a `}` in a quoted value cannot close the block; and a `#` outside a string ends the line, so a `}` in a trailing comment cannot either. A key is recognised only as a whole identifier followed by `=`, so a bare word elsewhere is skipped entire rather than having its letters re-read as the start of another key.

The single-line block, the multi-line block, the empty `inputs = {}` and the block with a trailing comment are not special cases: they all fall out of that one rule.

The standard-table form is scanned the same way. A header matching `INPUTS_TABLE_HEADER` opens it, the `[pipe.<name>.inputs]` key path of `editors/vscode/src/syntax/mthds/pipeInputsHeader.ts` between brackets, with the whitespace and quoting TOML allows, and every line after it, up to the next table header, is scanned from depth 1, where its keys are slots, and owns the whole line as an open block does. A stray `}` cannot take the scan below depth 1; only a header ends the table. A deeper header such as `[pipe.x.inputs.notes]` does not match and opens nothing. It gives the slots of that form their data-variable and concept tokens, as in the inline form; the grammar's `pipeInputsSection` builds its header from the same key path, so the two cannot drift.

A hints table in the section form is skipped whole: under a header matching `HINTS_TABLE_HEADER`, built from the same key path as the grammar's `hintsSection`, no line is scanned until the next table header, so a hint keyed `output` or `refines` is not coloured as a concept. An inline hints table needs no such rule: inside an inputs block it sits at depth 3, and elsewhere only a line opening with `output` or `refines` is read for a concept.

A dotted key is read segment by segment, in either form. `notes.concept = "Text"` is TOML for the expanded slot `notes = { concept = "Text" }`, so its first segment is coloured as the slot, the concept as a concept, and the keyword `concept` is left to the grammar; a dotted key reaching below the concept level, such as `notes.hints.intent = "prose"`, colours nothing.

One escape hatch keeps a typo cheap. A table header cannot appear inside an inline table, so a line starting with `[` while a block is open means the block was left unclosed rather than continued: the scanner abandons it and the line is processed normally. Without that, one missing brace would take the semantic colouring of every line below it — for as long as the user is mid-edit.

### Why a scanner rather than another regex

The previous implementation was two regexes and an `insideMultiLineInputs` boolean, and the expanded form broke both at once. The entry regex matched `key = "Concept"` anywhere in the content, so inside a slot table it coloured the keyword `concept` as if it were the slot name and left the real slot name bare. And the block ended on the first `}` on a line — which in the expanded form is the hints table's — so every slot written after an expanded one went uncoloured. The two bugs interact across lines (a slot table spanning lines, a hints table on its own line), which is why a third regex would not have settled it.

## The steps array scanner

A binding step's `from` is coloured only where a binding step can stand: directly inside an inline table that is an element of a PipeSequence's `steps` array. The same key elsewhere is something else — an input slot's presentation hint (`hints = { from = "sender" }`), a value nested inside a step, a PipeParallel branch, which never binds, or a concept structure's field at the top level — and stays uncoloured, which keeps the presentation-hint exclusion the inputs scanner makes.

`scanStepsArray` works like the inputs scanner, with one depth counter for brackets and braces together: the array opens on a line matching `STEPS_ARRAY_START` (`^\s*steps\s*=\s*\[`) at depth 1, a step's own keys sit at depth 2 (`STEP_KEY_DEPTH`), and the array closes when the depth returns to 0. Brackets and braces are counted outside strings only, a `#` outside a string ends the line, and a table header met while the array is open abandons it, for the same reasons as above. The `result`, `batch_as` and `batch_over` values are read by a single-line regex pass instead.

## Relationship to the LSP

The semantic provider and the LSP's reference classifier (`crates/taplo-lsp/src/handlers/mthds_resolution.rs`, see [goto-definition.md](goto-definition.md)) answer the same question — *is this string a concept reference?* — for different purposes, and they reach it by different means: the classifier reads taplo's syntax tree, the provider reads the text. They agree on the two slot forms and on excluding hint values.

They diverge in one place, and knowingly: an `inputs` inline table **spread over several lines** is invalid TOML, so taplo's recovery flattens it and the classifier cannot resolve anything inside it, in either slot form. The scanner has no such limit and colours it correctly. Colour without navigation is the visible consequence; the parser-side repair is tracked as its own item.

The provider colours inputs declared as a standard table (`[pipe.x.inputs]`); the classifier does not resolve them yet, and neither surface recognises inputs written with dotted keys from the pipe's own table, such as `inputs.notes = "Text"` under `[pipe.x]` — also its own item.

## Tests

`editors/vscode/src/pipelex/__tests__/semanticTokenProvider.test.ts` mocks `vscode`'s `SemanticTokensBuilder` and asserts the exact `(line, char, length, tokenType, tokenModifiers)` of every pushed token. Offsets are pinned, not approximated: a token that moves by a character is a regression, so the tests spell the positions out. Run them with `make test-ext`.
