import { compareVersions } from './semver';
import type { RegistryFacts } from './types';

interface VersionDoc {
  _npmUser?: { name?: string; trustedPublisher?: unknown };
  dist?: { attestations?: unknown };
  deprecated?: unknown;
}

export interface Packument {
  'dist-tags'?: { latest?: string };
  time?: Record<string, unknown>;
  versions?: Record<string, VersionDoc>;
}

export const registryUrl = (name: string): string => `https://registry.npmjs.org/${name.replace('/', '%2F')}`;

/** Reduce a full registry document to the facts about one version. */
export function factsFor(doc: Packument, version: string): RegistryFacts {
  const versions = doc.versions ?? {};
  const time = doc.time ?? {};
  const published = typeof time[version] === 'string' ? (time[version] as string) : undefined;
  const at = (v: string): string => (typeof time[v] === 'string' ? (time[v] as string) : '');

  // Releases that came out before this one, oldest first.
  const prior = Object.keys(versions)
    .filter((v) => v !== version && at(v) && (published ? at(v) < published : compareVersions(v, version) < 0))
    .sort((a, b) => at(a).localeCompare(at(b)));
  const last = prior.at(-1);
  const meta = versions[version];

  const placeholder = doc['dist-tags']?.latest?.endsWith('-security') ?? false;
  const status = placeholder ? 'placeholder' : meta ? 'ok' : published ? 'unpublished' : 'missing';

  return {
    status,
    publishedAt: published,
    publisher: meta?._npmUser?.name,
    trustedPublisher: Boolean(meta?._npmUser?.trustedPublisher),
    priorPublishers: [...new Set(prior.map((v) => versions[v]?._npmUser?.name).filter((n): n is string => Boolean(n)))],
    provenance: Boolean(meta?.dist?.attestations),
    priorProvenance: Boolean(last && versions[last]?.dist?.attestations),
    previousReleaseAt: last ? at(last) : undefined,
    deprecated: typeof meta?.deprecated === 'string' ? meta.deprecated : undefined,
  };
}
