import { describe, expect, it } from 'vitest';
import { analyze, verdictFor, type Context } from './analyze';
import { cooldownConfig, toMarkdown } from './export';
import { factsFor, registryUrl, type Packument } from './registry';
import type { Change, LockEntry, RegistryFacts } from './types';

const entry = (version: string, extra: Partial<LockEntry> = {}): LockEntry => ({ name: 'pkg', version, hasInstallScript: false, dev: false, ...extra });
const change = (extra: Partial<Change> = {}): Change => ({ name: 'pkg', kind: 'updated', from: entry('1.0.0'), to: entry('1.1.0'), ...extra });
const facts = (extra: Partial<RegistryFacts> = {}): RegistryFacts => ({
  status: 'ok',
  publisher: 'ann',
  priorPublishers: ['ann'],
  trustedPublisher: false,
  provenance: false,
  priorProvenance: false,
  ...extra,
});
const context = (extra: Partial<Context> = {}): Context => ({
  now: new Date('2026-01-10T00:00:00Z'),
  cooldownDays: 7,
  advisories: { to: [], from: [] },
  facts: facts(),
  ...extra,
});
const codes = (c: Change, ctx: Context) => analyze(c, ctx).findings.map((f) => f.code);

describe('analyze', () => {
  it('stays quiet about an ordinary update', () => {
    expect(codes(change(), context())).toEqual([]);
  });

  it('separates malware, advisories and fixes', () => {
    expect(codes(change(), context({ advisories: { to: ['MAL-1', 'GHSA-1'], from: [] } }))).toEqual(['malware', 'vulnerable']);
    expect(codes(change(), context({ advisories: { to: [], from: ['GHSA-old'] } }))).toEqual(['fixes']);
  });

  it('applies the cooldown to fresh releases only', () => {
    const fresh = context({ facts: facts({ publishedAt: '2026-01-08T00:00:00Z' }) });
    expect(codes(change(), fresh)).toContain('young');
    expect(codes(change(), { ...fresh, cooldownDays: 1 })).not.toContain('young');
  });

  it('flags a long silence', () => {
    expect(codes(change(), context({ facts: facts({ publishedAt: '2025-06-01', previousReleaseAt: '2023-01-01' }) }))).toContain('dormant');
  });

  it('flags a new publisher and lost provenance, but not a move to trusted publishing', () => {
    expect(codes(change(), context({ facts: facts({ publisher: 'eve', priorProvenance: true }) }))).toEqual(['publisher', 'provenance']);
    expect(codes(change(), context({ facts: facts({ publisher: 'GitHub Actions', trustedPublisher: true, provenance: true }) }))).toEqual([]);
  });

  it('reports removed, placeholder and unknown releases', () => {
    expect(codes(change(), context({ facts: facts({ status: 'unpublished' }) }))).toEqual(['unpublished']);
    expect(codes(change(), context({ facts: facts({ status: 'placeholder' }) }))).toEqual(['placeholder']);
    expect(codes(change(), context({ facts: facts({ status: 'missing' }) }))).toEqual(['missing']);
  });

  it('reads risk straight from the lockfile', () => {
    const risky = change({ from: entry('1.0.0', { license: 'A' }), to: entry('2.0.0', { hasInstallScript: true, license: 'B' }) });
    expect(codes(risky, context())).toEqual(['new-script', 'major', 'license']);
    expect(codes(change({ kind: 'added', from: undefined, to: entry('1.0.0', { hasInstallScript: true }) }), context())).toEqual(['script']);
    expect(codes(change({ kind: 'rebuilt', to: entry('1.0.0') }), context())).toEqual(['swapped']);
    expect(codes(change({ to: entry('1.1.0', { resolved: 'https://evil.test/pkg.tgz' }) }), context())).toEqual(['source']);
    expect(codes(change({ to: entry('1.1.0', { resolved: 'https://registry.npmjs.org/pkg/-/pkg-1.1.0.tgz' }) }), context())).toEqual(['integrity']);
  });

  it('never calls a result clear when a check did not run', () => {
    expect(verdictFor([analyze(change(), context())])).toBe('clear');
    expect(verdictFor([analyze(change(), context({ advisories: undefined }))])).toBe('incomplete');
    expect(verdictFor([analyze(change(), context({ facts: undefined }))])).toBe('incomplete');
    expect(verdictFor([analyze(change(), context({ advisories: { to: ['MAL-1'], from: [] } }))])).toBe('blocked');
  });
});

describe('factsFor', () => {
  const doc: Packument = {
    'dist-tags': { latest: '1.1.0' },
    time: { '1.0.0': '2024-01-01', '1.0.1': '2024-02-01', '1.1.0': '2024-03-01' },
    versions: {
      '1.0.0': { _npmUser: { name: 'ann' }, dist: { attestations: {} } },
      '1.1.0': { _npmUser: { name: 'eve' }, deprecated: 'old' },
    },
  };

  it('compares a release with the ones before it', () => {
    expect(factsFor(doc, '1.1.0')).toMatchObject({
      status: 'ok',
      publisher: 'eve',
      priorPublishers: ['ann'],
      priorProvenance: true,
      provenance: false,
      previousReleaseAt: '2024-01-01',
      deprecated: 'old',
    });
  });

  it('tells unpublished, unknown and placeholder apart', () => {
    expect(factsFor(doc, '1.0.1').status).toBe('unpublished');
    expect(factsFor(doc, '9.9.9').status).toBe('missing');
    expect(factsFor({ 'dist-tags': { latest: '0.0.1-security' } }, '1.0.0').status).toBe('placeholder');
  });

  it('encodes scoped names', () => {
    expect(registryUrl('@s/name')).toBe('https://registry.npmjs.org/@s%2Fname');
  });
});

describe('export', () => {
  it('writes a Markdown report', () => {
    const report = analyze(change(), context({ advisories: { to: ['MAL-1'], from: [] } }));
    const text = toMarkdown({ verdict: 'blocked', packages: [report], removed: [], warnings: ['careful'] });
    expect(text).toContain('Do not merge');
    expect(text).toContain('**pkg** 1.0.0 -> 1.1.0');
    expect(text).toContain('> Warning: careful');
  });

  it('converts days to minutes for pnpm', () => {
    expect(cooldownConfig(7)[1]!.body).toBe('minimumReleaseAge: 10080');
  });
});
