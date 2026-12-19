import React from 'react';
import { createRoot } from 'react-dom/client';
import { TOOLBAR_BUTTON, TOOLBAR_BUTTONS } from '@pipelex/mthds-ui';
import type {
    GraphConfig,
    GraphStyleId,
    GraphTheme,
    GraphThemeMode,
    ValidationIssue,
    ValidationState,
} from '@pipelex/mthds-ui';
import { GraphViewer, type GraphArtifacts } from '@pipelex/mthds-ui/graph/react';
// The form kernel's prebuilt stylesheet, which styles the controls the detail
// panel renders a data node's value with. mthds-ui stopped injecting it from
// `graph/react` in 0.25.0, because no single cascade position served a host
// with Tailwind of its own; a host without Tailwind, which this webview is,
// imports it once itself. esbuild emits it into `graph.css` beside the
// renderer's own sheets, inside `@layer mthds-form`, so `shell.css`'s unlayered
// rules still win every tie. `scripts/build.mjs` fails the build if it is lost.
import '@pipelex/mthds-ui/form-kernel.css';

// VS Code webview API
const vscode = acquireVsCodeApi();

// Pre-React message queue: captures messages arriving before React mounts
const _preReactQueue: any[] = [];
let _reactReady = false;
const _globalListener = function(event: MessageEvent) {
    if (!_reactReady) {
        _preReactQueue.push(event.data);
    }
};
window.addEventListener('message', _globalListener);

// State managed by the adapter, passed as props to GraphViewer.
// Direction and showControllers seeds live in `currentConfig`. GraphViewer reads
// `config.showControllers` as an initial value and `config.direction` again for
// every new GraphSpec, and owns both toggles in between.
//
// `currentGraph` is the graphspec together with the `/validate` artifacts the
// host read from beside a run's graphspec: what the detail panel needs before it
// can show a data node's VALUE rather than only the concept's structure table.
// `pipeIoContracts` names the payload's shape, `outputForm` says what the result
// IS, and the optional `inputForm` covers the method's own inputs, which no pipe
// produced. They travel as one bundle because the panel looks each descriptor up
// by the pipe refs of THIS graph. A view whose artifacts the host does not hold
// — a `.mthds` static graph, or a run written before the runtime emitted them —
// carries the graphspec alone, which is mthds-ui's documented floor, not a
// degraded mode: a data tab opening onto an empty pane would read as data that
// failed to load. Built once per setData, so every other re-render (a theme
// flip, a validation update) hands GraphViewer the same object.
let currentGraph: GraphArtifacts | null = null;
let currentConfig: GraphConfig = {};
let currentUri: string | null = null;
let renderApp: (() => void) | null = null;

// The host-injected environment theme for GraphViewer's `system` mode. The
// webview's own `prefers-color-scheme` is unreliable, so the host detects the
// VS Code theme and re-sends this on every editor theme switch (setSystemTheme).
let currentSystemTheme: GraphTheme | undefined;

// The theme *mode* last reported to the host for persistence. Seeded from each
// setData's `config.theme` so a mere environment flip (which keeps the mode at
// `system` while the resolved theme changes) is NOT mistaken for a user toggle.
// Only a genuine mode change — the user cycling the in-graph theme button —
// gets forwarded so the host can persist it (see onThemeChange).
let lastReportedMode: GraphThemeMode | undefined;

// The style last reported to the host for persistence, seeded from each
// setData's `config.graphStyle` the same way. GraphViewer reports a style it
// adopted from a changed `config.graphStyle` too, and that value came FROM the
// setting; only a pick in the toolbar's style menu is news to the host.
let lastReportedStyle: GraphStyleId | undefined;

// The toolbar validation widget's state. Seeded from each setData payload and
// updated by lightweight setValidationStatus messages (the setSystemTheme
// pattern — no re-layout, no viewport reset). Null keeps the widget hidden,
// which only a graphspec-json view does: a `.mthds` graph always carries a
// state, `unvalidated` when nothing validates it.
let currentValidation: { state: ValidationState; issues: ValidationIssue[] } | null = null;

// Held so we can preserve the viewport across same-file refreshes.
let reactFlowInstance: any = null;

// The direction the host last sent, and the one the reader picked over it in the
// toolbar's direction menu. GraphViewer opens every new GraphSpec in
// `config.direction` and reports no pick, and a save always brings a new
// GraphSpec, so the pick is read off the toolbar and sent back in as the
// config's direction while the file stays the same.
let hostDirection: GraphConfig['direction'];
let pickedDirection: GraphConfig['direction'];

let lastSelectedPipeNode: { nodeId: string; pipeCode?: string; domainCode?: string } | null = null;

// Every toolbar button but "Download as image", which cannot work here: the
// library draws the picture in a frame it styles with an inline `<style>`, which
// this webview's Content-Security-Policy refuses (`style-src` takes a nonce), so a
// press would fail with nothing but a console line. A button a later mthds-ui
// adds shows by itself.
const SHOWN_TOOLBAR_BUTTONS = TOOLBAR_BUTTONS.filter(button => button !== TOOLBAR_BUTTON.DOWNLOAD);

// --- Callbacks passed to GraphViewer ---

function onNavigateToPipe(pipeCode: string) {
    const selected = lastSelectedPipeNode?.pipeCode === pipeCode ? lastSelectedPipeNode : null;
    vscode.postMessage({
        type: 'navigateToPipe',
        pipeCode,
        nodeId: selected?.nodeId,
        domainCode: selected?.domainCode,
    });
}

function onNodeSelect(nodeId: string, nodeData: any) {
    const pipeCode = typeof nodeData?.pipeCode === 'string'
        ? nodeData.pipeCode
        : typeof nodeData?.labelText === 'string'
            ? nodeData.labelText
            : undefined;
    if (!pipeCode) {
        lastSelectedPipeNode = null;
        return;
    }
    const specNode = currentGraph?.graphSpec.nodes?.find(n => n.id === nodeId && n.pipe_code === pipeCode);
    lastSelectedPipeNode = {
        nodeId,
        pipeCode,
        domainCode: specNode?.domain_code,
    };
}

function onReactFlowInit(instance: any) {
    reactFlowInstance = instance;
}

// The user cycled the in-graph theme toggle (dark → light → system). Forward
// the new *mode* so the host can persist it to `pipelex.graph.theme` and restore
// it on the next open / VS Code restart. Deduped against the last reported mode
// so an environment-driven `system` re-resolve (same mode, different resolved
// theme) is not persisted as if the user had picked it.
function onThemeChange(mode: GraphThemeMode) {
    if (mode === lastReportedMode) return;
    lastReportedMode = mode;
    vscode.postMessage({ type: 'themeModeChanged', mode });
}

// The user picked a style from the toolbar's style menu. Forward it so the host
// persists it to `pipelex.graph.style` and the next graph opens in it. Deduped
// against the last reported style, so a style adopted from the host's own
// config is not echoed back as if the user had picked it.
function onGraphStyleChange(style: GraphStyleId) {
    if (style === lastReportedStyle) return;
    lastReportedStyle = style;
    vscode.postMessage({ type: 'graphStyleChanged', style });
}

// A validation issue row was clicked. The host resolves the index against its
// retained per-issue jump targets (never a path from the webview) and opens the
// owning file — the same index-based mechanism as always.
function onValidationIssueClick(index: number) {
    vscode.postMessage({ type: 'navigateToError', index });
}

/**
 * The direction menu's current choice, which mthds-ui puts on the menu's button
 * as `data-direction` (its docs/graph-toolbar.md). Undefined while no toolbar is
 * drawn, such as behind an error state.
 */
function shownDirectionChoice(): GraphConfig['direction'] {
    const button = document.querySelector<HTMLElement>('#root [data-direction][data-drawn-direction]');
    return button?.dataset.direction as GraphConfig['direction'];
}

// --- Message handling ---

function handleMessage(event: { data: any }) {
    const message = event.data;
    if (message.type === 'setSystemTheme') {
        // Editor theme switched. Update only the injected environment theme and
        // re-render — GraphViewer re-resolves `system` while keeping the graph,
        // viewport, and any manual theme pin intact.
        currentSystemTheme = message.systemTheme;
        if (renderApp) renderApp();
        return;
    }
    if (message.type === 'setToolbarPosition') {
        // The pipelex.graph.toolbarPosition setting changed. Update only that
        // config field and re-render — GraphViewer re-resolves
        // `config.toolbarPosition` reactively, so the toolbar moves without
        // re-running analysis or resetting the viewport.
        currentConfig = { ...currentConfig, toolbarPosition: message.toolbarPosition };
        if (renderApp) renderApp();
        return;
    }
    if (message.type === 'setValidationStatus') {
        // The host's validator progressed (validating → valid | invalid |
        // error). Update only the widget state and re-render — the graph,
        // layout, and viewport are untouched.
        currentValidation = { state: message.state, issues: message.issues ?? [] };
        if (renderApp) renderApp();
        return;
    }
    if (message.type === 'setData') {
        // Persist the source file URI so VS Code can restore after reload
        if (message.uri) {
            vscode.setState({ uri: message.uri, sourceKind: message.sourceKind });
        }

        // Only preserve viewport for same-file refreshes (e.g., on save).
        // When switching to a different file, let fitView run fresh so the
        // new graph is properly sized instead of inheriting the old zoom.
        const isSameFile = currentUri !== null && message.uri === currentUri;
        const savedViewport = isSameFile && currentGraph && reactFlowInstance
            ? reactFlowInstance.getViewport()
            : null;

        // Hide graph during layout to prevent flash (nodes appear at natural
        // zoom before fitView kicks in). Revealed after layout + fitView settle.
        const rootEl = document.getElementById('root');
        if (!savedViewport && rootEl) {
            rootEl.style.visibility = 'hidden';
        }

        currentUri = message.uri || null;
        lastSelectedPipeNode = null;

        // The artifacts are replaced with the graphspec on every setData, never
        // carried over, so switching from a run that has artifacts to one that
        // has none drops back to the structure table instead of rendering the
        // new graph's payloads against the old method's contracts.
        currentGraph = message.graphspec
            ? { graphSpec: message.graphspec, ...(message.artifacts ?? {}) }
            : null;
        currentConfig = message.config || {};
        // A pick in the direction menu outlives a save of the same file; another
        // file opens in the configured direction.
        if (isSameFile) {
            const shown = shownDirectionChoice();
            if (shown) pickedDirection = shown === hostDirection ? undefined : shown;
        } else {
            pickedDirection = undefined;
        }
        hostDirection = currentConfig.direction;
        if (pickedDirection) currentConfig = { ...currentConfig, direction: pickedDirection };
        currentValidation = message.validation ?? null;
        if (message.config?.systemTheme) {
            currentSystemTheme = message.config.systemTheme;
        }
        // Seed the persist baselines from the host-resolved mode and style so
        // the first genuine user choice (not the initial mount, a systemTheme
        // flip, or a style adopted from this very config) is what gets
        // forwarded for persistence.
        lastReportedMode = currentConfig.theme;
        lastReportedStyle = currentConfig.graphStyle;

        // Theme drives the renderer's palette: GraphViewer applies the full
        // light/dark palette (getPaletteForTheme) as inline styles on its own
        // container, so the host passes only `config.theme` (the mode) plus the
        // injected `systemTheme`, never a `paletteColors` override (which would
        // shadow that palette).

        if (renderApp) renderApp();

        // Restore viewport or reveal after GraphViewer's layout timeout (100ms)
        // plus its fitView. 200ms gives enough time for both to settle.
        if (savedViewport) {
            setTimeout(() => {
                if (reactFlowInstance) {
                    reactFlowInstance.setViewport(savedViewport);
                }
            }, 200);
        } else if (rootEl) {
            setTimeout(() => {
                rootEl.style.visibility = 'visible';
            }, 200);
        }
    }
}

// --- React mount ---

function App() {
    // Defer mounting GraphViewer until setData arrives. The viewer reads
    // `config.showControllers` and `config.foldMode` in useState initializers
    // that only run on first render; if we mount with an
    // empty config (the pre-message state), those toggles latch to the
    // mthds-ui defaults and never pick up the host's preferences.
    //
    // Keying on `currentUri` forces a remount when the panel is reused for a
    // different file (methodGraphPanel.show() reveals the existing panel
    // instead of recreating it). Without the key, React reconciles a single
    // GraphViewer instance across files and the useState-seeded toggles stay
    // latched to the first graph's config. Same-URI refreshes (save) keep the
    // same key, preserving viewport + interactive state as before.
    if (currentGraph === null) return null;
    return React.createElement(GraphViewer, {
        key: currentUri ?? 'graphviewer',
        // The graphspec and, on a run graph whose artifacts were on disk, the
        // descriptors the detail panel renders a data node's value from.
        // GraphViewer renders a value only when BOTH `pipeIoContracts` and
        // `outputForm` are in it; the host sends the pair or nothing (see
        // runArtifacts.ts).
        graph: currentGraph,
        config: currentConfig,
        // Host-injected environment theme for `system` mode (the webview's own
        // `prefers-color-scheme` is unreliable). Reactive: a setSystemTheme
        // re-render flips the `system`-mode palette without remounting.
        systemTheme: currentSystemTheme,
        // Persist the in-graph theme toggle to `pipelex.graph.theme` so it
        // survives panel reloads and VS Code restarts.
        onThemeChange,
        // The toolbar's style menu, offering every style mthds-ui registers.
        // The style the graph opens in is `config.graphStyle`, from the
        // `pipelex.graph.style` setting; a pick in the menu redraws the graph
        // in place and is persisted to that setting for the next open.
        styleMenu: true,
        toolbarButtons: SHOWN_TOOLBAR_BUTTONS,
        onGraphStyleChange,
        onNavigateToPipe,
        onNodeSelect,
        onReactFlowInit,
        // The toolbar validation widget: hidden while currentValidation is null
        // (GraphViewer treats an undefined validationState as "feature off").
        validationState: currentValidation?.state,
        validationIssues: currentValidation?.issues,
        onValidationIssueClick,
    });
}

// Mount React
const root = createRoot(document.getElementById('root')!);

renderApp = () => {
    root.render(React.createElement(App));
};
renderApp();

// Signal that React is ready and drain pre-mount queue
_reactReady = true;
window.removeEventListener('message', _globalListener);
window.addEventListener('message', handleMessage);
vscode.postMessage({ type: 'webviewReady' });
for (const queued of _preReactQueue) {
    handleMessage({ data: queued });
}
_preReactQueue.length = 0;
