import type { Report, Verdict } from './types';

export const VERDICTS: Record<Verdict, { stamp: string; summary: string }> = {
  blocked: { stamp: 'Do not merge', summary: 'At least one package is known to be malicious, was pulled, or changed contents.' },
  hold: { stamp: 'Hold', summary: 'Something here should be reviewed by a person before it is installed.' },
  read: { stamp: 'Read first', summary: 'Nothing alarming, but there are points worth reading.' },
  clear: { stamp: 'Nothing flagged', summary: 'No check fired. That is not proof the code is safe.' },
  incomplete: { stamp: 'Incomplete', summary: 'No check fired, but some packages could not be checked.' },
};

export function toMarkdown(report: Report): string {
  const { packages, removed, warnings, verdict } = report;
  const lines = [`## TrustDiff: ${VERDICTS[verdict].stamp}`, '', VERDICTS[verdict].summary, '', `${packages.length} changed, ${removed.length} removed.`];
  for (const warning of warnings) lines.push('', `> Warning: ${warning}`);
  const flagged = packages.filter((p) => p.findings.length);
  if (flagged.length) lines.push('');
  for (const { change, findings } of flagged) {
    const version = change.from ? `${change.from.version} -> ${change.to.version}` : `${change.to.version} (new)`;
    lines.push(`- **${change.name}** ${version}`);
    for (const f of findings) lines.push(`  - [${f.severity}] ${f.title}: ${f.detail}`);
  }
  return lines.join('\n') + '\n';
}

/** Settings that make package managers skip releases younger than the cooldown. */
export function cooldownConfig(days: number): { file: string; body: string; note: string }[] {
  return [
    { file: '.npmrc', body: `min-release-age=${days}`, note: 'npm 11.10 or newer. Applies when versions are resolved, not to an existing lockfile.' },
    { file: 'pnpm-workspace.yaml', body: `minimumReleaseAge: ${days * 24 * 60}`, note: 'pnpm 10.16 or newer. The value is in minutes.' },
  ];
}
