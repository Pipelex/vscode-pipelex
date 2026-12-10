import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildStaticGraphSpecFromToml, staticDiagnosticsToValidationIssues } from '@pipelex/mthds-ui/static-graph';

/**
 * The method graph is built in the extension host by `@pipelex/mthds-ui`'s
 * static builder, and its diagnostics reach the graph's validation widget as
 * warnings. These cases run the real builder over entries of the vendored
 * corpus (`test-data/mthds-corpus/`), so a pin that cannot read an outcome
 * table, an input-slot key such as `file_formats`, or a pipe's `action` and
 * `hints` fails here rather than in a
 * graph a person has to open: a table outcome's pipe vanishing from the graph,
 * or a valid slot drawing a warning that says the runtime refuses the bundle.
 */

const CORPUS_ENTRIES = join(__dirname, '..', '..', '..', '..', '..', 'test-data', 'mthds-corpus', 'entries');

function buildEntry(entry: string) {
    const source = readFileSync(join(CORPUS_ENTRIES, entry, 'bundle.mthds'), 'utf8');
    return buildStaticGraphSpecFromToml([source]);
}

function pipeCodes(built: ReturnType<typeof buildStaticGraphSpecFromToml>): string[] {
    return (built.spec?.nodes ?? []).map(node => node.pipe_code).filter((code): code is string => typeof code === 'string');
}

describe('static graph over the MTHDS 9.2.0 corpus entries', () => {
    describe('a PipeCondition outcome written as a table', () => {
        it('draws the pipe a table default_outcome leads to', () => {
            const built = buildEntry('feature_outcome_labels_labelled_default');

            expect(built.diagnostics).toEqual([]);
            expect(pipeCodes(built)).toEqual(expect.arrayContaining(['route_claim', 'detailed_check', 'quick_note']));
        });

        it('draws the pipe a table outcome leads to, without a skipped-outcome warning', () => {
            const built = buildEntry('feature_outcome_labels_labelled_outcome');

            expect(built.diagnostics).toEqual([]);
            expect(pipeCodes(built)).toEqual(expect.arrayContaining(['route_claim', 'detailed_check', 'quick_note']));
        });

        it('carries the outcome label to the condition in the pipe registry', () => {
            const built = buildEntry('feature_outcome_labels_labelled_outcome');
            const condition = built.spec?.pipe_registry?.['outcomes_labelled_outcome.route_claim'] as
                | { outcome_words?: Record<string, { label?: string | null }> }
                | undefined;

            expect(condition?.outcome_words?.high?.label).toBe('Detailed check');
        });
    });

    describe('the input-slot keys MTHDS 9.2.0 adds', () => {
        it.each([
            ['feature_contract_facts_slot_bounded_budget', 'minimum and unit'],
            ['feature_contract_facts_slot_described_concept', 'description'],
            ['feature_contract_facts_slot_text_options', 'choices'],
            ['feature_contract_facts_slot_names_lengths', 'max_length'],
        ])('%s (%s) builds with no warning for the graph widget', entry => {
            const built = buildEntry(entry);

            expect(built.diagnostics).toEqual([]);
            expect(staticDiagnosticsToValidationIssues(built.diagnostics)).toEqual([]);
            expect(pipeCodes(built)).toContain('write_note');
        });

        it('still warns on aggregate, which the runtime refuses on a slot', () => {
            const built = buildEntry('invalid_contract_fact_slot_aggregate_on_slot');

            expect(built.diagnostics.map(diagnostic => diagnostic.code)).toContain('unknown-input-slot-key');
        });
    });
});

describe('static graph over the MTHDS 11.2.0 file_formats, action and hints entries', () => {
    function registryEntry(built: ReturnType<typeof buildStaticGraphSpecFromToml>, ref: string) {
        return built.spec?.pipe_registry?.[ref] as
            | {
                  action?: string;
                  hints?: Record<string, string>;
                  inputs?: Record<string, { file_formats?: string[] }>;
              }
            | undefined;
    }

    it.each([
        ['feature_file_formats_concept_and_slot', 'read_lease'],
        ['feature_file_formats_field_narrows', 'summarize_claim'],
        ['feature_action_on_extract', 'read_lease'],
        ['feature_pipe_hints_on_sequence', 'vet_supplier'],
        ['feature_flowchart_claim_triage', 'triage_claim'],
    ])('%s draws %s with no warning for the graph widget', (entry, pipeCode) => {
        const built = buildEntry(entry);

        expect(built.diagnostics).toEqual([]);
        expect(staticDiagnosticsToValidationIssues(built.diagnostics)).toEqual([]);
        expect(pipeCodes(built)).toContain(pipeCode);
    });

    it("carries an input slot's file_formats to the pipe registry", () => {
        const built = buildEntry('feature_file_formats_concept_and_slot');

        expect(registryEntry(built, 'lease_formats.read_lease')?.inputs?.lease?.file_formats).toEqual(['pdf']);
    });

    it("carries a pipe's action and hints to the pipe registry", () => {
        const built = buildEntry('feature_pipe_hints_on_sequence');
        const decide = registryEntry(built, 'supplier_vetting.decide_on_supplier');

        expect(decide?.action).toBe('Decide on the supplier');
        expect(decide?.hints).toEqual({ stage: 'judgment', task: 'decision', focus: 'key', stakes: 'high' });
    });
});

describe('static graph over the MTHDS 10.0.0 audio entries', () => {
    it.each([
        ['operator_transcribe_harbour_call', 'transcribe_call'],
        ['operator_speech_gen_ferry_notice', 'announce_departure'],
        ['native_transcript_segment_key_quote', 'pick_key_quote'],
    ])('%s draws %s with no warning for the graph widget', (entry, pipeCode) => {
        const built = buildEntry(entry);

        expect(built.diagnostics).toEqual([]);
        expect(pipeCodes(built)).toContain(pipeCode);
    });
});
