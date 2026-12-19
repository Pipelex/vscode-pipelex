---
name: bump-sdk
description: >
  Move the VS Code extension onto a newer published `@pipelex/sdk` (the hosted-API client, from the
  `js/` directory of the `pipelex-sdk` repo) — read the SDK changelog for every version crossed,
  check each change against the two files that consume it (`validation/apiValidationBackend.ts` and
  `validation/apiCapabilityGate.ts`), re-align the hand-written SDK mock and its compile-time
  conformance bindings, update the lockfile and the docs, and verify against a live API. Use
  whenever the user says "bump the SDK", "bump `@pipelex/sdk`", "update the pipelex sdk", "upgrade
  the JS SDK", "we just released SDK X.Y.Z, pull it into the extension", "get the extension onto
  the latest SDK", "we're on an old SDK", or names an API capability the extension cannot reach yet.
  Also use when the `api` validation backend fails at runtime against a real server while
  `make check` passes — that pattern usually means the pinned SDK is behind the API — when the
  capability gate warns about a server that is plainly current, and when someone asks what would
  break if the extension moved to a given SDK version.
---

# Bump `@pipelex/sdk`

`@pipelex/sdk` is our own package, published from the `js/` directory of the sibling `pipelex-sdk` repo (`Pipelex/pipelex-sdk`), and it is pre-1.0 — **minors carry breaking changes**. The extension uses it for exactly one thing: the `api` validation backend, the alternative to shelling out to `pipelex-agent` when `pipelex.backend` is set to `api`.

What makes this bump different from `/bump-mthds-ui` in this repo, and what every step below is shaped by:

- **The consumed surface is tiny and the blast radius is not.** Two files import it. But they are the entire remote validation path, and a break there means a user's saves stop producing diagnostics against a hosted or self-hosted server, while the `cli` backend keeps working — so it is easy to ship and not notice.
- **`yarn test` proves nothing about this bump.** `apiValidationBackend.test.ts` replaces the SDK's client with a hand-written `vi.mock`. The suite stays green against a mock of a client that no longer exists. **`yarn typecheck` is the gate**, through a block of `import type` conformance bindings written for exactly this reason — and there is one hole in it that Step 3 names.
- **There is no `make` target and no guard.** Unlike mthds-ui, the spec is edited by hand, nothing refuses a bad one, and the pin is exact rather than a range.
- **The verification is a live API call.** No suite here reaches a server, and no test asserts the SDK's runtime behaviour. Step 6 is not optional.

## Step 1 — Establish the three versions

```bash
grep -n '"@pipelex/sdk"' editors/vscode/package.json                                # the declared PIN
node -p "require('./editors/vscode/node_modules/@pipelex/sdk/package.json').version"  # INSTALLED
npm view @pipelex/sdk version                                                        # latest PUBLISHED
npm view @pipelex/sdk versions --json                                                # everything in between
```

**npm is the authority on which versions exist, not the tags of `pipelex-sdk`.** That repo releases both SDKs, the starters and the method apps under one version and one tag, `vX.Y.Z`, and a release ships only the packages that changed, so `@pipelex/sdk`'s own sequence has gaps, and a tag or even a changelog heading can name a version npm never received: 0.29.0 is one, a release whose npm publish failed and whose code reached npm as 0.29.1. The versions ending in `-sprint.g<sha>` sit on the `sprint` dist-tag for sprints that pin an unreleased commit, and are never a target here; `npm view @pipelex/sdk version` reads `latest`, which never points at one, but the `versions` list includes them, so read past them.

**The spec is an exact pin — no caret, no `npm:` prefix** (`"@pipelex/sdk": "0.1.5"`), unlike every other dependency in this manifest. Keep it that way. A caret on a `0.x` package resolves patches only anyway, so the caret would buy nothing while making the manifest stop stating which version the extension was actually written against.

Report all three numbers, and say plainly how far behind the pin is. This extension has sat many minors behind at times, and a large gap changes the shape of the work: Step 2 becomes the bulk of it, and the honest answer may be to move in two or three steps rather than one, verifying against a live API at each stop.

If the user named a target, confirm it exists on npm: `npm view @pipelex/sdk@X.Y.Z version`, which answers `E404` for a version npm never received, tag or no tag. **This skill only moves to published versions** — if the fix they want is unreleased, the fix is to cut a release of `../pipelex-sdk` first, with that repo's root `/release` skill, which ships `@pipelex/sdk` when `js/` has changed since it last shipped.

Note a dirty tree without treating it as a blocker; the commit at the end stages named files only.

## Step 2 — Read the changelog for every version crossed

The changelog is not in `node_modules`: the published tarball ships `dist/` and `docs/` only. It is `js/CHANGELOG.md` in the sibling `pipelex-sdk` checkout, the package's own history, which goes back past the SDK's move into that repo. Read it from `origin/main`, the branch releases merge into, rather than a local branch that may be stale:

```bash
git -C ../pipelex-sdk fetch origin --tags --quiet
git -C ../pipelex-sdk show origin/main:js/CHANGELOG.md | sed -n '/## \[vTARGET\]/,/## \[vCURRENT\]/p'
```

Substitute the real numbers — the file is newest-first, so the target heading comes before the current one. If that range comes back empty, or the sibling is not checked out: `gh api repos/Pipelex/pipelex-sdk/contents/js/CHANGELOG.md --jq '.content' | base64 -d`.

The release is a second view, not a substitute: `gh release view vX.Y.Z --repo Pipelex/pipelex-sdk` shows the package's entry beside those of the other packages that release shipped. A release that held `@pipelex/sdk` back has a tag and a GitHub Release with no `@pipelex/sdk` section, a release that stopped part-way can have a tag and no GitHub Release at all (v0.29.0), and the versions released before the SDK moved into that repo (0.28.1 and earlier) have no tag there, though their entries are in `js/CHANGELOG.md` all the same.

Read every entry, not the newest — an intermediate minor's rename is still your rename. Then read the target's own declarations, because the changelog is a summary and the code is the contract. Until Step 4 the copy under `editors/vscode/node_modules` is still the current version, so read the target from npm, whose tarball holds the compiled declarations of every published version, tagged in `pipelex-sdk` or not, and is exactly what Step 4 will install. Shell state does not survive between calls, so the command prints the directory it unpacked into; read the rest of `package/dist/` there:

```bash
DIR=$(mktemp -d) && npm pack @pipelex/sdk@TARGET --pack-destination "$DIR" --silent >/dev/null \
  && tar -xzf "$DIR/pipelex-sdk-TARGET.tgz" -C "$DIR" && echo "$DIR" \
  && grep -n "declare class Api\(Response\|Unreachable\)Error\|declare class PipelexApiClient" "$DIR"/package/dist/errors.d.ts "$DIR"/package/dist/client.d.ts
```

A target released from `pipelex-sdk` (0.29.1 and later) also has its source at its tag, with the comments the `.d.ts` drops: `git -C ../pipelex-sdk show vTARGET:js/src/errors.ts`. The versions released before the move have no tag there, so for them the tarball is the read. `PipelineRequestError` is declared in neither: the SDK re-exports it from `mthds/protocol`. Once Step 4 has installed the target, `editors/vscode/node_modules/@pipelex/sdk/dist/*.d.ts` is the same contract, and the place to re-check it.

Sort what you read into three buckets:

- **Named exports and their types** — a renamed class, a moved type, a changed method signature. `yarn typecheck` catches these, both at the call sites and through the conformance bindings.
- **Constructor shapes and runtime field names** — what an error object actually carries. **Typecheck does not fully catch this**: a field that keeps its name and changes its meaning compiles, as `code` did in 0.53.0, when it became the problem's code on every error and the network failure and the upload's failure moved to `networkCode` and `reason`.
- **Wire behaviour at an unchanged type** — what the client sends, what it does with a non-2xx, which error class a timeout becomes, whether a verdict body is reshaped before it is returned. Invisible to everything here. Every item in this bucket is a line on the Step 6 checklist.

### The seams, and what an SDK change does to each

| Seam | Where it lives | What to check |
| --- | --- | --- |
| **The client** | `src/pipelex/validation/apiValidationBackend.ts` — `new PipelexApiClient({ baseUrl, apiKey })`, then `client.methodTreeLimits()`, `mthds`'s `listMethodTree` over the saved file's directory, and `client.validate({ tree }, true, { timeoutMs, signal })` | The constructor is expected to **throw `PipelineRequestError` on a non-host-only base URL** (the common trigger is a pasted `/v1` path; the SDK throws its `RequestArgumentError` subclass), and the backend leans on that: it builds the client inside a `try` so a misconfiguration becomes an actionable `BackendError` instead of an escaping throw, and it does so *before* the privacy modal. If a release relaxes that validation, or moves it, the bad-URL path silently stops being caught here. The tree is listed under `methodTreeLimits()`, whose handshake the client then reuses to choose between inline and by hash, and sent as `{ tree }`, never `{ directory }`: the rollup node bundle resolves without the `node` export condition, so the SDK's `#node-host`, which `directory` needs, resolves to its unavailable variant there. The options carry the save's own signal and timeout, which is what cancels the uploads and the request of an abandoned save — the SDK's default request timeout is twenty minutes — and since 0.24.0 the SDK refuses a `timeoutMs` no timer can honour with a `RangeError`. A failed upload throws `MethodFileTransferError`, a tree the client refuses before sending `RequestArgumentError`, and a file changed since the listing `mthds`'s `MethodTreeError`; the backend maps each. |
| **The version handshake** | `src/pipelex/validation/apiCapabilityGate.ts` — `client.version()`, narrowed by `readHandshake` | `readHandshake` reads `implementation`, `implementation_version` and `extensions` off an `unknown`, checking each at runtime, because the SDK types only `protocol_version` / `runner_version` / `implementation_version` and the rest arrive through an index signature. That means a **renamed wire field fails silently**: every field drops, the handshake comes back empty, and `assessCapability` passes with reason `no-implementation-reported`. Nothing goes red. If the SDK starts typing these fields properly, that is an opportunity to delete the narrowing — take it, and say so. |
| **The error classes** | `apiValidationBackend.ts` reads `.status`, `.statusText`, `.responseBody` and `.requestId` off `ApiResponseError`, `.networkCode` off `ApiUnreachableError`, and `.reason` and `.status` off `MethodFileTransferError` | These fields are what turn a transport failure into a `BackendError` with a usable remedy. The backend reads the server's sentence, `code` and `next_step` off `.responseBody` itself (`validation/problemItems.ts`) and not off the error's `.problem`, because the SDK builds a problem of its own for an answer that carries none, which the server never said. A renamed field is caught by the conformance bindings; a field whose **meaning** moved under the same name is not, so read the real class declarations. |
| **The verdict types** | `PipelexValidationResult` / `PipelexValidationReport` / `PipelexInvalidReport`, imported as types | `/validate` is 200-diagnostic: the verdict rides the body, discriminated on `is_valid`, and `is_valid: true` / `is_runnable: false` is a runnability fact rather than an error. The backend reads the verdict's problem items off the body itself (`errors[]` and `warnings[]`, never the `validation_errors[]` they replaced), not through these types, and **rejects an `is_valid: false` body carrying no readable item** — that rejection is the real safety net behind the lenient capability gate, so a release that reshapes the invalid report is a change to the guarantee, not to a type. |
| **The capability floors** | `STRUCTURED_VALIDATION_DIAGNOSTICS` in `apiCapabilityGate.ts` — `pipelex-api` ≥ 0.90.0 (`PIPELEX_API_PROBLEM_ITEMS_VERSION`, the first release writing problem items), with `pipelex-hosted` and `pipelex` deliberately absent | Floors are keyed on `(implementation, version)` and **anything unrecognised passes**, on purpose: a false alarm on a healthy server is worse than a missed warning. Per the MTHDS Protocol spec the right mechanism is the `extensions` token, and each floor is deletable the day its capability gets one. So an SDK release that surfaces new `extensions` tokens is a chance to replace a floor with positive proof — the `extension` field on `CapabilityRequirement` is where that lands. Never add a floor for `pipelex-hosted`; the comment explains why its version number belongs to the wrong service. |
| **The public binding surface** | `docs/dev/mthds-engine-bindings.md` — the diagnostic shape marked `⚠️ PUBLIC BINDING SURFACE` | The lint/format diagnostic shape is mirrored across the Rust structs here, the Python `.pyi` stub, `js/tools-wasm/src/index.ts`, **and `@pipelex/sdk`'s `models.ts`**. If the SDK release changed that shape, this is not a version bump — it is a cross-repo sync, all mirrors in one change, and it should be flagged to the user before you start editing. |
| **The `mthds` package** | `@pipelex/sdk` depends on `mthds`; this extension depends on it directly too, for the standard's method-tree lister (`listMethodTree`, `MethodTreeError`, `TreeLimitExceededError`), which the SDK does not export, **at the range `@pipelex/sdk` declares** | One copy must be installed, so an SDK release that moves its `mthds` range moves the extension's `mthds` range with it, in the same bump: check `node -p "require('./node_modules/@pipelex/sdk/package.json').dependencies.mthds"` against `package.json`, and `yarn why mthds` for a single resolution. Reach every type through `@pipelex/sdk`'s own re-exports, never through `mthds`. |
| **Both bundles carry it** | `rollup.config.mjs` (node, `preferBuiltins`) and `rollup.config.browser-extension.mjs` (`browser: true`), both entered from `src/extension.ts` | The SDK is bundled into both builds, but only the desktop extension ever loads it: `registerPipelexFeatures` returns when `require('child_process')` throws, before the lazy `import()` that reaches the backend, so in a browser the SDK chunk is emitted and never run. What a release can break is therefore the **bundling** — a Node builtin or a dependency that does not resolve — and `make ext` is what surfaces it, not `yarn typecheck`. **Read the `make ext` log, not its exit code**: `scripts/utils.mjs`'s `exec` neither waits for nor propagates a rollup failure, which only prints `exit code: N`. Since 0.18.0 the SDK lazily imports `undici` for artifact downloads; rollup emits it as its own `dist/index.js` chunk, and its `node:sqlite` import is the expected "unresolved dependency" warning. |

## Step 3 — Re-align the mock, and understand what the conformance block does not cover

`src/pipelex/__tests__/apiValidationBackend.test.ts` replaces `PipelexApiClient` alone, through a `vi.mock` factory that keeps the rest of the real package: the error classes are the SDK's own, and the mock client runs the real constructor on its options, so the base-URL refusal is the SDK's too. It does not mock `mthds`: the backend lists real directories the tests write, so the tree handed to the mocked client is the one the standard's lister yields. Below the mock sits a block of `import type` bindings against the **real** package:

```ts
type _ClientSurface = Pick<RealPipelexApiClient, 'validate' | 'methodTreeLimits' | 'version'>;
type _TreeSource = { tree: MethodTree } extends PipelexValidateSource ? true : never;
type _ValidateOptions = Required<Pick<ValidateOptions, 'timeoutMs' | 'signal'>>;
type _ClientOptions = Required<Pick<PipelexApiClientOptions, 'baseUrl' | 'apiKey'>>;
type _ResponseErrorFields = Pick<RealApiResponseError, 'status' | 'statusText' | 'responseBody' | 'requestId'>;
type _UnreachableErrorFields = Pick<RealApiUnreachableError, 'networkCode'>;
type _TransferErrorFields = Pick<RealMethodFileTransferError, 'reason' | 'status'>;
```

`vi.mock` swaps the runtime; TypeScript still resolves those `import type`s to the published `.d.ts`. So a removed method, a removed option key or a removed error field fails `yarn typecheck` and cannot merge — that is the guard, and it works.

**What it does not cover, and must be checked by hand:**

- **Which error the client throws, and when.** The tests throw the SDK's real error classes, but it is the tests that decide which one answers a refusal, an unreadable `200` or a dead host. If the SDK changes that, they keep asserting the old one.
- **The client's requests.** What `validate`, `methodTreeLimits` and `version` send, and what they cancel on a signal, is the real client's alone.
- **Anything the extension reads off a value rather than a type** — the shape of a verdict body, what a timeout becomes, what `version()` actually returns.

So the routine, whenever the changelog touches any of this: update the mock to mirror the real thing, extend the conformance bindings to cover whatever new field the backend starts reading, and say in your summary which of the three uncovered categories you verified by hand and how.

```bash
grep -rn "@pipelex/sdk" editors/vscode/src
grep -rn "<the changed symbol>" editors/vscode/src docs/
```

Then present the plan — target version, the seams each bullet lands on, which checks you expect to go red, and every wire-behaviour item you cannot prove is safe. Those become the Step 6 checklist.

## Step 4 — Bump and install

Edit the `@pipelex/sdk` line in `editors/vscode/package.json` to the exact target version, then:

```bash
cd editors/vscode && yarn install
node -p "require('./node_modules/@pipelex/sdk/package.json').version"                    # confirm it landed
node -p "JSON.stringify(require('./node_modules/@pipelex/sdk/package.json').dependencies)"  # what came along
cd ../.. && git status --short                                                            # expect package.json + yarn.lock
```

Read the install output rather than scrolling past it — an unmet peer warning is a finding, not noise. Commit `editors/vscode/yarn.lock` with the manifest: both required PR gates run `cd editors/vscode && yarn install --immutable`, which fails on any lockfile the manifest does not already agree with.

## Step 5 — Build and run the checks

```bash
make ext                                   # rollup node + browser bundles, and the webview bundle
make agent-check                           # fmt, clippy, yarn typecheck, WASM compile
make test-ext                              # yarn typecheck + the extension's vitest suite: the focused run for this bump
```

`make agent-check` is every non-test step of `make check`, CI's gate. In this public repository the whole suite is not run locally: push, open the pull request as a draft, and let `check.yml` and `test-all.yml` run it there. `make test-ext` is the focused run this bump needs, and the fast loop while fixing a type error.

What each part proves for **this** bump:

- **`yarn typecheck`** — the two call sites still compile, and the conformance bindings still resolve against the real `.d.ts`. This is the gate.
- **`make ext`** — the SDK still bundles for **both** the node and the browser targets. A Node-builtin reach shows up only here.
- **`yarn test`** — the backend's own logic against a mock. **It says nothing about the SDK.** Do not report it as evidence the bump works.

Per the workspace principle, a pre-existing bug this bump reveals gets fixed, and the changelog says the bump revealed it rather than caused it.

## Step 6 — Validate against a live API. This is the verification

```bash
make ext-install
```

Then **reload the window** — a running Extension Host keeps the code it loaded at activation.

When no one can drive the Extension Host (an unattended session), a throwaway vitest file under `src/pipelex/__tests__/` that mocks only `vscode` and constructs the **real** `ApiValidationBackend` on the real SDK covers the same list against a live server, including the consent ordering (a `confirmRemote` spy) and the `[capability]` log lines (a capturing output channel). For cancellation and headers, point it at a local `node:http` server that records the request and never answers, and check that the socket closes on abort and on timeout. Delete the file before committing, and say in the summary that this, not the window, is what was exercised.

Point the extension at a real server and exercise the paths the SDK owns. In settings: set `pipelex.backend` to `api`, set `pipelex.api.baseUrl`, and run **`Pipelex: Set Hosted API Key`** if the server needs one. A local `pipelex-api` is the cheapest target and the one whose version you control; say which environment you used, because the answer differs between a bare `pipelex-api`, the hosted plane and a local runtime.

Save a `.mthds` file and check:

- **A valid bundle** produces no diagnostics and a `valid` verdict in the graph's validation widget.
- **An invalid bundle** produces diagnostics with messages, codes, locations and owning files — this is the problem-item path (`errors[]`), and the one most likely to move. A server older than `pipelex-api` 0.90.0, which writes `validation_errors[]`, shows an API error naming that release instead.
- **A bundle with pending signatures** comes back valid-but-not-runnable rather than as an error.
- **A wrong base URL** (a host that does not answer, and separately a URL carrying a `/v1` path) surfaces an actionable notification and **clears stale diagnostics** rather than silently falling back to the CLI.
- **The capability warning** fires only when it should. Check the `Pipelex` output channel for the `[capability]` line: it names the verdict and the reason for every probe, so it tells you whether a server passed for the right reason.
- **The remote-send confirmation** still appears once for a non-localhost host, before the first request.

If the changelog touched only an SDK surface this extension does not consume — the run lifecycle, storage, methods, orgs, billing — say so and skip what genuinely does not apply, but name what you skipped and why.

## Step 7 — Docs

```bash
grep -rln "@pipelex/sdk\|pipelex-sdk" docs/ CLAUDE.md
```

`docs/dev/mthds-engine-bindings.md` names `@pipelex/sdk`'s `models.ts` as one of the mirrors of the public binding surface — if the SDK moved that shape, this doc and every other mirror move in the same change. `docs/dev/release-publishing.md` mentions the SDK repo only as a peer that uses the same OIDC publish model; leave it unless that actually changed. If the bump changed how the `api` backend behaves for a user, the feature docs that describe validation say so too.

## Step 8 — Changelog and commit

Add the entry to the **root `CHANGELOG.md`** under `## [Unreleased]`. `editors/vscode/CHANGELOG.md` is generated from it — never edit that file; run `./scripts/compose-docs.sh` if it needs regenerating.

Say what the SDK changed **and what it meant here**: which call site moved, what a user of the `api` backend would see differently, and — if a capability floor was deleted in favour of an `extensions` token — that the gate got more honest. Per the workspace rule, write "breaking", never "pre-1.0 breaking", and never hardcode counts.

Whether the extension's own version needs bumping is the `/release` skill's call, not this one.

Then summarize for the user: the version move, every file touched, **which of the three mock-uncovered categories you verified by hand**, which server you validated against and what you saw, and any unresolved item. On confirmation, stage only the files this bump touched — never `git add .` — and commit. Offer pushing and opening a PR against `dev`, and wait for explicit approval.

## Rules

- Keep the pin exact — no caret, no `npm:` prefix, no range.
- Never point the pin at an unpublished version, nor at a `-sprint.g<sha>` prerelease; npm, not a tag or a changelog heading, says what is published, and an unreleased fix is a release of `../pipelex-sdk` first.
- Commit `editors/vscode/yarn.lock` with `package.json` — both PR gates install with `--immutable`.
- Never report a green `yarn test` as evidence about the SDK: the suite runs against a hand-written mock.
- Keep the error classes in that mock the SDK's own, and extend the conformance bindings whenever the backend starts reading a new field. Never delete a binding to go green.
- Never add a version floor for `pipelex-hosted`; prefer an `extensions` token over any new floor.
- A change to the `⚠️ PUBLIC BINDING SURFACE` diagnostic shape is a cross-repo sync — flag it before editing, and move every mirror in one change.
- Keep the direct `mthds` dependency at the range `@pipelex/sdk` declares, so one copy is installed, and never use it to reach a type.
- Run `make ext`, not just `yarn typecheck`: the browser bundle is the half a Node-only SDK breaks.
- Reload the Extension Host window before believing anything you see in it.
- Edit the root `CHANGELOG.md`, never the generated `editors/vscode/CHANGELOG.md`.
- Never use `git add .` or `git add -A`; never push or open a PR without explicit approval.
- If a step fails or the user wants to abort, stop immediately rather than continuing the workflow.
