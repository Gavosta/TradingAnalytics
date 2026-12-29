import React from 'react';
import {
  TrendingUp,
  BookOpen,
  Briefcase,
  Calendar,
  Newspaper,
  Cloud,
  HardDrive,
  User,
  RefreshCw,
  LayoutDashboard,
  Landmark,
} from 'lucide-react';
import { Asset, Timeframe } from '../types';
import { FeedSourceType } from '../services/unifiedMarketData';

import { useLanguage, Language } from '../context/LanguageContext';
import { PWAInstallButton } from './PWAInstallButton';

interface HeaderProps {
  assets: Asset[];
  activeAsset: Asset;
  onSelectAsset: (asset: Asset) => void;
  onAddCustomAsset?: (newAsset: Asset) => void;
  timeframe: Timeframe;
  onChangeTimeframe: (tf: Timeframe) => void;
  isSimulating: boolean;
  onToggleSimulation: () => void;
  simSpeed: number;
  onChangeSimSpeed: (speed: number) => void;
  feedSource?: FeedSourceType;
  onChangeFeedSource?: (source: FeedSourceType) => void;
  onOpenAuthModal?: () => void;
  onSyncUserData?: () => Promise<any> | void;
  currentUser?: any;
  lastSyncedAt?: Date | null;
  syncStatus?: 'idle' | 'syncing' | 'synced' | 'local' | 'error';
  activeTab: 'chart' | 'news' | 'macro' | 'journal' | 'portfolio' | 'fiscal';
  onChangeTab: (tab: 'chart' | 'news' | 'macro' | 'journal' | 'portfolio' | 'fiscal') => void;
  utcOffsetHours: number;
  onChangeUtcOffsetHours: (offset: number) => void;
  shortcutSymbols?: string[];
  onAddShortcutSymbol?: (symbol: string) => void;
  onRemoveShortcutSymbol?: (symbol: string) => void;
  onDeleteAsset?: (symbol: string) => void;
  onRefreshAll?: () => void;
  isRefreshingAll?: boolean;
  onOpenDriveBackup?: () => void;
  driveConnected?: boolean;
  driveStatus?: 'idle' | 'saving' | 'saved' | 'restoring' | 'error' | 'expired';
  driveLastBackupAt?: Date | null;
}

export const Header: React.FC<HeaderProps> = ({
  assets,
  activeAsset,
  onSelectAsset,
  onAddCustomAsset,
  timeframe,
  onChangeTimeframe,
  isSimulating,
  onToggleSimulation,
  simSpeed,
  onChangeSimSpeed,
  feedSource = 'tradingview',
  onChangeFeedSource,
  onOpenAuthModal,
  onSyncUserData,
  currentUser,
  lastSyncedAt,
  syncStatus = 'idle',
  activeTab,
  onChangeTab,
  utcOffsetHours,
  onChangeUtcOffsetHours,
  shortcutSymbols = [],
  onAddShortcutSymbol,
  onRemoveShortcutSymbol,
  onDeleteAsset,
  onRefreshAll,
  isRefreshingAll = false,
  onOpenDriveBackup,
  driveConnected = false,
  driveStatus = 'idle',
  driveLastBackupAt,
}) => {
  const { language, setLanguage, t } = useLanguage();

  return (
    <>
      <header className="bg-slate-950/90 backdrop-blur-md border-b border-slate-800/80 text-slate-100 sticky top-0 z-30 shadow-2xl">
        {/* Top Bar */}
        <div className="px-2.5 sm:px-4 py-1.5 sm:py-2.5 flex items-center justify-between gap-1.5 sm:gap-3">
          {/* Brand logo & Asset Picker */}
          <div className="flex items-center gap-1.5 sm:gap-4 min-w-0 flex-1 md:flex-initial">
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <div className="p-1.5 sm:p-2 bg-gradient-to-tr from-cyan-600 via-teal-500 to-emerald-400 rounded-xl text-slate-950 shadow-[0_0_20px_rgba(6,182,212,0.35)] shrink-0 font-bold">
                <TrendingUp className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.5]" />
              </div>
              <div className="hidden xs:block">
                <div className="flex items-center gap-1 sm:gap-1.5">
                  <span className="font-black text-xs sm:text-base tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-cyan-300 via-teal-200 to-emerald-400">
                    <span className="sm:hidden">TA</span>
                    <span className="hidden sm:inline">TradingAnalytics</span>
                  </span>
                  <span className="text-[9px] sm:text-[10px] font-mono font-bold bg-gradient-to-r from-cyan-500/20 to-emerald-500/20 text-cyan-300 border border-cyan-500/40 px-1.5 sm:px-2 py-0.5 rounded-full uppercase tracking-widest shadow-sm">
                    PRO
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 hidden md:block font-medium">
                  Copilote de Décision & Analyse Technique Temps Réel
                </p>
              </div>
            </div>

          </div>

          {/* Center & Right Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Option Langue / Language Selector (Desktop inline, Mobile compact toggle) */}
            <div className="hidden md:flex items-center gap-1 bg-slate-950 border border-indigo-500/40 px-2 py-1 rounded-lg text-xs font-semibold text-indigo-300 shadow-sm hover:border-indigo-400 transition-colors">
              <span className="text-slate-300 text-[11px] font-semibold">{t('language', 'Langue')}:</span>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as Language)}
                className="bg-slate-900 border border-slate-700 text-indigo-200 font-bold rounded px-1.5 py-0.5 focus:outline-none focus:border-indigo-400 cursor-pointer text-xs"
                title="Changer la langue de l'application (Français / English)"
              >
                <option value="fr">FR 🇫🇷</option>
                <option value="en">EN 🇬🇧</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => setLanguage(language === 'fr' ? 'en' : 'fr')}
              className="md:hidden flex items-center justify-center gap-1 bg-slate-900 border border-indigo-500/40 px-2 py-1.5 rounded-lg text-[11px] font-bold text-indigo-200 min-h-[36px]"
              title={language === 'fr' ? 'Switch to English' : 'Passer en Français'}
            >
              <span>{language === 'fr' ? 'FR' : 'EN'}</span>
            </button>

            {/* Global Live Data Refresh Button */}
            {onRefreshAll && (
              <button
                type="button"
                onClick={onRefreshAll}
                disabled={isRefreshingAll}
                className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 text-xs font-bold transition-all shadow-sm min-h-[36px] disabled:opacity-60"
                title={
                  language === 'fr'
                    ? 'Actualiser immédiatement tous les cours, graphiques, devises, actus et calendrier macro'
                    : 'Refresh all live market quotes, charts, FX rates, news, and macro calendar'
                }
              >
                <RefreshCw className={`w-3.5 h-3.5 text-cyan-300 shrink-0 ${isRefreshingAll ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">
                  {isRefreshingAll
                    ? (language === 'fr' ? 'Actualisation...' : 'Refreshing...')
                    : (language === 'fr' ? 'Actualiser' : 'Refresh')}
                </span>
              </button>
            )}

            {/* In-App PWA Install Button (auto-hides when installed or inside native app) */}
            <PWAInstallButton />

            {/* Google Drive Save / Auto-Backup Button */}
            {onOpenDriveBackup && (
              <button
                type="button"
                onClick={onOpenDriveBackup}
                className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border text-xs font-bold transition-all shadow-sm min-h-[36px] ${
                  driveConnected
                    ? driveStatus === 'error'
                      ? 'bg-rose-500/15 text-rose-200 border-rose-500/40 hover:bg-rose-500/25'
                      : 'bg-emerald-500/15 text-emerald-200 border-emerald-500/40 hover:bg-emerald-500/25'
                    : driveStatus === 'expired'
                    ? 'bg-amber-500/15 text-amber-200 border-amber-500/40 hover:bg-amber-500/25'
                    : 'bg-slate-900 text-slate-200 border-slate-700 hover:border-emerald-500/50 hover:text-emerald-200'
                }`}
                title={
                  driveConnected
                    ? language === 'fr'
                      ? `Sauvegarde Google Drive active${
                          driveLastBackupAt ? ` (${driveLastBackupAt.toLocaleTimeString('fr-FR')})` : ''
                        }`
                      : `Google Drive backup active${
                          driveLastBackupAt ? ` (${driveLastBackupAt.toLocaleTimeString('en-US')})` : ''
                        }`
                    : language === 'fr'
                    ? 'Sauvegarder sur Google Drive (sauvegarde automatique et manuelle)'
                    : 'Back up to Google Drive (auto & manual backup)'
                }
              >
                {driveStatus === 'saving' || driveStatus === 'restoring' ? (
                  <RefreshCw className="w-3.5 h-3.5 text-emerald-300 animate-spin shrink-0" />
                ) : (
                  <div className="relative shrink-0 flex items-center">
                    <HardDrive
                      className={`w-3.5 h-3.5 ${
                        driveConnected
                          ? driveStatus === 'error'
                            ? 'text-rose-400'
                            : 'text-emerald-400'
                          : driveStatus === 'expired'
                          ? 'text-amber-400'
                          : 'text-slate-300'
                      }`}
                    />
                    {driveConnected && driveStatus !== 'error' && (
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 absolute -top-0.5 -right-0.5" />
                    )}
                  </div>
                )}
                <span className="hidden sm:inline">
                  {driveStatus === 'saving'
                    ? language === 'fr'
                      ? 'Sauvegarde...'
                      : 'Saving...'
                    : language === 'fr'
                    ? 'Sauvegarder'
                    : 'Backup'}
                </span>
              </button>
            )}

            {/* User Account / Auto-Synced Firebase Firestore Button */}
            {onOpenAuthModal && (
              <button
                onClick={onOpenAuthModal}
                className={`flex items-center gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg border text-xs font-bold transition-all shadow-md min-h-[36px] ${
                  currentUser
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/25'
                    : 'bg-gradient-to-r from-cyan-600 to-teal-600 text-white border-cyan-400/50 hover:from-cyan-500 hover:to-teal-500'
                }`}
                title={
                  currentUser
                    ? language === 'fr'
                      ? `Synchronisation automatique active${lastSyncedAt ? ` (${lastSyncedAt.toLocaleTimeString('fr-FR')})` : ''}`
                      : `Auto-sync active${lastSyncedAt ? ` (${lastSyncedAt.toLocaleTimeString('en-US')})` : ''}`
                    : language === 'fr'
                    ? 'Créer un compte ou se connecter pour tout sauvegarder en base de données'
                    : 'Create an account or sign in to persist your data to the cloud'
                }
              >
                {currentUser ? (
                  <>
                    {syncStatus === 'syncing' ? (
                      <RefreshCw className="w-3.5 h-3.5 text-cyan-400 animate-spin shrink-0" />
                    ) : (
                      <>
                        <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                        <Cloud className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      </>
                    )}
                    <span className="hidden sm:inline max-w-[100px] truncate">
                      {currentUser.displayName || currentUser.email?.split('@')[0] || t('cloud_account', 'Compte')}
                    </span>
                  </>
                ) : (
                  <>
                    <User className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden sm:inline">{t('account_cloud', 'Compte & Sync Cloud')}</span>
                    <span className="sm:hidden">{language === 'fr' ? 'Compte' : 'Sign In'}</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Desktop Navigation Sub-Tabs */}
        <div className="hidden md:flex px-4 py-2 bg-slate-950/95 backdrop-blur-md border-t border-slate-800/90 items-center justify-between text-sm overflow-x-auto gap-2.5 no-scrollbar">
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              onClick={() => onChangeTab('chart')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl transition-all font-bold text-sm whitespace-nowrap shrink-0 ${
                activeTab === 'chart'
                  ? 'bg-gradient-to-r from-emerald-500/25 to-teal-500/25 text-emerald-200 border border-emerald-500/50 shadow-[0_0_20px_rgba(16,185,129,0.3)] ring-1 ring-emerald-400/30'
                  : 'text-slate-300 hover:text-white hover:bg-slate-900/90 border border-slate-800/60'
              }`}
            >
              <div className={`p-1.5 rounded-lg ${activeTab === 'chart' ? 'bg-emerald-500/30 text-emerald-300' : 'bg-slate-900 text-slate-400'}`}>
                <LayoutDashboard className="w-4 h-4 text-emerald-400 shrink-0" />
              </div>
              <div className="text-left">
                <span className="block tracking-wide leading-tight">{t('chart_tab', 'Tableau de Bord & Marchés')}</span>
                <span className="text-[10px] font-normal text-slate-400 block">{language === 'fr' ? 'Graphiques & Cotations' : 'Charts & Live Quotes'}</span>
              </div>
            </button>

            <button
              onClick={() => onChangeTab('news')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl transition-all font-bold text-sm whitespace-nowrap shrink-0 ${
                activeTab === 'news'
                  ? 'bg-gradient-to-r from-cyan-500/25 to-blue-500/25 text-cyan-200 border border-cyan-500/50 shadow-[0_0_20px_rgba(6,182,212,0.3)] ring-1 ring-cyan-400/30'
                  : 'text-slate-300 hover:text-white hover:bg-slate-900/90 border border-slate-800/60'
              }`}
            >
              <div className={`p-1.5 rounded-lg ${activeTab === 'news' ? 'bg-cyan-500/30 text-cyan-300' : 'bg-slate-900 text-slate-400'}`}>
                <Newspaper className="w-4 h-4 text-cyan-400 shrink-0" />
              </div>
              <div className="text-left">
                <div className="flex items-center gap-1.5 leading-tight">
                  <span className="tracking-wide">{t('news_tab', 'Actualités en Direct')}</span>
                  <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse shadow-[0_0_10px_rgba(6,182,212,0.8)]" />
                </div>
                <span className="text-[10px] font-normal text-slate-400 block">{language === 'fr' ? 'Google, Yahoo, MSN, FF' : 'Google, Yahoo, MSN, FF'}</span>
              </div>
            </button>

            <button
              onClick={() => onChangeTab('macro')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl transition-all font-bold text-sm whitespace-nowrap shrink-0 ${
                activeTab === 'macro'
                  ? 'bg-gradient-to-r from-indigo-500/25 to-cyan-500/25 text-cyan-200 border border-cyan-500/50 shadow-[0_0_20px_rgba(6,182,212,0.3)] ring-1 ring-indigo-400/30'
                  : 'text-slate-300 hover:text-white hover:bg-slate-900/90 border border-slate-800/60'
              }`}
            >
              <div className={`p-1.5 rounded-lg ${activeTab === 'macro' ? 'bg-indigo-500/30 text-indigo-300' : 'bg-slate-900 text-slate-400'}`}>
                <Calendar className="w-4 h-4 text-indigo-400 shrink-0" />
              </div>
              <div className="text-left">
                <div className="flex items-center gap-1.5 leading-tight">
                  <span className="tracking-wide">{t('macro_tab', 'Macro & Calendrier')}</span>
                  <span className="text-[9px] font-mono px-1.5 py-0.5 bg-rose-500/25 text-rose-200 border border-rose-500/40 rounded font-extrabold shadow-sm">
                    100% FOREX FACTORY
                  </span>
                </div>
                <span className="text-[10px] font-normal text-slate-400 block">{language === 'fr' ? 'High, Med, Low non groupés' : 'High, Med, Low unbundled'}</span>
              </div>
            </button>

            <button
              onClick={() => onChangeTab('journal')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl transition-all font-bold text-sm whitespace-nowrap shrink-0 ${
                activeTab === 'journal'
                  ? 'bg-gradient-to-r from-amber-500/25 to-emerald-500/25 text-amber-200 border border-amber-500/50 shadow-[0_0_20px_rgba(245,158,11,0.3)] ring-1 ring-amber-400/30'
                  : 'text-slate-300 hover:text-white hover:bg-slate-900/90 border border-slate-800/60'
              }`}
            >
              <div className={`p-1.5 rounded-lg ${activeTab === 'journal' ? 'bg-amber-500/30 text-amber-300' : 'bg-slate-900 text-slate-400'}`}>
                <BookOpen className="w-4 h-4 text-amber-400 shrink-0" />
              </div>
              <div className="text-left">
                <span className="block tracking-wide leading-tight">{t('journal_tab', 'Journal de Trading')}</span>
                <span className="text-[10px] font-normal text-slate-400 block">{language === 'fr' ? 'Historique, P&L & Graphiques' : 'History, P&L & Charts'}</span>
              </div>
            </button>

            <button
              onClick={() => onChangeTab('portfolio')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl transition-all font-bold text-sm whitespace-nowrap shrink-0 ${
                activeTab === 'portfolio'
                  ? 'bg-gradient-to-r from-teal-500/25 to-emerald-500/25 text-teal-200 border border-teal-500/50 shadow-[0_0_20px_rgba(20,184,166,0.3)] ring-1 ring-teal-400/30'
                  : 'text-slate-300 hover:text-white hover:bg-slate-900/90 border border-slate-800/60'
              }`}
            >
              <div className={`p-1.5 rounded-lg ${activeTab === 'portfolio' ? 'bg-teal-500/30 text-teal-300' : 'bg-slate-900 text-slate-400'}`}>
                <Briefcase className="w-4 h-4 text-teal-400 shrink-0" />
              </div>
              <div className="text-left">
                <span className="block tracking-wide leading-tight">{t('portfolio_tab', 'Portefeuille')}</span>
                <span className="text-[10px] font-normal text-slate-400 block">{language === 'fr' ? 'Multi-Devises & Dividendes' : 'Multi-Currency & Dividends'}</span>
              </div>
            </button>

            <button
              onClick={() => onChangeTab('fiscal')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl transition-all font-bold text-sm whitespace-nowrap shrink-0 ${
                activeTab === 'fiscal'
                  ? 'bg-gradient-to-r from-indigo-500/25 via-purple-500/25 to-emerald-500/25 text-indigo-200 border border-indigo-500/50 shadow-[0_0_20px_rgba(99,102,241,0.3)] ring-1 ring-indigo-400/30'
                  : 'text-slate-300 hover:text-white hover:bg-slate-900/90 border border-slate-800/60'
              }`}
            >
              <div className={`p-1.5 rounded-lg ${activeTab === 'fiscal' ? 'bg-indigo-500/30 text-indigo-300' : 'bg-slate-900 text-slate-400'}`}>
                <Landmark className="w-4 h-4 text-indigo-400 shrink-0" />
              </div>
              <div className="text-left">
                <div className="flex items-center gap-1.5 leading-tight">
                  <span className="tracking-wide">{t('fiscal_tab', 'Optimisation Fiscale')}</span>
                  <span className="text-[9px] font-mono px-1.5 py-0.5 bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 rounded font-extrabold shadow-sm">
                    1% PLAYBOOK
                  </span>
                </div>
                <span className="text-[10px] font-normal text-slate-400 block">{language === 'fr' ? 'Holdings, Dette & Défiscalisation' : 'Holdings, Debt & Deductions'}</span>
              </div>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label={language === 'fr' ? 'Navigation principale mobile' : 'Mobile primary navigation'}
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-slate-950/95 backdrop-blur-xl border-t border-slate-800/90 shadow-[0_-10px_30px_rgba(0,0,0,0.75)] px-1 pt-1 pb-[max(0.35rem,env(safe-area-inset-bottom))]"
      >
        <div className="grid grid-cols-6 gap-0.5 max-w-lg mx-auto">
          {[
            {
              id: 'chart' as const,
              icon: LayoutDashboard,
              label: language === 'fr' ? 'Marchés' : 'Markets',
              activeClasses: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/40',
              iconActive: 'text-emerald-400',
            },
            {
              id: 'news' as const,
              icon: Newspaper,
              label: language === 'fr' ? 'Actus' : 'News',
              activeClasses: 'text-cyan-300 bg-cyan-500/15 border-cyan-500/40',
              iconActive: 'text-cyan-400',
            },
            {
              id: 'macro' as const,
              icon: Calendar,
              label: 'Macro',
              activeClasses: 'text-indigo-300 bg-indigo-500/15 border-indigo-500/40',
              iconActive: 'text-indigo-400',
            },
            {
              id: 'journal' as const,
              icon: BookOpen,
              label: 'Journal',
              activeClasses: 'text-amber-300 bg-amber-500/15 border-amber-500/40',
              iconActive: 'text-amber-400',
            },
            {
              id: 'portfolio' as const,
              icon: Briefcase,
              label: language === 'fr' ? 'Portef.' : 'Portf.',
              activeClasses: 'text-teal-300 bg-teal-500/15 border-teal-500/40',
              iconActive: 'text-teal-400',
            },
            {
              id: 'fiscal' as const,
              icon: Landmark,
              label: language === 'fr' ? 'Fiscal' : 'Tax',
              activeClasses: 'text-purple-300 bg-purple-500/15 border-purple-500/40',
              iconActive: 'text-purple-400',
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeTab(tab.id)}
                className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-xl border transition-all min-h-[48px] ${
                  isActive
                    ? tab.activeClasses
                    : 'text-slate-400 border-transparent hover:text-slate-200 hover:bg-slate-900/70'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? tab.iconActive : 'text-slate-400'}`} />
                <span className="text-[10px] font-bold leading-none truncate max-w-full">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
};
