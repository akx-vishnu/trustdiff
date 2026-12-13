import { describe, expect, it, vi } from 'vitest';
import { inspect } from './run';

const lock = (version: string) => JSON.stringify({ lockfileVersion: 3, packages: { 'node_modules/a': { version } } });
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const fake = (osv: () => Response, registry: () => Response) =>
  vi.fn(async (url: RequestInfo | URL) => (String(url).includes('osv.dev') ? osv() : registry())) as typeof fetch;
const doc = { time: { '2.0.0': '2020-01-01' }, versions: { '2.0.0': {} } };

describe('inspect', () => {
  const base = { before: lock('1.0.0'), after: lock('2.0.0'), cooldownDays: 7 };

  it('combines the lockfile, OSV and the registry', async () => {
    const fetcher = fake(
      () => json({ results: [{}, { vulns: [{ id: 'MAL-9' }] }] }),
      () => json(doc),
    );
    const report = await inspect({ ...base, fetcher });
    expect(report.verdict).toBe('blocked');
    expect(report.packages[0]!.findings.map((f) => f.code)).toEqual(['malware', 'major']);
  });

  it('says what it could not check', async () => {
    const fetcher = fake(
      () => json({}, 500),
      () => json({}, 500),
    );
    const report = await inspect({ ...base, fetcher });
    expect(report.warnings).toHaveLength(2);
    expect(report.packages[0]!.checked).toBe(false);
  });

  it('treats an empty before file as all new and a 404 as missing', async () => {
    const fetcher = fake(
      () => json({ results: [{}] }),
      () => json({}, 404),
    );
    const report = await inspect({ ...base, before: '  ', fetcher });
    expect(report.packages[0]!.change.kind).toBe('added');
    expect(report.packages[0]!.findings[0]!.code).toBe('missing');
  });
});
