import { useCallback, useEffect, useRef, useState } from 'react';
import { LockfileError } from '../core/lockfile';
import { inspect } from '../core/run';
import type { Report } from '../core/types';
import { EXAMPLE_AFTER, EXAMPLE_BEFORE } from '../example';
import { LockInput } from './LockInput';
import { Results } from './Results';

type State =
  | { kind: 'idle' }
  | { kind: 'busy'; done: number; total: number }
  | { kind: 'error'; message: string }
  | { kind: 'done'; report: Report; days: number };

export function App() {
  const [before, setBefore] = useState(EXAMPLE_BEFORE);
  const [after, setAfter] = useState(EXAMPLE_AFTER);
  const [days, setDays] = useState(7);
  const [state, setState] = useState<State>({ kind: 'idle' });
  const run = useRef(0);

  const check = useCallback(async (from: string, to: string, cooldownDays: number) => {
    const id = ++run.current;
    const update = (next: State) => {
      if (id === run.current) setState(next);
    };
    if (!to.trim()) return update({ kind: 'error', message: 'Add the lockfile after the change. The second box is empty.' });
    update({ kind: 'busy', done: 0, total: 0 });
    try {
      const onProgress = (done: number, total: number) => update({ kind: 'busy', done, total });
      const report = await inspect({ before: from, after: to, cooldownDays, onProgress });
      update({ kind: 'done', report, days: cooldownDays });
    } catch (error) {
      const message = error instanceof LockfileError ? error.message : 'The inspection failed. Check your connection and try again.';
      update({ kind: 'error', message });
    }
  }, []);

  // Show a real result straight away.
  useEffect(() => {
    void check(EXAMPLE_BEFORE, EXAMPLE_AFTER, 7);
  }, [check]);

  const load = (from: string, to: string) => {
    setBefore(from);
    setAfter(to);
    run.current++;
    setState({ kind: 'idle' });
  };

  return (
    <>
      <header>
        <p className="mark">
          Trust<span>Diff</span>
        </p>
        <a href="https://github.com/akx-vishnu/trustdiff">Source</a>
      </header>
      <main>
        <h1>A lockfile change is a list of strangers you are about to let in.</h1>
        <p className="lede">
          Give TrustDiff the lockfile before and after. It checks every changed package for known malware, removed releases, new publishers, lost provenance, new
          install scripts and releases that are too fresh.
        </p>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void check(before, after, days);
          }}
        >
          <div className="sheets">
            <LockInput label="Before" hint="The lockfile on your main branch. Leave empty for a new project." value={before} onChange={setBefore} />
            <LockInput label="After" hint="The lockfile in the pull request." value={after} onChange={setAfter} />
          </div>
          <div className="controls">
            <label>
              Cooldown
              <input type="number" min={0} max={90} value={days} onChange={(e) => setDays(Math.min(90, Math.max(0, Number(e.target.value) || 0)))} />
              days
            </label>
            <button type="submit" className="primary" disabled={state.kind === 'busy'}>
              Inspect the change
            </button>
            <button type="button" onClick={() => load('', '')}>
              Clear
            </button>
            <button type="button" onClick={() => load(EXAMPLE_BEFORE, EXAMPLE_AFTER)}>
              Load example
            </button>
          </div>
          <p className="hint">
            The files stay in your browser. Only package names and versions are sent, to the npm registry and the OSV database. The example is a made-up pull
            request built from real releases.
          </p>
        </form>

        <div aria-live="polite">
          {state.kind === 'busy' && <p className="busy">Inspecting{state.total ? ` ${state.done} of ${state.total} packages` : ''}…</p>}
          {state.kind === 'error' && (
            <p className="notice" role="alert">
              {state.message}
            </p>
          )}
        </div>
        {state.kind === 'done' && <Results report={state.report} cooldownDays={state.days} />}
      </main>
      <footer>
        <p>
          TrustDiff reads metadata, not code. A package with nothing flagged can still be malicious. Built by <a href="https://akshajvnair.vercel.app" target="_blank" rel="noreferrer">Akshaj V Nair</a> ·{' '}<a href="https://github.com/akx-vishnu" target="_blank" rel="noreferrer" aria-label="akx-vishnu on GitHub"><svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true" style={{ verticalAlign: '-2px' }}><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" /></svg> akx-vishnu</a>.
        </p>
      </footer>
    </>
  );
}
