export interface Candle { time: number; open: number; high: number; low: number; close: number; volume?: number }
export interface Trade { id: string; direction: string; stake: number; entry: number; entryTime: number; expiryIndex: number; status: string; profit: number; exit?: number; exitTime?: number }
export interface Session { version: number; symbol: string; interval: string; source: string; candles: Candle[]; cursor: number; balance: number; initialBalance: number; payout: number; trades: Trade[]; createdAt: number; expiresAt: number }
export const TRAINER_ACCOUNT: { id: string; username: string; role: string; mode: string };
export function createSession(candles: Candle[], options?: {balance?: number; payout?: number; symbol?: string; interval?: string; source?: string}): Session;
export function observation(s: Session): { account: typeof TRAINER_ACCOUNT; symbol: string; interval: string; source: string; clock: number; candles: Candle[]; balance: number; equity: number; payout: number; breakEvenWinRate: number; remainingBars: number; done: boolean; trades: Trade[]; stats: { settled: number; wins: number; losses: number; ties: number; winRate: number; profit: number } };
export function stepSession(s: Session, action?: {action?: string; stake?: number; expiryBars?: number; advanceBars?: number}): Session;
