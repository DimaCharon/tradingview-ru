import React, { useState } from 'react';
import { X, AlertCircle, Lock, Mail, User as UserIcon } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { TVLogo } from './TVLogo';

export const AuthModal: React.FC = () => {
  const { authOpen, setAuthOpen, loginWithCredentials, registerAccount } = useApp();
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
        className="w-full max-w-[420px] bg-white dark:bg-[#1e222d] border-t sm:border border-[#e0e3eb] dark:border-[#2a2e39] rounded-t-2xl sm:rounded-2xl shadow-2xl p-5 sm:p-6 relative pb-safe max-h-[92dvh] overflow-y-auto"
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
            {mode === 'login' ? 'Вход в аккаунт' : 'Регистрация'}
          </h2>
          <p className="text-[13px] text-[#6a6d78] dark:text-[#787b86] mt-1">
            {mode === 'login'
              ? 'Войдите, чтобы синхронизировать графики, скрипты, оповещения и демо-счёт.'
              : 'Создайте аккаунт трейдера для работы с графиками, индикаторами и демо-счётом.'}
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
                  placeholder="Введите логин или email"
                  autoComplete="username"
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
                    placeholder="Ваш логин"
                    autoComplete="username"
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
                    placeholder="name@example.com"
                    autoComplete="email"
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
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                className="w-full h-10 pl-9 pr-3 rounded-lg bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] text-[14px] outline-none focus:border-[#2962ff]"
                required
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full h-11 rounded-lg bg-[#2962ff] hover:bg-[#1e53e5] text-white font-semibold text-[14px] transition-colors mt-1"
          >
            {mode === 'login' ? 'Войти в аккаунт' : 'Создать аккаунт'}
          </button>
        </form>
      </div>
    </div>
  );
};
