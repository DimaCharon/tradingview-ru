import { CommunityIdea, PineScriptItem } from '../types/market';

export const INITIAL_IDEAS: CommunityIdea[] = [
  {
    id: 'idea-1',
    title: 'XAUUSD: сможет ли золото вернуться к отметке $3743?',
    summary: 'После резкого падения золото отскочило от области $3505, однако теперь на пути восстановления возникло нисходящее сопротивление. Разбираем сценарий пробоя по модели ABC.',
    fullText: 'После резкого падения золото отскочило от области $3505, однако теперь на пути восстановления возникло нисходящее сопротивление. При текущей цене XAUUSD около $3576–3633 уверенный пробой трендовой способен спровоцировать коррекционное движение по модели ABC в сторону $3743, а затем и $3850.\n\nКлючевая поддержка: $3505–$3520.\nЗона отмены сценария: закрепление дневной свечи ниже $3480.\nРиск-менеджмент: R:R 1 к 3.2 при входе на ретесте пробитой наклонной.',
    symbol: 'TVC:GOLD',
    symbolShort: 'XAUUSD',
    logoid: 'metal/gold',
    direction: 'long',
    category: 'futures',
    author: 'DanteGoldRoom',
    authorBadge: 'PRO',
    editorsPick: true,
    timeframe: '4ч',
    publishedAt: 'Обновлено Ноя 25',
    likes: 84,
    comments: [
      { id: 'c1', author: 'AlphaTrader_RU', text: 'Отличный разбор уровней, тоже жду закрепление выше 3640 для набора лонга.', time: '4 ч. назад' },
      { id: 'c2', author: 'MacroWave', text: 'На фоне коррекции индекса доллара DXY золото смотрится очень сильно.', time: '2 ч. назад' },
    ],
  },
  {
    id: 'idea-2',
    title: 'BITCOIN: СОБИРАЮТ ЛИКВИДНОСТЬ! ГДЕ РАЗВОРОТ?',
    summary: 'Разбор #BTC. После теста сопротивления 60 270 цена сняла локальную ликвидность ниже 58 000 и показала реакцию покупателей на 15м и 1ч таймфреймах.',
    fullText: 'Быстро пробежимся по текущей рыночной ситуации и потенциальным точкам входа по Биткоину.\n\nПошли по плану — снимать лонговую ликвидность ниже, как и рассматривали последние несколько дней. Часть ликвидности уже забрали, а заодно протестировали ближайший уровень поддержки — 57 930, откуда получили уверенную реакцию покупателей.\n\nЦели роста при удержании 59 200: 62 400 -> 64 800.\nОтмена сценария: закрепление ниже 57 500 на 4H.',
    symbol: 'BINANCE:BTCUSDT',
    symbolShort: 'BTCUSDT',
    baseLogoid: 'crypto/XTVCBTC',
    currencyLogoid: 'crypto/XTVCUSDT',
    direction: 'long',
    category: 'crypto',
    author: 'Prizrak_Trade',
    authorBadge: 'PRO',
    editorsPick: true,
    timeframe: '1ч',
    publishedAt: 'Обновлено 15 ч. назад',
    likes: 147,
    videoDuration: '08:11',
    comments: [
      { id: 'c3', author: 'CryptoSniper', text: 'Спасибо за ежедневные обзоры! Уровень 57 930 отработал идеально тик-в-тик.', time: '6 ч. назад' },
    ],
  },
  {
    id: 'idea-3',
    title: 'Всплеск объёма на GAZP: почему он не доказывает силу покупателей',
    summary: 'Обучающий урок по техническому анализу на примере Газпрома. Как отличить реальный набор позиции крупным игроком от кульминации продаж.',
    fullText: 'Увидел высокий столбец объёма, решил «крупняк закупается», а цена продолжила падать? Рынок умеет продавать такие билеты на аттракцион.\n\nЯ начинаю проверку с двух вопросов:\n1. Где закрылась сама свеча относительно диапазона (верхняя или нижняя треть)?\n2. Была ли реакция на следующем баре — подтвердили ли покупатели инициативу?\n\nПо GAZP вблизи уровня 101 RUB видим повышенный оборот, но до возврата выше 105,5 RUB приоритет остаётся нейтрально-медвежьим.',
    symbol: 'RUS:GAZP',
    symbolShort: 'GAZP',
    logoid: 'gazprom',
    direction: 'neutral',
    category: 'stocks-ru',
    author: 'AndryStock',
    authorBadge: 'MOD',
    editorsPick: true,
    timeframe: '1Д',
    publishedAt: '22 ч. назад',
    likes: 63,
    comments: [
      { id: 'c4', author: 'MoexInvestor', text: 'Очень полезная заметка для новичков по VSA!', time: '10 ч. назад' },
    ],
  },
  {
    id: 'idea-4',
    title: '[SBER] — Сбербанк у ключевой поддержки: план на декабрь',
    summary: 'Разбираем структуру тренда в акциях Сбербанка. Зона 280–285 RUB выступает сильным кластером спроса, смотрим на дивергенцию RSI на 4H.',
    fullText: 'Сбербанк скорректировался к важной зоне поддержки 282–285 RUB вместе с общим охлаждением Индекса МосБиржи (IRUS).\n\nНа 4-часовом графике формируется бычья дивергенция по RSI, а объёмы на снижении постепенно затухают. При пробое локального сопротивления 291 RUB открывается путь к 305–312 RUB.\n\nСтоп-уровень: ниже 277 RUB.',
    symbol: 'RUS:SBER',
    symbolShort: 'SBER',
    logoid: 'sberbank',
    direction: 'long',
    category: 'stocks-ru',
    author: 'Yuri-trader',
    authorBadge: 'PRO',
    editorsPick: false,
    timeframe: '4ч',
    publishedAt: '5 ч. назад',
    likes: 52,
    comments: [],
  },
  {
    id: 'idea-5',
    title: 'Доллар США к Российскому рублю #USDRUB — тест сопротивления',
    summary: 'На фоне формирования паттерна двойной вершины и зоны сопротивления 82,50–83,00 ожидаем локальный откат к поддержке 80,40.',
    fullText: 'Пара USD/RUB подошла к значимой области предложения на 82,50–83,20 RUB на фоне налогового периода экспортёров и отскока нефти Brent выше $96.\n\nРассматриваю коррекционное снижение в область 80,50–81,00 RUB. Закрепление выше 83,50 отменит сценарий и откроет дорогу к 85,00.',
    symbol: 'FX_IDC:USDRUB',
    symbolShort: 'USDRUB',
    baseLogoid: 'country/US',
    currencyLogoid: 'country/RU',
    direction: 'short',
    category: 'forex',
    author: 'ASHFXPRO',
    editorsPick: false,
    timeframe: '1Д',
    publishedAt: 'Ноя 25',
    likes: 41,
    comments: [],
  },
  {
    id: 'idea-6',
    title: 'Евродоллар EUR/USD: отскок от минимума. Жду отбоя от сопротивления',
    summary: 'Евродоллар, 4 часа. Цена подошла к зоне лимитных продаж и линии нисходящего тренда на фоне сильного DXY.',
    fullText: 'Евродоллар обновил ноябрьский минимум и пытается восстановить часть потерь, однако в районе 1.1010–1.1040 сформировано плотное сопротивление.\n\nПри появлении медвежьего поглощения на H4 рассматриваю короткую позицию с целями 1.0910 и 1.0860.',
    symbol: 'FX:EURUSD',
    symbolShort: 'EURUSD',
    baseLogoid: 'country/EU',
    currencyLogoid: 'country/US',
    direction: 'short',
    category: 'forex',
    author: 'MeshkovAnton',
    editorsPick: false,
    timeframe: '4ч',
    publishedAt: '12 ч. назад',
    likes: 29,
    comments: [],
  },
  {
    id: 'idea-7',
    title: 'NVIDIA (NVDA): охлаждение после ралли ИИ — где искать вход?',
    summary: 'После сильной волатильности и коррекции на 3,9% акции NVIDIA приближаются к зоне скользящей EMA 50. Оцениваем риски и уровни набора.',
    fullText: 'Эйфория по сектору полупроводников немного стихла, что даёт долгожданную техническую разгрузку перекупленности.\n\nИнтересная зона для поэтапного набора длинной позиции — $142–$146 с потенциалом возврата к максимумам в районе $162–$168.',
    symbol: 'NASDAQ:NVDA',
    symbolShort: 'NVDA',
    logoid: 'nvidia',
    direction: 'long',
    category: 'stocks-us',
    author: 'WallStreetPulse',
    authorBadge: 'PRO',
    editorsPick: true,
    timeframe: '1Д',
    publishedAt: '8 ч. назад',
    likes: 96,
    comments: [],
  },
  {
    id: 'idea-8',
    title: 'BNB: пять уровней для покупки на коррекции',
    summary: 'Подробная сетка лимитных зон спроса по BNBUSDT с привязкой к объёмному профилю и трендовой поддержке 2026 года.',
    fullText: 'BNB продолжает выглядеть устойчивее большинства альткоинов. Выделил 5 ключевых уровней ликвидности и дисбалансов для спотового набора на коррекциях с целями обновления годовых максимумов.',
    symbol: 'BINANCE:BNBUSDT',
    symbolShort: 'BNBUSDT',
    baseLogoid: 'crypto/XTVCBNB',
    currencyLogoid: 'crypto/XTVCUSDT',
    direction: 'long',
    category: 'crypto',
    author: 'DELTA_lab',
    authorBadge: 'WIZARD',
    editorsPick: true,
    timeframe: '1Д',
    publishedAt: '7 ч. назад',
    likes: 112,
    comments: [],
  },
];

export const PINE_SCRIPTS: PineScriptItem[] = [
  {
    id: 'pine-1',
    title: 'Volume Profile Anatomies (D / B / P / Double Zone)',
    description: 'Автоматически строит профиль объёма по барам графика, находит POC и Value Area и классифицирует рыночный день по форме профиля.',
    author: 'kingshukghosh71',
    type: 'Индикатор',
    editorsPick: true,
    likes: 974,
    comments: 16,
    studyId: 'VWAP@tv-basicstudies',
    code: `//@version=6
indicator("Volume Profile Anatomies [POC & VA]", overlay=true)
lookback = input.int(100, "Период расчёта баров", minval=20)
vwapVal = ta.vwap(hlc3)
poc = ta.ema(vwapVal, 14)
upperVA = poc + ta.atr(14) * 1.5
lowerVA = poc - ta.atr(14) * 1.5

plot(poc, "POC (Point of Control)", color=color.new(#ff9800, 0), linewidth=2)
p1 = plot(upperVA, "VAH", color=color.new(#2962ff, 40))
p2 = plot(lowerVA, "VAL", color=color.new(#2962ff, 40))
fill(p1, p2, color=color.new(#2962ff, 88), title="Value Area")`,
  },
  {
    id: 'pine-2',
    title: 'Higher Timeframe Trend Frontier (Zeiierman)',
    description: 'Адаптивный индикатор старшего таймфрейма: визуализирует уровни открытия HTF, структуру тренда и ловушки покупателей/продавцов.',
    author: 'Zeiierman',
    type: 'Индикатор',
    editorsPick: true,
    likes: 2410,
    comments: 34,
    studyId: 'MAExp@tv-basicstudies',
    code: `//@version=6
indicator("HTF Trend Frontier", overlay=true)
htf = input.timeframe("D", "Старший таймфрейм")
len = input.int(21, "Период EMA")
htfEma = request.security(syminfo.tickerid, htf, ta.ema(close, len))
trendUp = close > htfEma
plot(htfEma, "HTF Frontier", color=trendUp ? #089981 : #f23645, linewidth=2)
barcolor(trendUp ? color.new(#089981, 80) : color.new(#f23645, 80))`,
  },
  {
    id: 'pine-3',
    title: 'RedK DualTF Volume-Accelerated CCI (VA-CCI)',
    description: 'Современная версия классического осциллятора CCI с ускорением по объёму и мульти-таймфреймовым фильтром импульса.',
    author: 'RedKTrader',
    type: 'Индикатор',
    editorsPick: true,
    likes: 1740,
    comments: 29,
    studyId: 'CCI@tv-basicstudies',
    code: `//@version=6
indicator("RedK Volume-Accelerated CCI", overlay=false)
length = input.int(20, "Период CCI")
src = hlc3
ma = ta.vwma(src, length)
cci = (src - ma) / (0.015 * ta.dev(src, length))
plot(cci, "VA-CCI", color=cci >= 0 ? #089981 : #f23645, style=plot.style_histogram, linewidth=2)
hline(100, "Перекупленность", color=#f23645, linestyle=hline.style_dashed)
hline(-100, "Перепроданность", color=#089981, linestyle=hline.style_dashed)`,
  },
  {
    id: 'pine-4',
    title: 'EMA 9/21 + RSI Momentum Strategy (Backtest Ready)',
    description: 'Готовая алгоритмическая стратегия пересечения быстрой и медленной EMA с фильтром RSI и автоматическим расчётом стоп-лосса по ATR.',
    author: 'QuantLab_RU',
    type: 'Стратегия',
    editorsPick: true,
    likes: 871,
    comments: 21,
    studyId: 'RSI@tv-basicstudies',
    code: `//@version=6
strategy("EMA 9/21 + RSI Momentum", overlay=true, initial_capital=100000, default_qty_type=strategy.percent_of_equity, default_qty_value=15)
fastLen = input.int(9, "Быстрая EMA")
slowLen = input.int(21, "Медленная EMA")
rsiLen  = input.int(14, "Период RSI")

emaFast = ta.ema(close, fastLen)
emaSlow = ta.ema(close, slowLen)
rsiVal  = ta.rsi(close, rsiLen)

longCond  = ta.crossover(emaFast, emaSlow) and rsiVal > 50 and rsiVal < 72
shortCond = ta.crossunder(emaFast, emaSlow) and rsiVal < 50 and rsiVal > 28

if (longCond)
    strategy.entry("Long", strategy.long)
if (shortCond)
    strategy.entry("Short", strategy.short)

plot(emaFast, "EMA 9", color=#2962ff, linewidth=2)
plot(emaSlow, "EMA 21", color=#ff9800, linewidth=2)`,
  },
  {
    id: 'pine-5',
    title: 'Confluence Profile — Фибоначчи + Ордер-блоки + FVG',
    description: 'Находит зоны скопления независимых технических факторов: уровней Фибоначчи, имбалансов Fair Value Gaps и объёмных узлов.',
    author: 'Uncle_the_shooter',
    type: 'Индикатор',
    editorsPick: false,
    likes: 642,
    comments: 14,
    studyId: 'BB@tv-basicstudies',
    code: `//@version=6
indicator("Confluence Profile [FVG + OB]", overlay=true)
bullFVG = low > high[2]
bearFVG = high < low[2]
bgcolor(bullFVG ? color.new(#089981, 88) : bearFVG ? color.new(#f23645, 88) : na)
plot(ta.sma(close, 50), "Trend Filter 50", color=#2962ff)`,
  },
];
