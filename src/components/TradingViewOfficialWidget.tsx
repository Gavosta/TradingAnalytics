import React from 'react';

interface TradingViewOfficialWidgetProps {
  symbol: string;
  timeframe?: string;
  height?: string;
  showDetailsBar?: boolean;
}

/**
 * Map app symbols to TradingView Widget ticker symbols
 */
function mapSymbolToTradingView(sym: string): string {
  const upper = sym.toUpperCase().replace('/', '');
  if (upper === 'BTCUSD' || upper === 'BTCUSDT') return 'BINANCE:BTCUSDT';
  if (upper === 'ETHUSD' || upper === 'ETHUSDT') return 'BINANCE:ETHUSDT';
  if (upper === 'SOLUSD' || upper === 'SOLUSDT') return 'BINANCE:SOLUSDT';
  if (upper === 'XRPUSD' || upper === 'XRPUSDT') return 'BINANCE:XRPUSDT';
  if (upper === 'DOGEUSD' || upper === 'DOGEUSDT') return 'BINANCE:DOGEUSDT';
  if (upper === 'BNBUSD' || upper === 'BNBUSDT') return 'BINANCE:BNBUSDT';
  if (upper === 'ADAUSD' || upper === 'ADAUSDT') return 'BINANCE:ADAUSDT';
  if (upper === 'AVAXUSD' || upper === 'AVAXUSDT') return 'BINANCE:AVAXUSDT';
  if (upper === 'LINKUSD' || upper === 'LINKUSDT') return 'BINANCE:LINKUSDT';
  if (upper === 'EURUSD') return 'FX:EURUSD';
  if (upper === 'GBPUSD') return 'FX:GBPUSD';
  if (upper === 'USDJPY') return 'FX:USDJPY';
  if (upper === 'AUDUSD') return 'FX:AUDUSD';
  if (upper === 'USDCAD') return 'FX:USDCAD';
  if (upper === 'USDCHF') return 'FX:USDCHF';
  if (upper === 'XAUUSD' || upper === 'GOLD') return 'OANDA:XAUUSD';
  if (upper === 'XAGUSD' || upper === 'SILVER') return 'OANDA:XAGUSD';
  if (upper === 'WTIUSD' || upper === 'USOIL') return 'TVC:USOIL';
  if (upper === 'NAS100' || upper === 'NDX') return 'CAPITALCOM:US100';
  if (upper === 'US500' || upper === 'SPX') return 'CAPITALCOM:US500';
  if (upper === 'US30' || upper === 'DJI') return 'CAPITALCOM:US30';
  if (upper === 'GER40' || upper === 'DAX') return 'GLOBALPRIME:GER40';

  if (sym.includes('/')) {
    return `FX:${sym.replace('/', '')}`;
  }
  return `NASDAQ:${upper}`;
}

/**
 * Map timeframe to TradingView interval string
 */
function mapTimeframeToTvInterval(tf: string): string {
  if (tf === '1m') return '1';
  if (tf === '5m') return '5';
  if (tf === '15m') return '15';
  if (tf === '1h') return '60';
  if (tf === '4h') return '240';
  if (tf === '1D') return 'D';
  return '15';
}

export const TradingViewOfficialWidget: React.FC<TradingViewOfficialWidgetProps> = ({
  symbol,
  timeframe = '15m',
  height = 'min-h-[500px]',
  showDetailsBar = true,
}) => {
  return (
    <div className={`w-full h-full ${height} bg-slate-950 rounded-xl overflow-hidden border border-slate-800 shadow-xl flex flex-col`}>
      {showDetailsBar && (
        <div className="bg-slate-900 px-3 py-2 border-b border-slate-800 flex items-center justify-between text-xs shrink-0">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="font-bold text-slate-200">Mode Simulation Locale (Flux Réel Externe Désactivé)</span>
            <span className="text-[10px] text-slate-400 bg-slate-800 px-2 py-0.5 rounded font-mono">
              {symbol} ({timeframe})
            </span>
          </div>
          <div className="text-[11px] text-emerald-400 font-semibold flex items-center gap-1">
            <span>✓ Canvas Interactif Simulé</span>
          </div>
        </div>
      )}

      <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-slate-300 bg-slate-950/90">
        <div className="w-12 h-12 rounded-full bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 mb-3">
          <span className="font-bold text-lg">SIM</span>
        </div>
        <h3 className="text-sm font-bold text-slate-100 mb-1">
          Flux Réel Boursier Désactivé & Remplacé par la Simulation
        </h3>
        <p className="text-xs max-w-md text-slate-400 mb-4">
          Conformément à vos préférences, les clés API boursières et les widgets externes sont remplacés par le moteur de graphique simulé local haute fidélité.
        </p>
      </div>
    </div>
  );
};

