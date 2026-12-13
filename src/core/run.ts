import { analyze, isRegistryUrl, rank, verdictFor } from './analyze';
import { diffLocks, parseLockfile } from './lockfile';
import { factsFor, registryUrl, type Packument } from './registry';
import type { Change, RegistryFacts, Report } from './types';

export const MAX_REGISTRY_LOOKUPS = 150;
const CONCURRENCY = 6;
const OSV_BATCH = 500;

export interface Options {
  before: string;
  after: string;
  cooldownDays: number;
  now?: Date;
  fetcher?: typeof fetch;
  onProgress?: (done: number, total: number) => void;
}

const key = (name: string, version: string) => `${name}@${version}`;

async function fetchAdvisories(changes: Change[], fetcher: typeof fetch): Promise<Map<string, string[]>> {
  const wanted = new Map<string, { name: string; version: string }>();
  for (const { name, from, to } of changes) {
    for (const entry of [from, to]) if (entry) wanted.set(key(name, entry.version), { name, version: entry.version });
  }
  const list = [...wanted.entries()];
  const found = new Map<string, string[]>();
  for (let i = 0; i < list.length; i += OSV_BATCH) {
    const batch = list.slice(i, i + OSV_BATCH);
    const res = await fetcher('https://api.osv.dev/v1/querybatch', {
      method: 'POST',
      body: JSON.stringify({ queries: batch.map(([, p]) => ({ package: { ecosystem: 'npm', name: p.name }, version: p.version })) }),
    });
    if (!res.ok) throw new Error(`OSV answered ${res.status}`);
    const data = (await res.json()) as { results?: { vulns?: { id: string }[] }[] };
    batch.forEach(([id], j) => found.set(id, (data.results?.[j]?.vulns ?? []).map((v) => v.id)));
  }
  return found;
}

async function fetchFacts(changes: Change[], fetcher: typeof fetch, onProgress?: Options['onProgress']) {
  const byName = new Map<string, Change[]>();
  for (const change of changes) {
    if (!isRegistryUrl(change.to.resolved)) continue;
    byName.set(change.name, [...(byName.get(change.name) ?? []), change]);
  }
  const names = [...byName.keys()].slice(0, MAX_REGISTRY_LOOKUPS);
  const facts = new Map<string, RegistryFacts>();
  const failed: string[] = [];
  let next = 0;
  let done = 0;

  const worker = async () => {
    while (next < names.length) {
      const name = names[next++]!;
      try {
        const res = await fetcher(registryUrl(name));
        if (!res.ok && res.status !== 404) throw new Error(`registry answered ${res.status}`);
        const doc = res.status === 404 ? {} : ((await res.json()) as Packument);
        for (const c of byName.get(name)!) facts.set(key(name, c.to.version), factsFor(doc, c.to.version));
      } catch {
        failed.push(name);
      }
      onProgress?.(++done, names.length);
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  return { facts, failed, skipped: byName.size - names.length };
}

export async function inspect(options: Options): Promise<Report> {
  const { cooldownDays, now = new Date(), fetcher = fetch.bind(globalThis), onProgress } = options;
  // An empty "before" means a brand new project: every package is new.
  const before = options.before.trim() ? parseLockfile(options.before, 'Before') : new Map();
  const after = parseLockfile(options.after, 'After');
  const { changes, removed } = diffLocks(before, after);

  const warnings: string[] = [];
  const [advisories, registry] = await Promise.all([
    fetchAdvisories(changes, fetcher).catch(() => {
      warnings.push('The OSV vulnerability and malware lookup failed. Nothing below has been checked against it.');
      return undefined;
    }),
    fetchFacts(changes, fetcher, onProgress),
  ]);
  if (registry.failed.length) warnings.push(`The npm registry could not be read for: ${registry.failed.join(', ')}.`);
  if (registry.skipped > 0) warnings.push(`${registry.skipped} packages were not looked up on the registry (limit ${MAX_REGISTRY_LOOKUPS} per run). They were still checked against OSV.`);

  const packages = changes
    .map((change) =>
      analyze(change, {
        now,
        cooldownDays,
        advisories: advisories && {
          to: advisories.get(key(change.name, change.to.version)) ?? [],
          from: change.from ? (advisories.get(key(change.name, change.from.version)) ?? []) : [],
        },
        facts: registry.facts.get(key(change.name, change.to.version)),
      }),
    )
    .sort((a, b) => rank(a) - rank(b) || a.change.name.localeCompare(b.change.name));

  return { verdict: verdictFor(packages), packages, removed, warnings };
}
