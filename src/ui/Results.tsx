import { useState } from 'react';
import { worstOf } from '../core/analyze';
import { cooldownConfig, toMarkdown, VERDICTS } from '../core/export';
import type { PackageReport, Report, Severity } from '../core/types';

const LABELS: Record<Severity, string> = { critical: 'Critical', high: 'High', medium: 'Medium', low: 'Low', info: 'Good news' };

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [state, setState] = useState<'idle' | 'done' | 'failed'>('idle');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setState('done');
    } catch {
      setState('failed');
    }
    setTimeout(() => setState('idle'), 2000);
  };
  return (
    <button type="button" className="ghost" onClick={() => void copy()}>
      {state === 'idle' ? label : state === 'done' ? 'Copied' : 'Copy failed'}
    </button>
  );
}

function Row({ report }: { report: PackageReport }) {
  const { change, findings, checked } = report;
  return (
    <li className={`row sev-${worstOf(report) ?? 'none'}`}>
      <div className="row-head">
        <h3>
          <a href={`https://www.npmjs.com/package/${change.name}`} target="_blank" rel="noreferrer">
            {change.name}
          </a>
        </h3>
        <p className="versions">
          {change.from ? (
            <>
              <span>{change.from.version}</span> <span aria-label="to">→</span> <strong>{change.to.version}</strong>
            </>
          ) : (
            <>
              <span className="new">new</span> <strong>{change.to.version}</strong>
            </>
          )}
          {change.to.dev && <span className="tag">dev</span>}
          {!checked && <span className="tag warn">not fully checked</span>}
        </p>
      </div>
      {findings.length > 0 && (
        <ul className="findings">
          {findings.map((f) => (
            <li key={f.code + (f.link?.label ?? '')}>
              <span className={`pill sev-${f.severity}`}>{LABELS[f.severity]}</span>
              <div>
                <strong>{f.title}</strong>
                <p>
                  {f.detail}{' '}
                  {f.link && (
                    <a href={f.link.url} target="_blank" rel="noreferrer">
                      {f.link.label}
                    </a>
                  )}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

const rows = (list: PackageReport[]) => list.map((p) => <Row key={`${p.change.name}@${p.change.to.version}`} report={p} />);

export function Results({ report, cooldownDays }: { report: Report; cooldownDays: number }) {
  const { verdict, packages, removed, warnings } = report;
  const flagged = packages.filter((p) => p.findings.length);
  const quiet = packages.filter((p) => !p.findings.length);
  const count = (s: Severity) => packages.filter((p) => worstOf(p) === s).length;
  const tally: [string, number][] = [
    ['changed', packages.length],
    ['removed', removed.length],
    ['critical', count('critical')],
    ['high', count('high')],
    ['medium', count('medium')],
  ];

  return (
    <section aria-label="Inspection result">
      <div className="verdict">
        <p className={`stamp v-${verdict}`}>{VERDICTS[verdict].stamp}</p>
        <div>
          <p className="summary">{VERDICTS[verdict].summary}</p>
          <dl className="tally">
            {tally.map(([name, n]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{n}</dd>
              </div>
            ))}
          </dl>
          <CopyButton label="Copy report as Markdown" text={toMarkdown(report)} />
        </div>
      </div>

      {warnings.map((w) => (
        <p key={w} className="notice" role="alert">
          {w}
        </p>
      ))}

      {packages.length === 0 && (
        <p className="empty">No package was added or changed{removed.length ? `, ${removed.length} removed` : ''}. There is nothing new to trust.</p>
      )}
      <ul className="manifest">{rows(flagged)}</ul>
      {quiet.length > 0 && (
        <details className="quiet">
          <summary>{quiet.length} changed with nothing flagged</summary>
          <ul className="manifest">{rows(quiet)}</ul>
        </details>
      )}
      {removed.length > 0 && (
        <details className="quiet">
          <summary>{removed.length} removed</summary>
          <p>{removed.join(', ')}</p>
        </details>
      )}

      <h2>Make the next one wait</h2>
      <p>A cooldown keeps brand-new releases out until others have had time to notice problems.</p>
      <div className="configs">
        {cooldownConfig(cooldownDays).map((c) => (
          <div key={c.file} className="config">
            <div className="sheet-head">
              <strong>{c.file}</strong>
              <CopyButton label="Copy" text={c.body} />
            </div>
            <pre>{c.body}</pre>
            <p className="hint">{c.note}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
