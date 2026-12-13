export interface LockEntry {
  name: string;
  version: string;
  resolved?: string;
  integrity?: string;
  license?: string;
  hasInstallScript: boolean;
  dev: boolean;
}

export type ChangeKind = 'added' | 'updated' | 'downgraded' | 'rebuilt';

export interface Change {
  name: string;
  kind: ChangeKind;
  /** Previous version, when the package already existed. */
  from?: LockEntry;
  to: LockEntry;
}

export interface Diff {
  changes: Change[];
  removed: string[];
}

/** What the registry knows about one version, relative to the releases before it. */
export interface RegistryFacts {
  status: 'ok' | 'unpublished' | 'placeholder' | 'missing';
  publishedAt?: string;
  publisher?: string;
  trustedPublisher: boolean;
  priorPublishers: string[];
  provenance: boolean;
  priorProvenance: boolean;
  previousReleaseAt?: string;
  deprecated?: string;
}

export type Severity = 'critical' | 'high' | 'medium' | 'low' | 'info';

export interface Finding {
  code: string;
  severity: Severity;
  title: string;
  detail: string;
  link?: { label: string; url: string };
}

export interface PackageReport {
  change: Change;
  findings: Finding[];
  /** False when the registry could not be consulted for this package. */
  checked: boolean;
}

export type Verdict = 'blocked' | 'hold' | 'read' | 'clear' | 'incomplete';

export interface Report {
  verdict: Verdict;
  packages: PackageReport[];
  removed: string[];
  /** Problems that limit how much the report can be trusted. */
  warnings: string[];
}
