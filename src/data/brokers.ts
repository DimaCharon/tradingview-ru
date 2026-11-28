export interface BrokerItem {
  id: string;
  name: string;
  badge?: string;
  assets: string[];
  rating: number;
  ratingLabel: string;
  reviewsCount: string;
  minDeposit: string;
  commission: string;
  logoColor: string;
  initials: string;
  featured?: boolean;
  description: string;
}

export const BROKERS_LIST: BrokerItem[] = [
  {
    id: 'paper',
    name: 'Paper Trading (Симулятор)',
    badge: 'Встроенный',
    assets: ['Акции', 'Криптовалюты', 'Форекс', 'Фьючерсы', 'Индексы'],
    rating: 4.9,
    ratingLabel: 'Превосходно',
    reviewsCount: '125K отзывов',
    minDeposit: '$0 (Виртуально $100 000)',
    commission: '0%',
    logoColor: '#2962ff',
    initials: 'TV',
    featured: true,
    description: 'Встроенный тренажёр TradingView для безрисковой отработки стратегий в реальном времени прямо на Суперграфиках.',
  },
  {
    id: 'okx',
    name: 'OKX',
    badge: 'Рекомендованный',
    assets: ['Криптовалюты', 'Фьючерсы'],
    rating: 4.6,
    ratingLabel: 'Прекрасно',
    reviewsCount: '38.4K отзывов',
    minDeposit: '$10',
    commission: 'от 0.08%',
    logoColor: '#111111',
    initials: 'OKX',
    featured: true,
    description: 'Ведущая мировая криптобиржа с глубокой ликвидностью по споту и бессрочным контрактам USDT-M.',
  },
  {
    id: 'forexcom',
    name: 'FOREX.com',
    badge: 'Рекомендованный',
    assets: ['Форекс', 'Индексы', 'Сырьё'],
    rating: 4.5,
    ratingLabel: 'Прекрасно',
    reviewsCount: '24.1K отзывов',
    minDeposit: '$100',
    commission: 'Спред от 0.8 п.',
    logoColor: '#0066cc',
    initials: 'FX',
    featured: true,
    description: 'Глобальный брокер с высокой скоростью исполнения и доступом к 80+ валютным парам и металлам.',
  },
  {
    id: 'oanda',
    name: 'OANDA',
    badge: 'Best 2025',
    assets: ['Форекс', 'CFD', 'Металлы'],
    rating: 4.5,
    ratingLabel: 'Прекрасно',
    reviewsCount: '31.7K отзывов',
    minDeposit: '$0',
    commission: 'Спред от 0.6 п.',
    logoColor: '#00a651',
    initials: 'OA',
    featured: true,
    description: 'Один из старейших регулируемых форекс-брокеров с прямой интеграцией ордеров на графике TradingView.',
  },
  {
    id: 'bybit',
    name: 'Bybit',
    badge: 'Популярный',
    assets: ['Криптовалюты', 'Фьючерсы'],
    rating: 4.5,
    ratingLabel: 'Прекрасно',
    reviewsCount: '42.8K отзывов',
    minDeposit: '$1',
    commission: 'от 0.055%',
    logoColor: '#f7a600',
    initials: 'BB',
    featured: true,
    description: 'Популярная платформа для активной торговли криптовалютами и деривативами с низкими комиссиями.',
  },
  {
    id: 'ninjatrader',
    name: 'NinjaTrader',
    assets: ['Фьючерсы'],
    rating: 4.5,
    ratingLabel: 'Прекрасно',
    reviewsCount: '19.2K отзывов',
    minDeposit: '$0',
    commission: 'от $0.09/контракт',
    logoColor: '#ff5722',
    initials: 'NT',
    description: 'Специализированный фьючерсный брокер с минимальной внутридневной маржой на индексы CME и нефть.',
  },
  {
    id: 'tradestation',
    name: 'TradeStation',
    badge: 'Best 2025',
    assets: ['Акции', 'Фьючерсы', 'Опционы'],
    rating: 4.3,
    ratingLabel: 'Хорошо',
    reviewsCount: '15.6K отзывов',
    minDeposit: '$0',
    commission: '$0 акции США',
    logoColor: '#1e88e5',
    initials: 'TS',
    description: 'Американский брокер институционального уровня с доступом к NASDAQ, NYSE и фьючерсным площадкам.',
  },
  {
    id: 'ibkr',
    name: 'Interactive Brokers',
    assets: ['Акции', 'Криптовалюты', 'Форекс', 'Фьючерсы', 'Облигации', 'Опционы'],
    rating: 4.2,
    ratingLabel: 'Выше среднего',
    reviewsCount: '54.9K отзывов',
    minDeposit: '$0',
    commission: 'от $0.005/акция',
    logoColor: '#d32f2f',
    initials: 'IB',
    description: 'Доступ более чем к 150 мировым биржам из единого мультивалютного счёта.',
  },
];

export interface PricingPlan {
  id: string;
  name: string;
  tagline: string;
  monthlyPrice: number;
  yearlyMonthlyPrice: number;
  discountBadge?: string;
  popular?: boolean;
  features: string[];
}

export const PRICING_PLANS: PricingPlan[] = [
  {
    id: 'basic',
    name: 'Basic',
    tagline: 'Бесплатный старт для знакомства с рынками',
    monthlyPrice: 0,
    yearlyMonthlyPrice: 0,
    features: [
      '1 график на вкладку',
      '2 индикатора на график',
      'Базовые инструменты рисования',
      'Симулятор торговли Paper Trading',
      'Доступ к идеям сообщества',
    ],
  },
  {
    id: 'essential',
    name: 'Essential',
    tagline: 'Без рекламы и с расширенным анализом',
    monthlyPrice: 14.95,
    yearlyMonthlyPrice: 8.95,
    discountBadge: '-40% Black Friday',
    features: [
      '2 графика на одной вкладке',
      '5 индикаторов на график',
      '20 ценовых и технических оповещений',
      'Индикаторы профиля объёма',
      'Симулятор рынка на всех таймфреймах',
      'Без рекламы',
    ],
  },
  {
    id: 'plus',
    name: 'Plus',
    tagline: 'Для активных трейдеров внутри дня',
    monthlyPrice: 29.95,
    yearlyMonthlyPrice: 16.95,
    discountBadge: '-50% Black Friday',
    features: [
      '4 графика на одной вкладке',
      '10 индикаторов на график',
      '100 активных оповещений',
      'Внутридневные нестандартные графики (Ренко, Каги)',
      'Экспорт данных графика в CSV',
      'Индикаторы на основе других индикаторов',
    ],
  },
  {
    id: 'premium',
    name: 'Premium',
    tagline: 'Максимальная точность и все возможности',
    monthlyPrice: 59.95,
    yearlyMonthlyPrice: 21.95,
    discountBadge: '-70% + 1 мес.',
    popular: true,
    features: [
      '8 графиков на одной вкладке',
      '25 индикаторов на график',
      '400 ценовых и технических оповещений',
      'Секундные таймфреймы',
      'Бессрочные оповещения',
      'Автораспознавание свечных и графических паттернов',
      'Глубокий бэктестинг стратегий Pine Script',
    ],
  },
];
