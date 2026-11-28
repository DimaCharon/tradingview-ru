export interface PineTemplate {
  id: string;
  name: string;
  badge: 'Стратегия' | 'Индикатор (Наложение)' | 'Осциллятор (Подграфик)';
  description: string;
  code: string;
}

export const PINE_LAB_TEMPLATES: PineTemplate[] = [
  {
    id: 'tpl-ema-rsi',
    name: 'EMA Cross + RSI + ATR Stop/Take (Стратегия)',
    badge: 'Стратегия',
    description: 'Классическая трендовая стратегия с фильтром RSI, автоматическим стоп-лоссом и тейк-профитом по ATR. Полностью готова для копирования в TradingView.',
    code: `//@version=6
strategy("EMA Cross + RSI Momentum", overlay=true, initial_capital=100000, default_qty_type=strategy.percent_of_equity, default_qty_value=20, commission_value=0.05)

fastLen   = input.int(9,   "Быстрая EMA", minval=2, maxval=100)
slowLen   = input.int(21,  "Медленная EMA", minval=5, maxval=200)
rsiLen    = input.int(14,  "Период RSI", minval=2, maxval=50)
rsiMin    = input.int(48,  "Мин. RSI для Long", minval=10, maxval=80)
atrMultSL = input.float(2.0, "Множитель ATR для Stop Loss", minval=0.5, maxval=6.0, step=0.1)
atrMultTP = input.float(3.5, "Множитель ATR для Take Profit", minval=0.5, maxval=10.0, step=0.1)
useShorts = input.bool(true, "Разрешить Short сделки")

emaFast = ta.ema(close, fastLen)
emaSlow = ta.ema(close, slowLen)
rsiVal  = ta.rsi(close, rsiLen)
atrVal  = ta.atr(14)

longCond  = ta.crossover(emaFast, emaSlow) and rsiVal >= rsiMin and rsiVal < 75
shortCond = ta.crossunder(emaFast, emaSlow) and rsiVal <= (100 - rsiMin) and rsiVal > 25

if longCond
    strategy.entry("Long", strategy.long)
    strategy.exit("Exit Long", "Long", stop=close - atrVal * atrMultSL, limit=close + atrVal * atrMultTP)

if shortCond and useShorts
    strategy.entry("Short", strategy.short)
    strategy.exit("Exit Short", "Short", stop=close + atrVal * atrMultSL, limit=close - atrVal * atrMultTP)

pFast = plot(emaFast, "EMA Быстрая", color=#2962ff, linewidth=2)
pSlow = plot(emaSlow, "EMA Медленная", color=#ff9800, linewidth=2)
fill(pFast, pSlow, color=emaFast > emaSlow ? color.new(#089981, 86) : color.new(#f23645, 86))

plotshape(longCond,  title="Сигнал Long",  style=shape.triangleup,   location=location.belowbar, color=#089981, text="BUY")
plotshape(shortCond and useShorts, title="Сигнал Short", style=shape.triangledown, location=location.abovebar, color=#f23645, text="SELL")`,
  },
  {
    id: 'tpl-supertrend',
    name: 'Supertrend Pro + EMA 200 Filter (Стратегия)',
    badge: 'Стратегия',
    description: 'Адаптивный трендовый индикатор Supertrend с динамической окраской свечей и фильтром глобального тренда EMA 200.',
    code: `//@version=6
strategy("Supertrend Pro + EMA Filter", overlay=true, initial_capital=100000, default_qty_type=strategy.percent_of_equity, default_qty_value=25, commission_value=0.05)

atrPeriod  = input.int(10, "Период ATR", minval=2, maxval=50)
factor     = input.float(3.0, "Множитель Supertrend", minval=1.0, maxval=8.0, step=0.2)
emaLen     = input.int(200, "Фильтр тренда EMA", minval=20, maxval=400)
useFilter  = input.bool(false, "Торговать только по тренду EMA")
colorBars  = input.bool(true, "Окрашивать свечи по тренду")

[supertrend, direction] = ta.supertrend(factor, atrPeriod)
trendEma = ta.ema(close, emaLen)

flipUp   = direction < 0 and direction[1] > 0
flipDown = direction > 0 and direction[1] < 0

allowLong  = not useFilter or close > trendEma
allowShort = not useFilter or close < trendEma

if flipUp and allowLong
    strategy.entry("ST Long", strategy.long)

if flipDown and allowShort
    strategy.entry("ST Short", strategy.short)

plot(supertrend, "Supertrend", color=direction < 0 ? #089981 : #f23645, linewidth=2)
plot(trendEma, "EMA Фильтр", color=color.new(#2962ff, 25), linewidth=1)
barcolor(colorBars ? (direction < 0 ? #089981 : #f23645) : na)`,
  },
  {
    id: 'tpl-bb-breakout',
    name: 'Bollinger Bands Squeeze & Breakout (Стратегия)',
    badge: 'Стратегия',
    description: 'Пробой полос Боллинджера после сжатия волатильности с заливкой канала и гибкой настройкой периода и отклонения.',
    code: `//@version=6
strategy("Bollinger Bands Breakout", overlay=true, initial_capital=100000, default_qty_type=strategy.percent_of_equity, default_qty_value=20, commission_value=0.05)

length = input.int(20, "Период BB", minval=5, maxval=100)
mult   = input.float(2.0, "Стандартное отклонение", minval=0.5, maxval=5.0, step=0.1)
src    = input.source(close, "Источник цены")

[basis, upper, lower] = ta.bb(src, length, mult)

longSignal  = ta.crossover(close, upper)
shortSignal = ta.crossunder(close, lower)
exitLong    = ta.crossunder(close, basis)
exitShort   = ta.crossover(close, basis)

if longSignal
    strategy.entry("BB Long", strategy.long)
if shortSignal
    strategy.entry("BB Short", strategy.short)
if exitLong
    strategy.close("BB Long", comment="Возврат к средней")
if exitShort
    strategy.close("BB Short", comment="Возврат к средней")

pMid = plot(basis, "Средняя BB", color=#ff9800, linewidth=1)
pUp  = plot(upper, "Верхняя BB", color=#2962ff, linewidth=2)
pLo  = plot(lower, "Нижняя BB",  color=#2962ff, linewidth=2)
fill(pUp, pLo, color=color.new(#2962ff, 90))`,
  },
  {
    id: 'tpl-rsi-subpane',
    name: 'RSI + Сигнальная EMA + Зоны (Подграфик)',
    badge: 'Осциллятор (Подграфик)',
    description: 'Отображается в отдельной синхронизированной нижней панели точно как в TradingView, с уровнями 70/50/30 и сигналами выхода из зон.',
    code: `//@version=6
indicator("RSI Pro + EMA Signal", shorttitle="RSI Pro", overlay=false)

rsiLen   = input.int(14, "Период RSI", minval=2, maxval=60)
sigLen   = input.int(9,  "Сигнальная EMA", minval=2, maxval=50)
obLevel  = input.int(70, "Перекупленность", minval=55, maxval=95)
osLevel  = input.int(30, "Перепроданность", minval=5, maxval=45)

rsiVal = ta.rsi(close, rsiLen)
sigVal = ta.ema(rsiVal, sigLen)

plot(rsiVal, "RSI", color=#7e57c2, linewidth=2)
plot(sigVal, "Сигнал EMA", color=#ff9800, linewidth=1)

hTop = hline(obLevel, "Перекупленность", color=#f23645, linestyle=hline.style_dashed)
hline(50, "Середина", color=#787b86, linestyle=hline.style_dotted)
hBot = hline(osLevel, "Перепроданность", color=#089981, linestyle=hline.style_dashed)
fill(hTop, hBot, color=color.new(#7e57c2, 90))

bullCross = ta.crossover(rsiVal, osLevel)
bearCross = ta.crossunder(rsiVal, obLevel)
plotshape(bullCross, title="Выход из перепроданности", style=shape.circle, location=location.bottom, color=#089981, text="OS")
plotshape(bearCross, title="Выход из перекупленности", style=shape.circle, location=location.top, color=#f23645, text="OB")`,
  },
  {
    id: 'tpl-macd-subpane',
    name: 'MACD 4-Color Impulse Histogram (Подграфик)',
    badge: 'Осциллятор (Подграфик)',
    description: 'Официальный MACD с 4-цветной гистограммой ускорения/затухания импульса и сигнальной линией в нижней панели.',
    code: `//@version=6
indicator("MACD 4-Color Impulse", shorttitle="MACD", overlay=false)

fastLen = input.int(12, "Быстрый период", minval=2, maxval=60)
slowLen = input.int(26, "Медленный период", minval=5, maxval=120)
sigLen  = input.int(9,  "Сигнальное сглаживание", minval=2, maxval=50)

[macdLine, signalLine, histLine] = ta.macd(close, fastLen, slowLen, sigLen)

histColor = histLine >= 0 ? (histLine > histLine[1] ? #089981 : #26a69a88) : (histLine < histLine[1] ? #f23645 : #ef535088)

plot(histLine,   "Гистограмма", color=histColor, style=plot.style_histogram, linewidth=2)
plot(macdLine,   "MACD",        color=#2962ff,   linewidth=2)
plot(signalLine, "Сигнал",      color=#ff9800,   linewidth=2)
hline(0, "Ноль", color=#787b86, linestyle=hline.style_dashed)`,
  },
  {
    id: 'tpl-smc-fvg',
    name: 'Smart Money: EMA 200 + FVG + Pivot Levels',
    badge: 'Индикатор (Наложение)',
    description: 'Отмечает бычьи и медвежьи имбалансы Fair Value Gaps (FVG), локальные свинг-максимумы/минимумы (Pivot High/Low) и динамический уровень EMA 200.',
    code: `//@version=6
indicator("Smart Money FVG + Pivots + EMA", shorttitle="SMC FVG", overlay=true)

emaFastLen = input.int(50,  "EMA 50", minval=5, maxval=200)
emaSlowLen = input.int(200, "EMA 200", minval=20, maxval=500)
pivotLen   = input.int(5,   "Длина свингов Pivot", minval=2, maxval=25)
showFVG    = input.bool(true, "Подсвечивать Fair Value Gaps")

ema50  = ta.ema(close, emaFastLen)
ema200 = ta.ema(close, emaSlowLen)

bullFVG = low > high[2] and close[1] > open[1]
bearFVG = high < low[2] and close[1] < open[1]

ph = ta.pivothigh(high, pivotLen, pivotLen)
pl = ta.pivotlow(low, pivotLen, pivotLen)

plot(ema50,  "EMA 50",  color=#2962ff, linewidth=1)
plot(ema200, "EMA 200", color=#ff9800, linewidth=2)
bgcolor(showFVG and bullFVG ? color.new(#089981, 86) : showFVG and bearFVG ? color.new(#f23645, 86) : na)

plotshape(not na(ph), title="Swing High", style=shape.triangledown, location=location.abovebar, color=#f23645, text="SH")
plotshape(not na(pl), title="Swing Low",  style=shape.triangleup,   location=location.belowbar, color=#089981, text="SL")`,
  },
  {
    id: 'tpl-vwap-kc',
    name: 'VWAP + Каналы Кельтнера (Внутридневной)',
    badge: 'Индикатор (Наложение)',
    description: 'Институциональная сессионная VWAP в связке с каналами Кельтнера для точных внутридневных входов на откатах.',
    code: `//@version=6
indicator("VWAP + Keltner Channels", shorttitle="VWAP KC", overlay=true)

kcLen  = input.int(20, "Период Кельтнера", minval=5, maxval=100)
kcMult = input.float(2.0, "Множитель ATR", minval=0.5, maxval=5.0, step=0.1)

[kcMid, kcUpper, kcLower] = ta.kc(close, kcLen, kcMult)
vwapLine = ta.vwap(hlc3)

plot(vwapLine, "VWAP", color=#e040fb, linewidth=2)
plot(kcMid, "KC Центр", color=#787b86, linewidth=1)
p1 = plot(kcUpper, "KC Верх", color=#089981, linewidth=1)
p2 = plot(kcLower, "KC Низ",  color=#f23645, linewidth=1)
fill(p1, p2, color=color.new(#2962ff, 92))`,
  },
  {
    id: 'tpl-va-cci',
    name: 'Volume-Accelerated CCI (Подграфик)',
    badge: 'Осциллятор (Подграфик)',
    description: 'Объёмно-ускоренный осциллятор CCI на базе VWMA для поиска сильных импульсов и разворотов.',
    code: `//@version=6
indicator("Volume-Accelerated CCI", shorttitle="VA-CCI", overlay=false)

length = input.int(20, "Период VA-CCI", minval=5, maxval=100)
ma     = ta.vwma(hlc3, length)
md     = ta.dev(hlc3, length)
vaCci  = md != 0 ? (hlc3 - ma) / (0.015 * md) : 0

plot(vaCci, "VA-CCI", color=vaCci >= 0 ? #089981 : #f23645, style=plot.style_histogram, linewidth=2)
hline(100,  "+100", color=#f23645, linestyle=hline.style_dashed)
hline(0,    "0",    color=#787b86, linestyle=hline.style_dotted)
hline(-100, "-100", color=#089981, linestyle=hline.style_dashed)`,
  },
];
