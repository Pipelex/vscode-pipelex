import * as vscode from 'vscode';
import { HINTS_KEY_PATH } from '../syntax/mthds/hintsHeader';
import { PIPE_INPUTS_KEY_PATH } from '../syntax/mthds/pipeInputsHeader';

// Token type indices — must match the order in the legend array
const TOKEN_TYPES = {
    mthdsConcept: 0,
    mthdsPipeType: 1,
    mthdsDataVariable: 2,
    mthdsPipeName: 3,
    mthdsPipeSection: 4,
    mthdsConceptSection: 5,
    mthdsModelRef: 6,
} as const;

// Token modifier indices — must match the order in the legend array
const TOKEN_MODIFIERS = {
    declaration: 0,
} as const;

const DECLARATION_FLAG = 1 << TOKEN_MODIFIERS.declaration;

/**
 * The line that opens an `inputs` block. The capture is everything up to and
 * including the `{`, so the scan starts at `match[1].length`.
 */
const INPUTS_BLOCK_START = /^(\s*inputs\s*=\s*\{)/;

/**
 * A table header. Valid TOML never puts one inside an inline table, so meeting one
 * while a block is open means the block was left unclosed rather than continued.
 */
const TABLE_HEADER_LINE = /^\s*\[/;

/**
 * The header of a pipe's inputs written as a standard table, `[pipe.<name>.inputs]`,
 * with the whitespace and quoting TOML allows (`[pipe . x . inputs ]`, `[pipe."x".inputs]`).
 * Every key directly under it is an input slot, exactly as directly inside an
 * `inputs = { … }` block, so its lines are scanned the same way until the next header.
 * A deeper header such as `[pipe.<name>.inputs.<slot>]` does not match. The key path
 * is shared with the grammar's `pipeInputsSection` (syntax/mthds/pipeInputsHeader.ts).
 */
const INPUTS_TABLE_HEADER = new RegExp(`^\\s*\\[${PIPE_INPUTS_KEY_PATH}\\]`);

/**
 * The header of a hints table written as a standard table, such as `[pipe.<name>.hints]`
 * or `[pipe.<name>.inputs.<slot>.hints]`. A hints table maps any key to any string, so
 * nothing under it is a concept, an `output = "Review"` hint included: its lines are
 * skipped until the next header. The key path is shared with the grammar's
 * `hintsSection` (syntax/mthds/hintsHeader.ts).
 */
const HINTS_TABLE_HEADER = new RegExp(`^\\s*\\[${HINTS_KEY_PATH}\\]`);

/** A bare key, anchored — the slot names and schema keys inside an inputs block. */
const IDENTIFIER = /[A-Za-z0-9_-]+/y;

/**
 * A concept reference as it appears between the quotes: an optional lowercase
 * domain prefix, the PascalCase concept name, an optional multiplicity suffix.
 *
 * This is the one place the concept-value grammar is written, shared by both slot
 * forms, so a later change to it (presence markers, say) lands in a single spot.
 */
const CONCEPT_VALUE = /^(?:([a-z][a-z0-9_]*)\.)?([A-Z][A-Za-z0-9]*)(?:\[\d*\])?$/;

/**
 * A path into working memory as it appears between the quotes: a name, then zero or
 * more field names after dots, as in a binding step's `from = "invoice.total"` or a
 * dotted `batch_over = "catalog.pages"`. The name is a plain input name, so it is
 * lowercase; a field name follows the structure that declares it.
 */
const WORKING_MEMORY_PATH = '[a-z][a-z0-9_]*(?:\\.[A-Za-z][A-Za-z0-9_]*)*';

/** A step field whose value names working memory: the whole value is one data variable token. */
const STEP_VARIABLE = new RegExp(`\\b(result|batch_as|batch_over)(\\s*=\\s*")(${WORKING_MEMORY_PATH})(")`, 'g');

/** A whole string value that is a working-memory path. */
const WORKING_MEMORY_PATH_VALUE = new RegExp(`^${WORKING_MEMORY_PATH}$`);

/**
 * The line that opens a PipeSequence's `steps` array. The capture is everything up to
 * and including the `[`, so the scan starts at `match[1].length`.
 */
const STEPS_ARRAY_START = /^(\s*steps\s*=\s*\[)/;

/**
 * Nesting inside an open `steps` array at which a step's own keys sit: 1 for the array,
 * 2 for the step's inline table. A binding step's `from` is read only there.
 */
const STEP_KEY_DEPTH = 2;

export class PipelexSemanticTokensProvider implements vscode.DocumentSemanticTokensProvider {
    private readonly legend: vscode.SemanticTokensLegend;

    constructor() {
        this.legend = new vscode.SemanticTokensLegend(
            [
                'mthdsConcept',
                'mthdsPipeType',
                'mthdsDataVariable',
                'mthdsPipeName',
                'mthdsPipeSection',
                'mthdsConceptSection',
                'mthdsModelRef',
            ],
            ['declaration']
        );
    }

    async provideDocumentSemanticTokens(
        document: vscode.TextDocument,
        _token: vscode.CancellationToken
    ): Promise<vscode.SemanticTokens> {
        const tokensBuilder = new vscode.SemanticTokensBuilder(this.legend);
        const lineCount = document.lineCount;
        // Nesting inside the open `inputs` block: 0 = not in one, 1 = directly inside
        // `inputs = { … }`, 2 = inside a slot table, 3+ = inside its hints.
        let inputsDepth = 0;
        // Nesting inside the open `steps` array: 0 = not in one, 1 = directly inside
        // `steps = [ … ]`, 2 = inside a step's inline table, 3+ = inside a value of it.
        let stepsDepth = 0;
        // Nesting inside a `[pipe.<name>.inputs]` table: 0 = not in one, 1 = at the level
        // of its slot keys, 2 = inside a slot's inline table, 3+ = inside its hints.
        let inputsTableDepth = 0;
        // Whether the lines read are those of a `[<owner>.hints]` table.
        let inHintsTable = false;

        for (let lineIndex = 0; lineIndex < lineCount; lineIndex++) {
            const line = document.lineAt(lineIndex).text;

            // A block left open on an earlier line owns this whole line — unless the line
            // is a table header, which cannot occur inside an inline table. Treating that
            // as an abandoned block is what stops one unclosed brace from swallowing the
            // colouring of every line below it while the user is still typing.
            if (inputsDepth > 0 && !TABLE_HEADER_LINE.test(line)) {
                inputsDepth = this.scanInputsBlock(line, 0, lineIndex, inputsDepth, tokensBuilder);
                continue;
            }
            inputsDepth = 0;

            // A steps array left open is abandoned the same way: an element of `steps` is
            // an inline table, so a line opening with `[` is a table header, not a step.
            // A table header also opens or closes a `[pipe.<name>.inputs]` table. Under
            // one, a line holds input slots and nothing else, so it is scanned like a line
            // of an `inputs = { … }` block, from slot depth, and owns the whole line, so a
            // slot's name and concept get their tokens there as in the inline form. The
            // grammar colours the same concepts on its own (entry.ts, `pipeInputsSection`),
            // with a header pattern that must stay the same as INPUTS_TABLE_HEADER.
            if (TABLE_HEADER_LINE.test(line)) {
                stepsDepth = 0;
                inputsTableDepth = INPUTS_TABLE_HEADER.test(line) ? 1 : 0;
                inHintsTable = HINTS_TABLE_HEADER.test(line);
            } else if (inHintsTable) {
                // Hint values are plain strings, whatever their key or capitalisation.
                continue;
            } else if (inputsTableDepth > 0) {
                // A stray `}` cannot take the scan out of the table; only a header can.
                inputsTableDepth = Math.max(
                    1,
                    this.scanInputsBlock(line, 0, lineIndex, inputsTableDepth, tokensBuilder)
                );
                continue;
            }

            // Table headers — add declaration modifier
            this.analyzeTableHeaders(line, lineIndex, tokensBuilder);

            // output/refines concept type references
            this.analyzeOutputRefines(line, lineIndex, tokensBuilder);

            // inputs = { … } — the scanner runs from just after the '{' and reports the
            // depth it ended the line at, so single-line, multi-line, empty and
            // trailing-comment blocks are all the same case.
            const inputsStart = INPUTS_BLOCK_START.exec(line);
            if (inputsStart) {
                inputsDepth = this.scanInputsBlock(
                    line,
                    inputsStart[1].length,
                    lineIndex,
                    1,
                    tokensBuilder
                );
            }

            // result/batch_as/batch_over variable names in step objects
            this.analyzeResultVariables(line, lineIndex, tokensBuilder);

            // A binding step's `from`, read only on a step of an open `steps` array. Like
            // the inputs scanner, the steps scanner reports the depth it ended the line at.
            if (stepsDepth > 0) {
                stepsDepth = this.scanStepsArray(line, 0, lineIndex, stepsDepth, tokensBuilder);
            } else {
                const stepsStart = STEPS_ARRAY_START.exec(line);
                if (stepsStart) {
                    stepsDepth = this.scanStepsArray(
                        line,
                        stepsStart[1].length,
                        lineIndex,
                        1,
                        tokensBuilder
                    );
                }
            }
        }

        return tokensBuilder.build();
    }

    /**
     * Scan one line of an open `inputs` block, emitting slot and concept tokens, and
     * return the brace depth the line ends at (0 once the block has closed).
     *
     * MTHDS declares a slot in either of two forms, and depth is what tells them apart:
     *
     * - depth 1, directly inside `inputs = { … }` — `notes = "Text"` is the string form,
     *   colouring the slot name and the concept; `notes = {` opens the expanded form,
     *   colouring the slot name and descending to depth 2;
     * - depth 2, inside a slot table — only `concept = "Text"` carries a concept, and
     *   just the concept is coloured: `concept` is a schema keyword, not a slot name, and
     *   the TextMate grammar already paints it as a property name;
     * - depth 3 and deeper, inside `hints` — presentation intent, nothing to colour.
     *
     * Braces are counted outside strings only, and a `#` outside a string ends the line,
     * so a `}` in a quoted value or a trailing comment cannot close the block early.
     */
    private scanInputsBlock(
        line: string,
        start: number,
        lineIndex: number,
        depth: number,
        tokensBuilder: vscode.SemanticTokensBuilder
    ): number {
        let i = start;

        while (i < line.length) {
            const ch = line[i];

            if (ch === '#') {
                return depth; // comment runs to end of line
            }
            if (ch === '"' || ch === "'") {
                i = this.skipString(line, i);
                continue;
            }
            if (ch === '{') {
                depth += 1;
                i += 1;
                continue;
            }
            if (ch === '}') {
                depth -= 1;
                i += 1;
                if (depth <= 0) {
                    return 0;
                }
                continue;
            }

            // Sticky, so a match can only start at `i` — anything else advances by one.
            IDENTIFIER.lastIndex = i;
            const identifier = IDENTIFIER.exec(line);
            if (!identifier) {
                i += 1;
                continue;
            }

            const keyStart = i;
            const firstSegment = identifier[0];
            let key = firstSegment;
            i = IDENTIFIER.lastIndex;

            // A dotted key, `notes.concept = "Text"`, is valid TOML for the expanded slot
            // form: its first segment is the key at this depth and each further segment
            // sits one table deeper, so the key it assigns is the last one, at `keyDepth`.
            let keyDepth = depth;
            let afterKey = this.skipSpaces(line, i);
            while (line[afterKey] === '.') {
                IDENTIFIER.lastIndex = this.skipSpaces(line, afterKey + 1);
                const segment = IDENTIFIER.exec(line);
                if (!segment) {
                    break;
                }
                key = segment[0];
                keyDepth += 1;
                i = IDENTIFIER.lastIndex;
                afterKey = this.skipSpaces(line, i);
            }

            // Only a `<key> =` is a key; a bare word anywhere else is skipped whole, so
            // its letters are never re-read as the start of another key.
            let valueStart = this.skipSpaces(line, i);
            if (line[valueStart] !== '=') {
                continue;
            }
            valueStart = this.skipSpaces(line, valueStart + 1);
            i = valueStart;

            // The slot is the first segment, read at depth 1, whatever follows it.
            const pushSlot = () => {
                if (depth === 1) {
                    tokensBuilder.push(
                        lineIndex,
                        keyStart,
                        firstSegment.length,
                        TOKEN_TYPES.mthdsDataVariable
                    );
                }
            };

            if (line[valueStart] === '{') {
                // `<slot> = {` — the expanded form. The loop consumes the brace next and
                // takes the depth to 2; deeper tables (hints) name nothing worth colouring.
                pushSlot();
                continue;
            }

            if (line[valueStart] !== '"') {
                continue;
            }

            const closingQuote = this.skipString(line, valueStart) - 1;
            const value = line.slice(valueStart + 1, closingQuote);
            const concept = CONCEPT_VALUE.exec(value);
            if (!concept) {
                continue;
            }

            if (keyDepth === 1) {
                pushSlot();
            } else if (keyDepth === 2 && key === 'concept') {
                pushSlot();
            } else {
                continue;
            }

            // Colour the concept name only — the domain prefix is the grammar's job.
            const domain = concept[1];
            const conceptStart = valueStart + 1 + (domain ? domain.length + 1 : 0);
            tokensBuilder.push(lineIndex, conceptStart, concept[2].length, TOKEN_TYPES.mthdsConcept);
        }

        return depth;
    }

    /**
     * Index of the first character after the string opening at `start`, or the end of
     * the line when the string is unterminated.
     */
    private skipString(line: string, start: number): number {
        const quote = line[start];
        for (let i = start + 1; i < line.length; i++) {
            if (quote === '"' && line[i] === '\\') {
                i += 1; // escapes only exist in basic strings
                continue;
            }
            if (line[i] === quote) {
                return i + 1;
            }
        }
        return line.length;
    }

    /** Index of the first character at or after `start` that is not a space or tab. */
    private skipSpaces(line: string, start: number): number {
        let i = start;
        while (i < line.length && (line[i] === ' ' || line[i] === '\t')) {
            i += 1;
        }
        return i;
    }

    private analyzeTableHeaders(line: string, lineIndex: number, tokensBuilder: vscode.SemanticTokensBuilder) {
        // Concept sections: [concept] or [concept.Name]
        const conceptMatch = /^(\s*)\[concept(?:\.([A-Z][A-Za-z0-9]*))?\]/.exec(line);
        if (conceptMatch) {
            const keywordOffset = conceptMatch[1].length + 1; // after whitespace + '['
            tokensBuilder.push(lineIndex, keywordOffset, 7, TOKEN_TYPES.mthdsConceptSection, DECLARATION_FLAG);
            if (conceptMatch[2]) {
                const nameOffset = keywordOffset + 7 + 1; // after 'concept' + '.'
                tokensBuilder.push(lineIndex, nameOffset, conceptMatch[2].length, TOKEN_TYPES.mthdsConcept, DECLARATION_FLAG);
            }
            return;
        }

        // Pipe sections: [pipe] or [pipe.name]
        const pipeMatch = /^(\s*)\[pipe(?:\.([a-z][a-z0-9_]*))?\]/.exec(line);
        if (pipeMatch) {
            const keywordOffset = pipeMatch[1].length + 1;
            tokensBuilder.push(lineIndex, keywordOffset, 4, TOKEN_TYPES.mthdsPipeSection, DECLARATION_FLAG);
            if (pipeMatch[2]) {
                const nameOffset = keywordOffset + 4 + 1; // after 'pipe' + '.'
                tokensBuilder.push(lineIndex, nameOffset, pipeMatch[2].length, TOKEN_TYPES.mthdsPipeName, DECLARATION_FLAG);
            }
        }
    }

    private analyzeOutputRefines(line: string, lineIndex: number, tokensBuilder: vscode.SemanticTokensBuilder) {
        const match = /^(\s*)(output|refines)(\s*=\s*")(?:[a-z][a-z0-9_]*\.)?([A-Z][A-Za-z0-9]*)(?:\[\d*\])?"/.exec(line);
        if (match) {
            const valueStart = match[1].length + match[2].length + match[3].length;
            // Find where the concept name starts within the value
            const fullValue = line.substring(valueStart);
            const conceptStart = fullValue.indexOf(match[4]);
            tokensBuilder.push(lineIndex, valueStart + conceptStart, match[4].length, TOKEN_TYPES.mthdsConcept);
        }
    }

    private analyzeResultVariables(line: string, lineIndex: number, tokensBuilder: vscode.SemanticTokensBuilder) {
        let match;
        while ((match = STEP_VARIABLE.exec(line)) !== null) {
            const varOffset = match.index + match[1].length + match[2].length;
            tokensBuilder.push(lineIndex, varOffset, match[3].length, TOKEN_TYPES.mthdsDataVariable);
        }
    }

    /**
     * Scan one line of an open `steps` array, emitting a token for each binding step's
     * `from` path, and return the nesting the line ends at (0 once the array has closed).
     *
     * `from` is a common word, and the same key can sit in an input's presentation
     * hints, in a nested table, or at the top level as a concept structure's field, so
     * the key alone says nothing. What makes it a binding step's path is where it sits:
     * directly inside an inline table that is an element of a PipeSequence's `steps`,
     * at depth {@link STEP_KEY_DEPTH}. Brackets and braces are counted together and
     * outside strings only, and a `#` outside a string ends the line, as in
     * {@link scanInputsBlock}.
     */
    private scanStepsArray(
        line: string,
        start: number,
        lineIndex: number,
        depth: number,
        tokensBuilder: vscode.SemanticTokensBuilder
    ): number {
        let i = start;

        while (i < line.length) {
            const ch = line[i];

            if (ch === '#') {
                return depth; // comment runs to end of line
            }
            if (ch === '"' || ch === "'") {
                i = this.skipString(line, i);
                continue;
            }
            if (ch === '[' || ch === '{') {
                depth += 1;
                i += 1;
                continue;
            }
            if (ch === ']' || ch === '}') {
                depth -= 1;
                i += 1;
                if (depth <= 0) {
                    return 0;
                }
                continue;
            }

            // Sticky, so a match can only start at `i` — anything else advances by one.
            IDENTIFIER.lastIndex = i;
            const identifier = IDENTIFIER.exec(line);
            if (!identifier) {
                i += 1;
                continue;
            }

            const key = identifier[0];
            i = IDENTIFIER.lastIndex;

            let valueStart = this.skipSpaces(line, i);
            if (line[valueStart] !== '=') {
                continue;
            }
            valueStart = this.skipSpaces(line, valueStart + 1);
            i = valueStart;

            if (key !== 'from' || depth !== STEP_KEY_DEPTH || line[valueStart] !== '"') {
                continue;
            }

            const closingQuote = this.skipString(line, valueStart) - 1;
            if (closingQuote <= valueStart || line[closingQuote] !== '"') {
                continue; // unterminated while the user is typing
            }
            const value = line.slice(valueStart + 1, closingQuote);
            if (WORKING_MEMORY_PATH_VALUE.test(value)) {
                tokensBuilder.push(lineIndex, valueStart + 1, value.length, TOKEN_TYPES.mthdsDataVariable);
            }
        }

        return depth;
    }

    getSemanticTokensLegend(): vscode.SemanticTokensLegend {
        return this.legend;
    }
}
