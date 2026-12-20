// This is a pedagogical source-policy checker, not a language security boundary.
export function sanitizedSource(src: string, keepStrings = false) {
  // Splice escaped newlines before lexing to match preprocessing, preserving quoted header names for include scan.
  src = src
    .replace(/\?\?=/g, '#')
    .replace(/\?\?\//g, '\\')
    .replace(/\\\r?\n/g, '');
  const token =
    /\/\/[^\r\n]*|\/\*[\s\S]*?(?:\*\/|$)|(?:u8|u|U|L)?R"([^\s()\\]{0,16})\([\s\S]*?\)\1"|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'/g;
  return src.replace(token, (m) =>
    keepStrings && m.startsWith('"') ? m : m.replace(/[^\r\n]/g, ' '),
  );
}
export function checkRestrictions(
  src: string,
  headers: string[],
  forbidden: string[],
  language: string,
) {
  if (language === 'python') return null;
  const commentsRemoved = sanitizedSource(src, true);
  for (const line of commentsRemoved.split(/\r?\n/)) {
    const match = line.match(/^\s*(?:#|%:)\s*include\s*(.*)$/);
    if (match && headers.length) {
      const h = match[1].match(/^\s*[<"]([^>"]+)[>"]\s*$/);
      if (!h || !headers.includes(h[1])) return 'Header not permitted: ' + (h?.[1] || match[1]);
    }
    if (headers.length && /^\s*(?:#|%:)\s*(include_next|import)\b/.test(line))
      return 'Indirect include directives are not permitted.';
  }
  const code = sanitizedSource(src);
  for (const fn of forbidden) {
    if (new RegExp('\\b' + fn + '\\b').test(code)) return 'Forbidden function: ' + fn;
  }
  return null;
}
export function wrappedError(s: string, forbidden: string[]) {
  for (const fn of forbidden) {
    if (s.includes('__wrap_' + fn) && /undefined reference|unresolved external/i.test(s))
      return 'Forbidden function: ' + fn;
  }
  return null;
}
