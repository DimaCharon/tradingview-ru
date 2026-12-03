import type { Candle } from './binary-engine.mjs';
export const BINARY_TEMPLATES: {id:string;name:string;code:string}[];
export function markerDirection(markers: {time:number;text?:string;shape?:string}[], time:number): string | null;
export interface IndicatorReport {mode:string;bars:number;trades:{time:number;expiryTime:number;direction:string;entry:number;exit:number;status:string;profit:number}[];wins:number;losses:number;ties:number;signals:number;winRate:number;profit:number;breakEvenWinRate:number;expiryBars:number;payout:number;stake:number;elapsedMs:number;warning:string}
export function testBinaryIndicator(options:{code:string;candles:Candle[];expiryBars?:number;payout?:number;stake?:number;execute:Function;options?:object;cancelled?:()=>boolean}):Promise<IndicatorReport>;
