import React, { useState, useRef } from 'react';
import {
  X,
  Search,
  Check,
  Plus,
  Sparkles,
  Sliders,
  Code2,
  Trash2,
  Eye,
  EyeOff,
  Settings,
  Copy,
  ArrowUp,
  ArrowDown,
  FolderHeart,
  Upload,
  Download,
  Pencil,
  Layers,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { OFFICIAL_STUDIES } from '../../data/studies';
import { PINE_SCRIPTS } from '../../data/ideas';
import { PINE_LAB_TEMPLATES } from '../../engine/pine/templates';
import { useApp } from '../../context/AppContext';

interface IndicatorsModalProps {
  open: boolean;
  onClose: () => void;
  onEditLayerCode?: (layerId: string) => void;
}

type ModalTab = 'active' | 'my' | 'templates' | 'community' | 'builtin';

export const IndicatorsModal: React.FC<IndicatorsModalProps> = ({
  open,
  onClose,
  onEditLayerCode,
}) => {
  const {
    activePane,
    addStudyToActivePane,
    removeStudyFromActivePane,
    pineLayers,
    pineResults,
    addPineLayer,
    removePineLayer,
    togglePineLayerVisible,
    reorderPineLayer,
    duplicatePineLayer,
    setActivePineLayerId,
    setPineSettingsLayerId,
    savedScripts,
    saveScriptToLibrary,
    createBlankScript,
    renameSavedScript,
    duplicateSavedScript,
    deleteSavedScript,
    pushToast,
  } = useApp();

  const [tab, setTab] = useState<ModalTab>('active');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('Все');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameVal, setRenameVal] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const q = query.trim().toLowerCase();

  const filteredSaved = savedScripts.filter(
    (s) => !q || s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q)
  );

  const filteredTemplates = PINE_LAB_TEMPLATES.filter(
    (t) =>
      !q ||
      t.name.toLowerCase().includes(q) ||
      t.description.toLowerCase().includes(q) ||
      t.badge.toLowerCase().includes(q)
  );

  const filteredPine = PINE_SCRIPTS.filter(
    (p) => !q || p.title.toLowerCase().includes(q) || p.description.toLowerCase().includes(q)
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

  const handleImportPine = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const code = String(reader.result || '');
      if (!code.trim()) return;
      const baseName = file.name.replace(/\.(pine|txt)$/i, '');
      const saved = saveScriptToLibrary(baseName, code);
      addPineLayer(saved.name, saved.code, saved.id);
      setTab('active');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const downloadScript = (name: string, code: string) => {
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${name.replace(/[^a-zA-Zа-яА-Я0-9_-]/g, '_')}.pine`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const toggleStudy = (id: string, label: string) => {
    if (activePane.studies.includes(id)) {
      removeStudyFromActivePane(id);
      pushToast('Индикатор удалён', label, 'info');
    } else {
      addStudyToActivePane(id);
      pushToast('Индикатор добавлен на виджет TV', label, 'success');
    }
  };

  const navTabs: { id: ModalTab; label: string; count?: number; icon: React.ReactNode }[] = [
    { id: 'active', label: 'На графике', count: pineLayers.length, icon: <Layers className="w-3.5 h-3.5" /> },
    { id: 'my', label: 'Мои скрипты', count: savedScripts.length, icon: <FolderHeart className="w-3.5 h-3.5" /> },
    { id: 'templates', label: 'Шаблоны v6', count: PINE_LAB_TEMPLATES.length, icon: <Code2 className="w-3.5 h-3.5" /> },
    { id: 'community', label: 'Сообщество', icon: <Sparkles className="w-3.5 h-3.5" /> },
    { id: 'builtin', label: 'Технические TV', icon: <Sliders className="w-3.5 h-3.5" /> },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-end md:items-center justify-center md:p-4"
      onClick={onClose}
    >
      <div
        className="w-full md:max-w-[840px] h-[90dvh] md:h-auto md:max-h-[84vh] bg-white dark:bg-[#1e222d] border-t md:border border-[#e0e3eb] dark:border-[#2a2e39] rounded-t-2xl md:rounded-xl shadow-2xl flex flex-col overflow-hidden pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile grab bar */}
        <div className="md:hidden flex justify-center pt-2 pb-0.5">
          <div className="w-10 h-1 rounded-full bg-[#787b86]/40" />
        </div>

        {/* Header */}
        <div className="px-4 md:px-5 py-3 border-b border-[#e0e3eb] dark:border-[#2a2e39] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Sliders className="w-4 h-4 text-[#2962ff] shrink-0" />
            <h3 className="text-[15px] md:text-[16px] font-bold truncate">
              Управление индикаторами и Pine® скриптами
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] text-[#787b86]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search + Quick New Script CTA */}
        <div className="px-4 md:px-5 py-2.5 border-b border-[#e0e3eb] dark:border-[#2a2e39] flex items-center gap-2">
          <Search className="w-4 h-4 text-[#787b86] shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Поиск среди моих скриптов, шаблонов и индикаторов…"
            className="w-full bg-transparent text-[15px] md:text-[14px] outline-none placeholder-[#787b86]"
          />
          {query && (
            <button onClick={() => setQuery('')} className="p-1 text-[#787b86]">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Mobile Horizontal Tabs Bar */}
        <div className="md:hidden flex items-center gap-1 px-3 py-2 border-b border-[#e0e3eb] dark:border-[#2a2e39] overflow-x-auto tv-hide-scrollbar bg-[#f8f9fd] dark:bg-[#131722]/60 shrink-0">
          {navTabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                tab === t.id
                  ? 'bg-[#2962ff] text-white'
                  : 'bg-white dark:bg-[#1e222d] border border-[#e0e3eb] dark:border-[#2a2e39] text-[#6a6d78] dark:text-[#d1d4dc]'
              }`}
            >
              {t.icon}
              {t.label}
              {t.count !== undefined && (
                <span className="text-[10px] opacity-80">({t.count})</span>
              )}
            </button>
          ))}
        </div>

        <div className="flex flex-1 min-h-0">
          {/* Desktop Left Sidebar Tabs */}
          <div className="hidden md:flex flex-col w-[210px] shrink-0 border-r border-[#e0e3eb] dark:border-[#2a2e39] p-2 space-y-1 bg-[#f8f9fd] dark:bg-[#131722]/50">
            {navTabs.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`w-full text-left px-3 py-2.5 rounded-lg text-[13px] font-medium flex items-center justify-between gap-1.5 transition-colors ${
                  tab === t.id
                    ? 'bg-[#2962ff] text-white font-semibold'
                    : 'hover:bg-[#e3e7f1] dark:hover:bg-[#2a2e39]'
                }`}
              >
                <span className="flex items-center gap-2">
                  {t.icon}
                  {t.label}
                </span>
                {t.count !== undefined && (
                  <span
                    className={`text-[11px] px-1.5 py-0.5 rounded-full ${
                      tab === t.id ? 'bg-white/20' : 'bg-black/10 dark:bg-white/10'
                    }`}
                  >
                    {t.count}
                  </span>
                )}
              </button>
            ))}

            <div className="pt-3 mt-auto border-t border-[#e0e3eb] dark:border-[#2a2e39] space-y-1.5">
              <button
                onClick={() => {
                  createBlankScript('indicator');
                  onClose();
                  onEditLayerCode?.('');
                }}
                className="w-full py-2 px-3 rounded-lg bg-[#089981]/12 hover:bg-[#089981]/20 text-[#089981] text-xs font-bold flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" /> Новый индикатор
              </button>
              <button
                onClick={() => {
                  createBlankScript('strategy');
                  onClose();
                  onEditLayerCode?.('');
                }}
                className="w-full py-2 px-3 rounded-lg bg-[#2962ff]/12 hover:bg-[#2962ff]/20 text-[#2962ff] text-xs font-bold flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" /> Новая стратегия
              </button>
            </div>
          </div>

          {/* Right Content Area */}
          <div className="flex-1 flex flex-col min-w-0 min-h-0">
            {/* TAB 1: ACTIVE LAYERS ON CHART (Object Tree) */}
            {tab === 'active' && (
              <div className="flex-1 overflow-y-auto p-3 md:p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                  <div className="text-xs font-bold text-[#787b86] uppercase">
                    Слои индикаторов на графике ({pineLayers.length})
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => {
                        createBlankScript('indicator');
                        onClose();
                        onEditLayerCode?.('');
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-[#089981] text-white text-xs font-semibold flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> Новый индикатор
                    </button>
                    <button
                      onClick={() => setTab('templates')}
                      className="px-2.5 py-1.5 rounded-lg bg-[#2962ff] text-white text-xs font-semibold flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> Из шаблонов
                    </button>
                  </div>
                </div>

                {pineLayers.map((layer, idx) => {
                  const res = pineResults[layer.id];
                  const hasOverrides = Object.keys(layer.inputOverrides || {}).length > 0;
                  return (
                    <div
                      key={layer.id}
                      className={`p-3 rounded-xl border transition-all ${
                        layer.visible
                          ? 'bg-[#f8f9fd] dark:bg-[#131722] border-[#e0e3eb] dark:border-[#2a2e39]'
                          : 'bg-[#f8f9fd]/50 dark:bg-[#131722]/40 border-[#e0e3eb]/50 dark:border-[#2a2e39]/50 opacity-65'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {res?.ok ? (
                              <CheckCircle2 className="w-4 h-4 text-[#089981] shrink-0" />
                            ) : (
                              <AlertTriangle className="w-4 h-4 text-[#f23645] shrink-0" />
                            )}
                            <span className="text-[13px] md:text-[14px] font-bold truncate">
                              {res?.title || layer.name}
                            </span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#2962ff]/12 text-[#2962ff] font-semibold">
                              {res?.scriptType === 'strategy'
                                ? 'Стратегия'
                                : res?.overlay
                                ? 'Наложение'
                                : 'Подграфик'}
                            </span>
                            {hasOverrides && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#ff9800]/15 text-[#ff9800] font-semibold">
                                Тюнинг
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#787b86] mt-1 flex flex-wrap items-center gap-2">
                            <span>Параметров: {res?.inputs.length ?? 0}</span>
                            <span>Линий: {res?.plots.length ?? 0}</span>
                            {res?.backtest && (
                              <span
                                className={`font-bold ${
                                  res.backtest.netProfitPct >= 0
                                    ? 'text-[#089981]'
                                    : 'text-[#f23645]'
                                }`}
                              >
                                Прибыль: {res.backtest.netProfitPct >= 0 ? '+' : ''}
                                {res.backtest.netProfitPct.toFixed(2)}% ({res.backtest.totalTrades}{' '}
                                сд.)
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Reorder Up/Down */}
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            onClick={() => reorderPineLayer(layer.id, 'up')}
                            disabled={idx === 0}
                            className="p-1.5 rounded hover:bg-[#e3e7f1] dark:hover:bg-[#2a2e39] disabled:opacity-25"
                            title="Выше"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => reorderPineLayer(layer.id, 'down')}
                            disabled={idx === pineLayers.length - 1}
                            className="p-1.5 rounded hover:bg-[#e3e7f1] dark:hover:bg-[#2a2e39] disabled:opacity-25"
                            title="Ниже"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Tactile Action Row */}
                      <div className="flex flex-wrap items-center gap-1.5 mt-2.5 pt-2.5 border-t border-[#e0e3eb]/70 dark:border-[#2a2e39]/70">
                        <button
                          onClick={() => togglePineLayerVisible(layer.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#1e222d] border border-[#e0e3eb] dark:border-[#2a2e39] text-xs font-medium flex items-center gap-1.5"
                        >
                          {layer.visible ? (
                            <>
                              <EyeOff className="w-3.5 h-3.5 text-[#787b86]" /> Скрыть
                            </>
                          ) : (
                            <>
                              <Eye className="w-3.5 h-3.5 text-[#2962ff]" /> Показать
                            </>
                          )}
                        </button>

                        <button
                          onClick={() => {
                            setActivePineLayerId(layer.id);
                            setPineSettingsLayerId(layer.id);
                            onClose();
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#1e222d] border border-[#e0e3eb] dark:border-[#2a2e39] hover:border-[#2962ff] text-xs font-semibold flex items-center gap-1.5"
                        >
                          <Settings className="w-3.5 h-3.5 text-[#2962ff]" /> Параметры
                        </button>

                        <button
                          onClick={() => {
                            setActivePineLayerId(layer.id);
                            onClose();
                            onEditLayerCode?.(layer.id);
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-[#2962ff] text-white text-xs font-semibold flex items-center gap-1.5"
                        >
                          <Code2 className="w-3.5 h-3.5" /> Редактировать код
                        </button>

                        <button
                          onClick={() => duplicatePineLayer(layer.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#1e222d] border border-[#e0e3eb] dark:border-[#2a2e39] text-xs font-medium flex items-center gap-1"
                          title="Клонировать слой (для сравнения параметров)"
                        >
                          <Copy className="w-3.5 h-3.5" /> Клон
                        </button>

                        {pineLayers.length > 1 && (
                          <button
                            onClick={() => removePineLayer(layer.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#f23645]/10 text-[#f23645] text-xs font-semibold flex items-center gap-1 ml-auto"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Удалить
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* TAB 2: MY PERSONAL SAVED SCRIPTS ("Мои скрипты") */}
            {tab === 'my' && (
              <div className="flex-1 flex flex-col min-h-0">
                <div className="px-4 py-2.5 border-b border-[#e0e3eb] dark:border-[#2a2e39] flex flex-wrap items-center gap-2 bg-[#f8f9fd] dark:bg-[#181c27]">
                  <button
                    onClick={() => {
                      createBlankScript('indicator');
                      onClose();
                      onEditLayerCode?.('');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#089981] hover:bg-[#067a67] text-white text-xs font-semibold flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Новый индикатор
                  </button>
                  <button
                    onClick={() => {
                      createBlankScript('strategy');
                      onClose();
                      onEditLayerCode?.('');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#2962ff] hover:bg-[#1e53e5] text-white text-xs font-semibold flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Новая стратегия
                  </button>
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#1e222d] border border-[#e0e3eb] dark:border-[#2a2e39] text-xs font-semibold flex items-center gap-1"
                  >
                    <Upload className="w-3.5 h-3.5" /> Импорт .pine
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pine,.txt"
                    onChange={handleImportPine}
                    className="hidden"
                  />
                </div>

                <div className="flex-1 overflow-y-auto divide-y divide-[#e0e3eb]/50 dark:divide-[#2a2e39]/50">
                  {filteredSaved.length === 0 ? (
                    <div className="p-8 text-center text-xs text-[#787b86]">
                      У вас пока нет сохранённых скриптов по этому запросу. Создайте новый или сохраните любой скрипт в Редакторе Pine!
                    </div>
                  ) : (
                    filteredSaved.map((sc) => (
                      <div
                        key={sc.id}
                        className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-[#f0f3fa]/60 dark:hover:bg-[#2a2e39]/40"
                      >
                        <div className="min-w-0 flex-1">
                          {renamingId === sc.id ? (
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={renameVal}
                                onChange={(e) => setRenameVal(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    renameSavedScript(sc.id, renameVal);
                                    setRenamingId(null);
                                  }
                                }}
                                className="h-8 px-2 rounded bg-white dark:bg-[#131722] border border-[#2962ff] text-xs flex-1"
                                autoFocus
                              />
                              <button
                                onClick={() => {
                                  renameSavedScript(sc.id, renameVal);
                                  setRenamingId(null);
                                }}
                                className="px-2.5 h-8 rounded bg-[#2962ff] text-white text-xs font-semibold"
                              >
                                OK
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2">
                              <span className="text-[13px] font-bold truncate">{sc.name}</span>
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#2962ff]/12 text-[#2962ff] font-semibold">
                                {sc.scriptType === 'strategy' ? 'Стратегия' : 'Индикатор'}
                              </span>
                            </div>
                          )}
                          <div className="text-[11px] text-[#787b86] mt-0.5">
                            Изменён:{' '}
                            {new Date(sc.updatedAt).toLocaleString('ru-RU', {
                              day: '2-digit',
                              month: '2-digit',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}{' '}
                            · {sc.code.split('\n').length} строк
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1 shrink-0">
                          <button
                            onClick={() => {
                              const id = addPineLayer(sc.name, sc.code, sc.id);
                              onClose();
                              onEditLayerCode?.(id);
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-[#2962ff] text-white text-xs font-semibold flex items-center gap-1"
                          >
                            <Plus className="w-3.5 h-3.5" /> На график и в код
                          </button>
                          <button
                            onClick={() => {
                              setRenamingId(sc.id);
                              setRenameVal(sc.name);
                            }}
                            className="p-1.5 rounded-lg hover:bg-[#e3e7f1] dark:hover:bg-[#2a2e39] text-[#787b86]"
                            title="Переименовать"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => duplicateSavedScript(sc.id)}
                            className="p-1.5 rounded-lg hover:bg-[#e3e7f1] dark:hover:bg-[#2a2e39] text-[#787b86]"
                            title="Дублировать"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => downloadScript(sc.name, sc.code)}
                            className="p-1.5 rounded-lg hover:bg-[#e3e7f1] dark:hover:bg-[#2a2e39] text-[#787b86]"
                            title="Скачать .pine"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => deleteSavedScript(sc.id)}
                            className="p-1.5 rounded-lg hover:bg-[#f23645]/15 text-[#787b86] hover:text-[#f23645]"
                            title="Удалить"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* TAB 3: VERIFIED PINE V6 TEMPLATES */}
            {tab === 'templates' && (
              <div className="flex-1 overflow-y-auto divide-y divide-[#e0e3eb]/50 dark:divide-[#2a2e39]/50">
                {filteredTemplates.map((tpl) => (
                  <div
                    key={tpl.id}
                    onClick={() => {
                      addPineLayer(tpl.name, tpl.code);
                      onClose();
                    }}
                    className="px-4 py-3 flex items-center justify-between gap-3 cursor-pointer hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-[13px] font-bold flex flex-wrap items-center gap-2">
                        <span>{tpl.name}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#2962ff]/12 text-[#2962ff]">
                          {tpl.badge}
                        </span>
                      </div>
                      <div className="text-[12px] text-[#787b86] mt-0.5">{tpl.description}</div>
                    </div>
                    <button className="px-3 py-1.5 rounded-lg bg-[#2962ff] text-white text-xs font-semibold flex items-center gap-1 shrink-0">
                      <Plus className="w-3.5 h-3.5" /> Добавить
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* TAB 4: COMMUNITY SCRIPTS */}
            {tab === 'community' && (
              <div className="flex-1 overflow-y-auto divide-y divide-[#e0e3eb]/50 dark:divide-[#2a2e39]/50">
                {filteredPine.map((p) => (
                  <div
                    key={p.id}
                    onClick={() => {
                      addPineLayer(p.title, p.code);
                      onClose();
                    }}
                    className="px-4 py-3 flex items-center justify-between gap-3 cursor-pointer hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39]"
                  >
                    <div className="min-w-0">
                      <div className="text-[13px] font-bold flex flex-wrap items-center gap-2">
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
                    <button className="px-3 py-1.5 rounded-lg bg-[#2962ff] text-white text-xs font-semibold flex items-center gap-1 shrink-0">
                      <Plus className="w-3.5 h-3.5" /> В график
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* TAB 5: OFFICIAL TV EMBED STUDIES */}
            {tab === 'builtin' && (
              <div className="flex-1 flex flex-col min-h-0">
                <div className="px-4 py-2 border-b border-[#e0e3eb] dark:border-[#2a2e39] flex items-center gap-1.5 overflow-x-auto tv-hide-scrollbar shrink-0">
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
                <div className="flex-1 overflow-y-auto divide-y divide-[#e0e3eb]/50 dark:divide-[#2a2e39]/50">
                  {filteredStudies.map((s) => {
                    const active = activePane.studies.includes(s.id);
                    return (
                      <div
                        key={s.id}
                        onClick={() => toggleStudy(s.id, s.nameRu)}
                        className="px-4 py-2.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39]"
                      >
                        <div className="min-w-0">
                          <div className="text-[13px] font-semibold flex items-center gap-2">
                            <span>{s.nameRu}</span>
                            <span className="text-[11px] text-[#787b86] font-normal hidden sm:inline">
                              ({s.nameEn})
                            </span>
                          </div>
                          <div className="text-[11px] text-[#787b86] truncate">{s.description}</div>
                        </div>
                        <button
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 shrink-0 ${
                            active
                              ? 'bg-[#089981]/15 text-[#089981]'
                              : 'bg-[#f0f3fa] dark:bg-[#2a2e39] text-[#131722] dark:text-[#d1d4dc]'
                          }`}
                        >
                          {active ? (
                            <>
                              <Check className="w-3.5 h-3.5" /> Активен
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
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
