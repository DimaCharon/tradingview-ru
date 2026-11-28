import React, { useState } from 'react';
import { X, Search, Check, Plus, Sparkles, Sliders, Code2, Trash2 } from 'lucide-react';
import { OFFICIAL_STUDIES } from '../../data/studies';
import { PINE_SCRIPTS } from '../../data/ideas';
import { PINE_LAB_TEMPLATES } from '../../engine/pine/templates';
import { useApp } from '../../context/AppContext';

interface IndicatorsModalProps {
  open: boolean;
  onClose: () => void;
}

export const IndicatorsModal: React.FC<IndicatorsModalProps> = ({ open, onClose }) => {
  const {
    activePane,
    addStudyToActivePane,
    removeStudyFromActivePane,
    chartEngineMode,
    pineLayers,
    addPineLayer,
    removePineLayer,
    pushToast,
  } = useApp();

  const [tab, setTab] = useState<'pine-lab' | 'builtin' | 'community' | 'active'>(
    chartEngineMode === 'pine' ? 'pine-lab' : 'builtin'
  );
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('Все');

  if (!open) return null;

  const q = query.trim().toLowerCase();

  const filteredTemplates = PINE_LAB_TEMPLATES.filter(
    (t) =>
      !q ||
      t.name.toLowerCase().includes(q) ||
      t.description.toLowerCase().includes(q) ||
      t.badge.toLowerCase().includes(q)
  );

  const filteredStudies = OFFICIAL_STUDIES.filter((s) => {
    if (category !== 'Все' && s.category !== category) return false;
    if (!q) return true;
    return (
      s.nameRu.toLowerCase().includes(q) ||
      s.nameEn.toLowerCase().includes(q) ||
      s.description.toLowerCase().includes(q)
    );
  });

  const filteredPine = PINE_SCRIPTS.filter(
    (p) => !q || p.title.toLowerCase().includes(q) || p.description.toLowerCase().includes(q)
  );

  const toggleStudy = (id: string, label: string) => {
    if (activePane.studies.includes(id)) {
      removeStudyFromActivePane(id);
      pushToast('Индикатор удалён', label, 'info');
    } else {
      addStudyToActivePane(id);
      pushToast('Индикатор добавлен на виджет TV', label, 'success');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[780px] max-h-[82vh] bg-white dark:bg-[#1e222d] border border-[#e0e3eb] dark:border-[#2a2e39] rounded-xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-[#e0e3eb] dark:border-[#2a2e39] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[#2962ff]" />
            <h3 className="text-[16px] font-bold">Индикаторы, показатели и стратегии Pine®</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] text-[#787b86]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search */}
        <div className="px-5 py-2.5 border-b border-[#e0e3eb] dark:border-[#2a2e39] flex items-center gap-2.5">
          <Search className="w-4 h-4 text-[#787b86]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Поиск индикаторов и Pine-скриптов (EMA, Supertrend, RSI, MACD, Bollinger, FVG, VWAP…)"
            className="w-full bg-transparent text-[14px] outline-none placeholder-[#787b86]"
            autoFocus
          />
        </div>

        <div className="flex flex-1 min-h-0">
          {/* Left sidebar tabs */}
          <div className="w-[205px] shrink-0 border-r border-[#e0e3eb] dark:border-[#2a2e39] p-2 space-y-1 bg-[#f8f9fd] dark:bg-[#131722]/50">
            <button
              onClick={() => setTab('pine-lab')}
              className={`w-full text-left px-3 py-2 rounded-lg text-[13px] font-medium flex items-center gap-1.5 transition-colors ${
                tab === 'pine-lab'
                  ? 'bg-[#2962ff] text-white'
                  : 'hover:bg-[#e3e7f1] dark:hover:bg-[#2a2e39]'
              }`}
            >
              <Code2 className="w-3.5 h-3.5" /> Pine v6 (Для отладки)
            </button>
            <button
              onClick={() => setTab('community')}
              className={`w-full text-left px-3 py-2 rounded-lg text-[13px] font-medium flex items-center gap-1.5 transition-colors ${
                tab === 'community'
                  ? 'bg-[#2962ff] text-white'
                  : 'hover:bg-[#e3e7f1] dark:hover:bg-[#2a2e39]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" /> Скрипты сообщества
            </button>
            <button
              onClick={() => setTab('builtin')}
              className={`w-full text-left px-3 py-2 rounded-lg text-[13px] font-medium transition-colors ${
                tab === 'builtin'
                  ? 'bg-[#2962ff] text-white'
                  : 'hover:bg-[#e3e7f1] dark:hover:bg-[#2a2e39]'
              }`}
            >
              Технические TV ({OFFICIAL_STUDIES.length})
            </button>
            <button
              onClick={() => setTab('active')}
              className={`w-full text-left px-3 py-2 rounded-lg text-[13px] font-medium flex items-center justify-between transition-colors ${
                tab === 'active'
                  ? 'bg-[#2962ff] text-white'
                  : 'hover:bg-[#e3e7f1] dark:hover:bg-[#2a2e39]'
              }`}
            >
              <span>Активные слои</span>
              <span className="text-[11px] px-1.5 py-0.5 rounded-full bg-black/15">
                {pineLayers.length + activePane.studies.length}
              </span>
            </button>
          </div>

          {/* Right list */}
          <div className="flex-1 flex flex-col min-w-0">
            {tab === 'builtin' && (
              <div className="px-4 py-2 border-b border-[#e0e3eb] dark:border-[#2a2e39] flex items-center gap-1.5 overflow-x-auto tv-hide-scrollbar">
                {['Все', 'Трендовые', 'Осцилляторы', 'Объём', 'Волатильность'].map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setCategory(cat)}
                    className={`px-2.5 py-1 rounded-full text-[12px] font-medium whitespace-nowrap ${
                      category === cat
                        ? 'bg-[#131722] text-white dark:bg-white dark:text-[#131722]'
                        : 'bg-[#f0f3fa] dark:bg-[#2a2e39] text-[#6a6d78] dark:text-[#d1d4dc]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            )}

            <div className="flex-1 overflow-y-auto divide-y divide-[#e0e3eb]/50 dark:divide-[#2a2e39]/50">
              {tab === 'pine-lab' &&
                filteredTemplates.map((tpl) => (
                  <div
                    key={tpl.id}
                    onClick={() => {
                      addPineLayer(tpl.name, tpl.code);
                      onClose();
                    }}
                    className="px-4 py-3 flex items-center justify-between gap-3 cursor-pointer hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-[13px] font-bold flex items-center gap-2">
                        <span>{tpl.name}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#2962ff]/12 text-[#2962ff]">
                          {tpl.badge}
                        </span>
                      </div>
                      <div className="text-[12px] text-[#787b86] mt-0.5">{tpl.description}</div>
                    </div>
                    <button className="px-2.5 py-1 rounded-lg bg-[#2962ff] text-white text-[11px] font-semibold flex items-center gap-1 shrink-0">
                      <Plus className="w-3.5 h-3.5" /> Добавить
                    </button>
                  </div>
                ))}

              {tab === 'community' &&
                filteredPine.map((p) => (
                  <div
                    key={p.id}
                    onClick={() => {
                      addPineLayer(p.title, p.code);
                      onClose();
                    }}
                    className="px-4 py-3 flex items-center justify-between gap-3 cursor-pointer hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-[13px] font-bold flex items-center gap-2">
                        <span>{p.title}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#089981]/12 text-[#089981]">
                          {p.type}
                        </span>
                      </div>
                      <div className="text-[12px] text-[#787b86] mt-0.5">{p.description}</div>
                      <div className="text-[11px] text-[#787b86] mt-0.5">
                        от {p.author} · 🚀 {p.likes}
                      </div>
                    </div>
                    <button className="px-2.5 py-1 rounded-lg bg-[#2962ff] text-white text-[11px] font-semibold flex items-center gap-1 shrink-0">
                      <Plus className="w-3.5 h-3.5" /> В Pine Studio
                    </button>
                  </div>
                ))}

              {tab === 'builtin' &&
                filteredStudies.map((s) => {
                  const active = activePane.studies.includes(s.id);
                  return (
                    <div
                      key={s.id}
                      onClick={() => toggleStudy(s.id, s.nameRu)}
                      className="px-4 py-2.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold flex items-center gap-2">
                          <span>{s.nameRu}</span>
                          <span className="text-[11px] text-[#787b86] font-normal">
                            ({s.nameEn})
                          </span>
                        </div>
                        <div className="text-[11px] text-[#787b86] truncate">{s.description}</div>
                      </div>
                      <button
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 shrink-0 ${
                          active
                            ? 'bg-[#089981]/15 text-[#089981]'
                            : 'bg-[#f0f3fa] dark:bg-[#2a2e39] text-[#131722] dark:text-[#d1d4dc]'
                        }`}
                      >
                        {active ? (
                          <>
                            <Check className="w-3.5 h-3.5" /> Добавлен
                          </>
                        ) : (
                          <>
                            <Plus className="w-3.5 h-3.5" /> На виджет
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}

              {tab === 'active' && (
                <div className="p-3 space-y-2">
                  <div className="text-[11px] font-bold uppercase text-[#787b86] px-1">
                    Активные Pine Studio слои ({pineLayers.length})
                  </div>
                  {pineLayers.map((l) => (
                    <div
                      key={l.id}
                      className="px-3 py-2 rounded-lg bg-[#f8f9fd] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] flex items-center justify-between"
                    >
                      <span className="text-[13px] font-semibold">{l.name}</span>
                      {pineLayers.length > 1 && (
                        <button
                          onClick={() => removePineLayer(l.id)}
                          className="p-1 text-[#787b86] hover:text-[#f23645]"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                  {activePane.studies.length > 0 && (
                    <>
                      <div className="text-[11px] font-bold uppercase text-[#787b86] px-1 pt-2">
                        Виджет TV индикаторы ({activePane.studies.length})
                      </div>
                      {activePane.studies.map((sid) => {
                        const found = OFFICIAL_STUDIES.find((s) => s.id === sid);
                        return (
                          <div
                            key={sid}
                            className="px-3 py-2 rounded-lg bg-[#f8f9fd] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] flex items-center justify-between"
                          >
                            <span className="text-[13px] font-semibold">
                              {found?.nameRu || sid}
                            </span>
                            <button
                              onClick={() => removeStudyFromActivePane(sid)}
                              className="p-1 text-[#787b86] hover:text-[#f23645]"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        );
                      })}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
