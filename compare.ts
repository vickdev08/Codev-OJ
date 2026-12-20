export function compareOutput(expected: string, actual: string, mode: string, eps = 1e-6) {
  if (mode === 'strict') return expected === actual;
  const norm = (s: string) =>
    s
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map((l) => l.replace(/[ \t]+$/g, ''))
      .join('\n')
      .replace(/\n+$/, '');
  if (mode === 'standard') return norm(expected) === norm(actual);
  const tokens = (s: string) => (s.trim() ? s.trim().split(/\s+/) : []);
  const a = tokens(expected),
    b = tokens(actual);
  if (a.length !== b.length) return false;
  const numeric = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
  return a.every((x, i) => {
    const y = b[i];
    if (!numeric.test(x) || !numeric.test(y)) return x === y;
    const n = Number(x),
      m = Number(y);
    return (
      Number.isFinite(n) && Number.isFinite(m) && Math.abs(n - m) <= eps * Math.max(1, Math.abs(n))
    );
  });
}
