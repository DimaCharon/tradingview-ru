import React, { useState } from 'react';
import { X, ShieldCheck, Crown, AlertCircle, Lock, Mail, User as UserIcon } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { TVLogo } from './TVLogo';

export const AuthModal: React.FC = () => {
  const { authOpen, setAuthOpen, loginWithCredentials, registerAccount, loginAsAdminQuick } = useApp();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  if (!authOpen) return null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (mode === 'login') {
      const res = loginWithCredentials(identifier, password);
      if (!res.ok) setError(res.error || 'Ошибка входа');
      else {
        setIdentifier('');
        setPassword('');
      }
    } else {
      const res = registerAccount(username, email, password);
      if (!res.ok) setError(res.error || 'Ошибка регистрации');
      else {
        setUsername('');
        setEmail('');
        setPassword('');
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={() => setAuthOpen(false)}
    >
      <div
        className="w-full max-w-[430px] bg-white dark:bg-[#1e222d] border-t sm:border border-[#e0e3eb] dark:border-[#2a2e39] rounded-t-2xl sm:rounded-2xl shadow-2xl p-5 sm:p-6 relative pb-safe max-h-[92dvh] overflow-y-auto"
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
            {mode === 'login' ? 'Вход в аккаунт' : 'Создать аккаунт'}
          </h2>
          <p className="text-[13px] text-[#6a6d78] dark:text-[#787b86] mt-1">
            {mode === 'login'
              ? 'Войдите по логину или email, чтобы синхронизировать графики, скрипты и настройки.'
              : 'Зарегистрируйте новый аккаунт трейдера. Подписки настраиваются без изменений в разделе тарифов.'}
          </p>
        </div>

        {/* Mode Switcher */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#f0f3fa] dark:bg-[#131722] mb-4 text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
            }}
            className={`py-2 rounded-lg transition-colors ${
              mode === 'login'
                ? 'bg-white dark:bg-[#2a2e39] text-[#131722] dark:text-white shadow-sm'
                : 'text-[#787b86]'
            }`}
          >
            Вход
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError('');
            }}
            className={`py-2 rounded-lg transition-colors ${
              mode === 'register'
                ? 'bg-white dark:bg-[#2a2e39] text-[#131722] dark:text-white shadow-sm'
                : 'text-[#787b86]'
            }`}
          >
            Регистрация
          </button>
        </div>

        {error && (
          <div className="mb-3.5 p-2.5 rounded-lg bg-[#f23645]/12 border border-[#f23645]/30 text-[#f23645] text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={submit} className="space-y-3">
          {mode === 'login' ? (
            <div>
              <label className="block text-[12px] font-medium text-[#6a6d78] dark:text-[#787b86] mb-1">
                Логин или Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#787b86] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="DimaCharon или admin@tradingview.ru"
                  className="w-full h-10 pl-9 pr-3 rounded-lg bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] text-[14px] outline-none focus:border-[#2962ff]"
                  required
                />
              </div>
            </div>
          ) : (
            <>
              <div>
                <label className="block text-[12px] font-medium text-[#6a6d78] dark:text-[#787b86] mb-1">
                  Имя пользователя
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-[#787b86] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Trader_RU"
                    className="w-full h-10 pl-9 pr-3 rounded-lg bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] text-[14px] outline-none focus:border-[#2962ff]"
                    required
                  />
                </div>
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[#6a6d78] dark:text-[#787b86] mb-1">
                  Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#787b86] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="trader@example.ru"
                    className="w-full h-10 pl-9 pr-3 rounded-lg bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] text-[14px] outline-none focus:border-[#2962ff]"
                    required
                  />
                </div>
              </div>
            </>
          )}

          <div>
            <label className="block text-[12px] font-medium text-[#6a6d78] dark:text-[#787b86] mb-1">
              Пароль
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#787b86] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Минимум 6 символов"
                className="w-full h-10 pl-9 pr-3 rounded-lg bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] text-[14px] outline-none focus:border-[#2962ff]"
                required
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full h-11 rounded-lg bg-[#2962ff] hover:bg-[#1e53e5] text-white font-semibold text-[14px] transition-colors mt-1"
          >
            {mode === 'login' ? 'Войти в аккаунт' : 'Зарегистрироваться'}
          </button>
        </form>

        {/* Quick Admin Login Block */}
        <div className="mt-4 pt-4 border-t border-[#e0e3eb] dark:border-[#2a2e39] space-y-2">
          <button
            type="button"
            onClick={loginAsAdminQuick}
            className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-[#2962ff]/12 to-[#7e57c2]/15 border border-[#2962ff]/30 hover:border-[#2962ff] text-left flex items-center justify-between gap-2 transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#2962ff] to-[#7e57c2] text-white flex items-center justify-center shrink-0">
                <Crown className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#131722] dark:text-white flex items-center gap-1.5">
                  Войти как Администратор
                  <span className="text-[10px] px-1.5 py-0.2 rounded bg-[#2962ff] text-white">
                    Premium
                  </span>
                </div>
                <div className="text-[11px] text-[#787b86] truncate">
                  DimaCharon · Управление пользователями и API для ИИ
                </div>
              </div>
            </div>
          </button>

          <div className="p-2.5 rounded-lg bg-[#089981]/10 text-[#089981] text-[11px] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>
              Пароли хешируются перед сохранением. Администратор может сменить пароль в разделе «Кабинет → Безопасность».
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
