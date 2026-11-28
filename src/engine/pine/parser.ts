// Real Pine Script v5/v6 Lexer + Indentation-Aware Recursive-Descent Parser

export type TokenType =
  | 'NUMBER'
  | 'STRING'
  | 'COLOR'
  | 'IDENT'
  | 'OP'
  | 'LPAREN'
  | 'RPAREN'
  | 'LBRACKET'
  | 'RBRACKET'
  | 'COMMA'
  | 'DOT'
  | 'QUESTION'
  | 'COLON'
  | 'ARROW'
  | 'NEWLINE'
  | 'INDENT'
  | 'DEDENT'
  | 'EOF';

export interface Token {
  type: TokenType;
  value: string;
  line: number;
  col: number;
}

export type Expr =
  | { kind: 'number'; value: number; line: number }
  | { kind: 'string'; value: string; line: number }
  | { kind: 'color'; value: string; line: number }
  | { kind: 'bool'; value: boolean; line: number }
  | { kind: 'na'; line: number }
  | { kind: 'ident'; name: string; line: number }
  | { kind: 'member'; object: Expr; property: string; line: number }
  | { kind: 'index'; target: Expr; index: Expr; line: number }
  | { kind: 'unary'; op: string; arg: Expr; line: number }
  | { kind: 'binary'; op: string; left: Expr; right: Expr; line: number }
  | { kind: 'ternary'; test: Expr; consequent: Expr; alternate: Expr; line: number }
  | {
      kind: 'call';
      callId: string;
      callee: Expr;
      args: { name?: string; value: Expr }[];
      line: number;
    }
  | { kind: 'array'; elements: Expr[]; line: number };

export type Stmt =
  | {
      kind: 'assign';
      isVar: boolean;
      isReassign: boolean;
      op: string;
      targets: string[];
      value: Expr;
      line: number;
    }
  | { kind: 'expr'; expr: Expr; line: number }
  | {
      kind: 'if';
      branches: { test: Expr | null; body: Stmt[] }[];
      line: number;
    }
  | {
      kind: 'for';
      varName: string;
      from: Expr;
      to: Expr;
      step?: Expr;
      body: Stmt[];
      line: number;
    }
  | {
      kind: 'func';
      name: string;
      params: { name: string; defaultVal?: Expr }[];
      body: Stmt[];
      line: number;
    };

export class PineParseError extends Error {
  line: number;
  constructor(message: string, line: number) {
    super(`Строка ${line}: ${message}`);
    this.line = line;
  }
}

const TYPE_KEYWORDS = new Set([
  'int',
  'float',
  'bool',
  'string',
  'color',
  'series',
  'simple',
  'const',
  'input',
]);

export function tokenizePine(source: string): Token[] {
  const tokens: Token[] = [];
  const rawLines = source.replace(/\r\n/g, '\n').split('\n');
  const indentStack: number[] = [0];
  let parenDepth = 0;

  for (let lineIdx = 0; lineIdx < rawLines.length; lineIdx++) {
    const lineNum = lineIdx + 1;
    const raw = rawLines[lineIdx];

    // Skip blank or pure comment lines (only when outside parens)
    const stripped = raw.trim();
    if (!stripped || stripped.startsWith('//')) continue;

    // Indentation handling (only at top-level outside parentheses)
    if (parenDepth === 0) {
      let indent = 0;
      for (let i = 0; i < raw.length; i++) {
        if (raw[i] === ' ') indent += 1;
        else if (raw[i] === '\t') indent += 4;
        else break;
      }

      // Check if previous token indicates a line continuation (operator/comma at end)
      const prev = tokens[tokens.length - 1];
      const isContinuation =
        prev &&
        ((prev.type === 'OP' &&
          ['+', '-', '*', '/', '%', 'and', 'or', '==', '!=', '<', '<=', '>', '>='].includes(prev.value)) ||
          prev.type === 'QUESTION' ||
          prev.type === 'COLON' ||
          prev.type === 'COMMA');

      if (!isContinuation) {
        if (indent > indentStack[indentStack.length - 1]) {
          indentStack.push(indent);
          tokens.push({ type: 'INDENT', value: '', line: lineNum, col: 1 });
        } else {
          while (indent < indentStack[indentStack.length - 1]) {
            indentStack.pop();
            tokens.push({ type: 'DEDENT', value: '', line: lineNum, col: 1 });
          }
        }
      }
    }

    let i = 0;
    while (i < raw.length) {
      const ch = raw[i];
      if (ch === ' ' || ch === '\t') {
        i++;
        continue;
      }
      if (ch === '/' && raw[i + 1] === '/') {
        break; // comment
      }

      // Hex color literal #RRGGBB or #RRGGBBAA
      if (ch === '#') {
        let j = i + 1;
        while (j < raw.length && /[0-9a-fA-F]/.test(raw[j])) j++;
        const hex = raw.slice(i, j);
        if (hex.length === 7 || hex.length === 9 || hex.length === 4) {
          tokens.push({ type: 'COLOR', value: hex, line: lineNum, col: i + 1 });
          i = j;
          continue;
        }
        throw new PineParseError(`Некорректный hex-цвет: ${hex}`, lineNum);
      }

      // String literal
      if (ch === '"' || ch === "'") {
        const quote = ch;
        let j = i + 1;
        let out = '';
        while (j < raw.length && raw[j] !== quote) {
          if (raw[j] === '\\' && j + 1 < raw.length) {
            const nxt = raw[j + 1];
            out += nxt === 'n' ? '\n' : nxt === 't' ? '\t' : nxt;
            j += 2;
          } else {
            out += raw[j++];
          }
        }
        if (j >= raw.length) {
          throw new PineParseError('Незакрытая строковая константа', lineNum);
        }
        tokens.push({ type: 'STRING', value: out, line: lineNum, col: i + 1 });
        i = j + 1;
        continue;
      }

      // Number literal
      if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(raw[i + 1] || ''))) {
        let j = i;
        while (j < raw.length && /[0-9]/.test(raw[j])) j++;
        if (raw[j] === '.' && /[0-9]/.test(raw[j + 1] || '')) {
          j++;
          while (j < raw.length && /[0-9]/.test(raw[j])) j++;
        }
        if ((raw[j] === 'e' || raw[j] === 'E') && /[0-9+-]/.test(raw[j + 1] || '')) {
          j++;
          if (raw[j] === '+' || raw[j] === '-') j++;
          while (j < raw.length && /[0-9]/.test(raw[j])) j++;
        }
        tokens.push({ type: 'NUMBER', value: raw.slice(i, j), line: lineNum, col: i + 1 });
        i = j;
        continue;
      }

      // Identifier or keyword
      if (/[a-zA-Z_]/.test(ch)) {
        let j = i;
        while (j < raw.length && /[a-zA-Z0-9_]/.test(raw[j])) j++;
        const word = raw.slice(i, j);
        if (word === 'and' || word === 'or' || word === 'not') {
          tokens.push({ type: 'OP', value: word, line: lineNum, col: i + 1 });
        } else {
          tokens.push({ type: 'IDENT', value: word, line: lineNum, col: i + 1 });
        }
        i = j;
        continue;
      }

      // Two-character operators
      const two = raw.slice(i, i + 2);
      if (two === '=>') {
        tokens.push({ type: 'ARROW', value: '=>', line: lineNum, col: i + 1 });
        i += 2;
        continue;
      }
      if (['==', '!=', '<=', '>=', ':=', '+=', '-=', '*=', '/='].includes(two)) {
        tokens.push({ type: 'OP', value: two, line: lineNum, col: i + 1 });
        i += 2;
        continue;
      }

      // Single characters
      if (ch === '(') {
        parenDepth++;
        tokens.push({ type: 'LPAREN', value: '(', line: lineNum, col: i + 1 });
        i++;
        continue;
      }
      if (ch === ')') {
        parenDepth = Math.max(0, parenDepth - 1);
        tokens.push({ type: 'RPAREN', value: ')', line: lineNum, col: i + 1 });
        i++;
        continue;
      }
      if (ch === '[') {
        parenDepth++;
        tokens.push({ type: 'LBRACKET', value: '[', line: lineNum, col: i + 1 });
        i++;
        continue;
      }
      if (ch === ']') {
        parenDepth = Math.max(0, parenDepth - 1);
        tokens.push({ type: 'RBRACKET', value: ']', line: lineNum, col: i + 1 });
        i++;
        continue;
      }
      if (ch === ',') {
        tokens.push({ type: 'COMMA', value: ',', line: lineNum, col: i + 1 });
        i++;
        continue;
      }
      if (ch === '.') {
        tokens.push({ type: 'DOT', value: '.', line: lineNum, col: i + 1 });
        i++;
        continue;
      }
      if (ch === '?') {
        tokens.push({ type: 'QUESTION', value: '?', line: lineNum, col: i + 1 });
        i++;
        continue;
      }
      if (ch === ':') {
        tokens.push({ type: 'COLON', value: ':', line: lineNum, col: i + 1 });
        i++;
        continue;
      }
      if (['+', '-', '*', '/', '%', '=', '<', '>'].includes(ch)) {
        tokens.push({ type: 'OP', value: ch, line: lineNum, col: i + 1 });
        i++;
        continue;
      }

      throw new PineParseError(`Неожиданный символ «${ch}»`, lineNum);
    }

    if (parenDepth === 0) {
      // Only emit NEWLINE if line doesn't end with continuation operator
      const last = tokens[tokens.length - 1];
      const endsWithCont =
        last &&
        ((last.type === 'OP' &&
          ['+', '-', '*', '/', '%', 'and', 'or', '==', '!=', '<', '<=', '>', '>='].includes(last.value)) ||
          last.type === 'QUESTION' ||
          last.type === 'COLON' ||
          last.type === 'COMMA');
      if (!endsWithCont && last && last.type !== 'NEWLINE') {
        tokens.push({ type: 'NEWLINE', value: '\n', line: lineNum, col: raw.length + 1 });
      }
    }
  }

  while (indentStack.length > 1) {
    indentStack.pop();
    tokens.push({ type: 'DEDENT', value: '', line: rawLines.length, col: 1 });
  }
  tokens.push({ type: 'EOF', value: '', line: rawLines.length, col: 1 });
  return tokens;
}

export function parsePine(source: string): Stmt[] {
  const tokens = tokenizePine(source);
  let pos = 0;
  let callCounter = 0;

  const peek = (offset = 0): Token => tokens[Math.min(pos + offset, tokens.length - 1)];
  const advance = (): Token => tokens[pos++];
  const skipNewlines = () => {
    while (peek().type === 'NEWLINE') advance();
  };

  function expect(type: TokenType, value?: string): Token {
    const t = peek();
    if (t.type !== type || (value !== undefined && t.value !== value)) {
      throw new PineParseError(
        `Ожидалось ${value ? `«${value}»` : type}, получено «${t.value || t.type}»`,
        t.line
      );
    }
    return advance();
  }

  function parseBlock(): Stmt[] {
    skipNewlines();
    if (peek().type === 'INDENT') {
      advance();
      const stmts: Stmt[] = [];
      skipNewlines();
      while (peek().type !== 'DEDENT' && peek().type !== 'EOF') {
        stmts.push(parseStatement());
        skipNewlines();
      }
      if (peek().type === 'DEDENT') advance();
      return stmts;
    }
    // Single inline statement
    return [parseStatement()];
  }

  function isFunctionDefAhead(): boolean {
    if (peek().type !== 'IDENT' || peek(1).type !== 'LPAREN') return false;
    let p = pos + 2;
    let depth = 1;
    while (p < tokens.length && depth > 0) {
      if (tokens[p].type === 'LPAREN') depth++;
      else if (tokens[p].type === 'RPAREN') depth--;
      p++;
    }
    return tokens[p]?.type === 'ARROW';
  }

  function parseStatement(): Stmt {
    skipNewlines();
    const t = peek();

    // if / else if / else
    if (t.type === 'IDENT' && t.value === 'if') {
      advance();
      const firstTest = parseExpr();
      const firstBody = parseBlock();
      const branches: { test: Expr | null; body: Stmt[] }[] = [
        { test: firstTest, body: firstBody },
      ];
      skipNewlines();
      while (peek().type === 'IDENT' && peek().value === 'else') {
        advance();
        if (peek().type === 'IDENT' && peek().value === 'if') {
          advance();
          const test = parseExpr();
          const body = parseBlock();
          branches.push({ test, body });
        } else {
          const body = parseBlock();
          branches.push({ test: null, body });
          break;
        }
        skipNewlines();
      }
      return { kind: 'if', branches, line: t.line };
    }

    // for i = from to to [by step]
    if (t.type === 'IDENT' && t.value === 'for') {
      advance();
      const varTok = expect('IDENT');
      expect('OP', '=');
      const from = parseExpr();
      expect('IDENT', 'to');
      const to = parseExpr();
      let step: Expr | undefined;
      if (peek().type === 'IDENT' && peek().value === 'by') {
        advance();
        step = parseExpr();
      }
      const body = parseBlock();
      return { kind: 'for', varName: varTok.value, from, to, step, body, line: t.line };
    }

    // User function definition: name(a, b = 1) => ...
    if (isFunctionDefAhead()) {
      const nameTok = advance();
      advance(); // (
      const params: { name: string; defaultVal?: Expr }[] = [];
      while (peek().type !== 'RPAREN' && peek().type !== 'EOF') {
        // Optional type prefix on param e.g. series float src
        while (
          peek().type === 'IDENT' &&
          TYPE_KEYWORDS.has(peek().value) &&
          peek(1).type === 'IDENT'
        ) {
          advance();
        }
        const pTok = expect('IDENT');
        let defaultVal: Expr | undefined;
        if (peek().type === 'OP' && peek().value === '=') {
          advance();
          defaultVal = parseExpr();
        }
        params.push({ name: pTok.value, defaultVal });
        if (peek().type === 'COMMA') advance();
        else break;
      }
      expect('RPAREN');
      expect('ARROW');
      const body = parseBlock();
      return { kind: 'func', name: nameTok.value, params, body, line: t.line };
    }

    // Tuple destructuring: [a, b, c] = expr
    if (t.type === 'LBRACKET') {
      const savePos = pos;
      advance();
      const targets: string[] = [];
      let validTuple = true;
      while (peek().type !== 'RBRACKET' && peek().type !== 'EOF') {
        if (peek().type === 'IDENT') {
          targets.push(advance().value);
          if (peek().type === 'COMMA') advance();
          else break;
        } else {
          validTuple = false;
          break;
        }
      }
      if (validTuple && peek().type === 'RBRACKET') {
        advance();
        if (peek().type === 'OP' && (peek().value === '=' || peek().value === ':=')) {
          const op = advance().value;
          const value = parseExpr();
          if (peek().type === 'NEWLINE') advance();
          return {
            kind: 'assign',
            isVar: false,
            isReassign: op === ':=',
            op,
            targets,
            value,
            line: t.line,
          };
        }
      }
      pos = savePos;
    }

    // Optional `var` / `varip` + optional type qualifiers before assignment
    const savePos = pos;
    let isVar = false;
    if (peek().type === 'IDENT' && (peek().value === 'var' || peek().value === 'varip')) {
      isVar = true;
      advance();
    }
    // Skip optional type annotations like `float x = 0.0` or `series float x = na`
    while (
      peek().type === 'IDENT' &&
      TYPE_KEYWORDS.has(peek().value) &&
      peek(1).type === 'IDENT'
    ) {
      advance();
    }
    if (
      peek().type === 'IDENT' &&
      peek(1).type === 'OP' &&
      ['=', ':=', '+=', '-=', '*=', '/='].includes(peek(1).value)
    ) {
      const nameTok = advance();
      const op = advance().value;
      const value = parseExpr();
      if (peek().type === 'NEWLINE') advance();
      return {
        kind: 'assign',
        isVar,
        isReassign: op !== '=',
        op,
        targets: [nameTok.value],
        value,
        line: t.line,
      };
    }

    pos = savePos;
    const expr = parseExpr();
    if (peek().type === 'NEWLINE') advance();
    return { kind: 'expr', expr, line: t.line };
  }

  function parseExpr(): Expr {
    return parseTernary();
  }

  function parseTernary(): Expr {
    const cond = parseOr();
    if (peek().type === 'QUESTION') {
      const qTok = advance();
      const consequent = parseTernary();
      expect('COLON');
      const alternate = parseTernary();
      return { kind: 'ternary', test: cond, consequent, alternate, line: qTok.line };
    }
    return cond;
  }

  function parseOr(): Expr {
    let left = parseAnd();
    while (peek().type === 'OP' && peek().value === 'or') {
      const op = advance();
      left = { kind: 'binary', op: 'or', left, right: parseAnd(), line: op.line };
    }
    return left;
  }

  function parseAnd(): Expr {
    let left = parseEquality();
    while (peek().type === 'OP' && peek().value === 'and') {
      const op = advance();
      left = { kind: 'binary', op: 'and', left, right: parseEquality(), line: op.line };
    }
    return left;
  }

  function parseEquality(): Expr {
    let left = parseComparison();
    while (peek().type === 'OP' && (peek().value === '==' || peek().value === '!=')) {
      const op = advance();
      left = { kind: 'binary', op: op.value, left, right: parseComparison(), line: op.line };
    }
    return left;
  }

  function parseComparison(): Expr {
    let left = parseAdditive();
    while (peek().type === 'OP' && ['<', '<=', '>', '>='].includes(peek().value)) {
      const op = advance();
      left = { kind: 'binary', op: op.value, left, right: parseAdditive(), line: op.line };
    }
    return left;
  }

  function parseAdditive(): Expr {
    let left = parseMultiplicative();
    while (peek().type === 'OP' && (peek().value === '+' || peek().value === '-')) {
      const op = advance();
      left = { kind: 'binary', op: op.value, left, right: parseMultiplicative(), line: op.line };
    }
    return left;
  }

  function parseMultiplicative(): Expr {
    let left = parseUnary();
    while (peek().type === 'OP' && ['*', '/', '%'].includes(peek().value)) {
      const op = advance();
      left = { kind: 'binary', op: op.value, left, right: parseUnary(), line: op.line };
    }
    return left;
  }

  function parseUnary(): Expr {
    if (peek().type === 'OP' && (peek().value === '-' || peek().value === '+' || peek().value === 'not')) {
      const op = advance();
      return { kind: 'unary', op: op.value, arg: parseUnary(), line: op.line };
    }
    return parsePostfix();
  }

  function parsePostfix(): Expr {
    let expr = parsePrimary();
    while (true) {
      if (peek().type === 'DOT') {
        const dot = advance();
        const prop = expect('IDENT');
        expr = { kind: 'member', object: expr, property: prop.value, line: dot.line };
      } else if (peek().type === 'LPAREN') {
        const lp = advance();
        const args: { name?: string; value: Expr }[] = [];
        while (peek().type !== 'RPAREN' && peek().type !== 'EOF') {
          if (peek().type === 'IDENT' && peek(1).type === 'OP' && peek(1).value === '=') {
            const nameTok = advance();
            advance(); // =
            const value = parseExpr();
            args.push({ name: nameTok.value, value });
          } else {
            args.push({ value: parseExpr() });
          }
          if (peek().type === 'COMMA') advance();
          else break;
        }
        expect('RPAREN');
        expr = {
          kind: 'call',
          callId: `c_${++callCounter}`,
          callee: expr,
          args,
          line: lp.line,
        };
      } else if (peek().type === 'LBRACKET') {
        const lb = advance();
        const idxExpr = parseExpr();
        expect('RBRACKET');
        expr = { kind: 'index', target: expr, index: idxExpr, line: lb.line };
      } else {
        break;
      }
    }
    return expr;
  }

  function parsePrimary(): Expr {
    const t = peek();
    if (t.type === 'NUMBER') {
      advance();
      return { kind: 'number', value: Number(t.value), line: t.line };
    }
    if (t.type === 'STRING') {
      advance();
      return { kind: 'string', value: t.value, line: t.line };
    }
    if (t.type === 'COLOR') {
      advance();
      return { kind: 'color', value: t.value, line: t.line };
    }
    if (t.type === 'IDENT') {
      advance();
      if (t.value === 'true') return { kind: 'bool', value: true, line: t.line };
      if (t.value === 'false') return { kind: 'bool', value: false, line: t.line };
      if (t.value === 'na') return { kind: 'na', line: t.line };
      return { kind: 'ident', name: t.value, line: t.line };
    }
    if (t.type === 'LPAREN') {
      advance();
      const inner = parseExpr();
      expect('RPAREN');
      return inner;
    }
    if (t.type === 'LBRACKET') {
      const lb = advance();
      const elements: Expr[] = [];
      while (peek().type !== 'RBRACKET' && peek().type !== 'EOF') {
        elements.push(parseExpr());
        if (peek().type === 'COMMA') advance();
        else break;
      }
      expect('RBRACKET');
      return { kind: 'array', elements, line: lb.line };
    }
    throw new PineParseError(`Неожиданный токен «${t.value || t.type}»`, t.line);
  }

  const program: Stmt[] = [];
  skipNewlines();
  while (peek().type !== 'EOF') {
    program.push(parseStatement());
    skipNewlines();
  }
  return program;
}
