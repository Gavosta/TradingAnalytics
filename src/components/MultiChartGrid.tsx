import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Grid,
  Square,
  Maximize2,
  Minimize2,
  TrendingUp,
  ChevronDown,
  Activity,
  Sparkles,
  Calculator,
  RefreshCw,
  Clock,
  Search,
  X,
  MousePointer,
  Eraser,
  Minus,
  Type,
  Pencil,
  Trash2,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Target,
  Palette,
  Layers,
  Play,
  Pause,
  SkipForward,
  Sliders,
  CheckSquare,
  Check,
  Plus,
  Ruler,
} from 'lucide-react';
import { Asset, Candle, Timeframe, DrawingToolType, ChartDrawing, ChartPoint } from '../types';
import { fetchUnifiedCandles } from '../services/unifiedMarketData';
import { connectBinanceStream, toBinancePair } from '../services/realtimeMarket';
import { TIMEZONE_OPTIONS, formatUnixTimestampWithOffset, getRemainingSecondsForTimeframe, formatCountdownTime } from '../utils/timezone';
import { calculatePriceScaleTicks, formatPriceDetailed } from '../utils/priceFormatter';
import { LiveCandleBadge } from './LiveCandleBadge';
import { ObjectsManagerDrawer } from './ObjectsManagerDrawer';
import { TradingViewOfficialWidget } from './TradingViewOfficialWidget';

const TOOL_DISPLAY_NAMES: Record<string, string> = {
  horizontal: 'Niveau Horizontal',
  trendline: 'Ligne de Tendance',
  rectangle: 'Zone de Prix (Rectangle + Texte)',
  measure_pips: 'Calculateur Ticks & Pips',
  pencil: 'Dessin Libre',
  text: 'Annotation Texte',
};

function findDrawingAtPoint(
  drawings: ChartDrawing[],
  pt: ChartPoint,
  priceRange: number
): ChartDrawing | null {
  if (!drawings || drawings.length === 0) return null;

  for (let i = drawings.length - 1; i >= 0; i--) {
    const d = drawings[i];
    if (d.type === 'horizontal' && d.points[0]) {
      const priceDiff = Math.abs(d.points[0].price - pt.price);
      if (priceDiff <= priceRange * 0.05) {
        return d;
      }
    } else if (d.type === 'trendline' && d.points.length >= 2) {
      const p1 = d.points[0];
      const p2 = d.points[1];
      const minIdx = Math.min(p1.candleIndex, p2.candleIndex) - 4;
      const maxIdx = Math.max(p1.candleIndex, p2.candleIndex) + 4;
      if (pt.candleIndex >= minIdx && pt.candleIndex <= maxIdx) {
        const dx = (p2.candleIndex - p1.candleIndex) || 1;
        const dy = p2.price - p1.price;
        const interpPrice = p1.price + (dy / dx) * (pt.candleIndex - p1.candleIndex);
        if (Math.abs(interpPrice - pt.price) <= priceRange * 0.06) {
          return d;
        }
      }
    } else if (d.type === 'rectangle' && d.points.length >= 2) {
      const p1 = d.points[0];
      const p2 = d.points[1];
      const minIdx = Math.min(p1.candleIndex, p2.candleIndex);
      const maxIdx = Math.max(p1.candleIndex, p2.candleIndex);
      const minP = Math.min(p1.price, p2.price);
      const maxP = Math.max(p1.price, p2.price);
      if (
        pt.candleIndex >= minIdx - 3 &&
        pt.candleIndex <= maxIdx + 3 &&
        pt.price >= minP - priceRange * 0.04 &&
        pt.price <= maxP + priceRange * 0.04
      ) {
        return d;
      }
    } else if (d.type === 'measure_pips' && d.points.length >= 2) {
      const p1 = d.points[0];
      const p2 = d.points[1];
      const minIdx = Math.min(p1.candleIndex, p2.candleIndex);
      const maxIdx = Math.max(p1.candleIndex, p2.candleIndex);
      const minP = Math.min(p1.price, p2.price);
      const maxP = Math.max(p1.price, p2.price);
      if (
        pt.candleIndex >= minIdx - 3 &&
        pt.candleIndex <= maxIdx + 3 &&
        pt.price >= minP - priceRange * 0.04 &&
        pt.price <= maxP + priceRange * 0.04
      ) {
        return d;
      }
    } else if (d.type === 'pencil' && d.freehandPoints) {
      for (const fpt of d.freehandPoints) {
        if (
          Math.abs(fpt.candleIndex - pt.candleIndex) <= 6 &&
          Math.abs(fpt.price - pt.price) <= priceRange * 0.06
        ) {
          return d;
        }
      }
    } else if (d.type === 'text' && d.points[0]) {
      if (
        Math.abs(d.points[0].candleIndex - pt.candleIndex) <= 8 &&
        Math.abs(d.points[0].price - pt.price) <= priceRange * 0.06
      ) {
        return d;
      }
    }
  }

  return null;
}

import { FeedSourceType } from '../services/unifiedMarketData';

interface MultiChartGridProps {
  assets: Asset[];
  globalSimulating: boolean;
  globalSimSpeed: number;
  feedSource?: FeedSourceType;
  onOpenAiForAsset: (asset: Asset, candles: Candle[], timeframe: Timeframe) => void;
  onOpenRiskCalcForAsset?: (asset: Asset, timeframe: Timeframe, currentPrice: number) => void;
  onUpdateAssetPrice?: (symbol: string, newPrice: number) => void;
  utcOffsetHours?: number;
  onChangeUtcOffsetHours?: (offset: number) => void;
  tiles?: TileState[];
  onUpdateTiles?: (tiles: TileState[]) => void;
  layout?: '2x2' | '1x2' | '1x1';
  onUpdateLayout?: (layout: '2x2' | '1x2' | '1x1') => void;
}

export interface TileState {
  id: string;
  assetSymbol: string;
  timeframe: Timeframe;
  chartType: 'candlestick' | 'line';
  drawingLinePrice: number | null;
  drawings?: ChartDrawing[];
}

const INITIAL_TILES: TileState[] = [
  {
    id: 'tile-1',
    assetSymbol: 'BTC/USD',
    timeframe: '15m',
    chartType: 'candlestick',
    drawingLinePrice: null,
    drawings: [],
  },
  {
    id: 'tile-2',
    assetSymbol: 'ETH/USD',
    timeframe: '15m',
    chartType: 'candlestick',
    drawingLinePrice: null,
    drawings: [],
  },
  {
    id: 'tile-3',
    assetSymbol: 'SOL/USD',
    timeframe: '5m',
    chartType: 'candlestick',
    drawingLinePrice: null,
    drawings: [],
  },
  {
    id: 'tile-4',
    assetSymbol: 'NVDA',
    timeframe: '1h',
    chartType: 'candlestick',
    drawingLinePrice: null,
    drawings: [],
  },
];

const DRAWING_COLORS = [
  '#38bdf8', // Cyan
  '#10b981', // Emerald
  '#ef4444', // Red
  '#f59e0b', // Amber
  '#a855f7', // Purple
  '#f8fafc', // White
];

export const MultiChartGrid: React.FC<MultiChartGridProps> = ({
  assets,
  globalSimulating,
  globalSimSpeed,
  onOpenAiForAsset,
  onOpenRiskCalcForAsset,
  onUpdateAssetPrice,
  utcOffsetHours: externalOffset,
  onChangeUtcOffsetHours,
  tiles: externalTiles,
  onUpdateTiles,
  layout: externalLayout,
  onUpdateLayout,
}) => {
  const [tilesInternal, setTilesInternal] = useState<TileState[]>(() => {
    if (externalTiles && externalTiles.length > 0) return externalTiles;
    try {
      const saved = localStorage.getItem('trading_app_multichart_tiles');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // fallback
    }
    return INITIAL_TILES;
  });

  const [layoutInternal, setLayoutInternal] = useState<'2x2' | '1x2' | '1x1'>(() => {
    if (externalLayout) return externalLayout;
    try {
      const saved = localStorage.getItem('trading_app_multichart_layout') as any;
      if (saved && ['2x2', '1x2', '1x1'].includes(saved)) {
        return saved;
      }
    } catch {
      // fallback
    }
    return '2x2';
  });

  useEffect(() => {
    if (externalTiles && externalTiles.length > 0) {
      setTilesInternal(externalTiles);
    }
  }, [JSON.stringify(externalTiles)]);

  useEffect(() => {
    if (externalLayout) {
      setLayoutInternal(externalLayout);
    }
  }, [externalLayout]);

  const tiles = externalTiles && externalTiles.length > 0 ? externalTiles : tilesInternal;
  const layout = externalLayout || layoutInternal;

  const setTiles: React.Dispatch<React.SetStateAction<TileState[]>> = (action) => {
    const nextVal = typeof action === 'function' ? action(tiles) : action;
    setTilesInternal(nextVal);
    if (onUpdateTiles) {
      onUpdateTiles(nextVal);
    }
  };

  const setLayout: React.Dispatch<React.SetStateAction<'2x2' | '1x2' | '1x1'>> = (action) => {
    const nextVal = typeof action === 'function' ? action(layout) : action;
    setLayoutInternal(nextVal);
    if (onUpdateLayout) {
      onUpdateLayout(nextVal);
    }
  };

  // Active tile selected for drawing and focused navigation
  const [activeTileId, setActiveTileId] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('trading_app_multichart_active_tile_id');
      if (saved) return saved;
    } catch {
      // fallback
    }
    return 'tile-1';
  });

  // Global Unified Drawing Tools & Palette State for all multi-charts
  const [activeTool, setActiveTool] = useState<DrawingToolType>(() => {
    try {
      const saved = localStorage.getItem('trading_app_multichart_active_tool') as any;
      if (saved) return saved;
    } catch {
      // fallback
    }
    return 'cursor';
  });

  const [activeColor, setActiveColor] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('trading_app_multichart_active_color');
      if (saved) return saved;
    } catch {
      // fallback
    }
    return '#38bdf8';
  });

  // MODE REPLAY (Bar Replay & Backtest Engine State)
  const [isReplayActive, setIsReplayActive] = useState(false);
  const [isReplayPlaying, setIsReplayPlaying] = useState(false);
  const [replayRewindCount, setReplayRewindCount] = useState<number>(60);
  const [replayStepCount, setReplayStepCount] = useState<number>(0);
  const [replaySpeed, setReplaySpeed] = useState<number>(1000); // ms per step
  const [isMultiSymbolModalOpen, setIsMultiSymbolModalOpen] = useState(false);
  const [replayTimeframe, setReplayTimeframe] = useState<Timeframe>('15m');

  // Auto-advance Replay candles when playing
  useEffect(() => {
    if (!isReplayActive || !isReplayPlaying) return;
    const interval = setInterval(() => {
      setReplayStepCount((prev) => prev + 1);
    }, replaySpeed);
    return () => clearInterval(interval);
  }, [isReplayActive, isReplayPlaying, replaySpeed]);

  // Handler to toggle multi-symbols for synchronized backtest replay
  const handleToggleReplaySymbol = (symbol: string) => {
    const existingSymbols = tiles.map((t) => t.assetSymbol);
    let nextSymbols: string[];
    if (existingSymbols.includes(symbol)) {
      if (existingSymbols.length <= 1) return; // Keep at least 1 symbol
      nextSymbols = existingSymbols.filter((s) => s !== symbol);
    } else {
      nextSymbols = [...existingSymbols, symbol];
    }

    setTiles(
      nextSymbols.map((sym, i) => {
        const old = tiles[i];
        return {
          id: old ? old.id : `tile-${i + 1}`,
          assetSymbol: sym,
          timeframe: old ? old.timeframe : replayTimeframe,
          chartType: 'candlestick',
          drawingLinePrice: null,
          drawings: old ? old.drawings : [],
        };
      })
    );

    if (nextSymbols.length >= 4) setLayout('2x2');
    else if (nextSymbols.length === 2) setLayout('1x2');
    else if (nextSymbols.length === 1) setLayout('1x1');
  };

  // Handler to add a new chart tile (up to max 4)
  const handleAddTile = () => {
    if (tiles.length >= 4) return;
    const usedSymbols = tiles.map((t) => t.assetSymbol);
    const available = assets.find((a) => !usedSymbols.includes(a.symbol)) || assets[(tiles.length + 1) % assets.length];
    const newTileId = `tile-${Date.now()}`;
    const newTile: TileState = {
      id: newTileId,
      assetSymbol: available.symbol,
      timeframe: isReplayActive ? replayTimeframe : '15m',
      chartType: 'candlestick',
      drawingLinePrice: null,
      drawings: [],
    };
    const nextTiles = [...tiles, newTile];
    setTiles(nextTiles);
    if (nextTiles.length === 2) setLayout('1x2');
    else if (nextTiles.length >= 3) setLayout('2x2');
  };

  // Handler to remove a chart tile (down to min 1)
  const handleRemoveTile = (tileIdToRemove?: string) => {
    if (tiles.length <= 1) return;
    let nextTiles: TileState[];
    if (tileIdToRemove) {
      nextTiles = tiles.filter((t) => t.id !== tileIdToRemove);
    } else {
      nextTiles = tiles.slice(0, tiles.length - 1);
    }
    setTiles(nextTiles);
    if (activeTileId && !nextTiles.some((t) => t.id === activeTileId)) {
      setActiveTileId(nextTiles[0].id);
    }
    if (nextTiles.length === 1) setLayout('1x1');
    else if (nextTiles.length === 2) setLayout('1x2');
    else if (nextTiles.length >= 3) setLayout('2x2');
  };

  // Actions triggered to child tiles (e.g. navigation / zoom buttons)
  const [tileNavAction, setTileNavAction] = useState<{
    tileId: string;
    action: 'pan_left' | 'pan_right' | 'zoom_in' | 'zoom_out' | 'reset';
    timestamp: number;
  } | null>(null);

  // Persistence effects
  useEffect(() => {
    try {
      localStorage.setItem('trading_app_multichart_tiles', JSON.stringify(tiles));
    } catch {
      // ignore
    }
  }, [tiles]);

  useEffect(() => {
    try {
      localStorage.setItem('trading_app_multichart_layout', layout);
    } catch {
      // ignore
    }
  }, [layout]);

  useEffect(() => {
    try {
      localStorage.setItem('trading_app_multichart_active_tile_id', activeTileId);
    } catch {
      // ignore
    }
  }, [activeTileId]);

  useEffect(() => {
    try {
      localStorage.setItem('trading_app_multichart_active_tool', activeTool);
    } catch {
      // ignore
    }
  }, [activeTool]);

  useEffect(() => {
    try {
      localStorage.setItem('trading_app_multichart_active_color', activeColor);
    } catch {
      // ignore
    }
  }, [activeColor]);

  const [expandedTileId, setExpandedTileId] = useState<string | null>(null);
  const [isObjectsDrawerOpen, setIsObjectsDrawerOpen] = useState(false);
  const [hoveredDrawingId, setHoveredDrawingId] = useState<string | null>(null);

  const defaultOffset = -new Date().getTimezoneOffset() / 60;
  const [internalOffset, setInternalOffset] = useState<number>(defaultOffset);

  const utcOffsetHours = externalOffset !== undefined ? externalOffset : internalOffset;
  const setUtcOffsetHours = (newOffset: number) => {
    if (onChangeUtcOffsetHours) {
      onChangeUtcOffsetHours(newOffset);
    } else {
      setInternalOffset(newOffset);
    }
  };

  const activeTileState = tiles.find((t) => t.id === activeTileId) || tiles[0];
  const activeTileAsset = assets.find((a) => a.symbol === activeTileState?.assetSymbol) || assets[0];

  const handleSingleDeleteDrawing = (tileId: string, drawingId: string) => {
    setTiles((prev) =>
      prev.map((t) =>
        t.id === tileId
          ? { ...t, drawings: (t.drawings || []).filter((d) => d.id !== drawingId) }
          : t
      )
    );
  };

  const handleClearDrawingsForActive = () => {
    setTiles((prev) =>
      prev.map((t) => (t.id === activeTileId ? { ...t, drawings: [], drawingLinePrice: null } : t))
    );
  };

  const handleClearAllDrawings = () => {
    setTiles((prev) =>
      prev.map((t) => ({ ...t, drawings: [], drawingLinePrice: null }))
    );
  };

  const triggerNav = (action: 'pan_left' | 'pan_right' | 'zoom_in' | 'zoom_out' | 'reset') => {
    setTileNavAction({
      tileId: activeTileId,
      action,
      timestamp: Date.now(),
    });
  };

  const tools: { id: DrawingToolType; label: string; icon: React.ReactNode }[] = [
    { id: 'cursor', label: 'Curseur (Survol & Glisser / Naviguer)', icon: <MousePointer className="w-4 h-4" /> },
    { id: 'eraser', label: 'Gomme (Effacer un élément)', icon: <Eraser className="w-4 h-4 text-rose-400" /> },
    { id: 'trendline', label: 'Ligne de Tendance', icon: <TrendingUp className="w-4 h-4" /> },
    { id: 'horizontal', label: 'Niveau Horizontal (Rayon)', icon: <Minus className="w-4 h-4" /> },
    { id: 'rectangle', label: 'Rectangle (Zone + Texte au centre)', icon: <Square className="w-4 h-4" /> },
    { id: 'measure_pips', label: 'Calculateur Ticks & Pips (Règle)', icon: <Ruler className="w-4 h-4 text-amber-400" /> },
    { id: 'pencil', label: 'Pinceau Libre', icon: <Pencil className="w-4 h-4" /> },
    { id: 'text', label: 'Annotation Texte', icon: <Type className="w-4 h-4" /> },
  ];

  return (
    <div className="space-y-3">
      {/* Top Header Bar: Layout, UTC Timezone & Active Tile Info */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 shadow-md">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <div className="p-1.5 bg-cyan-500/10 text-cyan-400 border border-cyan-500/30 rounded-lg">
              <Grid className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-bold text-slate-100 text-sm flex items-center gap-2">
                <span>Multi-Graphiques Interactifs</span>
                <span className="text-[10px] font-mono bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-1.5 py-0.5 rounded font-semibold flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span>Navigation, Zoom & Dessin Unifiés</span>
                </span>
              </h2>
            </div>
          </div>

          <div className="h-5 w-px bg-slate-800 hidden sm:block" />

          {/* Add / Remove Chart Buttons & Layout Switcher */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800 text-xs font-semibold">
              <button
                onClick={handleAddTile}
                disabled={tiles.length >= 4}
                className={`px-2.5 py-1 rounded flex items-center gap-1 transition-all ${
                  tiles.length >= 4
                    ? 'opacity-40 cursor-not-allowed text-slate-500'
                    : 'bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25 border border-emerald-500/30 font-bold'
                }`}
                title="Ajouter une charte (Max 4)"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Graphique ({tiles.length}/4)</span>
              </button>

              <button
                onClick={() => handleRemoveTile()}
                disabled={tiles.length <= 1}
                className={`px-2.5 py-1 rounded flex items-center gap-1 transition-all ${
                  tiles.length <= 1
                    ? 'opacity-40 cursor-not-allowed text-slate-500'
                    : 'bg-rose-500/15 text-rose-400 hover:bg-rose-500/25 border border-rose-500/30 font-bold'
                }`}
                title="Enlever une charte (Min 1)"
              >
                <Minus className="w-3.5 h-3.5" />
                <span>- Graphique</span>
              </button>
            </div>

            {/* Layout Switcher */}
            <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800 text-xs">
              <button
                onClick={() => {
                  setLayout('2x2');
                  setExpandedTileId(null);
                }}
                className={`p-1.5 rounded transition-all ${
                  layout === '2x2' && !expandedTileId
                    ? 'bg-slate-800 text-cyan-400 font-bold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                title="Grille 2x2 (4 Graphiques Agrandis)"
              >
                <Grid className="w-3.5 h-3.5" />
              </button>

              <button
                onClick={() => {
                  setLayout('1x2');
                  setExpandedTileId(null);
                }}
                className={`p-1.5 rounded transition-all ${
                  layout === '1x2' && !expandedTileId
                    ? 'bg-slate-800 text-cyan-400 font-bold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                title="Vue 1x2 (2 Graphiques Rapprochés)"
              >
                <Square className="w-3.5 h-3.5" />
              </button>

              <button
                onClick={() => {
                  setLayout('1x1');
                  setExpandedTileId(null);
                }}
                className={`p-1.5 rounded transition-all ${
                  layout === '1x1' && !expandedTileId
                    ? 'bg-slate-800 text-cyan-400 font-bold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                title="Vue 1x1 (Plein Écran Seul)"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* UTC Time Zone Selector & Mode Replay Toggle */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              const nextState = !isReplayActive;
              setIsReplayActive(nextState);
              setIsReplayPlaying(false);
              setReplayStepCount(0);
            }}
            className={`px-3 py-1.5 rounded-lg border text-xs font-bold transition-all flex items-center gap-2 ${
              isReplayActive
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/50 shadow-lg shadow-amber-500/20'
                : 'bg-slate-950 text-slate-300 border-slate-800 hover:bg-slate-900 hover:border-amber-500/40 hover:text-amber-400'
            }`}
          >
            <RotateCcw className={`w-4 h-4 text-amber-400 ${isReplayActive ? 'animate-spin' : ''}`} />
            <span>{isReplayActive ? 'Quitter Replay' : 'Mode Replay / Backtest'}</span>
          </button>

          <div className="flex items-center gap-2 bg-slate-950 border border-slate-800 px-3 py-1.5 rounded-lg text-xs font-mono">
            <Clock className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="text-slate-400 font-sans hidden sm:inline">Fuseau :</span>
            <select
              value={utcOffsetHours}
              onChange={(e) => setUtcOffsetHours(Number(e.target.value))}
              className="bg-slate-900 border border-slate-750 text-emerald-400 font-bold rounded px-2 py-0.5 focus:outline-none focus:border-emerald-500"
            >
              {TIMEZONE_OPTIONS.map((tz) => (
                <option key={tz.label} value={tz.offsetHours}>
                  {tz.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* MODE REPLAY CONTROLS PANEL (BARRE DE NAVIGATION DU REPLAY / BACKTEST STRATÉGIES) */}
      {isReplayActive && (
        <div className="bg-gradient-to-r from-amber-950/60 via-slate-900 to-amber-950/60 border border-amber-500/40 rounded-xl p-3 shadow-2xl backdrop-blur-md space-y-2 animate-in fade-in duration-200">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Title & Multi-Symbol Picker Button */}
            <div className="flex items-center gap-3">
              <span className="text-xs font-bold bg-amber-500 text-slate-950 px-2 py-0.5 rounded uppercase tracking-wider flex items-center gap-1">
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Mode Replay</span>
              </span>

              {/* Multi-Symbol Picker Trigger */}
              <button
                onClick={() => setIsMultiSymbolModalOpen(true)}
                className="bg-slate-950 border border-amber-500/30 hover:border-amber-400 text-amber-300 px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all"
              >
                <Sliders className="w-3.5 h-3.5 text-amber-400" />
                <span>Symboles Multi-Replay ({tiles.length})</span>
                <span className="text-[10px] bg-amber-500/20 px-1 rounded text-amber-200 font-mono">
                  {tiles.map((t) => t.assetSymbol).join(', ')}
                </span>
              </button>
            </div>

            {/* Playback Controls (Play / Pause / Step / Speed) */}
            <div className="flex items-center gap-2 bg-slate-950 border border-amber-500/30 px-3 py-1 rounded-xl">
              {/* Reset to Start Cut Point */}
              <button
                onClick={() => setReplayStepCount(0)}
                title="Réinitialiser au point de départ"
                className="p-1.5 text-slate-400 hover:text-amber-400 hover:bg-slate-900 rounded-lg transition-all"
              >
                <RotateCcw className="w-4 h-4" />
              </button>

              {/* Play / Pause Toggle */}
              <button
                onClick={() => setIsReplayPlaying(!isReplayPlaying)}
                className={`p-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition-all ${
                  isReplayPlaying
                    ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                    : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                }`}
              >
                {isReplayPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
                <span className="hidden sm:inline">{isReplayPlaying ? 'Pause' : 'Lecture Replay'}</span>
              </button>

              {/* Step 1 Candle Forward */}
              <button
                onClick={() => setReplayStepCount((prev) => prev + 1)}
                title="Avancer d'une chandelle"
                className="p-1.5 text-slate-200 hover:text-cyan-400 hover:bg-slate-900 rounded-lg transition-all flex items-center gap-1 font-mono text-xs"
              >
                <SkipForward className="w-4 h-4" />
                <span className="hidden md:inline">+1 Bar</span>
              </button>

              <div className="h-4 w-px bg-slate-800" />

              {/* Speed Selector */}
              <div className="flex items-center gap-1 text-[11px] font-mono">
                <span className="text-slate-400 hidden lg:inline">Vitesse:</span>
                {[2000, 1000, 500, 200].map((spd) => (
                  <button
                    key={spd}
                    onClick={() => setReplaySpeed(spd)}
                    className={`px-1.5 py-0.5 rounded transition-all ${
                      replaySpeed === spd
                        ? 'bg-amber-500/30 text-amber-300 font-bold border border-amber-500/50'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {spd === 2000 ? '0.5s' : spd === 1000 ? '1s' : spd === 500 ? '0.5s' : '0.2s'}
                  </button>
                ))}
              </div>
            </div>

            {/* Timeframe Quick Switcher for Replay */}
            <div className="flex items-center gap-1 bg-slate-950 border border-slate-800 p-1 rounded-lg text-xs font-mono">
              <span className="text-slate-400 text-[10px] px-1 hidden sm:inline">Timeframe:</span>
              {(['1m', '5m', '15m', '1h', '4h', '1D'] as Timeframe[]).map((tf) => (
                <button
                  key={tf}
                  onClick={() => {
                    setReplayTimeframe(tf);
                    setTiles((prev) => prev.map((t) => ({ ...t, timeframe: tf })));
                  }}
                  className={`px-1.5 py-0.5 rounded transition-all ${
                    replayTimeframe === tf
                      ? 'bg-amber-500 text-slate-950 font-bold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tf}
                </button>
              ))}
            </div>
          </div>

          {/* Rewind Slider & Status Info */}
          <div className="flex flex-col sm:flex-row items-center gap-3 bg-slate-950/70 p-2.5 rounded-lg border border-amber-500/20 text-xs font-mono">
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-amber-400 font-bold shrink-0">Recul du Temps :</span>
              {/* Quick Presets */}
              <div className="flex items-center gap-1">
                {[50, 200, 500, 1000, 2000, 2500].map((count) => (
                  <button
                    key={count}
                    onClick={() => {
                      setReplayRewindCount(count);
                      setReplayStepCount(0);
                    }}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono transition-all ${
                      replayRewindCount === count
                        ? 'bg-amber-500 text-slate-950 font-bold'
                        : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
                    }`}
                  >
                    -{count}
                  </button>
                ))}
              </div>
            </div>

            <input
              type="range"
              min={15}
              max={2500}
              step={5}
              value={replayRewindCount}
              onChange={(e) => {
                setReplayRewindCount(Number(e.target.value));
                setReplayStepCount(0);
              }}
              className="w-full accent-amber-500 cursor-pointer"
            />
            <span className="text-amber-300 font-bold shrink-0 min-w-[120px] text-right">
              -{replayRewindCount} chandelles
            </span>
            <span className="text-cyan-400 font-bold shrink-0">
              [Avancement: +{replayStepCount} bars]
            </span>
          </div>
        </div>
      )}

      {/* MULTI-SYMBOL PICKER MODAL FOR REPLAY */}
      {isMultiSymbolModalOpen && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-amber-500/40 rounded-2xl w-full max-w-xl p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Sliders className="w-5 h-5 text-amber-400" />
                <h3 className="text-slate-100 font-bold text-base">
                  Sélection Multi-Symboles Simultanés (Replay)
                </h3>
              </div>
              <button
                onClick={() => setIsMultiSymbolModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-100 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-slate-300 text-xs">
              Cochez les symboles que vous souhaitez visualiser et rejouer simultanément dans vos graphiques pour backtester vos stratégies multi-marchés.
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-72 overflow-y-auto pr-1">
              {assets.map((ast) => {
                const isChecked = tiles.some((t) => t.assetSymbol === ast.symbol);
                return (
                  <button
                    key={ast.symbol}
                    onClick={() => handleToggleReplaySymbol(ast.symbol)}
                    className={`p-2.5 rounded-xl border text-left transition-all flex items-center justify-between ${
                      isChecked
                        ? 'bg-amber-500/10 border-amber-500/60 text-amber-300 font-bold shadow-sm'
                        : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-750'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-mono font-bold">{ast.symbol}</div>
                      <div className="text-[10px] text-slate-400 truncate max-w-[120px]">{ast.name}</div>
                    </div>
                    {isChecked ? (
                      <Check className="w-4 h-4 text-amber-400 shrink-0" />
                    ) : (
                      <div className="w-4 h-4 border border-slate-700 rounded shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-800">
              <button
                onClick={() => setIsMultiSymbolModalOpen(false)}
                className="bg-amber-500 text-slate-950 px-4 py-2 rounded-xl text-xs font-bold hover:bg-amber-400 transition-all"
              >
                Valider la sélection ({tiles.length} Graphiques)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* UNIFIED DRAWING & NAVIGATION TOOLBAR (BARRE UNIQUE POUR TOUT DESSINER & NAVIGUER) */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-2.5 flex flex-wrap items-center justify-between gap-3 shadow-xl backdrop-blur-md">
        {/* Active Target Chart Selector */}
        <div className="flex items-center gap-2 bg-slate-950 px-2.5 py-1 rounded-lg border border-slate-800 text-xs">
          <Target className="w-4 h-4 text-cyan-400" />
          <span className="text-slate-400 text-[11px] hidden sm:inline">Cible :</span>
          <select
            value={activeTileId}
            onChange={(e) => setActiveTileId(e.target.value)}
            className="bg-slate-900 text-cyan-300 font-bold rounded px-2 py-0.5 border border-slate-750 focus:outline-none focus:border-cyan-500 font-mono text-xs"
          >
            {tiles.map((t, idx) => {
              const a = assets.find((asset) => asset.symbol === t.assetSymbol);
              return (
                <option key={t.id} value={t.id}>
                  Chart {idx + 1}: {t.assetSymbol} ({t.timeframe})
                </option>
              );
            })}
          </select>
        </div>

        {/* Drawing Tools Picker */}
        <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800">
          {tools.map((t) => (
            <button
              key={t.id}
              onClick={() => setActiveTool(t.id)}
              title={t.label}
              className={`p-1.5 rounded-md transition-all relative flex items-center justify-center ${
                activeTool === t.id
                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 shadow-sm font-bold'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-900'
              }`}
            >
              {t.icon}
            </button>
          ))}
        </div>

        {/* Color Palette Picker */}
        <div className="flex items-center gap-1.5 bg-slate-950 px-2 py-1 rounded-lg border border-slate-800">
          <Palette className="w-3.5 h-3.5 text-slate-400 hidden sm:inline" />
          {DRAWING_COLORS.map((c) => (
            <button
              key={c}
              onClick={() => setActiveColor(c)}
              style={{ backgroundColor: c }}
              className={`w-3.5 h-3.5 rounded-full transition-transform hover:scale-125 ${
                activeColor === c ? 'ring-2 ring-emerald-400 ring-offset-2 ring-offset-slate-950 scale-110' : ''
              }`}
              title={`Couleur ${c}`}
            />
          ))}
        </div>

        {/* Pan / Zoom Quick Navigation Controls */}
        <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800 text-xs">
          <span className="text-[10px] text-slate-500 font-mono px-1.5 hidden md:inline">Nav:</span>
          <button
            onClick={() => triggerNav('pan_left')}
            className="p-1 rounded text-slate-300 hover:text-cyan-400 hover:bg-slate-850"
            title="Reculer dans l'historique (◄)"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            onClick={() => triggerNav('pan_right')}
            className="p-1 rounded text-slate-300 hover:text-cyan-400 hover:bg-slate-850"
            title="Avancer vers le direct (►)"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <div className="w-px h-3 bg-slate-800" />
          <button
            onClick={() => triggerNav('zoom_in')}
            className="p-1 rounded text-slate-300 hover:text-emerald-400 hover:bg-slate-850"
            title="Zoomer (+)"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            onClick={() => triggerNav('zoom_out')}
            className="p-1 rounded text-slate-300 hover:text-emerald-400 hover:bg-slate-850"
            title="Dézoomer (-)"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            onClick={() => triggerNav('reset')}
            className="p-1 rounded text-slate-400 hover:text-amber-400 hover:bg-slate-850"
            title="Recentrer sur le direct (⟲)"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Clear & Selective Objects Manager Buttons */}
        <div className="flex items-center gap-1.5 relative">
          <button
            onClick={() => setIsObjectsDrawerOpen(!isObjectsDrawerOpen)}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all border ${
              isObjectsDrawerOpen
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50 shadow-sm'
                : 'bg-slate-800 hover:bg-slate-750 text-slate-200 border-slate-700'
            }`}
            title="Arbre des Dessins / Sélectionner & Effacer par élément"
          >
            <Layers className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden sm:inline">Liste des Dessins</span>
            <span className="px-1.5 py-0.2 bg-slate-950 border border-slate-700 text-[10px] font-mono rounded text-cyan-300 font-bold">
              {activeTileState.drawings?.length || 0}
            </span>
          </button>

          <button
            onClick={handleClearDrawingsForActive}
            className="px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 text-xs font-semibold flex items-center gap-1.5 transition-all"
            title="Effacer tous les dessins du graphique actif"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Effacer Tout</span>
          </button>

          {/* Objects Manager Drawer Popup */}
          <ObjectsManagerDrawer
            isOpen={isObjectsDrawerOpen}
            onClose={() => setIsObjectsDrawerOpen(false)}
            drawings={activeTileState.drawings || []}
            onDeleteDrawing={(id) => handleSingleDeleteDrawing(activeTileId, id)}
            onClearAllDrawings={handleClearDrawingsForActive}
            hoveredDrawingId={hoveredDrawingId}
            onHoverDrawing={setHoveredDrawingId}
          />
        </div>
      </div>

      {/* Grid Canvas Layout */}
      <div
        className={`grid gap-3 transition-all ${
          expandedTileId
            ? 'grid-cols-1'
            : layout === '2x2'
            ? 'grid-cols-1 lg:grid-cols-2'
            : layout === '1x2'
            ? 'grid-cols-1 lg:grid-cols-2'
            : 'grid-cols-1'
        }`}
      >
        {tiles
          .filter((t) => !expandedTileId || t.id === expandedTileId)
          .slice(0, layout === '1x2' && !expandedTileId ? 2 : layout === '1x1' && !expandedTileId ? 1 : 4)
          .map((tile) => (
            <MultiChartTile
              key={tile.id}
              tile={tile}
              utcOffsetHours={utcOffsetHours}
              assets={assets}
              globalSimulating={globalSimulating}
              globalSimSpeed={globalSimSpeed}
              isExpanded={expandedTileId === tile.id}
              isActiveTarget={activeTileId === tile.id}
              activeTool={activeTool}
              activeColor={activeColor}
              hoveredDrawingId={hoveredDrawingId}
              onHoverDrawing={setHoveredDrawingId}
              onSelectActiveTarget={() => setActiveTileId(tile.id)}
              navAction={tileNavAction?.tileId === tile.id ? tileNavAction : null}
              onToggleExpand={() =>
                setExpandedTileId(expandedTileId === tile.id ? null : tile.id)
              }
              onUpdateTile={(updater) =>
                setTiles((prev) => prev.map((t) => (t.id === tile.id ? updater(t) : t)))
              }
              onOpenAi={() => {
                const foundAsset = assets.find((a) => a.symbol === tile.assetSymbol) || assets[0];
                onOpenAiForAsset(foundAsset, [], tile.timeframe);
              }}
              onOpenRiskCalc={() => {
                const foundAsset = assets.find((a) => a.symbol === tile.assetSymbol) || assets[0];
                onOpenRiskCalcForAsset(foundAsset, tile.timeframe, foundAsset.price);
              }}
              onUpdateAssetPrice={onUpdateAssetPrice}
              isReplayActive={isReplayActive}
              replayRewindCount={replayRewindCount}
              replayStepCount={replayStepCount}
              onRemoveTile={tiles.length > 1 ? () => handleRemoveTile(tile.id) : undefined}
            />
          ))}
      </div>
    </div>
  );
};

interface MultiChartTileProps {
  tile: TileState;
  utcOffsetHours: number;
  assets: Asset[];
  globalSimulating: boolean;
  globalSimSpeed: number;
  feedSource?: FeedSourceType;
  isExpanded: boolean;
  isActiveTarget: boolean;
  activeTool: DrawingToolType;
  activeColor: string;
  hoveredDrawingId?: string | null;
  onHoverDrawing?: (id: string | null) => void;
  onSelectActiveTarget: () => void;
  navAction: { action: 'pan_left' | 'pan_right' | 'zoom_in' | 'zoom_out' | 'reset'; timestamp: number } | null;
  onToggleExpand: () => void;
  onUpdateTile: (updater: (prev: TileState) => TileState) => void;
  onOpenAi: () => void;
  onOpenRiskCalc: () => void;
  onUpdateAssetPrice?: (symbol: string, newPrice: number) => void;
  isReplayActive?: boolean;
  replayRewindCount?: number;
  replayStepCount?: number;
  onRemoveTile?: () => void;
}

const MultiChartTile: React.FC<MultiChartTileProps> = ({
  tile,
  utcOffsetHours,
  assets,
  globalSimulating,
  globalSimSpeed,
  feedSource = 'tradingview',
  isExpanded,
  isActiveTarget,
  activeTool,
  activeColor,
  hoveredDrawingId,
  onHoverDrawing,
  onSelectActiveTarget,
  navAction,
  onToggleExpand,
  onUpdateTile,
  onOpenAi,
  onOpenRiskCalc,
  onUpdateAssetPrice,
  isReplayActive = false,
  replayRewindCount = 60,
  replayStepCount = 0,
  onRemoveTile,
}) => {
  const asset = assets.find((a) => a.symbol === tile.assetSymbol) || assets[0];
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [candles, setCandles] = useState<Candle[]>([]);
  const [providerInfo, setProviderInfo] = useState<{ provider: string; isFailover: boolean }>({
    provider: 'Synchronisation...',
    isFailover: false,
  });
  const [isSyncing, setIsSyncing] = useState(false);
  const [isAssetMenuOpen, setIsAssetMenuOpen] = useState(false);
  const [tileSearchQuery, setTileSearchQuery] = useState('');
  const [tileCategoryFilter, setTileCategoryFilter] = useState<'all' | 'crypto' | 'stocks' | 'commodities' | 'forex' | 'indices'>('all');
  const [tileEngine, setTileEngine] = useState<'tradingview' | 'canvas'>('canvas');
  
  // Interactive Viewport State: Pan & Zoom (2D Panning in all directions)
  const [visibleCount, setVisibleCount] = useState<number>(80);
  const [scrollOffset, setScrollOffset] = useState<number>(0);
  const [priceOffset, setPriceOffset] = useState<number>(0);
  
  // Hover & Drawing Interaction States
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [hoverPrice, setHoverPrice] = useState<number | null>(null);
  const [hoveredEraserDrawing, setHoveredEraserDrawing] = useState<ChartDrawing | null>(null);
  const [isPanning, setIsPanning] = useState(false);
  const [panStartX, setPanStartX] = useState(0);
  const [panStartY, setPanStartY] = useState(0);
  const [panStartOffset, setPanStartOffset] = useState(0);
  const [panStartPriceOffset, setPanStartPriceOffset] = useState(0);

  // Drawing creation state
  const [drawStartPoint, setDrawStartPoint] = useState<ChartPoint | null>(null);
  const [drawTempPoint, setDrawTempPoint] = useState<ChartPoint | null>(null);
  const [freehandPoints, setFreehandPoints] = useState<ChartPoint[]>([]);
  const [isDrawingFreehand, setIsDrawingFreehand] = useState(false);

  // Live Candle Countdown Timer State
  const [secondsLeft, setSecondsLeft] = useState<number>(() => getRemainingSecondsForTimeframe(tile.timeframe));

  useEffect(() => {
    setSecondsLeft(getRemainingSecondsForTimeframe(tile.timeframe));
    const timer = setInterval(() => {
      setSecondsLeft(getRemainingSecondsForTimeframe(tile.timeframe));
    }, 1000);
    return () => clearInterval(timer);
  }, [tile.timeframe]);

  const timeframes: Timeframe[] = ['1m', '5m', '15m', '1h', '4h', '1D'];

  // Slice candles when Mode Replay is Active for Backtesting
  const activeCandles = useMemo(() => {
    if (!isReplayActive) return candles;
    const cutoff = Math.max(15, candles.length - replayRewindCount + replayStepCount);
    return candles.slice(0, Math.min(candles.length, cutoff));
  }, [candles, isReplayActive, replayRewindCount, replayStepCount]);

  // Handle Nav Actions from Parent Toolbar
  useEffect(() => {
    if (!navAction) return;
    const { action } = navAction;
    if (action === 'pan_left') {
      setScrollOffset((prev) => Math.min(activeCandles.length - 15, prev + 15));
    } else if (action === 'pan_right') {
      setScrollOffset((prev) => Math.max(0, prev - 15));
    } else if (action === 'zoom_in') {
      setVisibleCount((prev) => Math.max(15, Math.round(prev * 0.8)));
    } else if (action === 'zoom_out') {
      setVisibleCount((prev) => Math.min(activeCandles.length || 300, Math.round(prev * 1.25)));
    } else if (action === 'reset') {
      setScrollOffset(0);
      setVisibleCount(80);
      setPriceOffset(0);
    }
  }, [navAction?.timestamp, activeCandles.length]);

  const filteredTileAssets = assets.filter((a) => {
    const matchesCat = tileCategoryFilter === 'all' || a.category === tileCategoryFilter;
    const q = tileSearchQuery.toLowerCase().trim();
    if (!q) return matchesCat;

    const matchSymbol = a.symbol.toLowerCase().includes(q);
    const matchName = a.name.toLowerCase().includes(q);
    const matchFrenchMetal =
      (q === 'or' || q === 'argent' || q === 'metal' || q === 'métal' || q === 'pétrole' || q === 'petrole') &&
      a.category === 'commodities';
    const matchFrenchAction =
      (q === 'action' || q === 'actions' || q === 'stock' || q === 'stocks') && a.category === 'stocks';
    const matchFrenchIndice =
      (q === 'indice' || q === 'indices' || q === 'index' || q === 'dax' || q === 'nasdaq' || q === 'sp500' || q === 'dow' || q === 'dxy' || q === 'usdx') &&
      a.category === 'indices';
    const matchFrenchCrypto =
      (q === 'crypto' || q === 'cryptos' || q === 'cryptomonnaie' || q === 'bitcoin') && a.category === 'crypto';
    const matchFrenchForex =
      (q === 'forex' || q === 'devise' || q === 'devises') && a.category === 'forex';

    return matchesCat && (matchSymbol || matchName || matchFrenchMetal || matchFrenchAction || matchFrenchIndice || matchFrenchCrypto || matchFrenchForex);
  });

  const loadCandles = async (forceRefresh = false) => {
    setIsSyncing(true);
    try {
      const res = await fetchUnifiedCandles(asset.symbol, tile.timeframe, asset.price, asset.decimals, feedSource, forceRefresh);
      if (res) {
        setCandles(res.candles);
        setProviderInfo({ provider: res.provider, isFailover: res.isFailover });
      }
    } finally {
      setIsSyncing(false);
    }
  };

  // Fetch candles for tile with unified multi-provider failover
  useEffect(() => {
    let isSubscribed = true;

    async function initialLoad(forceRefresh = false) {
      const res = await fetchUnifiedCandles(asset.symbol, tile.timeframe, asset.price, asset.decimals, feedSource, forceRefresh);
      if (isSubscribed && res) {
        setCandles(res.candles);
        setProviderInfo({ provider: res.provider, isFailover: res.isFailover });
      }
    }

    initialLoad(true);

    const handleSync = () => {
      if (isSubscribed) initialLoad(true);
    };

    window.addEventListener('api_keys_updated', handleSync);
    window.addEventListener('api_key_rate_limited', handleSync);
    window.addEventListener('app_force_refresh', handleSync);

    return () => {
      isSubscribed = false;
      window.removeEventListener('api_keys_updated', handleSync);
      window.removeEventListener('api_key_rate_limited', handleSync);
      window.removeEventListener('app_force_refresh', handleSync);
    };
  }, [tile.assetSymbol, tile.timeframe, asset.symbol, feedSource]);

  // Real-time stream for this tile (Binance WebSocket for crypto/gold, 5s real public polling for others)
  useEffect(() => {
    if (isReplayActive) return;

    if (toBinancePair(asset.symbol, asset.category)) {
      const unsubscribe = connectBinanceStream(asset.symbol, tile.timeframe, (liveCandle, livePrice) => {
        if (onUpdateAssetPrice && Math.abs(livePrice - asset.price) > 0.0001) {
          onUpdateAssetPrice(asset.symbol, livePrice);
        }
        setCandles((prevCandles) => {
          if (prevCandles.length === 0) return [liveCandle];
          const last = prevCandles[prevCandles.length - 1];
          if (liveCandle.time === last.time) {
            const updated = [...prevCandles];
            updated[updated.length - 1] = {
              ...last,
              close: livePrice,
              high: Math.max(last.high, livePrice),
              low: Math.min(last.low, livePrice),
              volume: liveCandle.volume,
            };
            return updated;
          } else if (liveCandle.time > last.time) {
            return [...prevCandles.slice(1), liveCandle];
          }
          return prevCandles;
        });
      });
      return () => unsubscribe();
    }

    const timer = setInterval(async () => {
      try {
        const res = await fetchUnifiedCandles(asset.symbol, tile.timeframe, asset.price, asset.decimals, feedSource, true);
        if (res && res.candles.length > 0) {
          const latest = res.candles[res.candles.length - 1];
          if (onUpdateAssetPrice && Math.abs(latest.close - asset.price) > 0.0001) {
            onUpdateAssetPrice(asset.symbol, latest.close);
          }
          setCandles((prevCandles) => {
            if (prevCandles.length === 0) return res.candles;
            const last = prevCandles[prevCandles.length - 1];
            if (latest.time === last.time) {
              const updated = [...prevCandles];
              updated[updated.length - 1] = latest;
              return updated;
            } else if (latest.time > last.time) {
              return [...prevCandles.slice(1), latest];
            }
            return prevCandles;
          });
        }
      } catch {
        // retain current real candles
      }
    }, 5000);

    return () => clearInterval(timer);
  }, [asset.symbol, asset.category, asset.decimals, tile.timeframe, feedSource, isReplayActive]);

  // Mouse Wheel Zoom Listener
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (activeCandles.length === 0) return;

      const zoomFactor = e.deltaY < 0 ? 0.85 : 1.18;
      setVisibleCount((prev) => {
        const next = Math.min(activeCandles.length, Math.max(15, Math.round(prev * zoomFactor)));
        return next;
      });
    };

    canvas.addEventListener('wheel', handleWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', handleWheel);
  }, [activeCandles.length]);

  // Viewport Calculation
  const effectiveCount = Math.min(activeCandles.length || 1, Math.max(10, visibleCount));
  const maxOffset = Math.max(0, activeCandles.length - effectiveCount);
  const currentOffset = Math.max(0, Math.min(maxOffset, scrollOffset));

  const endIndex = Math.min(activeCandles.length, Math.max(effectiveCount, activeCandles.length - currentOffset));
  const startIndex = Math.max(0, endIndex - effectiveCount);
  const visibleCandles = activeCandles.slice(startIndex, endIndex);
  const count = visibleCandles.length || 1;

  // Helper: map canvas mouse coordinates to chart { candleIndex, price }
  const getPointFromMouse = (clientX: number, clientY: number): ChartPoint | null => {
    const canvas = canvasRef.current;
    if (!canvas || visibleCandles.length === 0) return null;

    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;

    const paddingRight = 75;
    const rightCandleOffset = 50;
    const paddingTop = 20;
    const paddingBottom = 25;
    const paddingLeft = 10;
    const fullChartWidth = rect.width - paddingRight - paddingLeft;
    const candleAreaWidth = fullChartWidth - rightCandleOffset;
    const chartHeight = rect.height - paddingBottom - paddingTop;

    const relativeIdx = Math.floor(((x - paddingLeft) / candleAreaWidth) * count);
    const candleIndex = Math.min(activeCandles.length - 1, Math.max(0, startIndex + relativeIdx));

    const highs = visibleCandles.map((c) => c.high);
    const lows = visibleCandles.map((c) => c.low);
    let minP = Math.min(...lows) + priceOffset;
    let maxP = Math.max(...highs) + priceOffset;
    if (minP === maxP) {
      minP *= 0.99;
      maxP *= 1.01;
    }
    const rangeP = maxP - minP;

    const price = maxP - ((y - paddingTop) / chartHeight) * rangeP;
    return { candleIndex, price };
  };

  // Canvas High-DPI Rendering
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || activeCandles.length === 0) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const width = rect.width;
    const height = rect.height;

    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);

    ctx.clearRect(0, 0, width, height);

    const paddingRight = 75;
    const rightCandleOffset = 50;
    const paddingBottom = 25;
    const paddingTop = 20;
    const paddingLeft = 10;

    const fullChartWidth = width - paddingRight - paddingLeft;
    const candleAreaWidth = fullChartWidth - rightCandleOffset;
    const chartHeight = height - paddingBottom - paddingTop;

    const highs = visibleCandles.map((c) => c.high);
    const lows = visibleCandles.map((c) => c.low);

    let minPrice = Math.min(...lows) + priceOffset;
    let maxPrice = Math.max(...highs) + priceOffset;

    if (minPrice === maxPrice) {
      minPrice *= 0.99;
      maxPrice *= 1.01;
    }

    const priceRange = maxPrice - minPrice;

    const getX = (idx: number) => paddingLeft + ((idx - startIndex) / Math.max(1, count - 1)) * candleAreaWidth;
    const getY = (val: number) =>
      paddingTop + chartHeight - ((val - minPrice) / priceRange) * chartHeight;

    const barWidth = Math.max(2, Math.floor(candleAreaWidth / count) - 2);

    // --- DRAW RIGHT PRICE SCALE BACKDROP ---
    ctx.fillStyle = '#090d16';
    ctx.fillRect(paddingLeft + fullChartWidth, paddingTop - 10, paddingRight, chartHeight + 35);
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(paddingLeft + fullChartWidth, paddingTop - 10);
    ctx.lineTo(paddingLeft + fullChartWidth, paddingTop + chartHeight + 15);
    ctx.stroke();

    // --- PRECISE ADAPTIVE PRICE SCALE TICKS (No background horizontal grid lines) ---
    const ticks = calculatePriceScaleTicks(minPrice, maxPrice, asset.decimals, 6);
    ticks.forEach((tick) => {
      const y = getY(tick.price);
      if (y >= paddingTop && y <= paddingTop + chartHeight) {
        ctx.fillStyle = tick.isMajor ? '#f1f5f9' : '#94a3b8';
        ctx.font = tick.isMajor ? 'bold 10px monospace' : '9px monospace';
        ctx.textAlign = 'left';
        ctx.fillText(tick.formatted, paddingLeft + fullChartWidth + 5, y + 3.5);
      }
    });

    // --- LIVE CURRENT PRICE BADGE & DASHED PRICE LINE ---
    const latestCandle = activeCandles[activeCandles.length - 1];
    if (latestCandle) {
      const currentPrice = latestCandle.close;
      const isBullish = latestCandle.close >= latestCandle.open;
      const currentY = getY(currentPrice);

      if (currentY >= paddingTop && currentY <= paddingTop + chartHeight) {
        ctx.strokeStyle = isBullish ? '#10b981' : '#ef4444';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(paddingLeft, currentY);
        ctx.lineTo(paddingLeft + fullChartWidth, currentY);
        ctx.stroke();
        ctx.setLineDash([]);

        const badgeX = paddingLeft + fullChartWidth + 2;
        const badgeW = paddingRight - 4;
        const badgeH = 26;
        const badgeY = currentY - badgeH / 2;

        ctx.fillStyle = isBullish ? '#10b981' : '#ef4444';
        ctx.beginPath();
        if (typeof (ctx as any).roundRect === 'function') {
          (ctx as any).roundRect(badgeX, badgeY, badgeW, badgeH, 3);
        } else {
          ctx.fillRect(badgeX, badgeY, badgeW, badgeH);
        }
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 10px monospace';
        ctx.textAlign = 'center';
        const priceFormatted = formatPriceDetailed(currentPrice, asset.decimals);
        ctx.fillText(priceFormatted, badgeX + badgeW / 2, currentY - 2);

        ctx.fillStyle = isReplayActive ? '#f59e0b' : 'rgba(255, 255, 255, 0.9)';
        ctx.font = 'bold 8.5px monospace';
        const countdownStr = isReplayActive ? `BAR +${replayStepCount}` : formatCountdownTime(secondsLeft);
        ctx.fillText(countdownStr, badgeX + badgeW / 2, currentY + 8);
      }
    }

    // Candles or Line
    if (tile.chartType === 'candlestick') {
      visibleCandles.forEach((c, i) => {
        const globalIdx = startIndex + i;
        const x = getX(globalIdx);
        const openY = getY(c.open);
        const closeY = getY(c.close);
        const highY = getY(c.high);
        const lowY = getY(c.low);
        const isBullish = c.close >= c.open;
        const color = isBullish ? '#10b981' : '#ef4444';

        ctx.strokeStyle = color;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x, highY);
        ctx.lineTo(x, lowY);
        ctx.stroke();

        ctx.fillStyle = color;
        const bodyTop = Math.min(openY, closeY);
        const bodyHeight = Math.max(1.5, Math.abs(openY - closeY));
        ctx.fillRect(x - barWidth / 2, bodyTop, barWidth, bodyHeight);
      });
    } else {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      visibleCandles.forEach((c, i) => {
        const globalIdx = startIndex + i;
        const x = getX(globalIdx);
        const y = getY(c.close);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }

    // DRAWINGS RENDERING FOR THIS TILE
    const tileDrawings = tile.drawings || [];
    tileDrawings.forEach((d) => {
      const isHoveredTarget = hoveredDrawingId === d.id || hoveredEraserDrawing?.id === d.id;

      ctx.save();
      if (isHoveredTarget) {
        ctx.strokeStyle = '#ef4444';
        ctx.fillStyle = '#ef4444';
        ctx.lineWidth = (d.lineWidth || 2) + 2.5;
        ctx.shadowColor = '#ef4444';
        ctx.shadowBlur = 10;
      } else {
        ctx.strokeStyle = d.color;
        ctx.fillStyle = d.color;
        ctx.lineWidth = d.lineWidth || 1.8;
        ctx.shadowBlur = 0;
      }

      if (d.type === 'horizontal' && d.points[0]) {
        const y = getY(d.points[0].price);
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(paddingLeft, y);
        ctx.lineTo(paddingLeft + fullChartWidth, y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.font = 'bold 10px monospace';
        ctx.fillText(`$${d.points[0].price.toFixed(asset.decimals)}`, paddingLeft + fullChartWidth + 5, y - 3);
      } else if (d.type === 'trendline' && d.points.length >= 2) {
        const x1 = getX(d.points[0].candleIndex);
        const y1 = getY(d.points[0].price);
        const x2 = getX(d.points[1].candleIndex);
        const y2 = getY(d.points[1].price);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      } else if (d.type === 'rectangle' && d.points.length >= 2) {
        const x1 = getX(d.points[0].candleIndex);
        const y1 = getY(d.points[0].price);
        const x2 = getX(d.points[1].candleIndex);
        const y2 = getY(d.points[1].price);
        const rx = Math.min(x1, x2);
        const ry = Math.min(y1, y2);
        const rw = Math.abs(x2 - x1);
        const rh = Math.abs(y2 - y1);
        ctx.fillStyle = isHoveredTarget ? '#ef444430' : d.color + '20';
        ctx.fillRect(rx, ry, rw, rh);
        ctx.strokeRect(rx, ry, rw, rh);

        // Render text in exact center of rectangle if present
        if (d.text) {
          ctx.font = 'bold 11px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const cx = rx + rw / 2;
          const cy = ry + rh / 2;

          const textWidth = ctx.measureText(d.text).width;
          const bgW = textWidth + 14;
          const bgH = 22;

          ctx.fillStyle = '#0f172aee'; // slate-900 background badge
          ctx.fillRect(cx - bgW / 2, cy - bgH / 2, bgW, bgH);
          ctx.strokeStyle = d.color;
          ctx.lineWidth = 1;
          ctx.strokeRect(cx - bgW / 2, cy - bgH / 2, bgW, bgH);

          ctx.fillStyle = '#f8fafc';
          ctx.fillText(d.text, cx, cy);

          ctx.textAlign = 'left';
          ctx.textBaseline = 'alphabetic';
        }
      } else if (d.type === 'measure_pips' && d.points.length >= 2) {
        const p1 = d.points[0];
        const p2 = d.points[1];
        const x1 = getX(p1.candleIndex);
        const y1 = getY(p1.price);
        const x2 = getX(p2.candleIndex);
        const y2 = getY(p2.price);

        const rx = Math.min(x1, x2);
        const ry = Math.min(y1, y2);
        const rw = Math.max(Math.abs(x2 - x1), 16);
        const rh = Math.max(Math.abs(y2 - y1), 16);

        const priceDiff = p2.price - p1.price;
        const isBullish = priceDiff >= 0;
        const color = isBullish ? '#10b981' : '#f43f5e';

        ctx.fillStyle = isBullish ? 'rgba(16, 185, 129, 0.16)' : 'rgba(244, 63, 94, 0.16)';
        ctx.fillRect(rx, ry, rw, rh);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(rx, ry, rw, rh);

        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.setLineDash([]);

        const pct = (priceDiff / (p1.price || 1)) * 100;
        let pips = 0;
        if (asset.decimals === 4) {
          pips = priceDiff * 10000;
        } else if (asset.decimals === 2 && asset.category === 'forex') {
          pips = priceDiff * 100;
        } else {
          pips = priceDiff;
        }

        const candleCount = Math.abs(p2.candleIndex - p1.candleIndex) + 1;
        const signStr = priceDiff >= 0 ? '+' : '';
        const pipsLabel = asset.category === 'forex' ? `${signStr}${pips.toFixed(1)} Pips` : `${signStr}${pips.toFixed(asset.decimals)} Ticks`;

        const line1 = `${isBullish ? 'ACHAT / LONG ⬆' : 'VENTE / SHORT ⬇'}`;
        const line2 = `${signStr}$${priceDiff.toFixed(asset.decimals)} (${signStr}${pct.toFixed(2)}%)`;
        const line3 = `${pipsLabel} • ${candleCount} Bougies`;

        const cx = rx + rw / 2;
        const cy = ry + rh / 2;
        const badgeW = 150;
        const badgeH = 50;

        ctx.fillStyle = '#0f172aee';
        ctx.fillRect(cx - badgeW / 2, cy - badgeH / 2, badgeW, badgeH);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.strokeRect(cx - badgeW / 2, cy - badgeH / 2, badgeW, badgeH);

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        ctx.fillStyle = color;
        ctx.font = 'bold 11px sans-serif';
        ctx.fillText(line1, cx, cy - 15);

        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 10px monospace';
        ctx.fillText(line2, cx, cy);

        ctx.fillStyle = '#94a3b8';
        ctx.font = '9px monospace';
        ctx.fillText(line3, cx, cy + 15);

        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
      } else if (d.type === 'pencil' && d.freehandPoints) {
        ctx.beginPath();
        d.freehandPoints.forEach((pt, idx) => {
          const x = getX(pt.candleIndex);
          const y = getY(pt.price);
          if (idx === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
      } else if (d.type === 'text' && d.points[0]) {
        const x = getX(d.points[0].candleIndex);
        const y = getY(d.points[0].price);
        ctx.font = 'bold 11px sans-serif';
        ctx.fillText(d.text || 'Annotation', x, y);
      }

      ctx.restore();
    });

    // Temp In-Progress Drawing Preview
    if (drawStartPoint && drawTempPoint) {
      ctx.strokeStyle = activeColor;
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);

      const x1 = getX(drawStartPoint.candleIndex);
      const y1 = getY(drawStartPoint.price);
      const x2 = getX(drawTempPoint.candleIndex);
      const y2 = getY(drawTempPoint.price);

      if (activeTool === 'trendline') {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      } else if (activeTool === 'rectangle' || activeTool === 'measure_pips') {
        const rx = Math.min(x1, x2);
        const ry = Math.min(y1, y2);
        const rw = Math.abs(x2 - x1);
        const rh = Math.abs(y2 - y1);
        ctx.strokeRect(rx, ry, rw, rh);
      }
      ctx.setLineDash([]);
    }

    // Freehand live preview
    if (isDrawingFreehand && freehandPoints.length > 0) {
      ctx.strokeStyle = activeColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      freehandPoints.forEach((pt, idx) => {
        const x = getX(pt.candleIndex);
        const y = getY(pt.price);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }

    // Horizontal Alert Price Line
    if (tile.drawingLinePrice !== null) {
      const y = getY(tile.drawingLinePrice);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(paddingLeft, y);
      ctx.lineTo(paddingLeft + fullChartWidth, y);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#fbbf24';
      ctx.font = 'bold 9px monospace';
      ctx.fillText(`Alerte: $${tile.drawingLinePrice.toFixed(asset.decimals)}`, paddingLeft + 5, y - 3);
    }

    // X-Axis Time Labels
    const step = Math.max(1, Math.floor(count / 5));
    visibleCandles.forEach((c, i) => {
      if (i % step === 0) {
        const globalIdx = startIndex + i;
        const x = getX(globalIdx);
        const dateObj = new Date(c.time * 1000);
        const utcHours = dateObj.getUTCHours() + utcOffsetHours;
        const adjustedHours = (utcHours + 24) % 24;
        const mins = dateObj.getUTCMinutes().toString().padStart(2, '0');
        const formattedUtcTime = `${adjustedHours.toString().padStart(2, '0')}:${mins}`;

        ctx.fillStyle = '#64748b';
        ctx.font = '10px monospace';
        ctx.fillText(formattedUtcTime, x - 14, height - 6);
      }
    });

    // Crosshair line when hovering
    if (hoverIndex !== null && hoverIndex >= 0 && hoverIndex < count) {
      const globalIdx = startIndex + hoverIndex;
      const x = getX(globalIdx);
      ctx.strokeStyle = isActiveTarget ? '#38bdf8' : '#64748b';
      ctx.lineWidth = 0.8;
      ctx.setLineDash([2, 2]);
      ctx.beginPath();
      ctx.moveTo(x, paddingTop);
      ctx.lineTo(x, paddingTop + chartHeight);
      ctx.stroke();

      if (hoverPrice !== null) {
        const y = getY(hoverPrice);
        ctx.beginPath();
        ctx.moveTo(paddingLeft, y);
        ctx.lineTo(paddingLeft + fullChartWidth, y);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }
  }, [
    candles,
    tile.chartType,
    tile.drawingLinePrice,
    tile.drawings,
    visibleCount,
    priceOffset,
    scrollOffset,
    hoverIndex,
    hoverPrice,
    hoveredDrawingId,
    hoveredEraserDrawing,
    asset.decimals,
    utcOffsetHours,
    drawStartPoint,
    drawTempPoint,
    freehandPoints,
    isDrawingFreehand,
    activeColor,
    activeTool,
    isActiveTarget,
  ]);

  // Mouse Handlers for Drawing, Eraser & 2D Free Mouse Panning
  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    onSelectActiveTarget();
    const pt = getPointFromMouse(e.clientX, e.clientY);

    if (activeTool === 'cursor') {
      setIsPanning(true);
      setPanStartX(e.clientX);
      setPanStartY(e.clientY);
      setPanStartOffset(scrollOffset);
      setPanStartPriceOffset(priceOffset);
      return;
    }

    if (!pt) return;

    if (activeTool === 'eraser') {
      // Delete specific drawing targeted under cursor
      if (tile.drawings && tile.drawings.length > 0 && visibleCandles.length > 0) {
        const highs = visibleCandles.map((c) => c.high);
        const lows = visibleCandles.map((c) => c.low);
        let minP = Math.min(...lows) + priceOffset;
        let maxP = Math.max(...highs) + priceOffset;
        if (minP === maxP) {
          minP *= 0.99;
          maxP *= 1.01;
        }
        const rangeP = maxP - minP;

        const targetDrawing = findDrawingAtPoint(tile.drawings, pt, rangeP);
        if (targetDrawing) {
          const updated = tile.drawings.filter((d) => d.id !== targetDrawing.id);
          onUpdateTile((prev) => ({ ...prev, drawings: updated }));
          setHoveredEraserDrawing(null);
          if (onHoverDrawing) onHoverDrawing(null);
        } else {
          // Fallback to closest first point
          const updated = tile.drawings.filter((d) => {
            if (d.points[0]) {
              return Math.abs(d.points[0].price - pt.price) > (asset.price * 0.02);
            }
            return true;
          });
          onUpdateTile((prev) => ({ ...prev, drawings: updated }));
        }
      }
      return;
    }

    if (activeTool === 'horizontal') {
      const newDrawing: ChartDrawing = {
        id: 'drw-' + Date.now(),
        type: 'horizontal',
        points: [pt],
        color: activeColor,
        lineWidth: 2,
      };
      onUpdateTile((prev) => ({
        ...prev,
        drawings: [...(prev.drawings || []), newDrawing],
      }));
      return;
    }

    if (activeTool === 'text') {
      const label = window.prompt('Entrez votre texte / annotation :', 'Zone Clé');
      if (label) {
        const newDrawing: ChartDrawing = {
          id: 'drw-' + Date.now(),
          type: 'text',
          points: [pt],
          color: activeColor,
          lineWidth: 2,
          text: label,
        };
        onUpdateTile((prev) => ({
          ...prev,
          drawings: [...(prev.drawings || []), newDrawing],
        }));
      }
      return;
    }

    if (activeTool === 'pencil') {
      setIsDrawingFreehand(true);
      setFreehandPoints([pt]);
      return;
    }

    if (['trendline', 'rectangle', 'measure_pips'].includes(activeTool)) {
      if (!drawStartPoint) {
        setDrawStartPoint(pt);
      } else {
        let text: string | undefined = undefined;
        if (activeTool === 'rectangle') {
          const userTxt = window.prompt('Texte au centre du rectangle (Optionnel - laisser vide si aucun) :', '');
          if (userTxt && userTxt.trim()) {
            text = userTxt.trim();
          }
        }
        const newDrawing: ChartDrawing = {
          id: 'drw-' + Date.now(),
          type: activeTool,
          points: [drawStartPoint, pt],
          color: activeColor,
          lineWidth: 2,
          text,
        };
        onUpdateTile((prev) => ({
          ...prev,
          drawings: [...(prev.drawings || []), newDrawing],
        }));
        setDrawStartPoint(null);
        setDrawTempPoint(null);
      }
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const pt = getPointFromMouse(e.clientX, e.clientY);
    if (pt) {
      const canvas = canvasRef.current;
      if (canvas) {
        const rect = canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const ratio = x / rect.width;
        const idx = Math.floor(ratio * visibleCandles.length);
        setHoverIndex(Math.max(0, Math.min(visibleCandles.length - 1, idx)));
        setHoverPrice(pt.price);
      }
    }

    if (isPanning) {
      const diffX = e.clientX - panStartX;
      const diffY = e.clientY - panStartY;

      const canvas = canvasRef.current;
      if (canvas && visibleCandles.length > 0) {
        const rect = canvas.getBoundingClientRect();
        const chartHeight = Math.max(1, rect.height - 45);

        const highs = visibleCandles.map((c) => c.high);
        const lows = visibleCandles.map((c) => c.low);
        let minP = Math.min(...lows);
        let maxP = Math.max(...highs);
        if (minP === maxP) {
          minP *= 0.99;
          maxP *= 1.01;
        }
        const rangeP = maxP - minP;

        const candlesMoved = Math.round(diffX / 10);
        const priceShift = (diffY / chartHeight) * rangeP;

        setScrollOffset(Math.max(0, Math.min(candles.length - 15, panStartOffset + candlesMoved)));
        setPriceOffset(panStartPriceOffset + priceShift);
      }
      return;
    }

    if (isDrawingFreehand && pt) {
      setFreehandPoints((prev) => [...prev, pt]);
      return;
    }

    if (drawStartPoint && pt) {
      setDrawTempPoint(pt);
    }
  };

  const handleMouseUp = () => {
    if (isPanning) {
      setIsPanning(false);
    }

    if (isDrawingFreehand) {
      if (freehandPoints.length > 1) {
        const newDrawing: ChartDrawing = {
          id: 'drw-' + Date.now(),
          type: 'pencil',
          points: [freehandPoints[0], freehandPoints[freehandPoints.length - 1]],
          color: activeColor,
          lineWidth: 2,
          freehandPoints,
        };
        onUpdateTile((prev) => ({
          ...prev,
          drawings: [...(prev.drawings || []), newDrawing],
        }));
      }
      setIsDrawingFreehand(false);
      setFreehandPoints([]);
    }
  };

  const lastCandle = (isReplayActive && activeCandles.length > 0)
    ? activeCandles[activeCandles.length - 1]
    : (candles[candles.length - 1] || { close: asset.price, open: asset.price });
  const isPositive = lastCandle.close >= lastCandle.open;

  return (
    <div
      ref={containerRef}
      onClick={onSelectActiveTarget}
      className={`bg-slate-900 border rounded-xl overflow-hidden shadow-xl flex flex-col transition-all ${
        isActiveTarget ? 'border-cyan-500 ring-1 ring-cyan-500/40' : 'border-slate-800'
      } ${isExpanded ? 'h-[720px]' : 'h-[480px]'}`}
    >
      {/* Tile Header Bar */}
      <div className="px-3 py-2 bg-slate-950 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
        {/* Asset Selector & Target Indicator */}
        <div className="relative flex items-center gap-2">
          {isActiveTarget && (
            <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping" title="Graphique Actif Sélectionné" />
          )}

          <button
            onClick={() => setIsAssetMenuOpen(!isAssetMenuOpen)}
            className="flex items-center gap-2 bg-slate-800 hover:bg-slate-750 px-2.5 py-1 rounded-lg font-bold text-slate-100 transition-colors border border-slate-700"
          >
            <span>{asset.symbol}</span>
            <div
              className={`flex items-center text-[10px] font-mono px-1 rounded ${
                isPositive ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'
              }`}
            >
              ${lastCandle.close.toFixed(asset.decimals)}
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          </button>

          {isAssetMenuOpen && (
            <>
              <div className="fixed inset-0 z-40 bg-slate-950/70 backdrop-blur-sm" onClick={() => setIsAssetMenuOpen(false)} />
              <div className="absolute left-0 top-full mt-1 w-80 bg-slate-900 border border-slate-700/90 rounded-2xl shadow-[0_25px_60px_rgba(0,0,0,0.95)] z-50 overflow-hidden py-2.5 space-y-2">
                {/* Search & Category Filter Header */}
                <div className="px-2.5 pb-2 border-b border-slate-800 space-y-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-cyan-400 absolute left-2.5 top-2" />
                    <input
                      type="text"
                      value={tileSearchQuery}
                      onChange={(e) => setTileSearchQuery(e.target.value)}
                      placeholder="Rechercher Actions (NVDA), Indices (NAS100), Crypto (BTC), Forex, Or..."
                      autoFocus
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg pl-8 pr-6 py-1.5 text-xs font-medium text-slate-100 placeholder-slate-400 focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400/50"
                    />
                    {tileSearchQuery && (
                      <button
                        onClick={() => setTileSearchQuery('')}
                        className="absolute right-2 top-1.5 text-slate-400 hover:text-slate-100"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1 overflow-x-auto text-[10px] no-scrollbar">
                    {[
                      { id: 'all', label: 'Tous' },
                      { id: 'indices', label: 'Indices' },
                      { id: 'crypto', label: 'Crypto' },
                      { id: 'stocks', label: 'Actions' },
                      { id: 'commodities', label: 'Métaux' },
                      { id: 'forex', label: 'Forex' },
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        onClick={() => setTileCategoryFilter(tab.id as any)}
                        className={`px-1.5 py-0.5 rounded whitespace-nowrap ${
                          tileCategoryFilter === tab.id
                            ? 'bg-cyan-500/20 text-cyan-300 font-bold border border-cyan-500/40'
                            : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* List of matching assets */}
                <div className="max-h-52 overflow-y-auto divide-y divide-slate-800">
                  {filteredTileAssets.length > 0 ? (
                    filteredTileAssets.map((a) => (
                      <button
                        key={a.symbol}
                        onClick={() => {
                          onUpdateTile((prev) => ({ ...prev, assetSymbol: a.symbol }));
                          setIsAssetMenuOpen(false);
                        }}
                        className={`w-full px-2.5 py-1.5 text-left flex items-center justify-between hover:bg-slate-800 text-xs ${
                          asset.symbol === a.symbol ? 'bg-slate-800 font-bold text-cyan-400' : 'text-slate-200'
                        }`}
                      >
                        <div>
                          <div className="font-bold flex items-center gap-1">
                            <span>{a.symbol}</span>
                            <span className="text-[9px] font-normal text-slate-400">({a.category})</span>
                          </div>
                          <div className="text-[10px] text-slate-400 truncate max-w-[140px]">{a.name}</div>
                        </div>
                        <span className="font-mono text-[11px] text-slate-200">${a.price}</span>
                      </button>
                    ))
                  ) : (
                    <div className="p-3 text-center text-[11px] text-slate-400">
                      Aucun actif trouvé
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Timeframe Selector */}
        <div className="flex items-center gap-1 bg-slate-900 p-0.5 rounded-lg border border-slate-800">
          {timeframes.map((tf) => (
            <button
              key={tf}
              onClick={() => onUpdateTile((prev) => ({ ...prev, timeframe: tf }))}
              className={`px-2 py-0.5 text-[11px] font-mono rounded transition-all ${
                tile.timeframe === tf
                  ? 'bg-emerald-500 text-slate-950 font-bold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tf}
            </button>
          ))}
        </div>

        {/* Local Pan & Zoom Controls for Tile */}
        <div className="flex items-center gap-1 bg-slate-950 px-2 py-0.5 rounded-lg border border-slate-800 text-[11px] font-mono">
          <button
            onClick={() => setScrollOffset((prev) => Math.min(candles.length - 15, prev + 15))}
            className="p-1 hover:text-cyan-400"
            title="Reculer (◄)"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setScrollOffset((prev) => Math.max(0, prev - 15))}
            className="p-1 hover:text-cyan-400"
            title="Avancer (►)"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setVisibleCount((prev) => Math.max(15, Math.round(prev * 0.8)))}
            className="p-1 hover:text-emerald-400"
            title="Zoom +"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setVisibleCount((prev) => Math.min(candles.length || 300, Math.round(prev * 1.25)))}
            className="p-1 hover:text-emerald-400"
            title="Zoom -"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => {
              setScrollOffset(0);
              setVisibleCount(80);
              setPriceOffset(0);
            }}
            className="p-1 hover:text-amber-400"
            title="Réinitialiser la vue 2D (Position & Zoom)"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        </div>

        {/* Engine Switch & Provider Source Badge & Action Buttons */}
        <div className="flex items-center gap-1.5">
          <div className="bg-slate-900 p-0.5 rounded border border-slate-800 flex items-center text-[10px]">
            <button
              onClick={() => setTileEngine('tradingview')}
              className={`px-1.5 py-0.5 rounded font-bold transition-all ${
                tileEngine === 'tradingview'
                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              TV Direct
            </button>
            <button
              onClick={() => setTileEngine('canvas')}
              className={`px-1.5 py-0.5 rounded font-bold transition-all ${
                tileEngine === 'canvas'
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Canvas
            </button>
          </div>

          <div
            className={`hidden sm:flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded border ${
              providerInfo.isFailover
                ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
            }`}
            title={`Source des données : ${providerInfo.provider}`}
          >
            <Activity className="w-3 h-3 animate-pulse" />
            <span className="truncate max-w-[110px]">{providerInfo.provider}</span>
          </div>

          <button
            onClick={() => loadCandles(true)}
            disabled={isSyncing}
            className={`p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors ${
              isSyncing ? 'animate-spin opacity-60' : ''
            }`}
            title="Resynchroniser la source"
          >
            <RefreshCw className="w-3.5 h-3.5 text-cyan-400" />
          </button>

          <button
            onClick={onOpenAi}
            className="p-1.5 rounded bg-slate-800 hover:bg-cyan-500/20 hover:text-cyan-300 text-slate-300 transition-colors"
            title="Analyse IA Gemini"
          >
            <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
          </button>

          <button
            onClick={onOpenRiskCalc}
            className="p-1.5 rounded bg-slate-800 hover:bg-emerald-500/20 hover:text-emerald-300 text-slate-300 transition-colors"
            title="Calculateur Risque"
          >
            <Calculator className="w-3.5 h-3.5 text-emerald-400" />
          </button>

          <button
            onClick={onToggleExpand}
            className="p-1.5 rounded bg-slate-800 hover:bg-slate-750 text-slate-300 transition-colors"
            title={isExpanded ? 'Réduire' : 'Agrandir ce graphique'}
          >
            {isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>

          {onRemoveTile && (
            <button
              onClick={onRemoveTile}
              className="p-1.5 rounded bg-slate-800 hover:bg-rose-500/20 hover:text-rose-400 text-slate-400 transition-colors"
              title="Fermer ce graphique (Garder min 1)"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Main Tile Workspace: TradingView Direct or Canvas */}
      {tileEngine === 'tradingview' ? (
        <div className="flex-1 relative bg-slate-950 p-1">
          <TradingViewOfficialWidget symbol={asset.symbol} timeframe={tile.timeframe} height="h-full min-h-[340px]" showDetailsBar={false} />
        </div>
      ) : (
        <div className="flex-1 relative bg-slate-950 overflow-hidden">
        {/* Floating Real-Time Candle Tracker Badge & Timer */}
        <div className="absolute top-2 right-2 z-20 pointer-events-none">
          <LiveCandleBadge
            symbol={asset.symbol}
            price={lastCandle.close}
            decimals={asset.decimals}
            timeframe={tile.timeframe}
            openPrice={lastCandle.open}
            compact={true}
          />
        </div>

        <canvas
          ref={canvasRef}
          className={`w-full h-full block ${
            activeTool === 'cursor'
              ? 'cursor-grab active:cursor-grabbing'
              : activeTool === 'eraser'
              ? 'cursor-pointer'
              : 'cursor-crosshair'
          }`}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onDoubleClick={() => {
            setScrollOffset(0);
            setVisibleCount(80);
            setPriceOffset(0);
          }}
          onMouseLeave={() => {
            setHoverIndex(null);
            setHoverPrice(null);
            setIsPanning(false);
          }}
        />

        {/* Hover OHLCT & 2D Pan Reset Badge */}
        <div className="absolute top-2 left-2 flex items-center gap-2 pointer-events-none z-20">
          {hoverIndex !== null && visibleCandles[hoverIndex] && (
            <div className="bg-slate-900/90 border border-slate-800 px-2 py-1 rounded text-[10px] font-mono text-slate-300 flex items-center gap-2 shadow-lg">
              <span>O: ${visibleCandles[hoverIndex].open.toFixed(asset.decimals)}</span>
              <span>H: ${visibleCandles[hoverIndex].high.toFixed(asset.decimals)}</span>
              <span>L: ${visibleCandles[hoverIndex].low.toFixed(asset.decimals)}</span>
              <span>C: ${visibleCandles[hoverIndex].close.toFixed(asset.decimals)}</span>
            </div>
          )}

          {(scrollOffset !== 0 || priceOffset !== 0) && (
            <button
              onClick={() => {
                setScrollOffset(0);
                setVisibleCount(80);
                setPriceOffset(0);
              }}
              className="pointer-events-auto bg-amber-500/20 text-amber-300 hover:bg-amber-500/30 border border-amber-500/40 px-2 py-0.5 rounded text-[10px] font-mono font-semibold flex items-center gap-1 shadow-md transition-all"
              title="Double-cliquer sur le graphique pour réinitialiser le déplacement 2D"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Réinit. Vue 2D</span>
            </button>
          )}
        </div>
      </div>
      )}
    </div>
  );
};
