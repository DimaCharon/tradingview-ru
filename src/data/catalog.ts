import { WatchlistGroup } from '../types/market';

export interface SymbolMeta {
  fullSymbol: string;
  symbol: string;
  nameRu: string;
  exchange: string;
  category: 'indices' | 'stocks-ru' | 'stocks-us' | 'crypto' | 'forex' | 'futures' | 'bonds';
  logoid?: string;
  baseLogoid?: string;
  currencyLogoid?: string;
  currency?: string;
  fallbackPrice: number;
  fallbackChange: number;
}

export const CATALOG_SYMBOLS: SymbolMeta[] = [
  // Основные индексы
  { fullSymbol: 'RUS:IRUS', symbol: 'IRUS', nameRu: 'Индекс МосБиржи', exchange: 'RUS', category: 'indices', logoid: 'country/RU', currency: 'RUB', fallbackPrice: 2332.27, fallbackChange: -1.04 },
  { fullSymbol: 'RUS:RTSI', symbol: 'RTSI', nameRu: 'Индекс РТС', exchange: 'RUS', category: 'indices', logoid: 'country/RU', currency: 'USD', fallbackPrice: 894.61, fallbackChange: -0.82 },
  { fullSymbol: 'SP:SPX', symbol: 'SPX', nameRu: 'S&P 500', exchange: 'SP', category: 'indices', logoid: 'indices/s-and-p-500', currency: 'USD', fallbackPrice: 7182.78, fallbackChange: -0.25 },
  { fullSymbol: 'NASDAQ:NDX', symbol: 'NDX', nameRu: 'Nasdaq 100', exchange: 'NASDAQ', category: 'indices', logoid: 'indices/nasdaq-100', currency: 'USD', fallbackPrice: 26046.90, fallbackChange: -0.64 },
  { fullSymbol: 'TVC:NI225', symbol: 'NI225', nameRu: 'Japan 225', exchange: 'TVC', category: 'indices', logoid: 'indices/nikkei-225', currency: 'JPY', fallbackPrice: 57498.94, fallbackChange: 0.86 },
  { fullSymbol: 'FTSE:UKX', symbol: 'UKX', nameRu: 'FTSE 100', exchange: 'FTSE', category: 'indices', logoid: 'indices/ftse-100-index', currency: 'GBP', fallbackPrice: 10632.48, fallbackChange: 1.97 },
  { fullSymbol: 'TVC:DXY', symbol: 'DXY', nameRu: 'Индекс доллара США', exchange: 'TVC', category: 'indices', logoid: 'indices/u-s-dollar-index', currency: 'USD', fallbackPrice: 105.84, fallbackChange: 0.14 },

  // Акции России (МосБиржа)
  { fullSymbol: 'RUS:SBER', symbol: 'SBER', nameRu: 'Сбербанк России ПАО', exchange: 'RUS', category: 'stocks-ru', logoid: 'sberbank', currency: 'RUB', fallbackPrice: 285.60, fallbackChange: -0.63 },
  { fullSymbol: 'RUS:GAZP', symbol: 'GAZP', nameRu: 'Газпром ПАО', exchange: 'RUS', category: 'stocks-ru', logoid: 'gazprom', currency: 'RUB', fallbackPrice: 101.25, fallbackChange: -1.85 },
  { fullSymbol: 'RUS:LKOH', symbol: 'LKOH', nameRu: 'НК ЛУКОЙЛ ПАО', exchange: 'RUS', category: 'stocks-ru', logoid: 'lukoil', currency: 'RUB', fallbackPrice: 5880.0, fallbackChange: -0.94 },
  { fullSymbol: 'RUS:YDEX', symbol: 'YDEX', nameRu: 'МКПАО Яндекс', exchange: 'RUS', category: 'stocks-ru', logoid: 'yandex', currency: 'RUB', fallbackPrice: 3243.0, fallbackChange: -0.80 },
  { fullSymbol: 'RUS:T', symbol: 'T', nameRu: 'Т-Технологии МКПАО', exchange: 'RUS', category: 'stocks-ru', logoid: 'tcs-group-holding', currency: 'RUB', fallbackPrice: 280.12, fallbackChange: -0.10 },
  { fullSymbol: 'RUS:VTBR', symbol: 'VTBR', nameRu: 'Банк ВТБ ПАО', exchange: 'RUS', category: 'stocks-ru', logoid: 'vtbr', currency: 'RUB', fallbackPrice: 57.40, fallbackChange: 0.06 },
  { fullSymbol: 'RUS:ROSN', symbol: 'ROSN', nameRu: 'НК Роснефть ПАО', exchange: 'RUS', category: 'stocks-ru', logoid: 'rosneft', currency: 'RUB', fallbackPrice: 462.50, fallbackChange: -0.45 },
  { fullSymbol: 'RUS:NVTK', symbol: 'NVTK', nameRu: 'НОВАТЭК ПАО', exchange: 'RUS', category: 'stocks-ru', logoid: 'novatek', currency: 'RUB', fallbackPrice: 912.40, fallbackChange: 0.38 },
  { fullSymbol: 'RUS:GMKN', symbol: 'GMKN', nameRu: 'ГМК Норникель ПАО', exchange: 'RUS', category: 'stocks-ru', logoid: 'norilsk', currency: 'RUB', fallbackPrice: 108.90, fallbackChange: 1.12 },
  { fullSymbol: 'RUS:SIBN', symbol: 'SIBN', nameRu: 'Газпром нефть ПАО', exchange: 'RUS', category: 'stocks-ru', logoid: 'gazprom', currency: 'RUB', fallbackPrice: 618.20, fallbackChange: -0.32 },
  { fullSymbol: 'RUS:POSI', symbol: 'POSI', nameRu: 'Группа Позитив', exchange: 'RUS', category: 'stocks-ru', logoid: 'positive-gp', currency: 'RUB', fallbackPrice: 1945.0, fallbackChange: 1.48 },
  { fullSymbol: 'RUS:SMLT', symbol: 'SMLT', nameRu: 'ГК Самолет', exchange: 'RUS', category: 'stocks-ru', logoid: 'samolet-group', currency: 'RUB', fallbackPrice: 286.90, fallbackChange: 3.72 },
  { fullSymbol: 'RUS:PLZL', symbol: 'PLZL', nameRu: 'Полюс ПАО', exchange: 'RUS', category: 'stocks-ru', logoid: 'polyus', currency: 'RUB', fallbackPrice: 14820.0, fallbackChange: 1.65 },
  { fullSymbol: 'RUS:RTKM', symbol: 'RTKM', nameRu: 'Ростелеком ПАО', exchange: 'RUS', category: 'stocks-ru', logoid: 'rostelecom', currency: 'RUB', fallbackPrice: 64.15, fallbackChange: -0.22 },
  { fullSymbol: 'RUS:CHMF', symbol: 'CHMF', nameRu: 'Северсталь ПАО', exchange: 'RUS', category: 'stocks-ru', logoid: 'severstal', currency: 'RUB', fallbackPrice: 1124.0, fallbackChange: -0.54 },

  // Акции США
  { fullSymbol: 'NASDAQ:NVDA', symbol: 'NVDA', nameRu: 'NVIDIA Corporation', exchange: 'NASDAQ', category: 'stocks-us', logoid: 'nvidia', currency: 'USD', fallbackPrice: 149.30, fallbackChange: -3.91 },
  { fullSymbol: 'NASDAQ:AAPL', symbol: 'AAPL', nameRu: 'Apple Inc.', exchange: 'NASDAQ', category: 'stocks-us', logoid: 'apple', currency: 'USD', fallbackPrice: 355.58, fallbackChange: 0.43 },
  { fullSymbol: 'NASDAQ:MSFT', symbol: 'MSFT', nameRu: 'Microsoft Corp.', exchange: 'NASDAQ', category: 'stocks-us', logoid: 'microsoft', currency: 'USD', fallbackPrice: 448.20, fallbackChange: 0.58 },
  { fullSymbol: 'NASDAQ:TSLA', symbol: 'TSLA', nameRu: 'Tesla, Inc.', exchange: 'NASDAQ', category: 'stocks-us', logoid: 'tesla', currency: 'USD', fallbackPrice: 342.15, fallbackChange: 2.18 },
  { fullSymbol: 'NASDAQ:AMZN', symbol: 'AMZN', nameRu: 'Amazon.com, Inc.', exchange: 'NASDAQ', category: 'stocks-us', logoid: 'amazon', currency: 'USD', fallbackPrice: 218.70, fallbackChange: 0.91 },
  { fullSymbol: 'NASDAQ:META', symbol: 'META', nameRu: 'Meta Platforms, Inc.', exchange: 'NASDAQ', category: 'stocks-us', logoid: 'meta-platforms', currency: 'USD', fallbackPrice: 612.40, fallbackChange: -0.44 },
  { fullSymbol: 'NASDAQ:GOOGL', symbol: 'GOOGL', nameRu: 'Alphabet Inc.', exchange: 'NASDAQ', category: 'stocks-us', logoid: 'alphabet', currency: 'USD', fallbackPrice: 194.15, fallbackChange: 0.27 },
  { fullSymbol: 'NASDAQ:AMD', symbol: 'AMD', nameRu: 'Advanced Micro Devices', exchange: 'NASDAQ', category: 'stocks-us', logoid: 'amd', currency: 'USD', fallbackPrice: 162.80, fallbackChange: -1.42 },

  // Криптовалюты
  { fullSymbol: 'BINANCE:BTCUSDT', symbol: 'BTCUSDT', nameRu: 'Биткоин / USDT', exchange: 'BINANCE', category: 'crypto', baseLogoid: 'crypto/XTVCBTC', currencyLogoid: 'crypto/XTVCUSDT', currency: 'USDT', fallbackPrice: 60590.43, fallbackChange: 0.22 },
  { fullSymbol: 'BINANCE:ETHUSDT', symbol: 'ETHUSDT', nameRu: 'Эфириум / USDT', exchange: 'BINANCE', category: 'crypto', baseLogoid: 'crypto/XTVCETH', currencyLogoid: 'crypto/XTVCUSDT', currency: 'USDT', fallbackPrice: 1689.87, fallbackChange: -0.18 },
  { fullSymbol: 'BINANCE:SOLUSDT', symbol: 'SOLUSDT', nameRu: 'Solana / USDT', exchange: 'BINANCE', category: 'crypto', baseLogoid: 'crypto/XTVCSOL', currencyLogoid: 'crypto/XTVCUSDT', currency: 'USDT', fallbackPrice: 148.62, fallbackChange: 2.84 },
  { fullSymbol: 'BINANCE:TONUSDT', symbol: 'TONUSDT', nameRu: 'Toncoin / USDT', exchange: 'BINANCE', category: 'crypto', baseLogoid: 'crypto/XTVCTON', currencyLogoid: 'crypto/XTVCUSDT', currency: 'USDT', fallbackPrice: 4.82, fallbackChange: 1.45 },
  { fullSymbol: 'BINANCE:BNBUSDT', symbol: 'BNBUSDT', nameRu: 'BNB / USDT', exchange: 'BINANCE', category: 'crypto', baseLogoid: 'crypto/XTVCBNB', currencyLogoid: 'crypto/XTVCUSDT', currency: 'USDT', fallbackPrice: 584.10, fallbackChange: 0.74 },
  { fullSymbol: 'BINANCE:XRPUSDT', symbol: 'XRPUSDT', nameRu: 'XRP / USDT', exchange: 'BINANCE', category: 'crypto', baseLogoid: 'crypto/XTVCXRP', currencyLogoid: 'crypto/XTVCUSDT', currency: 'USDT', fallbackPrice: 1.94, fallbackChange: -0.62 },
  { fullSymbol: 'CRYPTOCAP:TOTAL', symbol: 'TOTAL', nameRu: 'Весь крипторынок', exchange: 'CRYPTOCAP', category: 'crypto', logoid: 'crypto-total-market-cap', currency: 'USD', fallbackPrice: 2060000000000, fallbackChange: -1.42 },

  // Форекс
  { fullSymbol: 'FX_IDC:USDRUB', symbol: 'USDRUB', nameRu: 'Доллар США / Рубль', exchange: 'FX_IDC', category: 'forex', baseLogoid: 'country/US', currencyLogoid: 'country/RU', currency: 'RUB', fallbackPrice: 82.135, fallbackChange: -0.46 },
  { fullSymbol: 'FX_IDC:EURRUB', symbol: 'EURRUB', nameRu: 'Евро / Рубль', exchange: 'FX_IDC', category: 'forex', baseLogoid: 'country/EU', currencyLogoid: 'country/RU', currency: 'RUB', fallbackPrice: 90.12, fallbackChange: -0.34 },
  { fullSymbol: 'FX_IDC:CNYRUB', symbol: 'CNYRUB', nameRu: 'Юань / Рубль', exchange: 'FX_IDC', category: 'forex', baseLogoid: 'country/CN', currencyLogoid: 'country/RU', currency: 'RUB', fallbackPrice: 11.42, fallbackChange: -0.18 },
  { fullSymbol: 'FX:EURUSD', symbol: 'EURUSD', nameRu: 'Евро / Доллар США', exchange: 'FX', category: 'forex', baseLogoid: 'country/EU', currencyLogoid: 'country/US', currency: 'USD', fallbackPrice: 1.09725, fallbackChange: -0.02 },
  { fullSymbol: 'FX:GBPUSD', symbol: 'GBPUSD', nameRu: 'Фунт / Доллар США', exchange: 'FX', category: 'forex', baseLogoid: 'country/GB', currencyLogoid: 'country/US', currency: 'USD', fallbackPrice: 1.2894, fallbackChange: 0.19 },
  { fullSymbol: 'FX:USDJPY', symbol: 'USDJPY', nameRu: 'Доллар США / Иена', exchange: 'FX', category: 'forex', baseLogoid: 'country/US', currencyLogoid: 'country/JP', currency: 'JPY', fallbackPrice: 158.88, fallbackChange: 0.31 },
  { fullSymbol: 'FX:USDCHF', symbol: 'USDCHF', nameRu: 'Доллар США / Швейцарский франк', exchange: 'FX', category: 'forex', baseLogoid: 'country/US', currencyLogoid: 'country/CH', currency: 'CHF', fallbackPrice: 0.8224, fallbackChange: -0.14 },
  { fullSymbol: 'FX:AUDUSD', symbol: 'AUDUSD', nameRu: 'Австралийский доллар / Доллар США', exchange: 'FX', category: 'forex', baseLogoid: 'country/AU', currencyLogoid: 'country/US', currency: 'USD', fallbackPrice: 0.6646, fallbackChange: 0.22 },
  { fullSymbol: 'FX:USDCAD', symbol: 'USDCAD', nameRu: 'Доллар США / Канадский доллар', exchange: 'FX', category: 'forex', baseLogoid: 'country/US', currencyLogoid: 'country/CA', currency: 'CAD', fallbackPrice: 1.3981, fallbackChange: 0.08 },
  { fullSymbol: 'FX:NZDUSD', symbol: 'NZDUSD', nameRu: 'Новозеландский доллар / Доллар США', exchange: 'FX', category: 'forex', baseLogoid: 'country/NZ', currencyLogoid: 'country/US', currency: 'USD', fallbackPrice: 0.5945, fallbackChange: 0.12 },
  { fullSymbol: 'FX:EURJPY', symbol: 'EURJPY', nameRu: 'Евро / Японская иена', exchange: 'FX', category: 'forex', baseLogoid: 'country/EU', currencyLogoid: 'country/JP', currency: 'JPY', fallbackPrice: 174.57, fallbackChange: 0.18 },
  { fullSymbol: 'FX:GBPJPY', symbol: 'GBPJPY', nameRu: 'Британский фунт / Японская иена', exchange: 'FX', category: 'forex', baseLogoid: 'country/GB', currencyLogoid: 'country/JP', currency: 'JPY', fallbackPrice: 204.85, fallbackChange: 0.44 },
  { fullSymbol: 'FX:EURGBP', symbol: 'EURGBP', nameRu: 'Евро / Британский фунт', exchange: 'FX', category: 'forex', baseLogoid: 'country/EU', currencyLogoid: 'country/GB', currency: 'GBP', fallbackPrice: 0.8349, fallbackChange: -0.05 },
  { fullSymbol: 'FX:AUDJPY', symbol: 'AUDJPY', nameRu: 'Австралийский доллар / Иена', exchange: 'FX', category: 'forex', baseLogoid: 'country/AU', currencyLogoid: 'country/JP', currency: 'JPY', fallbackPrice: 105.59, fallbackChange: 0.36 },
  { fullSymbol: 'FX:CADJPY', symbol: 'CADJPY', nameRu: 'Канадский доллар / Иена', exchange: 'FX', category: 'forex', baseLogoid: 'country/CA', currencyLogoid: 'country/JP', currency: 'JPY', fallbackPrice: 113.64, fallbackChange: 0.19 },
  { fullSymbol: 'FX:CHFJPY', symbol: 'CHFJPY', nameRu: 'Швейцарский франк / Иена', exchange: 'FX', category: 'forex', baseLogoid: 'country/CH', currencyLogoid: 'country/JP', currency: 'JPY', fallbackPrice: 193.19, fallbackChange: 0.25 },
  { fullSymbol: 'FX:EURCHF', symbol: 'EURCHF', nameRu: 'Евро / Швейцарский франк', exchange: 'FX', category: 'forex', baseLogoid: 'country/EU', currencyLogoid: 'country/CH', currency: 'CHF', fallbackPrice: 0.9194, fallbackChange: -0.07 },
  { fullSymbol: 'FX:EURAUD', symbol: 'EURAUD', nameRu: 'Евро / Австралийский доллар', exchange: 'FX', category: 'forex', baseLogoid: 'country/EU', currencyLogoid: 'country/AU', currency: 'AUD', fallbackPrice: 1.6510, fallbackChange: -0.15 },
  { fullSymbol: 'FX:EURCAD', symbol: 'EURCAD', nameRu: 'Евро / Канадский доллар', exchange: 'FX', category: 'forex', baseLogoid: 'country/EU', currencyLogoid: 'country/CA', currency: 'CAD', fallbackPrice: 1.5630, fallbackChange: 0.04 },
  { fullSymbol: 'FX:GBPCHF', symbol: 'GBPCHF', nameRu: 'Фунт / Швейцарский франк', exchange: 'FX', category: 'forex', baseLogoid: 'country/GB', currencyLogoid: 'country/CH', currency: 'CHF', fallbackPrice: 1.1014, fallbackChange: 0.09 },
  { fullSymbol: 'FX:GBPAUD', symbol: 'GBPAUD', nameRu: 'Фунт / Австралийский доллар', exchange: 'FX', category: 'forex', baseLogoid: 'country/GB', currencyLogoid: 'country/AU', currency: 'AUD', fallbackPrice: 1.9401, fallbackChange: 0.02 },
  { fullSymbol: 'FX:GBPCAD', symbol: 'GBPCAD', nameRu: 'Фунт / Канадский доллар', exchange: 'FX', category: 'forex', baseLogoid: 'country/GB', currencyLogoid: 'country/CA', currency: 'CAD', fallbackPrice: 1.8722, fallbackChange: 0.14 },
  { fullSymbol: 'FX:AUDCAD', symbol: 'AUDCAD', nameRu: 'Австралийский доллар / Канадский доллар', exchange: 'FX', category: 'forex', baseLogoid: 'country/AU', currencyLogoid: 'country/CA', currency: 'CAD', fallbackPrice: 0.9291, fallbackChange: 0.11 },
  { fullSymbol: 'FX:USDTRY', symbol: 'USDTRY', nameRu: 'Доллар США / Турецкая лира', exchange: 'FX', category: 'forex', baseLogoid: 'country/US', currencyLogoid: 'country/TR', currency: 'TRY', fallbackPrice: 36.42, fallbackChange: 0.15 },
  { fullSymbol: 'FX:USDCNY', symbol: 'USDCNY', nameRu: 'Доллар США / Китайский юань', exchange: 'FX', category: 'forex', baseLogoid: 'country/US', currencyLogoid: 'country/CN', currency: 'CNY', fallbackPrice: 7.24, fallbackChange: 0.03 },
  { fullSymbol: 'FX_IDC:USDKZT', symbol: 'USDKZT', nameRu: 'Доллар США / Казахстанский тенге', exchange: 'FX_IDC', category: 'forex', baseLogoid: 'country/US', currencyLogoid: 'country/KZ', currency: 'KZT', fallbackPrice: 512.40, fallbackChange: 0.12 },

  // Фьючерсы и сырьё
  { fullSymbol: 'OANDA:XAUUSD', symbol: 'XAUUSD', nameRu: 'Золото спот (XAU/USD)', exchange: 'OANDA', category: 'futures', logoid: 'metal/gold', currency: 'USD', fallbackPrice: 3652.00, fallbackChange: 0.42 },
  { fullSymbol: 'OANDA:XAGUSD', symbol: 'XAGUSD', nameRu: 'Серебро спот (XAG/USD)', exchange: 'OANDA', category: 'futures', logoid: 'metal/silver', currency: 'USD', fallbackPrice: 41.96, fallbackChange: 2.15 },
  { fullSymbol: 'TVC:GOLD', symbol: 'GOLD', nameRu: 'Золото (XAU/USD)', exchange: 'TVC', category: 'futures', logoid: 'metal/gold', currency: 'USD', fallbackPrice: 3652.00, fallbackChange: -0.36 },
  { fullSymbol: 'TVC:SILVER', symbol: 'SILVER', nameRu: 'Серебро (XAG/USD)', exchange: 'TVC', category: 'futures', logoid: 'metal/silver', currency: 'USD', fallbackPrice: 41.96, fallbackChange: 2.15 },
  { fullSymbol: 'TVC:UKOIL', symbol: 'UKOIL', nameRu: 'Нефть марки Brent', exchange: 'TVC', category: 'futures', logoid: 'crude-oil', currency: 'USD', fallbackPrice: 96.44, fallbackChange: 3.10 },
  { fullSymbol: 'NYMEX:CL1!', symbol: 'CL1!', nameRu: 'Лёгкая нефть WTI', exchange: 'NYMEX', category: 'futures', logoid: 'crude-oil', currency: 'USD', fallbackPrice: 85.07, fallbackChange: 1.66 },
  { fullSymbol: 'NYMEX:NG1!', symbol: 'NG1!', nameRu: 'Природный газ', exchange: 'NYMEX', category: 'futures', logoid: 'natural-gas', currency: 'USD', fallbackPrice: 3.637, fallbackChange: -0.68 },
  { fullSymbol: 'COMEX:HG1!', symbol: 'HG1!', nameRu: 'Медь (Фьючерс)', exchange: 'COMEX', category: 'futures', logoid: 'metal/copper', currency: 'USD', fallbackPrice: 5.42, fallbackChange: 1.24 },

  // Доп. популярные акции США и ETF
  { fullSymbol: 'NASDAQ:AMD', symbol: 'AMD', nameRu: 'Advanced Micro Devices', exchange: 'NASDAQ', category: 'stocks-us', logoid: 'advanced-micro-devices', currency: 'USD', fallbackPrice: 162.4, fallbackChange: 1.85 },
  { fullSymbol: 'NASDAQ:NFLX', symbol: 'NFLX', nameRu: 'Netflix, Inc.', exchange: 'NASDAQ', category: 'stocks-us', logoid: 'netflix', currency: 'USD', fallbackPrice: 912.5, fallbackChange: 0.74 },
  { fullSymbol: 'NASDAQ:PLTR', symbol: 'PLTR', nameRu: 'Palantir Technologies', exchange: 'NASDAQ', category: 'stocks-us', logoid: 'palantir', currency: 'USD', fallbackPrice: 78.9, fallbackChange: 3.42 },
  { fullSymbol: 'NASDAQ:COIN', symbol: 'COIN', nameRu: 'Coinbase Global', exchange: 'NASDAQ', category: 'stocks-us', logoid: 'coinbase', currency: 'USD', fallbackPrice: 274.2, fallbackChange: 2.18 },
  { fullSymbol: 'NASDAQ:MSTR', symbol: 'MSTR', nameRu: 'Strategy (MicroStrategy)', exchange: 'NASDAQ', category: 'stocks-us', logoid: 'microstrategy', currency: 'USD', fallbackPrice: 345.0, fallbackChange: 4.12 },
  { fullSymbol: 'AMEX:SPY', symbol: 'SPY', nameRu: 'SPDR S&P 500 ETF Trust', exchange: 'AMEX', category: 'indices', logoid: 'spdr-sandp500-etf-tr', currency: 'USD', fallbackPrice: 604.2, fallbackChange: 0.48 },
  { fullSymbol: 'NASDAQ:QQQ', symbol: 'QQQ', nameRu: 'Invesco QQQ (Nasdaq 100)', exchange: 'NASDAQ', category: 'indices', logoid: 'invesco', currency: 'USD', fallbackPrice: 521.8, fallbackChange: 0.65 },

  // Доп. популярные криптопары
  { fullSymbol: 'BINANCE:DOGEUSDT', symbol: 'DOGEUSDT', nameRu: 'Dogecoin / TetherUS', exchange: 'BINANCE', category: 'crypto', baseLogoid: 'crypto/XTVCDOGE', currencyLogoid: 'crypto/XTVCUSDT', currency: 'USDT', fallbackPrice: 0.245, fallbackChange: 2.8 },
  { fullSymbol: 'BINANCE:ADAUSDT', symbol: 'ADAUSDT', nameRu: 'Cardano / TetherUS', exchange: 'BINANCE', category: 'crypto', baseLogoid: 'crypto/XTVCADA', currencyLogoid: 'crypto/XTVCUSDT', currency: 'USDT', fallbackPrice: 0.782, fallbackChange: 1.5 },
  { fullSymbol: 'BINANCE:AVAXUSDT', symbol: 'AVAXUSDT', nameRu: 'Avalanche / TetherUS', exchange: 'BINANCE', category: 'crypto', baseLogoid: 'crypto/XTVCAVAX', currencyLogoid: 'crypto/XTVCUSDT', currency: 'USDT', fallbackPrice: 31.4, fallbackChange: 2.1 },
  { fullSymbol: 'BINANCE:LINKUSDT', symbol: 'LINKUSDT', nameRu: 'Chainlink / TetherUS', exchange: 'BINANCE', category: 'crypto', baseLogoid: 'crypto/XTVCLINK', currencyLogoid: 'crypto/XTVCUSDT', currency: 'USDT', fallbackPrice: 19.6, fallbackChange: 3.0 },
  { fullSymbol: 'BINANCE:SUIUSDT', symbol: 'SUIUSDT', nameRu: 'Sui / TetherUS', exchange: 'BINANCE', category: 'crypto', baseLogoid: 'crypto/XTVCSUI', currencyLogoid: 'crypto/XTVCUSDT', currency: 'USDT', fallbackPrice: 3.12, fallbackChange: 4.5 },
  { fullSymbol: 'BINANCE:PEPEUSDT', symbol: 'PEPEUSDT', nameRu: 'Pepe / TetherUS', exchange: 'BINANCE', category: 'crypto', baseLogoid: 'crypto/XTVCPEPE', currencyLogoid: 'crypto/XTVCUSDT', currency: 'USDT', fallbackPrice: 0.0000142, fallbackChange: 5.2 },
  { fullSymbol: 'BINANCE:LTCUSDT', symbol: 'LTCUSDT', nameRu: 'Litecoin / TetherUS', exchange: 'BINANCE', category: 'crypto', baseLogoid: 'crypto/XTVCLTC', currencyLogoid: 'crypto/XTVCUSDT', currency: 'USDT', fallbackPrice: 108.4, fallbackChange: 0.9 },
  { fullSymbol: 'BINANCE:TRXUSDT', symbol: 'TRXUSDT', nameRu: 'TRON / TetherUS', exchange: 'BINANCE', category: 'crypto', baseLogoid: 'crypto/XTVCTRX', currencyLogoid: 'crypto/XTVCUSDT', currency: 'USDT', fallbackPrice: 0.241, fallbackChange: 0.7 },

  // Доп. популярные акции МосБиржи (MOEX)
  { fullSymbol: 'RUS:OZON', symbol: 'OZON', nameRu: 'Ozon Holdings', exchange: 'RUS', category: 'stocks-ru', logoid: 'ozon', currency: 'RUB', fallbackPrice: 3680.0, fallbackChange: 1.45 },
  { fullSymbol: 'RUS:VKCO', symbol: 'VKCO', nameRu: 'МКПАО «ВК»', exchange: 'RUS', category: 'stocks-ru', logoid: 'vk', currency: 'RUB', fallbackPrice: 342.5, fallbackChange: 0.88 },
  { fullSymbol: 'RUS:MOEX', symbol: 'MOEX', nameRu: 'Московская биржа', exchange: 'RUS', category: 'stocks-ru', logoid: 'moex', currency: 'RUB', fallbackPrice: 214.2, fallbackChange: 0.62 },
  { fullSymbol: 'RUS:MTSS', symbol: 'MTSS', nameRu: 'МТС', exchange: 'RUS', category: 'stocks-ru', logoid: 'mts', currency: 'RUB', fallbackPrice: 224.8, fallbackChange: 0.41 },
  { fullSymbol: 'RUS:MGNT', symbol: 'MGNT', nameRu: 'Магнит', exchange: 'RUS', category: 'stocks-ru', logoid: 'magnit', currency: 'RUB', fallbackPrice: 4820.0, fallbackChange: -0.35 },
  { fullSymbol: 'RUS:TATN', symbol: 'TATN', nameRu: 'Татнефть', exchange: 'RUS', category: 'stocks-ru', logoid: 'tatneft', currency: 'RUB', fallbackPrice: 694.5, fallbackChange: 0.92 },
  { fullSymbol: 'RUS:CHMF', symbol: 'CHMF', nameRu: 'Северсталь', exchange: 'RUS', category: 'stocks-ru', logoid: 'severstal', currency: 'RUB', fallbackPrice: 1298.0, fallbackChange: 0.54 },
  { fullSymbol: 'RUS:ALRS', symbol: 'ALRS', nameRu: 'АЛРОСА', exchange: 'RUS', category: 'stocks-ru', logoid: 'alrosa', currency: 'RUB', fallbackPrice: 58.9, fallbackChange: -0.22 },
  { fullSymbol: 'RUS:AFLT', symbol: 'AFLT', nameRu: 'Аэрофлот', exchange: 'RUS', category: 'stocks-ru', logoid: 'aeroflot', currency: 'RUB', fallbackPrice: 64.2, fallbackChange: 1.15 },
];

export const SYMBOL_LOOKUP: Record<string, SymbolMeta> = Object.fromEntries(
  CATALOG_SYMBOLS.map((s) => [s.fullSymbol, s])
);

export const DEFAULT_WATCHLISTS: WatchlistGroup[] = [
  {
    id: 'main',
    name: 'Мой список котировок',
    symbols: [
      { fullSymbol: 'RUS:IRUS', flag: 'blue' },
      { fullSymbol: 'RUS:SBER', flag: 'green' },
      { fullSymbol: 'RUS:GAZP', flag: 'none' },
      { fullSymbol: 'RUS:LKOH', flag: 'none' },
      { fullSymbol: 'RUS:YDEX', flag: 'blue' },
      { fullSymbol: 'RUS:T', flag: 'none' },
      { fullSymbol: 'FX_IDC:USDRUB', flag: 'orange' },
      { fullSymbol: 'BINANCE:BTCUSDT', flag: 'orange' },
      { fullSymbol: 'BINANCE:ETHUSDT', flag: 'none' },
      { fullSymbol: 'TVC:GOLD', flag: 'orange' },
      { fullSymbol: 'TVC:UKOIL', flag: 'none' },
      { fullSymbol: 'SP:SPX', flag: 'blue' },
      { fullSymbol: 'NASDAQ:NVDA', flag: 'red' },
      { fullSymbol: 'NASDAQ:AAPL', flag: 'none' },
      { fullSymbol: 'FX:EURUSD', flag: 'none' },
    ],
  },
  {
    id: 'ru-stocks',
    name: 'Акции России (МосБиржа)',
    symbols: [
      { fullSymbol: 'RUS:IRUS', flag: 'blue' },
      { fullSymbol: 'RUS:RTSI', flag: 'blue' },
      { fullSymbol: 'RUS:SBER', flag: 'green' },
      { fullSymbol: 'RUS:GAZP', flag: 'none' },
      { fullSymbol: 'RUS:LKOH', flag: 'none' },
      { fullSymbol: 'RUS:YDEX', flag: 'none' },
      { fullSymbol: 'RUS:T', flag: 'none' },
      { fullSymbol: 'RUS:VTBR', flag: 'none' },
      { fullSymbol: 'RUS:ROSN', flag: 'none' },
      { fullSymbol: 'RUS:NVTK', flag: 'none' },
      { fullSymbol: 'RUS:GMKN', flag: 'none' },
      { fullSymbol: 'RUS:PLZL', flag: 'orange' },
      { fullSymbol: 'RUS:POSI', flag: 'none' },
    ],
  },
  {
    id: 'crypto',
    name: 'Криптовалюты',
    symbols: [
      { fullSymbol: 'BINANCE:BTCUSDT', flag: 'orange' },
      { fullSymbol: 'BINANCE:ETHUSDT', flag: 'blue' },
      { fullSymbol: 'BINANCE:SOLUSDT', flag: 'purple' },
      { fullSymbol: 'BINANCE:TONUSDT', flag: 'blue' },
      { fullSymbol: 'BINANCE:BNBUSDT', flag: 'none' },
      { fullSymbol: 'BINANCE:XRPUSDT', flag: 'none' },
    ],
  },
  {
    id: 'us-stocks',
    name: 'Акции США',
    symbols: [
      { fullSymbol: 'SP:SPX', flag: 'blue' },
      { fullSymbol: 'NASDAQ:NDX', flag: 'blue' },
      { fullSymbol: 'NASDAQ:NVDA', flag: 'green' },
      { fullSymbol: 'NASDAQ:AAPL', flag: 'none' },
      { fullSymbol: 'NASDAQ:MSFT', flag: 'none' },
      { fullSymbol: 'NASDAQ:TSLA', flag: 'red' },
      { fullSymbol: 'NASDAQ:AMZN', flag: 'none' },
      { fullSymbol: 'NASDAQ:META', flag: 'none' },
      { fullSymbol: 'NASDAQ:GOOGL', flag: 'none' },
      { fullSymbol: 'NASDAQ:AMD', flag: 'none' },
    ],
  },
  {
    id: 'forex-commodities',
    name: 'Форекс и сырьё',
    symbols: [
      { fullSymbol: 'FX_IDC:USDRUB', flag: 'orange' },
      { fullSymbol: 'FX_IDC:EURRUB', flag: 'none' },
      { fullSymbol: 'FX_IDC:CNYRUB', flag: 'none' },
      { fullSymbol: 'FX:EURUSD', flag: 'blue' },
      { fullSymbol: 'FX:GBPUSD', flag: 'none' },
      { fullSymbol: 'FX:USDJPY', flag: 'none' },
      { fullSymbol: 'TVC:GOLD', flag: 'orange' },
      { fullSymbol: 'TVC:SILVER', flag: 'none' },
      { fullSymbol: 'TVC:UKOIL', flag: 'none' },
      { fullSymbol: 'NYMEX:CL1!', flag: 'none' },
      { fullSymbol: 'NYMEX:NG1!', flag: 'none' },
    ],
  },
];

export const FEATURED_IPOS = [
  { symbol: 'NASDAQ:ANT', ticker: 'ANT', name: 'Anthropic, PBC Class A', logoid: 'anthropic', exchange: 'NASDAQ', price: '82,79 USD', cap: '1,09 T USD' },
  { symbol: 'NASDAQ:OPENAI', ticker: 'OPENAI', name: 'OpenAI', logoid: 'openai', exchange: 'NASDAQ', price: '—', cap: '852,00 B USD' },
  { symbol: 'NASDAQ:STRIPE', ticker: 'STRIPE', name: 'Stripe Inc.', logoid: 'stripe', exchange: 'NASDAQ', price: '—', cap: '159,00 B USD' },
  { symbol: 'NASDAQ:REVOLUT', ticker: 'REVOLUT', name: 'Revolut Ltd.', logoid: 'revolut', exchange: 'NASDAQ', price: '—', cap: '115,00 B USD' },
  { symbol: 'NASDAQ:ANDURIL', ticker: 'ANDURIL', name: 'Anduril Industries, Inc.', logoid: 'anduril', exchange: 'NASDAQ', price: '—', cap: '61,00 B USD' },
];
