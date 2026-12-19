# Validation backends (CLI vs API)

The extension validates `.mthds` bundles on save through a **backend**, selected by the `pipelex.backend` setting. (The method graph itself is no longer a backend product — it is built statically in the extension, see `method-graph.md`; the backend supplies the validation verdict shown in the graph's toolbar widget.) `pipelex.validation.enabled: false` disables the backend everywhere — on-save diagnostics *and* the graph panel's verdict: no subprocess or API call runs, and the widget reads `unvalidated` ("Not validated"), listing only what the static graph builder found.

- **`api`** (default) — calls a Pipelex API server over HTTP through `@pipelex/sdk`, sending the saved file's method tree (see "The method tree the `api` backend sends"). Out of the box that server is the hosted Pipelex API at `https://api.pipelex.com`, so validation needs no local Python install: storing an API key is the only setup step (see "Hosted endpoint and API keys"). Point `pipelex.api.baseUrl` at a self-hosted Pipelex API server, the [`api/` member of the pipelex repository](https://github.com/Pipelex/pipelex/tree/main/api) (published as the `pipelex/pipelex-api` Docker image), to validate against your own server instead.
- **`cli`** (opt-in) — spawns a local `pipelex-agent` Python CLI. Once selected there is nothing else to configure: if `pipelex-agent` is on `PATH` or in a workspace `.venv`, it just works. This is the backend to pick when a method's files must never leave the machine.

Both backends produce the same structured diagnostics, so for any **produced verdict** (valid or invalid) the editor experience is identical — the graph webview, the Problems panel, and the on-save flow do not know which backend ran. Only *failures to produce a verdict* differ by backend (key, reachability and auth remedies for the API, install/upgrade guidance for the CLI — see "When a backend can't produce a verdict").

## Choosing a backend

Set it in Settings (UI or `settings.json`):

```jsonc
{
  // "api" (default) or "cli"
  "pipelex.backend": "api",
  // Host only, no version path. Defaults to the hosted Pipelex API.
  "pipelex.api.baseUrl": "https://api.pipelex.com"
}
```

`pipelex.backend` and `pipelex.api.baseUrl` are resource-scoped, so a multi-root workspace can mix backends per folder. Only the exact value `cli` selects the CLI: any other `pipelex.backend` value, including a malformed one, is the default `api` backend.

## Hosted endpoint and API keys

The `api` backend's default `baseUrl` is the hosted Pipelex API (`https://api.pipelex.com`), which requires a key. Getting one and storing it is the whole setup:

1. Get a key at [app.pipelex.com](https://app.pipelex.com/). Hosted keys start with `plx_sk_`.
2. Run **`Pipelex: Set Hosted API Key`** from the Command Palette and paste it. The key is saved in VS Code **SecretStorage**, never in plaintext settings.

**`Pipelex: Clear Hosted API Key`** removes it.

Token resolution is **SecretStorage → `PIPELEX_API_KEY` environment variable**: a stored key wins; with none stored, the env var is used.

**The key `pipelex login` saves is not picked up.** `pipelex login`, and `pipelex init` when you choose the hosted API, save the key as `PIPELEX_API_KEY` in `~/.pipelex/.env`, or in the `.env` of `PIPELEX_HOME` when that is set. Only pipelex itself loads that file, when its Python package is imported: it is neither SecretStorage nor the environment VS Code was started with, so the extension does not read that key today, and someone who has just signed in from the terminal still meets the no-key toast. Give the extension the key in one of two ways:

- run **`Pipelex: Set Hosted API Key`** and paste it;
- or export `PIPELEX_API_KEY` in a shell and start VS Code from that shell, for example with `code .`. VS Code reads its environment when it starts, so a variable set afterwards reaches the extension only after a restart.

`pipelex login` never prints the key it saves, and app.pipelex.com shows a key only once, when it is created. To have one to paste, create another key at [app.pipelex.com](https://app.pipelex.com/) for the extension, or copy the `PIPELEX_API_KEY` value from that `.env` file.

**No key yet.** With neither source holding a key, a save against a hosted Pipelex API stops before sending anything and before the privacy prompt, since the request could only come back `401`. The extension shows a toast saying that validation needs a key, with a **Set API Key** button (runs the command above) and a **Get an API Key** button (opens app.pipelex.com); the graph's validation widget shows the same message. The toast appears once per streak of failures, not on every save, and the next save after storing a key validates normally. A self-hosted server is not held to this: it may run without auth, so it receives the request and answers for itself.

## Running a local `pipelex-api`

To validate against a locally self-hosted runner instead of the hosted API, start one:

```bash
docker run --rm -p 8081:8081 pipelex/pipelex-api
```

Then point `pipelex.api.baseUrl` at wherever your server listens — e.g. `http://localhost:8081` (host only — the client composes `{baseUrl}/v1/...`). With a localhost URL everything stays on your machine and no API key is needed.

## The method tree the `api` backend sends

On each save the `api` backend validates the saved file's **method tree**, the tree a run of the method would send, as the MTHDS standard defines it. The extension lists the saved file's directory with the lister of the `mthds` package, the standard's own: the tree is rooted at the nearest directory at or above it that holds a `METHODS.toml`, or else at the directory itself, and it holds every file under that root the standard's membership rule keeps, such as the method's other `.mthds` files, a `PipeDocGen` step's template, a `PipeFunc` step's Python module and a `README.md`, each named by its path from the root. The rule keeps out every file and directory whose name starts with a dot, so `.env` and `.git/` never travel, along with `node_modules/`, `__pycache__/`, a Python virtual environment, a nested git repository or package, a run's inputs file, and what a `.gitignore` inside the tree or the manifest's `[package] exclude` keeps out. A `.gitignore` above the root is not read.

The tree is listed under the limits the API announces in its version handshake (`GET /v1/version`), so a tree it would refuse for its size is refused while it is being listed, before any file is read. `@pipelex/sdk` then sends it inline when it is small, and otherwise by hash: it asks the API which files it lacks, uploads only those to the storage the API names, and sends every file as its SHA-256 and its size, so a file uploaded once is not uploaded again. The whole validation, the handshake, the listing, the uploads and the request together, runs under one `pipelex.validation.timeout`: the request is given only the time the steps before it left, never a timeout of its own.

**A saved file its own tree does not hold is not validated.** When the membership rule keeps the saved file itself out of its tree, such as a scratch file that a `.gitignore` names, a verdict on the tree would say nothing about it, so nothing is sent, and the notification and the graph widget say why. Move the file into the tree to validate it. The file checked is always the one saved, or opened in the method graph panel, even when the panel anchors the analysis on the file declaring the directory's `main_pipe`, so an ancillary file the tree keeps out is not validated through that bundle.

**A tree that cannot be sent is reported, and nothing is sent**: a tree holding a symbolic link or a special file, which the standard refuses rather than follows; a tree past one of the API's limits, most often a `.mthds` file saved in a large directory with no `METHODS.toml` of its own, whose message says how to make the tree smaller; a tree heavier than an API with no blob store takes inline; and a file that changed while the tree was being sent. A file of the tree that could not be uploaded is reported as an API error, or as unreachable when storage gave no answer.

A self-hosted Pipelex API server that predates method trees refuses the request with a request-shape `422`, shown as an API error: upgrade it.

The `cli` backend sends nothing and is unchanged: `pipelex-agent` reads the directory itself, through `--library-dir`.

## Privacy

The `api` backend sends the saved file's whole method tree to `baseUrl` on each save, every file of it and not only its `.mthds` files (see above), and the hosted Pipelex API may keep the files it receives in your organization's storage. Since it is the default and its default `baseUrl` is the hosted endpoint, a new user meets this without having chosen it, so before the **first** request to a **non-localhost** host the extension asks for confirmation in a modal. The prompt asks whether to validate your methods on the Pipelex API at that host, states that each save sends the saved file's **whole method tree** (every file under the method's root, not just the active file, minus what the membership rule keeps out) to `baseUrl`, says that the API may keep the files, and names `pipelex.backend: cli` as the way to keep files on the machine.

- **Send to API** is remembered per host across sessions, so the prompt does not return for that host. A grant given by a release that sent only the directory's `.mthds` files does not stand for the method tree, so such a host is asked once more.
- **Cancel** is remembered for the session only: saves stop validating without asking again, and the graph widget says that the send was declined, that reloading the window asks again, and that `cli` validates locally. A reload asks once more, so a decline is never a permanent lock-out.

Nothing screens the tree for secrets: a file holding a key that sits in the tree, such as a `credentials.json` beside the method, travels with it. Keep such a file out of the tree with a `.gitignore` line inside the tree, or give it a name starting with a dot.

Point `baseUrl` at a localhost runner and contents never leave your machine (no confirmation prompt).

The `pipelex-agent` the `cli` backend spawns, like every process the extension starts, runs with `PIPELEX_USAGE_STATS=0`, so it sends no usage statistics of its own: the extension counts each validation in its own anonymous `feature_used`, under VS Code's telemetry setting ([Anonymous usage statistics](usage-statistics.md)).

## What a verdict carries: problem items

Both backends read a verdict as the MTHDS protocol's **problem items**. An invalid verdict lists its faults in `errors[]`, one item each, and a verdict may also list advisory findings in `warnings[]`, which never make it invalid. The API's `/validate` answers them in its 200 body; `pipelex-agent validate bundle` reports an invalid verdict as the `method.invalid` problem on stderr, whose `errors[]` and `warnings[]` are the same items, and a valid verdict's warnings on stdout. Should that problem list no item the extension can read, it is still the verdict that the method is invalid, not a failure to validate it: its own code and detail are shown as its one fault, on the bundle's primary file. Each item carries:

- `code`, the registry code naming the fault (`method.syntax`, `model.unknown`, `pipelex.…`). It becomes the diagnostic's code in the Problems panel, linked to the code's page, which says what the code means and what to do about it: `https://mthds.ai/errors/<code>` for a code of the MTHDS standard, `https://docs.pipelex.com/errors/<code>` for a Pipelex code.
- `detail`, the sentence the diagnostic and the widget row show.
- `location`, where the fault is: `file` (the file at fault), `line` and `column` (1-based, in that file), `pipe` (the pipe's bare code) and `field`. The extension places the item with them (see below). The standard does not say what a column counts; pipelex counts Unicode code points, as Python's strings do, so the extension reads it that way and converts it to the UTF-16 offset VS Code positions use, which differ after a character such as an emoji.
- `params`, the code's parameters, of which the extension reads `concept` to place an item that names a concept and no pipe.
- `suggested_fix`, when the runtime's fix planner derived one; the widget row shows its description.

An item carries no domain and no next step, which belong to a problem document as a whole: a failure to produce a verdict shows its problem's next step (see "When a backend can't produce a verdict"). Errors become error diagnostics and widget rows, and warnings become warning diagnostics, listed after the errors on an invalid verdict and ahead of the static analyzer's warnings on a valid one.

Problem items are the only shape the extension reads. pipelex writes them from 0.90.0, in `pipelex-agent` and in the `pipelex-api` server released with it under the same version number. The `validation_errors[]` they replaced, whose items carry a `message`, a `pipe_code` and a `source` rather than a `detail`, is not read: an element of that shape is dropped like any other unreadable element. So a `pipelex-agent` older than 0.90.0 is refused by the CLI floor before it runs, and an API server older than `pipelex-api` 0.90.0 that answers an invalid verdict in that shape has that verdict reported as an API error naming the release it needs (see "When a backend can't produce a verdict" and "Version expectations").

## Multi-file bundles and cross-file diagnostics

For a saved `.mthds` file, the extension gathers every `.mthds` file in the **same directory** (matching the CLI's `--library-dir <dir>`, a non-recursive directory glob): the files a verdict's items are placed on. A validation item is placed on its **owning file** — resolved from its `location.file`, falling back to a declaration scan for its pipe (`[pipe.<code>]`), then for its concept (`[concept.<code>]`), then to the saved file. So an error caused by a sibling file lands on that sibling, not on the file you happened to save. When several files declare the scanned code, the first concrete declaration wins, in gather order: a problem item names no domain to choose among them. The API names a file by its path in the method tree, which is matched against a gathered file's path, so `methods/a.mthds`, from a tree rooted at a `METHODS.toml` above the saved file's directory, lands on that directory's `a.mthds`.

The owner is found among the files as they were validated: the directory's `.mthds` files as gathered for the request, which the API's method tree holds and the CLI reads itself. Within that file, an item that gives its `location.line` is placed there, from its `location.column` (or the start of the line) to the end of the line. The line is trusted only on the file the item names, or, when it names none, in a bundle of one file, since a line of one file means nothing in another: an item naming a file the gather does not hold, such as a Python module of the method, lends its line to no file. The line is also trusted only while the file's text is still the text that was validated, so an edit made after the request, before the verdict arrives, does not shift the highlight: the saved file's text is read from its open editor, and every other file is read from disk again once the verdict arrives. Any other item is placed on the declaration of its pipe, else of its concept, else of a concept its detail quotes, as the text reads now, on its field's line when it names a field of that declaration, and otherwise on the file's first line. The Problems panel and the method graph's widget follow this one rule, in `resolveErrorLocations`.

> Known divergence: the gather is flat (one directory), while the API validates the saved file's whole method tree, which can hold bundles in nested directories, or beside a `METHODS.toml` above the saved file's directory. An item naming such a bundle is placed by the declaration scan among the gathered files, else on the saved file; placing it on the bundle it names is a follow-up. For the common single-directory bundle the two agree, and the gather matches the CLI.

## The method graph panel on an invalid bundle

Since the static-first flow (see `method-graph.md`) an invalid verdict never replaces the graph — the statically-built graph stays on screen and the toolbar's validation widget flips to `invalid`. Its dropdown lists the errors, then the verdict's warnings, built from the **same problem items and the same owner/range resolver** as the Problems-panel diagnostics, so the widget and the Problems panel can never disagree about where an error lives:

- Each row shows the item's detail, its `pipe.<code>` / `concept.<code>` locator chip when the item names one, the runtime's suggested fix when the fix planner derived one, and — for an item that lives in a **sibling** file — that file's name, so a cross-file failure is attributed to the right place (single-file bundles, and errors on the file you saved, stay clean with no file label).
- Each row is **clickable**: it opens the owning file (which may be a sibling) at the error's line, in the editor column beside the panel — the same owner resolver and open-and-reveal the graph's pipe nodes use for [cross-file pipe navigation](./graph-pipe-navigation.md).
- Errors that name a pipe also **decorate the graph nodes** (severity ring + count badge, row-click pans/flashes the node — see `method-graph.md`, "Node decorations").

Fix the reported errors and save: the static graph rebuilds immediately and the widget tracks the new verdict. (This applies to `.mthds` sources only — a run-graph GraphSpec JSON never yields validation errors.)

## When a backend can't produce a verdict

A backend failure is distinct from "the bundle is invalid":

- **CLI** — if `pipelex-agent` can't be found you get a one-time warning; if it is too old (below 0.90.0, the required minimum) you get a targeted upgrade message naming both versions. Any other failure is reported by `pipelex-agent` as a problem document on stderr, such as `pipelex.config.invalid` for a configuration the runtime cannot boot with: the notification and the widget show its detail and its next step ("pipelex-agent could not validate this method: … Next step: …"), and the Pipelex output channel logs its code, with its request id when it carries one (`… (code <code>, request <id>)`), as the API path does. Output that is not a problem document is logged to the output channel only.
- **API** — any failure to produce a verdict shows an actionable notification (except a declined send, which stays silent), clears any stale diagnostics, and does **not** silently fall back to the CLI. The wording distinguishes these cases by what actually happened:
    - **No key** — the base URL is a hosted Pipelex API and no key is stored or in `PIPELEX_API_KEY`, so nothing was sent (see "Hosted endpoint and API keys"). The toast names app.pipelex.com and the `Pipelex: Set Hosted API Key` command, and carries the **Set API Key** and **Get an API Key** buttons.
    - **Unreachable** — the extension never got an answer (a network error or a timeout): "Pipelex API unreachable at …".
    - **Authentication rejected** (HTTP 401/403) — the server answered but rejected the request for auth. This is its own case with one-click remedies on the toast: a **Set API Key** button (runs `Pipelex: Set Hosted API Key`) and, against the hosted endpoint, a **Get an API Key** button that opens [app.pipelex.com](https://app.pipelex.com/). Against the hosted endpoint a key was always sent (with none, the no-key case stops first), so the message says the key was rejected and spells out the paths: store a valid key, self-host the open-source Pipelex API server (the [`api/` member of pipelex](https://github.com/Pipelex/pipelex/tree/main/api), published as the `pipelex/pipelex-api` Docker image) and point `pipelex.api.baseUrl` at it, or switch `pipelex.backend` to `cli` to validate locally without a key. (Against a self-hosted server the platform/self-host options are omitted — you configure auth on the server you run.)
    - **API error** (other 4xx / 5xx, including a request-shape 422) — the server answered with a non-validation error: "Pipelex API error at … (HTTP 5xx): <detail>.", followed by "Next step: …" when its problem document gives one. An answer that is no problem document, such as a gateway's or a proxy's, shows the `message` it carries, or else its status text, and no next step: `@pipelex/sdk` words a problem of its own for such an answer, which the extension does not show, since the server never said it. A `200` whose body is not a JSON object is an API error too, reported as a response the extension cannot read, whether it answered the version handshake or the validation. Not "unreachable", since the server was reached.
    - **Method tree not sent** — the saved file is not a file of its own method tree, or the tree could not be listed or sent (see "The method tree the `api` backend sends"), so nothing was validated: the toast and the widget say which, and what to change.

    For an auth rejection or an API error, the line in the Pipelex output channel also carries the problem's code and the server's request id when the server sent them (`… (code <code>, request <id>)`), the id read from the answer's body, or else from its `X-Request-ID` header. That id finds the server's log lines for the request, so quote it when reporting the failure.

    Each request is tied to the save that started it. When a newer save supersedes it, or `pipelex.validation.timeout` runs out, the uploads and the HTTP request themselves are cancelled, so an abandoned validation does not keep uploading the method's files or hold a connection open, and one abandoned during the version handshake goes no further once the handshake answers.

    `/validate` is a **200-diagnostic** endpoint: a produced verdict — valid *or invalid* — rides a 200 whose body is discriminated on `is_valid`, and only that verdict's items (the `errors[]` of `is_valid: false`, and the `warnings[]` of either) become diagnostics. A non-2xx never means "your bundle is bad" — it means no verdict could be produced (a malformed request, auth, a server fault), which is why it surfaces as a backend error rather than a diagnostic. An `is_valid: false` body that arrives **without** a readable item in its `errors[]` (an empty or missing list, or a server older than `pipelex-api` 0.90.0 listing its faults only in `validation_errors[]`) is a contract violation, not an empty invalid verdict — it is surfaced as an API error (so stale diagnostics are cleared) rather than silently publishing zero diagnostics, and its message names that release, telling the operator of a self-hosted server to upgrade it and a user of the hosted API to validate with the `cli` backend until the hosted runner runs it. The CLI path differs here because its invalid verdict is a problem document: an `is_valid: false` problem with no readable item still has its own code and detail to show (see "What a verdict carries: problem items"), and only output that is neither a verdict nor a problem, such as the `validation_errors[]` envelope of a `pipelex-agent` whose version the floor could not probe, is treated as an infrastructure error.

In every failure case stale diagnostics are cleared, so the Problems panel never shows a wrong-but-leftover verdict.

A backend failure never blanks the **method graph view** either: the static graph stays on screen and the toolbar widget flips to `error` with the failure as its lead issue (CLI missing or too old, no API key, API unreachable, API key rejected, an API error, a method tree that was not sent, or an unexpected error). A declined send is the one exception: the user chose not to validate, so no validator was asked, and the widget reads `unvalidated` ("Not validated") with the decline explained as its first row. Actionable failures still raise the toasts described above — including **Set API Key** / **Get an API Key** for the no-key and auth cases — and the next save (or the message views' **Retry**, for pre-graph failures like unreadable bundle files) re-runs the analysis, so a transient failure (server still starting, a network blip, a just-installed CLI, a key just set) recovers without reopening the panel.

## Version expectations

- **CLI** — the `pipelex-agent` floor, 0.90.0, the first release that reports an invalid verdict as problem items, is enforced at runtime by probing `--version` before the CLI is run; an older CLI is reported as too old. A CLI whose version cannot be probed is run, and its output is trusted only as far as it reads (see "What a verdict carries: problem items").
- **API** — on first use against a base URL, the extension probes `GET /v1/version` and asks a **capability** question ("does this server do X?"), never a bare version question ("how new is this server?"). See below.

### How the API capability gate decides

Several implementations answer `GET /v1/version`, each on its own release line: a bare open-source runner reports `implementation: "pipelex-api"`, the hosted plane reports `"pipelex-hosted"` (the platform front door, which proxies `/validate` to a runner whose version it never reports), and the local runtime reports `"pipelex"`. Their numbers are unrelated, so a minimum version is only meaningful together with the identity it applies to.

Every floor is therefore keyed on `(implementation, version)`, and the gate resolves in this order:

1. the requirement names an `extensions` token and the server advertises it → **capable** (a server asserting what it does beats us inferring it);
2. the implementation is unrecognized, or unreported, or we hold no floor for that particular implementation → **capable**;
3. the reported version is not a clean release (prerelease / dev / non-semver) → **capable**;
4. otherwise compare against that implementation's floor.

Everything the gate does not understand passes. A false alarm against a healthy server is worse than a missed warning, because a missed warning is caught downstream anyway: the real guarantee is that an `is_valid: false` verdict arriving without a readable item in `errors[]` is rejected with its own remedy, from the response itself. The gate is only the earlier, friendlier signal.

Floors are deliberately sparse. `structured validation diagnostics` carries one for `pipelex-api` (≥ 0.90.0, the first release whose `/validate` lists an invalid verdict's faults as problem items, each naming its file as `location.file`, where it listed `validation_errors[]`) and **none for `pipelex-hosted`** — its version describes the front door, not the runner behind the internal proxy, so any floor written there would compare a number from the wrong service. Gating the hosted plane needs an `extensions` token instead.

Every verdict, pass or fail, is logged to the Pipelex output channel with the reason that produced it (`no-floor-for-implementation`, `below-floor`, …), so "why did/didn't I get this warning?" is answerable without a debug build.

The probe is **best-effort**: it is bounded by the same abort signal and per-save timeout as the validation request, so a hung or slow `/version` never delays a save past the configured timeout, and a superseded save abandons it immediately — a probe that aborts, times out, or fails simply skips the gate and lets the real `validate()` call surface any genuine fault. The warning names the implementation alongside its version, and its remedy depends on the host: against a self-hosted server it asks you to upgrade (or move its pipelex pin); against a managed `*.pipelex.com` host — production, dev or staging, none of which you operate — it suggests switching `pipelex.backend` to `cli` until the capability has rolled out.
