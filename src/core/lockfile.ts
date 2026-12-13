import { compareVersions } from './semver';
import type { Change, Diff, LockEntry } from './types';

export class LockfileError extends Error {}

/** All copies of every installed package, keyed by package name. */
export type Lock = Map<string, LockEntry[]>;

const str = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export function parseLockfile(text: string, label: string): Lock {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new LockfileError(`${label}: this is not valid JSON. Paste the whole package-lock.json file.`);
  }
  if (!isObject(json) || !isObject(json.packages)) {
    const old = isObject(json) && isObject(json.dependencies);
    throw new LockfileError(
      old
        ? `${label}: lockfileVersion 1 is not supported. Run "npm install" with npm 7 or newer to upgrade it.`
        : `${label}: no "packages" section found. TrustDiff reads npm's package-lock.json (lockfileVersion 2 or 3).`,
    );
  }
  const lock: Lock = new Map();
  for (const [path, raw] of Object.entries(json.packages)) {
    const at = path.lastIndexOf('node_modules/');
    if (at < 0 || !isObject(raw) || raw.link === true) continue;
    const name = str(raw.name) ?? path.slice(at + 'node_modules/'.length);
    const version = str(raw.version);
    if (!version) continue;
    const entry: LockEntry = {
      name,
      version,
      resolved: str(raw.resolved),
      integrity: str(raw.integrity),
      license: str(raw.license),
      hasInstallScript: raw.hasInstallScript === true,
      dev: raw.dev === true,
    };
    const copies = lock.get(name);
    if (!copies) lock.set(name, [entry]);
    else if (!copies.some((c) => c.version === version && c.resolved === entry.resolved)) copies.push(entry);
  }
  return lock;
}

/** The version a new one most likely replaced: the nearest lower, else the highest. */
function predecessor(copies: LockEntry[], version: string): LockEntry {
  const sorted = [...copies].sort((a, b) => compareVersions(a.version, b.version));
  return sorted.filter((c) => compareVersions(c.version, version) <= 0).at(-1) ?? sorted.at(-1)!;
}

export function diffLocks(before: Lock, after: Lock): Diff {
  const changes: Change[] = [];
  for (const [name, copies] of after) {
    const old = before.get(name);
    for (const to of copies) {
      if (!old) {
        changes.push({ name, kind: 'added', to });
        continue;
      }
      const same = old.find((o) => o.version === to.version);
      if (same) {
        const swapped = (same.integrity && to.integrity && same.integrity !== to.integrity) || (same.resolved && to.resolved && same.resolved !== to.resolved);
        if (swapped) changes.push({ name, kind: 'rebuilt', from: same, to });
        continue;
      }
      const from = predecessor(old, to.version);
      changes.push({ name, kind: compareVersions(to.version, from.version) < 0 ? 'downgraded' : 'updated', from, to });
    }
  }
  const removed = [...before.keys()].filter((name) => !after.has(name)).sort();
  return { changes, removed };
}
