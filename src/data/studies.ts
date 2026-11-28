export interface StudyDefinition {
  id: string;
  nameRu: string;
  nameEn: string;
  category: 'Трендовые' | 'Осцилляторы' | 'Объём' | 'Волатильность';
  description: string;
}

export const OFFICIAL_STUDIES: StudyDefinition[] = [
  { id: 'MASimple@tv-basicstudies', nameRu: 'Скользящая средняя (SMA)', nameEn: 'Moving Average Simple', category: 'Трендовые', description: 'Простая скользящая средняя сглаживает ценовой шум.' },
  { id: 'MAExp@tv-basicstudies', nameRu: 'Экспоненциальная скользящая средняя (EMA)', nameEn: 'Moving Average Exponential', category: 'Трендовые', description: 'Придаёт больший вес последним ценам закрытия.' },
  { id: 'BB@tv-basicstudies', nameRu: 'Полосы Боллинджера (BB)', nameEn: 'Bollinger Bands', category: 'Волатильность', description: 'Канал стандартного отклонения вокруг скользящей средней.' },
  { id: 'RSI@tv-basicstudies', nameRu: 'Индекс относительной силы (RSI)', nameEn: 'Relative Strength Index', category: 'Осцилляторы', description: 'Измеряет скорость и амплитуду ценовых импульсов (0–100).' },
  { id: 'MACD@tv-basicstudies', nameRu: 'Схождение/расхождение скользящих средних (MACD)', nameEn: 'MACD', category: 'Осцилляторы', description: 'Трендовый импульсный осциллятор с сигнальной линией и гистограммой.' },
  { id: 'Stochastic@tv-basicstudies', nameRu: 'Стохастический осциллятор (Stoch)', nameEn: 'Stochastic', category: 'Осцилляторы', description: 'Сравнивает цену закрытия с диапазоном цен за выбранный период.' },
  { id: 'StochasticRSI@tv-basicstudies', nameRu: 'Стохастический RSI (Stoch RSI)', nameEn: 'Stochastic RSI', category: 'Осцилляторы', description: 'Комбинация RSI и стохастика для точных точек разворота.' },
  { id: 'IchimokuCloud@tv-basicstudies', nameRu: 'Облако Ишимоку (Ichimoku)', nameEn: 'Ichimoku Cloud', category: 'Трендовые', description: 'Комплексная система поддержки, сопротивления и тренда.' },
  { id: 'VWAP@tv-basicstudies', nameRu: 'Средневзвешенная по объёму цена (VWAP)', nameEn: 'VWAP', category: 'Объём', description: 'Ключевой институциональный уровень внутридневного баланса.' },
  { id: 'ATR@tv-basicstudies', nameRu: 'Средний истинный диапазон (ATR)', nameEn: 'Average True Range', category: 'Волатильность', description: 'Оценка текущей рыночной волатильности для расчёта стоп-лосса.' },
  { id: 'ParabolicSAR@tv-basicstudies', nameRu: 'Параболический SAR (PSAR)', nameEn: 'Parabolic SAR', category: 'Трендовые', description: 'Определяет направление тренда и точки трейлинг-стопа.' },
  { id: 'CCI@tv-basicstudies', nameRu: 'Индекс товарного канала (CCI)', nameEn: 'Commodity Channel Index', category: 'Осцилляторы', description: 'Выявляет циклические максимумы и минимумы актива.' },
  { id: 'OBV@tv-basicstudies', nameRu: 'Балансовый объём (OBV)', nameEn: 'On Balance Volume', category: 'Объём', description: 'Кумулятивный индикатор давления покупателей и продавцов.' },
  { id: 'ROC@tv-basicstudies', nameRu: 'Скорость изменения (ROC)', nameEn: 'Rate of Change', category: 'Осцилляторы', description: 'Процентное изменение цены за заданное число баров.' },
  { id: 'AwesomeOscillator@tv-basicstudies', nameRu: 'Чудесный осциллятор Билла Вильямса (AO)', nameEn: 'Awesome Oscillator', category: 'Осцилляторы', description: 'Разность 5- и 34-периодных скользящих средних медианных цен.' },
  { id: 'MOM@tv-basicstudies', nameRu: 'Моментум (Momentum)', nameEn: 'Momentum', category: 'Осцилляторы', description: 'Измеряет силу направленного движения цены.' },
  { id: 'DM@tv-basicstudies', nameRu: 'Индекс направленного движения (ADX / DMI)', nameEn: 'Directional Movement', category: 'Трендовые', description: 'Определяет силу тренда независимо от его направления.' },
  { id: 'KeltnerChannels@tv-basicstudies', nameRu: 'Каналы Кельтнера (KC)', nameEn: 'Keltner Channels', category: 'Волатильность', description: 'Конверты волатильности на основе EMA и ATR.' },
  { id: 'MF@tv-basicstudies', nameRu: 'Индекс денежного потока (MFI)', nameEn: 'Money Flow Index', category: 'Объём', description: 'Взвешенный по объёму аналог RSI.' },
  { id: 'PivotPointsStandard@tv-basicstudies', nameRu: 'Точки разворота стандартные (Pivot Points)', nameEn: 'Pivot Points Standard', category: 'Трендовые', description: 'Автоматические уровни поддержки S1–S3 и сопротивления R1–R3.' },
];

export const CHART_INTERVALS = [
  { value: '1', label: '1м', full: '1 минута' },
  { value: '5', label: '5м', full: '5 минут' },
  { value: '15', label: '15м', full: '15 минут' },
  { value: '30', label: '30м', full: '30 минут' },
  { value: '60', label: '1ч', full: '1 час' },
  { value: '240', label: '4ч', full: '4 часа' },
  { value: 'D', label: '1Д', full: '1 день' },
  { value: 'W', label: '1Н', full: '1 неделя' },
  { value: 'M', label: '1М', full: '1 месяц' },
];

export const CHART_STYLES = [
  { value: '0', label: 'Бары' },
  { value: '1', label: 'Японские свечи' },
  { value: '9', label: 'Пустые свечи' },
  { value: '2', label: 'Линия' },
  { value: '3', label: 'Область' },
  { value: '8', label: 'Хейкен Аши' },
];
