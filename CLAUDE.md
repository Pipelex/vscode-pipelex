# CLAUDE.md

## Project Overview
Fork of [tamasfe/taplo](https://github.com/tamasfe/taplo) (TOML toolkit) extended with MTHDS (the language for AI methods) support.
Polyglot monorepo: Rust workspace + TypeScript VS Code extension + JS npm packages.
Publishes two PyPI packages from separate `pyproject.toml` files:
- `pipelex-tools`: native `plxt` CLI, published from the repo-root `pyproject.toml`
- `pipelex-tools-py`: importable Python library (`import pipelex_tools`), published from `crates/pipelex-py/pyproject.toml`

## Upstream Taplo Code: OK to Change, but Always Say So
**By default, existing taplo upstream features and behavior are kept as-is** — our work is chiefly focused on **adding** features for MTHDS files and the Pipelex VS Code extension, and changes must not regress existing TOML support. It **is** OK to modify upstream taplo code (`taplo`, `taplo-cli`, `taplo-common`, `taplo-lsp`, `taplo-wasm`, `lsp-async-stub`) when the work calls for it — bug fixes, extension points, behavior we genuinely want changed. But **whenever upstream code changes, you must tell the developer it happened**: name the upstream crate/file, what changed, and why — in your summary and in the PR description. (Rule relaxed 2026-07-13; upstream edits previously required prior approval.)

## Repository Structure

### Upstream Taplo crates
- `crates/taplo/` - Core Rust library (parser, formatter, DOM)
- `crates/taplo-cli/` - Upstream CLI tool (binary: `taplo`)
- `crates/taplo-lsp/` - Language server (IDE-agnostic)
- `crates/taplo-common/` - Shared utilities (schemas, config)
- `crates/taplo-wasm/` - WASM bindings (target: wasm32-unknown-unknown)
- `crates/lsp-async-stub/` - Async LSP framework

### Pipelex-specific crates
- `crates/pipelex-cli/` - **Our CLI** (binary: `plxt`). Thin wrapper around `taplo-cli` that adds Pipelex config discovery (`.pipelex/plxt.toml` or `plxt.toml` first, then `.taplo.toml` fallback) and wraps LSP with `MthdsEnvironment`. Delegates all standard commands (format, lint, get) to taplo-cli unchanged.
- `crates/pipelex-common/` - Pipelex shared utilities (includes `MthdsEnvironment` for config discovery)

### VS Code extension & other
- `editors/vscode/` - VS Code extension (TypeScript)
- `editors/vscode/src/pipelex/` - MTHDS-specific extension code
- `editors/vscode/src/syntax/mthds/` - MTHDS grammar generator (generates mthds.tmLanguage.json)
- `js/` - npm packages (@taplo/core, @taplo/cli, @taplo/lib, @taplo/lsp)
- `test-data/` - Test fixtures for TOML/MTHDS parsing
- `test-data/mthds/` - MTHDS grammar test fixtures
- `test-data/mthds-corpus/` - vendored copy of the MTHDS Test Corpus, owned by `pipelex` and synced by the workspace's `mthds-corpus-sync` skill. **Never edit it here** — fix the entry upstream and re-sync. Deliberately outside `test-data/mthds/`, which the wasm suite snapshot-pins

## Makefile Targets
- `make ext` - **Full extension rebuild**: compiles Rust → WASM → JS bundle (`ext-deps`), then builds the VS Code extension. Run this after any Rust LSP change to test in the Extension Host.
- `make cli` - Build the `plxt` CLI binary (release mode)
- `make vsix` - Package the extension into a `.vsix` file (runs `ext` first)
- `make ext-install` - Build, package, and install the `.vsix` into VS Code (Cursor only when there is no `code` CLI)
- `make ext-uninstall` - Uninstall the extension from the IDE
- `make test` - Run all fast tests (every Rust crate that has tests + VS Code extension vitest) and type-check the extension (`yarn typecheck`). It aggregates the per-package `test-*` targets below.
- `make test-<package>` - Run one package's tests in isolation. One target per package that has a test suite: `test-taplo`, `test-taplo-common`, `test-taplo-lsp`, `test-lsp-async-stub`, `test-pipelex-common`, `test-pipelex-cli`, `test-pipelex-py` (Rust side), `test-ext` (extension tsc + vitest), and `test-pipelex-lib` (builds the Python wheel via maturin, then runs the `pipelex_tools` smoke test).
- `make test-all` - `make test` **plus** `test-pipelex-lib`. The Python smoke test is kept out of plain `make test` because it needs `uv` + a `maturin` release build; `test-all` is the run-absolutely-everything target. (`make pipelex-lib-smoke` remains as an alias for `test-pipelex-lib`.)
- `make check` - **Full quality gate**, as CI runs it: `make agent-check` followed by every crate and extension test suite (via `make test`). It is CI's gate (`check.yml`); in this public repository an agent does not run it locally (see below).
- `make agent-check` - **Local pre-push gate**: everything `make check` runs except the test suites — `check-no-local-deps`, fmt check (Rust + `plxt fmt --check`), Clippy (`-D warnings`, workspace plus the feature-on `pipelex-py` and `pipelex-common`), the extension `tsc` type-check (`make typecheck-ext`), and the `--locked` compile checks for the CLI, the PyO3 bindings and every WASM crate (`make check-compile`). Needs `corepack enable && yarn install --immutable` in `editors/vscode` first, like `make check`.
- `make clean` - Remove all build artifacts (cargo, JS dist, VSIX)
- `make sync-grammar` - Copy MTHDS TextMate grammar to the website repo

**Tests run in CI, not on the laptop.** In this public repository an agent never runs the whole suite locally (`make check`, `make test`, `make test-all`): it runs `make agent-check` before every push, plus a focused run of the tests it is iterating on (one `make test-<package>`, one test file, one test), pushes, opens the pull request as a draft, and relies on the CI run GitHub starts on the draft. `check.yml` (`make check`) and `test-all.yml` (`make test-all`) run on every pull request into `dev` or `main`, drafts included, and the draft's green CI is the validation for the landing. A release follows the same rule: the release pull request's CI, which adds `ci.yaml` (MSRV, the e2e wheel, `toml-test`) and the `releases.yaml` packaging rehearsal, is the gate before its merge.

## Other Build Commands
- `cargo test -p taplo` - Run core Rust tests
- `cargo test` - Run all Rust tests
- `cargo check -p taplo-wasm --target wasm32-unknown-unknown` - Check WASM compilation
- `taplo fmt --check --diff` - Check TOML formatting (project dogfoods taplo)
- `cargo run -- fmt --check` - Check formatting via built binary
- `cd editors/vscode && yarn test` - Run semantic token provider tests (vitest)

## Key Technical Details
- **Rust MSRV**: 1.88, declared once as the workspace `rust-version` (`ci.yaml`'s MSRV jobs check every workspace crate against it)
- **Rust toolchain**: `rust-toolchain.toml` pins the release used locally and by every workflow, so never add `rustup update` to a workflow; the weekly `rust-canary.yml` runs `make check` on the latest stable, and a red canary means moving the pin in its own PR. Select another toolchain with `RUSTUP_TOOLCHAIN`, never `rustup default`, which the file outranks (`docs/dev/ci-and-branch-protection.md#the-rust-toolchain`).
- **VS Code engine**: ^1.90.0
- **Package manager**: Yarn 4 (via corepack)
- **Main branch**: `main`
- **Rust formatter**: rustfmt (config in `rustfmt.toml`)
- **Clippy**: runs with `-D warnings` in `make agent-check` (and so in `make check`). Notably, `#[cfg(test)] mod tests` must be the **last item** in any Rust file (`items_after_test_module` lint).
- **TOML formatter**: taplo (config in `taplo.toml`)
- **No ESLint/Prettier** for TypeScript code in editors/vscode
- **GitHub organization**: Pipelex (repo: `Pipelex/vscode-pipelex`)
- **Upstream remote**: `tamasfe/taplo` (read-only, for syncing upstream changes only)
- **`gh` CLI**: Always target our repo explicitly (`--repo Pipelex/vscode-pipelex` or equivalent) — do not rely on implicit repo detection, which may resolve to upstream

## MTHDS Language
- MTHDS files use `.mthds` extension
- **Concept reference syntax:** Concept names in string values (e.g. `output = "..."`, `refines = "..."`, input values) can have an optional domain prefix (`domain.ConceptName`) and/or multiplicity suffix (`ConceptName[]` for indefinite, `ConceptName[5]` for specific count). When resolving references, strip both to get the bare concept name for DOM lookup.
- Grammar generated by `editors/vscode/src/syntax/mthds/` (run `yarn build:syntax`)
- **Generated grammar:** `mthds.tmLanguage.json` — produced by the generator, do not hand-edit
- **Static injection wrappers:** `mthds.frontmatter.tmLanguage.json` and `mthds.markdown.tmLanguage.json` — hand-edited files that delegate to `source.mthds` (same pattern as upstream `toml.frontmatter.tmLanguage.json` / `toml.markdown.tmLanguage.json`)
- Semantic tokens: mthdsConcept, mthdsPipeType, mthdsDataVariable, mthdsPipeName, mthdsPipeSection, mthdsConceptSection, mthdsModelRef
- MTHDS extension code lives in `editors/vscode/src/pipelex/`

## LSP Handler Architecture (crates/taplo-lsp)
- **Reference resolution:** `handlers/mthds_resolution.rs` is the shared module for resolving pipe/concept references from cursor position. Used by both `goto_definition.rs` and `hover.rs`. Contains `resolve_reference()`, `ReferenceKind`, `ResolvedReference`, and helpers.
- **Handler tests:** `handlers/tests/` — tests call resolution functions directly (not full LSP roundtrips). Shared helpers (`parse_and_query`, `offset_inside_string`, `offset_inside_string_after`) live in `tests/mod.rs`. Test fixtures live in `test-data/mthds/<feature>/`.
- **MTHDS hover:** For `.mthds` files, hover on reference fields shows rich content (type, description, inputs, output for pipes; description, refines, fields for concepts). Falls through to schema-based hover for non-reference strings.
- **Input slots have two forms, and depth tells them apart.** MTHDS declares a slot as either `notes = "Text"` (string form) or `notes = { concept = "Text", hints = { intent = "prose" } }` (expanded form), and the concept is a reference in both. `is_input_slot_concept` reads the chain of inline-table entry keys containing the token and accepts exactly `[<slot>, inputs]` and `[concept, <slot>, inputs]` — never a wider ancestor search, which would also reach `inputs` from a `hints` value and offer goto-definition on a presentation hint. Depth decides and not the key name, so `inputs = { concept = "Text" }` stays a slot called `concept`. The semantic-token provider recognises the same two forms textually, by brace depth. See `docs/features/goto-definition.md` and `docs/features/semantic-tokens.md`.

## Graph Rendering (ReactFlow)

The extension includes a webview panel that renders method/pipe graphs using ReactFlow. Since the static-first flow, the **GraphSpec is built statically in the extension host** by `@pipelex/mthds-ui`'s static-graph module (`buildStaticGraphSpecFromToml` over the bundle's raw `.mthds` text, primary file first by mthds-ui's shared `orderMthdsSources` rule) and rendered immediately — the configured validation backend (the Pipelex API by default, on `https://api.pipelex.com`, or the `pipelex-agent` CLI when `pipelex.backend` is `cli`) runs only in the background for the **verdict** (the CLI is never invoked with `--view`), which drives a validation widget in the graph toolbar (states: validating / valid / invalid / error / unvalidated; hidden for graphspec-json views). `unvalidated` is what a static graph is until a verdict lands, so it is the state whenever nothing validates the method — `pipelex.validation.enabled` off (no backend run at all), a declined remote send, or an on-save validation skipped because another tool reported errors — and never `error`, which means a validator was asked and failed (a missing API key or CLI included). An invalid bundle keeps its (static) graph on screen — the errors live in the widget's dropdown with click-to-navigate; full-page message views remain only for pre-graph failures (unreadable files, missing webview assets, invalid graphspec JSON). Issues that target a pipe also decorate the graph nodes (severity ring + count badge, fold roll-up, badge↔panel navigation): the rendering lives in `@pipelex/mthds-ui`; the extension only fills each issue's `pipeRef`/`nodeId` target — targeting is **domain-qualified** (`domain_code.pipe_code`, never a bare code): the validator's verdict arrives as MTHDS problem items, which name a pipe by its bare code (`location.pipe`) and carry no domain, so `problemItemsToIssues` builds the ref from that code and the domain `resolveErrorLocations` found for it without guessing (the file the item names, or a declaration scan only one domain answers), and otherwise qualifies the code through the static graphspec's `pipe_registry` only when exactly one domain declares that code (ambiguous codes stay panel-only — never guess); static diagnostics get their targets from the mthds-ui mapper (`Diagnostic.domain_code`). The same domain constrains static-issue navigation in `bundleResolution`. How both backends read problem items, the only verdict shape the extension reads (from pipelex 0.90.0, which is also the `pipelex-agent` floor), is in `docs/features/validation-backends.md`. See `docs/features/method-graph.md` for the full flow, the per-state issue-list policy, and the `setValidationStatus` message.

### Extension-side code
- `editors/vscode/src/pipelex/graph/methodGraphPanel.ts` — webview panel manager (extension host); builds the static GraphSpec, drives the validation widget, builds the `setData` config payload
- `editors/vscode/src/pipelex/graph/validationStatus.ts` — pure helpers for the widget: issue mappers (validator problem items / backend failures → widget issues), static-diagnostic context parsing
- `editors/vscode/src/pipelex/graph/graphConfig.ts` — resolves render config (edge type, layout, theme) from `~/.pipelex/pipelex.toml` + VS Code settings
- `editors/vscode/src/pipelex/graph/webview/adapter.ts` — webview entry; mounts `@pipelex/mthds-ui`'s `GraphViewer` (the actual ReactFlow renderer) and bridges VS Code messages. Bundled to `graph.js`.
- `editors/vscode/src/pipelex/graph/webview/graph.html` — webview HTML template
- `editors/vscode/src/pipelex/graph/webview/graph.css` — host-side webview chrome / VS Code theme detection (the graph's node/edge colors come from the renderer, not here)

### Theming (light/dark)
The `GraphViewer` from `@pipelex/mthds-ui` **owns the palette**: it applies the full light or dark token set (`getPaletteForTheme(theme)`) as inline styles on its full-bleed `.react-flow-container`, and the in-graph toolbar's theme button toggles it. The host therefore drives the theme through GraphViewer's theme props and **must never send `config.paletteColors`**: GraphViewer merges that *over* the theme palette (`{ ...themePalette, ...overrides }`), which pins node/edge colors to one theme and silently breaks the light/dark toggle.

`config.theme` is the theme *mode* (`'system' | 'dark' | 'light'`), not a resolved color. It defaults to `'system'` (follow the active VS Code color theme); `pipelex.graph.theme` (`auto`/`dark`/`light`) pins it. Because the webview's own `prefers-color-scheme` is unreliable, the host also injects the resolved binary theme via GraphViewer's `systemTheme` prop (carried on the `setData` `config` and extracted in `adapter.ts`). When the user switches VS Code between a light and dark theme, `methodGraphPanel.onColorThemeChanged` (wired to `vscode.window.onDidChangeActiveColorTheme`) posts a lightweight `{ type: 'setSystemTheme', systemTheme }` message; the adapter re-renders with the new `systemTheme` prop so a `'system'`-mode graph repaints live without re-running analysis or resetting the viewport. A manual in-graph theme pin survives the switch because GraphViewer ignores `systemTheme` unless its mode is `'system'`.

**Persisting the in-graph toggle.** The in-graph theme button is itself a control over `pipelex.graph.theme` — there is one source of truth, not a second hidden store. GraphViewer reports every mode change through its `onThemeChange(mode, resolvedTheme)` callback; `adapter.ts` forwards only a genuine *mode* change (deduped against the host-seeded `config.theme`, so an environment-driven `'system'` re-resolve is not mistaken for a user pick) as a `{ type: 'themeModeChanged', mode }` message. `methodGraphPanel.persistThemeMode` maps the renderer mode onto the setting enum (`'system'`→`auto`, else verbatim) and writes it via `config.update`. **The writer must mirror the reader's scope.** `resolveGraphConfig` reads `pipelex.graph.theme` through `getConfiguration('pipelex')` with **no resource**, and the setting is contributed with **`scope: "window"`** — as are `graph.edgeType`, `graph.toolbarPosition` and `graph.style`, i.e. every setting `resolveGraphConfig` reads unscoped (`direction`/`showControllers`/`foldMode` are read *with* the URI and stay `resource`; a scope-invariant test in `settingScopes.test.ts` guards this pairing). `window` scope is settable at user/workspace level but **not** per folder, so a `workspaceFolderValue` can never exist — the unscoped read effectively resolves `workspaceValue ?? globalValue` (the `workspaceFolderValue ?? …` term in the theme inspect is consequently always-undefined dead code, kept only for symmetry). `persistThemeMode` therefore writes through `writeGraphSetting`, which also uses the unscoped accessor and targets `Workspace` (when a workspace value already exists, so the toggle "sticks") or otherwise `Global` — **never `WorkspaceFolder`**: the unscoped reader could not see it, and `window` scope makes VS Code reject a folder-target write outright. The no-op guard compares against the *effective* value **including the contributed `auto` default** (`workspaceValue ?? globalValue ?? defaultValue`): toggling to `'system'` while nothing is explicitly set is a no-op, so it does not pin an explicit `auto` that would clobber a `pipelex.toml` `style.theme`. A *non-default* toggle (dark/light, or system over an existing explicit value) does write an explicit `pipelex.graph.theme`, which then overrides any toml `style.theme` — intended, since it's a deliberate user action. The only config-change listener for the graph is scoped to `pipelex.graph.toolbarPosition` (see "Live update on settings change" above); it does **not** react to `pipelex.graph.theme`, so persisting a theme toggle never re-renders or resets the live viewport — the value is picked up by `resolveGraphConfig` on the next open / restart.

**The graph style follows the same arrangement.** `pipelex.graph.style` (`detailed` | `simple`, default `detailed`, no toml source) seeds `config.graphStyle`; the adapter passes `styleMenu: true`, forwards a menu pick as `{ type: 'graphStyleChanged', style }` (deduped against the host-seeded `config.graphStyle`), and `methodGraphPanel.persistGraphStyle` writes it through the same `writeGraphSetting`. The host's `GRAPH_STYLE_IDS` mirrors mthds-ui's registry; `graphStyleSetting.test.ts` holds it, the setting's enum and the registry equal, so a style added upstream fails the bump that brings it in. See `docs/features/method-graph.md#graph-styles`.

### Toolbar position

The GraphViewer's built-in floating toolbar (direction menu, fold/expand, zoom, full screen, theme) is anchored via the `pipelex.graph.toolbarPosition` setting (eight anchors: `top-left` … `center-right`, default `top-right`). Unlike `theme`, there is **no** `pipelex.toml` source — pipelex's `reactflow_config` has no toolbar key — so the VS Code setting is the only source. Like the other `resolveGraphConfig`-group settings (`theme`, `edgeType`), it is **`window`-scoped** — read unscoped, so it is settable at user/workspace level but never per folder; declaring it `resource` would advertise a folder override the reader silently ignores. `resolveGraphConfig` reads it (guarded by `isToolbarPosition`, falling back to `top-right` on a malformed value) into `GraphRenderConfig.toolbarPosition`; `methodGraphPanel.sendGraphspecToWebview` forwards it on the `setData` `config` payload, and GraphViewer reads `config.toolbarPosition` reactively on every render. The toolbar has no in-graph "move me" control, so nothing is persisted back (contrast the theme toggle above).

**Live update on settings change.** `methodGraphPanel` registers a `vscode.workspace.onDidChangeConfiguration` listener scoped (via `affectsConfiguration('pipelex.graph.toolbarPosition')`) to *only* that key — so it never fires for theme writes and leaves the theme-persistence reasoning below untouched. When the setting changes and a graph is live (`panel` open + `webviewReady`), `onToolbarPositionChanged` re-resolves through `resolveGraphConfig` (so the live path applies the identical guard + default as the initial send) and posts a lightweight `{ type: 'setToolbarPosition', toolbarPosition }` message. The adapter updates only `config.toolbarPosition` and re-renders; because GraphViewer resolves the anchor reactively, the toolbar moves immediately without re-running analysis or resetting the viewport — exactly the `setSystemTheme` pattern. The adapter passes `toolbarButtons` every button but Download as image, which the webview's Content-Security-Policy breaks (`docs/features/method-graph.md#the-toolbars-buttons`). Other graph settings (`edgeType`/`direction`/`foldMode`) still have no live listener and take effect on the next open/refresh.

### Key cross-repo dependency
When modifying graph rendering, always consult `../pipelex/pipelex/graph/graphspec.py` to understand the GraphSpec data model (node types, edge types, metadata) that the extension must consume. Changes to graphspec.py in pipelex directly affect the JSON the extension receives.

## Don't Edit
- `Cargo.lock` - Auto-generated by cargo
- `mthds.tmLanguage.json` / `toml.tmLanguage.json` - Generated TextMate grammars (edit source generators instead). Note: the `*.frontmatter.tmLanguage.json` and `*.markdown.tmLanguage.json` files are static wrappers and may be edited directly.
- `node_modules/` and `target/` - Build artifacts

## CI/CD
- **Branching:** feature branches PR into `dev`; `dev` (via `release/*`) feeds `main`. Both `dev` and `main` carry a ruleset (classic branch protection is gone — `branches/{dev,main}/protection` answering `Branch not protected` is expected).
  - **PR base by branch type:** a `release/*` branch targets **`main`** (that merge is what triggers auto-tagging + publishing). Every other branch targets **`dev`**. Don't open a release PR into `dev` — it lands the version bump without publishing.
  - **The base decides the merge method, and the ruleset enforces it:** `dev` accepts **only a squash**, `main` **only a merge commit**. Rebase merging is off. GitHub refuses the wrong method rather than honouring it, so don't pass `--squash` to a release PR.
- **PR quality gate (required, Makefile-driven, so CI runs the same targets a developer can run; locally an agent runs only `make agent-check` and focused tests):**
  - `check.yml` → runs `make check` (fmt + clippy + crate/extension tests + locked compile checks, incl. both WASM crates)
  - `test-all.yml` → runs `make test-all` (every fast suite + the Python library smoke test)
  - Both trigger on PRs into `main`+`dev` and are the **required status checks** named by the `dev` and `main` rulesets — pinned to the GitHub Actions app, non-strict on `dev`, **strict on `main`** (a release PR must be up to date with `main`). Both rulesets require a PR with **0 approvals**, require thread resolution, and block force-push/deletion; `pipelex-staff` bypasses them (that's how the post-release `main`→`dev` push lands). `release/v*` blocks force-push only. The workflows' `branches:` filter must track the ruleset'd branches. **The check names live only in the ruleset** — the workspace policy carries every other field but reads these off GitHub, so renaming a gate job means renaming the required check in the same move. See `docs/dev/ci-and-branch-protection.md`.
- `ci.yaml` — what the make gates don't cover: release auto-tagging (push to `main`), the e2e `pipelex-tools-py` wheel build/install, `toml-test` conformance, and MSRV (1.88) builds. Triggers on push/PR to `main` **only** (gates the `dev`→`main` boundary, not every feature PR). Not required checks.
- Releases: `releases.yaml` — PyPI, VS Code Marketplace, Open VSX
- Auto-tagging via inline shell in `ci.yaml`
- **Enterprise allowlist:** the Pipelex enterprise runs only GitHub-owned actions and the third-party patterns in `github-manager`'s `enterprise/actions.tf`. This repo's workflows use `Swatinem/rust-cache`, `PyO3/maturin-action` and `pypa/gh-action-pypi-publish`, each SHA-pinned. See `docs/dev/release-publishing.md`.
- **When adding a new third-party action:** either replace it with inline shell, or add its `owner/repo@*` pattern to `enterprise/actions.tf` through a pull request in `github-manager`, and SHA-pin it in the workflow.
