import React, { useState, useEffect } from 'react';
import { X, Bell } from 'lucide-react';
import { useApp } from '../../context/AppContext';

interface AlertModalProps {
  open: boolean;
  onClose: () => void;
}

export const AlertModal: React.FC<AlertModalProps> = ({ open, onClose }) => {
  const { activePane, getPrice, addAlert } = useApp();
  const currentPrice = getPrice(activePane.symbol);

  const [condition, setCondition] = useState<'crossing_up' | 'crossing_down' | 'greater' | 'less'>('crossing_up');
  const [targetPrice, setTargetPrice] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (open) {
      const suggested = +(currentPrice * 1.015).toFixed(currentPrice < 10 ? 4 : 2);
      setTargetPrice(String(suggested));
      setMessage(`${activePane.symbol} достиг целевого уровня`);
    }
  }, [open, activePane.symbol, currentPrice]);

  if (!open) return null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(targetPrice);
    if (!num || Number.isNaN(num)) return;
    addAlert({
      symbol: activePane.symbol,
      condition,
      targetPrice: num,
      message: message.trim() || `${activePane.symbol} пересек ${num}`,
      active: true,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[440px] bg-white dark:bg-[#1e222d] border border-[#e0e3eb] dark:border-[#2a2e39] rounded-xl shadow-2xl p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#2962ff]" />
            <h3 className="text-[16px] font-bold">Создать оповещение по {activePane.symbol}</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] text-[#787b86]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={submit} className="space-y-3.5">
          <div className="text-[12px] text-[#787b86]">
            Текущая рыночная цена: <span className="font-bold text-[#131722] dark:text-white tabular-nums">{currentPrice}</span>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#787b86] mb-1">Условие срабатывания</label>
            <select
              value={condition}
              onChange={(e) => setCondition(e.target.value as any)}
              className="w-full h-10 px-3 rounded-lg bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] text-[13px] outline-none focus:border-[#2962ff]"
            >
              <option value="crossing_up">Пересечение снизу вверх (≥)</option>
              <option value="crossing_down">Пересечение сверху вниз (≤)</option>
              <option value="greater">Цена больше</option>
              <option value="less">Цена меньше</option>
            </select>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#787b86] mb-1">Целевое значение</label>
            <input
              type="number"
              step="any"
              value={targetPrice}
              onChange={(e) => setTargetPrice(e.target.value)}
              className="w-full h-10 px-3 rounded-lg bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] text-[14px] tabular-nums outline-none focus:border-[#2962ff]"
              required
            />
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#787b86] mb-1">Сообщение уведомления</label>
            <textarea
              rows={2}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full p-2.5 rounded-lg bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] text-[13px] outline-none focus:border-[#2962ff] resize-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 h-9 rounded-lg border border-[#e0e3eb] dark:border-[#2a2e39] text-[13px] font-semibold"
            >
              Отмена
            </button>
            <button
              type="submit"
              className="px-4 h-9 rounded-lg bg-[#2962ff] hover:bg-[#1e53e5] text-white text-[13px] font-semibold"
            >
              Создать
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
