export enum StudioFileLanguage {
  HTML = 'HTML',
  CSS = 'CSS',
  JAVASCRIPT = 'JavaScript',
  TYPESCRIPT = 'TypeScript',
  JSON = 'JSON',
  MARKDOWN = 'Markdown',
  XML = 'XML',
  KOTLIN = 'Kotlin',
  PYTHON = 'Python',
  JAVA = 'Java',
  PLAIN_TEXT = 'Plain text',
}

interface LanguageSpec {
  keywords: Set<string>;
  markup?: boolean;
  supportsBlockComments: boolean;
  supportsLineComments: boolean;
  supportsHashComments?: boolean;
}

const LANGUAGE_SPECS: Record<StudioFileLanguage, LanguageSpec> = {
  [StudioFileLanguage.HTML]: {
    keywords: new Set(),
    markup: true,
    supportsBlockComments: true,
    supportsLineComments: false,
  },
  [StudioFileLanguage.CSS]: {
    keywords: new Set([
      'animation',
      'background',
      'border',
      'color',
      'display',
      'flex',
      'font',
      'grid',
      'height',
      'margin',
      'padding',
      'position',
      'width',
    ]),
    supportsBlockComments: true,
    supportsLineComments: false,
  },
  [StudioFileLanguage.JAVASCRIPT]: {
    keywords: new Set([
      'async',
      'await',
      'break',
      'case',
      'class',
      'const',
      'continue',
      'default',
      'else',
      'export',
      'extends',
      'false',
      'for',
      'from',
      'function',
      'if',
      'import',
      'let',
      'new',
      'null',
      'return',
      'this',
      'throw',
      'true',
      'try',
      'typeof',
      'var',
      'while',
    ]),
    supportsBlockComments: true,
    supportsLineComments: true,
  },
  [StudioFileLanguage.TYPESCRIPT]: {
    keywords: new Set([
      'as',
      'async',
      'await',
      'boolean',
      'break',
      'case',
      'class',
      'const',
      'continue',
      'default',
      'else',
      'enum',
      'export',
      'extends',
      'false',
      'for',
      'from',
      'function',
      'if',
      'implements',
      'import',
      'interface',
      'let',
      'new',
      'null',
      'number',
      'private',
      'protected',
      'public',
      'return',
      'string',
      'this',
      'throw',
      'true',
      'try',
      'type',
      'typeof',
      'var',
      'void',
      'while',
    ]),
    supportsBlockComments: true,
    supportsLineComments: true,
  },
  [StudioFileLanguage.JSON]: {
    keywords: new Set(['true', 'false', 'null']),
    supportsBlockComments: false,
    supportsLineComments: false,
  },
  [StudioFileLanguage.MARKDOWN]: {
    keywords: new Set(),
    supportsBlockComments: false,
    supportsLineComments: false,
  },
  [StudioFileLanguage.XML]: {
    keywords: new Set(),
    markup: true,
    supportsBlockComments: true,
    supportsLineComments: false,
  },
  [StudioFileLanguage.KOTLIN]: {
    keywords: new Set([
      'as',
      'break',
      'by',
      'class',
      'companion',
      'const',
      'constructor',
      'continue',
      'data',
      'else',
      'enum',
      'false',
      'for',
      'fun',
      'if',
      'import',
      'in',
      'interface',
      'is',
      'it',
      'lateinit',
      'null',
      'object',
      'open',
      'override',
      'package',
      'private',
      'protected',
      'public',
      'return',
      'sealed',
      'super',
      'this',
      'throw',
      'true',
      'try',
      'typealias',
      'val',
      'var',
      'when',
      'while',
    ]),
    supportsBlockComments: true,
    supportsLineComments: true,
  },
  [StudioFileLanguage.PYTHON]: {
    keywords: new Set([
      'and',
      'as',
      'async',
      'await',
      'break',
      'class',
      'continue',
      'def',
      'elif',
      'else',
      'False',
      'for',
      'from',
      'if',
      'import',
      'in',
      'is',
      'lambda',
      'None',
      'not',
      'or',
      'pass',
      'return',
      'True',
      'try',
      'while',
      'with',
    ]),
    supportsBlockComments: false,
    supportsLineComments: false,
    supportsHashComments: true,
  },
  [StudioFileLanguage.JAVA]: {
    keywords: new Set([
      'boolean',
      'break',
      'class',
      'continue',
      'default',
      'else',
      'extends',
      'false',
      'final',
      'for',
      'if',
      'implements',
      'import',
      'int',
      'interface',
      'new',
      'null',
      'package',
      'private',
      'protected',
      'public',
      'return',
      'static',
      'String',
      'this',
      'throw',
      'true',
      'try',
      'void',
      'while',
    ]),
    supportsBlockComments: true,
    supportsLineComments: true,
  },
  [StudioFileLanguage.PLAIN_TEXT]: {
    keywords: new Set(),
    supportsBlockComments: false,
    supportsLineComments: false,
  },
};

export function detectFileLanguage(fileName: string): StudioFileLanguage {
  const dot = fileName.lastIndexOf('.');
  const ext = dot >= 0 ? fileName.slice(dot + 1).toLowerCase() : '';
  switch (ext) {
    case 'html':
    case 'htm':
      return StudioFileLanguage.HTML;
    case 'css':
      return StudioFileLanguage.CSS;
    case 'js':
    case 'mjs':
    case 'cjs':
      return StudioFileLanguage.JAVASCRIPT;
    case 'ts':
    case 'mts':
    case 'cts':
      return StudioFileLanguage.TYPESCRIPT;
    case 'json':
      return StudioFileLanguage.JSON;
    case 'md':
    case 'markdown':
      return StudioFileLanguage.MARKDOWN;
    case 'xml':
    case 'svg':
      return StudioFileLanguage.XML;
    case 'kt':
    case 'kts':
      return StudioFileLanguage.KOTLIN;
    case 'py':
      return StudioFileLanguage.PYTHON;
    case 'java':
      return StudioFileLanguage.JAVA;
    default:
      return StudioFileLanguage.PLAIN_TEXT;
  }
}

export type TokenKind =
  | 'normal'
  | 'keyword'
  | 'string'
  | 'comment'
  | 'number'
  | 'tag'
  | 'attr'
  | 'operator';

export interface CodeToken {
  kind: TokenKind;
  text: string;
}

const ADAPTIVE_LINE_LIMIT = 4096;

export function tokenizeCodeLines(code: string, language: StudioFileLanguage): CodeToken[][] {
  const spec = LANGUAGE_SPECS[language];
  const lines = code.split('\n');
  let inBlockComment = false;

  return lines.map((line) => {
    if (language === StudioFileLanguage.PLAIN_TEXT || line.length > ADAPTIVE_LINE_LIMIT) {
      return [{ kind: 'normal', text: line }];
    }
    if (line.length === 0) {
      return [];
    }

    const tokens: CodeToken[] = [];
    let index = 0;

    const push = (kind: TokenKind, text: string) => {
      if (!text) return;
      const last = tokens[tokens.length - 1];
      if (last && last.kind === kind) {
        last.text += text;
      } else {
        tokens.push({ kind, text });
      }
    };

    while (index < line.length) {
      const start = index;
      const ch = line[index];

      if (inBlockComment) {
        const close = spec.markup ? '-->' : '*/';
        const end = line.indexOf(close, index);
        if (end < 0) {
          index = line.length;
        } else {
          index = end + close.length;
          inBlockComment = false;
        }
        push('comment', line.slice(start, index));
        continue;
      }

      if (spec.markup && line.startsWith('<!--', index)) {
        const end = line.indexOf('-->', index + 4);
        if (end < 0) {
          inBlockComment = true;
          index = line.length;
        } else {
          index = end + 3;
        }
        push('comment', line.slice(start, index));
        continue;
      }

      if (spec.supportsBlockComments && line.startsWith('/*', index)) {
        const end = line.indexOf('*/', index + 2);
        if (end < 0) {
          inBlockComment = true;
          index = line.length;
        } else {
          index = end + 2;
        }
        push('comment', line.slice(start, index));
        continue;
      }

      if (!spec.markup && spec.supportsLineComments && line.startsWith('//', index)) {
        push('comment', line.slice(index));
        break;
      }

      if (spec.supportsHashComments && ch === '#') {
        push('comment', line.slice(index));
        break;
      }

      if (language === StudioFileLanguage.MARKDOWN && ch === '#' && start === 0) {
        push('keyword', line);
        break;
      }

      if (ch === '"' || ch === "'" || ch === '`') {
        const quote = ch;
        index++;
        let escaped = false;
        while (index < line.length) {
          const next = line[index++];
          if (next === quote && !escaped) break;
          escaped = next === '\\' && !escaped;
          if (next !== '\\') escaped = false;
        }
        push('string', line.slice(start, index));
        continue;
      }

      if (spec.markup && (ch === '<' || ch === '>' || ch === '/')) {
        index++;
        push('operator', ch);
        continue;
      }

      if (spec.markup && /[A-Za-z]/.test(ch)) {
        index++;
        while (index < line.length && /[A-Za-z0-9_:.-]/.test(line[index])) {
          index++;
        }
        const prev = start > 0 ? line[start - 1] : '';
        push(prev === '<' || prev === '/' ? 'tag' : 'attr', line.slice(start, index));
        continue;
      }

      if (/[0-9]/.test(ch)) {
        index++;
        while (index < line.length && /[A-Za-z0-9._]/.test(line[index])) {
          index++;
        }
        push('number', line.slice(start, index));
        continue;
      }

      if (/[A-Za-z_$]/.test(ch)) {
        index++;
        while (index < line.length && /[A-Za-z0-9_$]/.test(line[index])) {
          index++;
        }
        const word = line.slice(start, index);
        push(spec.keywords.has(word) ? 'keyword' : 'normal', word);
        continue;
      }

      index++;
      push(/\s/.test(ch) ? 'normal' : 'operator', ch);
    }

    return tokens;
  });
}

export function getCompletions(
  language: StudioFileLanguage,
  prefix: string,
): string[] {
  if (!prefix) return [];
  const lower = prefix.toLowerCase();
  const result: string[] = [];
  for (const kw of LANGUAGE_SPECS[language].keywords) {
    if (kw.toLowerCase().startsWith(lower) && kw !== prefix) {
      result.push(kw);
      if (result.length >= 16) break;
    }
  }
  return result;
}
