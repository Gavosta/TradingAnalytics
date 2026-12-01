import React, { useRef, useEffect, useState, useMemo } from 'react';
import { Candle, TechnicalIndicatorsConfig, Asset, DrawingToolType, ChartDrawing, ChartPoint } from '../types';
import {
  calculateEMA,
  calculateRSI,
  detectSupportResistance,
  evaluateMarketDecision,
} from '../utils/technicalIndicators';
import {
  Maximize2,
  RefreshCw,
  Eye,
  EyeOff,
  BarChart2,
  TrendingUp,
  ShieldCheck,
  Globe,
  Calendar,
  Zap,
  Sliders,
  Plus,
  Settings2,
  Trash2,
  ArrowUp,
  ArrowDown,
  ChevronUp,
  ChevronDown,
  Eraser,
  Layers,
  X,
  Palette,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Move,
  History,
} from 'lucide-react';
import { DrawingToolbar } from './DrawingToolbar';
import { ObjectsManagerDrawer } from './ObjectsManagerDrawer';
import { LiveCandleBadge } from './LiveCandleBadge';
import { TradingViewOfficialWidget } from './TradingViewOfficialWidget';
import { formatUnixTimestampWithOffset, getRemainingSecondsForTimeframe, formatCountdownTime } from '../utils/timezone';
import { calculatePriceScaleTicks, formatPriceDetailed } from '../utils/priceFormatter';

interface MarketChartProps {
  candles: Candle[];
  asset: Asset;
  indicators: TechnicalIndicatorsConfig;
  onUpdateIndicators: (updater: (prev: TechnicalIndicatorsConfig) => TechnicalIndicatorsConfig) => void;
  onLoadMoreHistory?: () => void;
  utcOffsetHours?: number;
  timeframe?: string;
  assets?: Asset[];
  onSelectAsset?: (asset: Asset) => void;
  shortcutSymbols?: string[];
  onAddShortcutSymbol?: (symbol: string) => void;
  onRemoveShortcutSymbol?: (symbol: string) => void;
  activeProvider?: string;
}

export const MarketChart: React.FC<MarketChartProps> = ({
  candles,
  asset,
  indicators,
  onUpdateIndicators,
  onLoadMoreHistory,
  utcOffsetHours = -new Date().getTimezoneOffset() / 60,
  timeframe = '15m',
  assets = [],
  onSelectAsset,
  shortcutSymbols = [
    'NAS100',
    'US500',
    'US30',
    'GER40',
    'EUR/USD',
    'GBP/USD',
    'USD/JPY',
    'XAU/USD',
    'XAG/USD',
    'WTI/USD',
    'BTC/USD',
    'ETH/USD',
    'SOL/USD',
    'NVDA',
    'AAPL',
    'TSLA',
  ],
  onAddShortcutSymbol,
  onRemoveShortcutSymbol,
  activeProvider = 'Live Stream',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [chartType, setChartType] = useState<'candlestick' | 'line'>('candlestick');
  const [chartViewMode, setChartViewMode] = useState<'custom' | 'tradingview_widget'>('custom');
  const [isConfluenceDrawerOpen, setIsConfluenceDrawerOpen] = useState(false);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [hoverCoords, setHoverCoords] = useState<{ x: number; y: number } | null>(null);

  // Evaluate Market Decision Score for Confluence Checklist
  const decision = useMemo(() => {
    return evaluateMarketDecision(candles, asset);
  }, [candles, asset]);

  // Live Candle Countdown Timer State
  const [secondsLeft, setSecondsLeft] = useState<number>(() => getRemainingSecondsForTimeframe(timeframe));

  useEffect(() => {
    setSecondsLeft(getRemainingSecondsForTimeframe(timeframe));
    const interval = setInterval(() => {
      setSecondsLeft(getRemainingSecondsForTimeframe(timeframe));
    }, 1000);
    return () => clearInterval(interval);
  }, [timeframe]);

  // Sub-chart visibility
  const [showRsiSubchart, setShowRsiSubchart] = useState(true);
  const [showMacdSubchart, setShowMacdSubchart] = useState(true);

  // Shortcut instruments adder popover state
  const [isAddShortcutOpen, setIsAddShortcutOpen] = useState(false);

  // Active indicators bar visibility & clear all
  const [showActiveIndicatorsBar, setShowActiveIndicatorsBar] = useState(true);

  const clearAllIndicators = () => {
    onUpdateIndicators(() => ({
      rsi: { enabled: false, period: 14, overbought: 70, oversold: 30 },
      macd: { enabled: false, fastPeriod: 12, slowPeriod: 26, signalPeriod: 9 },
      bollinger: { enabled: false, period: 20, stdDev: 2 },
      ema: { enabled: false, showEma20: true, showEma50: true, showEma200: true },
      stochastic: { enabled: false, kPeriod: 14, dPeriod: 3 },
      supportResistance: { enabled: false },
      volume: { enabled: false },
    }));
  };

  // Modal indicator manager state
  const [isIndicatorModalOpen, setIsIndicatorModalOpen] = useState(false);

  // Active indicator order (for custom user reordering: "déplacer à notre goût")
  const [indicatorOrder, setIndicatorOrder] = useState<string[]>([
    'ema',
    'bollinger',
    'supportResistance',
    'fibonacci',
    'rsi',
    'macd',
    'volume',
  ]);

  // Drawing Tools State
  const [activeTool, setActiveTool] = useState<DrawingToolType>('cursor');
  const [activeColor, setActiveColor] = useState<string>('#38bdf8');
  const [drawings, setDrawings] = useState<ChartDrawing[]>([]);
  const [isDrawing, setIsDrawing] = useState(false);
  const [currentStartPoint, setCurrentStartPoint] = useState<ChartPoint | null>(null);
  const [currentEndPoint, setCurrentEndPoint] = useState<ChartPoint | null>(null);
  const [pencilPoints, setPencilPoints] = useState<ChartPoint[]>([]);

  // Deletion & Object Tree State
  const [isObjectsListOpen, setIsObjectsListOpen] = useState(false);
  const [hoveredDrawingId, setHoveredDrawingId] = useState<string | null>(null);
  const [selectedDrawingId, setSelectedDrawingId] = useState<string | null>(null);
  const [eraserHoverId, setEraserHoverId] = useState<string | null>(null);

  // Panning & Zooming Viewport State
  const [visibleCount, setVisibleCount] = useState<number>(60);
  const [scrollOffset, setScrollOffset] = useState<number>(0);
  const [priceOffset, setPriceOffset] = useState<number>(0);
  const [isPanning, setIsPanning] = useState(false);
  const panStartXRef = useRef<number>(0);
  const panStartYRef = useRef<number>(0);
  const panStartOffsetRef = useRef<number>(0);
  const panStartPriceOffsetRef = useRef<number>(0);

  // Track oldest candle to preserve scroll position when loading older historical candles
  const prevOldestTimeRef = useRef<number | null>(null);
  const prevCandlesLenRef = useRef<number>(candles.length);
  const isLoadingHistoryRef = useRef<boolean>(false);

  useEffect(() => {
    if (candles.length > 0) {
      const currentOldestTime = candles[0].time;
      if (
        prevOldestTimeRef.current !== null &&
        currentOldestTime !== prevOldestTimeRef.current &&
        candles.length > prevCandlesLenRef.current
      ) {
        const addedCount = candles.length - prevCandlesLenRef.current;
        setScrollOffset((prev) => prev + addedCount);
        isLoadingHistoryRef.current = false;
      }
      prevOldestTimeRef.current = currentOldestTime;
      prevCandlesLenRef.current = candles.length;
    }
  }, [candles]);

  // Compute Viewport Boundaries
  const effectiveVisibleCount = Math.min(candles.length, Math.max(10, visibleCount));
  const maxScrollOffset = Math.max(0, candles.length - effectiveVisibleCount);
  const currentScrollOffset = Math.max(0, Math.min(maxScrollOffset, scrollOffset));

  const endIndex = Math.min(candles.length, Math.max(effectiveVisibleCount, candles.length - currentScrollOffset));
  const startIndex = Math.max(0, endIndex - effectiveVisibleCount);
  const visibleCandles = candles.slice(startIndex, endIndex);
  const candleCount = visibleCandles.length || 1;

  // Auto-fetch older history when panning near the beginning of history
  useEffect(() => {
    if (startIndex <= 15 && onLoadMoreHistory && !isLoadingHistoryRef.current) {
      isLoadingHistoryRef.current = true;
      onLoadMoreHistory();
    }
  }, [startIndex, onLoadMoreHistory]);

  // Wheel Listener for Mouse Zooming
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (candles.length === 0) return;

      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const chartWidth = rect.width - 75;

      if (px < 0 || px > chartWidth) return;

      const zoomFactor = e.deltaY < 0 ? 0.82 : 1.22;

      setVisibleCount((prevCount) => {
        const newCount = Math.min(candles.length, Math.max(10, Math.round(prevCount * zoomFactor)));
        if (newCount === prevCount) return prevCount;

        const mouseRatio = Math.max(0, Math.min(1, px / chartWidth));
        const currentEnd = Math.min(candles.length, Math.max(prevCount, candles.length - scrollOffset));
        const currentStart = Math.max(0, currentEnd - prevCount);
        const mouseCandleIdx = currentStart + mouseRatio * prevCount;

        const newStart = Math.round(mouseCandleIdx - mouseRatio * newCount);
        const clampedStart = Math.max(0, Math.min(candles.length - newCount, newStart));
        const newEnd = clampedStart + newCount;
        const newScrollOffset = Math.max(0, candles.length - newEnd);

        setScrollOffset(newScrollOffset);
        return newCount;
      });
    };

    canvas.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      canvas.removeEventListener('wheel', handleWheel);
    };
  }, [candles.length, scrollOffset]);

  // Calculate indicator arrays
  const closes = candles.map((c) => c.close);
  const ema20 = calculateEMA(closes, 20);
  const ema50 = calculateEMA(closes, 50);
  const ema200 = calculateEMA(closes, 200);

  const rsi = calculateRSI(closes, indicators.rsi.period);

  const { supports, resistances } = detectSupportResistance(candles);

  // Move indicator up/down in active order
  const moveIndicator = (key: string, direction: 'up' | 'down') => {
    setIndicatorOrder((prev) => {
      const idx = prev.indexOf(key);
      if (idx === -1) return prev;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const newOrder = [...prev];
      const [moved] = newOrder.splice(idx, 1);
      newOrder.splice(targetIdx, 0, moved);
      return newOrder;
    });
  };

  // Canvas Drawing & Rendering Pipeline
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container || candles.length === 0) return;

    const rect = container.getBoundingClientRect();
    const width = rect.width;
    const height = Math.max(520, rect.height || 520);

    const dpr = window.devicePixelRatio || 1;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    // Layout proportions
    const subchartCount = showRsiSubchart && indicators.rsi.enabled ? 1 : 0;
    const subchartHeight = 70;
    const volumeHeight = indicators.volume.enabled ? 60 : 20;

    const mainChartHeight = height - volumeHeight - subchartCount * subchartHeight - 30;
    const mainChartTop = 20;

    const marginRight = 85; // Price scale margin
    const rightCandleOffset = 55; // Offset spacing between candles and price scale
    const chartWidth = width - marginRight;
    const candleAreaWidth = chartWidth - rightCandleOffset;

    // Price Bounds based on visible window
    let baseMinPrice = Math.min(...visibleCandles.map((c) => c.low));
    let baseMaxPrice = Math.max(...visibleCandles.map((c) => c.high));

    const priceRange = baseMaxPrice - baseMinPrice || 1;
    const pricePadding = priceRange * 0.05;
    const minPrice = baseMinPrice - pricePadding + priceOffset;
    const maxPrice = baseMaxPrice + pricePadding + priceOffset;

    // Candle bar width based on visible count
    const barSpacing = candleAreaWidth / candleCount;
    const barWidth = Math.max(2, barSpacing * 0.7);

    // Helpers for Canvas Mapping
    const getX = (idx: number) => (idx - startIndex) * barSpacing + barSpacing / 2;
    const getY = (price: number) =>
      mainChartTop + mainChartHeight - ((price - minPrice) / (maxPrice - minPrice)) * mainChartHeight;

    // --- DRAW RIGHT PRICE SCALE BACKDROP ---
    ctx.fillStyle = '#090d16';
    ctx.fillRect(chartWidth, mainChartTop - 10, marginRight, mainChartHeight + 35);
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(chartWidth, mainChartTop - 10);
    ctx.lineTo(chartWidth, mainChartTop + mainChartHeight + 20);
    ctx.stroke();

    // --- PRECISE ADAPTIVE PRICE SCALE TICKS (No background horizontal grid lines) ---
    const priceTicks = calculatePriceScaleTicks(minPrice, maxPrice, asset.decimals, 10);
    priceTicks.forEach((tick) => {
      const y = getY(tick.price);
      if (y >= mainChartTop && y <= mainChartTop + mainChartHeight) {
        // Price Tick Label on Right Scale Axis only
        ctx.fillStyle = tick.isMajor ? '#f1f5f9' : '#94a3b8';
        ctx.font = tick.isMajor ? 'bold 11px monospace' : '10px monospace';
        ctx.textAlign = 'left';
        ctx.fillText(tick.formatted, chartWidth + 7, y + 3.5);
      }
    });

    // Vertical Time Labels (No background vertical grid lines)
    const timeSteps = 5;
    ctx.fillStyle = '#64748b';
    ctx.font = '9px monospace';
    ctx.textAlign = 'center';
    for (let t = 0; t <= timeSteps; t++) {
      const idx = Math.min(endIndex - 1, Math.floor(startIndex + (candleCount - 1) * (t / timeSteps)));
      const x = getX(idx);

      if (candles[idx]) {
        const c = candles[idx];
        const formatted = c.time
          ? formatUnixTimestampWithOffset(c.time, utcOffsetHours).timeStr
          : c.timeStr;
        ctx.fillText(formatted, x, mainChartTop + mainChartHeight + 11);
      }
    }

    // --- DRAW SUPPORT & RESISTANCE LEVELS ---
    if (indicators.supportResistance.enabled) {
      supports.forEach((sup, idx) => {
        const y = getY(sup);
        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([6, 3]);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(chartWidth, y);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = '#10b981';
        ctx.font = 'bold 10px sans-serif';
        ctx.fillText(`SUP ${idx + 1}: $${sup.toFixed(asset.decimals)}`, chartWidth - 110, y - 4);
      });

      resistances.forEach((res, idx) => {
        const y = getY(res);
        ctx.strokeStyle = '#f43f5e';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([6, 3]);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(chartWidth, y);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = '#f43f5e';
        ctx.font = 'bold 10px sans-serif';
        ctx.fillText(`RES ${idx + 1}: $${res.toFixed(asset.decimals)}`, chartWidth - 110, y - 4);
      });
    }

    // --- DRAW PRICE CHART (CANDLESTICKS OR LINE) ---
    if (chartType === 'candlestick') {
      for (let i = startIndex; i < endIndex; i++) {
        const c = candles[i];
        if (!c) continue;
        const x = getX(i);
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
      }
    } else {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = startIndex; i < endIndex; i++) {
        const c = candles[i];
        if (!c) continue;
        const x = getX(i);
        const y = getY(c.close);
        if (i === startIndex) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      const gradient = ctx.createLinearGradient(0, mainChartTop, 0, mainChartTop + mainChartHeight);
      gradient.addColorStop(0, 'rgba(56, 189, 248, 0.25)');
      gradient.addColorStop(1, 'rgba(56, 189, 248, 0.0)');

      ctx.lineTo(getX(endIndex - 1), getY(minPrice));
      ctx.lineTo(getX(startIndex), getY(minPrice));
      ctx.closePath();
      ctx.fillStyle = gradient;
      ctx.fill();
    }

    // --- DRAW LIVE CURRENT PRICE BADGE & DASHED PRICE LINE ---
    const latestCandle = candles[candles.length - 1];
    if (latestCandle) {
      const currentPrice = latestCandle.close;
      const isBullish = latestCandle.close >= latestCandle.open;
      const currentY = getY(currentPrice);

      if (currentY >= mainChartTop && currentY <= mainChartTop + mainChartHeight) {
        // Horizontal dashed price line across chart width
        ctx.strokeStyle = isBullish ? '#10b981' : '#ef4444';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(0, currentY);
        ctx.lineTo(chartWidth, currentY);
        ctx.stroke();
        ctx.setLineDash([]);

        // Solid Live Price Badge on Vertical Scale Axis (matching exact visual style!)
        const badgeX = chartWidth + 3;
        const badgeW = marginRight - 6;
        const badgeH = 28;
        const badgeY = currentY - badgeH / 2;

        ctx.fillStyle = isBullish ? '#10b981' : '#ef4444';
        ctx.beginPath();
        if (typeof (ctx as any).roundRect === 'function') {
          (ctx as any).roundRect(badgeX, badgeY, badgeW, badgeH, 4);
        } else {
          ctx.fillRect(badgeX, badgeY, badgeW, badgeH);
        }
        ctx.fill();

        // Line 1: Precise Live Price
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 11px monospace';
        ctx.textAlign = 'center';
        const priceFormatted = formatPriceDetailed(currentPrice, asset.decimals);
        ctx.fillText(priceFormatted, badgeX + badgeW / 2, currentY - 2);

        // Line 2: Candle Countdown Timer (e.g., 03:03)
        ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.font = 'bold 9px monospace';
        const countdownStr = formatCountdownTime(secondsLeft);
        ctx.fillText(countdownStr, badgeX + badgeW / 2, currentY + 9);
      }
    }

    // --- DRAW EMAs (20, 50, 200) ---
    if (indicators.ema.enabled) {
      const drawEmaLine = (emaArr: number[], color: string, width = 1.5) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        let started = false;
        for (let i = startIndex; i < endIndex; i++) {
          const val = emaArr[i];
          if (val !== undefined && !isNaN(val)) {
            const x = getX(i);
            const y = getY(val);
            if (!started) {
              ctx.moveTo(x, y);
              started = true;
            } else {
              ctx.lineTo(x, y);
            }
          }
        }
        ctx.stroke();
      };

      if (indicators.ema.showEma20) drawEmaLine(ema20, '#06b6d4', 1.5);
      if (indicators.ema.showEma50) drawEmaLine(ema50, '#f97316', 1.5);
      if (indicators.ema.showEma200) drawEmaLine(ema200, '#a855f7', 2);
    }

    // --- DRAW USER DRAWINGS (TRADINGVIEW TOOLS) ---
    const renderDrawing = (d: ChartDrawing) => {
      const isHighlighted = d.id === hoveredDrawingId || d.id === selectedDrawingId;
      const isEraserTarget = activeTool === 'eraser' && d.id === eraserHoverId;

      if (isEraserTarget) {
        ctx.strokeStyle = '#f43f5e';
        ctx.fillStyle = '#f43f5e';
        ctx.lineWidth = (d.lineWidth || 2) + 2;
        ctx.shadowColor = '#f43f5e';
        ctx.shadowBlur = 8;
      } else if (isHighlighted) {
        ctx.strokeStyle = '#38bdf8';
        ctx.fillStyle = '#38bdf8';
        ctx.lineWidth = (d.lineWidth || 2) + 1.5;
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 6;
      } else {
        ctx.strokeStyle = d.color;
        ctx.fillStyle = d.color;
        ctx.lineWidth = d.lineWidth || 2;
        ctx.shadowBlur = 0;
      }

      if (d.type === 'pencil' && d.freehandPoints && d.freehandPoints.length > 1) {
        ctx.beginPath();
        d.freehandPoints.forEach((pt, i) => {
          const x = getX(pt.candleIndex);
          const y = getY(pt.price);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
      } else if (d.type === 'trendline' && d.points.length >= 2) {
        const p1 = d.points[0];
        const p2 = d.points[1];
        const x1 = getX(p1.candleIndex);
        const y1 = getY(p1.price);
        const x2 = getX(p2.candleIndex);
        const y2 = getY(p2.price);

        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();

        // Small end anchors
        ctx.fillRect(x1 - 3, y1 - 3, 6, 6);
        ctx.fillRect(x2 - 3, y2 - 3, 6, 6);
      } else if (d.type === 'horizontal' && d.points.length >= 1) {
        const p = d.points[0];
        const y = getY(p.price);

        ctx.setLineDash([5, 3]);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(chartWidth, y);
        ctx.stroke();
        ctx.setLineDash([]);

        // Label badge on right
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(chartWidth + 2, y - 9, marginRight - 4, 18);
        ctx.strokeStyle = d.color;
        ctx.strokeRect(chartWidth + 2, y - 9, marginRight - 4, 18);

        ctx.fillStyle = d.color;
        ctx.font = 'bold 9px monospace';
        ctx.textAlign = 'left';
        ctx.fillText(`$${p.price.toFixed(asset.decimals)}`, chartWidth + 6, y + 3);
      } else if (d.type === 'rectangle' && d.points.length >= 2) {
        const p1 = d.points[0];
        const p2 = d.points[1];
        const x1 = getX(p1.candleIndex);
        const y1 = getY(p1.price);
        const x2 = getX(p2.candleIndex);
        const y2 = getY(p2.price);

        const rx = Math.min(x1, x2);
        const ry = Math.min(y1, y2);
        const rw = Math.abs(x2 - x1);
        const rh = Math.abs(y2 - y1);

        ctx.fillStyle = d.color + '22'; // 14% alpha fill
        ctx.fillRect(rx, ry, rw, rh);
        ctx.strokeStyle = d.color;
        ctx.lineWidth = 1.5;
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

          ctx.fillStyle = '#0f172aee'; // slate-900 background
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

        // Fill background box
        ctx.fillStyle = isBullish ? 'rgba(16, 185, 129, 0.16)' : 'rgba(244, 63, 94, 0.16)';
        ctx.fillRect(rx, ry, rw, rh);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(rx, ry, rw, rh);

        // Dashed trend vector
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.setLineDash([]);

        // Metrics calculations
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

        // Render central measurement card
        const cx = rx + rw / 2;
        const cy = ry + rh / 2;
        const badgeW = 160;
        const badgeH = 52;

        ctx.fillStyle = '#0f172aee';
        ctx.fillRect(cx - badgeW / 2, cy - badgeH / 2, badgeW, badgeH);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.strokeRect(cx - badgeW / 2, cy - badgeH / 2, badgeW, badgeH);

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        ctx.fillStyle = color;
        ctx.font = 'bold 11px sans-serif';
        ctx.fillText(line1, cx, cy - 16);

        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 10px monospace';
        ctx.fillText(line2, cx, cy);

        ctx.fillStyle = '#94a3b8';
        ctx.font = '9px monospace';
        ctx.fillText(line3, cx, cy + 15);

        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
      } else if (d.type === 'text' && d.points.length >= 1) {
        const p = d.points[0];
        const x = getX(p.candleIndex);
        const y = getY(p.price);

        const txt = d.text || 'Zone d\'analyse';
        ctx.font = 'bold 11px sans-serif';
        const textWidth = ctx.measureText(txt).width;

        ctx.fillStyle = '#0f172a';
        ctx.fillRect(x - 4, y - 14, textWidth + 12, 20);
        ctx.strokeStyle = d.color;
        ctx.strokeRect(x - 4, y - 14, textWidth + 12, 20);

        ctx.fillStyle = isEraserTarget ? '#f43f5e' : d.color;
        ctx.fillText(txt, x + 2, y);
      }

      // Eraser badge target indicator
      if (isEraserTarget && d.points.length > 0) {
        const p0 = d.points[0];
        const ex = getX(p0.candleIndex);
        const ey = getY(p0.price);

        ctx.shadowBlur = 0;
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(ex, ey, 10, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(ex - 4, ey - 4);
        ctx.lineTo(ex + 4, ey + 4);
        ctx.moveTo(ex + 4, ey - 4);
        ctx.lineTo(ex - 4, ey + 4);
        ctx.stroke();
      }

      ctx.shadowBlur = 0;
    };

    // Render finalized drawings
    drawings.forEach(renderDrawing);

    // Render live active drawing preview while dragging
    if (isDrawing && currentStartPoint && currentEndPoint) {
      const tempDrawing: ChartDrawing = {
        id: 'preview',
        type: activeTool,
        points: [currentStartPoint, currentEndPoint],
        color: activeColor,
        lineWidth: 2,
        freehandPoints: pencilPoints,
      };
      renderDrawing(tempDrawing);
    }

    // --- DRAW VOLUME SUBCHART ---
    if (indicators.volume.enabled) {
      const volumeTop = mainChartTop + mainChartHeight + 15;
      const visibleVolumes = visibleCandles.map((c) => c.volume);
      const maxVolume = Math.max(1, ...visibleVolumes);

      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, volumeTop);
      ctx.lineTo(width, volumeTop);
      ctx.stroke();

      ctx.fillStyle = '#64748b';
      ctx.font = '9px sans-serif';
      ctx.fillText('VOLUME', 10, volumeTop + 10);

      for (let i = startIndex; i < endIndex; i++) {
        const c = candles[i];
        if (!c) continue;
        const x = getX(i);
        const vHeight = (c.volume / maxVolume) * (volumeHeight - 15);
        const y = volumeTop + volumeHeight - vHeight;
        const color = c.close >= c.open ? 'rgba(16, 185, 129, 0.5)' : 'rgba(239, 68, 68, 0.5)';

        ctx.fillStyle = color;
        ctx.fillRect(x - barWidth / 2, y, barWidth, vHeight);
      }
    }

    let currentSubchartTop = mainChartTop + mainChartHeight + volumeHeight + 10;

    // --- DRAW RSI SUBCHART ---
    if (showRsiSubchart && indicators.rsi.enabled) {
      const rsiTop = currentSubchartTop;

      ctx.strokeStyle = '#334155';
      ctx.beginPath();
      ctx.moveTo(0, rsiTop);
      ctx.lineTo(width, rsiTop);
      ctx.stroke();

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '10px sans-serif';
      ctx.fillText(`RSI (${indicators.rsi.period})`, 10, rsiTop + 12);

      const rsiHeight = subchartHeight - 15;
      const getRsiY = (val: number) => rsiTop + rsiHeight - (val / 100) * rsiHeight;

      ctx.strokeStyle = '#f43f5e';
      ctx.setLineDash([2, 2]);
      ctx.beginPath();
      ctx.moveTo(0, getRsiY(70));
      ctx.lineTo(chartWidth, getRsiY(70));
      ctx.stroke();

      ctx.strokeStyle = '#10b981';
      ctx.beginPath();
      ctx.moveTo(0, getRsiY(30));
      ctx.lineTo(chartWidth, getRsiY(30));
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#f43f5e';
      ctx.font = '9px monospace';
      ctx.fillText('70', chartWidth + 6, getRsiY(70) + 3);
      ctx.fillStyle = '#10b981';
      ctx.fillText('30', chartWidth + 6, getRsiY(30) + 3);

      ctx.fillStyle = 'rgba(148, 163, 184, 0.05)';
      ctx.fillRect(0, getRsiY(70), chartWidth, getRsiY(30) - getRsiY(70));

      ctx.strokeStyle = '#a855f7';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      let startedRsi = false;
      for (let i = startIndex; i < endIndex; i++) {
        const val = rsi[i];
        if (val !== undefined && !isNaN(val)) {
          const x = getX(i);
          const y = getRsiY(val);
          if (!startedRsi) {
            ctx.moveTo(x, y);
            startedRsi = true;
          } else {
            ctx.lineTo(x, y);
          }
        }
      }
      ctx.stroke();

      currentSubchartTop += subchartHeight;
    }

    // --- DRAW HOVER CROSSHAIR ---
    if (hoverIndex !== null && hoverCoords) {
      const hoverX = getX(hoverIndex);

      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 0.8;
      ctx.setLineDash([3, 3]);

      ctx.beginPath();
      ctx.moveTo(hoverX, 0);
      ctx.lineTo(hoverX, height);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, hoverCoords.y);
      ctx.lineTo(chartWidth, hoverCoords.y);
      ctx.stroke();
      ctx.setLineDash([]);

      const crosshairPrice =
        maxPrice - ((hoverCoords.y - mainChartTop) / mainChartHeight) * (maxPrice - minPrice);
      if (hoverCoords.y >= mainChartTop && hoverCoords.y <= mainChartTop + mainChartHeight) {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(chartWidth + 2, hoverCoords.y - 10, marginRight - 4, 20);
        ctx.strokeStyle = '#38bdf8';
        ctx.strokeRect(chartWidth + 2, hoverCoords.y - 10, marginRight - 4, 20);

        ctx.fillStyle = '#38bdf8';
        ctx.font = 'bold 10px monospace';
        ctx.textAlign = 'left';
        ctx.fillText(`$${crosshairPrice.toFixed(asset.decimals)}`, chartWidth + 6, hoverCoords.y + 3);
      }
    }
  }, [
    candles,
    chartType,
    indicators,
    showRsiSubchart,
    showMacdSubchart,
    hoverIndex,
    hoverCoords,
    asset,
    drawings,
    isDrawing,
    currentStartPoint,
    currentEndPoint,
    pencilPoints,
    activeTool,
    activeColor,
    isObjectsListOpen,
    hoveredDrawingId,
    selectedDrawingId,
    eraserHoverId,
    utcOffsetHours,
    secondsLeft,
  ]);

  // Convert canvas mouse coordinates to chart { candleIndex, price }
  const getPointFromMouseCoords = (clientX: number, clientY: number): ChartPoint | null => {
    const canvas = canvasRef.current;
    if (!canvas || candles.length === 0) return null;

    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;

    const chartWidth = rect.width - 85;
    const rightCandleOffset = 55;
    const candleAreaWidth = chartWidth - rightCandleOffset;
    const barSpacing = candleAreaWidth / candleCount;
    const relativeIndex = Math.floor(x / barSpacing);
    const candleIndex = Math.min(candles.length - 1, Math.max(0, startIndex + relativeIndex));

    const baseMinPrice = Math.min(...visibleCandles.map((c) => c.low));
    const baseMaxPrice = Math.max(...visibleCandles.map((c) => c.high));
    const priceRange = baseMaxPrice - baseMinPrice || 1;
    const pricePadding = priceRange * 0.05;
    const minPrice = baseMinPrice - pricePadding + priceOffset;
    const maxPrice = baseMaxPrice + pricePadding + priceOffset;

    const mainChartTop = 20;
    const subchartCount = showRsiSubchart && indicators.rsi.enabled ? 1 : 0;
    const subchartHeight = 70;
    const volumeHeight = indicators.volume.enabled ? 60 : 20;
    const mainChartHeight = rect.height - volumeHeight - subchartCount * subchartHeight - 30;

    const price = maxPrice - ((y - mainChartTop) / mainChartHeight) * (maxPrice - minPrice);

    return { candleIndex, price };
  };

  // Hit-testing algorithm to find drawing under mouse cursor
  const findHitDrawing = (px: number, py: number): ChartDrawing | null => {
    const canvas = canvasRef.current;
    if (!canvas || candles.length === 0 || drawings.length === 0) return null;

    const rect = canvas.getBoundingClientRect();
    const chartWidth = rect.width - 85;
    const rightCandleOffset = 55;
    const candleAreaWidth = chartWidth - rightCandleOffset;
    const barSpacing = candleAreaWidth / candleCount;

    const baseMinPrice = Math.min(...visibleCandles.map((c) => c.low));
    const baseMaxPrice = Math.max(...visibleCandles.map((c) => c.high));
    const priceRange = baseMaxPrice - baseMinPrice || 1;
    const pricePadding = priceRange * 0.05;
    const minPrice = baseMinPrice - pricePadding + priceOffset;
    const maxPrice = baseMaxPrice + pricePadding + priceOffset;

    const mainChartTop = 20;
    const subchartCount = showRsiSubchart && indicators.rsi.enabled ? 1 : 0;
    const subchartHeight = 70;
    const volumeHeight = indicators.volume.enabled ? 60 : 20;
    const mainChartHeight = rect.height - volumeHeight - subchartCount * subchartHeight - 30;

    const getX = (idx: number) => (idx - startIndex) * barSpacing + barSpacing / 2;
    const getY = (price: number) => mainChartTop + ((maxPrice - price) / (maxPrice - minPrice)) * mainChartHeight;

    for (let i = drawings.length - 1; i >= 0; i--) {
      const d = drawings[i];
      if (d.type === 'horizontal' && d.points[0]) {
        const y = getY(d.points[0].price);
        if (Math.abs(py - y) < 12 && px <= chartWidth) return d;
      } else if (d.type === 'trendline' && d.points.length >= 2) {
        const x1 = getX(d.points[0].candleIndex);
        const y1 = getY(d.points[0].price);
        const x2 = getX(d.points[1].candleIndex);
        const y2 = getY(d.points[1].price);
        const l2 = (x2 - x1) ** 2 + (y2 - y1) ** 2;
        if (l2 === 0) {
          if (Math.hypot(px - x1, py - y1) < 12) return d;
        } else {
          let t = ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / l2;
          t = Math.max(0, Math.min(1, t));
          const projX = x1 + t * (x2 - x1);
          const projY = y1 + t * (y2 - y1);
          if (Math.hypot(px - projX, py - projY) < 12) return d;
        }
      } else if (d.type === 'rectangle' && d.points.length >= 2) {
        const x1 = getX(d.points[0].candleIndex);
        const y1 = getY(d.points[0].price);
        const x2 = getX(d.points[1].candleIndex);
        const y2 = getY(d.points[1].price);
        const rx = Math.min(x1, x2);
        const ry = Math.min(y1, y2);
        const rw = Math.abs(x2 - x1);
        const rh = Math.abs(y2 - y1);
        if (px >= rx - 6 && px <= rx + rw + 6 && py >= ry - 6 && py <= ry + rh + 6) return d;
      } else if (d.type === 'pencil' && d.freehandPoints) {
        const hit = d.freehandPoints.some((pt) => {
          const x = getX(pt.candleIndex);
          const y = getY(pt.price);
          return Math.hypot(px - x, py - y) < 12;
        });
        if (hit) return d;
      } else if (d.type === 'text' && d.points[0]) {
        const x = getX(d.points[0].candleIndex);
        const y = getY(d.points[0].price);
        if (Math.hypot(px - x, py - y) < 22) return d;
      }
    }
    return null;
  };

  // Mouse Handlers for Canvas Hover, Panning, Interactive Drawing & Eraser
  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

    const hit = findHitDrawing(px, py);

    if (activeTool === 'eraser') {
      if (hit) {
        setDrawings((prev) => prev.filter((d) => d.id !== hit.id));
        if (selectedDrawingId === hit.id) setSelectedDrawingId(null);
        if (hoveredDrawingId === hit.id) setHoveredDrawingId(null);
        setEraserHoverId(null);
      }
      return;
    }

    if (activeTool === 'cursor') {
      if (hit) {
        setSelectedDrawingId(hit.id);
      } else {
        setSelectedDrawingId(null);
        // Start chart panning drag (Horizontal & Vertical)
        setIsPanning(true);
        panStartXRef.current = e.clientX;
        panStartYRef.current = e.clientY;
        panStartOffsetRef.current = currentScrollOffset;
        panStartPriceOffsetRef.current = priceOffset;
      }
      return;
    }

    const point = getPointFromMouseCoords(e.clientX, e.clientY);
    if (!point) return;

    if (activeTool === 'horizontal') {
      const newDrawing: ChartDrawing = {
        id: 'drawing_' + Date.now(),
        type: 'horizontal',
        points: [point],
        color: activeColor,
        lineWidth: 2,
      };
      setDrawings((prev) => [...prev, newDrawing]);
      return;
    }

    if (activeTool === 'text') {
      const userText = prompt('Entrez votre annotation sur le graphique :', 'Zone de support / résistance');
      if (userText) {
        const newDrawing: ChartDrawing = {
          id: 'drawing_' + Date.now(),
          type: 'text',
          points: [point],
          color: activeColor,
          lineWidth: 2,
          text: userText,
        };
        setDrawings((prev) => [...prev, newDrawing]);
      }
      return;
    }

    setIsDrawing(true);
    setCurrentStartPoint(point);
    setCurrentEndPoint(point);

    if (activeTool === 'pencil') {
      setPencilPoints([point]);
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas || candles.length === 0) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const chartWidth = rect.width - 85;

    // Handle Cursor Chart Drag / Pan (Horizontal & Vertical)
    if (isPanning && activeTool === 'cursor') {
      const deltaX = e.clientX - panStartXRef.current;
      const deltaY = e.clientY - panStartYRef.current;

      const barSpacing = chartWidth / candleCount;
      const candleShift = Math.round(deltaX / barSpacing);
      const newOffset = Math.max(0, Math.min(maxScrollOffset, panStartOffsetRef.current + candleShift));
      setScrollOffset(newOffset);

      // Vertical Price Panning
      const mainChartTop = 20;
      const subchartCount = showRsiSubchart && indicators.rsi.enabled ? 1 : 0;
      const subchartHeight = 70;
      const volumeHeight = indicators.volume.enabled ? 60 : 20;
      const mainChartHeight = rect.height - volumeHeight - subchartCount * subchartHeight - 30;

      const baseMinPrice = Math.min(...visibleCandles.map((c) => c.low));
      const baseMaxPrice = Math.max(...visibleCandles.map((c) => c.high));
      const basePriceRange = (baseMaxPrice - baseMinPrice) || 1;
      const pricePadding = basePriceRange * 0.05;
      const totalSpan = basePriceRange + pricePadding * 2;
      const pricePerPx = totalSpan / (mainChartHeight || 1);

      const newPriceOffset = panStartPriceOffsetRef.current + (deltaY * pricePerPx);
      setPriceOffset(newPriceOffset);
    }

    const hit = findHitDrawing(x, y);

    if (activeTool === 'eraser') {
      setEraserHoverId(hit ? hit.id : null);
    } else if (activeTool === 'cursor') {
      setHoveredDrawingId(hit ? hit.id : null);
    }

    if (x >= 0 && x <= chartWidth) {
      const barSpacing = chartWidth / candleCount;
      const relativeIdx = Math.min(candleCount - 1, Math.max(0, Math.floor(x / barSpacing)));
      const index = Math.min(candles.length - 1, startIndex + relativeIdx);
      setHoverIndex(index);
      setHoverCoords({ x, y });
    } else {
      setHoverIndex(null);
      setHoverCoords(null);
    }

    if (!isDrawing) return;
    const currentPoint = getPointFromMouseCoords(e.clientX, e.clientY);
    if (!currentPoint) return;

    setCurrentEndPoint(currentPoint);
    if (activeTool === 'pencil') {
      setPencilPoints((prev) => [...prev, currentPoint]);
    }
  };

  const handleMouseUp = () => {
    if (isPanning) {
      setIsPanning(false);
    }

    if (!isDrawing) return;

    if (currentStartPoint && currentEndPoint) {
      let newDrawing: ChartDrawing | null = null;
      if (activeTool === 'pencil' && pencilPoints.length > 1) {
        newDrawing = {
          id: 'drawing_' + Date.now(),
          type: 'pencil',
          points: [currentStartPoint, currentEndPoint],
          color: activeColor,
          lineWidth: 2,
          freehandPoints: pencilPoints,
        };
      } else if (['trendline', 'rectangle', 'measure_pips'].includes(activeTool)) {
        let text: string | undefined = undefined;
        if (activeTool === 'rectangle') {
          const userTxt = window.prompt('Texte au centre du rectangle (Optionnel - laisser vide si aucun) :', '');
          if (userTxt && userTxt.trim()) {
            text = userTxt.trim();
          }
        }
        newDrawing = {
          id: 'drawing_' + Date.now(),
          type: activeTool,
          points: [currentStartPoint, currentEndPoint],
          color: activeColor,
          lineWidth: 2,
          text,
        };
      }

      if (newDrawing) {
        setDrawings((prev) => [...prev, newDrawing!]);
      }
    }

    setIsDrawing(false);
    setCurrentStartPoint(null);
    setCurrentEndPoint(null);
    setPencilPoints([]);
  };

  const handleMouseLeave = () => {
    if (isPanning) {
      setIsPanning(false);
    }
    setHoverIndex(null);
    setHoverCoords(null);
    if (isDrawing) {
      setIsDrawing(false);
      setCurrentStartPoint(null);
      setCurrentEndPoint(null);
      setPencilPoints([]);
    }
  };

  const activeHoverCandle = hoverIndex !== null ? candles[hoverIndex] : candles[candles.length - 1];
  const activeHoverRsi = hoverIndex !== null ? rsi[hoverIndex] : rsi[rsi.length - 1];

  // List active indicators for interactive legend pill bar
  const activeIndicatorsList = [
    {
      key: 'ema',
      label: `EMA (${[
        indicators.ema.showEma20 ? '20' : null,
        indicators.ema.showEma50 ? '50' : null,
        indicators.ema.showEma200 ? '200' : null,
      ]
        .filter(Boolean)
        .join('/')})`,
      enabled: indicators.ema.enabled,
      color: 'text-cyan-300 border-cyan-500/40 bg-cyan-500/10',
      toggle: () =>
        onUpdateIndicators((prev) => ({
          ...prev,
          ema: { ...prev.ema, enabled: !prev.ema.enabled },
        })),
    },
    {
      key: 'rsi',
      label: `RSI (${indicators.rsi.period})`,
      enabled: indicators.rsi.enabled,
      color: 'text-purple-300 border-purple-500/40 bg-purple-500/10',
      toggle: () =>
        onUpdateIndicators((prev) => ({
          ...prev,
          rsi: { ...prev.rsi, enabled: !prev.rsi.enabled },
        })),
    },
    {
      key: 'supportResistance',
      label: 'Supports/Résistances',
      enabled: indicators.supportResistance.enabled,
      color: 'text-emerald-300 border-emerald-500/40 bg-emerald-500/10',
      toggle: () =>
        onUpdateIndicators((prev) => ({
          ...prev,
          supportResistance: {
            ...prev.supportResistance,
            enabled: !prev.supportResistance.enabled,
          },
        })),
    },
  ];

  // Sort according to user reorder state
  const sortedIndicators = [...activeIndicatorsList].sort(
    (a, b) => indicatorOrder.indexOf(a.key) - indicatorOrder.indexOf(b.key)
  );

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-2xl flex flex-col h-full relative">
      {/* Top Header Bar: Chart type, Sub-chart toggles */}
      <div className="px-4 py-2 bg-slate-950/90 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs z-20">
        {/* Left Controls: Candlesticks vs Line vs TradingView Widget */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Chart View Mode Toggle */}
          <div className="bg-slate-900 p-0.5 rounded-lg border border-slate-800 flex items-center">
            <button
              onClick={() => setChartViewMode('custom')}
              className={`px-2.5 py-1 rounded text-xs font-medium transition-all ${
                chartViewMode === 'custom'
                  ? 'bg-cyan-500/20 text-cyan-300 font-bold border border-cyan-500/30'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Graphique Analytique
            </button>
            <button
              onClick={() => setChartViewMode('tradingview_widget')}
              className={`px-2.5 py-1 rounded text-xs font-medium transition-all flex items-center gap-1 ${
                chartViewMode === 'tradingview_widget'
                  ? 'bg-emerald-500/20 text-emerald-400 font-bold border border-emerald-500/30'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
              title="Afficher le widget direct TradingView officiel avec tous les spreads & volumes broker"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span>TradingView Direct</span>
            </button>
          </div>

          {/* Chart Type Toggle (When in custom engine mode) */}
          {chartViewMode === 'custom' && (
            <div className="bg-slate-900 p-0.5 rounded-lg border border-slate-800 flex items-center">
              <button
                onClick={() => setChartType('candlestick')}
                className={`px-2 py-1 rounded text-xs font-medium transition-all ${
                  chartType === 'candlestick'
                    ? 'bg-emerald-500/20 text-emerald-400 font-bold border border-emerald-500/30'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Chandeliers
              </button>
              <button
                onClick={() => setChartType('line')}
                className={`px-2 py-1 rounded text-xs font-medium transition-all ${
                  chartType === 'line'
                    ? 'bg-emerald-500/20 text-emerald-400 font-bold border border-emerald-500/30'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Courbe
              </button>
            </div>
          )}
        </div>

        {/* Right Controls: Sub-chart toggles & Indicator Legend Visibility Toggle */}
        <div className="flex items-center gap-2">
          {indicators.rsi.enabled && (
            <button
              onClick={() => setShowRsiSubchart(!showRsiSubchart)}
              className={`flex items-center gap-1 px-2 py-1 rounded text-xs transition-colors ${
                showRsiSubchart
                  ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {showRsiSubchart ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              <span>RSI</span>
            </button>
          )}

          <button
            onClick={() => setShowActiveIndicatorsBar(!showActiveIndicatorsBar)}
            className={`flex items-center gap-1 px-2 py-1 rounded text-xs border transition-colors ${
              showActiveIndicatorsBar
                ? 'bg-slate-800 text-cyan-300 border-cyan-500/40'
                : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
            }`}
            title="Masquer ou afficher le bandeau des indicateurs actifs"
          >
            {showActiveIndicatorsBar ? <Eye className="w-3.5 h-3.5 text-cyan-400" /> : <EyeOff className="w-3.5 h-3.5 text-slate-500" />}
            <span className="hidden sm:inline">Bandeau Indicateurs</span>
          </button>
        </div>
      </div>

      {/* Improved Quick Instruments Selection Toolbar with Add / Remove support */}
      {assets && assets.length > 0 && onSelectAsset && (
        <div className="px-3 py-1.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-2 overflow-x-auto text-xs no-scrollbar z-10 relative">
          <div className="flex items-center gap-1 text-[11px] font-bold text-slate-400 shrink-0">
            <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>Instruments Raccourcis :</span>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {shortcutSymbols.map((sym) => {
              const matched = assets.find((a) => a.symbol === sym);
              const isCurrent = matched && asset.symbol === matched.symbol;
              const isPos = matched ? matched.change24h >= 0 : true;

              return (
                <div
                  key={sym}
                  className={`group relative flex items-center rounded-lg border transition-all ${
                    isCurrent
                      ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/50 shadow-md ring-1 ring-cyan-500/30'
                      : 'bg-slate-900 text-slate-300 border-slate-800 hover:bg-slate-800 hover:border-slate-700'
                  }`}
                >
                  <button
                    onClick={() => matched && onSelectAsset(matched)}
                    className="px-2 py-1 text-[11px] font-mono font-bold flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <span>{sym}</span>
                    {matched && (
                      <span className={`text-[10px] ${isPos ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {isPos ? '+' : ''}{matched.change24h}%
                      </span>
                    )}
                  </button>

                  {/* Remove Shortcut Button */}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemoveShortcutSymbol?.(sym);
                    }}
                    className="pr-1.5 pl-0.5 text-slate-500 hover:text-rose-400 opacity-60 hover:opacity-100 transition-opacity"
                    title={`Retirer ${sym} des raccourcis`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              );
            })}

            {/* Add Shortcut Symbol Button & Popover */}
            <div className="relative shrink-0">
              <button
                onClick={() => setIsAddShortcutOpen(!isAddShortcutOpen)}
                className="px-2 py-1 rounded-lg text-[11px] font-bold bg-slate-900 hover:bg-slate-800 border border-dashed border-slate-700 text-cyan-400 hover:border-cyan-500/50 flex items-center gap-1 transition-all"
                title="Ajouter un symbole aux raccourcis"
              >
                <Plus className="w-3 h-3" />
                <span>Raccourci</span>
              </button>

              {isAddShortcutOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setIsAddShortcutOpen(false)}
                  />
                  <div className="absolute right-0 top-full mt-1.5 w-60 max-h-64 overflow-y-auto bg-slate-900 border border-slate-750 rounded-xl shadow-2xl p-1.5 z-50 space-y-1">
                    <div className="px-2 py-1 text-[10px] uppercase font-bold text-slate-400 border-b border-slate-800">
                      Ajouter aux raccourcis
                    </div>
                    {assets.filter((a) => !shortcutSymbols.includes(a.symbol)).length === 0 ? (
                      <div className="p-3 text-center text-slate-500 text-xs italic">
                        Tous les symboles sont déjà épinglés !
                      </div>
                    ) : (
                      assets
                        .filter((a) => !shortcutSymbols.includes(a.symbol))
                        .map((a) => (
                          <button
                            key={a.symbol}
                            onClick={() => {
                              onAddShortcutSymbol?.(a.symbol);
                              setIsAddShortcutOpen(false);
                            }}
                            className="w-full px-2 py-1.5 rounded-lg text-left flex items-center justify-between hover:bg-slate-800 text-xs transition-colors"
                          >
                            <div>
                              <div className="font-bold text-slate-200 text-xs">{a.symbol}</div>
                              <div className="text-[10px] text-slate-400 truncate max-w-[130px]">{a.name}</div>
                            </div>
                            <Plus className="w-3.5 h-3.5 text-cyan-400" />
                          </button>
                        ))
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Interactive Active Indicators Legend Bar (Editable, Hide/Show, Reorder Up/Down, Remove, Effacer Tout) */}
      {showActiveIndicatorsBar && (
        <div className="px-4 py-1.5 bg-slate-950/80 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs z-10">
          <div className="flex flex-wrap items-center gap-1.5 overflow-x-auto">
            <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider mr-1">
              Indicateurs Actifs :
            </span>

            {sortedIndicators.filter((i) => i.enabled).length === 0 ? (
              <span className="text-slate-500 italic text-[11px]">
                Aucun indicateur actif. Cliquez sur <strong className="text-emerald-400">"fx Indicateurs"</strong> pour en ajouter.
              </span>
            ) : (
              sortedIndicators
                .filter((item) => item.enabled)
                .map((item) => (
                  <div
                    key={item.key}
                    className={`flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-mono ${item.color}`}
                  >
                    <span className="font-semibold">{item.label}</span>

                    {/* Settings Gear */}
                    <button
                      onClick={() => setIsIndicatorModalOpen(true)}
                      className="p-0.5 text-slate-400 hover:text-slate-100 transition-colors"
                      title="Modifier les paramètres"
                    >
                      <Settings2 className="w-3 h-3 text-slate-300" />
                    </button>

                    {/* Move Up/Down ("déplacer à notre goût") */}
                    <button
                      onClick={() => moveIndicator(item.key, 'up')}
                      className="p-0.5 text-slate-400 hover:text-slate-100 transition-colors"
                      title="Déplacer vers la gauche / le haut"
                    >
                      <ChevronUp className="w-3 h-3" />
                    </button>
                    <button
                      onClick={() => moveIndicator(item.key, 'down')}
                      className="p-0.5 text-slate-400 hover:text-slate-100 transition-colors"
                      title="Déplacer vers la droite / le bas"
                    >
                      <ChevronDown className="w-3 h-3" />
                    </button>

                    {/* Delete / Remove */}
                    <button
                      onClick={item.toggle}
                      className="p-0.5 text-slate-400 hover:text-rose-400 transition-colors"
                      title="Retirer du graphique"
                    >
                      <Trash2 className="w-3 h-3 text-rose-400/80 hover:text-rose-400" />
                    </button>
                  </div>
                ))
            )}
          </div>

          {/* Effacer Tous les Indicateurs Button */}
          {sortedIndicators.filter((i) => i.enabled).length > 0 && (
            <button
              onClick={clearAllIndicators}
              className="px-2 py-1 bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 rounded text-[11px] font-bold transition-all flex items-center gap-1 shrink-0"
              title="Effacer et désactiver tous les indicateurs actifs sur le graphique"
            >
              <Eraser className="w-3 h-3" />
              <span>Effacer Tout</span>
            </button>
          )}
        </div>
      )}

      {/* Live Candle OHLC Readout */}
      {activeHoverCandle && (
        <div className="px-4 py-1.5 bg-slate-950/60 border-b border-slate-850 text-[11px] font-mono flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-300 z-10">
          <div className="flex items-center gap-1.5 text-slate-400">
            <span className="bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 px-1.5 py-0.5 rounded text-[10px] font-sans font-bold">
              Temps Réel
            </span>
            <span>Heure:</span>
            <span className="text-slate-100 font-semibold">
              {activeHoverCandle.time
                ? `${formatUnixTimestampWithOffset(activeHoverCandle.time, utcOffsetHours).dateStr} ${formatUnixTimestampWithOffset(activeHoverCandle.time, utcOffsetHours).timeStr}`
                : activeHoverCandle.timeStr}
            </span>
          </div>
          <div>
            O: <span className="text-slate-100 font-semibold">${activeHoverCandle.open}</span>
          </div>
          <div>
            H: <span className="text-emerald-400 font-semibold">${activeHoverCandle.high}</span>
          </div>
          <div>
            L: <span className="text-rose-400 font-semibold">${activeHoverCandle.low}</span>
          </div>
          <div>
            C: <span className="text-cyan-300 font-semibold">${activeHoverCandle.close}</span>
          </div>
          {indicators.volume.enabled && (
            <div>
              Vol: <span className="text-slate-300">{activeHoverCandle.volume.toLocaleString()}</span>
            </div>
          )}
          {typeof activeHoverRsi === 'number' && indicators.rsi.enabled && (
            <div className="ml-auto text-purple-300">
              RSI(14): <span className="font-bold">{activeHoverRsi.toFixed(1)}</span>
            </div>
          )}
        </div>
      )}

      {/* Main Workspace: Custom Canvas or TradingView Official Direct Widget */}
      {chartViewMode === 'tradingview_widget' ? (
        <div className="flex-1 min-h-[520px] bg-slate-950 p-1 relative flex flex-col">
          <TradingViewOfficialWidget symbol={asset.symbol} timeframe={timeframe} />

          {/* Floating Status & Confluence Checklist Overlay over TradingView Widget */}
          <div className="absolute top-12 left-4 right-4 z-30 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
            {/* Live Candle Badge with Bid/Ask & Spreads */}
            <div className="pointer-events-auto">
              {(() => {
                const lastCandle = candles.length > 0 ? candles[candles.length - 1] : undefined;
                const currentPrice = lastCandle ? lastCandle.close : asset.price;
                const openPrice = lastCandle ? lastCandle.open : asset.price;
                return (
                  <LiveCandleBadge
                    symbol={asset.symbol}
                    price={currentPrice}
                    decimals={asset.decimals}
                    timeframe={timeframe}
                    openPrice={openPrice}
                    provider={activeProvider}
                    volume24h={asset.volume24h}
                  />
                );
              })()}
            </div>

            {/* Checklist Confluence Floating Toggle Button */}
            <div className="pointer-events-auto">
              <button
                onClick={() => setIsConfluenceDrawerOpen(!isConfluenceDrawerOpen)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-2 shadow-xl border backdrop-blur-md transition-all ${
                  decision.totalScore >= 70
                    ? 'bg-emerald-950/90 text-emerald-300 border-emerald-500/50 hover:bg-emerald-900/90'
                    : decision.totalScore <= 45
                    ? 'bg-rose-950/90 text-rose-300 border-rose-500/50 hover:bg-rose-900/90'
                    : 'bg-slate-900/95 text-amber-300 border-amber-500/50 hover:bg-slate-800/95'
                }`}
              >
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span>Checklist Confluence ({decision.totalScore}/100)</span>
                <span className="px-1.5 py-0.5 rounded text-[10px] bg-slate-950/80 font-mono">
                  {decision.signalLabel}
                </span>
                {isConfluenceDrawerOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {/* Floating Confluence Drawer Modal over TradingView Widget */}
          {isConfluenceDrawerOpen && (
            <div className="absolute top-24 right-4 z-40 w-full max-w-md bg-slate-900/95 border border-slate-700/80 rounded-xl p-4 shadow-2xl backdrop-blur-xl animate-fade-in text-slate-100 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <div className="flex items-center gap-2 font-bold text-sm">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  <span>Checklist Confluence (Données TradingView Live)</span>
                </div>
                <button
                  onClick={() => setIsConfluenceDrawerOpen(false)}
                  className="text-slate-400 hover:text-slate-100 p-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Overall Verdict */}
              <div className="flex items-center justify-between p-2.5 bg-slate-950/80 rounded-lg border border-slate-800">
                <div>
                  <div className="text-[10px] text-slate-400">Signal Algorithmique 4 Piliers</div>
                  <div className="font-bold text-sm text-emerald-400">{decision.signalLabel}</div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] text-slate-400">Score Confluence</div>
                  <div className="font-mono font-bold text-base text-cyan-300">{decision.totalScore} / 100</div>
                </div>
              </div>

              {/* 4 Pillars Summary Grid */}
              <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                <div className="p-2 rounded bg-slate-950/80 border border-slate-800">
                  <div className="text-[10px] text-slate-400">📊 Technique (30%)</div>
                  <div className="font-bold text-emerald-400">{decision.technicalScore}/100</div>
                  <div className="text-[9px] text-slate-300 truncate">{decision.movingAverages200H.trendStatus}</div>
                </div>
                <div className="p-2 rounded bg-slate-950/80 border border-slate-800">
                  <div className="text-[10px] text-slate-400">🌍 Macro & DXY (25%)</div>
                  <div className="font-bold text-cyan-400">{decision.macroCalendarScore}/100</div>
                  <div className="text-[9px] text-slate-300 truncate">DXY: ${decision.macroCorrelations.dxyPrice}</div>
                </div>
                <div className="p-2 rounded bg-slate-950/80 border border-slate-800">
                  <div className="text-[10px] text-slate-400">⚖️ Sentiment (25%)</div>
                  <div className="font-bold text-purple-400">{decision.sentimentScore}/100</div>
                  <div className="text-[9px] text-slate-300 truncate">F&G: {decision.marketSentiment.fearGreedIndex}/100</div>
                </div>
                <div className="p-2 rounded bg-slate-950/80 border border-slate-800">
                  <div className="text-[10px] text-slate-400">📅 Calendrier (20%)</div>
                  <div className="font-bold text-amber-400">{decision.geopoliticalScore}/100</div>
                  <div className="text-[9px] text-slate-300 truncate">Filtre Nouvelles</div>
                </div>
              </div>

              {/* Algorithmic Levels */}
              <div className="p-2.5 bg-emerald-950/30 border border-emerald-500/30 rounded-lg text-xs space-y-1">
                <div className="font-bold text-emerald-400 flex items-center justify-between">
                  <span>Suggéré : {decision.algorithmicRecommendation.action}</span>
                  <span className="text-[10px] font-mono text-cyan-300">R/R ~ 2.5</span>
                </div>
                <div className="grid grid-cols-3 gap-1 font-mono text-[10px] pt-1 border-t border-emerald-500/20">
                  <div>Prix: <strong className="text-slate-200">${asset.price.toFixed(asset.decimals)}</strong></div>
                  <div>SL: <strong className="text-rose-400">${(asset.price * 0.982).toFixed(asset.decimals)}</strong></div>
                  <div>TP: <strong className="text-emerald-400">${(asset.price * 1.045).toFixed(asset.decimals)}</strong></div>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="relative flex-1 min-h-[500px] bg-slate-950 flex flex-row overflow-hidden rounded-b-xl border border-slate-800/80 shadow-2xl">
          {/* Attached Left Drawing Toolbar Panel */}
        <div className="bg-slate-950/95 border-r border-slate-800/90 flex flex-col justify-start py-2.5 px-1.5 z-20 shrink-0 select-none shadow-lg">
          <DrawingToolbar
            activeTool={activeTool}
            onSelectTool={(tool) => {
              setActiveTool(tool);
              if (tool !== 'cursor') setSelectedDrawingId(null);
            }}
            activeColor={activeColor}
            onChangeColor={setActiveColor}
            drawingsCount={drawings.length}
            onClearDrawings={() => {
              setDrawings([]);
              setSelectedDrawingId(null);
            }}
            onToggleObjectsList={() => setIsObjectsListOpen((prev) => !prev)}
            isObjectsListOpen={isObjectsListOpen}
          />
        </div>

        {/* Canvas Area Container */}
        <div ref={containerRef} className="relative flex-1 h-full min-w-0 bg-slate-950">
          {/* Real-Time Live Candle Price & Timer Badge */}
          <div className="absolute top-3 left-3 z-30">
            {(() => {
              const lastCandle = candles.length > 0 ? candles[candles.length - 1] : undefined;
              const currentPrice = lastCandle ? lastCandle.close : asset.price;
              const openPrice = lastCandle ? lastCandle.open : asset.price;
              return (
                <LiveCandleBadge
                  symbol={asset.symbol}
                  price={currentPrice}
                  decimals={asset.decimals}
                  timeframe={timeframe}
                  openPrice={openPrice}
                  provider={activeProvider}
                  volume24h={asset.volume24h}
                />
              );
            })()}
          </div>

        {/* Floating Contextual Toolbar for Selected Drawing */}
        {(() => {
          const selectedDrawing = drawings.find((d) => d.id === selectedDrawingId);
          if (!selectedDrawing) return null;
          return (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 bg-slate-900/95 border border-cyan-500/40 rounded-xl px-3.5 py-1.5 shadow-2xl flex items-center gap-3 backdrop-blur-md animate-fade-in">
              <div className="flex items-center gap-1.5 text-xs text-slate-200 font-semibold font-mono">
                <div className="w-3 h-3 rounded-full border border-slate-700" style={{ backgroundColor: selectedDrawing.color }} />
                <span>{selectedDrawing.type.toUpperCase()} Sélectionné</span>
              </div>

              <div className="h-4 w-px bg-slate-700" />

              {/* Quick Color Picker */}
              <div className="flex items-center gap-1">
                <Palette className="w-3.5 h-3.5 text-slate-400 mr-0.5" />
                {['#38bdf8', '#10b981', '#f43f5e', '#f59e0b', '#a855f7', '#f8fafc'].map((c) => (
                  <button
                    key={c}
                    onClick={() => {
                      setDrawings((prev) => prev.map((d) => (d.id === selectedDrawing.id ? { ...d, color: c } : d)));
                    }}
                    style={{ backgroundColor: c }}
                    className={`w-3.5 h-3.5 rounded-full transition-transform hover:scale-125 ${
                      selectedDrawing.color === c ? 'ring-2 ring-emerald-400 scale-110' : ''
                    }`}
                    title={`Changer la couleur vers ${c}`}
                  />
                ))}
              </div>

              <div className="h-4 w-px bg-slate-700" />

              {/* Delete Button */}
              <button
                onClick={() => {
                  setDrawings((prev) => prev.filter((d) => d.id !== selectedDrawing.id));
                  setSelectedDrawingId(null);
                }}
                className="px-2.5 py-1 bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/30 rounded text-xs font-bold transition-colors flex items-center gap-1"
                title="Effacer cet élément"
              >
                <Trash2 className="w-3 h-3" />
                <span>Effacer</span>
              </button>

              <button
                onClick={() => setSelectedDrawingId(null)}
                className="p-1 text-slate-400 hover:text-slate-100 rounded"
                title="Désélectionner"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })()}

        {/* Objects Manager Drawer / Panel */}
        <ObjectsManagerDrawer
          isOpen={isObjectsListOpen}
          onClose={() => setIsObjectsListOpen(false)}
          drawings={drawings}
          onDeleteDrawing={(id) => {
            setDrawings((prev) => prev.filter((d) => d.id !== id));
            if (selectedDrawingId === id) setSelectedDrawingId(null);
          }}
          onClearAllDrawings={() => {
            setDrawings([]);
            setSelectedDrawingId(null);
          }}
          hoveredDrawingId={hoveredDrawingId}
          onHoverDrawing={setHoveredDrawingId}
        />



        {/* Floating Zoom & View Control Bar */}
        <div className="absolute top-3 right-20 z-30 flex items-center gap-1 bg-slate-900/90 border border-slate-800 rounded-lg p-1 shadow-lg backdrop-blur-md">
          <button
            onClick={() => {
              setVisibleCount((prev) => Math.max(10, Math.round(prev * 0.8)));
            }}
            className="p-1.5 text-slate-400 hover:text-slate-100 hover:bg-slate-800 rounded transition-colors"
            title="Zoom avant (+)"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            onClick={() => {
              setVisibleCount((prev) => Math.min(candles.length, Math.round(prev * 1.25)));
            }}
            className="p-1.5 text-slate-400 hover:text-slate-100 hover:bg-slate-800 rounded transition-colors"
            title="Zoom arrière (-)"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <div className="w-px h-4 bg-slate-800 my-auto" />
          <button
            onClick={() => {
              setVisibleCount(Math.min(candles.length, 60));
              setScrollOffset(0);
              setPriceOffset(0);
            }}
            className="p-1.5 text-slate-400 hover:text-cyan-400 hover:bg-slate-800 rounded transition-colors flex items-center gap-1 text-xs"
            title="Réinitialiser la vue complète du graphique (Zoom & Position)"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setPriceOffset(0)}
            className="p-1.5 text-slate-400 hover:text-amber-400 hover:bg-slate-800 rounded transition-colors flex items-center gap-1 text-xs"
            title="Ajuster automatiquement l'échelle verticale des prix (Auto-Fit Y / Double-clic)"
          >
            <Move className="w-3.5 h-3.5" />
          </button>
          {onLoadMoreHistory && (
            <>
              <div className="w-px h-4 bg-slate-800 my-auto" />
              <button
                onClick={onLoadMoreHistory}
                className="p-1.5 text-slate-400 hover:text-emerald-400 hover:bg-slate-800 rounded transition-colors flex items-center gap-1 text-xs"
                title="Charger 300 bougies supplémentaires dans l'historique"
              >
                <History className="w-3.5 h-3.5" />
                <span className="hidden sm:inline font-mono text-[11px]">+Historique</span>
              </button>
            </>
          )}
        </div>

        {/* Live Edge Return Badge if Scrolled into History */}
        {currentScrollOffset > 0 && (
          <button
            onClick={() => {
              setScrollOffset(0);
              setPriceOffset(0);
            }}
            className="absolute bottom-16 right-20 z-30 px-3 py-1.5 bg-cyan-500/90 hover:bg-cyan-400 text-slate-950 font-bold text-xs rounded-full shadow-lg flex items-center gap-1.5 transition-all animate-bounce"
            title="Revenir au direct"
          >
            <Zap className="w-3.5 h-3.5 fill-current" />
            <span>Retour au direct ({currentScrollOffset} bougies en arrière)</span>
          </button>
        )}

        <canvas
          ref={canvasRef}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseLeave}
          onDoubleClick={() => {
            setScrollOffset(0);
            setPriceOffset(0);
          }}
          className={`w-full h-full block ${
            activeTool === 'cursor'
              ? isPanning
                ? 'cursor-grabbing'
                : 'cursor-grab'
              : 'cursor-crosshair'
          }`}
        />
        </div>
        </div>
      )}
    </div>
  );
};
