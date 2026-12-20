export const PLAIN_TEXT_EXTENSION_LABELS: Record<string, string> = {
  txt: 'Plain Text',
  text: 'Plain Text',
  log: 'Log',
  md: 'Markdown',
  markdown: 'Markdown',
  csv: 'CSV',
  tsv: 'TSV',
  json: 'JSON',
  jsonl: 'JSONL',
  json5: 'JSON5',
  py: 'Python',
  pyw: 'Python',
  pyi: 'Python',
  ipynb: 'Notebook JSON',
  c: 'C',
  h: 'C/C++ Header',
  cpp: 'C++',
  cc: 'C++',
  cxx: 'C++',
  hpp: 'C++ Header',
  hh: 'C++ Header',
  hxx: 'C++ Header',
  cs: 'C#',
  java: 'Java',
  kt: 'Kotlin',
  kts: 'Kotlin',
  js: 'JavaScript',
  mjs: 'JavaScript',
  cjs: 'JavaScript',
  jsx: 'JSX',
  ts: 'TypeScript',
  mts: 'TypeScript',
  cts: 'TypeScript',
  tsx: 'TSX',
  html: 'HTML',
  htm: 'HTML',
  css: 'CSS',
  scss: 'SCSS',
  sass: 'Sass',
  less: 'Less',
  xml: 'XML',
  svg: 'SVG',
  yaml: 'YAML',
  yml: 'YAML',
  toml: 'TOML',
  ini: 'INI',
  cfg: 'Config',
  conf: 'Config',
  env: 'ENV',
  properties: 'Properties',
  sh: 'Shell',
  bash: 'Bash',
  zsh: 'Zsh',
  fish: 'Fish',
  bat: 'Batch',
  cmd: 'Batch',
  ps1: 'PowerShell',
  sql: 'SQL',
  php: 'PHP',
  rb: 'Ruby',
  rs: 'Rust',
  go: 'Go',
  swift: 'Swift',
  dart: 'Dart',
  lua: 'Lua',
  r: 'R',
  scala: 'Scala',
  vue: 'Vue',
  svelte: 'Svelte',
  astro: 'Astro',
  dockerfile: 'Dockerfile',
  makefile: 'Makefile',
  cmake: 'CMake',
  gradle: 'Gradle',
  asm: 'Assembly',
  s: 'Assembly',
  pl: 'Perl',
  pm: 'Perl',
  ex: 'Elixir',
  exs: 'Elixir',
  erl: 'Erlang',
  hs: 'Haskell',
  clj: 'Clojure',
  tex: 'LaTeX',
  diff: 'Diff',
  patch: 'Patch',
  gitignore: 'Git Config',
  gitattributes: 'Git Config',
  editorconfig: 'EditorConfig',
  npmrc: 'NPM Config',
  prisma: 'Prisma',
  graphql: 'GraphQL',
  gql: 'GraphQL',
  proto: 'Protobuf',
};

const SPECIAL_FILENAMES: Record<string, string> = {
  dockerfile: 'Dockerfile',
  makefile: 'Makefile',
  readme: 'README',
  license: 'License',
  cmakelists: 'CMake',
  '.gitignore': 'Git Config',
  '.gitattributes': 'Git Config',
  '.editorconfig': 'EditorConfig',
  '.env': 'ENV',
  '.env.local': 'ENV',
  '.env.example': 'ENV',
  '.npmrc': 'NPM Config',
  '.prettierrc': 'Config',
  '.eslintrc': 'Config',
  '.babelrc': 'Config',
};

export const CODE_TEXT_ACCEPT_EXTENSIONS = Array.from(
  new Set(Object.keys(PLAIN_TEXT_EXTENSION_LABELS).map((ext) => `.${ext}`))
).join(',');

export const PREVIEW_TEXT_CHAR_LIMIT = 300_000;
export const PREVIEW_TEXT_READ_BYTES_LIMIT = 512 * 1024;

export function getFileExtension(fileName: string): string {
  const trimmed = fileName.trim();
  if (!trimmed) return '';
  const base = trimmed.split(/[/\\]/).pop() || trimmed;
  const lastDot = base.lastIndexOf('.');
  if (lastDot <= 0) {
    // Handles dotfiles like ".env", ".gitignore"
    if (base.startsWith('.') && base.length > 1) {
      return base.slice(1).toLowerCase();
    }
    return '';
  }
  return base.slice(lastDot + 1).toLowerCase();
}

export function isPreviewableTextFile(fileName: string, mimeType?: string): boolean {
  const baseLower = (fileName.trim().split(/[/\\]/).pop() || '').toLowerCase();
  if (baseLower in SPECIAL_FILENAMES) {
    return true;
  }
  if (baseLower.startsWith('.env.')) {
    return true;
  }
  const ext = getFileExtension(fileName);
  if (ext && ext in PLAIN_TEXT_EXTENSION_LABELS) {
    return true;
  }
  const normalizedMime = (mimeType || '').split(';')[0].trim().toLowerCase();
  if (!normalizedMime) return false;
  if (normalizedMime.startsWith('text/')) return true;
  return (
    normalizedMime === 'application/json' ||
    normalizedMime === 'application/ld+json' ||
    normalizedMime === 'application/javascript' ||
    normalizedMime === 'application/typescript' ||
    normalizedMime === 'application/xml' ||
    normalizedMime === 'application/x-sh' ||
    normalizedMime === 'application/x-python-code' ||
    normalizedMime === 'application/sql' ||
    normalizedMime === 'application/yaml' ||
    normalizedMime === 'application/x-yaml'
  );
}

export function getTextFileLanguageLabel(fileName: string, mimeType?: string): string {
  const baseLower = (fileName.trim().split(/[/\\]/).pop() || '').toLowerCase();
  if (baseLower in SPECIAL_FILENAMES) {
    return SPECIAL_FILENAMES[baseLower];
  }
  if (baseLower.startsWith('.env.')) {
    return 'ENV';
  }
  const ext = getFileExtension(fileName);
  if (ext && PLAIN_TEXT_EXTENSION_LABELS[ext]) {
    return PLAIN_TEXT_EXTENSION_LABELS[ext];
  }
  const normalizedMime = (mimeType || '').split(';')[0].trim().toLowerCase();
  if (normalizedMime === 'application/json') return 'JSON';
  if (normalizedMime === 'text/markdown') return 'Markdown';
  if (normalizedMime === 'text/csv') return 'CSV';
  return 'Plain Text';
}

export function isSyntaxHighlightable(fileName: string): boolean {
  const ext = getFileExtension(fileName);
  return ext !== 'txt' && ext !== 'text' && ext !== 'log' && ext !== '';
}

export interface CodeToken {
  text: string;
  kind: 'plain' | 'comment' | 'string' | 'keyword' | 'number' | 'type' | 'punctuation';
}

const CODE_KEYWORDS = new Set([
  'import', 'from', 'export', 'default', 'as', 'return', 'if', 'else', 'elif', 'switch',
  'case', 'break', 'continue', 'for', 'while', 'do', 'try', 'catch', 'finally', 'except',
  'raise', 'throw', 'async', 'await', 'function', 'def', 'class', 'struct', 'enum',
  'interface', 'type', 'extends', 'implements', 'const', 'let', 'var', 'val', 'mut',
  'fn', 'pub', 'static', 'public', 'private', 'protected', 'void', 'int', 'float',
  'double', 'char', 'bool', 'boolean', 'string', 'true', 'false', 'null', 'nil',
  'none', 'undefined', 'self', 'this', 'super', 'new', 'delete', 'sizeof', 'typedef',
  'include', 'define', 'pragma', 'using', 'namespace', 'std', 'select', 'where', 'join',
  'insert', 'update', 'create', 'table', 'order', 'by', 'group', 'having', 'in', 'not',
  'and', 'or', 'is', 'with', 'yield', 'lambda', 'pass', 'package', 'module', 'match',
]);

const TOKEN_PATTERN =
  /(\/\/.*$|#(?![0-9a-fA-F]{3,8}\b).*$|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b\d+(?:\.\d+)?\b|\b[A-Z][A-Za-z0-9_]*\b|\b[a-z_][a-zA-Z0-9_]*\b|[{}()[\].,:;+-/*=<>!&|]+)/gm;

export function tokenizeCodeLine(line: string, enableHighlight: boolean): CodeToken[] {
  if (!enableHighlight || !line) {
    return [{ text: line, kind: 'plain' }];
  }

  const tokens: CodeToken[] = [];
  let lastIndex = 0;
  TOKEN_PATTERN.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = TOKEN_PATTERN.exec(line)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ text: line.slice(lastIndex, match.index), kind: 'plain' });
    }
    const raw = match[0];
    let kind: CodeToken['kind'] = 'plain';

    if (raw.startsWith('//') || raw.startsWith('#')) {
      kind = 'comment';
    } else if (raw.startsWith('"') || raw.startsWith("'") || raw.startsWith('`')) {
      kind = 'string';
    } else if (/^\d/.test(raw)) {
      kind = 'number';
    } else if (CODE_KEYWORDS.has(raw.toLowerCase()) && /^[a-z_]/i.test(raw)) {
      kind = 'keyword';
    } else if (/^[A-Z][A-Za-z0-9_]*$/.test(raw)) {
      kind = 'type';
    } else if (/^[{}()[\].,:;+\-/*=<>!&|]+$/.test(raw)) {
      kind = 'punctuation';
    }

    tokens.push({ text: raw, kind });
    lastIndex = TOKEN_PATTERN.lastIndex;
  }

  if (lastIndex < line.length) {
    tokens.push({ text: line.slice(lastIndex), kind: 'plain' });
  }

  return tokens.length > 0 ? tokens : [{ text: line, kind: 'plain' }];
}
