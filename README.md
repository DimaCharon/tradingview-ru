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
