<!-- GENERATED: do not edit editors/vscode/CHANGELOG.md directly.
     Edit CHANGELOG.md and docs/pipelex/CHANGELOG.header.md and run scripts/compose-docs.sh -->

# Pipelex IDE Extension and `plxt` CLI Changelog

## [0.25.0] - 2026-12-10

### Changed

- **Bundled MTHDS schema and vendored MTHDS Test Corpus follow pipelex v0.134.0, which implements MTHDS 11.2.0 (Breaking)**: `plxt`, the editor, `pipelex-tools-py` and `@pipelex/tools-wasm` now accept a pipe's `action` and `hints` and the `file_formats` of a concept, a structure field and an input slot, which they flagged as unexpected keys, and flag a `PipeExtract` whose `page_views_dpi` is `0` or below, as MTHDS 11.0.0 and pipelex refuse it, where they accepted any integer. Leave that key out to get the default resolution. The schema is the one the pipelex v0.134.0 release generates, copied ahead of its publication on mthds.ai. It encodes none of 11.2.0's cross-field `file_formats` rules, such as a list that widens its base's formats, which pipelex's validation reports. The vendored corpus gains the audio and transcript entries and the 11.2.0 entries, each of which `plxt` must lint clean and format alike in process and through the binary. (plxt 0.16.0, pipelex-tools-py 0.9.0, @pipelex/tools-wasm 0.8.0)
- **The method graph reads a pipe's `action` and `hints` and the `file_formats` of an input slot**: the extension moves `@pipelex/mthds-ui` from `0.64.0` to `0.69.0`, whose static builder carries them onto the graph's pipe registry, so a bundle stating them opens as a graph with no warning, where an input slot's `file_formats` drew the builder's unknown-input-slot-key warning. The `mthds` range moves from `^0.39.0` to `^0.42.0`, the release `@pipelex/mthds-ui` and its form kernel, `@pipelex/mthds-form` 0.52, depend on, so the extension carries one copy of it beside them.

### Fixed

- **The editor no longer paints a one-word `action` as a concept**: the pipe `action` that MTHDS 11.2.0 adds, such as `action = "Summarize"`, is coloured as a plain string, as `activity` already is. The `hints` of a pipe, a concept, a structure field or an input slot, also new in 11.2.0, are coloured as keys and plain strings, a capitalised value such as `stage = "Review"` included, whether written inline as `hints = { … }` or as a section such as `[pipe.x.hints]`, where a capitalised hint value was coloured as a concept. The `file_formats` of a concept, a field or an input slot are coloured as a key and strings, and an input slot that carries hints or formats keeps its concept coloured.
- **A slot under a `[pipe.x.inputs]` section keeps its concept colour whatever it is called**: with semantic tokens off, a slot named like a key that never holds a concept elsewhere, such as `action = "Text"`, `voice = "VoiceSample"` or `description = "Text"` under `[pipe.speak.inputs]`, was coloured as a plain string, where the same slot in `inputs = { … }` was coloured as a concept. The grammar now colours both forms alike, and both it and the semantic tokens read the header however TOML lets it be spaced or quoted, such as `[pipe . speak . inputs ]` or `[pipe."speak".inputs]`, which the semantic tokens did not recognise.

## [0.24.5] - 2026-12-06

### Changed

- **`format_mthds` takes an output budget**: `pipelex-tools-py`'s `format_mthds(content, *, options=None, max_output_bytes=None)` and `@pipelex/tools-wasm`'s `formatMthds(content, options?, maxOutputBytes?)` accept a budget in UTF-8 bytes for the formatted document, past which the formatter stops building it and raises `pipelex_tools.OutputTooLargeError` (not a `ValueError`, which still means a malformed option) or throws an error that `isOutputTooLargeError` recognises; a JavaScript budget that is not a whole number from 0 to 2^32 - 1 throws a `RangeError`. Alignment pads every row of a group to its widest row, so a document can format to far more bytes than it holds; a caller such as a server now bounds that while the document is built. With no budget, formatting is unchanged. (pipelex-tools-py 0.8.4, @pipelex/tools-wasm 0.7.4)

### Fixed

- **Aligning a long group of entries or comments takes time in proportion to its rows**: the formatter measures each aligned column's width once per group rather than once per row, in `plxt fmt`, the editor and both libraries, with the same output. (plxt 0.15.4, pipelex-tools-py 0.8.4, @pipelex/tools-wasm 0.7.4)

## [0.24.4] - 2026-12-06

### Changed

- **A document may nest at most 128 levels**: `plxt`, the editor, `pipelex-tools-py` and `@pipelex/tools-wasm` count every array, every inline table and every segment of a key or table header as one level, plus one for each array of tables a table header opens or reaches through, and report a syntax error, `nesting is too deep`, on the first key or construct past the 128th, which they skip without parsing it; `format_mthds` and `lint_mthds` answer with that diagnostic like any other syntax error. A method nests a handful of levels, so none is affected. (plxt 0.15.3, pipelex-tools-py 0.8.3, @pipelex/tools-wasm 0.7.3)

## [0.24.3] - 2026-12-04

### Security

- **The packaging toolchain's sign-in library past its advisory**: the extension's development lock resolves `@azure/msal-node` 7.2.4 under `@vscode/vsce`, through `@azure/identity` 4.14.1, where it resolved 5.6.0, inside GHSA-xcx6-jx8p-x3h5. Nothing the extension ships changes, and `vsce` still publishes with a token.

## [0.24.2] - 2026-12-04

### Added

- **`make agent-check`, the local pre-push gate**: it runs every step of `make check` except the test suites, namely the format checks, Clippy, the extension's `tsc` type-check and the locked compile checks for the CLI, the PyO3 bindings and every WASM crate, so a contributor can check a change in minutes; the suites run in CI on the pull request, and `make check` is now `make agent-check` followed by `make test`.

### Changed

- **Bundled MTHDS schema and vendored MTHDS Test Corpus accept the audio pipes**: `plxt`, the editor, `pipelex-tools-py` and `@pipelex/tools-wasm` now accept a `PipeTranscribe`, which turns an `Audio` input into a `Transcript` or a `Text` with its optional `language`, `vocabulary` and `speakers`, and a `PipeSpeechGen`, which speaks its `text` template into an `Audio` with its optional `voice`, `speed` and `output_format`, where they refused both as an unknown pipe type; an unknown `type` now lists them among the valid pipe types. The vendored corpus gains entries for both pipes and for the `TranscriptSegment` native concept, which between them cover the `Audio`, `Transcript` and `TranscriptSegment` native concepts, and every one of them lints clean. Nothing is removed or renamed, so a bundle that linted before still lints. (plxt 0.15.2, pipelex-tools-py 0.8.2, @pipelex/tools-wasm 0.7.2)
- **The editor paints a `voice` or a `language` as a plain string**: on a `PipeSpeechGen`, or in a speech model setting, `voice = "Kore"` was painted as a concept reference, and so was a capitalised language tag such as `language = "FR"` on a `PipeTranscribe`; both keys now join the ones whose values are never concepts. Inside an `inputs` inline table every slot's value is still painted as the concept it names, whatever the slot is called, so `inputs = { text = "Text" }` and `inputs = { language = "Text" }` keep their concept colour, and the semantic tokens now colour the slots under a `[pipe.x.inputs]` table the same way, `language = "Text"` included, where they coloured none. A dotted key such as `notes.concept = "Text"`, in that table or in an `inputs = { … }` block, now colours the slot `notes`, where it coloured the keyword `concept` as a slot.
- **Hover shows a native-concept card for `Audio`, `Transcript` and `TranscriptSegment`**: hovering one of them in an `inputs`, `output` or `refines` value describes it and lists its fields, as for `Image` or `Document`, where it showed nothing. (plxt 0.15.2)
- **The method graph draws `PipeTranscribe` and `PipeSpeechGen`**: the extension moves `@pipelex/mthds-ui` from `0.60.1` to `0.64.0`, whose static builder knows both pipes and the `Audio`, `Transcript` and `TranscriptSegment` natives, so a bundle holding a transcription or a speech step opens as a graph where it showed only the builder's unknown-pipe-type error. The `mthds` range moves from `^0.33.0` to `^0.39.0`, the release `@pipelex/mthds-ui` itself depends on, so the extension carries one copy of it, and the detail panel's "Valid JSON" dot takes the graph palette's success colour through the form kernel's new `--success` token.
- **`plxt` and the extension send usage statistics under schema version 3**: their events carry `schema` 3, the version that counts a run's audio, and are otherwise unchanged, since the audio counts belong to the runtime's `run_completed`, which neither sends. (plxt 0.15.2)

## [0.24.1] - 2026-11-30

### Changed

- **Bundled MTHDS schema follows pipelex v0.123.0, which adds a `PipeDocGen`'s `template_role`**: `plxt`, the editor, `pipelex-tools-py` and `@pipelex/tools-wasm` now accept the optional string `template_role` on a `PipeDocGen`, such as `template_role = "letterhead"`, which names a template role that whoever runs the method binds an office template to for the run, where they flagged it as "Additional properties are not allowed" although pipelex validates and runs it. The editor also paints a capitalised role such as `"Letterhead"` as a plain string rather than a concept. Nothing is removed or renamed, so a bundle that linted before still lints. (plxt 0.15.1, pipelex-tools-py 0.8.1, @pipelex/tools-wasm 0.7.1)

## [0.24.0] - 2026-11-28

### Changed

- **Bumped `@pipelex/mthds-ui` `0.31.0` → `0.60.1`**: a `.mthds` graph now draws a `PipeCondition` outcome or `default_outcome` written as an MTHDS 9.2.0 table (`high = { pipe = "detailed_check", label = "Detailed check" }`), where the old builder skipped a table outcome with a warning and dropped a table default's pipe from the graph, and labels the decision in the method's own words: the simple style's arrows and its panel show each outcome's label in its tone, and the detailed style's condition panel shows the labels too. A step whose pipe states an `activity` is titled by it in the simple style. In the simple style, a click on a step, a decision, a "For each" frame, an input or the result opens a detail panel in plain words. A graph spec the renderer refuses draws an alert in place of the graph rather than blanking the panel. With the library's form kernel at `0.43.0`, a run graph's detail panel draws more values as what they are: a search result as its answer with its sources, a page of an extracted document as its text, tables and pictures, a list of pictures as a gallery that opens a picture viewer, and a `YesNo`, `Rating` or `Choice` verdict as its answer. A run graph's document shows as its link, with no Preview: since mthds-ui `0.55.0` a document is framed only when the host serves it on the page's own origin, and this webview resolves no run file onto its own.
- **A run graph whose failed node carries the error shape written before pipelex v0.90.0 is no longer drawn (Breaking)**: since mthds-ui `0.36.0` a failed node's `error` must be an MTHDS problem document, which pipelex writes from v0.90.0, so `Pipelex: Show Run Graph` on a `graphspec.json` an older pipelex wrote for a failed run, whose `error` is `{ error_type, message, stack }`, shows an alert saying the graph could not be drawn where it used to draw it. A graphspec with no failed node, from any pipelex, still draws. Rerun the method with pipelex v0.90.0 or later to get a graphspec the panel draws.

### Fixed

- **The method graph no longer warns on the input-slot keys MTHDS 9.2.0 adds**: an input slot written with `description`, `choices` or a contract fact such as `minimum`, `unit` or `max_length` drew a warning in the graph's validation widget saying the runtime refuses the bundle, which pipelex has accepted since v0.122.0; the slot now builds silently. `aggregate`, which the runtime refuses on a slot, still draws the warning.

## [0.23.0] - 2026-11-28

### Changed

- **Bundled MTHDS schema follows pipelex v0.122.0, which checks a structure field's `item_type` and `value_type` and accepts the MTHDS 9.2.0 keys (Breaking)**: `plxt`, the editor, `pipelex-tools-py` and `@pipelex/tools-wasm` now accept only `text`, `list`, `dict`, `integer`, `boolean`, `number`, `date`, `datetime`, `time`, `concept` or `Any` as a concept structure field's `item_type` or `value_type`, where they accepted any string, so a bundle that declares another value now fails `plxt lint` and is flagged in the editor. They now accept what MTHDS 9.2.0 adds, which they flagged as unexpected: a field's and an expanded input slot's contract facts (`minimum`, `maximum`, `exclusive_minimum`, `exclusive_maximum`, `min_length`, `max_length`, `pattern`, `format`, `unit`, `aggregate`, `examples`), a concept's `unit`, an input slot's `description` and `choices`, `choices` options written as `{ value, label, description, tone }` tables, a pipe's `activity` and an operator's `output_filename`, and `PipeCondition` outcomes written as `{ pipe, label, description, tone }` tables. The vendored MTHDS Test Corpus is pipelex v0.122.0's, whose structured-output entry names its list items with `item_type = "concept"` and `item_concept_ref`, and which gains the entries for the 9.2.0 keys (plxt 0.15.0, pipelex-tools-py 0.8.0, @pipelex/tools-wasm 0.7.0).

### Fixed

- **The editor no longer paints a one-word value of the MTHDS 9.2.0 keys as a concept**: `unit = "EUR"`, an option's `label` or `value`, a one-word `activity` or `output_filename`, and a `pattern` or `format` written in capitals were coloured as concept references, because the grammar treats a lowercase key with a PascalCase value as a concept unless the key is listed as one that never holds a concept; those keys are now listed.

## [0.22.2] - 2026-11-17

### Changed

- **Bundled MTHDS schema follows pipelex v0.108.0, which reads and fills a worksheet that holds no Excel Table**: `plxt`, the editor, `pipelex-tools-py` and `@pipelex/tools-wasm` now accept a `PipeStructure`'s optional `sheet_range`, with its optional `sheet` and `header_row`, which reads a range of rows into a list of records, and a `PipeDocGen`'s optional `sheet_range`, with its required `list` and optional `sheet` and `header_row`, which fills such a range under `table_fill = "append"` or `"update"`. Until now they flagged `sheet_range` as "Additional properties are not allowed", although pipelex validates and runs it. Nothing is removed or renamed, so a bundle that linted before still lints, and the vendored MTHDS Test Corpus is already pipelex v0.108.0's. (plxt 0.14.2, pipelex-tools-py 0.7.2, @pipelex/tools-wasm 0.6.3)

## [0.22.1] - 2026-11-17

### Changed

- **Bundled MTHDS schema follows pipelex v0.107.0, which reads a workbook's rows and edits a supplied workbook**: `plxt`, the editor, `pipelex-tools-py` and `@pipelex/tools-wasm` now accept a `PipeStructure`'s optional `table` and `row_field`, which read an Excel Table or a CSV file into a list of records, and a `PipeDocGen`'s optional `template_input`, `table_fill` (`replace`, `append` or `update`), `match_on`, `match_row` and `cells` (`fill_empty` or `overwrite`), which return an edited copy of a workbook the run is given; until now they flagged each of them as "Additional properties are not allowed", although pipelex validates and runs them. Nothing is removed or renamed, so a bundle that linted before still lints, and the vendored MTHDS Test Corpus is already pipelex v0.107.0's. (plxt 0.14.1, pipelex-tools-py 0.7.1, @pipelex/tools-wasm 0.6.2)

### Security

- **Extension dependencies past their security advisories**: the extension now bundles `dompurify` 3.4.17 in the method graph and `zod` 4.6.7 in its language server, and its development lock resolves `follow-redirects` 1.16.2 and `qs` 6.17.1, releases that fix the advisories raised against the versions they replace.

## [0.22.0] - 2026-10-25

### Changed

- **The `api` backend validates the saved file's method tree (Breaking)**: on each save the extension sends, through `@pipelex/sdk` 0.50.0, the tree a run of the method would send, every file the MTHDS membership rule keeps under the nearest directory holding a `METHODS.toml`, or else under the saved file's directory, its templates and Python modules included, instead of that directory's `.mthds` files alone, inline when it is small and otherwise by hash, uploading only the files the API lacks. A saved file its own tree keeps out, a tree holding a symbolic link or past the API's limits, and a file that could not be uploaded are reported rather than validated, and a self-hosted Pipelex API server that predates method trees answers a `422` until it is upgraded. The consent prompt now describes this send and is shown once more for a host that granted the earlier one.
- **Validation reads only MTHDS problem items, and the `cli` backend needs `pipelex-agent` 0.90.0 (Breaking)**: both backends read an invalid verdict's faults from its `errors[]` alone and no longer read the `validation_errors[]` those problem items replaced, so a `pipelex-agent` older than 0.90.0, the first release that writes problem items, is reported as too old, and an API server older than `pipelex-api` 0.90.0, the hosted Pipelex API included until it runs that release, answers an invalid method with an API error naming that release instead of diagnostics. Upgrade pipelex, or a self-hosted server, to 0.90.0 or later; the warning the extension shows on first contact with an older self-hosted server names that floor too.
- **Minimum supported Rust version is 1.88 (Breaking)**: building `plxt`, `pipelex-tools-py` or any crate of the workspace from source, a `pip install` from the `pipelex-tools` or `pipelex-tools-py` source distribution included, now needs Rust 1.88 or later instead of 1.74, the version the patched `time` releases require; the prebuilt wheels, `@pipelex/tools-wasm` and the extension are unaffected. (plxt 0.14.0, pipelex-tools-py 0.7.0)
- **Pinned development Python**: `.python-version` names the Python that the Makefile's Python targets build `.venv` on, with `maturin` installed in it, rebuilding one made on another version, and that the CI jobs testing the Python bindings run on, so the Python side no longer follows whichever interpreter is newest on the machine; `PYTHON_VERSION=<version> make test-all` tries another one, and the release jobs keep naming their own.

### Security

- **Dependencies past their security advisories**: `plxt`, `pipelex-tools-py`, `@pipelex/tools-wasm` and the extension's language server are built with `bytes` 1.12.1, `time` 0.3.55, `tokio` 1.38.2, `tracing-subscriber` 0.3.20 and `url` 2.5.4 with `idna` 1.1.0, `plxt` and `pipelex-tools-py` also with `ring` 0.17.14, a build that turns on the `native-tls` feature takes `openssl` 0.10.81 with `openssl-sys` 0.9.117, and the extension bundles `smol-toml` 1.9.1 and `axios` 1.20.0, releases that fix the advisories raised against the versions they replace. (plxt 0.14.0, pipelex-tools-py 0.7.0, @pipelex/tools-wasm 0.6.1)
- **WASM packages build with `@wasm-tool/rollup-plugin-rust` 3**: `@pipelex/tools-wasm`, the extension's language server `@pipelex/lsp`, `@taplo/lib` and `@taplo/cli` are now built with the plugin's version 3, which leaves `tar` 6 and its advisories for `tar` 7.5. Each package still ships one bundle with its Wasm inlined and the same exports, and loading it no longer prints wasm-bindgen's warning about deprecated initialization parameters. (@pipelex/tools-wasm 0.6.1)
- **Schema downloads on `reqwest` 0.12 and rustls 0.23**: `plxt`, its language server `plxt lsp` included, now downloads JSON schemas through `reqwest` 0.12, `hyper` 1 and rustls 0.23 with `rustls-webpki` 0.103.16, past the `rustls-webpki` 0.101 advisories; a `rustls-tls` build still trusts the bundled webpki roots on the ring provider, a `native-tls` build still uses the platform's TLS, and HTTP/2 and the system proxy settings are kept. `pipelex-tools-py` is built on the same `reqwest` and rustls releases, and the extension's bundled language server still downloads through the editor's own `fetch`, now behind `reqwest` 0.12. (plxt 0.14.0, pipelex-tools-py 0.7.0)
- **`pipelex-tools-py` builds on PyO3 0.29**: the `pipelex_tools` module is now built with PyO3 0.29 and `pythonize` 0.29 instead of 0.23, past the advisories raised against PyO3's `PyList` and `PyTuple` iterators, `PyCFunction::new_closure` and `PyString::from_object`. Building it from its source distribution now takes maturin 1.9.4 or later, which pip's isolated build fetches by itself. (pipelex-tools-py 0.7.0)
- **Schema caches on `lru` 0.16**: `plxt`, `pipelex-tools-py`, `@pipelex/tools-wasm` and the extension's language server now keep their in-memory caches of schemas and compiled validators in `lru` 0.16.4 instead of 0.11.1, a release that fixes the advisory reporting that `lru`'s mutable iterator breaks Rust's aliasing rules. The caches keep their sizes and their expiry. (plxt 0.14.0, pipelex-tools-py 0.7.0, @pipelex/tools-wasm 0.6.1)
- **Bundles built with `esbuild` 0.28**: the extension, its language server `@pipelex/lsp`, `@pipelex/tools-wasm`, `@taplo/lib` and `@taplo/cli` are now bundled with `esbuild` 0.28.2 instead of 0.20.2, and the extension's test runner uses it in place of 0.27.7, releases that fix the advisories raised against the versions they replace. Each package ships the same files with the same exports. (@pipelex/tools-wasm 0.6.1)

## [0.21.1] - 2026-10-19

### Added

- **Validation warnings in the Problems panel and the graph widget**: a verdict's advisory `warnings[]` now become warning diagnostics, and rows of the method graph's validation widget, listed after the errors of an invalid verdict and ahead of the static analyzer's warnings on a valid one.
- **A failure to validate shows its next step**: when the Pipelex API or `pipelex-agent` answers a problem document instead of a verdict, such as `pipelex.config.invalid` for a configuration the runtime cannot boot with, the notification and the graph widget show its detail followed by its `next_step`, and the Pipelex output channel logs its code, with its request id when it carries one.

### Changed

- **Validation verdicts are read as MTHDS problem items**: both backends read the faults of an invalid verdict from its `errors[]`, the Pipelex API's `/validate` body or the `method.invalid` problem `pipelex-agent` writes (whose own code and detail stand as the one fault when it lists none the extension can read), and place each item on the file its `location.file` names, at its `location.line` and `location.column` when it gives them and the file's text is still the text that was validated, the column counting code points as pipelex writes it. Each diagnostic carries the item's code, linked to the code's page on mthds.ai or docs.pipelex.com, and the graph widget's row shows its `detail` and its `suggested_fix`. An item naming a pipe that several domains declare, and no file, marks no node of the graph. A validator that still writes the `validation_errors[]` problem items replace, as the hosted Pipelex API does until it runs a pipelex release that writes problems, is read as before: its `error_type` is the diagnostic's code, its `domain_code` places the item in its own domain, and an item whose `message` is empty shows a neutral sentence instead of nothing.
- **`plxt` usage statistics follow schema 2 and name the error (Breaking)**: a failed `format` or `lint` now sends `error_code`, the problem registry's code for what its diagnostics found in a method file, `method.syntax` for one that does not parse and `method.schema_violation` for one that breaks its JSON Schema, and `error_domain` is that code's domain, `method`, instead of `input`. A failure on plain TOML alone, such as a `Cargo.toml` that does not parse, and a `format --check` that found only valid but unformatted files name no error, and the events carry `schema_version` 2. (plxt 0.13.0)

## [0.21.0] - 2026-10-16

### Changed

- **Bundled MTHDS schema holds a PipeFunc's `function_name` to an import path (Breaking)**: `plxt`, the editor, `pipelex-tools-py` and `@pipelex/tools-wasm` now flag a `PipeFunc` whose `function_name` holds no dot or an empty segment, such as a bare `capitalize`, since it names the function by its import path from the root of the method tree: the module's dotted path, then the function's name, such as `funcs.totals.compute_totals` for the function `compute_totals` of `funcs/totals.py`. Write the full import path of a function a bare name used to name. The editor's hover also describes a `PipeDocGen`'s `template_file` as lying inside its bundle and written with forward slashes. (plxt 0.12.0, pipelex-tools-py 0.6.0, @pipelex/tools-wasm 0.6.0)
- **Bundled MTHDS schema and vendored MTHDS Test Corpus follow pipelex v0.87.0**: the vocabulary of the corpus that `plxt` and the `pipelex_tools` library are held to now says a `PipeFunc` names its function by its import path in the method tree when it explains why the corpus has no `PipeFunc` entry, and declares as left out the `pipe_func_function_refused` error, which only a `PipeFunc` step produces, and the advisory `template_check_warning`, which never makes a verdict. No corpus entry changes, and every entry lints under the refreshed schema as it did before, since the schema adds only the `function_name` rule above. (plxt 0.12.0, pipelex-tools-py 0.6.0, @pipelex/tools-wasm 0.6.0)

## [0.20.0] - 2026-10-12

### Added

- **Anonymous usage statistics in `plxt` and the extension**: `plxt` sends one anonymous `command_completed` event per `format`, `lint`, `get` or `config` command (aliases resolved), with its outcome, duration, a bucketed file count and its diagnostics counted by kind, and nothing for `lsp` or `completions`; the extension sends `extension_activated` once a day and `feature_used` counts for the graph preview, validation, run and formatting, under VS Code's telemetry setting. Neither ever sends a method, prompt, input, output, file name, path or pipe name. The first run shows a notice once per machine, shared with every Pipelex tool. Turn them off with `plxt usage-stats disable` or the `Pipelex: Disable Usage Statistics` command, `DO_NOT_TRACK=1`, `PIPELEX_USAGE_STATS=0`, or `[usage_stats] enabled = false` in a project's `.pipelex/pipelex.toml`; `plxt usage-stats status` says whether they are on and why, and `PIPELEX_USAGE_STATS_DEBUG=1` prints each event instead of sending it. The test-only `PIPELEX_USAGE_STATS_ENDPOINT` points the senders at a loopback server only when it is exactly a loopback `http` origin with a port and no path, as pipelex and `mthds` read it; any other value, surrounding whitespace or a trailing slash included, turns statistics off. Events queued under it are only ever posted to that server, never to PostHog. Every process the extension starts, `pipelex-agent` and the language server included, runs with `PIPELEX_USAGE_STATS=0`. (plxt 0.11.0)
- **Graph styles, and the `pipelex.graph.style` setting**: the method graph's toolbar has a style menu offering `detailed`, the drawing graphs have always had, and `simple`, a flowchart in plain words in which each step is titled by its pipe's description, only the method's inputs and final output are drawn as data, a condition reads as a decision and a batch as "for each". A pick redraws the open graph in place and is saved to the new `pipelex.graph.style` setting (default `detailed`), so the next graph opens in the same style; clicking a step still opens its detail panel and jumps to its declaration.

### Changed

- **Bundled MTHDS schema holds stored names to the plain input-name form (Breaking)**: `plxt`, the editor, `pipelex-tools-py` and `@pipelex/tools-wasm` now refuse a `result` or `batch_as` on a PipeSequence step or a PipeParallel branch, and an `input_item_name` on a PipeBatch, that is not a plain input name (a lowercase letter followed by lowercase letters, digits and underscores), so a capitalised name such as `ShoppingList` or a dotted one such as `round.parcel` is now flagged, as the reserved `_bound_` prefix already was, and the vendored MTHDS Test Corpus gains the entries that test the rule. (plxt 0.11.0, pipelex-tools-py 0.5.0, @pipelex/tools-wasm 0.5.0)
- **Bundled MTHDS schema follows the reworked PipeJudge (Breaking)**: `plxt`, the editor, `pipelex-tools-py` and `@pipelex/tools-wasm` now require a PipeJudge's `prompt`, the template presenting the evidence the judge reads, which is no longer a synonym of `question`, alongside either one `question` or a `questions` table asking several named questions over that evidence, each with its own `criteria`, `options`, `levels` or `threshold`, none of which the pipe then carries at its top level. Every PipeJudge that validated before is now refused, since the old schema took exactly one of `question` and `prompt`: give it a `prompt` presenting what the judge reads and a `question` asking what it decides. A `criteria` table must now state both its `yes` and its `no` side, and `levels` also accepts `{ label, description }` tables, every level then carrying a `label`. (plxt 0.11.0, pipelex-tools-py 0.5.0, @pipelex/tools-wasm 0.5.0)
- **Bundled MTHDS schema and vendored MTHDS Test Corpus follow pipelex v0.82.0**: the corpus vocabulary now points readers at the public corpus page alone, and it declares the `llm_setting_refused_by_model` error as one the corpus leaves out, since which settings a model takes depends on each consumer's model deck. The corpus gains the stored-name refusals above, `operator_judge_message_triage`, a judge asking several questions of one message whose verdicts fill a triage, and `operator_judge_roof_condition`, a rating against labelled levels, and its existing judge entries now carry the `prompt` the reworked PipeJudge requires. (plxt 0.11.0, pipelex-tools-py 0.5.0, @pipelex/tools-wasm 0.5.0)
- **Bumped `@pipelex/mthds-ui` `0.26.0` → `0.31.0`**: a `.mthds` graph now draws a sequence's binding steps as nodes of their own, renders `PipeJudge` and `PipeDocGen` as cards badged `Judge` and `DocGen`, wires a condition's output to every step that reads it rather than to the default route's step alone, and skips a dotted input name with a warning, as the runtime refuses it. In a run graph, clicking a second invocation of a pipe opens that invocation's detail panel instead of the first one's, and the detail panel's form kernel moves to `0.14.1`; in every graph, redrawing for another style keeps what the reader folded, and a press on the canvas closes the validation dropdown. In the `simple` style, a step title too long for its box is set smaller, at 13 and then 12 pixels over more lines, so most descriptions read whole, and only one too long even then is cut with an ellipsis, its full text in a tooltip and the detail panel. The library now takes a graph and its run artifacts as one `graph` prop, which the webview passes, so the data tab of `Pipelex: Show Run Graph` keeps showing values.

### Fixed

- **The hover and the highlighting read a model reference by the runtime's grammar**: hovering a pipe's `model` reads `preset:`, `alias:`, `waterfall:` and `handle:` like their sigils, ignores surrounding whitespace, shows no hover on a blank value, and says so when a prefix is followed by no name, and the highlighting marks a namespace as it marks a sigil, where both read `#` as a handle sigil the runtime does not have and the hover ignored the namespaces. `#gpt` is now the handle it names, and `handle:@named` the handle `@named`. (plxt 0.11.0)
- **Spacing of the detail panel's controls**: the Download button, the Result/JSON switch and every other control the graph's detail panel draws from the form kernel rendered with no padding or margin, their text against their borders, because the webview's own stylesheet reset both on every element and, being unlayered, outranked the kernel's layered spacing; the reset is gone, and the kernel's own preflight does that job beneath its controls. The library bump revealed it; the bug dates from the earlier move to `@pipelex/mthds-ui` `0.26.0`.

## [0.19.1] - 2026-10-06

### Changed

- **Vendored MTHDS Test Corpus follows pipelex v0.76.0**: the corpus that `plxt` and the `pipelex_tools` library are held to gains entries for the `markdown` filter of an HTML template, a sequence whose steps read one input as Markdown and then as Text, a sequence step storing a list that the next step reads as a single item, and a step calling a pipe from a package no runtime can resolve, and its vocabulary gains the `feature.markdown_filter` and `error.unresolved_package_dependency` tags. Every new entry lints clean against the bundled MTHDS schema, which already matches pipelex v0.76.0 and does not change.

## [0.19.0] - 2026-10-06

### Added

- **Binding steps are coloured**: the semantic-token provider colours the `from` path of a binding step in a PipeSequence's `steps` as a data variable, as it already does `result` and `batch_over`, and leaves a `from` anywhere else, such as an input slot's hints, uncoloured; a dotted path's field names may now carry capitals.

### Changed

- **Bundled MTHDS schema follows the binding step (Breaking)**: `plxt`, the language server, `pipelex-tools-py` and `@pipelex/tools-wasm` now accept a binding step `{ from = "invoice.total", result = "total_amount" }` in a PipeSequence's `steps` and a dotted `batch_over` such as `"catalog.pages"` on a sequence step, and reject a binding step in a PipeParallel's `branches`, a step that mixes `from` with `pipe` or with a pipe step's fields, a dotted input name, and any name under the reserved `_bound_` prefix; the schema also gains the `PipeDocGen` and `PipeJudge` pipe types. The schema copy and the vendored MTHDS Test Corpus that holds `plxt` to it are both taken from pipelex v0.75.0. (plxt 0.10.0, pipelex-tools-py 0.4.0, @pipelex/tools-wasm 0.4.0)

### Fixed

- **Additional-property errors point at the offending entry**: an "Additional properties are not allowed" diagnostic inside a pipe, such as an undeclared field, a dotted input name or a `from` in a parallel branch, now lands on the entry it names. The editor used to show every such error on the first line of the file, and `plxt lint` reported a nested one at line 1, column 1. (plxt 0.10.0, pipelex-tools-py 0.4.0, @pipelex/tools-wasm 0.4.0)

## [0.18.2] - 2026-10-02

### Changed

- **Pinned Rust toolchain**: `rust-toolchain.toml` pins the Rust release that a local `make check`, the CI gates and the release builds all use, so a new stable Rust no longer fails the gate on unchanged code; a weekly canary runs `make check` on the latest stable instead, and the pin moves in a pull request of its own.

### Fixed

- **Upstream `taplo-common`/`lsp-async-stub` clippy warnings**: Fixed Rust 1.99 clippy lints (`double_must_use` on functions returning an iterator or a boxed future, `assert_is_empty` in a test) that broke the `make check` gate under CI's unpinned stable Rust. `async-trait` moves to 0.1.92, which no longer marks the futures it generates `#[must_use]`; the two `#[async_recursion]` functions allow the lint, since that macro still adds the attribute; and the two iterator-returning functions keep `#[must_use]` with a reason, which Rust 1.97's `must_use_candidate` also requires.

## [0.18.1] - 2026-09-27

### Added

- **API errors log the server's request id**: when the Pipelex API refuses a validation request or answers with an error, the line in the Pipelex output channel now ends with `(request <id>)` whenever the server sent one, the id that finds the server's log lines for that request.

### Changed

- **Bumped `@pipelex/sdk` `0.17.0` → `0.26.0`**: the `api` validation backend reads verdicts, error fields and the version handshake as before. Its requests from the desktop extension now carry a `User-Agent` naming the SDK and the Node runtime (`pipelex-sdk-js/0.26.0 node/…`).

### Fixed

- **An abandoned API validation no longer keeps its request open**: a save superseded by a newer one, or one that ran past `pipelex.validation.timeout`, stopped waiting for its answer but left the HTTP request running under the SDK's twenty-minute default, still uploading the bundle. The request is now cancelled together with the save.

## [0.18.0] - 2026-09-27

### Changed

- **The method graph says "Not validated" when nothing validated the method**: with `pipelex.validation.enabled` off, the graph's validation widget now reads "Not validated" and lists what the static graph builder found, where it used to be hidden and those findings were shown nowhere. Declining to send the files to the API, and a save whose validation is skipped because another extension reports errors, now land in the same state instead of the `error` warning triangle, which is kept for a validator that was asked and failed.
- **Bumped `@pipelex/mthds-ui` `0.24.0` → `0.26.0`**: a stuff declared `Document[]` or `Document[5]` now shows that marker on its graph node, on the pipe card's and the detail panel's pills, and in the detail panel's header — straight away in a `.mthds` graph, and in a run graph when the `pipelex` that wrote it is v0.67.0 or later, as `[]` whatever the count. With the library's form kernel at `0.11.0`, the detail panel's result table shows five columns and moves the rest into the row's detail, an image inside a prose value renders as a link, and an `image/svg+xml` data URL is named rather than painted; the webview now imports the kernel's stylesheet and maps its theme tokens itself, so the panel's controls stay styled and follow the graph's light/dark toggle. Which `.mthds` file of a method leads the graph is now decided by the library's shared rule rather than a private copy of it.

### Fixed

- **Release publishing no longer times out waiting for CI**: `releases.yaml` looked for the `Test on Rust stable` check on the first page of the tagged commit's check runs, and a release commit carries more checks than one page holds, so the wait could time out on a green commit — which is how `@pipelex/tools-wasm` 0.3.0 missed its first publish attempt in 0.17.0. The wait now asks for the check by name and takes the newest copy, and a failed API call polls again instead of ending the step.

## [0.17.0] - 2026-09-23

### Added

- **MTHDS Test Corpus integration**: Vendored the canonical MTHDS Test Corpus (`test-data/mthds-corpus/`) and added the `corpus.rs` suite, which holds every entry to the layer the corpus declares for it (valid entries lint clean, entries carrying a schema fault are rejected); `parity.rs` now also runs over the corpus, so the in-process library stays in parity with the shipped `plxt` binary on it.

### Changed

- **Default validation backend is now `api` (Breaking)**: Validation defaults to the hosted Pipelex API (`https://api.pipelex.com`) instead of a local `pipelex-agent` install, so an API key from app.pipelex.com, stored with `Pipelex: Set Hosted API Key` or set in `PIPELEX_API_KEY`, is the only setup step. With no key, a save sends nothing and shows a toast with **Set API Key** and **Get an API Key** buttons; the one-time consent prompt before `.mthds` files leave the machine is reworded for users who never chose the API, and a decline now lasts until the window reloads instead of returning on every save. Set `pipelex.backend` to `cli` to keep validating locally.
- **Bundled MTHDS JSON Schema (Breaking)**: The bundled schema moves to `pipelex` v0.55.0, so linting accepts the expanded input-slot form and `hints` tables, and rejects `LLMSetting.prompting_target`, which the language dropped. (plxt 0.9.0, pipelex-tools-py 0.3.0, @pipelex/tools-wasm 0.3.0)
- **Webview CSS bundling**: The method graph webview now bundles its CSS with `esbuild` and ships minified, halving the bundle size (~5.3MB → ~2.1MB), resolving `@import` statements natively, and removing the fragile manual CSS copy steps in `scripts/build.mjs`.
- **Dependency updates**: Bumped `@pipelex/mthds-ui` `0.17.0` → `0.24.0` and `@pipelex/sdk` `0.1.5` → `0.17.0`.
- **Extension packaging**: `make vsix` now uses the local `@vscode/vsce` devDependency (`yarn vsce package`) instead of a global binary for consistent packaging across environments.

### Fixed

- **GraphSpec data node values**: `Pipelex: Show GraphSpec JSON` now renders data node payloads by reading `pipe_io_contracts.json`, `output_form.json`, and optionally `input_form.json` from the graphspec's directory, and a shadcn semantic token map in `shell.css` (scoped to `.react-flow-container`) keeps the panel's form controls painted and following the graph's light/dark toggle.
- **Expanded input-slot form support**: The editor now understands the MTHDS expanded input-slot form (e.g. `notes = { concept = "Text", hints = { intent = "prose" } }`). Go-to-definition and hover resolve the `concept` string while ignoring presentation hints, and the semantic token scanner was rewritten to track brace depth so slot names highlight correctly across multi-line tables and trailing comments. (plxt 0.9.0)

### Removed

- **StuffViewer & external URL handling**: Removed the `StuffViewer` CSS and the `openExternally` message handling between the graph webview and the extension, following the component's removal in the `@pipelex/mthds-ui` v0.20.0 upstream bump.

## [0.16.1] - 2026-08-14

### Fixed

- **Release tags are pushed one at a time, so releases actually trigger.** `auto_tag` ended with a single `git push --tags`, and GitHub creates no ref event at all when more than three tags move in one push — while `releases.yaml` is triggered exclusively by `push: tags:`. The batched push therefore published nothing, and the job still reported success. v0.16.0 is where that landed: it was the first release to carry a fourth tag (`pipelex-tools-wasm`, added in v0.16.0 itself), all four tags were created on the merge commit, zero Releases runs fired, and **every artifact stayed on its previous version**. Earlier releases bumped at most three components, so the ceiling was never reached. The tags are now collected and pushed individually, which keeps every push at a single tag however many components this repo grows to ship. The v0.16.0 tags were recovered by hand; `docs/dev/release-publishing.md` records both the constraint and the recovery procedure.

### Changed

- **Bumped `@pipelex/mthds-ui` to 0.17.0.** That release is chiefly about run-graph usage and cost attribution — a per-node cost line and a `Model` row naming the model that actually served each call — which this extension's static-first flow does not exercise: it builds its GraphSpec from the bundle text, so there is no `usage` to render. What does reach us is the boundary hardening that came with it: `validateGraphSpec` now normalizes an absent `usage.by_model` to `[]` (so specs generated before per-model attribution still load) while rejecting a malformed one, which tightens the `Pipelex: Show GraphSpec JSON` path where the spec is user-supplied rather than built here. The bundled MTHDS JSON Schema on the mthds-ui side also moved to pipelex v0.43.1, though the authoring surface the static builder parses is byte-identical to 0.41.0.

## [0.16.0] - 2026-08-13

### Added

- **API capability detection.** The API backend now reads the `extensions` tokens a server advertises in its `GET /v1/version` handshake — the MTHDS Protocol's own feature-detection hint — and treats an advertised token as positive proof that the server has the behavior, ahead of any version arithmetic. A server asserting what it can do beats the extension inferring it from a release number, and this is the mechanism the gate keys on as the hosted plane grows a capability vocabulary.

### Changed

- **The API version gate is now a capability gate** (`ApiVersionGate` → `ApiCapabilityGate`). It asks "does this server do X?" rather than "how new is this server?". A requirement is satisfied by an advertised `extensions` token first, falling back to version floors keyed on `(implementation, version)` — `pipelex-api`, `pipelex-hosted`, `pipelex` — only where one is declared for that implementation. Anything the gate does not understand passes: an unrecognized implementation, an implementation with no floor of its own, and a non-clean release (prerelease, dev tag, git pin) are all treated as capable. The real guarantee is downstream, where an `is_valid: false` verdict arriving without `validation_errors[]` is already rejected with its own remedy, so a missed warning still fails safe while a false alarm sends someone chasing a deployment problem that does not exist. Every verdict is logged to the output channel with the reason that produced it. See `docs/features/validation-backends.md`.

- **Updated the bundled MTHDS JSON Schema to pipelex v0.41.0.** The schema is generated from the pipelex blueprint models and gitignored there, so drift never shows up in a PR — this copy had fallen behind. Concept structure field types gain `datetime` and `time`: a `.mthds` declaring either was **valid at runtime but rejected by this copy**, which is the user-visible half of the drift. The schema is `include_str!`-embedded into `plxt`, the VS Code LSP and `pipelex-tools-py`, so editor validation and the CLI both stop flagging those types once rebuilt. Copied from the released `pipelex` v0.41.0 tree rather than fetched via `make update-schema`, because the release chain it pulls from (S3 `mthds_schema_latest.json` → `mthds.ai`) is still serving **v0.27.0** — the refresh target would have pulled a schema fourteen releases older than what was already committed here. Republishing that object is a separate manual, outward-facing step and is not done here. (plxt 0.8.0, pipelex-tools-py 0.2.0, @pipelex/tools-wasm 0.2.0)

- **Bumped `@pipelex/mthds-ui` to 0.16.0**, which delivers the two graph-rendering fixes below.

- **`@pipelex/tools-wasm` is now published by CI.** It was the one artifact in this repo released by hand, from a laptop, with a script that bumped its own version — so it had no tag, no changelog annotation, and nothing tying the published bundle to a commit. It now follows the same path as everything else: `/release` bumps `js/tools-wasm/package.json`, the `auto_tag` job tags `pipelex-tools-wasm/v{version}` on push to `main`, and `releases.yaml` builds the release bundle, runs its test suite against that bundle, and publishes to npm — via OIDC trusted publishing with `--provenance`, the same credential-free model as the PyPI publishes and the `mthds-ui` / `mthds-js` / `pipelex-sdk-js` repos, so no new secret is introduced. This matters beyond tidiness: the package embeds the same MTHDS schema as `plxt` and `pipelex-tools-py`, and being outside the release flow is why it sat on a schema fourteen releases stale. `publish-tools-wasm.sh` survives as a CI-down escape hatch and no longer bumps by default. (@pipelex/tools-wasm 0.2.0)

- **The CLI backend's expected parser error type is now `MthdsParserError`.** pipelex 0.41.0 moved the MTHDS parser out of `core/` and renamed `PipelexInterpreter` to `MthdsParser`, renaming its error class with it — and the class name *is* the `error_type` value on the wire. Nothing branches on that string today (it is passed through verbatim as the diagnostic code), so this is a wire-expectation alignment with no behavior change; it is recorded here so the next reader does not have to rediscover which name is current.

### Fixed

- **`Time` is now a known native concept in the LSP.** `native.Time` has been part of the MTHDS pinned native set since it was added to the standard, but the LSP's hand-written `NATIVE_CONCEPTS` registry never learned it: hovering a `Time` reference showed nothing at all. It now hovers like every other native, with its description and its `time` field. The registry is still hand-maintained here — a machine-readable `native_concepts.json` will replace it (and make the descriptions the standard's verbatim wording), so this patch stays minimal. (plxt 0.8.0)

- **Signature pipes no longer punch a hole in the method graph.** A pipe declared as a signature — no `type` key, which is the only spelling pipelex 0.41.0 accepts — was dropped by the static builder as an unknown pipe type, and the step invoking it then vanished from the graph entirely, edges included. It now renders, so the half-written methods the static graph exists to show are whole again. The retired `type = "PipeSignature"` spelling still renders too, and now surfaces a warning in the validation widget telling the author to drop the key.

- **`YesNo`, `Date`, and `Time` resolve as natives in the graph.** Typing an input or output as one of those three had it resolved as an ordinary concept of the authoring domain: the detail panel showed a blank description and the wrong domain, and `refines = "YesNo"` pointed at a concept that does not exist. All three now resolve into the `native` domain, bare or qualified, with or without a multiplicity suffix. The dry-run concept panel also stops hiding optional structure fields — which had made it misreport `native.Date` as date-only.

- **The API backend no longer reports a current server as too old.** Validating against the hosted API raised *"is 0.3.1, but the extension expects ≥ 0.4.0 … Upgrade the pipelex-api server"* on a fully up-to-date deployment. The gate compared `implementation_version` from `GET /v1/version` against a floor taken from the open-source `pipelex-api` release line — but several implementations answer that endpoint, each on its own line, and the hosted plane answers with the platform front door's version (`implementation: "pipelex-hosted"`), which proxies `/validate` to a runner whose version it never reports. Comparing the two was a category error. Floors are now keyed on `(implementation, version)`: a floor applies only to the implementation it was written for, and an unrecognized implementation, an implementation with no floor of its own, or a non-clean release all pass. The hosted plane deliberately carries no floor at all, since no number it reports describes the runner that would serve the capability.

- **Managed API hosts are recognized in every environment.** The hosted-host check matched only `api.pipelex.com`, so `api-dev` and `api-staging` fell through to the self-hosted branch and told the user to upgrade a server they do not operate. All managed hosts are matched now, by exact host (a suffix test would accept lookalike domains, and these messages point at account actions).

## [0.15.0] - 2026-07-21

### Added
 - **Static-first method graph**: The Method Graph panel now renders instantly. The graph is built **statically in the extension** from the bundle's `.mthds` files via `@pipelex/mthds-ui`'s new static-graph module — no `pipelex-agent` round-trip to wait for, and it works even when the method is invalid or pipelex isn't installed at all. Validation still runs, but in the background: the panel runs the configured validation backend (the `pipelex-agent` CLI, or the Pipelex API when `pipelex.backend` is `api`) for the verdict only, after the graph is already on screen — the graph itself no longer comes from the backend.
 - **Validation widget in the graph toolbar**: A new status widget (first toolbar section, from `@pipelex/mthds-ui`) tracks the validation lifecycle live — spinner while validating, green check when valid, red cross with an issue-count badge when invalid, and a warning triangle when no verdict could be produced (CLI missing or too old, timeout, API auth failure). Clicking it opens an in-graph dropdown listing the issues — message, `pipe.…`/`concept.…` locator chip, owning-file name, and the runtime's **suggested fix** when the fix planner derived one — and clicking an issue row jumps to its source location, cross-file. Static-analysis diagnostics surface in the same dropdown: all of them while validating, only warnings once the validator says valid, and appended after the failure description when validation couldn't run.
 - **Validation issues decorate the graph nodes**: Issues that target a pipe now also mark the pipe's nodes in the graph itself (via `@pipelex/mthds-ui` 0.15.0) — a severity ring plus a corner count badge on every invocation, tooltip listing the messages and suggested fixes, worst severity winning per node. The extension fills the target from the validator error's `domain_code` + `pipe_code`; static diagnostics carry their own targets. Folding rolls decorations up so a folded controller never hides an error. Clicking a badge opens the widget dropdown, and clicking a dropdown row now pans/flashes the target node in addition to the source jump. Issues without a target (bundle-level parse errors, concept-only errors) stay panel-only.

### Changed
 - **Validation targeting is domain-qualified end to end**: Node decorations, static-issue jump targets, and cross-file declaration scans now identify pipes by full pipe ref (`domain_code.pipe_code`, the pipelex runtime's identity) instead of bare pipe code. In a bundle where two domains declare the same pipe code, an issue decorates only the right domain's nodes and click-to-navigate opens the right file. A validator error arriving with only a bare `pipe_code` is qualified through the static graph's pipe registry when exactly one domain declares that code; ambiguous codes stay panel-only rather than decorating (or navigating) by guess. Issue chips qualify cross-domain errors as `pipe.<domain>.<code>` while same-domain errors keep the clean `pipe.<code>` form. (Requires `@pipelex/mthds-ui` 0.15.0.)
 - **The invalid-bundle error page is gone**: An invalid method no longer replaces the graph with a clickable error list — the (static) graph stays on screen and the errors move into the validation widget's dropdown, with the same click-to-navigate behavior. Backend failures (CLI not found, API errors) likewise no longer blank the panel: the graph stays and the widget flips to its error state (actionable failures still raise a toast, e.g. with the Set API Key button).
 - **Saves update the graph immediately**: On save, the panel rebuilds the static graph right away (viewport preserved) and flips the widget to "validating"; the on-save validator's single analyze call then updates the widget with the verdict.
 - **`pipelex.validation.enabled: false` now disables validation everywhere**: Since the graph no longer needs the backend, disabling validation stops the graph panel's verdict run too — no CLI subprocess, no API upload, no failure toasts on a machine without pipelex — and the panel renders static-only with the widget hidden. (Previously the panel still ran the backend on open and save even with validation disabled.) Like the other graph settings, the toggle applies per open/save: a verdict run already in flight at the moment you disable isn't torn down, and the next save or open renders without it.

### Fixed
 - **Unknown pipe `type` reported as the discriminator mistake**: linting a pipe whose `type` names no known pipe type now yields `"X" is not one of [...]` — listing the valid pipe types and located at the offending `type` key — instead of the misleading `Additional properties are not allowed ('type', ... were unexpected)` fallout from the generic `oneOf` branch-ranking (a selection regression introduced when the typeless-signature schema branch was added). Upstream edit: implemented in `taplo-common`'s MTHDS per-pipe validation (`crates/taplo-common/src/schema/mod.rs`), so every consumer of the engine — `plxt`, `pipelex-tools-py`, `@pipelex/tools-wasm`, the LSP — moves together. (plxt 0.7.3, pipelex-tools-py 0.1.4)
 - **Skipped-save verdict no longer lost**: Saving a file whose syntax errors another tool already reported (the everyday broken-TOML state) flips the widget to its error state with the skip reason, instead of the panel's own "validating" flip clobbering the skip verdict and leaving the widget spinning forever.
 - **Stale verdicts can't overwrite newer saves**: A verdict whose async issue-resolution outlives its save is now dropped (it participates in the panel's render sequence), instead of posting its outdated issue list over the newer save's validating state.
 - **A static-builder crash no longer wedges the panel**: A builder throw on hostile-but-valid TOML (e.g. a `domain` named `constructor`) now falls back to a Graph Error view with Retry instead of an unhandled rejection and a stuck panel. Validator-supplied issue text is also coerced to strings at the webview boundary so a malformed backend response can't blank the graph.
 - **In-flight analyzes are cancelled when nobody will read them**: Closing the panel or switching it to a Run Graph (graphspec JSON) view now aborts the panel's in-flight validation run instead of letting it run to completion for a dropped result — the CLI subprocess is terminated; an API request stops being awaited and its result is discarded (the HTTP request itself is not cancellable mid-flight, so an upload already sent may still complete server-side). The panel's webview message listener is also disposed with its panel instead of accumulating across open/close cycles.
 - **Auth guidance is plain text end to end**: The deleted full-page auth error view was the last place pre-escaped HTML flowed into the graph panel; that trusted-HTML channel is now gone entirely, and auth guidance lives in the plain-text widget lead and the toast's one-click remedies — shrinking the webview's injection surface.

## [0.14.0] - 2026-07-13

### Added
 - **`@pipelex/tools-wasm` npm package**: A lean, fully offline WASM binding exposing `lintMthds`/`formatMthds` to Node consumers — no HTTP, filesystem, or config discovery, and small enough to vendor inside a plugin hook bundle, unlike `@pipelex/lsp` which carries the whole language server. Emits the same `Diagnostic` wire shape as `pipelex-tools-py` and the Pipelex API's `/v1/lint`/`/v1/format`, with the same snake_case format-option keys as `plxt fmt -o key=value`. Built from a new `crates/pipelex-tools-wasm` crate, packaged in `js/tools-wasm`, wired into `make test`/`make check`, and published manually via `publish-tools-wasm.sh`. (@pipelex/tools-wasm 0.1.0)
 - **Shared lint/format engine**: Hoisted the MTHDS lint/format implementation out of `pipelex-py` into a new `pipelex_common::tools` module, giving `pipelex-tools-py` and `@pipelex/tools-wasm` a single shared engine (parity guarded by the parity corpus and wheel smoke tests). `plxt` itself is unaffected — it still delegates `fmt`/`lint`/`get` to `taplo-cli` unchanged. (pipelex-tools-py 0.1.3)
 - **Documentation**: Added `docs/dev/mthds-engine-bindings.md` describing the multi-binding engine architecture (plxt CLI / `pipelex-tools-py` / `@pipelex/lsp` / `@pipelex/tools-wasm` — one impl, several bindings, parity by construction), and rewrote the `@pipelex/lsp` README, which still carried upstream `@taplo/cli` boilerplate, to describe the actual package and clarify when to use it versus `@pipelex/tools-wasm`. (@pipelex/lsp 0.2.0)

### Changed
 - **Typeless pipe declarations**: A pipe declared without an explicit `type` field is now treated as an implicit `PipeSignature`, matching the schema's typeless authoring support. Fixes Go to Definition and the extension's cross-file bundle resolution to still prefer a concrete implementation when one exists, and still find the declaration when none does. (plxt 0.7.2)
 - **MTHDS schema updated to `v0.38.0`**: Refreshed the bundled offline schema for typeless `PipeSignature` authoring, `PipeParallel`'s always-combined declared `output`, first-class optional presence markers, and new `ImageSize`/`SizeTier` definitions. This local copy is intentionally ahead of hosted `mthds.ai` until the docs site is redeployed with the new schema. (plxt 0.7.2, pipelex-tools-py 0.1.3)
 - **Native concept hovers**: The LSP's native concept registry now matches the current language surface — adds `YesNo`, `Date`, `SearchResult`, and `Composite`, and drops the removed `ImgGenPrompt`.
 - **`pipelex-tools-py` exports narrowed**: `__all__` now advertises only the runtime functions (`format_mthds`, `lint_mthds`). **Breaking:** `Diagnostic`, `Range`, `FormatResult`, and `LintResult` leave `__all__` — they're type-checking-only `TypedDict`s and must be imported under `if TYPE_CHECKING:`. No runtime consumer is affected; they were never importable at runtime. (pipelex-tools-py 0.1.3)

### Fixed
 - **Upstream `taplo`/`taplo-lsp` clippy warnings**: Fixed Rust 1.97 clippy lints (redundant references, manual `Option::filter` patterns, `match`-to-`?` conversions) that broke the `make check` gate under CI's unpinned stable Rust. (plxt 0.7.2, pipelex-tools-py 0.1.3)
 - **Upstream `taplo-common` no-TLS compilation**: `get_certs`'s non-TLS fallback took `OsString` by value while the shared call site passes a reference, breaking any reqwest-without-TLS build. Now takes `&OsString` like the TLS variant. (plxt 0.7.2, pipelex-tools-py 0.1.3)
 - **CI**: `test-all.yml` now installs the `wasm32-unknown-unknown` target, which `make test` needs to build the `@pipelex/tools-wasm` bundle.

## [0.13.0] - 2026-06-30

### Changed
 - **API validation backend moved to `@pipelex/sdk`'s `PipelexApiClient`** (from `mthds`'s `MthdsApiClient`). The Pipelex-API `/v1/validate` narrowing now lives in `@pipelex/sdk` — the `mthds` package exposes only the standard's neutral verdict — so the extension takes its typed validation client and `PipelexValidationResult` from the SDK and drops the direct `mthds` dependency (it arrives transitively via the SDK). **Breaking:** the hosted-API token's environment-variable fallback is now `PIPELEX_API_KEY` (was `MTHDS_API_KEY`) — set a key with the "Pipelex: Set Hosted API Key" command or the `PIPELEX_API_KEY` env var.

### Fixed
 - **`PipeStructure` nodes no longer blank the method graph:** Bumped `@pipelex/mthds-ui` to 0.11.0. A method containing a `PipeStructure` operator (an LLM-backed pipe that turns `Text` into a structured concept) now renders as an ordinary operator card instead of throwing a validation error and collapsing the entire graph to a "Failed to render method graph" screen. The detail panel surfaces its structuring config (model — including an inline `llm_choice` setting — text variable, output multiplicity, and rendered prompt), and any operator or controller node whose blueprint can't be resolved now falls back to the generic execution-data dump rather than hiding its runtime values.

## [0.12.0] - 2026-06-29

### Added
 - **Configurable method graph toolbar position:** New `pipelex.graph.toolbarPosition` setting anchors the in-graph floating toolbar (direction toggle, fold/expand, zoom, theme) to any of the eight `@pipelex/mthds-ui` `GraphViewer` anchors (`top-left` … `center-right`). Defaults to `top-right`; corner and top/bottom-center anchors render a horizontal bar while the two edge-center anchors render a vertical bar. Changing the setting **updates an already-open graph live** — the toolbar moves immediately without re-running analysis or resetting the viewport.

### Fixed
 - **Graph render settings scope:** Corrected `pipelex.graph.toolbarPosition`, `pipelex.graph.edgeType`, and `pipelex.graph.theme` from `resource` to `window` scope. These are resolved by `resolveGraphConfig` *without* a resource URI (they blend with the machine-level `~/.pipelex/pipelex.toml`), so a `resource` scope advertised a per-workspace-folder override that the reader silently ignored. `window` scope matches the unscoped read — they stay settable at the user and workspace level. The per-resource graph settings (`graph.direction`/`showControllers`/`foldMode`, read *with* the URI) are unaffected.

## [0.11.0] - 2026-06-24

### Added
 - **Python library bindings (`pipelex-tools-py`)**: New, independently versioned PyPI package exposing MTHDS linting and formatting as in-process Python functions (`format_mthds`, `lint_mthds`). Built with PyO3 over the existing `taplo`/`taplo-common` engine, it returns structured diagnostics for malformed content instead of raising content errors, validates against the embedded official MTHDS schema fully offline, and ships PEP 561 type stubs (`pipelex_tools.pyi`, `py.typed`) for static typing and editor autocomplete. (pipelex-tools-py 0.1.0)
 - **Cross-file pipe navigation**: Clicking a pipe node in the VS Code extension's method graph now opens that pipe's declaration even when it lives in a sibling `.mthds` file, using the runtime registry's `source` hint when valid and falling back to declaration scanning otherwise. Resolution preserves domain identity when multiple domains reuse the same pipe code.
 - **Parity test suite**: Added `crates/pipelex-cli/tests/parity.rs` to assert the Python library's output is byte-for-byte identical to the `plxt` CLI, preventing drift between the two interfaces.
 - **Dedicated CI workflows**: `.github/workflows/check.yml` runs the core PR quality gate (`make check` for formatting, clippy, tests, and WASM compilation), and `.github/workflows/test-all.yml` runs `make test-all`, including the Python wheel build and import smoke tests.
 - **Python library release automation**: Added automated tagging, building, testing, and PyPI publishing of the `pipelex-tools-py` wheel across Ubuntu, Windows, and macOS in `releases.yaml` and `ci.yaml`. (pipelex-tools-py 0.1.0)
 - **Documentation**: Added `docs/dev/pipelex-tools-python-bindings.md` (bindings architecture and API), `docs/dev/ci-and-branch-protection.md` (new CI workflow structure), and `docs/features/graph-pipe-navigation.md` (cross-file navigation resolution logic).

### Changed
 - **Granular test targets**: Split the monolithic `make test` recipe into per-package targets (e.g., `test-taplo`, `test-pipelex-cli`, `test-pipelex-py`, `test-ext`). `make test` now aggregates the fast native/extension targets, while the new `make test-all` also runs the heavier Python library smoke tests.
 - **CI pipeline refactoring**: Delegated PR quality gates entirely to the new `check.yml` and `test-all.yml` workflows, removing the monolithic `fmt-lint`, `test`, and `check_wasm32` jobs from `ci.yaml` so CI runs the exact same `make` targets developers run locally.
 - **Release automation**: Updated the release workflows to handle the new dual-package architecture, independently identifying, versioning, and annotating changes for both the `pipelex-tools` CLI and the `pipelex-tools-py` library.
 - **VS Code extension resolver**: Refactored `crossFileDiagnostics.ts` to delegate to a new shared `bundleResolution.ts` module, so validation-error placement and graph pipe-node navigation use the same source-of-truth logic for resolving declaring files.

### Fixed
 - **PyPI project description for `pipelex-tools-py`**: Added library-specific long-description metadata and bumped the package to 0.1.1 so PyPI can display the corrected project page on the next publish. The already-uploaded 0.1.0 files cannot be replaced in-place.
 - **Graph panel navigation**: Clicking a pipe node defined in a sibling file no longer silently fails; the owner file is now correctly resolved across the bundle directory.
 - **Lost final stderr log line on exit**: The CLIs (`plxt`, `taplo`) now flush each stderr log line synchronously to the file descriptor. Previously the error logged immediately before `std::process::exit()` (e.g. `operation failed`) could be dropped, because tokio's buffered/async stderr write performs the real write on a background thread and the process exited before it drained — this intermittently failed the `quiet_flag.rs` tests in CI under load. (plxt 0.7.1)

## [0.10.0] - 2026-06-21

### Added
 - **Selectable validation backends:** New `pipelex.backend` setting chooses between `cli` (default, zero-config) and `api` (opt-in) for validating `.mthds` bundles and rendering method graphs. The `api` backend validates over HTTP via the `mthds` client, configurable through `pipelex.api.baseUrl` (defaults to `https://api.pipelex.com`).
 - **API key management:** Added `Pipelex: Set Hosted API Key` and `Pipelex: Clear Hosted API Key` commands. Keys are stored securely in VS Code's `SecretStorage` and resolved automatically by the API backend.
 - **Cross-file diagnostics:** Validation errors are now placed on their declaring file (resolved from the error's `source` field) rather than defaulting to the currently saved file.
 - **Interactive error view in graph panel:** Failed validations now display a clickable list of errors; clicking one opens the owning file (even a sibling) at the offending line. Includes a **Retry** button for transient failures and an "API key required" state with one-click **Set API Key** / **Get an API Key** actions for HTTP 401/403 rejections.
 - **Privacy safeguard:** Added a one-time confirmation prompt before the `api` backend sends directory-wide bundle contents to a non-localhost remote server.
 - **Documentation & tooling:** Added documentation for the new backends (`docs/features/validation-backends.md`) and a Claude skill (`.claude/skills/bump-pipelex-version/SKILL.md`) to standardize bumping the minimum `pipelex-agent` CLI version.
 - **Type-check gate for the VS Code extension:** A standalone `tsc --noEmit` type-check (`editors/vscode/tsconfig.typecheck.json` + `yarn typecheck`) now runs in `make check` and CI. The extension's TypeScript pipeline is esbuild-based and never type-checked the source, so the host↔webview message protocol and the cross-repo GraphSpec contract had zero static checking. The gate models the real runtime environments (node host, DOM webview, web worker) and resolves `@pipelex/mthds-ui`'s subpath exports, leaving the esbuild build config untouched. Added `@types/react`/`@types/react-dom` for the webview adapter and a `docs/dev/local-dev-setup.md` section on type-checking the extension.

### Changed
 - **Minimum CLI version bumped to `0.34.0`:** Required for the structured `validation_errors[]` fields (`source`, `field_name`) that power cross-file diagnostics. The version floor is now strictly enforced *before* trusting CLI output, preventing older CLIs (which exit 0 but lack structured fields) from silently degrading diagnostics.
 - **Direct structured error consumption:** Both backends now consume the runtime's structured `validation_errors[]` directly. The `api` backend reads the 200-response `/validate` body and treats invalid bundles as a produced verdict (`is_valid: false`) rather than catching an HTTP 422, and dry-run failures now ride a graph-level `dry_run` item.
 - **Diagnostic source label** changed from `pipelex-agent` to `pipelex`, reflecting that errors can originate from either backend.
 - **Tolerate signature stubs:** On-save validation and the method graph now pass `--allow-signatures` to `pipelex-agent validate bundle`, allowing WIP bundles with `PipeSignature` stubs to validate and render.
 - **Method graph theme follows the editor:** The graph now opens in the palette matching the active VS Code color theme by default. The new `pipelex.graph.theme` setting (`auto`/`dark`/`light`) pins it, and the in-graph theme button still toggles live. Toggling it now **persists** your choice back into `pipelex.graph.theme` (Workspace scope when a value already lives there, otherwise Global — the same scopes the renderer reads), so a dark/light/system pick is restored on the next open and after restarting VS Code. Toggling to *system* when nothing is explicitly set is a no-op, so it never pins an explicit `auto` over a `pipelex.toml` `style.theme`. A `pipelex.toml` `style.theme` pin is also honored — only an *explicitly set* `pipelex.graph.theme` overrides it, so the contributed `auto` default no longer silently clobbers the toml value.
 - **Dependencies:** Pinned `@pipelex/mthds-ui` to `0.9.0` (was a floating `npm:latest`, which could pull a renderer with a changed theme contract on any lockfile refresh) and added `mthds` `0.12.0`.
 - **Language label renamed to "MTHDS Language":** The VS Code language alias for `.mthds` files changed from "Pipelex Language" to "MTHDS Language", completing the retirement of the "Pipelex Language" branding (the language is MTHDS; Pipelex is the runtime).
 - **Full `strict` type-checking for the extension:** The new type-check gate runs in full `strict` mode, ratcheted on one flag at a time. Strictness lives only in `tsconfig.typecheck.json` — the base build `tsconfig.json` stays at `strict: false` per the fork rule, since the esbuild/rollup build strips types per file and never type-checks.

### Fixed
 - **MTHDS syntax highlighting in light themes:** `.mthds` code is now readable in light VS Code themes instead of the dark-tuned colors bleeding through. The extension ships its palette via `configurationDefaults`, but VS Code ignores theme-scoped keys from that source, so a declarative light variant is impossible. Instead, when a light theme is active with a `.mthds` file open, the extension offers a one-time prompt (**Apply** / **Not now** / **Don't ask again**) to write a managed `[*Light*]` block into the user's own `editor.tokenColorCustomizations` — a merge-safe, idempotent write. Each rule the extension writes is tagged with a sentinel `name`, so apply and remove only ever touch the extension's own rules and never disturb a user-authored rule that happens to target the same MTHDS scope. The light palette covers the full `pipelex-light` storybook look (brand colors plus strings, property names, booleans, numbers, punctuation, and Jinja/HTML), every scope `.mthds`-suffixed so it never recolors other languages, and matches on any light theme. Dark-only users get zero settings changes. New commands **Pipelex: Apply / Remove Light Theme Colors for MTHDS** opt in later or clean up.
 - **Method graph light mode:** Toggling the in-graph theme button to Light now applies the full light palette to nodes and edges. The extension previously forced a fixed dark palette over the renderer's theme, so node/edge colors stayed dark in light mode while only the background switched.
 - **Method graph follows live theme switches:** An open method-graph panel set to follow the editor (the default) now repaints when you switch VS Code between a light and a dark theme, instead of keeping its original palette until the next save. The host sends the theme *mode* (`system` by default) and injects the resolved theme into the renderer's `system` mode — the webview's own `prefers-color-scheme` is unreliable — re-sending it on each color-theme change. A manual in-graph theme pin is preserved across the switch.
 - **Stale graph prevention:** An open method-graph panel no longer shows a stale graph when on-save analysis fails or is skipped; backend/transport failures render the error directly in the panel.
 - **Race condition on skipped saves:** A skipped save (e.g., when another extension reports syntax errors) now cancels any in-flight analysis for that file, preventing a slow prior run from re-publishing stale diagnostics.
 - **Concurrent sibling-save race:** Saving two `.mthds` files in the same directory in quick succession no longer lets a slower earlier run overwrite the newer save's diagnostics. Diagnostics are written per directory but analyses are cancelled per file, so each save is now stamped with a per-directory generation and a stale run's write is dropped.
 - **Disabling validation mid-flight:** Turning off `pipelex.validation.enabled` while an analysis is running now cancels in-flight runs for that directory, so a slower earlier sibling run can't publish diagnostics after validation is off.
 - **Latent null-safety bugs (surfaced by `strictNullChecks`):** `server.ts` could pass `undefined` env values through to the LSP `Environment`, and `process.send` (typed `| undefined`) was called unguarded — it's now guarded so a missing IPC channel fails loudly instead of silently dropping every LSP response.
 - **Dead `handleInitializeResult` override:** Removed from both language clients — it's no longer an override point in `vscode-languageclient` 9 (it called a `super` method that no longer exists, so it never ran). UTF-16 position negotiation stays in `fillInitializeParams`.
 - **Missing browser worker `envVars`:** The browser server worker's `Environment` was missing the required `envVars` member; added it.
 - **API-validation test mocks realigned:** Updated the `mthds` exception mocks to the current message-first `ApiResponseError`/`ApiUnreachableError` constructor signatures, so the test call sites type-check against the real classes.
 - **Type-check gate green in CI:** `yarn typecheck` resolves the portal dependency `@pipelex/lsp` through its `dist/index.d.ts`, which is gitignored and absent on a fresh checkout — so CI failed with `Cannot find module '@pipelex/lsp'` (and the cascade of implicit-`any` errors that followed). CI and `make test` now emit just the declarations first via a new `@pipelex/lsp` `build:types` script (`tsc --emitDeclarationOnly`, no WASM/Rust build required) before type-checking the extension.

### Removed
 - **`pipelex.graph.palette` setting:** Dropped the `dracula`/`yellow_blue` palette override. It duplicated and overrode the renderer's own light/dark palette (which is what broke light mode); theming is now driven by `pipelex.graph.theme` and the in-graph toggle.
 - **Fabricated diagnostics:** Removed the synthesized `blueprint_validation` diagnostics at the backend sites. Exit-1 CLI envelopes with empty error lists are now surfaced as infrastructure errors instead of synthesized stand-ins.
 - **`.plx` file extension:** Dropped the deprecated `.plx` extension entirely. In the extension, the `mthds` language no longer associates `.plx` files, on-save bundle gathering no longer includes them, and the file watcher and one-time deprecation prompt are gone. Use `.mthds`.
 - **`.plx` in the CLI and language server:** `plxt` no longer discovers, formats, or lints `.plx` files (the default glob is now `**/*.{toml,mthds}`), and the language server no longer treats `.plx` as MTHDS or emits the `.plx` deprecation diagnostic. (plxt 0.7.0)

## [0.9.0] - 2026-05-31

### Changed
- Update bundled MTHDS schema to v0.31.0 — adds the `PipeSignature` blueprint (a contract-only pipe that declares inputs and output with no implementation, so an in-progress pipeline can be dry-run validated before all its pipes are implemented) and a `PipeType` enum (plxt 0.6.0)

## [0.8.0] - 2026-05-20

### Added
- `plxt lint --schema-path <path>` overrides the resolved schema with a local file, so MTHDS bundles can be linted against an in-development schema without publishing it (plxt 0.5.0)
- Method graph panel now detects outdated `pipelex-agent` (< 0.29.0) and surfaces a targeted upgrade message with install commands instead of a generic error

### Changed
- Method graph panel passes `--format json` to `pipelex-agent validate bundle`; this is required by `pipelex-agent` 0.29.0+, which now defaults to markdown output
- Upgrade @pipelex/mthds-ui to v0.6.5

## [0.7.1] - 2026-05-13

### Changed
- Upgrade @pipelex/mthds-ui to v0.6.4

## [0.7.0] - 2026-05-12

### Added
- New setting `pipelex.graph.foldMode` (`folded` / `expanded` / `auto`, default `folded`) controls the initial fold state of pipe controllers when a method graph opens. Users can still fold/unfold individual controllers via the in-graph toolbar afterwards. `auto` is reserved for future renderer-defined heuristics and currently behaves like `expanded`

### Changed
- `pipelex.graph.showControllers` default flipped from `false` to `true` — controller group boxes are now shown by default in the method graph. Users who previously relied on the default-off behavior will need to set this to `false` in their settings
- Upgrade @pipelex/mthds-ui to v0.6.1 — adds `initialFoldMode` prop on `GraphViewer` and `foldMode` field on `GraphConfig` so the extension can seed the controller fold state on first render
- Update bundled MTHDS schema to v0.27.0 — adds `PipeStructure` blueprint, new `render_js`/`include_raw_html` PDF options, and `xhigh` reasoning effort level (plxt 0.4.0)

### Fixed
- Method graph webview no longer ignores `pipelex.graph.direction`, `pipelex.graph.showControllers`, and `pipelex.graph.foldMode` when opening a method graph. The webview adapter previously mounted `GraphViewer` once with an empty config before the host's `setData` arrived and then reconciled the same instance across file switches; those settings are `useState` values seeded only on first render, so they latched to mthds-ui defaults (or to the first graph's config) and never picked up the host's preferences on subsequent opens. The adapter now defers the mount until config arrives and remounts the viewer when the panel is reused for a different file URI

## [0.6.5] - 2026-05-05

### Fixed
- PDFs in the Method Graph viewer now display a clickable "Open externally" tile instead of a blank `<embed>` frame when previewing live-run GraphSpecs that contain PDF stuff (e.g. presigned S3 URLs). VS Code webviews run in Electron without the Chromium PDFium plugin, so inline PDF rendering was never going to work; clicking the tile hands the URL to `vscode.env.openExternal` so the OS PDF viewer or default browser takes over

### Changed
- Upgrade @pipelex/mthds-ui to v0.5.1 — adds `canEmbedPdf` and `onOpenExternally` props on `StuffViewer`/`ConceptDetailPanel`/`GraphViewer` so hosts that can't render `<embed type="application/pdf">` can fall back to a clickable open-externally tile
- Switch `@pipelex/mthds-ui` from GitHub-pinned to the npm registry; clean up the webview toolbar wiring on the way

## [0.6.4] - 2026-04-15

### Changed
- Upgrade @pipelex/mthds-ui to v0.3.4

## [0.6.3] - 2026-04-13

### Fixed
- Fix `plxt` crashing in sandboxed environments (Codex, CI containers) due to eager HTTP client initialization — `plxt lint`, `plxt fmt`, and `plxt config which` no longer require network/proxy access on startup (plxt 0.3.3)
- Make schema HTTP client lazy: `Schemas` and `SchemaAssociations` now accept `Option<reqwest::Client>` and only build the client when lint actually encounters `http://` or `https://` schema sources (plxt 0.3.3)
- Normal `.mthds` linting uses the builtin `pipelex://mthds.schema.json` schema without touching the network (plxt 0.3.3)

## [0.6.2] - 2026-04-06

### Changed
- Upgrade @pipelex/mthds-ui to v0.2.3 (built-in Detail Panel support)
- Replace custom Stuff Inspector side panel with mthds-ui's built-in Detail Panel inside GraphViewer — node details now render inline without a separate panel

## [0.6.1] - 2026-04-02

### Changed
- Upgrade @pipelex/mthds-ui to v0.2.2 (fix bullet alignment in StuffViewer HTML lists)

### Fixed
- Fix GraphSpec JSON context key not initialized when extension activates with a JSON file already open — "Show Run Graph" button was invisible until switching editors
- Fix pre-commit hook and Makefile local-deps guard using GNU-only grep syntax that silently passes on macOS

## [0.6.0] - 2026-04-02

### Added
- GraphSpec JSON viewer: display run-result graphs directly from GraphSpec JSON files without the CLI — detected via `meta.format = "mthds"`
- New command "Pipelex: Show Run Graph" with editor title button for GraphSpec JSON files
- StuffViewer inspector panel in the graph webview: click a data node to inspect its content in a side panel
- Makefile shortcut `make pmu` for `pin-mthds-ui`

### Changed
- Upgrade @pipelex/mthds-ui to v0.2.1 (StuffViewer support, graph improvements)
- Pre-commit hook now blocks `portal:` and `file:` dependency links from being committed

### Fixed
- Fix viewport flash when switching between graphs: hide graph during layout, reveal after fitView settles
- Fix zoom level incorrectly preserved across different files — each file switch now runs fitView fresh
- Strip VS Code default webview padding from graph panel for full-bleed rendering

## [0.5.5] - 2026-04-01

### Changed
- Pin @pipelex/mthds-ui to v0.2.0 and remove redundant or obsolete dependencies
- Improve Makefile dependency switcher for mthds-ui (local vs GitHub)

## [0.5.4] - 2026-03-19

### Added
- `--quiet` / `-q` global flag to suppress tracing and log output, printing only lint diagnostics (plxt 0.3.2)
- Integration tests for `plxt lint` quiet-mode behavior (plxt 0.3.2)
- `pipelex-cli` crate added to `make test` target

## [0.5.3] - 2026-03-16

### Changed
- Adopt standard TextMate scopes and add Pipelex Dark color theme
- Bundle React and ReactFlow locally from mthds-ui instead of loading from CDN
- Upgrade React and ReactDOM from v18 to v19

## [0.5.2] - 2026-03-15

### Changed
- Refactor graph webview from monolithic JS into typed TypeScript modules for testability and portability
- Add esbuild bundling step for webview TypeScript (replaces raw file copy)
- Add 30 unit tests for pure graph modules (analysis, builders, controllers, layout)

## [0.5.1] - 2026-03-09

### Added
- Compact one-line lint error output for `plxt lint`: `file:line:col: error[category]: message` format (plxt 0.3.1)
- Specific schema error messages instead of generic AnyOf/OneOf for MTHDS pipe validation (plxt 0.3.1)

### Fixed
- Fix PipeCondition branches rendering in single column instead of side-by-side in method graph
- Fix UTF-8 panic when truncating multi-byte schema error messages (plxt 0.3.1)
- Fix I/O and UTF-8 errors silently swallowed in compact lint mode (plxt 0.3.1)
- Fix compact lint dedup collapsing distinct errors at different file locations into one (plxt 0.3.1)
- Fix "more chars" count inflated for multi-byte UTF-8 content in error truncation (plxt 0.3.1)
- Fix non-lint command errors suppressed without verbose flag (plxt 0.3.1)

## [0.5.0] - 2026-03-04

### Added
- Controller group boxes in method graph: toggle to show pipe controller boundaries with labels and type annotations
- Graph toolbar replacing footer: direction toggle, zoom controls, and controller visibility switch
- Click-to-navigate on controller group boxes and pipe nodes in the graph
- Implicit PipeBatch detection: `batch_over` controllers show "implicit PipeBatch" type with no fabricated name
- Batch item stuff nodes rendered inside their PipeBatch controller box
- `pipelex.toml`-driven graph styling (palette colors, spacing, zoom, pan)
- Pipe run actions via VS Code Testing API (replaces CodeLens)
- Method Graph panel restored automatically after window reload
- Controller toggle state persisted as a VS Code workspace setting
- Update MTHDS schema to v0.20.0: remove SearchDepth from search settings (plxt 0.3.0)

### Fixed
- Fix PipeBatch inputs and branches collapsing onto same position in graph layout
- Fix PipeParallel branches collapsing onto same position in graph layout
- Fix controller toggle resetting zoom by caching layout positions
- Fix controller toggle setting update failing without a workspace
- Skip `--inputs` flag when pipe has no inputs

### Changed
- Redesigned graph rendering: ViewSpec-only path with dataflow graph builder
- Controller selection highlight softened to 2px accent ring

### Removed
- Remove legacy graph renderer (classic mode)
- Remove dead `pipelex.runPipe` command

## [0.4.4] - 2026-03-02

### Added
- Add PipeSearch pipe type to embedded MTHDS JSON schema (plxt 0.2.3)

### Fixed
- Fix graph direction setting field name mismatch (`left_right` → `left_to_right`)
- Fix webview data race by always buffering pending data before HTML reload
- Fix pre-React global message listener not being removed after React mounts

## [0.4.3] - 2026-03-01

### Added
- Editor title bar buttons for MTHDS files: "Show Method Graph" and "Toggle Run Pipe CodeLens"
- Toggle setting `pipelex.mthds.runPipeCodeLens` to show/hide per-pipe CodeLens
- Per-pipe CodeLens to run individual pipes from the editor
- Play button in editor title bar to run `.mthds` bundles
- Native concept hover support for built-in MTHDS types
- MTHDS semantic hover with shared reference resolution (plxt 0.2.2)
- Code quality gates: fmt-check, lint, and enhanced CI (plxt 0.2.2)

### Fixed
- Fix Windows support: PowerShell call operator, single-quote escaping, browser activation for runBundle
- Fix shell injection in runBundle terminal commands
- Fix false-positive concept coloring on non-reference keys
- Fix concept coloring for domain prefix, multiplicity suffixes, and input entries
- Fix pipe ref semantic coloring
- Fix empty hover rectangle and duplicated schema titles (plxt 0.2.2)
- Fix bare model hover text and coloring (plxt 0.2.2)
- Fix false-positive model hover on input parameters named "model" (plxt 0.2.2)
- Fix empty ref_name after stripping concept qualifiers (plxt 0.2.2)
- Narrow clippy suppression scope (plxt 0.2.2)

## [0.4.2] - 2026-02-27

### Added
- Built-in MTHDS schema bundled into the binary for automatic `.mthds` file validation (plxt 0.2.1)

### Fixed
- Fix `plxt fmt`/`plxt lint` crash when glob patterns match directories (e.g. `.mthds/`) (plxt 0.2.1)
- Fix format-on-save race condition where formatting could read stale document state, causing content to revert (plxt 0.2.1)
- Fix schema association accumulation on every config save by clearing caches before re-initialization (plxt 0.2.1)
- Preserve MANUAL schema associations across config reloads (plxt 0.2.1)

## [0.4.1] - 2026-02-25

### Fixed
- Fix validate CLI calls to use `validate pipe` subcommand for graph and diagnostics

## [0.4.0] - 2026-02-21

### Added
- Graph direction setting (`pipelex.graph.direction`): choose between top-down and left-to-right layout for the method graph
- Method graph webview panel for visualizing method dependencies
- On-save validation via `pipelex-agent` CLI with inline diagnostics and source location mapping
- `plxt config which` command to print the resolved config file path (plxt 0.2.0)
- Schema association improvements: stricter matching and better error propagation in LSP handlers (plxt 0.2.0)

### Fixed
- Graph panel now handles JSON result parsing more robustly

### Changed
- Dedicated PyPI README for pipelex-tools
- README branding improvements (screenshot image)
- `pipelex-tools` Makefile target for Python package builds

## [0.3.2] - 2026-02-14

### Added
- `x-plxt` schema extension support

### Fixed
- Fix suffix-based false positives in `is_config_file` for `plxt.toml` (plxt 0.1.4)

### Changed
- Removed `PIPELEX_CONFIG` environment variable — use `plxt.toml` / `.pipelex/plxt.toml` instead (plxt 0.1.4)

## [0.3.1] - 2026-02-13

### Added
- `.plx` legacy file extension support with deprecation warnings

### Changed
- CI hardening: enterprise action allowlist, SHA-pinned actions, streamlined release workflows
- Rewritten extension README

## [0.3.0] - 2026-02-12

### Added
- Go-to-definition for pipe references in MTHDS files
- Programmatic TextMate grammar generator (replaces hand-edited `mthds.tmLanguage.json`)
- Dedicated syntax coloring for model field sigil references (`$`, `@`, `~`)
- Hot-reload config file changes for formatting without window restart
- `plxt` CLI wrapper crates with Pipelex config discovery (plxt 0.1.0)
- Release publishing pipelines for PyPI, VS Code Marketplace, and Open VSX
- Semantic token provider unit tests

### Changed
- **MTHDS Standard Migration**: File extension `.plx` → `.mthds`, language ID `plx` → `mthds`
- Semantic token IDs renamed from `plx*` to `mthds*` prefix
- TextMate grammar files renamed from `plx.*` to `mthds.*`
- User-facing terminology: "workflow" → "method"
- Rewrote semantic token provider with improved color configuration

## [0.2.1] - 2025-09-05

### Fixed

- Extension activation on language = "mthds", enabling the extension to work in BlackBoxAI IDE

## [0.2.0] - 2025-09-02

### Changed

- Set file extension to `.mthds` for Pipelex Language files

### Removed

- Cleaned up unused package

## [0.1.3] - 2025-08-21

### Added

- Build scripts

## [0.1.2] - 2025-08-21

### Changed

- Rebranded syntax error messages to Pipelex

## [0.1.1] - 2025-08-21

### Added
- Documentation composition system for maintaining Pipelex docs alongside Taplo upstream now also manages the Changelog

## [0.1.0] - 2025-08-21 (Initial Fork)

### Added
- Documentation composition system for maintaining Pipelex docs alongside Taplo upstream
- **MTHDS Language Support**: Full support for `.mthds` files (Pipelex Language)
- **Semantic Token Provider**: Context-aware highlighting for MTHDS constructs
  - Concept definitions: `[concept.Name]` sections
  - Pipe definitions: `[pipe.name]` sections
  - Variable injection: `$variable` syntax
  - Template support: Jinja2 `{{ }}` and `{% %}` blocks
- **TextMate Grammars**:
  - `mthds.tmLanguage.json` - Main MTHDS grammar
  - `mthds.frontmatter.tmLanguage.json` - Frontmatter support
  - `mthds.markdown.tmLanguage.json` - Markdown code block support
- **File Associations**: Automatic recognition of `.mthds` files
- **Example Files**: `test-data/example.mthds` demonstrating MTHDS syntax

### Technical Implementation
- Created isolated `src/pipelex/` directory for all MTHDS-specific code
- Minimal modifications to existing Taplo files
- Additive-only approach preserving all TOML functionality

### Documentation
- Added `PIPELEX.md` documenting the implementation
- Added `PIPELEX_CHANGES.md` tracking technical changes
- Created comprehensive VS Code extension README

---

## Taplo Changelog (from upstream)

# Change Log

## 0.21.2

### Fixes

- Re-release for VS Marketplace since the token for publishing extension was expired

## 0.21.1

### Fixes

- Re-release for VS Marketplace since the token for publishing extension was expired
- Bump VS Code engine to 1.90.0 which is a minimum version required due to NodeJS v20 dependency that includes webcrypto

## 0.21.0

### Fixes

- Update `@taplo/lsp` to `0.8.0`
- Update `which` dependency to `0.5.0`
- Remove activation events auto-generated by VS Code

### Features

- Add `uv.lock` to recognised filenames [#668](https://github.com/tamasfe/taplo/pull/668)
- Add option to reorder inline tables and `reorderInlineTables` configuration option [#671](https://github.com/tamasfe/taplo/pull/671)

## 0.20.2

### Fixes

- Re-release that fixes release CI workflow

## 0.20.1

### Fixes

- Remove crypto workaround since VS Code imports own

## 0.20.0

### Fixes

- Fix VS Code LSP crash ([#462](https://github.com/tamasfe/taplo/pull/462))

## 0.19.1

### Features

- Added `align_single_comments` formatter setting ([#409](https://github.com/tamasfe/taplo/pull/409))

### Fixes

- Fixed incorrectly modifying file extensions in catalog rules ([#426](https://github.com/tamasfe/taplo/pull/426))
- Fixed non-deterministic `--diff` output ([#424](https://github.com/tamasfe/taplo/pull/424))
- Fixed incorrect path handling of `--stdin-filepath` ([#418](https://github.com/tamasfe/taplo/pull/418))
- Fixed incorrect path handling in LSP rule matching ([#378](https://github.com/tamasfe/taplo/pull/378))
- Fixed incorrect support of LSP shutdown requests ([#354](https://github.com/tamasfe/taplo/pull/354))

## 0.19.0

### Features

- Added `reorder_arrays` (`evenBetterToml.formatter.reorderArrays`) formatter option that allows for sorting values within arrays. ([#343](https://github.com/tamasfe/taplo/pull/343))

## 0.18.3

### Fixed

- Fixed crash caused by setting environment variables in WASM. Unfortunately this reverted `HTTP_PROXY` support.

## 0.18.2

### Fixes

- Fixed TOML parser issues.
- Fixed rules being ignored.
- `HTTP(S)_PROXY` environment variables are now respected.

## 0.18.1

### Fixes

- Fixed the language server crashing on startup.

## 0.18.0

### Features

- Added `evenBetterToml.formatter.inlineTableExpand` option.

### Fixes

- Fixed some filepath-related issues on windows.
- Fixed completion crashes on `null` default values.

## 0.17.1

### Fixes

- The bundled language server was not updated in `0.17.0`.

## 0.17.0

### Features

- The language server now accepts Taplo rules in the `evenBetterToml.rules` setting
- Show schema title in hover
- Added builtin schema for `taplo.toml`

### Fixes

- Fixed path handling on Windows
- Completion of literal strings now works
- Schema directives now should work more reliably

### Other

- Schemas now will only be fetched from the [schema store](https://schemastore.org) by default

## 0.16.5

### Fixes

- Fixed the language server ignoring the given path to the configuration file in `evenBetterToml.taplo.configFile.path`
- Environment variables are now correctly passed to the bundled language server

## 0.16.4

### Fixes

- Fixed incorrect default formatting options
- Changed auto-closing behaviour ([#273](https://github.com/tamasfe/taplo/pull/273))

## 0.16.3

### Fixes

- Fixed wrong configuration for multiple workspaces

## 0.16.2

### Other

- Web extension compatibility

## 0.16.1

### Fixes

- Even more syntax highlight fixes
- Configuration parameter fixes

## 0.16.0

### Changes

- Changed syntax highlight scopes for table and array of tables keys

### Fixes

- Syntax highlight enhancements and bug fixes

## 0.15.2

### Fixes

- Extension readme images

## 0.15.1

### Fixes

- Fixed default formatting options

## 0.15.0

### Features

- Wide-range JSON schema Draft 4 support
- Support for schema store schemas
- Support for multiple workspaces
- It is now possible to specify schemas with either `#:schema <URL>` or `"$schema" = "<URL>"` in TOML files
- Added rename feature that lets you rename keys that appear at multiple locations
- Added support for `tomlValidation` in extensions

### Other

- Almost a complete internal rewrite with various fixes and improvements. ([#211](https://github.com/tamasfe/taplo/pull/211))

## 0.14.3

### Fixes

- Formatter fixes

## 0.14.2

### Fixes

- Respect exclude rules in Taplo config.

## 0.14.1

### Fixes

- Formatter fixes

## 0.14.0

### Features

- Syntax highlight for comment directives (comments starting with `#:`)
- Syntax highlight in markdown 

### Fixes

- Formatter fixes regarding comments

## 0.13.1

### Features

- Added `indentEntries` formatter option that was supposed to be in `0.13.0`

### Fixes

- Formatter indentation fixes

## 0.13.0

### Features

- New formatting options: `alignComments` and `compactEntries`

### Fixes

- Completely reworked formatting code
- Fixed various false errors
- The `columnWidth` formatter option is more closely enforced

## 0.12.3

### Fixes

- Fixed formatting comments inside arrays
- Relative paths inside comments are relative to the document ([#119](https://github.com/tamasfe/taplo/pull/119))

## 0.12.2

### Fixes

- Fixed handling Windows-specific paths ([#114](https://github.com/tamasfe/taplo/pull/114))
- Fixed LSP crash on invalid schema URLs.

## 0.12.1

### Fixes
- Fixed LSP crash when editing table keys

## 0.12.0

### Features
- Improved refactoring code actions
- Schema directive support

## 0.11.1

### Fixes
- Fixed previous broken release

## 0.11.0

### Features
- Basic refactoring actions
  - inline array of tables -> array of tables
  - inline table -> table

### Fixes
- Formatting fixes
- Fixed semantic highlights

## 0.10.0

### Features
- Conversion commands from JSON to TOML
- Remote schema repository

### Fixes
- Better comment formatting
- Several schema fixes

## 0.9.4

### Features
- Added `rustfmt.toml` schema ([#65](https://github.com/tamasfe/taplo/pull/65))
## 0.9.3
### Fixes
- Fixed syntax highlights (again...)

## 0.9.2
### Fixes

- Fixed unusable config files

## 0.9.1

### Fixes
- Fixed missing syntax highlights

## 0.9.0

### Features
- Support for [Taplo CLI's](https://taplo.tamasfe.dev/configuration/#configuration-file) configuration file
- Support for remote (http/https) schemas

### Fixes
- Several incorrect parsing errors, mainly concerning arrays of tables.
- Rewritten parsing for increased performance
- A lot more accurate completions

## 0.8.7

### Fixes
- Python schema fixes

## 0.8.6

### Fixes
- Major Python schema improvements ([PR](https://github.com/tamasfe/taplo/pull/45))
- Quoted and unquoted keys are properly compared

## 0.8.5

### Fixes
- Python schema fix

## 0.8.4

### Fixes
- Comments inside arrays should be handled a bit better

## 0.8.3

### Fixes
- Fixed false errors in arrays of tables
- Fixed some incorrect schemas

## 0.8.2

### Fixes
- Syntax highlighting fixes
- Some completion fixes

## 0.8.1

#### Fixes
- Fixed comment highlighting ([#30](https://github.com/tamasfe/taplo/issues/30))
- Fixed validation for `pyproject.toml` schema

## 0.8.0

#### New Features
- Schemas are enabled by default
- pyproject.toml schema with Poetry

#### Fixes
- Better schema key completions
- Fixed excessive links in schemas

#### Other
- Links have to be enabled explicitly for schemas

## 0.7.2

#### Fixes
- Extension config should be properly applied now
- Removed separate language for `Cargo.lock`

## 0.7.1

#### Fixes
- Fixed incorrectly accepted arrays
- Fixed infinite loop caused by invalid arrays
- Better formatter indentation

#### Other
- Disabled formatter `alignEntries` and `formatKeys` by default ([#29](https://github.com/tamasfe/taplo/issues/29))

## 0.7.0

#### New Features
- Added allowed blank lines formatter option. (default 2)
- TextMate grammar
- Semantic highlighting option

#### Other
- Automatic indentation for the formatter is disabled by default

#### Fixes
- Document close events are not ignored anymore

## 0.6.2
- Invalid inline tables don't cause an infinite loop anymore
- Hover and links are now better handled in dotted keys

## 0.6.1

#### Fixes
- Fixed false negative error regarding dotted key and top level table conflicts
- Added another check for dotted key and top level table conflicts
- Fixed an error when enabling schemas

#### Other
- More user-friendly error messages coming from the LSP

## 0.6.0

#### New Features
- Added compact arrays formatter option
- Added compact inline tables formatter option
- Completion and validation based on JSON schema (disabled by default)

#### Fixes
- Fixed broken document symbols

## 0.5.1

### Fixes
- Fixed incorrect parsing of floats
- Fixed some incorrectly accepted table headers
- Incorrect underscores in numbers are no longer accepted
- Fixed wrong internal DOM representation (relevant to JSON conversions)
- Array and table keys are different colors again in the default theme (with a workaround until there are proper textmate scopes)
- CR (`\r`) characters are now allowed in multi-line strings

### Other
- Foundations of JSON schema support (cannot be enabled without manually building yet)
- Added DOM tree debug command

## 0.5.0

#### New Features
- Added formatter entry alignment setting

## 0.4.2

### Fixes
- Restored accidentally deleted README

## 0.4.1

### Fixes
- Use the VSCode clipboard API instead of clipboardy
- Remote workspaces should be supported
- Fixed incorrect detection of top level table conflicts with dotted keys

## 0.4.0

#### New Features
- Activation message in the status bar
- Paste as JSON command

#### Fixes
- Tables that conflict with dotted keys are no longer accepted
- Fixed too many new lines at the end when formatting
- Fixed incorrect indentation

#### Other
- Non-debug commands are always visible in the palette unless disabled
- Better error notifications

## 0.3.0

#### New Features
- Multi-line strings and string literals can be folded
- Arrays of tables have the same color as arrays. They should be easier to immediately distinguish from regular tables this way.

#### Fixes
- Non-ASCII characters should now work correctly
- Table folding ranges now start on the correct line
- Fixed parsing error that ocurred when there was no new line after multi-line strings or string literals
- Potentially misleading semantic errors are not shown anymore if there are any syntax errors

#### Other
- Added debug commands

## 0.2.0

#### New Features
- Copy selection as JSON command (enabled in TOML documents only)

#### Fixes
- Fixed incorrect array parsing

#### Other
- Bundling with webpack, and stricter packaging

## 0.1.1

#### Fixes
- Symbol tree fixes, values inside arrays are now also part of the tree

## 0.1.0
- Initial preview release