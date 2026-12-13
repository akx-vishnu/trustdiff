import { majorOf } from './semver';
import type { Change, Finding, PackageReport, RegistryFacts, Severity, Verdict } from './types';

export const SEVERITY_ORDER: Severity[] = ['critical', 'high', 'medium', 'low', 'info'];
const DAY = 86_400_000;
const DORMANT_DAYS = 365;

export interface Context {
  now: Date;
  cooldownDays: number;
  /** Advisory ids for the new and previous versions; undefined when the lookup failed. */
  advisories?: { to: string[]; from: string[] };
  /** undefined when the registry was not consulted. */
  facts?: RegistryFacts;
}

export const isRegistryUrl = (url: string | undefined): boolean =>
  !url || /^https:\/\/registry\.(npmjs\.org|yarnpkg\.com)\//.test(url);

const osvLink = (id: string) => ({ label: 'View on OSV', url: `https://osv.dev/vulnerability/${id}` });
const day = (iso: string) => iso.slice(0, 10);

function advisoryFindings({ to, from }: { to: string[]; from: string[] }, change: Change): Finding[] {
  const out: Finding[] = [];
  const malware = to.filter((id) => id.startsWith('MAL-'));
  for (const id of malware) {
    out.push({ code: 'malware', severity: 'critical', title: 'Listed as malicious', detail: `The OSV malicious packages database lists ${change.name}@${change.to.version}.`, link: osvLink(id) });
  }
  const vulns = to.filter((id) => !id.startsWith('MAL-'));
  if (vulns.length) {
    out.push({ code: 'vulnerable', severity: 'medium', title: `${vulns.length} known ${vulns.length === 1 ? 'advisory' : 'advisories'}`, detail: vulns.join(', '), link: osvLink(vulns[0]!) });
  }
  const fixed = from.filter((id) => !to.includes(id));
  if (change.kind === 'updated' && fixed.length) {
    out.push({ code: 'fixes', severity: 'info', title: 'Leaves advisories behind', detail: `${change.from!.version} was affected by ${fixed.join(', ')}; ${change.to.version} is not.`, link: osvLink(fixed[0]!) });
  }
  return out;
}

function registryFindings(facts: RegistryFacts, change: Change, { now, cooldownDays }: Context): Finding[] {
  const out: Finding[] = [];
  const id = `${change.name}@${change.to.version}`;
  const add = (code: string, severity: Severity, title: string, detail: string) => out.push({ code, severity, title, detail });

  if (facts.status === 'placeholder') add('placeholder', 'critical', 'Pulled by npm for security', `npm replaced ${change.name} with a security placeholder package.`);
  if (facts.status === 'unpublished') add('unpublished', 'critical', 'Version was removed from npm', `${id} was published${facts.publishedAt ? ` on ${day(facts.publishedAt)}` : ''} and has since been unpublished. Removed releases are a common sign of a compromise.`);
  if (facts.status === 'missing') add('missing', 'high', 'Not on the public registry', `${id} does not exist on registry.npmjs.org. It may be private, or the lockfile was edited by hand.`);
  if (facts.status !== 'ok') return out;

  if (facts.publishedAt) {
    const age = Math.floor((now.getTime() - Date.parse(facts.publishedAt)) / DAY);
    if (age < cooldownDays) add('young', 'high', `Published ${age} ${age === 1 ? 'day' : 'days'} ago`, `Inside your ${cooldownDays}-day cooldown. Malicious releases are usually caught in the first few days.`);
    if (facts.previousReleaseAt) {
      const gap = Math.floor((Date.parse(facts.publishedAt) - Date.parse(facts.previousReleaseAt)) / DAY);
      if (gap > DORMANT_DAYS) add('dormant', 'medium', 'Woke up after a long silence', `${gap} days passed between the previous release and this one.`);
    }
  }
  const newPublisher = facts.publisher && facts.priorPublishers.length > 0 && !facts.priorPublishers.includes(facts.publisher);
  // Moving to trusted publishing with provenance changes the publisher name for a good reason.
  if (newPublisher && !(facts.trustedPublisher && facts.provenance)) {
    add('publisher', 'high', `First release by "${facts.publisher}"`, `Earlier releases were published by ${facts.priorPublishers.slice(-3).join(', ')}.`);
  }
  if (facts.priorProvenance && !facts.provenance) add('provenance', 'high', 'Provenance disappeared', 'The release before this one carried a build attestation. This one does not.');
  if (facts.deprecated) add('deprecated', 'low', 'Deprecated by its maintainer', facts.deprecated);
  return out;
}

function lockfileFindings(change: Change): Finding[] {
  const out: Finding[] = [];
  const { from, to, kind } = change;
  const add = (code: string, severity: Severity, title: string, detail: string) => out.push({ code, severity, title, detail });

  if (kind === 'rebuilt') add('swapped', 'critical', 'Same version, different contents', `The integrity hash or download URL of ${to.version} changed. A published version should never change.`);
  if (!isRegistryUrl(to.resolved)) add('source', 'high', 'Downloaded from outside the registry', to.resolved!);
  if (to.resolved && isRegistryUrl(to.resolved) && !to.integrity) add('integrity', 'medium', 'No integrity hash', 'npm cannot verify this download.');
  if (to.hasInstallScript && from && !from.hasInstallScript) add('new-script', 'high', 'Gained an install script', `${to.version} runs code at install time; ${from.version} did not.`);
  else if (to.hasInstallScript && !from) add('script', 'medium', 'New package with an install script', 'It runs code on your machine and in CI when installed.');
  if (from && kind === 'updated' && majorOf(to.version) > majorOf(from.version)) add('major', 'low', 'Major version jump', `${from.version} to ${to.version}. Expect breaking changes.`);
  if (kind === 'downgraded') add('downgrade', 'medium', 'Downgraded', `${from!.version} to ${to.version}.`);
  if (from?.license && to.license && from.license !== to.license) add('license', 'low', 'License changed', `${from.license} to ${to.license}.`);
  return out;
}

export function analyze(change: Change, context: Context): PackageReport {
  const findings = [
    ...(context.advisories ? advisoryFindings(context.advisories, change) : []),
    ...(context.facts ? registryFindings(context.facts, change, context) : []),
    ...lockfileFindings(change),
  ].sort((a, b) => SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity));
  const checked = context.advisories !== undefined && (context.facts !== undefined || !isRegistryUrl(change.to.resolved));
  return { change, findings, checked };
}

export const worstOf = (report: PackageReport): Severity | undefined => report.findings[0]?.severity;

/** Sort key: lower is more urgent. */
export const rank = (report: PackageReport): number => {
  const worst = worstOf(report);
  return worst ? SEVERITY_ORDER.indexOf(worst) : SEVERITY_ORDER.length;
};

export function verdictFor(packages: PackageReport[]): Verdict {
  const best = Math.min(SEVERITY_ORDER.length, ...packages.map(rank));
  if (best === 0) return 'blocked';
  if (best === 1) return 'hold';
  if (best === 2) return 'read';
  return packages.every((p) => p.checked) ? 'clear' : 'incomplete';
}
