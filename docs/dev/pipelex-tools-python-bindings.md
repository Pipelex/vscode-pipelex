# Pipelex Tools — Python bindings (`import pipelex_tools`)

`pipelex_tools` is an importable Python library that exposes MTHDS **lint** and **format** as in-process functions, so a Python host (e.g. the `pipelex-api` FastAPI server) can validate and format `.mthds` content without shelling out to the `plxt` binary. It is a thin PyO3 wrapper around the same `taplo`/`taplo-common` engine the `plxt` CLI uses, so the library and the binary cannot drift (enforced by parity tests — see [Testing](#testing)).

The bindings live in the `crates/pipelex-py` crate (Python module name `pipelex_tools`, published as the `pipelex-tools-py` wheel). The lint/format engine itself lives in `crates/pipelex-common` (the `tools` module, behind the `tools` cargo feature) — `pipelex-py` re-exports it and adds only the PyO3 glue. The same shared engine backs the `@pipelex/tools-wasm` npm package, so the two bindings agree by construction — see [`mthds-engine-bindings.md`](mthds-engine-bindings.md) for the full multi-binding picture.

## Two packages, one repo

maturin cannot pack a native binary and a pyo3 extension module into the same wheel, so the CLI and the library are **two separate PyPI packages** built from this one repo:

| Install | Wheel kind | Gives you | Built from |
| --- | --- | --- | --- |
| `pip install pipelex-tools` | native bin | the real `plxt` executable (zero Python startup) | `crates/pipelex-cli` via the **root** `pyproject.toml` (`bindings = "bin"`) |
| `pip install pipelex-tools-py` | abi3 cdylib | `import pipelex_tools` → `format_mthds` / `lint_mthds` | `crates/pipelex-py` via `crates/pipelex-py/pyproject.toml` (`bindings = "pyo3"`) |

They coexist in one environment with no file overlap (a script in `bin/` vs a module in `site-packages`). The Python **import** name is `pipelex_tools` either way; only the PyPI **distribution** name differs. The `pipelex-api` server depends on `pipelex-tools-py`.

The PyO3 glue is behind a `python` cargo feature, so plain `cargo build` / `cargo test` and the MSRV jobs stay PyO3-free; maturin turns the feature on for the wheel build (`[tool.maturin] features = ["python"]`).

The glue is written against PyO3 0.29 and `pythonize` 0.29, with the single `abi3-py38` feature, so one wheel per platform serves every CPython from 3.8. It enables neither `extension-module` nor `generate-import-lib`, which PyO3 0.29 documents as deprecated: maturin 1.9.4 and later sets `PYO3_BUILD_EXTENSION_MODULE`, which keeps the extension from linking libpython, and PyO3 links Windows through `raw-dylib`, which needs no import library. That is why `crates/pipelex-py/pyproject.toml` asks for `maturin>=1.9.4` in its `[build-system]`, and why the wheel must come from maturin: a plain `cargo build --features python` produces a library linked to libpython, which is not the shipped artifact.

## API

```python
import pipelex_tools

format_mthds(content: str, *, options: dict | None = None, max_output_bytes: int | None = None) -> dict
    # { "formatted": str, "changed": bool, "diagnostics": [Diagnostic] }

lint_mthds(content: str, *, source: str | None = None) -> dict
    # { "diagnostics": [Diagnostic] }   ([] == clean)
```

### `format_mthds`

Formats `content` with the canonical MTHDS style baked in (the effective `**/*.mthds` settings from this repo's `plxt.toml`, so server output matches what the VS Code extension writes on save). `options` is an optional dict of formatter overrides (the same keys as the CLI's `-o key=value`, e.g. `{"column_width": 100, "align_entries": False}`); it overrides any baked default.

- On a **syntax error** the input is returned unchanged: `formatted == content`, `changed == False`, and `diagnostics` carries the blocking `kind: "syntax"` error(s). It does **not** raise — malformed MTHDS is surfaced as data, never an exception.
- It **does** raise `ValueError` for a malformed *option value* (e.g. a non-numeric `column_width`): bad content never raises, a bad option does.
- `max_output_bytes` bounds the formatted document, in UTF-8 bytes. Alignment pads every row of a group to its widest row, so a document can format to far more bytes than it holds (many short keys beside one long key, or many short lines with trailing comments beside one long value). Past the budget the formatter stops building the document and raises `pipelex_tools.OutputTooLargeError`, whose `args` are `(message, max_output_bytes)`. It is deliberately not a `ValueError`, so a caller tells it apart from a malformed option. A document that fits is formatted exactly as without a budget, and `None`, the default, sets none. The budget lives in the formatter itself (`taplo::formatter::format_with_path_scopes_within`), which checks every string it builds against it, so the memory a refused format spends stays near the budget rather than near the document it would have built. A syntax error still answers with the input, whatever the budget.

```python
>>> pipelex_tools.format_mthds("a=1")
{'formatted': 'a = 1\n', 'changed': True, 'diagnostics': []}

>>> pipelex_tools.format_mthds("key = ")["diagnostics"][0]["kind"]
'syntax'
```

### `lint_mthds`

Validates `content` in stages — **syntax → semantic → schema** — short-circuiting at the first failing stage and returning that stage's diagnostics (empty == clean). `source` is an optional logical filename reserved for locators; it is accepted for API symmetry but currently a no-op.

Like `format_mthds`, it **never raises on bad content**: even a validator failure that can't be mapped to a document position is surfaced as a single location-less `kind: "schema"` diagnostic rather than an exception.

```python
>>> pipelex_tools.lint_mthds(valid_mthds)
{'diagnostics': []}

>>> [d["kind"] for d in pipelex_tools.lint_mthds(bad_mthds)["diagnostics"]]
['schema']
```

#### Nesting limit

A document may nest at most 128 levels (`taplo::parser::MAX_NESTING_DEPTH`). Every array, every inline table and every segment of a key opens one level, dotted keys and table headers included. A table-array header such as `[[a.b]]` opens one more for its array, and so does every array of tables a later header reaches through: after `[[a]]`, the header `[a.b]` lands in the last table of `a`, three levels deep. So `[pipe.x]` followed by `inputs = { notes = { concept = "Text" } }` sits seven levels deep. Content that goes deeper gets one `kind: "syntax"` diagnostic, `nesting is too deep: a document may nest at most 128 levels of arrays, inline tables and key segments`, placed on the first key or construct past the limit, and the parser skips it, a key whole, without descending into it. Both functions therefore answer with that diagnostic, `format_mthds` with the input unchanged, like any other syntax error, and the parser, the DOM, the formatter and the schema validation never go past the limit. The limit belongs to the parser, so `plxt`, the language server and `@pipelex/tools-wasm` report the same error.

#### Embedded schema only — fully offline

`lint_mthds` validates against the **embedded official MTHDS schema only** (`pipelex://mthds.schema.json`), and is provably offline: it constructs the validator with `http = None` (no client to fetch with) and calls `validate_root` with the hardcoded builtin URL directly. There is **no** code path that reaches out for another schema — no `--schema` equivalent, no catalogs, no `.taplo.toml`/`plxt.toml` associations, no external `$ref` fetching. This is what lets a server call it in a request path with no network dependency.

> Note: the builtin **URL** matters. Loading the same schema *file* via a `file://` path resolves its internal `$ref`s under a different base URI, which collapses an MTHDS pipe's `oneOf` branch errors into a single "does not match any of the allowed schemas". The library (and the extension/hook in production) always validate against the builtin `pipelex://mthds.schema.json`.

#### Discriminator-first error selection

Schema errors on pipes go through the engine's MTHDS-aware selection (`validate_mthds_pipes` in `taplo-common`): each pipe is validated against the specific blueprint its `type` names, so the diagnostics describe *that* blueprint's violations rather than the generic `oneOf` branch-ranking fallout. When the `type` names **no** known pipe type, the engine reports the discriminator mistake itself — `"X" is not one of [...]`, listing the valid pipe types and locating the offending `type` key — instead of letting the best-branch heuristic blame the pipe's legitimate fields as additional properties. This selection behavior is part of the specced surface, pinned by the workspace conformance suite (`conformance/tests/pipelex_tools/test_lint.py`).

#### Where an additional-properties error points

An "Additional properties are not allowed" diagnostic is placed on the value of each entry it names: the `"Image"` of a dotted input name written `"page.page_view" = "Image"`, or the path of a `from` in a parallel branch or beside a step's `pipe`. `NodeValidationError::text_ranges` in `taplo-common` reads the unexpected keys off the error itself, so the first and the last of its ranges both land on an offending entry, which matters because the consumers read different ends: the language server publishes the first range, while `plxt lint`'s compact printer and these bindings take the last. When the error names no entry the node holds, the range is the node's own. `mthds_additional_property_errors_point_at_the_unexpected_entry` in that module pins the per-pipe, nested and `$ref` cases.

### `Diagnostic` shape

Both functions return diagnostics with this stable shape (`location` and `range` are always present, `null` when absent):

```python
Diagnostic = {
    "kind": "syntax" | "semantic" | "schema",
    "severity": "error",          # room to grow; lint is all-errors today
    "message": str,
    "location": str | None,       # dotted instance path for schema errors (e.g. "pipe.foo.model")
    "range": {                    # None for semantic/schema errors that carry no position
        "start_offset": int, "end_offset": int,         # byte offsets
        "start_line": int, "start_col": int,            # 1-based, codespan-style
        "end_line": int, "end_col": int,
    } | None,
}
```

The line/column coordinates match the `plxt` CLI exactly. The `pipelex-api` repo owns the wire contract and `model_validate`s these.

## Type stubs (PEP 561)

`pipelex-tools-py` ships **inline type information**, so a downstream consumer (e.g. the strict-typed `pipelex-api`) gets full static typing and editor autocomplete on the two functions. Without it, `pipelex_tools` is a compiled extension that type checkers see as opaque (everything is `Any`, or mypy reports *"missing library stubs"*) — a `.pyi` is the only way to type a native module.

The stub is hand-written at `crates/pipelex-py/pipelex_tools.pyi` (alongside a `py.typed` marker). When maturin finds it, it builds the wheel as a PEP 561 **package** — `pipelex_tools/{__init__.py, __init__.pyi, py.typed, *.abi3.so}` — placing the marker inside the package where PEP 561 wants it. The import surface is unchanged: `import pipelex_tools` / `pipelex_tools.format_mthds(...)` work exactly as before, because maturin's generated `__init__.py` re-exports from the compiled submodule. (Verified: a built wheel resolves `format_mthds(...)` to `FormatResult` under mypy, and the smoke suite passes against the installed package.)

**Runtime exports vs. type-check-only symbols.** Only `format_mthds`, `lint_mthds` and the `OutputTooLargeError` exception are *runtime* exports of the compiled module. `Diagnostic`, `Range`, `FormatResult`, and `LintResult` are `TypedDict`s that exist **only in the stub** — they describe the dict shapes the two functions return, for static typing and editor autocomplete. They are *not* importable at runtime: `from pipelex_tools import FormatResult` type-checks but raises `ImportError`, so downstream code that annotates against them must import under `if TYPE_CHECKING:`. To keep the advertised surface honest, `src/python.rs`'s `#[pymodule]` defines a real runtime `__all__ = ["OutputTooLargeError", "format_mthds", "lint_mthds"]` (maturin's generated `__init__.py` propagates it up to the package via its `if hasattr(...__all__)` branch — without it the package would have *no* `__all__` at all), and the stub's `__all__` is narrowed to match (the TypedDicts stay defined in the stub for `TYPE_CHECKING` use but are omitted from `__all__`). `tests/test_smoke.py` guards both directions: the runtime `__all__` equals those three names and every name resolves, and the four TypedDicts are absent at runtime.

**The stub is a hand-maintained mirror — nothing enforces it against the Rust at compile time.** If you change the exported surface, update the stub in the same commit. The Rust definitions that feed it carry `⚠️ PUBLIC PYTHON SURFACE` / `⚠️ PUBLIC BINDING SURFACE` markers (grep for them) pointing back to the stub:

| Stub symbol | Rust source |
| --- | --- |
| `format_mthds` / `lint_mthds` signatures, `OutputTooLargeError` | `crates/pipelex-py/src/python.rs` |
| `Diagnostic`, `Range`, `kind` values | `crates/pipelex-common/src/tools/diagnostic.rs` |
| `FormatResult` (the `format_mthds` return) | `crates/pipelex-common/src/tools/format.rs` (`FormatOutcome`) |
| `LintResult` (the `lint_mthds` return) | `crates/pipelex-py/src/python.rs` (`LintOutput`) |

## Testing

The surface is covered at three levels:

1. **Rust unit** (`cargo test -p pipelex-common --features tools`) — the pure `format_mthds_impl` / `lint_mthds_impl` (which return `#[derive(Serialize)]` structs) tested without a Python interpreter, in the shared engine's home crate: every reachable diagnostic path (format known-good / syntax-error / baked-default / caller-override / line-col mapping; lint clean / syntax / semantic / schema-with-location / offline). `cargo test -p pipelex-py` additionally guards the re-export wiring.
2. **Rust parity** (`crates/pipelex-cli/tests/parity.rs`) — the in-process library output must match the shipped `plxt` binary (`plxt fmt -` / `plxt lint -`) on the `test-data/mthds` fixtures and the vendored MTHDS Test Corpus in `test-data/mthds-corpus`, so the two can't drift. It lives in `pipelex-cli` (not `pipelex-py`) because only the bin-owning crate gets `CARGO_BIN_EXE_plxt`; `pipelex-py` is a pure-Rust dev-dependency there.
3. **Python e2e from the built wheel** (`crates/pipelex-py/tests/test_smoke.py`) — `pip install pipelex-tools-py`, then exercise the *shipped* module asserting on the structured `diagnostics`. Run locally via `make pipelex-lib-smoke`, and in CI on every release OS (incl. Windows, where abi3 linking differs) by the `pypi_test_pipelex_lib` job.

## Build & release

- Dev build: `make pipelex-lib` (`cd crates/pipelex-py && maturin develop --release`), or `make pipelex-lib-smoke` to also run the Python smoke test.
- Release: bump `version` in `crates/pipelex-py/Cargo.toml`; on push to `main`, `ci.yaml`'s auto-tag step creates `pipelex-tools-py/v{version}`, which triggers the build/test/publish jobs in `releases.yaml`. The CLI release path (`plxt-cli/v*`) is entirely independent. See [`release-publishing.md`](release-publishing.md).
