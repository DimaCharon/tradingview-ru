import React, { useState } from 'react';
import { Search, Rocket, MessageSquare, Plus, Play } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { SymbolLogo } from '../components/SymbolLogo';

export const IdeasPage: React.FC = () => {
  const { ideas, toggleIdeaLike, setSelectedIdea, setPublishIdeaOpen } = useApp();
  const [cat, setCat] = useState<string>('all');
  const [query, setQuery] = useState('');

  const list = ideas.filter((i) => {
    if (cat === 'editors' && !i.editorsPick) return false;
    if (cat !== 'all' && cat !== 'editors' && i.category !== cat) return false;
    if (query.trim()) {
      const q = query.toLowerCase();
      return (
        i.title.toLowerCase().includes(q) ||
        i.symbol.toLowerCase().includes(q) ||
        i.author.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-[28px] sm:text-[32px] font-bold">Торговые идеи сообщества</h1>
          <p className="text-[14px] text-[#6a6d78] dark:text-[#787b86]">
            Аналитика, разборы графиков и торговые планы трейдеров со всего мира.
          </p>
        </div>
        <button
          onClick={() => setPublishIdeaOpen(true)}
          className="h-10 px-5 rounded-full bg-[#2962ff] hover:bg-[#1e53e5] text-white text-[13px] font-bold flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> Опубликовать идею
        </button>
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto tv-hide-scrollbar">
          {[
            { id: 'all', label: 'Все идеи' },
            { id: 'editors', label: 'Выбор редакции' },
            { id: 'stocks-ru', label: 'Акции России' },
            { id: 'stocks-us', label: 'Акции США' },
            { id: 'crypto', label: 'Криптовалюты' },
            { id: 'forex', label: 'Форекс' },
            { id: 'futures', label: 'Фьючерсы' },
          ].map((c) => (
            <button
              key={c.id}
              onClick={() => setCat(c.id)}
              className={`px-3.5 py-1.5 rounded-full text-[13px] font-semibold whitespace-nowrap ${
                cat === c.id
                  ? 'bg-[#131722] text-white dark:bg-white dark:text-[#131722]'
                  : 'bg-[#f0f3fa] dark:bg-[#1e222d]'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-[260px]">
          <Search className="w-4 h-4 text-[#787b86] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Поиск идей или тикера..."
            className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#f0f3fa] dark:bg-[#1e222d] border border-[#e0e3eb] dark:border-[#2a2e39] text-[13px] outline-none"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {list.map((idea) => {
          const isUp = idea.direction === 'long';
          const isDown = idea.direction === 'short';
          return (
            <article
              key={idea.id}
              onClick={() => setSelectedIdea(idea)}
              className="group rounded-2xl border border-[#e0e3eb] dark:border-[#2a2e39] bg-white dark:bg-[#161a25] hover:border-[#2962ff] transition-all cursor-pointer overflow-hidden flex flex-col"
            >
              <div className="h-[160px] bg-gradient-to-br from-[#131722] via-[#1c2336] to-[#131722] p-4 flex flex-col justify-between relative">
                <svg viewBox="0 0 260 90" className="absolute inset-x-0 bottom-0 w-full h-[95px] opacity-35" preserveAspectRatio="none">
                  <path
                    d={
                      isDown
                        ? 'M0,20 L40,30 L75,24 L115,48 L155,40 L205,72 L260,82'
                        : 'M0,74 L40,62 L75,68 L115,42 L155,48 L205,22 L260,12'
                    }
                    fill="none"
                    stroke={isDown ? '#f23645' : '#089981'}
                    strokeWidth="3"
                  />
                </svg>
                <div className="flex items-center justify-between z-10">
                  <div className="flex items-center gap-2 bg-black/50 backdrop-blur px-2.5 py-1 rounded-lg">
                    <SymbolLogo
                      fullSymbol={idea.symbol}
                      logoid={idea.logoid}
                      baseLogoid={idea.baseLogoid}
                      currencyLogoid={idea.currencyLogoid}
                      size={20}
                    />
                    <span className="text-white text-[13px] font-bold">{idea.symbol}</span>
                    <span className="text-[#9598a1] text-[11px]">{idea.timeframe}</span>
                  </div>
                  {idea.direction !== 'neutral' && (
                    <span
                      className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                        isUp ? 'bg-[#089981] text-white' : 'bg-[#f23645] text-white'
                      }`}
                    >
                      {isUp ? 'Длинные' : 'Короткие'}
                    </span>
                  )}
                </div>
                <div className="flex justify-between items-center z-10">
                  {idea.editorsPick ? (
                    <span className="px-2 py-0.5 rounded bg-[#2962ff] text-white text-[10px] font-bold">
                      Выбор редакции
                    </span>
                  ) : (
                    <span />
                  )}
                  {idea.videoDuration && (
                    <span className="px-2 py-0.5 rounded bg-black/70 text-white text-[11px] flex items-center gap-1">
                      <Play className="w-3 h-3 fill-white" /> {idea.videoDuration}
                    </span>
                  )}
                </div>
              </div>

              <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                <div className="space-y-2">
                  <h3 className="text-[16px] font-bold leading-snug group-hover:text-[#2962ff] transition-colors">
                    {idea.title}
                  </h3>
                  <p className="text-[13px] text-[#6a6d78] dark:text-[#787b86] line-clamp-3">
                    {idea.summary}
                  </p>
                </div>

                <div className="pt-3 border-t border-[#e0e3eb]/60 dark:border-[#2a2e39]/60 flex items-center justify-between text-[12px] text-[#787b86]">
                  <div>
                    от <strong className="text-[#131722] dark:text-white">{idea.author}</strong> · {idea.publishedAt}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1">
                      <MessageSquare className="w-3.5 h-3.5" /> {idea.comments.length}
                    </span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleIdeaLike(idea.id);
                      }}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border ${
                        idea.likedByMe
                          ? 'bg-[#2962ff] text-white border-[#2962ff]'
                          : 'border-[#e0e3eb] dark:border-[#2a2e39]'
                      }`}
                    >
                      <Rocket className="w-3.5 h-3.5" /> {idea.likes}
                    </button>
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
