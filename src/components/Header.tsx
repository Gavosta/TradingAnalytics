import React from 'react';
import {
  TrendingUp,
  BookOpen,
  Briefcase,
  Calendar,
  Newspaper,
  HardDrive,
  RefreshCw,
  LayoutDashboard,
  Landmark,
  Bell,
  Download,
  Lightbulb,
  GraduationCap,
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
  activeTab: 'chart' | 'news' | 'macro' | 'journal' | 'portfolio' | 'fiscal' | 'basics';
  onChangeTab: (tab: 'chart' | 'news' | 'macro' | 'journal' | 'portfolio' | 'fiscal' | 'basics') => void;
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
  onOpenNotifications?: () => void;
  notificationsEnabled?: boolean;
  unreadAlertCount?: number;
  activePriceAlertCount?: number;
  onOpenUpdateModal?: () => void;
  hasAppUpdate?: boolean;
  latestAppTag?: string | null;
  onOpenDailyMindset?: () => void;
  hasUnreadDailyMindset?: boolean;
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
  onOpenNotifications,
  notificationsEnabled = false,
  unreadAlertCount = 0,
  activePriceAlertCount = 0,
  onOpenUpdateModal,
  hasAppUpdate = false,
  latestAppTag = null,
  onOpenDailyMindset,
  hasUnreadDailyMindset = false,
}) => {
  const { language, setLanguage, t } = useLanguage();

  return (
    <>
      <header className="bg-slate-900/95 backdrop-blur-md border-b border-slate-800 text-slate-100 sticky top-0 z-30 pt-[env(safe-area-inset-top)]">
        {/* Top Bar */}
        <div className="px-2.5 sm:px-4 py-1.5 sm:py-2.5 flex items-center justify-between gap-1.5 sm:gap-3">
          {/* Brand logo & Asset Picker */}
          <div className="flex items-center gap-1.5 sm:gap-4 min-w-0 flex-1 md:flex-initial">
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <div className="p-1.5 sm:p-2 bg-cyan-600 rounded-lg text-slate-50 shrink-0">
                <TrendingUp className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.25]" />
              </div>
              <div className="hidden xs:block">
                <span className="font-bold text-xs sm:text-base tracking-tight text-slate-100">
                  <span className="sm:hidden">TA</span>
                  <span className="hidden sm:inline">TradingAnalytics</span>
                </span>
              </div>
            </div>

          </div>

          {/* Center & Right Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Option Langue / Language Selector (Desktop inline, Mobile compact toggle) */}
            <div className="hidden md:flex items-center bg-slate-950 border border-slate-800 px-2 py-1 rounded-lg text-xs font-medium text-slate-300 hover:border-slate-700 transition-colors min-h-[36px]">
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as Language)}
                className="bg-transparent text-slate-200 font-semibold focus:outline-none cursor-pointer text-xs pr-1"
                title="Changer la langue de l'application (Français / English)"
                aria-label={t('language', 'Langue')}
              >
                <option value="fr" className="bg-slate-900 text-slate-100">FR</option>
                <option value="en" className="bg-slate-900 text-slate-100">EN</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => setLanguage(language === 'fr' ? 'en' : 'fr')}
              className="md:hidden flex items-center justify-center bg-slate-950 border border-slate-800 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-slate-200 min-h-[36px] whitespace-nowrap shrink-0"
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
                className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-800 hover:border-slate-600 text-slate-100 text-xs font-semibold transition-colors min-h-[36px] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                title={
                  language === 'fr'
                    ? 'Actualiser immédiatement tous les cours, graphiques, devises, actus et calendrier macro'
                    : 'Refresh all live market quotes, charts, FX rates, news, and macro calendar'
                }
              >
                <RefreshCw className={`w-3.5 h-3.5 text-cyan-400 shrink-0 ${isRefreshingAll ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">
                  {isRefreshingAll
                    ? (language === 'fr' ? 'Actualisation...' : 'Refreshing...')
                    : (language === 'fr' ? 'Actualiser' : 'Refresh')}
                </span>
              </button>
            )}

            {/* Daily Wealth Mindset Lightbulb Button */}
            {onOpenDailyMindset && (
              <button
                type="button"
                onClick={onOpenDailyMindset}
                className={`relative flex items-center justify-center p-2 rounded-lg border text-xs font-medium transition-colors min-h-[36px] min-w-[36px] cursor-pointer ${
                  hasUnreadDailyMindset
                    ? 'border-amber-500/50 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
                    : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-amber-300 hover:border-slate-700'
                }`}
                title={
                  hasUnreadDailyMindset
                    ? language === 'fr'
                      ? 'Nouvelle Pensée de Riche du jour disponible !'
                      : 'New daily wealth mindset ready!'
                    : language === 'fr'
                    ? 'Pensée de Riche du jour'
                    : 'Daily wealth mindset'
                }
                aria-label={language === 'fr' ? 'Pensée de Riche du jour' : 'Daily wealth mindset'}
              >
                <Lightbulb
                  className={`w-4 h-4 shrink-0 ${
                    hasUnreadDailyMindset ? 'text-amber-300 fill-amber-400/25' : ''
                  }`}
                />
              </button>
            )}

            {/* Notifications Button (Android / Web Alerts) */}
            {onOpenNotifications && (
              <button
                type="button"
                onClick={onOpenNotifications}
                className={`relative flex items-center justify-center p-2 rounded-lg border text-xs font-medium transition-colors min-h-[36px] min-w-[36px] cursor-pointer ${
                  unreadAlertCount > 0
                    ? 'border-amber-500/60 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
                    : notificationsEnabled
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                    : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-100 hover:border-slate-700'
                }`}
                title={
                  unreadAlertCount > 0
                    ? language === 'fr'
                      ? `${unreadAlertCount} alerte(s) de prix déclenchée(s)`
                      : `${unreadAlertCount} triggered price alert(s)`
                    : language === 'fr'
                    ? 'Notifications Macro, Actualités & Alertes de prix'
                    : 'Macro, News & Price Alert Notifications'
                }
                aria-label={language === 'fr' ? 'Notifications' : 'Notifications'}
              >
                <Bell className="w-4 h-4 shrink-0" />
                {unreadAlertCount > 0 ? (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center leading-none shadow">
                    {unreadAlertCount > 9 ? '9+' : unreadAlertCount}
                  </span>
                ) : activePriceAlertCount > 0 ? (
                  <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-amber-400" />
                ) : null}
              </button>
            )}

            {/* GitHub Releases App Update Button */}
            {onOpenUpdateModal && (
              <button
                type="button"
                onClick={onOpenUpdateModal}
                className={`relative flex items-center justify-center gap-1.5 p-2 ${
                  hasAppUpdate ? 'sm:px-2.5' : ''
                } rounded-lg border text-xs font-medium transition-colors min-h-[36px] min-w-[36px] cursor-pointer whitespace-nowrap shrink-0 ${
                  hasAppUpdate
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                    : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-100 hover:border-slate-700'
                }`}
                title={
                  hasAppUpdate
                    ? language === 'fr'
                      ? `Mise à jour ${latestAppTag || ''} disponible sur GitHub`
                      : `Update ${latestAppTag || ''} available on GitHub`
                    : language === 'fr'
                    ? 'Mises à jour (Windows / Android / PWA)'
                    : 'Updates (Windows / Android / PWA)'
                }
                aria-label={language === 'fr' ? 'Mises à jour' : 'Updates'}
              >
                <Download className="w-4 h-4 shrink-0" />
                {hasAppUpdate && (
                  <span className="hidden sm:inline font-mono text-[11px]">
                    {latestAppTag || (language === 'fr' ? 'MÀJ' : 'Update')}
                  </span>
                )}
              </button>
            )}

            {/* In-App PWA Install Button (auto-hides when installed or inside native app) */}
            <PWAInstallButton />

            {/* Unified Google Drive Account & Live Sync Button */}
            {(onOpenDriveBackup || onOpenAuthModal) && (
              <button
                type="button"
                onClick={onOpenDriveBackup || onOpenAuthModal}
                className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors min-h-[36px] whitespace-nowrap shrink-0 cursor-pointer ${
                  driveConnected
                    ? driveStatus === 'error'
                      ? 'bg-rose-500/10 text-rose-300 border-rose-500/40 hover:bg-rose-500/20'
                      : 'bg-slate-950 text-slate-200 border-slate-800 hover:border-slate-700'
                    : 'bg-amber-500/10 text-amber-300 border-amber-500/40 hover:bg-amber-500/20'
                }`}
                title={
                  driveConnected
                    ? language === 'fr'
                      ? `Google Drive connecté${
                          driveLastBackupAt ? ` — synchro ${driveLastBackupAt.toLocaleTimeString('fr-FR')}` : ''
                        }`
                      : `Google Drive connected${
                          driveLastBackupAt ? ` — synced ${driveLastBackupAt.toLocaleTimeString('en-US')}` : ''
                        }`
                    : language === 'fr'
                    ? 'Reconnecter Google Drive'
                    : 'Reconnect Google Drive'
                }
              >
                {driveStatus === 'saving' || driveStatus === 'restoring' || syncStatus === 'syncing' ? (
                  <RefreshCw className="w-3.5 h-3.5 text-emerald-400 animate-spin shrink-0" />
                ) : (
                  <HardDrive
                    className={`w-3.5 h-3.5 shrink-0 ${
                      driveConnected
                        ? driveStatus === 'error'
                          ? 'text-rose-400'
                          : 'text-emerald-400'
                        : 'text-amber-400'
                    }`}
                  />
                )}
                <span className="hidden sm:inline max-w-[130px] truncate">
                  {driveStatus === 'saving'
                    ? language === 'fr'
                      ? 'Synchro...'
                      : 'Saving...'
                    : currentUser?.displayName ||
                      currentUser?.email?.split('@')[0] ||
                      'Google Drive'}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Compact Desktop Navigation Tabs */}
        <nav
          aria-label={language === 'fr' ? 'Navigation principale' : 'Primary navigation'}
          className="hidden md:flex px-4 bg-slate-900 border-t border-slate-800 items-center gap-1 overflow-x-auto no-scrollbar"
        >
          {[
            { id: 'chart' as const, icon: LayoutDashboard, label: language === 'fr' ? 'Marchés' : 'Markets' },
            { id: 'news' as const, icon: Newspaper, label: language === 'fr' ? 'Actualités' : 'News' },
            { id: 'macro' as const, icon: Calendar, label: language === 'fr' ? 'Calendrier Macro' : 'Macro Calendar' },
            { id: 'journal' as const, icon: BookOpen, label: language === 'fr' ? 'Journal' : 'Journal' },
            { id: 'portfolio' as const, icon: Briefcase, label: language === 'fr' ? 'Portefeuille' : 'Portfolio' },
            { id: 'fiscal' as const, icon: Landmark, label: language === 'fr' ? 'Optimisation Fiscale' : 'Tax Optimization' },
            { id: 'basics' as const, icon: GraduationCap, label: language === 'fr' ? 'Pour les Nuls' : 'Basics' },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeTab(tab.id)}
                className={`relative flex items-center gap-2 px-3.5 py-2.5 text-sm whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                  isActive
                    ? 'text-slate-100 font-semibold border-cyan-400'
                    : 'text-slate-400 font-medium border-transparent hover:text-slate-200 hover:border-slate-700'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-cyan-400' : 'text-slate-500'}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </header>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label={language === 'fr' ? 'Navigation principale mobile' : 'Mobile primary navigation'}
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-slate-900/95 backdrop-blur-lg border-t border-slate-800 px-1 pt-1 pb-[max(0.35rem,env(safe-area-inset-bottom))]"
      >
        <div className="grid grid-cols-7 gap-0.5 max-w-lg mx-auto">
          {[
            { id: 'chart' as const, icon: LayoutDashboard, label: language === 'fr' ? 'Marchés' : 'Markets' },
            { id: 'news' as const, icon: Newspaper, label: language === 'fr' ? 'Actus' : 'News' },
            { id: 'macro' as const, icon: Calendar, label: 'Macro' },
            { id: 'journal' as const, icon: BookOpen, label: 'Journal' },
            { id: 'portfolio' as const, icon: Briefcase, label: language === 'fr' ? 'Portef.' : 'Portf.' },
            { id: 'fiscal' as const, icon: Landmark, label: language === 'fr' ? 'Fiscal' : 'Tax' },
            { id: 'basics' as const, icon: GraduationCap, label: language === 'fr' ? 'Nuls' : 'Basics' },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeTab(tab.id)}
                className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-lg transition-colors min-h-[48px] ${
                  isActive
                    ? 'text-cyan-400 bg-cyan-500/12'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-cyan-400' : 'text-slate-400'}`} />
                <span className="text-[10px] font-semibold leading-none truncate max-w-full">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
};
