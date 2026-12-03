import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { SearchModal } from './components/SearchModal';
import { AuthModal } from './components/AuthModal';
import { PublishIdeaModal } from './components/PublishIdeaModal';
import { IdeaDetailModal } from './components/IdeaDetailModal';
import { ToastContainer } from './components/ToastContainer';
import { HomePage } from './pages/HomePage';
import { ChartPage } from './pages/ChartPage';
import { SymbolPage } from './pages/SymbolPage';
import { MarketsPage } from './pages/MarketsPage';
import { ScreenerPage } from './pages/ScreenerPage';
import { HeatmapPage } from './pages/HeatmapPage';
import { CalendarPage } from './pages/CalendarPage';
import { IdeasPage } from './pages/IdeasPage';
import { ScriptsPage } from './pages/ScriptsPage';
import { BrokersPage } from './pages/BrokersPage';
import { PricingPage } from './pages/PricingPage';
import { BinaryOptionsPage } from './pages/BinaryOptionsPage';
import { AccountPage } from './pages/AccountPage';

const AppRouter: React.FC = () => {
  const { pathname, user } = useApp();

  // A separate shell prevents site navigation / promo buttons from covering the terminal.
  if (pathname === '/binary') return <><BinaryOptionsPage key={user.id} /><AuthModal /></>;

  // Supercharts takes full viewport (no site header/footer) — exact 1:1 TradingView behavior!
  if (pathname === '/chart' || pathname.startsWith('/chart/')) {
    return (
      <>
        <ChartPage />
        <SearchModal />
        <AuthModal />
        <PublishIdeaModal />
        <IdeaDetailModal />
        <ToastContainer />
      </>
    );
  }

  let page: React.ReactNode = <HomePage />;
  if (pathname.startsWith('/symbols/')) {
    const sym = pathname.replace('/symbols/', '');
    page = <SymbolPage symbol={sym || 'RUS:SBER'} />;
  } else if (pathname === '/markets') {
    page = <MarketsPage />;
  } else if (pathname === '/screener') {
    page = <ScreenerPage />;
  } else if (pathname === '/heatmap') {
    page = <HeatmapPage />;
  } else if (pathname === '/calendar') {
    page = <CalendarPage />;
  } else if (pathname === '/ideas') {
    page = <IdeasPage />;
  } else if (pathname === '/scripts') {
    page = <ScriptsPage />;
  } else if (pathname === '/brokers' || pathname === '/demo') {
    page = <BrokersPage />;
  } else if (pathname === '/pricing') {
    page = <PricingPage />;
  } else if (pathname === '/binary') {
    page = <BinaryOptionsPage />;
  } else if (pathname === '/account') {
    page = <AccountPage />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-white dark:bg-[#0f1117] text-[#131722] dark:text-[#d1d4dc]">
      <Header />
      <div className="flex-1">{page}</div>
      <Footer />
      <SearchModal />
      <AuthModal />
      <PublishIdeaModal />
      <IdeaDetailModal />
      <ToastContainer />
    </div>
  );
};

export function App() {
  return (
    <AppProvider>
      <AppRouter />
    </AppProvider>
  );
}

export default App;
