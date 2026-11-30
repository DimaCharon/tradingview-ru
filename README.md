# TradingView RU Replica + Pine Script® v5/v6 Studio

Полнофункциональная русскоязычная копия интерфейса **ru.tradingview.com** с живыми котировками, официальными виджетами TradingView и встроенной средой разработки и оптимизации индикаторов **Pine Studio (Pine Script® v5/v6)**, код из которой напрямую переносится в официальный TradingView.

## Основные возможности

- **Суперграфики (`/chart`) в двух режимах:**
  - **Pine Studio** — движок TradingView `lightweight-charts` v5 с поддержкой подграфиков, реальными историческими свечами OHLCV и живым выполнением пользовательского кода Pine Script® v5/v6.
  - **Виджет TV** — официальный `embed-widget-advanced-chart.js` с мультиграфиками (1 / 2 / 4 окна).
- **Реальные исторические OHLCV-свечи (`/api/candles`):**
  - Криптовалюты (`BINANCE:*`) — Binance Vision API.
  - Российский рынок (`RUS:*` / МосБиржа) — MOEX ISS API (`SBER`, `GAZP`, `LKOH`, `IMOEX` и др.).
  - Акции США, мировые индексы, сырьё и Форекс (`NASDAQ:*`, `NYSE:*`, `SP:SPX`, `TVC:GOLD`, `FX_IDC:USDRUB`, `FX:EURUSD`).
- **Редактор Pine Script® v5/v6 + Валидатор TradingView:**
  - Поддержка `//@version=5|6`, `indicator()`, `strategy()`, `input.*`, `var`, `if/else`, `for`, пользовательских функций, распаковки кортежей, `ta.*` (SMA, EMA, RMA, WMA, VWMA, HMA, VWAP, RSI, MACD, BB, KC, ATR, Supertrend, Stoch, CCI, MFI, OBV, DMI/ADX, SAR, LinReg, Pivot High/Low, Crossover/Crossunder и др.), `plot()`, `hline()`, `fill()`, `plotshape()`, `bgcolor()`, `barcolor()`.
  - Автогенерация панели параметров (`Inputs`) с ползунками и записью подобранных значений обратно в код Pine.
  - Авто-конвертация синтаксиса v4 → v6 и копирование кода в 1 клик для TradingView.
- **Тестер стратегий и Оптимизатор параметров (Grid Search):**
  - Реальный бэктест по свечам с учётом комиссии, Stop Loss / Take Profit, кривой капитала, просадкой, Profit Factor, Win Rate, Sharpe Ratio и списком всех сделок.
  - Автоматический перебор 1–2 числовых параметров стратегии.
- **Симулятор рынка (Bar Replay)** — пошаговое тестирование индикатора свеча за свечой.
- **Полный набор разделов `ru.tradingview.com`:** Главная, Обзор рынков, Страница инструмента, Скринер, Тепловые карты, Календари, Идеи сообщества, Скрипты Pine, Брокеры, Тарифы, Paper Trading ($100,000), Списки котировок, Оповещения и поиск `Ctrl+K`.

## Быстрый старт

```bash
npm install
npm run build
npm start
```

Приложение запустится на `http://localhost:3000`.

### Режим разработки (Vite HMR + API прокси)

```bash
# Терминал 1: бэкенд API
node server/index.js

# Терминал 2: фронтенд Vite
npm run dev
```

## AI Pine Script® Testing & Optimization API v2 (Arena.ai / ChatGPT / Claude)

Сервер включает полный REST API для автономного тестирования, автоисправления, мультирыночного батч-теста и оптимизации индикаторов/стратегий Pine Script® v5/v6 на реальных живых свечах (до 3000 баров):

- `GET /api/v1/ai/guide` — краткий гайд для ИИ-агентов (публичный)
- `GET /api/v1/ai/openapi.json` — OpenAPI 3.1 схема для ChatGPT Custom Actions / Arena.ai / MCP
- `GET /api/v1/ai/status` — проверка API-ключа и готовности движка
- `POST /api/v1/ai/indicators/verify` — валидация Pine v5/v6, `autoFix`, бэктест стратегии и расчёт экспирационного винрейта BUY/SELL сигналов (`expiryBars: [1, 3, 5]`)
- `POST /api/v1/ai/indicators/batch-test` — тест одного скрипта сразу на до 12 парах/таймфреймах
- `POST /api/v1/ai/indicators/optimize` — перебор сетки параметров (`paramGrid`, до 40 комбинаций)
- `GET /api/v1/ai/candles?symbol=FX:EURGBP&interval=5&bars=1500` — загрузка реальных свечей OHLCV

### 1-Click Cloud Deploy (Render.com / Hugging Face Spaces / Docker)

В корне уже готовы `render.yaml` и `Dockerfile`. При деплое задайте переменную окружения:

```env
AI_API_KEYS=tvru_ai_live_ВАШ_КЛЮЧ_ИЗ_АДМИНКИ
```

Затем укажите выданный HTTPS URL в **Личный кабинет → API для ИИ** и нажмите **«Скопировать промпт для Arena.ai / ChatGPT»**.

### Headless CLI (прямой запуск из репозитория для Arena.ai Agent Mode)

```bash
node scripts/ai-verify.mjs --file ./indicator.pine --symbol FX:EURGBP --interval 5 --bars 1500 --expiry 1,3,5
node scripts/ai-verify.mjs --file ./indicator.pine --batch FX:EURGBP:5,FX:USDJPY:5,BINANCE:BTCUSDT:15 --bars 1000
node scripts/ai-verify.mjs --file ./strategy.pine --symbol BINANCE:BTCUSDT --interval 60 --optimize '{"fastLen":[7,9,12],"slowLen":[21,26,34]}'
```

