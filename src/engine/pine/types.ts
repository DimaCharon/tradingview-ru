export interface OHLCVCandle {
  time: number; // Unix timestamp in seconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface PineInputDef {
  id: string;
  varName: string;
  type: 'int' | 'float' | 'bool' | 'string' | 'source' | 'color';
  title: string;
  defval: any;
  minval?: number;
  maxval?: number;
  step?: number;
  options?: string[];
  group?: string;
  line: number;
}

export interface PinePlotOutput {
  id: string;
  title: string;
  overlay: boolean;
  style: 'line' | 'histogram' | 'columns' | 'area' | 'stepline' | 'circles' | 'cross';
  linewidth: number;
  color: string;
  data: { time: number; value: number | null; color?: string }[];
}

export interface PineHLineOutput {
  id: string;
  title: string;
  price: number;
  color: string;
  linestyle: 'solid' | 'dashed' | 'dotted';
  linewidth: number;
}

export interface PineFillOutput {
  id: string;
  plot1Id: string;
  plot2Id: string;
  color: string;
  title?: string;
}

export interface PineMarkerOutput {
  time: number;
  position: 'aboveBar' | 'belowBar' | 'inBar';
  shape: 'arrowUp' | 'arrowDown' | 'circle' | 'square';
  color: string;
  text: string;
  size?: number;
}

export interface PineBgColorPoint {
  time: number;
  color: string;
}

export interface PineBarColorPoint {
  time: number;
  color: string;
}

export interface BacktestTrade {
  id: number;
  side: 'long' | 'short';
  entryId: string;
  entryTime: number;
  entryPrice: number;
  exitTime: number;
  exitPrice: number;
  qty: number;
  pnl: number;
  pnlPct: number;
  commission: number;
  exitComment: string;
  cumulativeEquity: number;
}

export interface BacktestMetrics {
  initialCapital: number;
  finalEquity: number;
  netProfit: number;
  netProfitPct: number;
  grossProfit: number;
  grossLoss: number;
  profitFactor: number;
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  winRatePct: number;
  maxDrawdown: number;
  maxDrawdownPct: number;
  avgTrade: number;
  avgWin: number;
  avgLoss: number;
  payoffRatio: number;
  sharpeRatio: number;
  buyAndHoldPct: number;
  equityCurve: { time: number; equity: number; drawdownPct: number }[];
  trades: BacktestTrade[];
}

export interface PineValidationIssue {
  line: number;
  severity: 'error' | 'warning' | 'info';
  message: string;
  fixHint?: string;
}

export interface PineExecutionResult {
  ok: boolean;
  error?: string;
  errorLine?: number;
  scriptType: 'indicator' | 'strategy';
  title: string;
  shorttitle: string;
  overlay: boolean;
  version: number;
  inputs: PineInputDef[];
  plots: PinePlotOutput[];
  hlines: PineHLineOutput[];
  fills: PineFillOutput[];
  markers: PineMarkerOutput[];
  bgColors: PineBgColorPoint[];
  barColors: PineBarColorPoint[];
  backtest?: BacktestMetrics;
  logs: string[];
  validation: PineValidationIssue[];
  execTimeMs: number;
}

export interface PineScriptLayer {
  id: string;
  name: string;
  code: string;
  visible: boolean;
  inputOverrides: Record<string, any>;
  savedScriptId?: string;
}

export interface SavedPineScript {
  id: string;
  name: string;
  code: string;
  scriptType: 'indicator' | 'strategy';
  updatedAt: number;
}
