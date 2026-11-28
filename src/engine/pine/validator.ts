import { parsePine, PineParseError } from './parser';
import { PineValidationIssue, PineInputDef } from './types';

const V4_TA_FUNCS = [
  'sma',
  'ema',
  'rma',
  'wma',
  'vwma',
  'rsi',
  'macd',
  'bb',
  'atr',
  'tr',
  'supertrend',
  'stoch',
  'cci',
  'mfi',
  'mom',
  'roc',
  'change',
  'stdev',
  'dev',
  'highest',
  'lowest',
  'crossover',
  'crossunder',
  'cross',
  'rising',
  'falling',
  'pivothigh',
  'pivotlow',
  'barssince',
  'valuewhen',
  'cum',
  'kc',
  'dmi',
  'sar',
  'linreg',
];

export function validatePineForTradingView(source: string): {
  issues: PineValidationIssue[];
  version: number;
  compatible: boolean;
} {
  const issues: PineValidationIssue[] = [];
  const lines = source.replace(/\r\n/g, '\n').split('\n');

  let version = 0;
  for (let i = 0; i < Math.min(lines.length, 10); i++) {
    const m = lines[i].trim().match(/^\/\/@version=(\d+)/);
    if (m) {
      version = Number(m[1]);
      break;
    }
  }

  if (!version) {
    issues.push({
      line: 1,
      severity: 'error',
      message: 'Отсутствует директива версии (например, //@version=6) в начале скрипта.',
      fixHint: 'Добавьте //@version=6 в первую строку — TradingView требует явную версию.',
    });
  } else if (version < 5) {
    issues.push({
      line: 1,
      severity: 'warning',
      message: `Обнаружена устаревшая версия Pine v${version}. Рекомендуется Pine v5 или v6.`,
      fixHint: 'Используйте кнопку «Авто-фикс v6» для перехода на современный синтаксис.',
    });
  }

  let hasDeclaration = false;
  lines.forEach((raw, idx) => {
    const lineNum = idx + 1;
    const codePart = raw.replace(/\/\/.*$/, '');
    if (/\b(indicator|strategy|library)\s*\(/.test(codePart)) {
      hasDeclaration = true;
    }
    if (/\bstudy\s*\(/.test(codePart)) {
      hasDeclaration = true;
      issues.push({
        line: lineNum,
        severity: 'error',
        message: 'Функция study() устарела в Pine v5/v6.',
        fixHint: 'Замените study(...) на indicator(...).',
      });
    }
    if (/\btransp\s*=/.test(codePart)) {
      issues.push({
        line: lineNum,
        severity: 'warning',
        message: 'Параметр transp= устарел в Pine v5/v6.',
        fixHint: 'Используйте color.new(color, transp) вместо отдельного transp=.',
      });
    }
    if (/\bsecurity\s*\(/.test(codePart) && !/request\.security\s*\(/.test(codePart)) {
      issues.push({
        line: lineNum,
        severity: 'error',
        message: 'Функция security() в Pine v5/v6 перенесена в request.security().',
        fixHint: 'Замените security(...) на request.security(...).',
      });
    }

    // Check bare v4 ta calls (not prefixed by ta. and not a user function definition)
    for (const fn of V4_TA_FUNCS) {
      const re = new RegExp(`(?<![.\\w])${fn}\\s*\\(`);
      if (re.test(codePart) && !new RegExp(`^\\s*${fn}\\s*\\([^)]*\\)\\s*=>`).test(codePart)) {
        issues.push({
          line: lineNum,
          severity: 'warning',
          message: `В Pine v5/v6 функция ${fn}() вызывается через пространство имён ta.${fn}().`,
          fixHint: `Замените ${fn}(...) на ta.${fn}(...).`,
        });
        break;
      }
    }
  });

  if (!hasDeclaration) {
    issues.push({
      line: 2,
      severity: 'error',
      message: 'Скрипт должен содержать объявление indicator(...) или strategy(...).',
      fixHint: 'Добавьте indicator("Мой индикатор", overlay=true) после //@version=6.',
    });
  }

  // Real syntax check with our parser
  try {
    parsePine(source);
  } catch (err) {
    if (err instanceof PineParseError) {
      issues.push({
        line: err.line,
        severity: 'error',
        message: err.message,
      });
    } else {
      issues.push({
        line: 1,
        severity: 'error',
        message: (err as Error).message,
      });
    }
  }

  const hasErrors = issues.some((i) => i.severity === 'error');
  return {
    issues,
    version: version || 6,
    compatible: !hasErrors,
  };
}

export function autoFixPineForTradingView(source: string): string {
  let out = source.replace(/\r\n/g, '\n');

  if (!/^\/\/@version=\d+/m.test(out)) {
    out = `//@version=6\n${out}`;
  } else {
    out = out.replace(/^\/\/@version=[1-4]/m, '//@version=6');
  }

  out = out.replace(/\bstudy\s*\(/g, 'indicator(');
  out = out.replace(/(?<![.\w])security\s*\(/g, 'request.security(');

  for (const fn of V4_TA_FUNCS) {
    const re = new RegExp(`(?<![.\\w])${fn}\\s*\\(`, 'g');
    out = out.replace(re, `ta.${fn}(`);
  }

  return out;
}

// Writes tuned slider/input values right back into the Pine source code so user can paste directly into TradingView!
export function applyInputsToPineCode(
  source: string,
  inputs: PineInputDef[],
  overrides: Record<string, any>
): string {
  const lines = source.replace(/\r\n/g, '\n').split('\n');

  for (const inp of inputs) {
    if (!(inp.id in overrides)) continue;
    const val = overrides[inp.id];
    const lineIdx = inp.line - 1;
    if (lineIdx < 0 || lineIdx >= lines.length) continue;

    let formattedVal = String(val);
    if (inp.type === 'string') {
      formattedVal = `"${String(val).replace(/"/g, '\\"')}"`;
    } else if (inp.type === 'bool') {
      formattedVal = val ? 'true' : 'false';
    } else if (inp.type === 'color') {
      formattedVal = String(val).startsWith('#') ? String(val) : `"${val}"`;
    } else if (inp.type === 'source') {
      formattedVal = String(val);
    }

    // Replace first positional argument (or defval=...) inside input.*(...)
    const line = lines[lineIdx];
    const defvalRe = /(input(?:\.\w+)?\s*\(\s*)(defval\s*=\s*)?([^,)]+)/;
    if (defvalRe.test(line)) {
      lines[lineIdx] = line.replace(defvalRe, `$1$2${formattedVal}`);
    }
  }

  return lines.join('\n');
}
