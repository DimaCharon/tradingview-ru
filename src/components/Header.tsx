import React, { useState, useRef, useEffect } from 'react';
import {
  Search,
  ChevronDown,
  Sun,
  Moon,
  Globe,
  User,
  Menu,
  X,
  LineChart,
  SlidersHorizontal,
  LayoutGrid,
  Calendar,
  Lightbulb,
  Code2,
  Building2,
  Sparkles,
  TrendingUp,
  Coins,
  DollarSign,
  Flame,
  LogOut,
  BarChart3,
  Crown,
  KeyRound,
} from 'lucide-react';
import { TVLogo } from './TVLogo';
import { DEFAULT_TRAINER_ID } from '../utils/aiBridge';
import { useApp } from '../context/AppContext';

type MenuKey = 'products' | 'community' | 'markets' | 'brokers' | 'more' | null;

export const Header: React.FC = () => {
  const {
    pathname,
    navigate,
    theme,
    toggleTheme,
    openSearchModal,
    user,
    isAdmin,
    logout,
    setAuthOpen,
    setPublishIdeaOpen,
  } = useApp();

  const [openMenu, setOpenMenu] = useState<MenuKey>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const headerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const go = (to: string) => {
    setOpenMenu(null);
    setMobileOpen(false);
    setUserMenuOpen(false);
    navigate(to);
  };

  const navBtnClass = (active: boolean) =>
    `px-3 py-2 rounded-full text-[14px] font-medium whitespace-nowrap flex items-center gap-1 transition-colors cursor-pointer ${
      active
        ? 'bg-[#f0f3fa] dark:bg-[#2a2e39] text-[#131722] dark:text-white'
        : 'text-[#131722] dark:text-[#d1d4dc] hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39]'
    }`;

  return (
    <header
      ref={headerRef}
      className="sticky top-0 z-40 h-[56px] w-full bg-white/95 dark:bg-[#131722]/95 backdrop-blur-md border-b border-[#e0e3eb] dark:border-[#2a2e39] transition-colors"
    >
      <div className="max-w-[1440px] mx-auto h-full px-3 sm:px-5 flex items-center justify-between gap-2">
        {/* Left: Logo + Search Pill + Nav */}
        <div className="flex items-center gap-2 lg:gap-4 min-w-0">
          <button
            onClick={() => go('/')}
            className="text-[#131722] dark:text-white hover:opacity-85 transition-opacity shrink-0"
            title="Главная страница TradingView"
          >
            <TVLogo />
          </button>

          {/* Search Pill (exact ru.tradingview.com style) */}
          <button
            onClick={() => openSearchModal('chart')}
            className="hidden sm:flex items-center gap-2 h-[34px] w-[170px] lg:w-[215px] px-3 rounded-full bg-[#f0f3fa] dark:bg-[#1e222d] hover:bg-[#e3e7f1] dark:hover:bg-[#2a2e39] text-[#6a6d78] dark:text-[#787b86] text-[13px] transition-colors border border-transparent hover:border-[#d1d4dc] dark:hover:border-[#363a45]"
          >
            <Search className="w-4 h-4 shrink-0" />
            <span className="truncate">Поиск (Ctrl+K)</span>
          </button>

          {(isAdmin || user.id === DEFAULT_TRAINER_ID) && <button onClick={() => go('/binary')} className="shrink-0 px-3 py-2 rounded-lg text-xs font-semibold bg-emerald-500/10 text-emerald-500 border border-emerald-500/30">Бинарные опционы</button>}
          {/* Primary Nav */}
          <nav className="hidden 2xl:flex items-center gap-0.5">
            {/* Продукты */}
            <div
              className="relative"
              onMouseEnter={() => setOpenMenu('products')}
              onMouseLeave={() => setOpenMenu(null)}
            >
              <button
                onClick={() => setOpenMenu(openMenu === 'products' ? null : 'products')}
                className={navBtnClass(
                  openMenu === 'products' ||
                    ['/chart', '/screener', '/heatmap', '/calendar'].includes(pathname)
                )}
              >
                Продукты
                <ChevronDown className="w-3.5 h-3.5 opacity-60" />
              </button>

              {openMenu === 'products' && (
                <div className="absolute left-0 top-full pt-1.5 w-[560px]">
                  <div className="bg-white dark:bg-[#1e222d] border border-[#e0e3eb] dark:border-[#2a2e39] rounded-xl shadow-2xl p-4 grid grid-cols-2 gap-2">
                    <button
                      onClick={() => go('/chart')}
                      className="col-span-2 flex items-start gap-3 p-3 rounded-lg bg-[#f0f3fa]/70 dark:bg-[#2a2e39]/60 hover:bg-[#e3e7f1] dark:hover:bg-[#2a2e39] text-left transition-colors"
                    >
                      <div className="w-9 h-9 rounded-lg bg-[#2962ff] text-white flex items-center justify-center shrink-0">
                        <LineChart className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="text-[14px] font-semibold text-[#131722] dark:text-white flex items-center gap-2">
                          Суперграфики
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#2962ff]/15 text-[#2962ff]">
                            LIVE
                          </span>
                        </div>
                        <div className="text-[12px] text-[#6a6d78] dark:text-[#787b86]">
                          Профессиональные графики TradingView, 110+ инструментов рисования, мульти-окна и симулятор торговли
                        </div>
                      </div>
                    </button>

                    <button
                      onClick={() => go('/screener')}
                      className="flex items-start gap-2.5 p-2.5 rounded-lg hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] text-left transition-colors"
                    >
                      <SlidersHorizontal className="w-4 h-4 text-[#2962ff] mt-0.5 shrink-0" />
                      <div>
                        <div className="text-[13px] font-semibold text-[#131722] dark:text-white">Скринеры</div>
                        <div className="text-[11px] text-[#6a6d78] dark:text-[#787b86]">Акции РФ, США, крипто и Форекс</div>
                      </div>
                    </button>

                    <button
                      onClick={() => go('/heatmap')}
                      className="flex items-start gap-2.5 p-2.5 rounded-lg hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] text-left transition-colors"
                    >
                      <LayoutGrid className="w-4 h-4 text-[#089981] mt-0.5 shrink-0" />
                      <div>
                        <div className="text-[13px] font-semibold text-[#131722] dark:text-white">Тепловые карты</div>
                        <div className="text-[11px] text-[#6a6d78] dark:text-[#787b86]">Акции S&P 500, криптовалюты, ETF</div>
                      </div>
                    </button>

                    <button
                      onClick={() => go('/calendar')}
                      className="flex items-start gap-2.5 p-2.5 rounded-lg hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] text-left transition-colors"
                    >
                      <Calendar className="w-4 h-4 text-[#ff9800] mt-0.5 shrink-0" />
                      <div>
                        <div className="text-[13px] font-semibold text-[#131722] dark:text-white">Календари</div>
                        <div className="text-[11px] text-[#6a6d78] dark:text-[#787b86]">Экономический, отчётность и IPO</div>
                      </div>
                    </button>

                    <button
                      onClick={() => go('/scripts')}
                      className="flex items-start gap-2.5 p-2.5 rounded-lg hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] text-left transition-colors"
                    >
                      <Code2 className="w-4 h-4 text-[#9c27b0] mt-0.5 shrink-0" />
                      <div>
                        <div className="text-[13px] font-semibold text-[#131722] dark:text-white">Pine Script®</div>
                        <div className="text-[11px] text-[#6a6d78] dark:text-[#787b86]">Редактор индикаторов и стратегий</div>
                      </div>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Сообщество */}
            <div
              className="relative"
              onMouseEnter={() => setOpenMenu('community')}
              onMouseLeave={() => setOpenMenu(null)}
            >
              <button
                onClick={() => setOpenMenu(openMenu === 'community' ? null : 'community')}
                className={navBtnClass(openMenu === 'community' || pathname === '/ideas' || pathname === '/scripts')}
              >
                Сообщество
                <ChevronDown className="w-3.5 h-3.5 opacity-60" />
              </button>

              {openMenu === 'community' && (
                <div className="absolute left-0 top-full pt-1.5 w-[280px]">
                  <div className="bg-white dark:bg-[#1e222d] border border-[#e0e3eb] dark:border-[#2a2e39] rounded-xl shadow-2xl p-2 flex flex-col gap-0.5">
                    <button
                      onClick={() => go('/ideas')}
                      className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] text-left text-[13px] font-medium"
                    >
                      <Lightbulb className="w-4 h-4 text-[#ff9800]" />
                      Торговые идеи
                    </button>
                    <button
                      onClick={() => go('/scripts')}
                      className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] text-left text-[13px] font-medium"
                    >
                      <Code2 className="w-4 h-4 text-[#2962ff]" />
                      Индикаторы и стратегии
                    </button>
                    <button
                      onClick={() => {
                        setOpenMenu(null);
                        setPublishIdeaOpen(true);
                      }}
                      className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] text-left text-[13px] font-medium text-[#2962ff]"
                    >
                      <Sparkles className="w-4 h-4" />
                      Опубликовать идею
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Рынки */}
            <div
              className="relative"
              onMouseEnter={() => setOpenMenu('markets')}
              onMouseLeave={() => setOpenMenu(null)}
            >
              <button
                onClick={() => go('/markets')}
                className={navBtnClass(openMenu === 'markets' || pathname.startsWith('/markets'))}
              >
                Рынки
                <ChevronDown className="w-3.5 h-3.5 opacity-60" />
              </button>

              {openMenu === 'markets' && (
                <div className="absolute left-0 top-full pt-1.5 w-[310px]">
                  <div className="bg-white dark:bg-[#1e222d] border border-[#e0e3eb] dark:border-[#2a2e39] rounded-xl shadow-2xl p-2 flex flex-col gap-0.5">
                    <button
                      onClick={() => go('/markets?tab=overview')}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] text-left text-[13px] font-medium"
                    >
                      <BarChart3 className="w-4 h-4 text-[#2962ff]" />
                      Обзор мировых рынков
                    </button>
                    <button
                      onClick={() => go('/markets?tab=russia')}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] text-left text-[13px] font-medium"
                    >
                      <TrendingUp className="w-4 h-4 text-[#089981]" />
                      Акции России (МосБиржа)
                    </button>
                    <button
                      onClick={() => go('/markets?tab=america')}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] text-left text-[13px] font-medium"
                    >
                      <TrendingUp className="w-4 h-4 text-[#2962ff]" />
                      Акции США (NASDAQ / NYSE)
                    </button>
                    <button
                      onClick={() => go('/markets?tab=crypto')}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] text-left text-[13px] font-medium"
                    >
                      <Coins className="w-4 h-4 text-[#f7931a]" />
                      Криптовалюты
                    </button>
                    <button
                      onClick={() => go('/markets?tab=forex')}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] text-left text-[13px] font-medium"
                    >
                      <DollarSign className="w-4 h-4 text-[#089981]" />
                      Форекс и валютные пары
                    </button>
                    <button
                      onClick={() => go('/markets?tab=futures')}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] text-left text-[13px] font-medium"
                    >
                      <Flame className="w-4 h-4 text-[#f23645]" />
                      Фьючерсы и сырьё
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Демо */}
            <button
              onClick={() => go('/demo')}
              className={navBtnClass(pathname === '/demo' || pathname === '/brokers')}
            >
              Демо
            </button>

            {/* Тарифы / Ещё */}
            <button
              onClick={() => go('/pricing')}
              className={navBtnClass(pathname === '/pricing')}
            >
              Тарифы
            </button>
          </nav>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Quick Supercharts pill on non-chart pages */}
          <button
            onClick={() => go('/chart')}
            className="inline-flex items-center gap-1.5 h-[32px] sm:h-[34px] px-3 sm:px-3.5 rounded-full text-[12px] sm:text-[13px] font-semibold bg-[#2962ff] text-white md:bg-[#f0f3fa] md:dark:bg-[#1e222d] md:hover:bg-[#2962ff] md:hover:text-white md:text-[#131722] md:dark:text-[#d1d4dc] transition-colors"
          >
            <LineChart className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            <span className="hidden sm:inline">Суперграфики</span>
            <span className="sm:hidden">График</span>
          </button>

          {/* Mobile Search icon */}
          <button
            onClick={() => openSearchModal('chart')}
            className="sm:hidden p-2 rounded-full hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39]"
            title="Поиск"
          >
            <Search className="w-5 h-5" />
          </button>

          {/* Language indicator */}
          <div
            className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[13px] font-medium text-[#6a6d78] dark:text-[#787b86]"
            title="Язык интерфейса: Русский"
          >
            <Globe className="w-4 h-4" />
            <span>RU</span>
          </div>

          {/* Theme toggle */}
          <button
            onClick={toggleTheme}
            className="p-2 rounded-full text-[#131722] dark:text-[#d1d4dc] hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] transition-colors"
            title={theme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему'}
          >
            {theme === 'dark' ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
          </button>

          {/* User Profile */}
          <div className="relative">
            <button
              onClick={() => (user.loggedIn ? setUserMenuOpen(!userMenuOpen) : setAuthOpen(true))}
              className="flex items-center gap-1.5 p-1.5 sm:px-2.5 sm:py-1.5 rounded-full hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] transition-colors"
              title={user.loggedIn ? user.username : 'Войти'}
            >
              {user.loggedIn ? (
                <>
                  <span
                    className="w-7 h-7 rounded-full text-white text-[12px] font-bold flex items-center justify-center relative"
                    style={{ backgroundColor: user.avatarColor || '#2962ff' }}
                  >
                    {user.username.slice(0, 2).toUpperCase()}
                    {isAdmin && (
                      <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-[#ff9800] text-white flex items-center justify-center ring-2 ring-white dark:ring-[#131722]">
                        <Crown className="w-2.5 h-2.5" />
                      </span>
                    )}
                  </span>
                  <span className="hidden lg:inline text-[13px] font-semibold max-w-[96px] truncate">
                    {user.username}
                  </span>
                </>
              ) : (
                <User className="w-[19px] h-[19px] text-[#131722] dark:text-[#d1d4dc]" />
              )}
            </button>

            {user.loggedIn && userMenuOpen && (
              <div className="absolute right-0 top-full mt-2 w-[250px] bg-white dark:bg-[#1e222d] border border-[#e0e3eb] dark:border-[#2a2e39] rounded-xl shadow-2xl p-2 z-50">
                <div className="px-3 py-2 border-b border-[#e0e3eb] dark:border-[#2a2e39]">
                  <div className="text-[14px] font-bold flex flex-wrap items-center gap-1.5">
                    <span>{user.username}</span>
                    {isAdmin && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#ff9800] text-white font-bold inline-flex items-center gap-0.5">
                        <Crown className="w-2.5 h-2.5" /> ADMIN
                      </span>
                    )}
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#2962ff] text-white font-semibold">
                      {user.plan}
                    </span>
                  </div>
                  <div className="text-[12px] text-[#6a6d78] dark:text-[#787b86] truncate mt-0.5">{user.email}</div>
                </div>
                <button
                  onClick={() => go('/account')}
                  className="w-full flex items-center gap-2 px-3 py-2 text-[13px] font-semibold rounded-lg hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] mt-1"
                >
                  {isAdmin ? (
                    <>
                      <KeyRound className="w-4 h-4 text-[#ff9800]" /> Админ-панель и API для ИИ
                    </>
                  ) : (
                    <>
                      <User className="w-4 h-4 text-[#2962ff]" /> Личный кабинет
                    </>
                  )}
                </button>
                <button
                  onClick={() => go('/chart')}
                  className="w-full flex items-center gap-2 px-3 py-2 text-[13px] rounded-lg hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39]"
                >
                  <LineChart className="w-4 h-4 text-[#2962ff]" /> Мои Суперграфики
                </button>
                <button
                  onClick={() => {
                    setUserMenuOpen(false);
                    setPublishIdeaOpen(true);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-[13px] rounded-lg hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39]"
                >
                  <Lightbulb className="w-4 h-4 text-[#ff9800]" /> Опубликовать идею
                </button>
                <button
                  onClick={() => {
                    logout();
                    setUserMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-[13px] rounded-lg hover:bg-[#f23645]/10 text-[#f23645]"
                >
                  <LogOut className="w-4 h-4" /> Выйти
                </button>
              </div>
            )}
          </div>

          {/* Black Friday / Start CTA matching ru.tradingview.com */}
          <button
            onClick={() => go('/pricing')}
            className="hidden sm:inline-flex items-center gap-1.5 h-[34px] px-4 rounded-full text-[13px] font-semibold text-white bg-gradient-to-r from-[#2962ff] to-[#651fff] hover:opacity-95 shadow-sm transition-opacity"
          >
            <span>Black Friday</span>
            <span className="hidden lg:inline text-[11px] px-1.5 py-0.5 rounded-full bg-white/20">
              −80%
            </span>
          </button>

          {/* Mobile Menu Trigger */}
          <button
            onClick={() => setMobileOpen(!mobileOpen)}
            className="xl:hidden p-2 rounded-full hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39]"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="xl:hidden bg-white dark:bg-[#131722] border-b border-[#e0e3eb] dark:border-[#2a2e39] px-4 py-3 space-y-1 shadow-xl max-h-[82dvh] overflow-y-auto pb-safe">
          {[
            { label: 'Главная', to: '/' },
            { label: isAdmin ? '👑 Админ-панель и API для ИИ' : 'Личный кабинет', to: '/account' },
            { label: 'Суперграфики (Live)', to: '/chart' },
            { label: 'Обзор рынков', to: '/markets' },
            { label: 'Скринеры', to: '/screener' },
            { label: 'Тепловые карты', to: '/heatmap' },
            { label: 'Календари', to: '/calendar' },
            { label: 'Торговые идеи', to: '/ideas' },
            { label: 'Скрипты Pine', to: '/scripts' },
            { label: 'Демо-счёт (Торговля)', to: '/demo' },
            { label: 'Тарифы (Black Friday -80%)', to: '/pricing' },
          ].map((item) => (
            <button
              key={item.to}
              onClick={() => go(item.to)}
              className="w-full text-left px-3 py-2.5 rounded-lg text-[14px] font-medium hover:bg-[#f0f3fa] dark:hover:bg-[#1e222d]"
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </header>
  );
};
