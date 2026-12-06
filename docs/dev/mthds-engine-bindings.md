# One MTHDS lint/format engine, several bindings

This repo ships MTHDS **lint** and **format** through several surfaces — a CLI, a Python wheel, and two WASM packages. They are not reimplementations: every one of them binds the **same Rust engine**, so their behavior and their `Diagnostic` wire shape agree **by construction**, and parity is additionally enforced by tests.

## The bindings

| Surface | Artifact | Built from | Consumer |
| --- | --- | --- | --- |
| `plxt` CLI | PyPI `pipelex-tools` (native binary) | `crates/pipelex-cli` | terminals, editors' format-on-save, CI |
| Python library | PyPI `pipelex-tools-py` (`import pipelex_tools`) | `crates/pipelex-py` | `pipelex-api`'s in-process `/v1/lint` + `/v1/format` |
| Language server | npm `@pipelex/lsp` (LSP-in-WASM) | `crates/pipelex-wasm` | the VS Code extension |
| Lint/format-only WASM | npm `@pipelex/tools-wasm` | `crates/pipelex-tools-wasm` + `js/tools-wasm` | Node consumers that need offline lint/format without the LSP, such as the Pipelex plugin's post-edit hook, built in `pipelex-sdk/js/` and vendored into `pipelex-plugins` |

## Where the engine lives

The shared implementation is `pipelex_common::tools` (`crates/pipelex-common/src/tools/`), behind the `tools` cargo feature so default `pipelex-common` consumers don't pull in schema/serde machinery:

- `format.rs` — `format_mthds_impl(content, options, max_output_bytes)`: canonical MTHDS style baked in (the effective `**/*.mthds` settings from this repo's `plxt.toml`), optional per-call overrides, never raises on malformed content (returns the input unchanged plus the blocking syntax diagnostics). Its error, `FormatMthdsError`, tells a malformed option (`InvalidOptions`, a `ValueError` in Python) from a document whose formatted form would pass the optional output budget (`OutputTooLarge`, `pipelex_tools.OutputTooLargeError` in Python, an `Error` named `OutputTooLargeError` in `@pipelex/tools-wasm`); with no budget nothing changes.
- `lint.rs` — a shared async core `lint_mthds_with_env<E: Environment>` (syntax → semantic → schema, short-circuiting at the first failing stage) plus two sync wrappers:
  - `lint_mthds_impl` — native-only: tokio current-thread runtime + `NativeEnvironment`. This is what the Python wheel binds.
  - `lint_mthds_offline` — compiles on every target: `NullEnvironment` + `now_or_never()`. This is what `@pipelex/tools-wasm` binds. A native unit test asserts it produces identical diagnostics to `lint_mthds_impl` across all lint stages.
- `environment.rs` — `NullEnvironment`, a capability-less `taplo_common::environment::Environment` (fixed clock, empty stdio, erroring FS, panicking spawn) so the WASM binding needs no JS environment object or async plumbing.
- `diagnostic.rs` — the `Diagnostic` / `Range` serde structs, i.e. the wire contract.

Both lint paths validate against the **embedded official MTHDS schema only** (`pipelex://mthds.schema.json`), constructed with `http: None` — provably offline, no config discovery, no external `$ref` fetching. Consequence for WASM/vendored consumers: **the schema freezes at build time**, so package releases are the local schema update cadence; the server-side `validate` remains the authoritative verdict on skew.

## The wire contract

Every binding emits the identical diagnostic shape:

```
Diagnostic = {
  kind: "syntax" | "semantic" | "schema",
  severity: "error",
  message: string,
  location: string | null,     // dotted instance path for schema errors
  range: { start_offset, end_offset, start_line, start_col, end_line, end_col } | null,
}
```

with `lint` returning `{ diagnostics }` and `format` returning `{ formatted, changed, diagnostics }`. This shape is mirrored by `@pipelex/sdk` (`pipelex-sdk/js/src/models.ts`) and served by `pipelex-api`. Everything that serializes into it carries a `⚠️ PUBLIC BINDING SURFACE` marker — grep for that before touching any of these types, and keep all mirrors (Rust structs, the Python `.pyi` stub, `js/tools-wasm/src/index.ts` types, `@pipelex/sdk` models) in sync in the same change.

One subtlety specific to the WASM binding: serialization goes through `serde_wasm_bindgen`'s JSON-compatible serializer so absent `location`/`range` come out as `null` — the default serializer would emit `undefined` and silently drop always-present fields from the wire shape.

## `@pipelex/tools-wasm` specifically

`crates/pipelex-wasm` (behind `@pipelex/lsp`) is deliberately **not** reused for lint/format consumers: it compiles in the whole language server and HTTP plumbing, making its bundle an order of magnitude larger, and its `lint` returns an impoverished shape. `crates/pipelex-tools-wasm` is a thin `wasm-bindgen` binding over the shared engine — no LSP, no CLI deps, fully sync (no Promises beyond the one-time `initialize()`), yielding a single-digit-MB bundle that a hook can vendor. (`reqwest` still rides along as dead code behind `http: None`, because `taplo-common`'s `schema` feature can't compile without it.)

The JS package (`js/tools-wasm`, npm `@pipelex/tools-wasm`) exposes module-level `initialize()` / `lintMthds()` / `formatMthds()`. Format options use the same snake_case passthrough keys as `plxt fmt -o key=value` and the API's `/v1/format` options, so consumers can treat the local and remote engines identically. See its [README](../../js/tools-wasm/README.md) for the consumer-facing API.

## Parity enforcement

- **Rust unit** — `cargo test -p pipelex-common --features tools`: every reachable diagnostic path of the shared impls, plus the offline-vs-native lint equivalence test.
- **Rust parity corpus** — `crates/pipelex-cli/tests/parity.rs`: the in-process library output must match the shipped `plxt` binary over two trees, `test-data/mthds/` and `test-data/mthds-corpus/`. The second is a vendored copy of the MTHDS Test Corpus — the canonical, tagged set of `.mthds` methods the workspace shares, owned by `pipelex` and re-synced when it changes upstream. Parity is the right suite to point at content that moves: it stores no expectations, it compares the library against the binary on the same input, so an upstream corpus edit costs nothing here.
- **Corpus acceptance** — `crates/pipelex-cli/tests/corpus.rs`: every entry under `test-data/mthds-corpus/` must lint the way the corpus itself declares. An entry covering an `error.*` tag that the vendored `vocabulary.toml` marks `fails_at = "schema"` must draw a diagnostic, and every other entry must lint **clean** against the embedded MTHDS schema. This is the one gate above that is not a comparison, and it exists because parity is not one either: parity requires the two embeddings to *agree*, which two identical non-empty diagnostic sets do just as well as two empty ones. So parity alone stays green over a corpus this toolchain has stopped accepting — the exact shape of a vendored `mthds.schema.json` going stale after an upstream re-sync — and it stays green just as well over a schema that has stopped rejecting what the corpus says is invalid, which the schema-fault entries catch. Scoped to the corpus tree only, since `test-data/mthds/` is largely negative fixtures. It fails rather than passing vacuously when it discovers no entries, when the vocabulary classifies no fault as `schema`, or when a schema fault has no entry probing it, since each of those is a partial or stale sync. A companion test in the same suite requires every directory carrying an `entry.toml` to carry at least one `.mthds`, so a partial sync that writes a manifest without its bundle fails rather than leaving something that looks like an entry and exercises nothing. Do not reach for the entry's `validity` field to relax this gate: `validity` is semantic and this check is structural, so the axes cross, as the suite's module comment explains. It proves *structural acceptance*, not verdict agreement: linting never resolves references, so an entry naming a nonexistent concept lints clean, and checking an entry against its declared `expected_error` needs the `pipelex` runtime.
- **Python e2e** — `crates/pipelex-py/tests/test_smoke.py` against the built wheel (`make test-pipelex-lib`).
- **JS corpus snapshots** — `js/tools-wasm/tests/` run vitest **against the built bundle** (what a Node consumer actually gets), with committed snapshots of lint diagnostics and formatted output over `test-data/mthds` — and **not** over the vendored corpus, deliberately: committed snapshots echo each fixture's formatted text, so sweeping content owned by another repo would turn every upstream corpus edit into a snapshot regeneration here for signal parity already covers. That is why the corpus is a sibling directory rather than one inside `test-data/mthds/`, which this suite discovers recursively — plus wire-shape guards (`null` vs dropped fields, option stringification, never-throws-on-malformed-content).

## Build, test, publish

- `make tools-wasm` builds the JS package (debug; `RELEASE=true make tools-wasm` for the release artifact); `make test-tools-wasm-js` builds and runs its vitest suite; `make test-pipelex-tools-wasm` runs the crate's native-side unit tests. All are part of `make test` / `make check`.
- Every WASM package in `js/` (`@pipelex/tools-wasm`, `@pipelex/lsp`, and the upstream `@taplo/lib` and `@taplo/cli`) is built by `@wasm-tool/rollup-plugin-rust` 3, which compiles the crate, runs `wasm-bindgen` and inlines the Wasm into the bundle. Each package imports its crate as `Cargo.toml?custom` and instantiates it with `init({ module })` on its first initialize, because a plain `Cargo.toml` import instantiates the Wasm with a top-level await that the UMD and CommonJS bundles cannot carry; `src/rust.d.ts` declares that import. `RELEASE=true` selects the plugin's `optimize.release`, and `optimize.wasmOpt` is off, so binaryen is not installed.
- Publishing `@pipelex/tools-wasm` is manual via `./publish-tools-wasm.sh [patch|minor|major|none]` at the repo root (same pattern as `publish-lsp.sh`): release build → vitest against the release bundle → version bump → `npm publish`. Commit the version bump afterwards.
- The Python wheel and CLI have their own tag-driven release automation — see [`release-publishing.md`](release-publishing.md) and [`pipelex-tools-python-bindings.md`](pipelex-tools-python-bindings.md).
