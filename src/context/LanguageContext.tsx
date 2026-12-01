import React, { createContext, useContext, useState, useEffect } from 'react';

export type Language = 'fr' | 'en';

export interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: string, fallback?: string) => string;
}

const STORAGE_KEY = 'trading_app_language';

export const TRANSLATIONS: Record<Language, Record<string, string>> = {
  fr: {
    // Header & Tabs
    chart_tab: 'Tableau de Bord & Fondamentaux',
    news_tab: 'Actualités & Flux Live',
    macro_tab: 'Macro & Calendrier',
    journal_tab: 'Journal de Trading',
    portfolio_tab: 'Portefeuille & Dividendes',
    fiscal_tab: 'Optimisation Fiscale des Riches',
    global_timezone: 'Fuseau Global :',
    update_sync: 'Mise à jour & Sync',
    account_cloud: 'Compte & Sync Cloud',
    cloud_account: 'Compte Cloud',
    ai_copilot: 'Assistant AI',
    lot_calc: 'Calculateur de Lot',
    api_keys: 'Clés API',
    search_asset: 'Rechercher un actif...',
    feed_source: 'Source de Données',
    simulated_mode: 'Mode Simulation',
    language: 'Langue',
    french: 'Français 🇫🇷',
    english: 'English 🇬🇧',
    sync_success: 'Compte synchronisé à 100% !',
    sync_error: 'Erreur de synchro',

    // Sessions Card
    sessions_title: 'Séances Boursières & Heures de Pointe',
    active_sessions: 'Séance(s) Active(s)',
    volatility_peak: 'Pic de Volatilité',
    sessions_subtitle: 'Suivi en temps réel des 4 grands marchés (Sydney, Tokyo, Londres, New York) et des fenêtres de liquidité maximale',
    current_time: 'Heure Actuelle',
    timezone_label: 'Fuseau Horaire',
    synthetic_view: 'Vue Globale Synthétique',
    four_sessions: 'les 4 Séances Boursières',
    peak_hours: 'Heures les Plus Fortes & Chevauchements',
    global_sessions_header: "Séances Boursières Mondiales (Heures d'Ouverture & Fermeture)",
    adapted_tz: 'Affichage adapté à votre fuseau :',
    in_progress: 'EN COURS',
    closed: 'FERMÉ',
    active_hours: 'Horaire Actif :',
    remaining: 'Reste',
    next_open: 'Prochaine ouverture',
    in_time: 'Dans',
    volatility: 'Volatilité :',
    peak_overlaps_header: 'Heures les Plus Fortes & Chevauchement de Séances (PICS DE VOLATILITÉ)',
    high_volume_zone: "Zones à très haut volume d'injection d'ordres",
    pro_tip: 'Conseil Pro :',
    strategic_tip: 'Astuce Stratégique : Gestion de la Liquidité & Horaires',
    strategic_desc: "Pour le trading d'impulsion sur l'Or (XAU/USD) et les indices US (Nasdaq, S&P 500), concentrez vos prises de position durant le Chevauchement Londres + New York (13:00 - 16:00 UTC). C'est à ce moment que les spreads sont les plus étroits et le slippage le plus faible.",
    optimized_for: 'Optimisé pour Day Trading & Scalping',
    upcoming: 'À VENIR',

    // Decision Engine Card
    decision_title: 'Moteur de Décision & Analyse Algorithmique',
    confluence_score: 'Score de Confluence',
    signals_tab: 'Checklist & Signaux',
    sessions_tab: 'Séances & Volatilité',
    geopolitics_tab: 'Géopolitique & Pétrole',
    sentiment_tab: 'Sentiment de Marché',
    macro_tab_btn: 'Calendrier FOMC & Macro',
    contrarian_tab: 'Réactions Contrariennes',
    buy: 'ACHETER',
    sell: 'VENDRE',
    neutral: 'NEUTRE',
    strong_buy: 'ACHAT FORT',
    strong_sell: 'VENTE FORTE',
    confidence: 'Confiance',
    technical_score: 'Score Technique',
    geopolitical_score: 'Score Géopolitique',
    sentiment_score: 'Score Sentiment',
    macro_score: 'Score Macro',

    // Trading Journal
    journal_title: 'Journal de Trading & Analyse de Performance',
    add_trade: 'Ajouter un Trade',
    export_csv: 'Exporter CSV',
    export_portfolio_csv: 'Exporter Portefeuille (.CSV)',
    export_journal_csv: 'Exporter Journal (.CSV)',
    download_journal_csv: 'Télécharger Journal CSV',
    statistics_summary: 'Résumé des Statistiques',
    win_loss_ratio: 'Ratio Victoires/Défaites',
    total_profit_loss: 'Profit / Perte Total',
    avg_trade_return: 'Rendement Moyen par Trade',
    equity_curve: 'Courbe de Capital (Equity Curve)',
    equity_curve_subtitle: 'Progression chronologique du profit/perte cumulé basée sur vos trades clôturés.',
    export_success: 'Fichier CSV généré et téléchargé avec succès !',
    total_pips: 'Pips Totaux',
    win_rate: 'Taux de Réussite',
    total_pnl: 'P&L Total',
    total_trades: 'Trades Totaux',
    date: 'Date',
    asset: 'Actif',
    type: 'Type',
    lot_size: 'Taille de Lot',
    entry_price: "Prix d'Entrée",
    exit_price: 'Prix de Sortie',
    pips: 'Pips',
    pnl: 'Gain / Perte',
    status: 'Statut',
    actions: 'Actions',
    no_trades: 'Aucun trade enregistré pour le moment',
    win: 'GAGNÉ',
    loss: 'PERDU',
    breakeven: 'NUL',
    open: 'EN COURS',

    // Stock Portfolio
    portfolio_title: "Portefeuille d'Actions & Suivi des Dividendes",
    add_stock: 'Ajouter un Titre',
    total_value: 'Valeur Totale du Portefeuille',
    annual_dividends: 'Dividendes Annuels Estimés',
    yield: 'Rendement Moyen',
    shares: 'Actions',
    avg_cost: 'PRU Moyen',
    current_price: 'Prix Actuel',
    sector: 'Secteur',
    dividend_payout: 'Versement Dividendes',

    // Economic Calendar & News
    news_title: "Flux d'Actualités Financières & Filtres Live",
    calendar_title: 'Calendrier Économique & Annonces Macro',
    forecast: 'Prévision',
    actual: 'Actuel',
    previous: 'Précédent',
    impact: 'Impact',
    high_impact: 'Élevé',
    medium_impact: 'Moyen',
    low_impact: 'Faible',
  },
  en: {
    // Header & Tabs
    chart_tab: 'Dashboard & Fundamentals',
    news_tab: 'News & Live Feed',
    macro_tab: 'Macro & Calendar',
    journal_tab: 'Trading Journal',
    portfolio_tab: 'Portfolio & Dividends',
    fiscal_tab: 'Tax Strategies of the Wealthy',
    global_timezone: 'Global Timezone:',
    update_sync: 'Update & Sync',
    account_cloud: 'Account & Cloud Sync',
    cloud_account: 'Cloud Account',
    ai_copilot: 'AI Copilot',
    lot_calc: 'Lot Calculator',
    api_keys: 'API Keys',
    search_asset: 'Search asset...',
    feed_source: 'Data Feed Source',
    simulated_mode: 'Simulation Mode',
    language: 'Language',
    french: 'Français 🇫🇷',
    english: 'English 🇬🇧',
    sync_success: 'Account 100% Synced!',
    sync_error: 'Sync Error',

    // Sessions Card
    sessions_title: 'Stock Market Sessions & Peak Hours',
    active_sessions: 'Active Session(s)',
    volatility_peak: 'Volatility Peak',
    sessions_subtitle: 'Real-time tracking of the 4 major global markets (Sydney, Tokyo, London, New York) and maximum liquidity windows',
    current_time: 'Current Time',
    timezone_label: 'Timezone',
    synthetic_view: 'Global Synthetic View',
    four_sessions: 'the 4 Market Sessions',
    peak_hours: 'Peak Hours & Overlaps',
    global_sessions_header: 'Global Market Sessions (Opening & Closing Hours)',
    adapted_tz: 'Display adjusted to your timezone:',
    in_progress: 'IN PROGRESS',
    closed: 'CLOSED',
    active_hours: 'Active Hours:',
    remaining: 'Remaining',
    next_open: 'Next opening',
    in_time: 'In',
    volatility: 'Volatility:',
    peak_overlaps_header: 'Peak Hours & Session Overlaps (VOLATILITY PEAKS)',
    high_volume_zone: 'High order volume injection zones',
    pro_tip: 'Pro Tip:',
    strategic_tip: 'Strategic Tip: Liquidity & Schedule Management',
    strategic_desc: 'For momentum trading on Gold (XAU/USD) and US indices (Nasdaq, S&P 500), focus your trades during the London + New York Overlap (13:00 - 16:00 UTC). Spreads are tightest and slippage is lowest during this window.',
    optimized_for: 'Optimized for Day Trading & Scalping',
    upcoming: 'UPCOMING',

    // Decision Engine Card
    decision_title: 'Decision Engine & Algorithmic Analysis',
    confluence_score: 'Confluence Score',
    signals_tab: 'Checklist & Signals',
    sessions_tab: 'Sessions & Volatility',
    geopolitics_tab: 'Geopolitics & Oil',
    sentiment_tab: 'Market Sentiment',
    macro_tab_btn: 'FOMC & Macro Calendar',
    contrarian_tab: 'Contrarian Reactions',
    buy: 'BUY',
    sell: 'SELL',
    neutral: 'NEUTRAL',
    strong_buy: 'STRONG BUY',
    strong_sell: 'STRONG SELL',
    confidence: 'Confidence',
    technical_score: 'Technical Score',
    geopolitical_score: 'Geopolitical Score',
    sentiment_score: 'Sentiment Score',
    macro_score: 'Macro Score',

    // Trading Journal
    journal_title: 'Trading Journal & Performance Analysis',
    add_trade: 'Add Trade',
    export_csv: 'Export CSV',
    export_portfolio_csv: 'Export Portfolio (.CSV)',
    export_journal_csv: 'Export Journal (.CSV)',
    download_journal_csv: 'Download Journal CSV',
    statistics_summary: 'Statistics Summary',
    win_loss_ratio: 'Win/Loss Ratio',
    total_profit_loss: 'Total Profit/Loss',
    avg_trade_return: 'Average Trade Return',
    equity_curve: 'Equity Curve',
    equity_curve_subtitle: 'Chronological progression of cumulative profit/loss based on closed journal entries.',
    export_success: 'CSV file generated and downloaded successfully!',
    total_pips: 'Total Pips',
    win_rate: 'Win Rate',
    total_pnl: 'Total P&L',
    total_trades: 'Total Trades',
    date: 'Date',
    asset: 'Asset',
    type: 'Type',
    lot_size: 'Lot Size',
    entry_price: 'Entry Price',
    exit_price: 'Exit Price',
    pips: 'Pips',
    pnl: 'P&L',
    status: 'Status',
    actions: 'Actions',
    no_trades: 'No trades recorded yet',
    win: 'WIN',
    loss: 'LOSS',
    breakeven: 'BREAKEVEN',
    open: 'OPEN',

    // Stock Portfolio
    portfolio_title: 'Stock Portfolio & Dividend Tracking',
    add_stock: 'Add Stock',
    total_value: 'Total Portfolio Value',
    annual_dividends: 'Estimated Annual Dividends',
    yield: 'Average Yield',
    shares: 'Shares',
    avg_cost: 'Avg Cost Basis',
    current_price: 'Current Price',
    sector: 'Sector',
    dividend_payout: 'Dividend Payout',

    // Economic Calendar & News
    news_title: 'Financial News Feed & Live Filters',
    calendar_title: 'Economic Calendar & Macro Events',
    forecast: 'Forecast',
    actual: 'Actual',
    previous: 'Previous',
    impact: 'Impact',
    high_impact: 'High',
    medium_impact: 'Medium',
    low_impact: 'Low',
  },
};

const LanguageContext = createContext<LanguageContextType>({
  language: 'fr',
  setLanguage: () => {},
  t: (key: string, fallback?: string) => fallback || key,
});

export const LanguageProvider: React.FC<{
  children: React.ReactNode;
  initialLanguage?: Language;
  onLanguageChange?: (lang: Language) => void;
}> = ({ children, initialLanguage, onLanguageChange }) => {
  const [language, setLanguageState] = useState<Language>(() => {
    if (initialLanguage) return initialLanguage;
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'fr' || saved === 'en') return saved;
    return 'fr';
  });

  useEffect(() => {
    if (initialLanguage && (initialLanguage === 'fr' || initialLanguage === 'en')) {
      setLanguageState(initialLanguage);
    }
  }, [initialLanguage]);

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    localStorage.setItem(STORAGE_KEY, lang);
    if (onLanguageChange) {
      onLanguageChange(lang);
    }
  };

  const t = (key: string, fallback?: string): string => {
    const dict = TRANSLATIONS[language] || TRANSLATIONS.fr;
    if (dict[key]) return dict[key];
    return fallback || key;
  };

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = () => useContext(LanguageContext);
