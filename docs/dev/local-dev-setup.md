# Local Development Setup

How to build and install the Pipelex extension and CLI from source for local testing.

## Prerequisites

- [rustup](https://rustup.rs)
- Node.js 20+
- Yarn 4 (via corepack: `corepack enable`)
- [uv](https://docs.astral.sh/uv/), for the Python wheels only (`make env` installs it with uv's installer script when it is missing)
- A VS Code-compatible IDE (VS Code, Cursor, Windsurf, etc.)

You do not choose the Rust version: `rust-toolchain.toml` pins the release CI uses, with Clippy, rustfmt and the `wasm32-unknown-unknown` target, and rustup installs it on the first `cargo` command you run inside the repository, so your `make agent-check` lints exactly as CI does. If your rustup does not install it by itself, run `rustup toolchain install` in the repository. Why it is pinned and how the pin moves is in [`ci-and-branch-protection.md`](ci-and-branch-protection.md#the-rust-toolchain).

You do not choose the Python version either. The targets that build the Python wheels into `.venv`, such as `make pipelex-tools`, `make pipelex-lib`, `make test-all` and `make build`, first run `make env`, which creates `.venv` with uv on the interpreter that `.python-version` at the repository root names and installs `maturin` into it, and CI reads the same file. `make env` also rebuilds a `.venv` that was made on another Python, `maturin` included, so the next of those targets you run moves an older environment onto the pin. To try another version, run one of them with `PYTHON_VERSION` set, such as `PYTHON_VERSION=3.12 make test-all` (or set `UV_PYTHON`), and the next one you run without it returns `.venv` to the pin. The release jobs that test the published wheels name their own Python and do not follow this file (see [`release-publishing.md`](release-publishing.md)).

## Quick Start

```bash
# Build and install everything in one command:
make ext-install
```

This builds the WASM LSP bundle, the VS Code extension, packages it into a `.vsix`, and installs it into VS Code through its `code` CLI, or into Cursor through `cursor` when there is no `code` on the `PATH`. `make ext-uninstall` picks its target the same way.

## Makefile Targets

Run `make help` to see all targets. Here are the key ones:

| Target | Description |
|---|---|
| `make build` | Build everything (CLI + VS Code extension) |
| `make cli` | Build the `plxt` CLI binary (release mode) |
| `make ext` | Build the VS Code extension (includes WASM bundle) |
| `make vsix` | Package the extension into `editors/vscode/pipelex.vsix` |
| `make ext-install` | Build, package, and install the `.vsix` into your IDE |
| `make ext-uninstall` | Remove the extension from your IDE |
| `make test` | Run all fast tests (every Rust crate with tests + extension) and type-check the extension. Aggregates the per-package `test-*` targets |
| `make test-<package>` | Run one package's tests: `test-taplo`, `test-taplo-common`, `test-taplo-lsp`, `test-lsp-async-stub`, `test-pipelex-common`, `test-pipelex-cli`, `test-pipelex-py`, `test-ext`, `test-pipelex-lib` |
| `make test-all` | `make test` plus `test-pipelex-lib` (Python smoke test — builds the library wheel with the `maturin` that `make env` installs in `.venv`, so it's excluded from plain `make test`) |
| `make agent-check` | Local pre-push gate: everything `make check` runs except the test suites (format + lint + extension type-check + locked compilation checks for the CLI, the PyO3 bindings and WASM) |
| `make check` | Full quality gate, as CI runs it: `make agent-check` plus every test suite |
| `make clean` | Remove all build artifacts |

`make vsix` runs the `@vscode/vsce` in the extension's own devDependencies (`yarn vsce package`), so packaging needs no global install and every machine packages with the same pinned version. One of vsce's dependencies, `keytar`, is a native module it loads only to read a stored publisher token; its build is disabled through `dependenciesMeta` in `editors/vscode/package.json` so a cold `yarn install` never compiles it. Nothing we run needs it — `vsce package` does not touch the credential store, and CI publishes with an explicit token.

## Checks before a pull request

In this public repository the test suites run in CI, not on an agent's laptop. Before each push, run `make agent-check`, which is every step of `make check` except the tests, after `corepack enable && yarn install --immutable` in `editors/vscode`. While writing or debugging, run only the tests you are iterating on: one `make test-<package>`, one test file or one test. Then push, open the pull request as a draft, and let `check.yml` (`make check`) and `test-all.yml` (`make test-all`) run on it: they run on every pull request into `dev` or `main`, drafts included, and the draft's green CI is the validation for the merge. A release pull request into `main` adds `ci.yaml` (MSRV, the e2e wheel, `toml-test`) and the `releases.yaml` packaging rehearsal, and its green CI is the gate before the release merges. [`ci-and-branch-protection.md`](ci-and-branch-protection.md) describes each workflow.

## Step-by-Step Guide

### 1. Build and install the extension

```bash
make ext-install
```

If no CLI is detected automatically, install the `.vsix` manually:

1. Run `make vsix`
2. In your IDE: **Extensions** sidebar > `...` menu > **Install from VSIX...**
3. Select `editors/vscode/pipelex.vsix`
4. Reload the window

### 2. Build the CLI (optional)

The extension ships with a bundled WASM-based language server, so the CLI is not required. However, you can build and use the native `plxt` binary for better performance or for command-line usage:

```bash
make cli
```

The binary is at `target/release/plxt`. To use it with the extension instead of the bundled WASM server:

1. Add `target/release/` to your `PATH`, or copy the binary somewhere in your `PATH`
2. In your IDE settings, set `pipelex.server.bundled` to `false`
3. The extension will find `plxt` in your `PATH` and run `plxt lsp stdio`

### 3. Verify it works

Open a `.toml` or `.mthds` file. You should see:

- Syntax highlighting for TOML and MTHDS files
- Semantic tokens (pipe types, concept names, data variables in MTHDS)
- TOML formatting (right-click > Format Document)
- TOML validation diagnostics

### Iterating on changes

After modifying Rust or TypeScript source, rebuild and reinstall:

```bash
make ext-install
```

Then reload your IDE window (**Developer: Reload Window** from the command palette, or `Cmd+Shift+P` > "Reload Window").

### Using the Extension Development Host

For faster iteration without packaging a `.vsix` each time, use the VS Code Extension Development Host:

1. Open the repo in your IDE
2. Press `F5` (or **Run > Start Debugging**)
3. Select **Extension Development Host** if prompted
4. A new IDE window opens with the extension loaded from source

Changes to TypeScript require `cd editors/vscode && yarn build` then relaunch. Changes to Rust/WASM require rebuilding the LSP bundle first: `cd js/lsp && yarn build`.

### Type-checking the extension

The extension's build pipeline is entirely esbuild-based (rollup + `rollup-plugin-esbuild` for the node/browser bundles, a direct `esbuild.buildSync` for the webview, vitest for tests). esbuild strips types per file and never type-checks, so neither `make ext` nor `yarn test` catches a type error — the host↔webview message protocol and the cross-repo GraphSpec contract are exactly the surface that benefits from static checking.

`yarn typecheck` (from `editors/vscode`) closes that gap with a standalone `tsc --noEmit`:

```bash
cd editors/vscode && yarn typecheck
```

It runs against `tsconfig.typecheck.json`, a separate config that extends the esbuild build `tsconfig.json` and overrides only what standalone `tsc` needs — `DOM`/`DOM.Iterable` libs (for `window`/`document`/`Worker`/`self`) and `moduleResolution: bundler` (to follow `@pipelex/mthds-ui`'s subpath `exports`, like esbuild does natively). The base build config is left untouched. The gate runs as part of `make agent-check`, `make test` and `make check`, and in CI, so a type error can't merge. It runs in full `strict` mode, set only in `tsconfig.typecheck.json` — the base build `tsconfig.json` stays at `strict: false` per the fork rule, since the esbuild build strips types per file and never type-checks, so strictness belongs solely in the gate.

## Uninstalling

```bash
make ext-uninstall
```

Or manually: **Extensions** sidebar > find "Pipelex" > **Uninstall**.
