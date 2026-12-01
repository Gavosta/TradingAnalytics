import React from 'react';
import { DrawingToolType } from '../types';
import {
  MousePointer,
  Pencil,
  TrendingUp,
  Minus,
  Square,
  Type,
  Eraser,
  Layers,
  Trash2,
  Ruler,
} from 'lucide-react';

interface DrawingToolbarProps {
  activeTool: DrawingToolType;
  onSelectTool: (tool: DrawingToolType) => void;
  activeColor: string;
  onChangeColor: (color: string) => void;
  drawingsCount: number;
  onClearDrawings: () => void;
  onToggleObjectsList?: () => void;
  isObjectsListOpen?: boolean;
}

const COLORS = [
  '#38bdf8', // Cyan / Light Blue
  '#10b981', // Emerald Green
  '#f43f5e', // Rose Red
  '#f59e0b', // Amber / Gold
  '#a855f7', // Purple
  '#f8fafc', // White
];

export const DrawingToolbar: React.FC<DrawingToolbarProps> = ({
  activeTool,
  onSelectTool,
  activeColor,
  onChangeColor,
  drawingsCount,
  onClearDrawings,
  onToggleObjectsList,
  isObjectsListOpen,
}) => {
  const tools: { id: DrawingToolType; label: string; icon: React.ReactNode }[] = [
    { id: 'cursor', label: 'Curseur (Sélection / Survol)', icon: <MousePointer className="w-4 h-4" /> },
    { id: 'eraser', label: 'Gomme (Cliquer sur un élément pour l\'effacer)', icon: <Eraser className="w-4 h-4 text-rose-400" /> },
    { id: 'trendline', label: 'Ligne de Tendance', icon: <TrendingUp className="w-4 h-4" /> },
    { id: 'horizontal', label: 'Niveau Horizontal (Rayon)', icon: <Minus className="w-4 h-4" /> },
    { id: 'rectangle', label: 'Rectangle (Zone de Prix + Texte au centre)', icon: <Square className="w-4 h-4" /> },
    { id: 'measure_pips', label: 'Calculateur Ticks & Pips (Règle de Mesure)', icon: <Ruler className="w-4 h-4 text-amber-400" /> },
    { id: 'pencil', label: 'Dessin Libre (Pinceau)', icon: <Pencil className="w-4 h-4" /> },
    { id: 'text', label: 'Annotation Texte / Étiquette', icon: <Type className="w-4 h-4" /> },
  ];

  return (
    <div className="flex flex-col gap-1 p-0.5 z-20">
      {tools.map((t) => (
        <button
          key={t.id}
          onClick={() => onSelectTool(t.id)}
          title={t.label}
          className={`p-2 rounded-lg transition-all relative group flex items-center justify-center ${
            activeTool === t.id
              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 shadow-sm'
              : 'text-slate-400 hover:text-slate-100 hover:bg-slate-900'
          }`}
        >
          {t.icon}
          {/* Tooltip on hover */}
          <span className="absolute left-full ml-2 px-2 py-1 bg-slate-900 border border-slate-700 text-slate-100 text-[10px] rounded shadow-lg whitespace-nowrap opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-50 font-sans font-medium">
            {t.label}
          </span>
        </button>
      ))}

      <div className="my-1 h-px bg-slate-800 w-full" />

      {/* Color Palette Picker */}
      <div className="flex flex-col items-center gap-1.5 py-1">
        {COLORS.map((c) => (
          <button
            key={c}
            onClick={() => onChangeColor(c)}
            style={{ backgroundColor: c }}
            className={`w-3.5 h-3.5 rounded-full transition-transform hover:scale-125 ${
              activeColor === c ? 'ring-2 ring-emerald-400 ring-offset-2 ring-offset-slate-950 scale-110' : ''
            }`}
            title={`Couleur ${c}`}
          />
        ))}
      </div>

      <div className="my-1 h-px bg-slate-800 w-full" />

      {/* List of Drawings / Object Tree Button */}
      {onToggleObjectsList && (
        <button
          onClick={onToggleObjectsList}
          title={`Gestionnaire d'objets & effacement (${drawingsCount})`}
          className={`p-2 rounded-lg transition-all relative group flex items-center justify-center ${
            isObjectsListOpen
              ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 shadow-sm'
              : 'text-slate-400 hover:text-slate-100 hover:bg-slate-900'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span className="absolute left-full ml-2 px-2 py-1 bg-slate-900 border border-slate-700 text-slate-100 text-[10px] rounded shadow-lg whitespace-nowrap opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-50 font-sans font-medium">
            Arbre des Objets ({drawingsCount})
          </span>
        </button>
      )}

      {/* Clear All Drawings Button */}
      <button
        onClick={onClearDrawings}
        disabled={drawingsCount === 0}
        title={`Tout effacer (${drawingsCount})`}
        className={`p-2 rounded-lg transition-all relative group flex items-center justify-center ${
          drawingsCount > 0
            ? 'text-rose-400 hover:bg-rose-500/20 hover:text-rose-300'
            : 'text-slate-700 cursor-not-allowed'
        }`}
      >
        <Trash2 className="w-4 h-4" />
        <span className="absolute left-full ml-2 px-2 py-1 bg-slate-900 border border-slate-700 text-slate-100 text-[10px] rounded shadow-lg whitespace-nowrap opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-50 font-sans font-medium">
          Tout effacer ({drawingsCount})
        </span>
      </button>
    </div>
  );
};
