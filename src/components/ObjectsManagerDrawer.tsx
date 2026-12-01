import React from 'react';
import { ChartDrawing, DrawingToolType } from '../types';
import {
  X,
  Trash2,
  Layers,
  TrendingUp,
  Minus,
  Square,
  Pencil,
  Type,
  Eye,
  Eraser,
  Ruler,
} from 'lucide-react';

interface ObjectsManagerDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  drawings: ChartDrawing[];
  onDeleteDrawing: (id: string) => void;
  onClearAllDrawings: () => void;
  hoveredDrawingId: string | null;
  onHoverDrawing: (id: string | null) => void;
}

const TOOL_ICONS: Record<DrawingToolType, React.ReactNode> = {
  cursor: <Layers className="w-3.5 h-3.5 text-slate-400" />,
  eraser: <Eraser className="w-3.5 h-3.5 text-rose-400" />,
  trendline: <TrendingUp className="w-3.5 h-3.5 text-cyan-400" />,
  horizontal: <Minus className="w-3.5 h-3.5 text-emerald-400" />,
  rectangle: <Square className="w-3.5 h-3.5 text-purple-400" />,
  measure_pips: <Ruler className="w-3.5 h-3.5 text-amber-400" />,
  pencil: <Pencil className="w-3.5 h-3.5 text-rose-400" />,
  text: <Type className="w-3.5 h-3.5 text-sky-400" />,
};

const TOOL_NAMES: Record<DrawingToolType, string> = {
  cursor: 'Curseur',
  eraser: 'Gomme',
  trendline: 'Ligne de Tendance',
  horizontal: 'Niveau Horizontal',
  rectangle: 'Zone de Prix (Rectangle)',
  measure_pips: 'Calculateur Ticks & Pips',
  pencil: 'Dessin Libre (Pinceau)',
  text: 'Annotation Texte',
};

export const ObjectsManagerDrawer: React.FC<ObjectsManagerDrawerProps> = ({
  isOpen,
  onClose,
  drawings,
  onDeleteDrawing,
  onClearAllDrawings,
  hoveredDrawingId,
  onHoverDrawing,
}) => {
  if (!isOpen) return null;

  return (
    <div className="absolute top-14 right-3 z-40 w-80 bg-slate-900 border border-slate-800 rounded-xl shadow-2xl overflow-hidden flex flex-col animate-fade-in backdrop-blur-md">
      {/* Header */}
      <div className="px-4 py-3 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-emerald-400" />
          <h4 className="text-xs font-bold text-slate-100 uppercase tracking-wider">
            Arbre des Objets / Dessins ({drawings.length})
          </h4>
        </div>
        <button
          onClick={onClose}
          className="p-1 text-slate-400 hover:text-slate-100 rounded transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Body List */}
      <div className="p-2 max-h-72 overflow-y-auto space-y-1">
        {drawings.length === 0 ? (
          <div className="py-6 text-center text-slate-500 text-xs italic">
            Aucun outil tracé sur le graphique.
            <br />
            Utilisez les outils à gauche pour dessiner.
          </div>
        ) : (
          drawings.map((d, index) => (
            <div
              key={d.id}
              onMouseEnter={() => onHoverDrawing(d.id)}
              onMouseLeave={() => onHoverDrawing(null)}
              className={`flex items-center justify-between p-2 rounded-lg border transition-all text-xs ${
                hoveredDrawingId === d.id
                  ? 'bg-slate-800 border-emerald-500/50 shadow-sm'
                  : 'bg-slate-950/40 border-slate-800/80 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                {/* Color Dot */}
                <div
                  className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                  style={{ backgroundColor: d.color }}
                />

                {/* Icon */}
                <div className="p-1 bg-slate-900 border border-slate-800 rounded">
                  {TOOL_ICONS[d.type] || <Pencil className="w-3.5 h-3.5 text-slate-400" />}
                </div>

                {/* Details */}
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-slate-200 truncate">
                    {TOOL_NAMES[d.type] || d.type} #{index + 1}
                  </div>
                  <div className="text-[10px] text-slate-400 truncate">
                    {d.text
                      ? `"${d.text}"`
                      : d.points.length > 0
                      ? `Prix: $${d.points[0].price.toFixed(2)}`
                      : 'Tracé libre'}
                  </div>
                </div>
              </div>

              {/* Single Delete Button */}
              <button
                onClick={() => onDeleteDrawing(d.id)}
                className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 rounded transition-colors"
                title="Effacer cet élément"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))
        )}
      </div>

      {/* Footer */}
      {drawings.length > 0 && (
        <div className="p-2 bg-slate-950 border-t border-slate-800 flex justify-between items-center">
          <span className="text-[10px] text-slate-400 font-mono">
            {drawings.length} élément{drawings.length > 1 ? 's' : ''} actif{drawings.length > 1 ? 's' : ''}
          </span>
          <button
            onClick={onClearAllDrawings}
            className="px-2.5 py-1 bg-rose-500/20 text-rose-300 hover:bg-rose-500/30 border border-rose-500/30 rounded text-[11px] font-bold transition-all flex items-center gap-1"
          >
            <Trash2 className="w-3 h-3" />
            <span>Tout effacer</span>
          </button>
        </div>
      )}
    </div>
  );
};
