import { Candle } from './binary-engine.mjs';
export interface ImportedDataset {pair:string;timeframe:number;kind:string;source:string;unverified:boolean;fullHistory:boolean;rejected:number;candles:Candle[]}
export function parseCandleDataset(input:unknown):ImportedDataset[];
