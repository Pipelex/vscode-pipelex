import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

// The adapter runs on import, so each test imports it afresh over a stub page.
const rendered = vi.hoisted(() => ({ props: null as any }));
vi.mock('@pipelex/mthds-ui/form-kernel.css', () => ({}));
vi.mock('@pipelex/mthds-ui/graph/react', () => ({ GraphViewer: () => null }));
vi.mock('react-dom/client', () => ({
    createRoot: () => ({ render: (app: any) => { rendered.props = app.type()?.props ?? null; } }),
}));

describe("the direction picked in the graph's toolbar", () => {
    let send: (data: unknown) => void;
    /** The menu's current choice, as mthds-ui puts it on its button; undefined draws no toolbar. */
    let shown: string | undefined;

    beforeEach(async () => {
        vi.resetModules();
        shown = undefined;
        const listeners = new Set<(event: any) => void>();
        vi.stubGlobal('acquireVsCodeApi', () => ({ postMessage: () => {}, setState: () => {} }));
        vi.stubGlobal('window', {
            addEventListener: (_: string, listener: any) => listeners.add(listener),
            removeEventListener: (_: string, listener: any) => listeners.delete(listener),
        });
        vi.stubGlobal('document', {
            getElementById: () => ({ style: {} }),
            querySelector: () => (shown === undefined ? null : { dataset: { direction: shown } }),
        });
        send = data => listeners.forEach(listener => listener({ data }));
        await import('../graph/webview/adapter');
    });

    afterEach(() => vi.unstubAllGlobals());

    /** Send a graph as the host does, and return the direction the viewer is handed. */
    function open(uri: string, direction: string): string {
        send({ type: 'setData', uri, graphspec: { nodes: [], edges: [] }, config: { direction } });
        return rendered.props.config.direction;
    }

    it.each(['LR', 'auto'])('keeps %s across saves of the same file', pick => {
        expect(open('file:///a.mthds', 'TB')).toBe('TB');
        shown = pick;
        expect(open('file:///a.mthds', 'TB')).toBe(pick);
        expect(open('file:///a.mthds', 'TB')).toBe(pick);
    });

    it('keeps the pick over a save that drew no toolbar', () => {
        open('file:///a.mthds', 'TB');
        shown = 'LR';
        open('file:///a.mthds', 'TB');
        shown = undefined;
        expect(open('file:///a.mthds', 'TB')).toBe('LR');
    });

    it('opens another file in the configured direction', () => {
        open('file:///a.mthds', 'TB');
        shown = 'LR';
        open('file:///a.mthds', 'TB');
        expect(open('file:///b.mthds', 'TB')).toBe('TB');
    });

    it('follows the setting on a save when nothing is picked over it', () => {
        open('file:///a.mthds', 'TB');
        shown = 'TB';
        expect(open('file:///a.mthds', 'LR')).toBe('LR');
    });

    it('reads an attribute the installed mthds-ui still writes', () => {
        const dist = path.resolve(__dirname, '../../../node_modules/@pipelex/mthds-ui/dist/graph/react/index.js');
        expect(fs.readFileSync(dist, 'utf-8')).toMatch(/"data-direction": directionChoice, "data-drawn-direction": direction\b/);
    });
});
