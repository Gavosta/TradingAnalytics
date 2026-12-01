import React, { useState, useEffect } from 'react';
import { Timer, Clock } from 'lucide-react';
import { getRemainingSecondsForTimeframe, formatCountdownTime } from '../utils/timezone';

interface LiveCandleBadgeProps {
  symbol: string;
  price: number;
  decimals?: number;
  timeframe: string; // '1m' | '5m' | '15m' | '1h' | '4h' | '1D'
  openPrice?: number;
  compact?: boolean;
  spreadPips?: number;
  volume24h?: string;
  provider?: string;
}

export const LiveCandleBadge: React.FC<LiveCandleBadgeProps> = ({
  symbol,
  price,
  decimals = 2,
  timeframe,
  openPrice,
  compact = false,
  spreadPips,
  provider = 'Live Sync',
}) => {
  const [secondsLeft, setSecondsLeft] = useState<number>(() => getRemainingSecondsForTimeframe(timeframe));

  useEffect(() => {
    setSecondsLeft(getRemainingSecondsForTimeframe(timeframe));
    const interval = setInterval(() => {
      setSecondsLeft(getRemainingSecondsForTimeframe(timeframe));
    }, 1000);

    return () => clearInterval(interval);
  }, [timeframe]);

  const isBullish = openPrice !== undefined ? price >= openPrice : true;
  const formattedPrice = typeof price === 'number' ? price.toFixed(decimals) : '0.00';

  // Calculate dynamic bid/ask and spread if not provided
  const pipMultiplier = symbol.includes('JPY') ? 100 : decimals >= 4 ? 10000 : 1;
  const computedSpreadPips =
    spreadPips !== undefined
      ? spreadPips
      : symbol.includes('/') && !symbol.includes('BTC') && !symbol.includes('ETH')
      ? 0.4
      : symbol.includes('XAU')
      ? 2.0
      : symbol.includes('BTC')
      ? 1.5
      : 0.1;

  const spreadOffset = computedSpreadPips / pipMultiplier;
  const bidPrice = price;
  const askPrice = price + (decimals >= 2 ? spreadOffset : 0.00005);

  if (compact) {
    return (
      <div className="flex items-center gap-1.5 bg-slate-950/90 border border-slate-700/80 rounded-md px-2 py-1 shadow-md text-[10px] font-mono backdrop-blur-md">
        <div className="flex items-center gap-1">
          <span className={`w-1.5 h-1.5 rounded-full animate-ping ${isBullish ? 'bg-emerald-400' : 'bg-rose-400'}`} />
          <span className={`font-bold ${isBullish ? 'text-emerald-400' : 'text-rose-400'}`}>
            ${formattedPrice}
          </span>
        </div>
        <div className="w-px h-3 bg-slate-800" />
        <span className="text-[9px] text-amber-300/90 font-mono">
          Sprd: {computedSpreadPips.toFixed(1)}p
        </span>
        <div className="w-px h-3 bg-slate-800" />
        <div className="flex items-center gap-1 text-slate-300 font-medium">
          <Clock className="w-2.5 h-2.5 text-cyan-400" />
          <span className="text-cyan-300 font-bold">{formatCountdownTime(secondsLeft)}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2.5 bg-slate-900/95 border border-slate-700/80 rounded-lg px-3 py-1.5 shadow-xl font-mono backdrop-blur-md transition-all">
      {/* Live Pulsing Price & Provider */}
      <div className="flex items-center gap-1.5">
        <div className="relative flex h-2.5 w-2.5 items-center justify-center">
          <span className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${isBullish ? 'bg-emerald-400' : 'bg-rose-400'}`} />
          <span className={`relative inline-flex h-2 w-2 rounded-full ${isBullish ? 'bg-emerald-500' : 'bg-rose-500'}`} />
        </div>
        <span className="text-[10px] uppercase font-sans font-bold text-slate-400 tracking-wider">
          {provider.includes('Binance') ? 'Binance WS' : provider.includes('TradingView') ? 'TradingView Live' : 'Direct'}
        </span>
        <span className={`text-xs font-bold font-mono ${isBullish ? 'text-emerald-400' : 'text-rose-400'}`}>
          ${formattedPrice}
        </span>
      </div>

      <div className="h-3.5 w-px bg-slate-700" />

      {/* Ask / Bid / Spread Box */}
      <div className="flex items-center gap-2 text-[10px] text-slate-300 font-mono bg-slate-950/70 px-2 py-0.5 rounded border border-slate-800">
        <div>
          <span className="text-slate-500">BID:</span> <span className="text-rose-300 font-bold">${bidPrice.toFixed(decimals)}</span>
        </div>
        <div>
          <span className="text-slate-500">ASK:</span> <span className="text-emerald-300 font-bold">${askPrice.toFixed(decimals)}</span>
        </div>
        <div className="text-amber-300 font-bold bg-amber-950/40 px-1 rounded border border-amber-500/30">
          Spread: {computedSpreadPips.toFixed(1)} {symbol.includes('BTC') || symbol.includes('USD') && decimals <= 2 ? 'pts' : 'pips'}
        </div>
      </div>

      <div className="h-3.5 w-px bg-slate-700" />

      {/* Timeframe & Candle Countdown Timer */}
      <div className="flex items-center gap-1.5 text-xs text-slate-200 font-medium">
        <Timer className="w-3.5 h-3.5 text-cyan-400 animate-pulse" />
        <span className="text-[11px] text-slate-400 font-sans">Clôture ({timeframe}):</span>
        <span className="text-xs font-bold text-cyan-300 bg-cyan-950/60 border border-cyan-500/30 px-1.5 py-0.5 rounded font-mono">
          {formatCountdownTime(secondsLeft)}
        </span>
      </div>
    </div>
  );
};
