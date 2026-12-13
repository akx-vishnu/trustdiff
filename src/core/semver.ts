interface Parsed {
  nums: [number, number, number];
  pre: string[];
}

function parse(version: string): Parsed {
  const [core = '', ...rest] = version.split('+')[0]!.split('-');
  const [a, b, c] = core.split('.').map((n) => Number.parseInt(n, 10) || 0);
  return { nums: [a ?? 0, b ?? 0, c ?? 0], pre: rest.length ? rest.join('-').split('.') : [] };
}

function comparePre(a: string[], b: string[]): number {
  if (!a.length || !b.length) return b.length - a.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i];
    const y = b[i];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    const diff = x.localeCompare(y, 'en', { numeric: true });
    if (diff) return diff;
  }
  return 0;
}

export function compareVersions(a: string, b: string): number {
  const x = parse(a);
  const y = parse(b);
  for (let i = 0; i < 3; i++) {
    const diff = x.nums[i]! - y.nums[i]!;
    if (diff) return diff;
  }
  return comparePre(x.pre, y.pre);
}

export function majorOf(version: string): number {
  return parse(version).nums[0];
}
