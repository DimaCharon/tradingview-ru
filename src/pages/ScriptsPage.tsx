import React, { useState } from 'react';
import { Code2, LineChart, Copy, Check, CheckCircle2 } from 'lucide-react';
import { PINE_SCRIPTS } from '../data/ideas';
import { PINE_LAB_TEMPLATES } from '../engine/pine/templates';
import { useApp } from '../context/AppContext';

export const ScriptsPage: React.FC = () => {
  const { openScriptInPineLab, savedScripts, pushToast } = useApp();

  const allScripts = [
    ...savedScripts.map((s) => ({
      id: s.id,
      title: `★ ${s.name}`,
      author: 'Мои скрипты',
      type: s.scriptType === 'strategy' ? 'Моя стратегия' : 'Мой индикатор',
      likes: 0,
      description: `Сохранён ${new Date(s.updatedAt).toLocaleString('ru-RU')} — готов к редактированию в Pine IDE.`,
      code: s.code,
    })),
    ...PINE_LAB_TEMPLATES.map((t) => ({
      id: t.id,
      title: t.name,
      author: 'Pine Lab Verified',
      type: t.badge,
      likes: 1420,
      description: t.description,
      code: t.code,
    })),
    ...PINE_SCRIPTS.map((s) => ({
      id: s.id,
      title: s.title,
      author: s.author,
      type: s.type,
      likes: s.likes,
      description: s.description,
      code: s.code,
    })),
  ];

  const [selected, setSelected] = useState(allScripts[0]);
  const [copied, setCopied] = useState(false);

  const copyCode = () => {
    navigator.clipboard?.writeText(selected.code).catch(() => {});
    setCopied(true);
    pushToast('Код Pine v6 скопирован для TradingView', selected.title, 'success');
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] sm:text-[32px] font-bold">
            Скрипты, индикаторы и стратегии Pine Script® v6
          </h1>
          <p className="text-[14px] text-[#6a6d78] dark:text-[#787b86]">
            Открывайте любой скрипт в Pine Studio, оттачивайте параметры и бэктестите на реальных свечах — готовый код работает в официальном TradingView без правок.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#089981]/12 text-[#089981] text-xs font-bold">
          <CheckCircle2 className="w-4 h-4" /> 100% совместимость с TradingView Pine Editor
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left list */}
        <div className="lg:col-span-5 space-y-3 max-h-[700px] overflow-y-auto pr-1">
          {allScripts.map((sc) => {
            const active = selected.id === sc.id;
            return (
              <div
                key={sc.id}
                onClick={() => setSelected(sc)}
                className={`p-4 rounded-2xl border cursor-pointer transition-all space-y-2 ${
                  active
                    ? 'border-[#2962ff] bg-[#2962ff]/5 dark:bg-[#2962ff]/12'
                    : 'border-[#e0e3eb] dark:border-[#2a2e39] bg-white dark:bg-[#161a25] hover:border-[#2962ff]/50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="px-2 py-0.5 rounded bg-[#2962ff]/12 text-[#2962ff] text-[11px] font-bold inline-flex items-center gap-1">
                    <Code2 className="w-3 h-3" /> {sc.type}
                  </span>
                  <span className="text-[12px] text-[#787b86]">🚀 {sc.likes}</span>
                </div>
                <h3 className="text-[15px] font-bold">{sc.title}</h3>
                <p className="text-[12px] text-[#6a6d78] dark:text-[#787b86]">{sc.description}</p>
                <div className="text-[11px] text-[#787b86]">от {sc.author}</div>
              </div>
            );
          })}
        </div>

        {/* Right code preview */}
        <div className="lg:col-span-7 rounded-2xl border border-[#e0e3eb] dark:border-[#2a2e39] bg-white dark:bg-[#131722] overflow-hidden flex flex-col">
          <div className="p-4 border-b border-[#e0e3eb] dark:border-[#2a2e39] flex items-center justify-between flex-wrap gap-2">
            <div>
              <h2 className="text-[17px] font-bold">{selected.title}</h2>
              <div className="text-[12px] text-[#787b86]">
                Автор: {selected.author} · Тип: {selected.type} · Pine Script® v6
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={copyCode}
                className="h-9 px-3 rounded-lg border border-[#e0e3eb] dark:border-[#2a2e39] text-[12px] font-semibold flex items-center gap-1.5 hover:border-[#2962ff]"
              >
                {copied ? <Check className="w-4 h-4 text-[#089981]" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Скопировано' : 'Копировать для TV'}
              </button>
              <button
                onClick={() => openScriptInPineLab(selected.title, selected.code)}
                className="h-9 px-4 rounded-lg bg-[#2962ff] hover:bg-[#1e53e5] text-white text-[12px] font-semibold flex items-center gap-1.5"
              >
                <LineChart className="w-4 h-4" /> Отточить в Pine Studio
              </button>
            </div>
          </div>

          <pre className="flex-1 p-5 bg-[#0d111a] text-[#d1d4dc] font-mono text-[13px] leading-relaxed overflow-x-auto m-0">
            <code>{selected.code}</code>
          </pre>
        </div>
      </div>
    </div>
  );
};
