import { describe, expect, it } from 'vitest';
import { diffLocks, LockfileError, parseLockfile } from './lockfile';
import { compareVersions, majorOf } from './semver';

const lock = (packages: Record<string, unknown>) => JSON.stringify({ lockfileVersion: 3, packages: { '': {}, ...packages } });
const parse = (packages: Record<string, unknown>) => parseLockfile(lock(packages), 'x');

describe('parseLockfile', () => {
  it('reads nested, scoped and aliased packages and skips workspace links', () => {
    const result = parse({
      'node_modules/a': { version: '1.0.0', hasInstallScript: true },
      'node_modules/b/node_modules/@s/c': { version: '2.0.0', dev: true },
      'node_modules/alias': { name: 'real-name', version: '3.0.0' },
      'node_modules/local': { link: true },
      'packages/local': { version: '0.0.1' },
    });
    expect([...result.keys()]).toEqual(['a', '@s/c', 'real-name']);
    expect(result.get('a')![0]!.hasInstallScript).toBe(true);
    expect(result.get('@s/c')![0]!.dev).toBe(true);
  });

  it.each([
    ['nonsense', /not valid JSON/],
    ['{"lockfileVersion":1,"dependencies":{}}', /lockfileVersion 1/],
    ['{"name":"x"}', /no "packages" section/],
    ['null', /no "packages" section/],
  ])('rejects %s with a useful message', (text, message) => {
    expect(() => parseLockfile(text, 'After')).toThrow(LockfileError);
    expect(() => parseLockfile(text, 'After')).toThrow(message);
  });
});

describe('diffLocks', () => {
  it('classifies added, updated, downgraded and removed packages', () => {
    const diff = diffLocks(
      parse({ 'node_modules/up': { version: '1.0.0' }, 'node_modules/down': { version: '2.0.0' }, 'node_modules/gone': { version: '1.0.0' } }),
      parse({ 'node_modules/up': { version: '1.1.0' }, 'node_modules/down': { version: '1.0.0' }, 'node_modules/new': { version: '1.0.0' } }),
    );
    expect(diff.changes.map((c) => [c.name, c.kind])).toEqual([
      ['up', 'updated'],
      ['down', 'downgraded'],
      ['new', 'added'],
    ]);
    expect(diff.removed).toEqual(['gone']);
  });

  it('flags a version whose contents changed', () => {
    const diff = diffLocks(
      parse({ 'node_modules/a': { version: '1.0.0', integrity: 'sha512-a' } }),
      parse({ 'node_modules/a': { version: '1.0.0', integrity: 'sha512-b' } }),
    );
    expect(diff.changes[0]!.kind).toBe('rebuilt');
  });

  it('pairs a new copy with the nearest lower version', () => {
    const diff = diffLocks(
      parse({ 'node_modules/a': { version: '1.0.0' }, 'node_modules/b/node_modules/a': { version: '3.0.0' } }),
      parse({ 'node_modules/a': { version: '1.2.0' }, 'node_modules/b/node_modules/a': { version: '3.0.0' } }),
    );
    expect(diff.changes).toHaveLength(1);
    expect(diff.changes[0]!.from!.version).toBe('1.0.0');
  });
});

describe('semver', () => {
  it('orders numerically and puts prereleases first', () => {
    expect(compareVersions('1.10.0', '1.9.0')).toBeGreaterThan(0);
    expect(compareVersions('1.0.0-rc.2', '1.0.0')).toBeLessThan(0);
    expect(compareVersions('1.0.0-rc.10', '1.0.0-rc.2')).toBeGreaterThan(0);
    expect(compareVersions('1.0.0+build', '1.0.0')).toBe(0);
    expect(majorOf('12.1.0')).toBe(12);
  });
});
