import React, { useState } from 'react';
import { X, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { TVLogo } from './TVLogo';

export const AuthModal: React.FC = () => {
  const { authOpen, setAuthOpen, loginDemo } = useApp();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('Trader_RU');
  const [email, setEmail] = useState('trader@tradingview.ru');
  const [password, setPassword] = useState('••••••••');

  if (!authOpen) return null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    loginDemo(username.trim() || 'Trader_RU', email.trim() || 'trader@tradingview.ru');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={() => setAuthOpen(false)}
    >
      <div
        className="w-full max-w-[420px] bg-white dark:bg-[#1e222d] border border-[#e0e3eb] dark:border-[#2a2e39] rounded-2xl shadow-2xl p-6 relative"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={() => setAuthOpen(false)}
          className="absolute right-4 top-4 p-1.5 rounded-lg hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] text-[#787b86]"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="mb-5 text-[#131722] dark:text-white">
          <TVLogo />
          <h2 className="text-[22px] font-bold mt-4">
            {mode === 'login' ? 'Вход в аккаунт' : 'Регистрация аккаунта'}
          </h2>
          <p className="text-[13px] text-[#6a6d78] dark:text-[#787b86] mt-1">
            Синхронизируйте списки котировок, оповещения, торговые идеи и баланс Paper Trading.
          </p>
        </div>

        <form onSubmit={submit} className="space-y-3.5">
          <div>
            <label className="block text-[12px] font-medium text-[#6a6d78] dark:text-[#787b86] mb-1">
              Имя пользователя
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full h-10 px-3 rounded-lg bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] text-[14px] outline-none focus:border-[#2962ff]"
              required
            />
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#6a6d78] dark:text-[#787b86] mb-1">
              Email
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full h-10 px-3 rounded-lg bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] text-[14px] outline-none focus:border-[#2962ff]"
              required
            />
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#6a6d78] dark:text-[#787b86] mb-1">
              Пароль
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full h-10 px-3 rounded-lg bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] text-[14px] outline-none focus:border-[#2962ff]"
              required
            />
          </div>

          <button
            type="submit"
            className="w-full h-11 rounded-lg bg-[#2962ff] hover:bg-[#1e53e5] text-white font-semibold text-[14px] transition-colors mt-2"
          >
            {mode === 'login' ? 'Войти' : 'Создать аккаунт'}
          </button>
        </form>

        <div className="mt-4 p-3 rounded-lg bg-[#089981]/10 text-[#089981] text-[12px] flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>Локальный демо-профиль с полным доступом ко всем функциям и сохранением в браузере.</span>
        </div>

        <div className="mt-4 text-center text-[13px] text-[#6a6d78] dark:text-[#787b86]">
          {mode === 'login' ? (
            <>
              Нет аккаунта?{' '}
              <button onClick={() => setMode('register')} className="text-[#2962ff] font-semibold hover:underline">
                Зарегистрироваться
              </button>
            </>
          ) : (
            <>
              Уже есть аккаунт?{' '}
              <button onClick={() => setMode('login')} className="text-[#2962ff] font-semibold hover:underline">
                Войти
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
