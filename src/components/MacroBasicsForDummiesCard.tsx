import React, { useState } from 'react';
import {
  GraduationCap,
  TrendingUp,
  TrendingDown,
  ArrowRight,
  ArrowUp,
  ArrowDown,
  Coins,
  DollarSign,
  BarChart3,
  Flame,
  Landmark,
  Layers,
  HelpCircle,
  Sparkles,
  Zap,
  Info,
  CheckCircle2,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export type ScenarioType = 'cpi_up' | 'cpi_down' | 'nfp_strong' | 'nfp_weak' | 'oil_surge';

export const MacroBasicsForDummiesCard: React.FC = () => {
  const { language } = useLanguage();
  const [selectedScenario, setSelectedScenario] = useState<ScenarioType>('cpi_up');
  const [activeTab, setActiveTab] = useState<'visual_rules' | 'interactive_sim' | 'dictionary'>('visual_rules');

  return (
    <div className="bg-slate-900/95 border border-cyan-500/30 rounded-2xl p-3 sm:p-5 shadow-[0_15px_40px_rgba(0,0,0,0.6)] space-y-3 sm:space-y-4">
      {/* Card Header */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pb-2.5 sm:pb-3 border-b border-slate-800">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-gradient-to-br from-cyan-500/20 to-blue-600/30 border border-cyan-500/40 rounded-xl text-cyan-300 shadow-[0_0_15px_rgba(6,182,212,0.25)] shrink-0">
            <GraduationCap className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
          <div>
            <div className="flex items-center gap-1.5 sm:gap-2">
              <h3 className="text-sm sm:text-base md:text-lg font-extrabold text-white tracking-wide flex flex-wrap items-center gap-1.5 sm:gap-2">
                <span>{language === 'fr' ? 'Les Bases pour les Nuls' : 'Macro for Beginners'}</span>
                <span className="text-[9px] sm:text-[10px] font-mono uppercase px-1.5 sm:px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 font-bold">
                  {language === 'fr' ? 'Guide Visuel' : 'Visual Guide'}
                </span>
              </h3>
            </div>
            <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5">
              {language === 'fr'
                ? "La mécanique fondamentale : Inflation (CPI), Taux, Dollar (USD), Or (XAU) et S&P 500"
                : 'Essential mechanics: CPI Inflation, Rates, Dollar (USD), Gold (XAU), and S&P 500'}
            </p>
          </div>
        </div>

        {/* View Switcher Tabs */}
        <div className="flex items-center bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs overflow-x-auto no-scrollbar w-full sm:w-auto">
          <button
            onClick={() => setActiveTab('visual_rules')}
            className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg font-bold transition-all whitespace-nowrap text-xs ${
              activeTab === 'visual_rules'
                ? 'bg-gradient-to-r from-cyan-500/30 to-blue-500/30 text-cyan-200 border border-cyan-500/40 shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            {language === 'fr' ? '⚡ 2 Règles Maîtresses' : '⚡ 2 Master Rules'}
          </button>
          <button
            onClick={() => setActiveTab('interactive_sim')}
            className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg font-bold transition-all whitespace-nowrap text-xs ${
              activeTab === 'interactive_sim'
                ? 'bg-gradient-to-r from-cyan-500/30 to-blue-500/30 text-cyan-200 border border-cyan-500/40 shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            {language === 'fr' ? '🎮 Simulateur' : '🎮 Simulator'}
          </button>
          <button
            onClick={() => setActiveTab('dictionary')}
            className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg font-bold transition-all whitespace-nowrap text-xs ${
              activeTab === 'dictionary'
                ? 'bg-gradient-to-r from-cyan-500/30 to-blue-500/30 text-cyan-200 border border-cyan-500/40 shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            {language === 'fr' ? '📖 Lexique' : '📖 Definitions'}
          </button>
        </div>
      </div>

      {/* TAB 1: VISUAL RULES (Faithful to the user's TikTok screenshots) */}
      {activeTab === 'visual_rules' && (
        <div className="space-y-3 sm:space-y-4">
          {/* Main Equation Banner: CPI = Inflation */}
          <div className="bg-gradient-to-r from-blue-700 via-blue-600 to-indigo-700 rounded-xl p-3 sm:p-4 text-center shadow-lg border border-blue-400/30 text-white relative overflow-hidden">
            <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full blur-2xl pointer-events-none" />
            <div className="text-[10px] sm:text-xs font-semibold uppercase tracking-widest text-blue-200 mb-1">
              {language === 'fr' ? 'Équation Fondamentale N°1' : 'Fundamental Equation #1'}
            </div>
            <div className="text-2xl sm:text-4xl md:text-5xl font-black tracking-wider flex items-center justify-center gap-2 sm:gap-6 font-mono">
              <span className="bg-white/20 px-2.5 sm:px-3.5 py-0.5 sm:py-1 rounded-lg sm:rounded-xl shadow-inner border border-white/30">CPI</span>
              <span className="text-cyan-300 font-extrabold text-2xl sm:text-4xl md:text-5xl">=</span>
              <span className="bg-white/20 px-2.5 sm:px-3.5 py-0.5 sm:py-1 rounded-lg sm:rounded-xl shadow-inner border border-white/30">Inflation</span>
            </div>
            <p className="text-[11px] sm:text-xs md:text-sm text-blue-100 mt-2 max-w-xl mx-auto font-medium">
              {language === 'fr'
                ? "CPI (Consumer Price Index) mesure directement la hausse des prix. C'est l'indicateur le plus surveillé par la FED et les banques centrales !"
                : 'CPI (Consumer Price Index) directly measures the increase of consumer prices. It is the most watched indicator by the FED and central banks!'}
            </p>
          </div>

          {/* 2 Big Visual Columns: Case 1 (Inflation UP) vs Case 2 (Inflation DOWN) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
            {/* Case 1: Inflation UP */}
            <div className="bg-slate-950 border-2 border-rose-500/40 rounded-xl p-3 sm:p-4 space-y-2.5 sm:space-y-3.5 relative overflow-hidden shadow-lg">
              <div className="flex items-center justify-between border-b border-rose-500/20 pb-2">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 font-mono font-bold text-[10px] sm:text-xs border border-rose-500/40">
                    {language === 'fr' ? 'CAS N°1 : INFLATION FORTE' : 'CASE #1: HIGH INFLATION'}
                  </span>
                </div>
                <div className="flex items-center gap-1 text-rose-400 font-bold text-[10px] sm:text-xs">
                  <Flame className="w-3.5 h-3.5" />
                  <span>{language === 'fr' ? 'Surchauffe' : 'Overheating'}</span>
                </div>
              </div>

              {/* Step 1 */}
              <div className="bg-blue-600/90 text-white rounded-xl p-2.5 sm:p-3 flex items-center justify-between font-bold border border-blue-400/40 text-xs sm:text-base">
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <span className="text-xl sm:text-2xl text-emerald-300 font-black">⬆</span>
                  <span>Inflation (CPI)</span>
                </div>
                <ArrowRight className="w-4 h-4 sm:w-5 sm:h-5 text-white/70 shrink-0" />
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <span className="text-xl sm:text-2xl text-emerald-300 font-black">⬆</span>
                  <span>{language === 'fr' ? 'Taux' : 'Rates'}</span>
                </div>
              </div>

              {/* Why explanation */}
              <p className="text-[11px] sm:text-xs text-slate-300 bg-slate-900/90 p-2 rounded-lg border border-slate-800">
                {language === 'fr'
                  ? "💡 Si l'inflation monte ➔ La Banque Centrale (FED) monte ses taux pour freiner l'économie et calmer la hausse des prix."
                  : "💡 If inflation rises ➔ The Central Bank (FED) hikes interest rates to cool down the economy."}
              </p>

              {/* Step 2: Impact on USD, XAU, S&P */}
              <div className="bg-blue-900/70 border border-blue-500/30 rounded-xl p-2.5 sm:p-3.5 space-y-2">
                <div className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-blue-200 flex items-center gap-1.5">
                  <span className="text-emerald-400 font-black text-xs sm:text-sm">⬆ Taux</span>
                  <span>➔ {language === 'fr' ? 'Impact Direct :' : 'Direct Impact:'}</span>
                </div>
                <div className="grid grid-cols-3 gap-1.5 sm:gap-2 text-center pt-1 font-bold">
                  {/* USD */}
                  <div className="bg-slate-950/90 border border-emerald-500/40 p-1.5 sm:p-2.5 rounded-lg min-w-0">
                    <div className="flex items-center justify-center gap-0.5 sm:gap-1 text-emerald-400 text-xs sm:text-lg">
                      <ArrowUp className="w-3.5 h-3.5 sm:w-5 sm:h-5 shrink-0" />
                      <span className="text-white font-black">USD</span>
                    </div>
                    <span className="text-[9px] sm:text-[10px] text-emerald-300 font-medium block mt-0.5">
                      {language === 'fr' ? 'Dollar MONTE' : 'USD RISES'}
                    </span>
                  </div>

                  {/* XAU (Gold) */}
                  <div className="bg-slate-950/90 border border-rose-500/40 p-1.5 sm:p-2.5 rounded-lg">
                    <div className="flex items-center justify-center gap-1 text-rose-400 text-sm sm:text-lg">
                      <ArrowDown className="w-4 h-4 sm:w-5 sm:h-5" />
                      <span className="text-white font-black">XAU</span>
                    </div>
                    <span className="text-[9px] sm:text-[10px] text-rose-300 font-medium block mt-0.5">
                      {language === 'fr' ? 'Or BAISSE' : 'Gold DROPS'}
                    </span>
                  </div>

                  {/* S&P 500 */}
                  <div className="bg-slate-950/90 border border-rose-500/40 p-1.5 sm:p-2.5 rounded-lg">
                    <div className="flex items-center justify-center gap-1 text-rose-400 text-sm sm:text-lg">
                      <ArrowDown className="w-4 h-4 sm:w-5 sm:h-5" />
                      <span className="text-white font-black">S&P</span>
                    </div>
                    <span className="text-[9px] sm:text-[10px] text-rose-300 font-medium block mt-0.5">
                      {language === 'fr' ? 'Actions BAISSENT' : 'Stocks DROP'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Case 2: Inflation DOWN */}
            <div className="bg-slate-950 border-2 border-emerald-500/40 rounded-xl p-3 sm:p-4 space-y-2.5 sm:space-y-3.5 relative overflow-hidden shadow-lg">
              <div className="flex items-center justify-between border-b border-emerald-500/20 pb-2">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-mono font-bold text-[10px] sm:text-xs border border-emerald-500/40">
                    {language === 'fr' ? 'CAS N°2 : INFLATION EN BAISSE' : 'CASE #2: FALLING INFLATION'}
                  </span>
                </div>
                <div className="flex items-center gap-1 text-emerald-400 font-bold text-[10px] sm:text-xs">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{language === 'fr' ? 'Désinflation' : 'Disinflation'}</span>
                </div>
              </div>

              {/* Step 1 */}
              <div className="bg-blue-600/90 text-white rounded-xl p-2.5 sm:p-3 flex items-center justify-between font-bold border border-blue-400/40 text-xs sm:text-base">
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <span className="text-xl sm:text-2xl text-rose-300 font-black">⬇</span>
                  <span>Inflation (CPI)</span>
                </div>
                <ArrowRight className="w-4 h-4 sm:w-5 sm:h-5 text-white/70 shrink-0" />
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <span className="text-xl sm:text-2xl text-rose-300 font-black">⬇</span>
                  <span>{language === 'fr' ? 'Taux' : 'Rates'}</span>
                </div>
              </div>

              {/* Why explanation */}
              <p className="text-[11px] sm:text-xs text-slate-300 bg-slate-900/90 p-2 rounded-lg border border-slate-800">
                {language === 'fr'
                  ? "💡 Si l'inflation baisse ➔ La Banque Centrale peut baisser ses taux pour injecter de la liquidité et relancer l'activité économique."
                  : "💡 If inflation falls ➔ Central Banks can cut interest rates to stimulate growth and pump liquidity."}
              </p>

              {/* Step 2: Impact on USD, XAU, S&P */}
              <div className="bg-blue-900/70 border border-blue-500/30 rounded-xl p-2.5 sm:p-3.5 space-y-2">
                <div className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-blue-200 flex items-center gap-1.5">
                  <span className="text-rose-400 font-black text-xs sm:text-sm">⬇ Taux</span>
                  <span>➔ {language === 'fr' ? 'Impact Direct :' : 'Direct Impact:'}</span>
                </div>
                <div className="grid grid-cols-3 gap-1.5 sm:gap-2 text-center pt-1 font-bold">
                  {/* USD */}
                  <div className="bg-slate-950/90 border border-rose-500/40 p-1.5 sm:p-2.5 rounded-lg min-w-0">
                    <div className="flex items-center justify-center gap-0.5 sm:gap-1 text-rose-400 text-xs sm:text-lg">
                      <ArrowDown className="w-3.5 h-3.5 sm:w-5 sm:h-5 shrink-0" />
                      <span className="text-white font-black">USD</span>
                    </div>
                    <span className="text-[9px] sm:text-[10px] text-rose-300 font-medium block mt-0.5">
                      {language === 'fr' ? 'Dollar BAISSE' : 'USD DROPS'}
                    </span>
                  </div>

                  {/* XAU (Gold) */}
                  <div className="bg-slate-950/90 border border-emerald-500/40 p-1.5 sm:p-2.5 rounded-lg">
                    <div className="flex items-center justify-center gap-1 text-emerald-400 text-sm sm:text-lg">
                      <ArrowUp className="w-4 h-4 sm:w-5 sm:h-5" />
                      <span className="text-white font-black">XAU</span>
                    </div>
                    <span className="text-[9px] sm:text-[10px] text-emerald-300 font-medium block mt-0.5">
                      {language === 'fr' ? 'Or EXPLOSE 🚀' : 'Gold ROCKETS 🚀'}
                    </span>
                  </div>

                  {/* S&P 500 */}
                  <div className="bg-slate-950/90 border border-emerald-500/40 p-1.5 sm:p-2.5 rounded-lg">
                    <div className="flex items-center justify-center gap-1 text-emerald-400 text-sm sm:text-lg">
                      <ArrowUp className="w-4 h-4 sm:w-5 sm:h-5" />
                      <span className="text-white font-black">S&P</span>
                    </div>
                    <span className="text-[9px] sm:text-[10px] text-emerald-300 font-medium block mt-0.5">
                      {language === 'fr' ? 'Actions MONTENT 🚀' : 'Stocks ROCKET 🚀'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Quick takeaway summary cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 pt-1">
            <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-2.5 sm:p-3 flex items-start gap-2.5">
              <DollarSign className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <span className="text-xs font-bold text-white block">
                  {language === 'fr' ? 'Pourquoi le Dollar monte avec les Taux ?' : 'Why USD Rises with Yields?'}
                </span>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {language === 'fr'
                    ? 'Des taux élevés = obligations en dollars rentables = capitaux mondiaux qui affluent vers le dollar.'
                    : 'Higher yields = higher dollar returns = global capital flows heavily into USD assets.'}
                </p>
              </div>
            </div>

            <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-2.5 sm:p-3 flex items-start gap-2.5">
              <Coins className="w-4 h-4 sm:w-5 sm:h-5 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <span className="text-xs font-bold text-white block">
                  {language === 'fr' ? "Pourquoi l'Or s'envole quand les Taux baissent ?" : 'Why Gold Soars when Rates Drop?'}
                </span>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {language === 'fr'
                    ? "L'Or ne verse aucun intérêt. Quand les taux baissent, garder du cash ne rapporte plus rien, l'Or redevient le roi !"
                    : 'Gold yields no interest. When yields drop, cash loses appeal and gold becomes the ultimate store of value!'}
                </p>
              </div>
            </div>

            <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-2.5 sm:p-3 flex items-start gap-2.5">
              <BarChart3 className="w-4 h-4 sm:w-5 sm:h-5 text-cyan-400 shrink-0 mt-0.5" />
              <div>
                <span className="text-xs font-bold text-white block">
                  {language === 'fr' ? 'Pourquoi les Actions aiment les Taux bas ?' : 'Why Equities Love Rate Cuts?'}
                </span>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {language === 'fr'
                    ? 'Les entreprises empruntent à moindre coût pour investir, et les valorisations boursières augmentent.'
                    : 'Companies borrow cheaply to expand, and discounted future cash flows become much more valuable.'}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: INTERACTIVE SCENARIO SIMULATOR */}
      {activeTab === 'interactive_sim' && (
        <div className="space-y-3 sm:space-y-4">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <span className="text-xs font-bold text-slate-300 mr-1">
              {language === 'fr' ? 'Sélectionner un Événement Macro :' : 'Select Macro Release:'}
            </span>
            <button
              onClick={() => setSelectedScenario('cpi_up')}
              className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg text-xs font-bold transition-all border ${
                selectedScenario === 'cpi_up'
                  ? 'bg-rose-500/20 text-rose-300 border-rose-500/50 shadow-sm'
                  : 'bg-slate-800 text-slate-400 border-slate-700 hover:text-white'
              }`}
            >
              🔥 {language === 'fr' ? 'CPI Supérieur (+0.5%)' : 'Hot CPI (+0.5%)'}
            </button>
            <button
              onClick={() => setSelectedScenario('cpi_down')}
              className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg text-xs font-bold transition-all border ${
                selectedScenario === 'cpi_down'
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50 shadow-sm'
                  : 'bg-slate-800 text-slate-400 border-slate-700 hover:text-white'
              }`}
            >
              🧊 {language === 'fr' ? 'CPI Inférieur (-0.2%)' : 'Cooling CPI (-0.2%)'}
            </button>
            <button
              onClick={() => setSelectedScenario('nfp_strong')}
              className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg text-xs font-bold transition-all border ${
                selectedScenario === 'nfp_strong'
                  ? 'bg-blue-500/20 text-blue-300 border-blue-500/50 shadow-sm'
                  : 'bg-slate-800 text-slate-400 border-slate-700 hover:text-white'
              }`}
            >
              💼 {language === 'fr' ? 'NFP Emploi (+350k)' : 'Strong NFP (+350k)'}
            </button>
            <button
              onClick={() => setSelectedScenario('nfp_weak')}
              className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg text-xs font-bold transition-all border ${
                selectedScenario === 'nfp_weak'
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/50 shadow-sm'
                  : 'bg-slate-800 text-slate-400 border-slate-700 hover:text-white'
              }`}
            >
              📉 {language === 'fr' ? 'NFP Faible / Chômage' : 'Weak NFP / Jobless'}
            </button>
            <button
              onClick={() => setSelectedScenario('oil_surge')}
              className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg text-xs font-bold transition-all border ${
                selectedScenario === 'oil_surge'
                  ? 'bg-purple-500/20 text-purple-300 border-purple-500/50 shadow-sm'
                  : 'bg-slate-800 text-slate-400 border-slate-700 hover:text-white'
              }`}
            >
              🛢️ {language === 'fr' ? 'Pétrole (+8%)' : 'Oil Surge (+8%)'}
            </button>
          </div>

          {/* Scenario Reaction Board */}
          <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 sm:p-4 space-y-3 sm:space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5 sm:pb-3">
              <div>
                <span className="text-[10px] sm:text-xs font-mono text-cyan-400 uppercase font-bold tracking-wider">
                  {language === 'fr' ? 'Réaction en Chaîne Immédiate' : 'Instant Chain Reaction'}
                </span>
                <h4 className="text-xs sm:text-sm md:text-base font-extrabold text-white">
                  {selectedScenario === 'cpi_up' && (language === 'fr' ? 'Inflation plus forte que prévu ➔ Hawkish FED' : 'Hot CPI Release ➔ Hawkish FED Policy')}
                  {selectedScenario === 'cpi_down' && (language === 'fr' ? 'Inflation en chute libre ➔ Dovish FED & Pivot' : 'Cooling CPI ➔ Dovish FED & Rate Cuts')}
                  {selectedScenario === 'nfp_strong' && (language === 'fr' ? 'Créations d’emplois massives ➔ Économie en surchauffe' : 'Massive Jobs Beat ➔ Tight Labor Market')}
                  {selectedScenario === 'nfp_weak' && (language === 'fr' ? 'Marché de l’emploi en ralentissement ➔ Pression sur la FED' : 'Weak Jobs Data ➔ Slowdown Fears & Rate Relief')}
                  {selectedScenario === 'oil_surge' && (language === 'fr' ? 'Choc d’offre pétrolière ➔ Risque d’inflation importée' : 'Oil Supply Shock ➔ Cost-Push Inflation Risk')}
                </h4>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-cyan-500/10 text-cyan-300 border border-cyan-500/30 text-[10px] sm:text-xs font-mono font-bold">
                {language === 'fr' ? 'Impact HFT : < 500ms' : 'HFT Impact: < 500ms'}
              </span>
            </div>

            {/* Asset Impact Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
              {/* Dollar DXY */}
              <div className={`p-2 sm:p-3 rounded-xl border text-center ${
                ['cpi_up', 'nfp_strong', 'oil_surge'].includes(selectedScenario)
                  ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-300'
                  : 'bg-rose-950/40 border-rose-500/50 text-rose-300'
              }`}>
                <div className="text-[10px] sm:text-xs font-mono text-slate-400">DOLLAR (DXY)</div>
                <div className="text-sm sm:text-xl font-black flex items-center justify-center gap-1 my-0.5 sm:my-1">
                  {['cpi_up', 'nfp_strong', 'oil_surge'].includes(selectedScenario) ? (
                    <>
                      <ArrowUp className="w-4 h-4 sm:w-5 sm:h-5" />
                      <span>{language === 'fr' ? 'HAUSSIER' : 'BULLISH'}</span>
                    </>
                  ) : (
                    <>
                      <ArrowDown className="w-4 h-4 sm:w-5 sm:h-5" />
                      <span>{language === 'fr' ? 'BAISSIER' : 'BEARISH'}</span>
                    </>
                  )}
                </div>
                <div className="text-[10px] sm:text-[11px] text-slate-300">
                  {['cpi_up', 'nfp_strong', 'oil_surge'].includes(selectedScenario)
                    ? (language === 'fr' ? 'Attentes de taux élevés' : 'Higher yield demand')
                    : (language === 'fr' ? 'Perte d’attractivité' : 'Yields drop, capital leaves')}
                </div>
              </div>

              {/* Gold XAU/USD */}
              <div className={`p-2 sm:p-3 rounded-xl border text-center ${
                ['cpi_down', 'nfp_weak'].includes(selectedScenario)
                  ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-300'
                  : 'bg-rose-950/40 border-rose-500/50 text-rose-300'
              }`}>
                <div className="text-[10px] sm:text-xs font-mono text-slate-400">OR (XAU/USD)</div>
                <div className="text-sm sm:text-xl font-black flex items-center justify-center gap-1 my-0.5 sm:my-1">
                  {['cpi_down', 'nfp_weak'].includes(selectedScenario) ? (
                    <>
                      <ArrowUp className="w-4 h-4 sm:w-5 sm:h-5" />
                      <span>{language === 'fr' ? 'HAUSSIER 🚀' : 'BULLISH 🚀'}</span>
                    </>
                  ) : (
                    <>
                      <ArrowDown className="w-4 h-4 sm:w-5 sm:h-5" />
                      <span>{language === 'fr' ? 'BAISSIER 🔻' : 'BEARISH 🔻'}</span>
                    </>
                  )}
                </div>
                <div className="text-[10px] sm:text-[11px] text-slate-300">
                  {['cpi_down', 'nfp_weak'].includes(selectedScenario)
                    ? (language === 'fr' ? 'Faiblesse USD + Taux bas' : 'Weak USD + Lower Yields')
                    : (language === 'fr' ? 'Concurrence du dollar' : 'High yield competition')}
                </div>
              </div>

              {/* S&P 500 / NASDAQ */}
              <div className={`p-2 sm:p-3 rounded-xl border text-center ${
                ['cpi_down', 'nfp_weak'].includes(selectedScenario)
                  ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-300'
                  : 'bg-rose-950/40 border-rose-500/50 text-rose-300'
              }`}>
                <div className="text-[10px] sm:text-xs font-mono text-slate-400">S&P 500 / NASDAQ</div>
                <div className="text-sm sm:text-xl font-black flex items-center justify-center gap-1 my-0.5 sm:my-1">
                  {['cpi_down', 'nfp_weak'].includes(selectedScenario) ? (
                    <>
                      <ArrowUp className="w-4 h-4 sm:w-5 sm:h-5" />
                      <span>{language === 'fr' ? 'HAUSSIER 🚀' : 'BULLISH 🚀'}</span>
                    </>
                  ) : (
                    <>
                      <ArrowDown className="w-4 h-4 sm:w-5 sm:h-5" />
                      <span>{language === 'fr' ? 'BAISSIER 🔻' : 'BEARISH 🔻'}</span>
                    </>
                  )}
                </div>
                <div className="text-[10px] sm:text-[11px] text-slate-300">
                  {['cpi_down', 'nfp_weak'].includes(selectedScenario)
                    ? (language === 'fr' ? 'Détente sur le crédit' : 'Cheaper liquidity injection')
                    : (language === 'fr' ? 'Coût du crédit élevé' : 'Tight financial conditions')}
                </div>
              </div>

              {/* EUR/USD */}
              <div className={`p-2 sm:p-3 rounded-xl border text-center ${
                ['cpi_down', 'nfp_weak'].includes(selectedScenario)
                  ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-300'
                  : 'bg-rose-950/40 border-rose-500/50 text-rose-300'
              }`}>
                <div className="text-[10px] sm:text-xs font-mono text-slate-400">EUR/USD & GBP</div>
                <div className="text-sm sm:text-xl font-black flex items-center justify-center gap-1 my-0.5 sm:my-1">
                  {['cpi_down', 'nfp_weak'].includes(selectedScenario) ? (
                    <>
                      <ArrowUp className="w-4 h-4 sm:w-5 sm:h-5" />
                      <span>{language === 'fr' ? 'HAUSSIER' : 'BULLISH'}</span>
                    </>
                  ) : (
                    <>
                      <ArrowDown className="w-4 h-4 sm:w-5 sm:h-5" />
                      <span>{language === 'fr' ? 'BAISSIER' : 'BEARISH'}</span>
                    </>
                  )}
                </div>
                <div className="text-[10px] sm:text-[11px] text-slate-300">
                  {['cpi_down', 'nfp_weak'].includes(selectedScenario)
                    ? (language === 'fr' ? 'Inverse du dollar' : 'Inverse of Dollar strength')
                    : (language === 'fr' ? 'Écrasé par le Dollar' : 'Crushed by Dollar strength')}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: DICTIONARY / CHEAT SHEET */}
      {activeTab === 'dictionary' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3.5">
          <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 sm:p-3.5 space-y-1.5">
            <div className="flex items-center gap-2 text-cyan-300 font-bold text-xs sm:text-sm">
              <span className="px-2 py-0.5 rounded bg-cyan-500/20 font-mono text-[10px] sm:text-xs">CPI / IPC</span>
              <span>{language === 'fr' ? 'Indice des Prix à la Consommation' : 'Consumer Price Index'}</span>
            </div>
            <p className="text-[11px] sm:text-xs text-slate-300 leading-relaxed">
              {language === 'fr'
                ? "Mesure le panier moyen de biens et services. Si le CPI dépasse les prévisions, l'inflation est persistante, ce qui force la banque centrale à maintenir des taux hauts."
                : 'Measures the average basket of goods and services. If CPI beats expectations, persistent inflation forces central banks to keep interest rates high.'}
            </p>
          </div>

          <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 sm:p-3.5 space-y-1.5">
            <div className="flex items-center gap-2 text-emerald-300 font-bold text-xs sm:text-sm">
              <span className="px-2 py-0.5 rounded bg-emerald-500/20 font-mono text-[10px] sm:text-xs">FED / BCE</span>
              <span>{language === 'fr' ? 'Banques Centrales & Taux Directeurs' : 'Central Banks & Benchmark Rates'}</span>
            </div>
            <p className="text-[11px] sm:text-xs text-slate-300 leading-relaxed">
              {language === 'fr'
                ? "Fixent le loyer de l'argent. Taux hauts = économie freinée, monnaie forte. Taux bas = argent gratuit, bull-run sur les actions et les métaux précieux."
                : 'They set the cost of money. High rates = slower economy, stronger currency. Low rates = cheap liquidity, fueling bull runs on equities and precious metals.'}
            </p>
          </div>

          <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 sm:p-3.5 space-y-1.5">
            <div className="flex items-center gap-2 text-amber-300 font-bold text-xs sm:text-sm">
              <span className="px-2 py-0.5 rounded bg-amber-500/20 font-mono text-[10px] sm:text-xs">NFP</span>
              <span>{language === 'fr' ? 'Non-Farm Payrolls (Emploi US)' : 'Non-Farm Payrolls (US Labor Report)'}</span>
            </div>
            <p className="text-[11px] sm:text-xs text-slate-300 leading-relaxed">
              {language === 'fr'
                ? "Publié chaque premier vendredi du mois. Mesure la santé de l'emploi américain. Un NFP très fort repousse les baisses de taux et booste le dollar."
                : 'Released on the first Friday of each month. Measures US job creation. Strong NFP beats delay rate cuts and boost the US dollar.'}
            </p>
          </div>

          <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 sm:p-3.5 space-y-1.5">
            <div className="flex items-center gap-2 text-rose-300 font-bold text-xs sm:text-sm">
              <span className="px-2 py-0.5 rounded bg-rose-500/20 font-mono text-[10px] sm:text-xs">XAU / Or</span>
              <span>{language === 'fr' ? "L'Actif Refuge Ultime" : 'The Ultimate Safe-Haven Asset'}</span>
            </div>
            <p className="text-[11px] sm:text-xs text-slate-300 leading-relaxed">
              {language === 'fr'
                ? "Ne verse pas de rendement mais protège contre la dévaluation monétaire et les crises. Ennemi juré du Dollar et des taux d'intérêt réels élevés."
                : 'Yields no interest but hedges against fiat currency debasement and geopolitical crises. Inversely correlated with the Dollar and high real yields.'}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
