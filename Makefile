.DEFAULT_GOAL := help
SHELL := /bin/bash
.SHELLFLAGS := -eu -o pipefail -c

# Nothing a target runs reports anonymous usage statistics or touches the
# developer's own ~/.mthds/usage-stats/: the gates format and lint this repository
# with the `plxt` they build, through $(PLXT), which runs it in a throwaway home
# under target/tmp (plxt migrates the legacy `mthds` opt-out into its home even when
# statistics are off), and the test suites isolate every run they start themselves
# (docs/features/usage-statistics.md#debugging-and-tests).
export DO_NOT_TRACK := 1
PLXT_HOME := $(CURDIR)/target/tmp/plxt-make-home
# Cargo and rustup keep their real homes; only the `plxt` that cargo runs gets the
# throwaway one. `--locked`, like every cargo command the gates run, so a stale
# Cargo.lock fails the gate rather than being rewritten by it.
PLXT = mkdir -p "$(PLXT_HOME)" && env CARGO_HOME="$${CARGO_HOME:-$$HOME/.cargo}" RUSTUP_HOME="$${RUSTUP_HOME:-$$HOME/.rustup}" HOME="$(PLXT_HOME)" USERPROFILE="$(PLXT_HOME)" cargo run --locked --bin plxt --

# ── Paths ────────────────────────────────────────────────────────────────────

GRAMMAR_SRC       := editors/vscode/mthds.tmLanguage.json
WEBSITE_DIR       := ../pipelex-website-2
WEBSITE_SHIKI_DIR := $(WEBSITE_DIR)/src/lib/shiki
GRAMMAR_DST       := $(WEBSITE_SHIKI_DIR)/mthds.tmLanguage.json

MTHDS_SCHEMA_URL  := https://mthds.ai/mthds_schema.json
MTHDS_SCHEMA_FILE := crates/taplo-common/schemas/mthds_schema.json

# note that editors/vscode has its own package.json, yarn.lock, node_modules
EXT_DIR           := editors/vscode

JS_LSP_DIR        := js/lsp
JS_TOOLS_WASM_DIR := js/tools-wasm
VSIX              := $(EXT_DIR)/pipelex.vsix
VIRTUAL_ENV       := $(CURDIR)/.venv

# The interpreter is the one .python-version names, unless PYTHON_VERSION or UV_PYTHON asks for another.
# Exporting it hands the same version to every uv command, so `uv sync` never rebuilds .venv on the pin.
PYTHON_VERSION ?= $(or $(UV_PYTHON),$(shell cat .python-version))
export UV_PYTHON := $(PYTHON_VERSION)

# ── Targets ──────────────────────────────────────────────────────────────────

.PHONY: help sync-grammar s update-schema up
.PHONY: build cli pipelex-tools pipelex-lib pipelex-lib-smoke env lock ext ext-deps lsp-types tools-wasm ext-install ext-uninstall vsix clean check agent-check check-compile typecheck-ext check-no-local-deps fmt-check fmt lint plxt-lint docs setup-hooks
.PHONY: test test-all test-taplo test-taplo-common test-taplo-lsp test-lsp-async-stub test-pipelex-common test-pipelex-cli test-pipelex-py test-pipelex-tools-wasm test-tools-wasm-js test-ext test-pipelex-lib
.PHONY: use-local use-npm ul un

help: ## Show this help
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | \
		awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-20s\033[0m %s\n", $$1, $$2}'

# ── Build ────────────────────────────────────────────────────────────────────

build: cli pipelex-tools pipelex-lib tools-wasm ext ## Build everything (CLI + Python CLI/library wheels + @pipelex/tools-wasm + VS Code extension)

cli: ## Build the plxt CLI (release mode)
	cargo build -p pipelex-cli --release
	@echo "Binary: target/release/plxt"

# No `uv sync` runs here to move an existing .venv onto the requested version, so
# `env` does it: it rebuilds a .venv whose interpreter is not the X.Y or X.Y.Z that
# PYTHON_VERSION names (or that no longer runs), and leaves one alone otherwise. A
# request that is not a plain version number, such as `pypy@3.10`, keeps the
# existing .venv. Either way it then makes sure .venv holds `maturin` at the floor
# `crates/pipelex-py/pyproject.toml` names, which the wheel targets run from it: a
# new or rebuilt .venv has none, a kept one may hold a maturin too old to set
# PYO3_BUILD_EXTENSION_MODULE, which PyO3 0.29 needs to leave libpython unlinked,
# and a `maturin` outside it, such as a pyenv shim, follows .python-version too and
# may not exist on the version the pin moves to.
ENV_PYTHON_MATCHES = "$(VIRTUAL_ENV)/bin/python" -c 'import re, sys; want = sys.argv[1]; got = ".".join(map(str, sys.version_info[: want.count(".") + 1])); sys.exit(bool(re.fullmatch(r"[0-9]+(\.[0-9]+)*", want)) and got != want)' "$(PYTHON_VERSION)"

env: ## Create the Python virtual env on PYTHON_VERSION (from .python-version) with maturin, rebuilding one made on another Python
	@command -v uv >/dev/null 2>&1 || { \
		echo "uv not found – installing latest …"; \
		curl -LsSf https://astral.sh/uv/install.sh | sh; \
	} && \
	export PATH="$$HOME/.local/bin:$$PATH" && \
	if [ ! -d "$(VIRTUAL_ENV)" ]; then \
		echo "Creating Python virtual env in \`$(VIRTUAL_ENV)\`"; \
		uv venv "$(VIRTUAL_ENV)" --python $(PYTHON_VERSION); \
	elif ! $(ENV_PYTHON_MATCHES) 2>/dev/null; then \
		echo "Rebuilding Python virtual env in \`$(VIRTUAL_ENV)\` on Python $(PYTHON_VERSION)"; \
		uv venv --clear "$(VIRTUAL_ENV)" --python $(PYTHON_VERSION); \
	fi && \
	uv pip install --quiet --python "$(VIRTUAL_ENV)" 'maturin>=1.9.4'

pipelex-tools: env ## Build and install the pipelex-tools CLI wheel (native plxt binary, dev)
	@. "$(VIRTUAL_ENV)/bin/activate" && maturin develop --release

pipelex-lib: env ## Build and install the pipelex-tools-py Python library (import pipelex_tools, dev)
	@. "$(VIRTUAL_ENV)/bin/activate" && cd crates/pipelex-py && maturin develop --release

lock: ## Update Cargo.lock after version bumps
	cargo update --workspace

ext-deps: ## Build the @pipelex/lsp WASM bundle (prerequisite for ext)
	cd $(JS_LSP_DIR) && yarn install && yarn build

lsp-types: ## Emit @pipelex/lsp type declarations only (fast, no WASM) for the typecheck gate
	cd $(JS_LSP_DIR) && yarn install && yarn build:types

tools-wasm: ## Build the @pipelex/tools-wasm package (WASM + JS bundle, debug; RELEASE=true for the release artifact)
	cd $(JS_TOOLS_WASM_DIR) && yarn install && yarn build

ext: ext-deps ## Build the VS Code extension
	cd $(EXT_DIR) && yarn install && yarn build

vsix: ext ## Package the extension into a .vsix file
	cd $(EXT_DIR) && yarn vsce package -o pipelex.vsix --no-dependencies
	@echo "VSIX: $(VSIX)"

# ── Install / Uninstall ─────────────────────────────────────────────────────

ext-install: vsix ## Install the .vsix into VS Code (or Cursor when there is no `code` CLI)
	@if command -v code >/dev/null 2>&1; then \
		echo "Installing into VS Code…"; \
		code --install-extension $(VSIX); \
	elif command -v cursor >/dev/null 2>&1; then \
		echo "Installing into Cursor…"; \
		cursor --install-extension $(VSIX); \
	else \
		echo "ERROR: No VS Code-compatible CLI found (tried: code, cursor)."; \
		echo "Install manually: open your IDE → Extensions → ⋯ → Install from VSIX → $(VSIX)"; \
		exit 1; \
	fi

ext-uninstall: ## Uninstall the extension from VS Code (or Cursor when there is no `code` CLI)
	@if command -v code >/dev/null 2>&1; then \
		code --uninstall-extension Pipelex.pipelex 2>/dev/null || true; \
	elif command -v cursor >/dev/null 2>&1; then \
		cursor --uninstall-extension Pipelex.pipelex 2>/dev/null || true; \
	fi
	@echo "Done. Restart your IDE to complete removal."

# ── Test / Check ─────────────────────────────────────────────────────────────

fmt: ## Format Rust source and TOML/MTHDS files
	cargo fmt
	$(PLXT) fmt

fmt-check: ## Check Rust and TOML/MTHDS formatting
	cargo fmt --check
	$(PLXT) fmt --check --diff

lint: ## Run Clippy on the workspace
	cargo clippy --workspace --all-targets --locked -- -D warnings
	# The PyO3 glue in pipelex-py is `#[cfg(feature = "python")]`-gated, so the
	# workspace clippy above (feature off) never sees it. Lint it feature-on too,
	# `--locked` so this is also the lockfile gate for the pyo3/pythonize subgraph.
	cargo clippy -p pipelex-py --features python --locked --all-targets -- -D warnings
	# The shared lint/format engine in pipelex-common is `tools`-feature-gated,
	# so the workspace clippy never sees it either. Lint it feature-on.
	cargo clippy -p pipelex-common --features tools --locked --all-targets -- -D warnings

plxt-lint: ## Lint TOML/MTHDS files with plxt
	$(PLXT) lint

# One target per package that has a test suite. `make test` runs the fast
# native + extension suites; `make test-all` additionally builds the Python
# library wheel and runs its smoke test (needs uv + maturin).

test: test-taplo test-taplo-common test-taplo-lsp test-lsp-async-stub test-pipelex-common test-pipelex-cli test-pipelex-py test-pipelex-tools-wasm test-tools-wasm-js test-ext ## Run all fast tests (Rust crates + JS packages + VS Code extension)

test-all: test test-pipelex-lib ## Run every test suite, incl. the Python library smoke test (builds the wheel)

# Rust crates — upstream taplo
test-taplo: ## Test the taplo core crate
	cargo test -p taplo

test-taplo-common: ## Test the taplo-common crate (incl. the schema module)
	# `schema` gates the schema module and its tests (the MTHDS pipe validation and
	# diagnostic placement among them), and that module does not compile without
	# `reqwest`; a plain `cargo test -p taplo-common` builds neither.
	cargo test -p taplo-common --features schema,reqwest

test-taplo-lsp: ## Test the taplo-lsp crate
	cargo test -p taplo-lsp

test-lsp-async-stub: ## Test the lsp-async-stub crate
	cargo test -p lsp-async-stub

# Rust crates — Pipelex
test-pipelex-common: ## Test the pipelex-common crate (incl. the tools engine)
	# `--features tools` is a strict superset: it compiles everything the
	# default build does plus the shared lint/format engine and its tests.
	cargo test -p pipelex-common --features tools

test-pipelex-cli: ## Test the pipelex-cli (plxt) crate
	cargo test -p pipelex-cli

test-pipelex-py: ## Test the pipelex-py crate (Rust side, python feature off)
	cargo test -p pipelex-py

test-pipelex-tools-wasm: ## Test the pipelex-tools-wasm crate (native-side unit tests)
	cargo test -p pipelex-tools-wasm

test-tools-wasm-js: tools-wasm ## Build @pipelex/tools-wasm and run its vitest suite (binding + corpus snapshots)
	cd $(JS_TOOLS_WASM_DIR) && yarn test

# VS Code extension
# The type-check is its own target so `make check`, which reaches it through
# both `agent-check` and `test`, runs tsc once.
test-ext: typecheck-ext ## Type-check (tsc) and test (vitest) the VS Code extension
	cd $(EXT_DIR) && yarn test

# Python library
test-pipelex-lib: pipelex-lib ## Build the library wheel (dev) and run its Python smoke test
	@. "$(VIRTUAL_ENV)/bin/activate" && cd crates/pipelex-py && python -m unittest discover -s tests -p 'test_*.py'

pipelex-lib-smoke: test-pipelex-lib ## Alias for test-pipelex-lib (build wheel + Python smoke test)

check-no-local-deps: ## Fail if mthds-ui is neither the npm spec nor a full-SHA sprint pin
	@scripts/check-mthds-ui-spec.sh $(EXT_DIR)/package.json

setup-hooks: ## Configure git to use .githooks/ for hooks
	@git config core.hooksPath .githooks

typecheck-ext: lsp-types ## Type-check the VS Code extension (tsc only, no vitest)
	cd $(EXT_DIR) && yarn typecheck

check-compile: ## Locked compile checks: the CLI, the PyO3 bindings and every WASM crate
	cargo check -p pipelex-cli --locked
	cargo check -p pipelex-py --locked
	# The feature-on PyO3 path is already compiled (and lock-checked) by the
	# `cargo clippy -p pipelex-py --features python --locked` step in `lint`.
	# Check all WASM crates so this is the full WASM compile gate
	# (taplo-wasm is upstream, pipelex-wasm and pipelex-tools-wasm are ours).
	cargo check -p taplo-wasm -p pipelex-wasm -p pipelex-tools-wasm --target wasm32-unknown-unknown --locked

# `agent-check` is everything `check` runs except the test suites: the local
# gate before every push. In this public repository the suites run in CI on the
# pull request (check.yml and test-all.yml), not on the laptop.
agent-check: check-no-local-deps fmt-check lint typecheck-ext check-compile ## Local pre-push gate: every non-test step of `check` (format, lint, tsc, compile)

check: agent-check test ## Full quality gate (format + lint + compilation + every test suite), as CI runs it

# ── Misc ─────────────────────────────────────────────────────────────────────

docs: ## Compose README/CONTRIBUTING from headers + upstream
	./scripts/compose-docs.sh

sync-grammar: $(GRAMMAR_DST) ## Copy the MTHDS TextMate grammar to the website
s: sync-grammar

clean: ## Remove build artifacts
	cargo clean
	rm -rf $(JS_LSP_DIR)/dist
	rm -rf $(JS_TOOLS_WASM_DIR)/dist
	rm -rf $(EXT_DIR)/dist $(VSIX)

update-schema: ## Download the latest MTHDS JSON Schema
	@mkdir -p $(dir $(MTHDS_SCHEMA_FILE))
	curl -fsSL $(MTHDS_SCHEMA_URL) -o $(MTHDS_SCHEMA_FILE)
	@echo "Downloaded MTHDS schema -> $(MTHDS_SCHEMA_FILE)"

up: update-schema

# --- Switch mthds-ui source ---
# use-local:  portal link to sibling ../mthds-ui for live development
# use-npm:    install from the npm registry (latest by default, or VERSION=x.y.z)

use-local: setup-hooks ## Switch to local mthds-ui (portal link)
	@if [ ! -d ../mthds-ui ]; then echo "ERROR: ../mthds-ui not found. Clone it next to vscode-pipelex."; exit 1; fi
	cd ../mthds-ui && yarn install && yarn build
	cd $(EXT_DIR) && yarn add @pipelex/mthds-ui@portal:../../../mthds-ui
	@echo "Switched to local mthds-ui (portal link). Run 'make use-npm' to switch back."

use-npm: ## Switch to @pipelex/mthds-ui from npm registry (default: latest). Usage: make use-npm [VERSION=0.5.0]
	@VERSION="$${VERSION:-latest}" && \
	echo "Installing @pipelex/mthds-ui@$$VERSION from npm" && \
	cd $(EXT_DIR) && yarn add "@pipelex/mthds-ui@npm:$$VERSION" && \
	echo "Switched to npm @pipelex/mthds-ui@$$VERSION. Review the diff, then commit package.json + yarn.lock."

ul: use-local
un: use-npm

$(GRAMMAR_DST): $(GRAMMAR_SRC)
	@mkdir -p $(WEBSITE_SHIKI_DIR)
	cp $(GRAMMAR_SRC) $(GRAMMAR_DST)
	@echo "Synced $< -> $@"
