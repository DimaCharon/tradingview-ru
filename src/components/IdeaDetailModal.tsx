import React, { useState } from 'react';
import { X, Rocket, MessageSquare, LineChart, Send } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { TradingViewWidget } from './TradingViewWidget';
import { SymbolLogo } from './SymbolLogo';
import { getWidgetChartSymbol } from '../utils/format';

export const IdeaDetailModal: React.FC = () => {
  const {
    selectedIdea,
    setSelectedIdea,
    ideas,
    toggleIdeaLike,
    addIdeaComment,
    openChart,
    theme,
  } = useApp();
  const [commentText, setCommentText] = useState('');

  if (!selectedIdea) return null;

  const liveIdea = ideas.find((i) => i.id === selectedIdea.id) || selectedIdea;

  const handleComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    addIdeaComment(liveIdea.id, commentText.trim());
    setCommentText('');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5"
      onClick={() => setSelectedIdea(null)}
    >
      <div
        className="w-full max-w-[940px] max-h-[90vh] bg-white dark:bg-[#1e222d] border border-[#e0e3eb] dark:border-[#2a2e39] rounded-2xl shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <div className="px-5 py-3.5 border-b border-[#e0e3eb] dark:border-[#2a2e39] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <SymbolLogo
              fullSymbol={liveIdea.symbol}
              logoid={liveIdea.logoid}
              baseLogoid={liveIdea.baseLogoid}
              currencyLogoid={liveIdea.currencyLogoid}
              size={30}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-bold text-[14px]">{liveIdea.symbol}</span>
                <span className="text-[11px] px-1.5 py-0.5 rounded bg-[#f0f3fa] dark:bg-[#2a2e39] font-semibold">
                  {liveIdea.timeframe}
                </span>
                {liveIdea.direction === 'long' && (
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-[#089981]/15 text-[#089981]">
                    Длинные
                  </span>
                )}
                {liveIdea.direction === 'short' && (
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-[#f23645]/15 text-[#f23645]">
                    Короткие
                  </span>
                )}
              </div>
              <div className="text-[12px] text-[#787b86]">
                от <span className="font-semibold text-[#131722] dark:text-white">{liveIdea.author}</span> · {liveIdea.publishedAt}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => {
                setSelectedIdea(null);
                openChart(liveIdea.symbol);
              }}
              className="px-3.5 h-8 rounded-lg bg-[#2962ff] hover:bg-[#1e53e5] text-white text-[12px] font-semibold flex items-center gap-1.5"
            >
              <LineChart className="w-3.5 h-3.5" /> Открыть на Суперграфике
            </button>
            <button
              onClick={() => setSelectedIdea(null)}
              className="p-1.5 rounded-lg hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] text-[#787b86]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="overflow-y-auto p-5 space-y-5">
          <h2 className="text-[20px] sm:text-[22px] font-bold leading-snug">{liveIdea.title}</h2>

          {/* Official Live TradingView Chart for this idea's ticker */}
          <div className="w-full h-[380px] rounded-xl overflow-hidden border border-[#e0e3eb] dark:border-[#2a2e39]">
            <TradingViewWidget
              widget="advanced-chart"
              config={{
                autosize: true,
                symbol: getWidgetChartSymbol(liveIdea.symbol),
                interval: liveIdea.timeframe === '1ч' ? '60' : liveIdea.timeframe === '4ч' ? '240' : 'D',
                timezone: 'Europe/Moscow',
                theme: theme,
                style: '1',
                locale: 'ru',
                allow_symbol_change: false,
                hide_side_toolbar: true,
                hide_top_toolbar: false,
                support_host: 'https://www.tradingview.com',
              }}
            />
          </div>

          {/* Full analysis text */}
          <div className="text-[14px] leading-relaxed whitespace-pre-line text-[#131722] dark:text-[#d1d4dc]">
            {liveIdea.fullText}
          </div>

          {/* Actions */}
          <div className="flex items-center gap-3 pt-2 border-t border-[#e0e3eb] dark:border-[#2a2e39]">
            <button
              onClick={() => toggleIdeaLike(liveIdea.id)}
              className={`px-4 h-9 rounded-full text-[13px] font-semibold flex items-center gap-1.5 border transition-colors ${
                liveIdea.likedByMe
                  ? 'bg-[#2962ff] text-white border-[#2962ff]'
                  : 'border-[#e0e3eb] dark:border-[#2a2e39] hover:border-[#2962ff]'
              }`}
            >
              <Rocket className="w-4 h-4" />
              Поддержать ({liveIdea.likes})
            </button>
            <span className="text-[13px] text-[#787b86] flex items-center gap-1.5">
              <MessageSquare className="w-4 h-4" /> {liveIdea.comments.length} комментариев
            </span>
          </div>

          {/* Comments */}
          <div className="space-y-3">
            <h4 className="text-[14px] font-bold">Комментарии</h4>
            <form onSubmit={handleComment} className="flex gap-2">
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Написать комментарий..."
                className="flex-1 h-10 px-3.5 rounded-lg bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] text-[13px] outline-none focus:border-[#2962ff]"
              />
              <button
                type="submit"
                className="px-4 h-10 rounded-lg bg-[#2962ff] hover:bg-[#1e53e5] text-white text-[13px] font-semibold flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" /> Отправить
              </button>
            </form>

            {liveIdea.comments.length === 0 ? (
              <div className="text-[13px] text-[#787b86] py-2">Комментариев пока нет. Будьте первым!</div>
            ) : (
              <div className="space-y-2.5">
                {liveIdea.comments.map((c) => (
                  <div
                    key={c.id}
                    className="p-3 rounded-lg bg-[#f8f9fd] dark:bg-[#131722] border border-[#e0e3eb]/60 dark:border-[#2a2e39]/60"
                  >
                    <div className="flex items-center justify-between text-[12px] mb-1">
                      <span className="font-bold">{c.author}</span>
                      <span className="text-[#787b86]">{c.time}</span>
                    </div>
                    <p className="text-[13px]">{c.text}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
