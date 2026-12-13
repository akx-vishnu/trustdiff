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
          TrustDiff reads metadata, not code. A package with nothing flagged can still be malicious. Built by{' '}
          <a href="https://akshajvnair-dev.vercel.app">Akshaj V Nair</a>.
        </p>
      </footer>
    </>
  );
}
