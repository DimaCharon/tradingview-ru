import React, { useState, useRef, useMemo, useEffect } from 'react';
import {
  Search,
  Undo2,
  Redo2,
  X,
  Replace,
  ChevronDown,
  ChevronUp,
  WrapText,
} from 'lucide-react';
import { PineValidationIssue } from '../../engine/pine/types';

interface PineCodeEditorProps {
  value: string;
  onChange: (next: string) => void;
  onRun: () => void;
  onSave?: () => void;
  errorLine?: number;
  validationIssues?: PineValidationIssue[];
  execTimeMs?: number;
  version?: number;
  isCompatible?: boolean;
}

interface AutocompleteItem {
  label: string;
  insert: string;
  sig: string;
  desc: string;
}

const PINE_AUTOCOMPLETE: AutocompleteItem[] = [
  { label: 'ta.ema', insert: 'ta.ema(close, 21)', sig: 'ta.ema(source, length)', desc: 'Экспоненциальная скользящая средняя' },
  { label: 'ta.sma', insert: 'ta.sma(close, 20)', sig: 'ta.sma(source, length)', desc: 'Простая скользящая средняя' },
  { label: 'ta.rma', insert: 'ta.rma(close, 14)', sig: 'ta.rma(source, length)', desc: 'Скользящая средняя Уайлдера (RSI/ATR)' },
  { label: 'ta.wma', insert: 'ta.wma(close, 20)', sig: 'ta.wma(source, length)', desc: 'Взвешенная скользящая средняя' },
  { label: 'ta.vwma', insert: 'ta.vwma(close, 20)', sig: 'ta.vwma(source, length)', desc: 'Объёмно-взвешенная средняя' },
  { label: 'ta.hma', insert: 'ta.hma(close, 16)', sig: 'ta.hma(source, length)', desc: 'Скользящая средняя Халла' },
  { label: 'ta.vwap', insert: 'ta.vwap(hlc3)', sig: 'ta.vwap(source)', desc: 'Сессионная средневзвешенная по объёму' },
  { label: 'ta.rsi', insert: 'ta.rsi(close, 14)', sig: 'ta.rsi(source, length)', desc: 'Индекс относительной силы RSI' },
  { label: 'ta.macd', insert: '[macdLine, sigLine, hist] = ta.macd(close, 12, 26, 9)', sig: 'ta.macd(src, fast, slow, sig)', desc: 'MACD линия, сигнал и гистограмма' },
  { label: 'ta.bb', insert: '[basis, upper, lower] = ta.bb(close, 20, 2.0)', sig: 'ta.bb(src, length, mult)', desc: 'Полосы Боллинджера [средняя, верх, низ]' },
  { label: 'ta.kc', insert: '[kcMid, kcUp, kcLo] = ta.kc(close, 20, 2.0)', sig: 'ta.kc(src, length, mult)', desc: 'Каналы Кельтнера' },
  { label: 'ta.supertrend', insert: '[st, dir] = ta.supertrend(3.0, 10)', sig: 'ta.supertrend(factor, atrPeriod)', desc: 'Индикатор Supertrend и направление' },
  { label: 'ta.atr', insert: 'ta.atr(14)', sig: 'ta.atr(length)', desc: 'Средний истинный диапазон ATR' },
  { label: 'ta.dmi', insert: '[diPlus, diMinus, adx] = ta.dmi(14, 14)', sig: 'ta.dmi(diLen, adxSmooth)', desc: 'Направленное движение DI+/DI-/ADX' },
  { label: 'ta.stoch', insert: 'ta.stoch(close, high, low, 14)', sig: 'ta.stoch(close, high, low, len)', desc: 'Стохастический осциллятор %K' },
  { label: 'ta.cci', insert: 'ta.cci(hlc3, 20)', sig: 'ta.cci(source, length)', desc: 'Индекс товарного канала CCI' },
  { label: 'ta.mfi', insert: 'ta.mfi(hlc3, 14)', sig: 'ta.mfi(source, length)', desc: 'Индекс денежного потока MFI' },
  { label: 'ta.sar', insert: 'ta.sar(0.02, 0.02, 0.2)', sig: 'ta.sar(start, inc, max)', desc: 'Параболик SAR' },
  { label: 'ta.crossover', insert: 'ta.crossover(a, b)', sig: 'ta.crossover(src1, src2)', desc: 'Пересечение снизу вверх' },
  { label: 'ta.crossunder', insert: 'ta.crossunder(a, b)', sig: 'ta.crossunder(src1, src2)', desc: 'Пересечение сверху вниз' },
  { label: 'ta.highest', insert: 'ta.highest(high, 20)', sig: 'ta.highest(source, length)', desc: 'Максимум за N баров' },
  { label: 'ta.lowest', insert: 'ta.lowest(low, 20)', sig: 'ta.lowest(source, length)', desc: 'Минимум за N баров' },
  { label: 'ta.pivothigh', insert: 'ta.pivothigh(high, 5, 5)', sig: 'ta.pivothigh(src, left, right)', desc: 'Локальный свинг-максимум' },
  { label: 'ta.pivotlow', insert: 'ta.pivotlow(low, 5, 5)', sig: 'ta.pivotlow(src, left, right)', desc: 'Локальный свинг-минимум' },
  { label: 'ta.stdev', insert: 'ta.stdev(close, 20)', sig: 'ta.stdev(source, length)', desc: 'Стандартное отклонение' },
  { label: 'ta.change', insert: 'ta.change(close, 1)', sig: 'ta.change(source, length)', desc: 'Разница с баром N свечей назад' },
  { label: 'ta.linreg', insert: 'ta.linreg(close, 14, 0)', sig: 'ta.linreg(src, length, offset)', desc: 'Линейная регрессия' },
  { label: 'input.int', insert: 'input.int(14, "Период", minval=1, maxval=200)', sig: 'input.int(defval, title, minval, maxval)', desc: 'Целочисленный параметр (ползунок)' },
  { label: 'input.float', insert: 'input.float(2.0, "Множитель", minval=0.1, maxval=10.0, step=0.1)', sig: 'input.float(defval, title, step)', desc: 'Дробный параметр (ползунок)' },
  { label: 'input.bool', insert: 'input.bool(true, "Включить фильтр")', sig: 'input.bool(defval, title)', desc: 'Логический переключатель' },
  { label: 'input.source', insert: 'input.source(close, "Источник цены")', sig: 'input.source(defval, title)', desc: 'Выбор серии цены (close/hlc3/...)' },
  { label: 'input.color', insert: 'input.color(#2962ff, "Цвет линии")', sig: 'input.color(defval, title)', desc: 'Выбор цвета в настройках' },
  { label: 'strategy.entry', insert: 'strategy.entry("Long", strategy.long)', sig: 'strategy.entry(id, direction)', desc: 'Открыть позицию Long / Short' },
  { label: 'strategy.exit', insert: 'strategy.exit("Exit", "Long", stop=close * 0.98, limit=close * 1.04)', sig: 'strategy.exit(id, from, stop, limit)', desc: 'Установить Stop Loss и Take Profit' },
  { label: 'strategy.close', insert: 'strategy.close("Long", comment="Выход")', sig: 'strategy.close(id, comment)', desc: 'Закрыть позицию по условию' },
  { label: 'plot', insert: 'plot(series, "Линия", color=#2962ff, linewidth=2)', sig: 'plot(series, title, color, linewidth, style)', desc: 'Нарисовать линию или гистограмму' },
  { label: 'plotshape', insert: 'plotshape(cond, title="Сигнал", style=shape.triangleup, location=location.belowbar, color=#089981, text="BUY")', sig: 'plotshape(series, style, location, color, text)', desc: 'Отобразить стрелку / метку на свече' },
  { label: 'hline', insert: 'hline(70, "Уровень", color=#f23645, linestyle=hline.style_dashed)', sig: 'hline(price, title, color, linestyle)', desc: 'Горизонтальный уровень (для подграфика)' },
  { label: 'fill', insert: 'fill(p1, p2, color=color.new(#2962ff, 88))', sig: 'fill(plot1, plot2, color)', desc: 'Заливка между двумя линиями' },
  { label: 'bgcolor', insert: 'bgcolor(cond ? color.new(#089981, 88) : na)', sig: 'bgcolor(color)', desc: 'Подсветка фона свечи' },
  { label: 'barcolor', insert: 'barcolor(close > open ? #089981 : #f23645)', sig: 'barcolor(color)', desc: 'Перекрасить свечу на графике' },
  { label: 'color.new', insert: 'color.new(#2962ff, 80)', sig: 'color.new(color, transp)', desc: 'Цвет с прозрачностью (0–100)' },
  { label: 'math.abs', insert: 'math.abs(x)', sig: 'math.abs(number)', desc: 'Модуль числа' },
  { label: 'math.max', insert: 'math.max(a, b)', sig: 'math.max(a, b)', desc: 'Максимум из значений' },
  { label: 'math.min', insert: 'math.min(a, b)', sig: 'math.min(a, b)', desc: 'Минимум из значений' },
];

const MOBILE_SNIPPETS = [
  { label: 'ta.ema', code: 'ta.ema(close, 21)' },
  { label: 'ta.rsi', code: 'ta.rsi(close, 14)' },
  { label: 'ta.cross↑', code: 'ta.crossover(a, b)' },
  { label: 'ta.cross↓', code: 'ta.crossunder(a, b)' },
  { label: 'input.int', code: 'len = input.int(14, "Период", minval=2, maxval=100)\n' },
  { label: 'plot()', code: 'plot(val, "Линия", color=#2962ff, linewidth=2)\n' },
  { label: 'plotshape', code: 'plotshape(cond, style=shape.triangleup, location=location.belowbar, color=#089981, text="BUY")\n' },
  { label: 'strategy.entry', code: 'strategy.entry("Long", strategy.long)\n' },
  { label: 'color.new', code: 'color.new(#2962ff, 80)' },
  { label: ':=', code: ' := ' },
  { label: '=>', code: ' => ' },
  { label: '[1]', code: '[1]' },
  { label: '?:', code: ' ? a : b' },
];

const KEYWORDS = new Set([
  'if', 'else', 'for', 'to', 'by', 'var', 'varip', 'and', 'or', 'not',
  'true', 'false', 'na', 'int', 'float', 'bool', 'string', 'color', 'series', 'simple', 'const',
]);

const BUILTINS = new Set([
  'indicator', 'strategy', 'study', 'library', 'plot', 'plotshape', 'plotchar',
  'hline', 'fill', 'bgcolor', 'barcolor', 'alertcondition', 'alert', 'nz', 'fixnan', 'input',
]);

const NAMESPACES = new Set([
  'ta', 'math', 'color', 'strategy', 'input', 'plot', 'hline', 'shape',
  'location', 'size', 'syminfo', 'barstate', 'timeframe', 'request', 'str', 'log', 'array',
]);

const SERIES_VARS = new Set([
  'open', 'high', 'low', 'close', 'volume', 'hl2', 'hlc3', 'ohlc4', 'hlcc4',
  'bar_index', 'last_bar_index', 'time',
]);

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function highlightPineLine(line: string): string {
  if (/^\s*\/\/@\w+/.test(line)) {
    return `<span class="pine-tok-directive">${escapeHtml(line)}</span>`;
  }
  let out = '';
  let i = 0;
  const n = line.length;

  while (i < n) {
    // Line comment
    if (line[i] === '/' && line[i + 1] === '/') {
      out += `<span class="pine-tok-comment">${escapeHtml(line.slice(i))}</span>`;
      break;
    }
    // String literal
    if (line[i] === '"' || line[i] === "'") {
      const q = line[i];
      let j = i + 1;
      while (j < n && line[j] !== q) {
        if (line[j] === '\\') j += 2;
        else j++;
      }
      if (j < n) j++;
      out += `<span class="pine-tok-string">${escapeHtml(line.slice(i, j))}</span>`;
      i = j;
      continue;
    }
    // Hex color #RRGGBB with inline swatch dot
    if (line[i] === '#') {
      let j = i + 1;
      while (j < n && /[0-9a-fA-F]/.test(line[j])) j++;
      const hex = line.slice(i, j);
      if (hex.length === 7 || hex.length === 9 || hex.length === 4) {
        const swatch = hex.slice(0, 7);
        out += `<span class="pine-tok-color" style="border-bottom:2px solid ${swatch}">${escapeHtml(hex)}</span>`;
        i = j;
        continue;
      }
    }
    // Number
    if (/[0-9]/.test(line[i]) && (i === 0 || !/[a-zA-Z0-9_]/.test(line[i - 1]))) {
      let j = i;
      while (j < n && /[0-9.]/.test(line[j])) j++;
      out += `<span class="pine-tok-number">${escapeHtml(line.slice(i, j))}</span>`;
      i = j;
      continue;
    }
    // Identifier / namespace.member
    if (/[a-zA-Z_]/.test(line[i])) {
      let j = i;
      while (j < n && /[a-zA-Z0-9_]/.test(line[j])) j++;
      const word = line.slice(i, j);
      if (line[j] === '.' && NAMESPACES.has(word)) {
        let k = j + 1;
        while (k < n && /[a-zA-Z0-9_]/.test(line[k])) k++;
        const member = line.slice(j, k);
        out += `<span class="pine-tok-namespace">${escapeHtml(word)}</span><span class="pine-tok-builtin">${escapeHtml(member)}</span>`;
        i = k;
        continue;
      }
      if (KEYWORDS.has(word)) {
        out += `<span class="pine-tok-keyword">${escapeHtml(word)}</span>`;
      } else if (BUILTINS.has(word)) {
        out += `<span class="pine-tok-builtin">${escapeHtml(word)}</span>`;
      } else if (SERIES_VARS.has(word)) {
        out += `<span class="pine-tok-series">${escapeHtml(word)}</span>`;
      } else {
        out += escapeHtml(word);
      }
      i = j;
      continue;
    }
    // Operators
    if ('=+-*/%<>!?:'.includes(line[i])) {
      out += `<span class="pine-tok-op">${escapeHtml(line[i])}</span>`;
      i++;
      continue;
    }
    out += escapeHtml(line[i]);
    i++;
  }
  return out || ' ';
}

export const PineCodeEditor: React.FC<PineCodeEditorProps> = ({
  value,
  onChange,
  onRun,
  onSave,
  errorLine,
  validationIssues = [],
  execTimeMs,
  version = 6,
  isCompatible = true,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const preRef = useRef<HTMLPreElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);

  const [cursorInfo, setCursorInfo] = useState({ line: 1, col: 1 });
  const [history, setHistory] = useState<string[]>([value]);
  const [histIdx, setHistIdx] = useState(0);

  // Find & Replace bar
  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [showSnippets, setShowSnippets] = useState(true);

  // Autocomplete popover
  const [acPrefix, setAcPrefix] = useState('');
  const [acSelected, setAcSelected] = useState(0);

  // Reset undo history when switching scripts
  const lastExternalRef = useRef(value);
  useEffect(() => {
    if (value !== lastExternalRef.current && value !== history[histIdx]) {
      setHistory([value]);
      setHistIdx(0);
    }
    lastExternalRef.current = value;
  }, [value]);

  const commitChange = (next: string) => {
    lastExternalRef.current = next;
    const sliced = history.slice(0, histIdx + 1);
    const updated = [...sliced, next].slice(-40);
    setHistory(updated);
    setHistIdx(updated.length - 1);
    onChange(next);
  };

  const handleUndo = () => {
    if (histIdx > 0) {
      const nextIdx = histIdx - 1;
      setHistIdx(nextIdx);
      lastExternalRef.current = history[nextIdx];
      onChange(history[nextIdx]);
    }
  };

  const handleRedo = () => {
    if (histIdx < history.length - 1) {
      const nextIdx = histIdx + 1;
      setHistIdx(nextIdx);
      lastExternalRef.current = history[nextIdx];
      onChange(history[nextIdx]);
    }
  };

  const syncScroll = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    if (preRef.current) {
      preRef.current.scrollTop = ta.scrollTop;
      preRef.current.scrollLeft = ta.scrollLeft;
    }
    if (gutterRef.current) {
      gutterRef.current.scrollTop = ta.scrollTop;
    }
  };

  const updateCursorAndAutocomplete = (text: string, pos: number) => {
    const before = text.slice(0, pos);
    const linesBefore = before.split('\n');
    setCursorInfo({
      line: linesBefore.length,
      col: linesBefore[linesBefore.length - 1].length + 1,
    });

    const wordMatch = before.match(/([a-zA-Z_][a-zA-Z0-9_.]*)$/);
    const token = wordMatch ? wordMatch[1] : '';
    if (
      token.length >= 2 &&
      (token.includes('.') ||
        token.startsWith('ta') ||
        token.startsWith('inp') ||
        token.startsWith('str') ||
        token.startsWith('plo') ||
        token.startsWith('col') ||
        token.startsWith('hli') ||
        token.startsWith('bgc') ||
        token.startsWith('bar'))
    ) {
      setAcPrefix(token);
      setAcSelected(0);
    } else {
      setAcPrefix('');
    }
  };

  const acMatches = useMemo(() => {
    if (!acPrefix) return [];
    const low = acPrefix.toLowerCase();
    return PINE_AUTOCOMPLETE.filter(
      (item) => item.label.toLowerCase().startsWith(low) && item.label.toLowerCase() !== low
    ).slice(0, 6);
  }, [acPrefix]);

  const insertAtCursor = (snippet: string, replacePrefixLen = 0) => {
    const ta = textareaRef.current;
    if (!ta) {
      commitChange(value + snippet);
      return;
    }
    const start = Math.max(0, ta.selectionStart - replacePrefixLen);
    const end = ta.selectionEnd;
    const next = value.slice(0, start) + snippet + value.slice(end);
    commitChange(next);
    setAcPrefix('');
    const newPos = start + snippet.length;
    requestAnimationFrame(() => {
      ta.focus();
      ta.selectionStart = ta.selectionEnd = newPos;
      updateCursorAndAutocomplete(next, newPos);
    });
  };

  const applyAutocomplete = (item: AutocompleteItem) => {
    insertAtCursor(item.insert, acPrefix.length);
  };

  const findMatchesCount = useMemo(() => {
    if (!findQuery) return 0;
    const escaped = findQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return (value.match(new RegExp(escaped, 'gi')) || []).length;
  }, [value, findQuery]);

  const handleReplaceAll = () => {
    if (!findQuery) return;
    const escaped = findQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const next = value.replace(new RegExp(escaped, 'g'), replaceText);
    commitChange(next);
  };

  const lines = useMemo(() => value.split('\n'), [value]);
  const highlightedLines = useMemo(() => lines.map(highlightPineLine), [lines]);

  const errorLinesSet = useMemo(() => {
    const s = new Set<number>();
    if (errorLine) s.add(errorLine);
    for (const v of validationIssues) if (v.severity === 'error') s.add(v.line);
    return s;
  }, [errorLine, validationIssues]);

  const warnLinesSet = useMemo(() => {
    const s = new Set<number>();
    for (const v of validationIssues) if (v.severity === 'warning') s.add(v.line);
    return s;
  }, [validationIssues]);

  return (
    <div className="flex-1 flex flex-col min-h-0 min-w-0 bg-[#131722] text-[#d1d4dc] relative">
      {/* Touch-Friendly Quick-Insert Snippets & Editor Mini Toolbar */}
      <div className="flex items-center gap-1 px-2 py-1 bg-[#0e121b] border-b border-[#2a2e39] overflow-x-auto tv-hide-scrollbar shrink-0">
        <button
          onClick={handleUndo}
          disabled={histIdx <= 0}
          className="p-1.5 rounded hover:bg-[#1e222d] text-[#b2b5be] disabled:opacity-30 shrink-0"
          title="Отменить (Undo)"
        >
          <Undo2 className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={handleRedo}
          disabled={histIdx >= history.length - 1}
          className="p-1.5 rounded hover:bg-[#1e222d] text-[#b2b5be] disabled:opacity-30 shrink-0"
          title="Повторить (Redo)"
        >
          <Redo2 className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => setFindOpen((v) => !v)}
          className={`p-1.5 rounded shrink-0 ${
            findOpen ? 'bg-[#2962ff] text-white' : 'hover:bg-[#1e222d] text-[#b2b5be]'
          }`}
          title="Поиск и замена (Ctrl+F)"
        >
          <Search className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => setShowSnippets((v) => !v)}
          className="p-1.5 rounded hover:bg-[#1e222d] text-[#b2b5be] shrink-0"
          title="Скрыть/показать быстрые сниппеты Pine"
        >
          <WrapText className="w-3.5 h-3.5" />
        </button>

        {showSnippets && (
          <>
            <div className="h-4 w-[1px] bg-[#2a2e39] mx-0.5 shrink-0" />
            {MOBILE_SNIPPETS.map((sn) => (
              <button
                key={sn.label}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  insertAtCursor(sn.code);
                }}
                className="px-2 py-1 rounded bg-[#1e222d] hover:bg-[#2962ff] text-[#4fc3f7] hover:text-white font-mono text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors"
                title={`Вставить: ${sn.code.trim()}`}
              >
                {sn.label}
              </button>
            ))}
          </>
        )}
      </div>

      {/* Find & Replace Strip */}
      {findOpen && (
        <div className="px-2.5 py-1.5 bg-[#181c27] border-b border-[#2a2e39] flex flex-wrap items-center gap-1.5 text-[11px] shrink-0">
          <div className="flex items-center gap-1 bg-[#131722] border border-[#2a2e39] rounded px-2 h-7">
            <Search className="w-3 h-3 text-[#787b86]" />
            <input
              type="text"
              value={findQuery}
              onChange={(e) => setFindQuery(e.target.value)}
              placeholder="Найти…"
              className="bg-transparent outline-none w-28 sm:w-36 text-[#d1d4dc]"
              autoFocus
            />
            {findQuery && (
              <span className="text-[10px] text-[#787b86] tabular-nums">{findMatchesCount}</span>
            )}
          </div>
          <div className="flex items-center gap-1 bg-[#131722] border border-[#2a2e39] rounded px-2 h-7">
            <Replace className="w-3 h-3 text-[#787b86]" />
            <input
              type="text"
              value={replaceText}
              onChange={(e) => setReplaceText(e.target.value)}
              placeholder="Заменить на…"
              className="bg-transparent outline-none w-28 sm:w-36 text-[#d1d4dc]"
            />
          </div>
          <button
            onClick={handleReplaceAll}
            disabled={!findQuery}
            className="h-7 px-2.5 rounded bg-[#2962ff] hover:bg-[#1e53e5] disabled:opacity-40 text-white font-semibold"
          >
            Заменить все
          </button>
          <button
            onClick={() => setFindOpen(false)}
            className="p-1 rounded hover:bg-[#2a2e39] text-[#787b86] ml-auto"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Syntax-Highlighted Editor Canvas */}
      <div className="flex-1 flex min-h-0 relative overflow-hidden">
        {/* Synchronized Line Numbers Gutter */}
        <div
          ref={gutterRef}
          className="w-10 sm:w-11 shrink-0 py-2.5 px-1.5 bg-[#0e121b] border-r border-[#2a2e39] text-right font-mono text-[12px] leading-[20px] text-[#5d606b] select-none overflow-hidden"
        >
          {lines.map((_, idx) => {
            const ln = idx + 1;
            const isErr = errorLinesSet.has(ln);
            const isWarn = !isErr && warnLinesSet.has(ln);
            const isCur = cursorInfo.line === ln;
            return (
              <div
                key={ln}
                className={`leading-[20px] pr-1 rounded-sm ${
                  isErr
                    ? 'bg-[#f23645]/25 text-[#f23645] font-bold'
                    : isWarn
                    ? 'bg-[#ff9800]/20 text-[#ff9800] font-semibold'
                    : isCur
                    ? 'text-[#d1d4dc] font-semibold'
                    : ''
                }`}
              >
                {ln}
              </div>
            );
          })}
        </div>

        {/* Overlay Container: Highlighted <pre> behind transparent <textarea> */}
        <div className="flex-1 relative min-w-0 overflow-hidden">
          <pre
            ref={preRef}
            aria-hidden="true"
            className="pine-editor-layer absolute inset-0 m-0 p-2.5 overflow-hidden pointer-events-none select-none"
          >
            <div className="min-w-full w-max">
              {highlightedLines.map((html, idx) => {
                const ln = idx + 1;
                const isErr = errorLinesSet.has(ln);
                const isCur = cursorInfo.line === ln;
                return (
                  <div
                    key={ln}
                    className={
                      isErr
                        ? 'bg-[#f23645]/15 -mx-2.5 px-2.5'
                        : isCur
                        ? 'bg-white/[0.03] -mx-2.5 px-2.5'
                        : ''
                    }
                    dangerouslySetInnerHTML={{ __html: html }}
                  />
                );
              })}
            </div>
          </pre>

          <textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => {
              commitChange(e.target.value);
              updateCursorAndAutocomplete(e.target.value, e.target.selectionStart);
            }}
            onScroll={syncScroll}
            onClick={(e) =>
              updateCursorAndAutocomplete(e.currentTarget.value, e.currentTarget.selectionStart)
            }
            onKeyUp={(e) =>
              updateCursorAndAutocomplete(e.currentTarget.value, e.currentTarget.selectionStart)
            }
            onKeyDown={(e) => {
              // Autocomplete keyboard navigation
              if (acMatches.length > 0) {
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setAcSelected((i) => (i + 1) % acMatches.length);
                  return;
                }
                if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setAcSelected((i) => (i - 1 + acMatches.length) % acMatches.length);
                  return;
                }
                if (e.key === 'Enter' || e.key === 'Tab') {
                  e.preventDefault();
                  applyAutocomplete(acMatches[acSelected]);
                  return;
                }
                if (e.key === 'Escape') {
                  setAcPrefix('');
                  return;
                }
              }

              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                onRun();
                return;
              }
              if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
                e.preventDefault();
                onSave?.();
                return;
              }
              if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
                e.preventDefault();
                setFindOpen(true);
                return;
              }
              if (e.key === 'Tab') {
                e.preventDefault();
                insertAtCursor('    ');
                return;
              }
              // Auto-indent on Enter
              if (e.key === 'Enter') {
                const ta = e.currentTarget;
                const pos = ta.selectionStart;
                const lineStart = value.lastIndexOf('\n', pos - 1) + 1;
                const curLine = value.slice(lineStart, pos);
                const indentMatch = curLine.match(/^(\s*)/);
                let indent = indentMatch ? indentMatch[1] : '';
                if (/^\s*(if\b|else\b|for\b|.*=>\s*$)/.test(curLine.trim())) {
                  indent += '    ';
                }
                if (indent) {
                  e.preventDefault();
                  insertAtCursor('\n' + indent);
                }
              }
            }}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            className="pine-editor-layer absolute inset-0 w-full h-full m-0 p-2.5 bg-transparent text-transparent caret-[#2962ff] outline-none resize-none overflow-auto selection:bg-[#2962ff]/35"
          />

          {/* TradingView Pine Autocomplete Popover */}
          {acMatches.length > 0 && (
            <div className="absolute bottom-2 left-2 right-2 sm:right-auto sm:w-[370px] z-30 rounded-lg bg-[#1e222d] border border-[#363a45] shadow-2xl overflow-hidden text-[11px]">
              <div className="px-2.5 py-1 bg-[#131722] border-b border-[#2a2e39] flex items-center justify-between text-[10px] text-[#787b86]">
                <span>Автодополнение Pine Script® v6</span>
                <button onClick={() => setAcPrefix('')} className="hover:text-white">
                  Esc
                </button>
              </div>
              {acMatches.map((item, idx) => (
                <button
                  key={item.label}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    applyAutocomplete(item);
                  }}
                  className={`w-full text-left px-2.5 py-1.5 flex flex-col gap-0.5 border-b border-[#2a2e39]/60 last:border-0 ${
                    idx === acSelected ? 'bg-[#2962ff]/25 text-white' : 'hover:bg-[#2a2e39]/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-[#4fc3f7]">{item.sig}</span>
                  </div>
                  <span className="text-[10px] text-[#9598a1]">{item.desc}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* TradingView Authentic Bottom Status Strip */}
      <div className="h-6 px-2.5 bg-[#0e121b] border-t border-[#2a2e39] flex items-center justify-between text-[10px] text-[#787b86] shrink-0 select-none">
        <div className="flex items-center gap-3 tabular-nums">
          <span>
            Стр {cursorInfo.line}, Стлб {cursorInfo.col}
          </span>
          <span className="hidden sm:inline">Строк: {lines.length}</span>
          <span>Pine Script® v{version}</span>
        </div>
        <div className="flex items-center gap-2.5">
          {execTimeMs !== undefined && (
            <span className="tabular-nums hidden sm:inline">{execTimeMs.toFixed(1)} мс</span>
          )}
          <span className={isCompatible ? 'text-[#089981] font-semibold' : 'text-[#f23645] font-semibold'}>
            {isCompatible ? '✓ Совместим с TradingView' : '✗ Требуются правки'}
          </span>
        </div>
      </div>
    </div>
  );
};
