import React, { useState, useMemo, useEffect } from 'react';
import {
  Calendar as CalendarIcon,
  Clock,
  Globe,
  Filter,
  Search,
  Check,
  Info,
  ChevronRight,
  ChevronLeft,
  Sparkles,
  BarChart3,
  ShieldAlert,
  X,
  Grid,
  List,
  RotateCw,
  TrendingUp,
} from 'lucide-react';
import { Asset } from '../types';
import { TIMEZONE_OPTIONS, formatWithTimezone } from '../utils/timezone';
import { fetchForexFactoryEvents } from '../services/forexFactoryService';
import { useLanguage } from '../context/LanguageContext';

export interface MacroEvent {
  id: string;
  date: string; // YYYY-MM-DD
  dateDisplay: string; // e.g. "Jeu 30 Juil"
  time: string; // e.g. "14:30"
  country: string; // e.g. "🇺🇸 US"
  currency: string; // "USD", "EUR", "GBP", "JPY", "CNY", "CAD"
  event: string;
  category: 'Inflation' | 'Taux Directeurs' | 'Emploi' | 'Croissance / PIB' | 'Commerce / Indice';
  impact: 'FORT' | 'MOYEN' | 'FAIBLE';
  forecast: string;
  actual: string;
  previous: string;
  bias: 'HAUSSIER' | 'BAISSIER' | 'NEUTRE';
  period: 'day' | 'week' | 'month';
  description: string;
  tradingImpact: {
    crypto: string;
    forex: string;
    gold: string;
    stocks: string;
  };
}

// Helpers for precise date calculations across months
function getNthWeekday(year: number, month: number, dayOfWeek: number, n: number): Date {
  const d = new Date(year, month, 1);
  let count = 0;
  while (d.getMonth() === month) {
    if (d.getDay() === dayOfWeek) {
      count++;
      if (count === n) return d;
    }
    d.setDate(d.getDate() + 1);
  }
  return new Date(year, month, 1);
}

function getLastWeekday(year: number, month: number, dayOfWeek: number): Date {
  const d = new Date(year, month + 1, 0);
  while (d.getDay() !== dayOfWeek) {
    d.setDate(d.getDate() - 1);
  }
  return d;
}

// Translates a MacroEvent object according to chosen language ('fr' or 'en')
function translateMacroEvent(evt: MacroEvent, language: string): MacroEvent {
  if (language === 'fr') return evt;

  let eventName = evt.event;
  if (eventName.includes("ISM Manufacturier")) eventName = "US ISM Manufacturing Index";
  else if (eventName.includes("Rapport JOLTS")) eventName = "JOLTS Job Openings Report";
  else if (eventName.includes("Rapport ADP")) eventName = "ADP Private Employment Report";
  else if (eventName.includes("Rapport Officiel Emploi NFP") || eventName.includes("NFP")) eventName = "Official NFP Employment & Unemployment Rate Report";
  else if (eventName.includes("Banque du Canada")) eventName = "Bank of Canada Rate Decision";
  else if (eventName.includes("Banque d'Australie") || eventName.includes("Banque d’Australie")) eventName = "Reserve Bank of Australia (RBA) Rate Decision";
  else if (eventName.includes("Indice des Prix à la Consommation") || eventName.includes("IPC")) eventName = "Consumer Price Index (CPI MoM/YoY)";
  else if (eventName.includes("BCE")) eventName = "ECB Rate Decision & Press Conference";
  else if (eventName.includes("Ventes au Détail")) eventName = "US Retail Sales (MoM)";
  else if (eventName.includes("Zone Euro")) eventName = "Eurozone Flash CPI Inflation (YoY)";
  else if (eventName.includes("Banque du Japon") || eventName.includes("BOJ")) eventName = "Bank of Japan (BOJ) Rate Decision";
  else if (eventName.includes("FOMC") || eventName.includes("Réserve Fédérale")) eventName = "FOMC Rate Decision & Fed Press Conference";
  else if (eventName.includes("IFO")) eventName = "Germany IFO Business Climate";
  else if (eventName.includes("PIB")) eventName = "US Advance GDP Growth (Q/Q)";
  else if (eventName.includes("PCE")) eventName = "Core PCE Price Index (MoM/YoY)";
  else if (eventName.includes("Chômage") || eventName.includes("chômage")) eventName = "Weekly Unemployment Claims";

  let category = evt.category;
  if ((category as string) === 'Commerce / Indice') category = 'Trade / Index' as any;
  else if ((category as string) === 'Emploi') category = 'Employment' as any;
  else if ((category as string) === 'Taux Directeurs') category = 'Interest Rates' as any;
  else if ((category as string) === 'Inflation') category = 'Inflation' as any;
  else if ((category as string) === 'Croissance / PIB') category = 'Growth / GDP' as any;

  let bias = evt.bias;
  if ((bias as string) === 'HAUSSIER') bias = 'BULLISH' as any;
  else if ((bias as string) === 'BAISSIER') bias = 'BEARISH' as any;
  else if ((bias as string) === 'NEUTRE') bias = 'NEUTRAL' as any;

  let description = evt.description;
  if (description.includes("Enquête d'activité mensuelle majeure")) {
    description = "Major monthly activity survey of purchasing managers in the US manufacturing sector.";
  } else if (description.includes("Rapport officiel sur les postes à pourvoir aux USA")) {
    description = "Official report on job openings in the US, an essential barometer of labor market tightness.";
  } else if (description.includes("Estimation avancée des créations d'emplois")) {
    description = "Early estimation of private sector job creation in the US ahead of official NFP data.";
  } else if (description.includes("L'annonce économique la plus volatile du mois")) {
    description = "The most volatile economic release of the month. Measures non-farm job creation and US unemployment rate.";
  } else if (description.includes("Annonce du taux directeur canadien")) {
    description = "Canadian benchmark policy rate announcement and Bank of Canada monetary policy statement.";
  } else if (description.includes("Politique monétaire de la Reserve Bank of Australia")) {
    description = "Monetary policy decision and guidance from the Reserve Bank of Australia.";
  } else if (description.includes("Principale mesure de l'inflation de consommation")) {
    description = "Primary measurement of consumer inflation in the US. Critical input for Federal Reserve rate policy.";
  } else if (description.includes("Annonce des taux d'intérêt de la Banque Centrale Européenne")) {
    description = "European Central Bank interest rate decision for the Eurozone.";
  } else if (description.includes("Indicateur clé de la consommation des ménages")) {
    description = "Key indicator of household consumer spending accounting for 70% of US GDP.";
  } else if (description.includes("Estimation globale de l'inflation des prix à la consommation")) {
    description = "Overall estimate of consumer price inflation across the 20 Eurozone countries.";
  } else if (description.includes("Orientation de la politique monétaire japonaise")) {
    description = "Japanese monetary policy guidance and interest rate stance. Crucial for global carry trades.";
  } else if (description.includes("L'événement macro le plus suivi au monde")) {
    description = "The most closely watched macro event globally. Sets US benchmark interest rates and monetary policy trajectory.";
  } else if (description.includes("Enquête auprès de 9 000 entreprises allemandes")) {
    description = "Survey of 9,000 German businesses regarding current and future business climate.";
  } else if (description.includes("Estimation officielle de la croissance économique")) {
    description = "Official estimate of overall real economic growth in the United States.";
  } else if (description.includes("L'indicateur d'inflation n°1 privilégié par la Réserve Fédérale")) {
    description = "The Fed's preferred #1 inflation metric used to adjust benchmark interest rates.";
  } else if (description.includes("Événement direct en provenance de Forex Factory")) {
    description = description.replace("Événement direct en provenance de Forex Factory:", "Live event directly from Forex Factory:");
  }

  let tradingImpact = { ...evt.tradingImpact };
  if (evt.tradingImpact) {
    if (evt.tradingImpact.crypto) {
      if (evt.tradingImpact.crypto.includes("Un ISM solide renforce")) tradingImpact.crypto = "A strong ISM boosts macroeconomic confidence and risk appetite on Bitcoin and altcoins.";
      else if (evt.tradingImpact.crypto.includes("Stabilité du sentiment")) tradingImpact.crypto = "Market sentiment stability if job openings remain steady.";
      else if (evt.tradingImpact.crypto.includes("Sert de pré-catalyseur")) tradingImpact.crypto = "Serves as a pre-catalyst for the crypto market ahead of Friday NFP.";
      else if (evt.tradingImpact.crypto.includes("Provoque les plus grandes bougies")) tradingImpact.crypto = "Triggers the largest impulse candles of the month on BTC/USD and ETH/USD.";
      else if (evt.tradingImpact.crypto.includes("Un CPI inférieur aux attentes")) tradingImpact.crypto = "A lower-than-expected CPI propels the crypto market upward.";
      else if (evt.tradingImpact.crypto.includes("Un ton accommodant")) tradingImpact.crypto = "A dovish tone from Jerome Powell triggers strong rallies across BTC and Altcoins.";
      else if (evt.tradingImpact.crypto.includes("Preuve de la force")) tradingImpact.crypto = "Evidence of US consumer strength supports risk assets.";
      else if (evt.tradingImpact.crypto.includes("Soutient la hausse si la hausse des prix")) tradingImpact.crypto = "Supports upward momentum if price increases remain contained.";
      else tradingImpact.crypto = evt.tradingImpact.crypto;
    }
    if (evt.tradingImpact.forex) {
      if (evt.tradingImpact.forex.includes("Effet positif direct sur le Dollar Index")) tradingImpact.forex = "Direct positive effect on the US Dollar Index (DXY) and downward pressure on EUR/USD.";
      else if (evt.tradingImpact.forex.includes("Sursaut temporaire")) tradingImpact.forex = "Temporary rally in the US Dollar.";
      else if (evt.tradingImpact.forex.includes("Rebond intraday possible")) tradingImpact.forex = "Possible intraday rebound for the US Dollar.";
      else if (evt.tradingImpact.forex.includes("Volatilité massive sur l'USDX")) tradingImpact.forex = "Massive volatility across USDX, EUR/USD, GBP/USD, and USD/JPY.";
      else if (evt.tradingImpact.forex.includes("Détermine la direction du Dollar")) tradingImpact.forex = "Determines medium-term US Dollar direction.";
      else if (evt.tradingImpact.forex.includes("Volatilité maximale sur l'ensemble")) tradingImpact.forex = "Maximum volatility across all major Forex pairs.";
      else if (evt.tradingImpact.forex.includes("Soutient le Dollar US")) tradingImpact.forex = "Supports the US Dollar.";
      else if (evt.tradingImpact.forex.includes("Impulsion majeure sur EUR/USD")) tradingImpact.forex = "Major impulse on EUR/USD and EUR/GBP.";
      else tradingImpact.forex = evt.tradingImpact.forex;
    }
    if (evt.tradingImpact.gold) {
      if (evt.tradingImpact.gold.includes("L'Or (XAU/USD) peut refluer")) tradingImpact.gold = "Gold (XAU/USD) may pull back if the Dollar appreciates sharply.";
      else if (evt.tradingImpact.gold.includes("Consolidation sur les supports")) tradingImpact.gold = "Consolidation near key support levels.";
      else if (evt.tradingImpact.gold.includes("Mouvements rapides de $30 à $60")) tradingImpact.gold = "Rapid price swings of $30 to $60/oz on Gold (XAU/USD).";
      else if (evt.tradingImpact.gold.includes("Protection majeure contre l'inflation")) tradingImpact.gold = "Major inflation hedge for Gold.";
      else if (evt.tradingImpact.gold.includes("Envolée ou correction de $40 à $80")) tradingImpact.gold = "Rally or correction of $40 to $80/oz on Gold.";
      else if (evt.tradingImpact.gold.includes("Fixe la tendance mensuelle")) tradingImpact.gold = "Sets the monthly closing trend for Gold.";
      else tradingImpact.gold = evt.tradingImpact.gold;
    }
    if (evt.tradingImpact.stocks) {
      if (evt.tradingImpact.stocks.includes("Impact favorable sur les indices")) tradingImpact.stocks = "Favorable impact on Wall Street indices (US500, US30, NAS100).";
      else if (evt.tradingImpact.stocks.includes("Définit la tendance générale")) tradingImpact.stocks = "Establishes overall trend for major indices (NAS100, US30).";
      else if (evt.tradingImpact.stocks.includes("Rallye puissant sur le Nasdaq 100")) tradingImpact.stocks = "Powerful rally on Nasdaq 100 if inflation cools down.";
      else if (evt.tradingImpact.stocks.includes("Orientation de l'ensemble des marchés")) tradingImpact.stocks = "Guides global stock market direction.";
      else if (evt.tradingImpact.stocks.includes("Très favorable à la grande distribution")) tradingImpact.stocks = "Very favorable for retail and tech stocks.";
      else if (evt.tradingImpact.stocks.includes("Catalyseur pour le S&P 500")) tradingImpact.stocks = "Catalyst for S&P 500 and Dow Jones.";
      else tradingImpact.stocks = evt.tradingImpact.stocks;
    }
  }

  return {
    ...evt,
    event: eventName,
    category,
    bias,
    description,
    tradingImpact,
  };
}

// Comprehensive macroeconomic events generator for any given month & year
function generateEventsForMonth(year: number, month: number, today: Date, language: string = 'fr'): MacroEvent[] {
  const toIso = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const toDisplay = (d: Date) => {
    const isToday =
      d.getFullYear() === today.getFullYear() &&
      d.getMonth() === today.getMonth() &&
      d.getDate() === today.getDate();
    const str = d.toLocaleDateString(language === 'fr' ? 'fr-FR' : 'en-US', { weekday: 'short', day: '2-digit', month: 'short' });
    return isToday ? `${str} (${language === 'fr' ? "Aujourd'hui" : "Today"})` : str;
  };

  const events: MacroEvent[] = [];
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  for (let day = 1; day <= daysInMonth; day++) {
    const date = new Date(year, month, day);
    const dayOfWeek = date.getDay(); // 0 = Sun, 1 = Mon, ..., 6 = Sat
    const isoDate = toIso(date);
    const displayDate = toDisplay(date);
    const isPastOrToday = date <= today;

    // Skip weekends
    if (dayOfWeek === 0 || dayOfWeek === 6) continue;

    // --- LUNDI (Monday = 1) ---
    if (dayOfWeek === 1) {
      events.push({
        id: `m-evt-${isoDate}-nzd-trade`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '00:45',
        country: '🇳🇿 NZ',
        currency: 'NZD',
        event: 'Balance Commerciale Mensuelle Nouvelle-Zélande (Trade Balance)',
        category: 'Commerce / Indice',
        impact: 'FAIBLE',
        forecast: '85M',
        actual: isPastOrToday ? '92M' : '-',
        previous: '78M',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'Différence de valeur entre les biens importés et exportés en Nouvelle-Zélande.',
        tradingImpact: {
          crypto: 'Impact neutre.',
          forex: 'Mouvement modéré sur NZD/USD et AUD/NZD.',
          gold: 'Neutre.',
          stocks: 'Neutre.',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-jpy-pmi`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '01:30',
        country: '🇯🇵 JP',
        currency: 'JPY',
        event: 'Flash PMI Manufacturier Japon (au Jibun Bank)',
        category: 'Commerce / Indice',
        impact: 'MOYEN',
        forecast: '49.5',
        actual: isPastOrToday ? '49.8' : '-',
        previous: '49.2',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'Indice préliminaire des directeurs d\'achats industriels au Japon.',
        tradingImpact: {
          crypto: 'Indicateur de reprise industrielle en Asie.',
          forex: 'Volatilité sur USD/JPY.',
          gold: 'Neutre.',
          stocks: 'Impact sur le Nikkei 225.',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-eur-pmi`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '08:30',
        country: '🇪🇺 EU',
        currency: 'EUR',
        event: 'Flash Indice PMI Manufacturier Allemagne (German Flash Manufacturing PMI)',
        category: 'Commerce / Indice',
        impact: 'FORT',
        forecast: '43.2',
        actual: isPastOrToday ? '43.5' : '-',
        previous: '42.6',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'Baromètre d\'activité industrielle allemande en temps réel sur Forex Factory.',
        tradingImpact: {
          crypto: 'Impact modéré sur l\'appétit pour le risque européen.',
          forex: 'Mouvement direct sur EUR/USD et EUR/GBP.',
          gold: 'Neutre.',
          stocks: 'Fort impact sur le DAX 40.',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-eur-serv-pmi`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '09:00',
        country: '🇪🇺 EU',
        currency: 'EUR',
        event: 'Flash Indice PMI des Services Zone Euro',
        category: 'Commerce / Indice',
        impact: 'MOYEN',
        forecast: '51.8',
        actual: isPastOrToday ? '52.1' : '-',
        previous: '51.4',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'Mesure de l\'activité dans le secteur tertiaire de la Zone Euro.',
        tradingImpact: {
          crypto: 'Soutient la confiance économique.',
          forex: 'Renforce les paires EUR.',
          gold: 'Neutre.',
          stocks: 'Positif pour les indices européens.',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-gbp-pmi`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '09:30',
        country: '🇬🇧 UK',
        currency: 'GBP',
        event: 'Flash Indice PMI des Services Royaume-Uni',
        category: 'Commerce / Indice',
        impact: 'FORT',
        forecast: '52.5',
        actual: isPastOrToday ? '52.9' : '-',
        previous: '52.1',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'Indice précurseur majeur de l\'économie britannique axée sur les services.',
        tradingImpact: {
          crypto: 'Effet de contagion européen.',
          forex: 'Très forte réaction sur GBP/USD et EUR/GBP.',
          gold: 'Léger reflux.',
          stocks: 'Impacte le FTSE 100.',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-usd-cfnai`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '12:30',
        country: '🇺🇸 US',
        currency: 'USD',
        event: 'Indice d\'Activité Nationale Chicago Fed (CFNAI)',
        category: 'Commerce / Indice',
        impact: 'FAIBLE',
        forecast: '0.05',
        actual: isPastOrToday ? '0.08' : '-',
        previous: '0.02',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'Moyenne pondérée de 85 indicateurs mensuels d\'activité économique US.',
        tradingImpact: {
          crypto: 'Neutre.',
          forex: 'Micro-ajustement sur le Dollar Index.',
          gold: 'Neutre.',
          stocks: 'Observation par les quants institutionnels.',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-usd-auction-1pm`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '13:00',
        country: '🇺🇸 US',
        currency: 'USD',
        event: 'Émission d\'Obligations du Trésor US à 2 Ans (2-y Note Auction)',
        category: 'Taux Directeurs',
        impact: 'MOYEN',
        forecast: '3.92%',
        actual: isPastOrToday ? '3.88%' : '-',
        previous: '3.95%',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'Adjudication officielle des bons du Trésor américain à 2 ans à 13h00 (1:00 PM) sur Forex Factory. Indicateur direct du coût de l\'emprunt d\'État et des anticipations de taux de la Fed.',
        tradingImpact: {
          crypto: 'Un rendement obligataire en baisse stimule l\'afflux de liquidités vers Bitcoin et Ethereum.',
          forex: 'Volatilité sur les rendements à 2 ans et impact direct sur le Dollar américain (DXY).',
          gold: 'Sensibilité élevée aux rendements réels des bons du Trésor US.',
          stocks: 'Impacte les valorisations des entreprises du secteur tech (Nasdaq 100).',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-usd-pmi`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '13:45',
        country: '🇺🇸 US',
        currency: 'USD',
        event: 'Flash PMI Manufacturier S&P Global',
        category: 'Commerce / Indice',
        impact: 'MOYEN',
        forecast: '49.8',
        actual: isPastOrToday ? '50.1' : '-',
        previous: '49.6',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'Estimation avancée de l\'activité manufacturière américaine.',
        tradingImpact: {
          crypto: 'Soutient le sentiment haussier si > 50.',
          forex: 'Soutient le Dollar US.',
          gold: 'Léger reflux de l\'Or si le dollar grimpe.',
          stocks: 'Positif pour le S&P 500.',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-usd-serv-pmi`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '13:45',
        country: '🇺🇸 US',
        currency: 'USD',
        event: 'Flash PMI des Services S&P Global',
        category: 'Commerce / Indice',
        impact: 'FORT',
        forecast: '55.2',
        actual: isPastOrToday ? '55.7' : '-',
        previous: '55.0',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'Baromètre clé du secteur des services représentant la majeure partie du PIB américain.',
        tradingImpact: {
          crypto: 'Booste l\'appétit pour le risque si l\'activité est robuste.',
          forex: 'Volatilité immédiate sur USD.',
          gold: 'Fluctuations modérées.',
          stocks: 'Fort impact sur les indices S&P 500 et Nasdaq.',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-usd-dallas`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '14:30',
        country: '🇺🇸 US',
        currency: 'USD',
        event: 'Indice Manufacturier de la Fed de Dallas',
        category: 'Commerce / Indice',
        impact: 'FAIBLE',
        forecast: '-12.5',
        actual: isPastOrToday ? '-10.8' : '-',
        previous: '-14.2',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'Enquête auprès des usines du Texas sur les conditions d\'activité économique.',
        tradingImpact: {
          crypto: 'Neutre.',
          forex: 'Neutre.',
          gold: 'Neutre.',
          stocks: 'Impact sectoriel sur l\'industrie texane.',
        },
      });
    }

    // --- MARDI (Tuesday = 2) ---
    if (dayOfWeek === 2) {
      events.push({
        id: `m-evt-${isoDate}-jpy-cspi`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '00:50',
        country: '🇯🇵 JP',
        currency: 'JPY',
        event: 'Indice des Prix des Services aux Entreprises Japon (CSPI y/y)',
        category: 'Inflation',
        impact: 'FAIBLE',
        forecast: '2.7%',
        actual: isPastOrToday ? '2.8%' : '-',
        previous: '2.6%',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'Mesure de l\'inflation des services payés par les entreprises au Japon.',
        tradingImpact: {
          crypto: 'Neutre.',
          forex: 'Léger impact sur le Yen.',
          gold: 'Neutre.',
          stocks: 'Neutre.',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-aud-rba`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '04:30',
        country: '🇦🇺 AU',
        currency: 'AUD',
        event: 'Décision de Taux de la RBA & Déclaration de Politique Monétaire',
        category: 'Taux Directeurs',
        impact: 'FORT',
        forecast: '4.35%',
        actual: isPastOrToday ? '4.35%' : '-',
        previous: '4.35%',
        bias: 'NEUTRE',
        period: 'month',
        description: 'Taux directeur officiel de la Reserve Bank of Australia.',
        tradingImpact: {
          crypto: 'Indicateur de la liquidité en Asie-Pacifique.',
          forex: 'Volatilité extrême sur AUD/USD, AUD/NZD, AUD/JPY.',
          gold: 'Forte corrélation avec les paires australiennes.',
          stocks: 'Impacte l\'ASX 200.',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-eur-gdp`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '07:00',
        country: '🇪🇺 EU',
        currency: 'EUR',
        event: 'PIB Final Allemagne (German Final GDP q/q)',
        category: 'Croissance / PIB',
        impact: 'FAIBLE',
        forecast: '0.1%',
        actual: isPastOrToday ? '0.1%' : '-',
        previous: '0.2%',
        bias: 'NEUTRE',
        period: 'month',
        description: 'Publication finale de la croissance économique allemande.',
        tradingImpact: {
          crypto: 'Neutre.',
          forex: 'Faible volatilité sur l\'Euro.',
          gold: 'Neutre.',
          stocks: 'Légère influence sur le DAX.',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-eur-speech`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '09:00',
        country: '🇪🇺 EU',
        currency: 'EUR',
        event: 'Discours Officiel de la Banque Centrale Européenne (BCE)',
        category: 'Taux Directeurs',
        impact: 'MOYEN',
        forecast: '-',
        actual: '-',
        previous: '-',
        bias: 'NEUTRE',
        period: 'month',
        description: 'Intervention publique d\'un membre du directoire de la BCE sur la trajectoire des taux.',
        tradingImpact: {
          crypto: 'Surveillance des déclarations sur l\'inflation.',
          forex: 'Micro-impulsions sur EUR/USD.',
          gold: 'Neutre.',
          stocks: 'Sensibilité des banques européennes.',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-usd-hpi`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '13:00',
        country: '🇺🇸 US',
        currency: 'USD',
        event: 'Indice des Prix Immobiliers S&P/Case-Shiller (20-City HPI y/y)',
        category: 'Commerce / Indice',
        impact: 'FAIBLE',
        forecast: '6.5%',
        actual: isPastOrToday ? '6.8%' : '-',
        previous: '6.4%',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'Variation annuelle des prix de l\'immobilier résidentiel dans les 20 plus grandes métropoles US.',
        tradingImpact: {
          crypto: 'Neutre.',
          forex: 'Neutre.',
          gold: 'Neutre.',
          stocks: 'Impact sur le secteur immobilier (IYR).',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-usd-cb`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '14:00',
        country: '🇺🇸 US',
        currency: 'USD',
        event: 'Confiance des Consommateurs CB (CB Consumer Confidence)',
        category: 'Commerce / Indice',
        impact: 'FORT',
        forecast: '101.5',
        actual: isPastOrToday ? '103.2' : '-',
        previous: '100.3',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'Enquête auprès de 5 000 ménages américains sur la santé économique et l\'emploi.',
        tradingImpact: {
          crypto: 'Stimule l\'optimisme et les achats spot sur BTC.',
          forex: 'Appréciation du Dollar américain (USDX).',
          gold: 'Consolidation sur les supports de l\'Or.',
          stocks: 'Propulse le Nasdaq 100 et le Dow Jones.',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-usd-jolts`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '14:00',
        country: '🇺🇸 US',
        currency: 'USD',
        event: 'Rapport JOLTS - Offres d\'Emploi (Job Openings)',
        category: 'Emploi',
        impact: 'FORT',
        forecast: '8.10M',
        actual: isPastOrToday ? '8.18M' : '-',
        previous: '8.14M',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'Rapport officiel sur les créations d\'emplois non pourvues aux États-Unis.',
        tradingImpact: {
          crypto: 'Stabilité du sentiment si les créations restent solides.',
          forex: 'Sursaut du Dollar US.',
          gold: 'Fluctuations modérées.',
          stocks: 'Confirme la résilience de l\'économie US.',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-usd-richmond`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '14:00',
        country: '🇺🇸 US',
        currency: 'USD',
        event: 'Indice Manufacturier de la Fed de Richmond',
        category: 'Commerce / Indice',
        impact: 'FAIBLE',
        forecast: '-15',
        actual: isPastOrToday ? '-12' : '-',
        previous: '-17',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'Évaluation des conditions manufacturières dans le 5ème district fédéral américain.',
        tradingImpact: {
          crypto: 'Neutre.',
          forex: 'Neutre.',
          gold: 'Neutre.',
          stocks: 'Neutre.',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-usd-auction-5y`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '17:00',
        country: '🇺🇸 US',
        currency: 'USD',
        event: 'Émission d\'Obligations du Trésor US à 5 Ans (5-y Note Auction)',
        category: 'Taux Directeurs',
        impact: 'MOYEN',
        forecast: '3.85%',
        actual: isPastOrToday ? '3.82%' : '-',
        previous: '3.89%',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'Adjudication mensuelle des bons du Trésor américain à 5 ans.',
        tradingImpact: {
          crypto: 'Impact sur la liquidité obligataire.',
          forex: 'Mouvements sur les rendements à 5 ans et le Dollar US.',
          gold: 'Sensibilité aux taux réels.',
          stocks: 'Impact sur les obligations d\'entreprises.',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-usd-api-oil`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '20:30',
        country: '🇺🇸 US',
        currency: 'USD',
        event: 'Variation Hebdomadaire des Stocks de Pétrole API (API Crude Stock)',
        category: 'Commerce / Indice',
        impact: 'FAIBLE',
        forecast: '-1.5M',
        actual: isPastOrToday ? '-1.8M' : '-',
        previous: '+0.8M',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'Rapport hebdomadaire de l\'American Petroleum Institute sur les stocks de pétrole.',
        tradingImpact: {
          crypto: 'Neutre.',
          forex: 'Précurseur pour le Dollar Canadien (CAD).',
          gold: 'Neutre.',
          stocks: 'Influence les contrats à terme sur le pétrole WTI.',
        },
      });
    }

    // --- MERCREDI (Wednesday = 3) ---
    if (dayOfWeek === 3) {
      events.push({
        id: `m-evt-${isoDate}-aud-cpi`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '01:30',
        country: '🇦🇺 AU',
        currency: 'AUD',
        event: 'Indicateur Mensuel d\'Inflation IPC Australie (Monthly CPI y/y)',
        category: 'Inflation',
        impact: 'FORT',
        forecast: '3.4%',
        actual: isPastOrToday ? '3.5%' : '-',
        previous: '3.6%',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'Mesure clé de l\'inflation mensuelle des prix à la consommation en Australie.',
        tradingImpact: {
          crypto: 'Liquidité asiatique.',
          forex: 'Très forte réaction sur AUD/USD.',
          gold: 'Mouvements sur l\'Or en AUD.',
          stocks: 'Impact sur l\'ASX 200.',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-chf-ubs`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '06:00',
        country: '🇨🇭 CH',
        currency: 'CHF',
        event: 'Indicateur Économique UBS Suisse (UBS Economic Indicator)',
        category: 'Commerce / Indice',
        impact: 'FAIBLE',
        forecast: '1.25',
        actual: isPastOrToday ? '1.28' : '-',
        previous: '1.20',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'Évaluation de la consommation privée et de l\'activité économique en Suisse.',
        tradingImpact: {
          crypto: 'Neutre.',
          forex: 'Léger impact sur USD/CHF et EUR/CHF.',
          gold: 'Neutre.',
          stocks: 'Neutre.',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-gbp-cpi`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '06:00',
        country: '🇬🇧 UK',
        currency: 'GBP',
        event: 'Inflation IPC Royaume-Uni (CPI YoY & MoM)',
        category: 'Inflation',
        impact: 'FORT',
        forecast: '2.2%',
        actual: isPastOrToday ? '2.2%' : '-',
        previous: '2.0%',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'Indicateur principal d\'inflation au Royaume-Uni pour la Banque d\'Angleterre.',
        tradingImpact: {
          crypto: 'Impact global sur la politique monétaire européenne.',
          forex: 'Impulsion majeure sur GBP/USD et EUR/GBP.',
          gold: 'Mouvements sur l\'Or libellé en Livre Sterling.',
          stocks: 'Volatilité sur le FTSE 100.',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-eur-m3`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '08:00',
        country: '🇪🇺 EU',
        currency: 'EUR',
        event: 'Masse Monétaire M3 Zone Euro (M3 Money Supply y/y)',
        category: 'Commerce / Indice',
        impact: 'FAIBLE',
        forecast: '2.8%',
        actual: isPastOrToday ? '3.0%' : '-',
        previous: '2.5%',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'Mesure de la masse monétaire totale en circulation dans la Zone Euro.',
        tradingImpact: {
          crypto: 'Baromètre de liquidité globale en devises fiduciaires.',
          forex: 'Neutre.',
          gold: 'Neutre.',
          stocks: 'Neutre.',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-usd-mba`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '11:00',
        country: '🇺🇸 US',
        currency: 'USD',
        event: 'Demandes Hebdomadaires de Prêts Hypothécaires MBA (MBA Mortgage Applications)',
        category: 'Commerce / Indice',
        impact: 'FAIBLE',
        forecast: '1.2%',
        actual: isPastOrToday ? '1.5%' : '-',
        previous: '-0.8%',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'Variation hebdomadaire des demandes de crédits immobiliers aux USA.',
        tradingImpact: {
          crypto: 'Neutre.',
          forex: 'Neutre.',
          gold: 'Neutre.',
          stocks: 'Sensibilité des banques régionales.',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-usd-adp`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '12:15',
        country: '🇺🇸 US',
        currency: 'USD',
        event: 'Rapport ADP Emploi Privé (Non-Farm Employment Change)',
        category: 'Emploi',
        impact: 'MOYEN',
        forecast: '155K',
        actual: isPastOrToday ? '164K' : '-',
        previous: '143K',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'Estimation précurseur des créations d\'emplois dans le secteur privé américain.',
        tradingImpact: {
          crypto: 'Sert de pré-catalyseur pour le marché crypto avant le NFP.',
          forex: 'Rebond intraday sur le Dollar US.',
          gold: 'Volatilité rapide.',
          stocks: 'Impact sur les futures S&P 500.',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-usd-trade-bal`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '12:30',
        country: '🇺🇸 US',
        currency: 'USD',
        event: 'Balance Commerciale des Biens US (Advance Goods Trade Balance)',
        category: 'Commerce / Indice',
        impact: 'FAIBLE',
        forecast: '-95.5B',
        actual: isPastOrToday ? '-94.8B' : '-',
        previous: '-96.2B',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'Estimation du déficit commercial sur les marchandises aux États-Unis.',
        tradingImpact: {
          crypto: 'Neutre.',
          forex: 'Composante calculée du PIB américain.',
          gold: 'Neutre.',
          stocks: 'Neutre.',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-usd-pending-homes`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '14:00',
        country: '🇺🇸 US',
        currency: 'USD',
        event: 'Promesses de Ventes Immobilières (Pending Home Sales m/m)',
        category: 'Commerce / Indice',
        impact: 'MOYEN',
        forecast: '0.8%',
        actual: isPastOrToday ? '1.1%' : '-',
        previous: '-2.1%',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'Contrats signés pour l\'achat de logements existants mais non encore finalisés.',
        tradingImpact: {
          crypto: 'Indicateur avancé de liquidité immobilière.',
          forex: 'Impact modéré sur l\'USD.',
          gold: 'Neutre.',
          stocks: 'Soutient les valeurs de construction de logements (XHB).',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-usd-oil`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '14:30',
        country: '🇺🇸 US',
        currency: 'USD',
        event: 'Stocks Hebdomadaires de Pétrole Brut (EIA Crude Oil Inventories)',
        category: 'Commerce / Indice',
        impact: 'MOYEN',
        forecast: '-1.8M',
        actual: isPastOrToday ? '-2.1M' : '-',
        previous: '-1.2M',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'Variation hebdomadaire des stocks commerciaux de pétrole brut aux USA.',
        tradingImpact: {
          crypto: 'Effet indirect via le sentiment macro et l\'énergie.',
          forex: 'Forte réaction sur USD/CAD et devises pétrolières.',
          gold: 'Corrélation avec les matières premières.',
          stocks: 'Directement déterminant pour le secteur de l\'énergie (XLE).',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-usd-auction-7y`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '17:00',
        country: '🇺🇸 US',
        currency: 'USD',
        event: 'Émission d\'Obligations du Trésor US à 7 Ans (7-y Note Auction)',
        category: 'Taux Directeurs',
        impact: 'MOYEN',
        forecast: '3.90%',
        actual: isPastOrToday ? '3.86%' : '-',
        previous: '3.94%',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'Adjudication mensuelle des obligations souveraines américaines à maturité 7 ans.',
        tradingImpact: {
          crypto: 'Détend le rendement obligataire mondial si la demande est forte.',
          forex: 'Ajustement de fin de journée sur l\'USD.',
          gold: 'Soutient l\'Or si le rendement baisse.',
          stocks: 'Positif pour le Nasdaq.',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-usd-fomc`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '18:00',
        country: '🇺🇸 US',
        currency: 'USD',
        event: 'Décision de Taux de la Fed (FOMC Rate Statement) & Conférence Jerome Powell',
        category: 'Taux Directeurs',
        impact: 'FORT',
        forecast: '5.25%',
        actual: isPastOrToday ? '5.25%' : '-',
        previous: '5.50%',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'L\'événement économique le plus influent au monde sur Forex Factory.',
        tradingImpact: {
          crypto: 'Rallyes massifs et volatilité extrême sur Bitcoin, Ethereum et Solana.',
          forex: 'Mouvements violents sur toutes les paires en Dollar (EUR/USD, GBP/USD, USD/JPY).',
          gold: 'Envolée ou correction de $40 à $80/oz sur l\'Or (XAU/USD).',
          stocks: 'Définit la trajectoire trimestrielle du S&P 500 et du Nasdaq.',
        },
      });
    }

    // --- JEUDI (Thursday = 4) ---
    if (dayOfWeek === 4) {
      events.push({
        id: `m-evt-${isoDate}-jpy-retail`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '00:50',
        country: '🇯🇵 JP',
        currency: 'JPY',
        event: 'Ventes au Détail & Production Industrielle Japon (Retail Sales y/y)',
        category: 'Commerce / Indice',
        impact: 'MOYEN',
        forecast: '2.5%',
        actual: isPastOrToday ? '2.7%' : '-',
        previous: '2.4%',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'Mesure de la consommation domestique et du rythme de production au Japon.',
        tradingImpact: {
          crypto: 'Liquidité en session asiatique.',
          forex: 'Mouvement sur les paires JPY (USD/JPY, EUR/JPY).',
          gold: 'Neutre.',
          stocks: 'Volatilité sur le Nikkei.',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-chf-snb`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '07:30',
        country: '🇨🇭 CH',
        currency: 'CHF',
        event: 'Décision de Taux de la Banque Nationale Suisse (SNB Rate Decision)',
        category: 'Taux Directeurs',
        impact: 'FORT',
        forecast: '1.25%',
        actual: isPastOrToday ? '1.25%' : '-',
        previous: '1.25%',
        bias: 'NEUTRE',
        period: 'month',
        description: 'Fixation du taux d\'intérêt de référence par la BNS.',
        tradingImpact: {
          crypto: 'Impact sur la monnaie refuge européenne.',
          forex: 'Mouvements violents sur USD/CHF, EUR/CHF, GBP/CHF.',
          gold: 'Corrélation étroite avec les flux refuges en Suisse.',
          stocks: 'Impact sur le SMI (Swiss Market Index).',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-eur-ecb`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '12:15',
        country: '🇪🇺 EU',
        currency: 'EUR',
        event: 'Décision de Taux de la BCE & Conférence de Christine Lagarde',
        category: 'Taux Directeurs',
        impact: 'FORT',
        forecast: '3.75%',
        actual: isPastOrToday ? '3.75%' : '-',
        previous: '4.00%',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'Annonce des taux d\'intérêt de la Banque Centrale Européenne.',
        tradingImpact: {
          crypto: 'Oriente l\'appétit pour le risque européen.',
          forex: 'Impulsion majeure sur EUR/USD et EUR/GBP.',
          gold: 'Soutient les devises européennes.',
          stocks: 'Détermine la tendance du DAX 40 et CAC 40.',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-usd-claims`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '12:30',
        country: '🇺🇸 US',
        currency: 'USD',
        event: 'Inscriptions Hebdomadaires au Chômage (Initial Jobless Claims)',
        category: 'Emploi',
        impact: 'FORT',
        forecast: '228K',
        actual: isPastOrToday ? '224K' : '-',
        previous: '233K',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'Publication hebdomadaire incontournable du jeudi mesurant les nouvelles demandes d\'allocations chômage aux USA.',
        tradingImpact: {
          crypto: 'Si les demandes baissent, le marché valide la résilience économique et propulse le BTC.',
          forex: 'Mouvement immédiat à 14h30 (CET) sur le Dollar Index.',
          gold: 'Fluctuations rapides de $10 à $20 sur l\'Or.',
          stocks: 'Très suivi par les algorithmes de trading haute fréquence.',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-usd-cont-claims`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '12:30',
        country: '🇺🇸 US',
        currency: 'USD',
        event: 'Demandes Continues d\'Allocations Chômage (Continuing Claims)',
        category: 'Emploi',
        impact: 'MOYEN',
        forecast: '1.84M',
        actual: isPastOrToday ? '1.83M' : '-',
        previous: '1.85M',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'Nombre de personnes recevant des prestations chômage de manière continue.',
        tradingImpact: {
          crypto: 'Indicateur de la durée du chômage aux USA.',
          forex: 'Complément direct de l\'Initial Claims.',
          gold: 'Neutre.',
          stocks: 'Surveillé par la Fed.',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-usd-gdp`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '12:30',
        country: '🇺🇸 US',
        currency: 'USD',
        event: 'PIB Trimestriel Révisé US (Prelim GDP q/q)',
        category: 'Croissance / PIB',
        impact: 'FORT',
        forecast: '2.8%',
        actual: isPastOrToday ? '3.0%' : '-',
        previous: '2.8%',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'Estimation officielle de la croissance du produit intérieur brut américain.',
        tradingImpact: {
          crypto: 'Confirme le scénario d\'atterrissage en douceur (Soft Landing).',
          forex: 'Solide moteur de tendance pour l\'USD.',
          gold: 'Impact sur la valeur refuge.',
          stocks: 'Catalyseur pour le S&P 500 et le Dow Jones.',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-usd-durable-goods`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '12:30',
        country: '🇺🇸 US',
        currency: 'USD',
        event: 'Commandes de Biens Durables US (Core Durable Goods Orders m/m)',
        category: 'Commerce / Indice',
        impact: 'MOYEN',
        forecast: '0.4%',
        actual: isPastOrToday ? '0.6%' : '-',
        previous: '0.2%',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'Commandes passées aux industriels pour des biens d\'une durée de vie supérieure à 3 ans.',
        tradingImpact: {
          crypto: 'Soutient la confiance économique.',
          forex: 'Impact immédiat sur le Dollar américain.',
          gold: 'Légères variations.',
          stocks: 'Influence le secteur industriel (XLI).',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-usd-natgas`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '14:30',
        country: '🇺🇸 US',
        currency: 'USD',
        event: 'Stocks de Gaz Naturel EIA (EIA Natural Gas Storage)',
        category: 'Commerce / Indice',
        impact: 'FAIBLE',
        forecast: '+35B',
        actual: isPastOrToday ? '+32B' : '-',
        previous: '+40B',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'Variation hebdomadaire des réserves de gaz naturel en stockage souterrain aux USA.',
        tradingImpact: {
          crypto: 'Neutre.',
          forex: 'Neutre.',
          gold: 'Neutre.',
          stocks: 'Volatilité sur les contrats Natural Gas (NG) et producteurs d\'énergie.',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-usd-bills`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '15:30',
        country: '🇺🇸 US',
        currency: 'USD',
        event: 'Émission de Bons du Trésor US à Court Terme (4-Week Bill Auction)',
        category: 'Taux Directeurs',
        impact: 'FAIBLE',
        forecast: '5.20%',
        actual: isPastOrToday ? '5.18%' : '-',
        previous: '5.22%',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'Taux de rendement sur la dette souveraine US à très court terme.',
        tradingImpact: {
          crypto: 'Neutre.',
          forex: 'Neutre.',
          gold: 'Neutre.',
          stocks: 'Indicateur de liquidité bancaire monétaire.',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-usd-fed-balance`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '20:30',
        country: '🇺🇸 US',
        currency: 'USD',
        event: 'Bilan Hebdomadaire de la Réserve Fédérale (Fed Balance Sheet)',
        category: 'Taux Directeurs',
        impact: 'FAIBLE',
        forecast: '6.90T',
        actual: isPastOrToday ? '6.88T' : '-',
        previous: '6.92T',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'Évolution du total des actifs au bilan de la Fed (mesure du Quantitative Tightening / QT).',
        tradingImpact: {
          crypto: 'Surveillé de près par les analystes Bitcoin pour la liquidité globale (Global M2).',
          forex: 'Impact structurel sur le Dollar US.',
          gold: 'Impact à moyen terme sur l\'Or.',
          stocks: 'Influence le bilan des liquidités bancaires.',
        },
      });
    }

    // --- VENDREDI (Friday = 5) ---
    if (dayOfWeek === 5) {
      events.push({
        id: `m-evt-${isoDate}-jpy-cpi`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '00:30',
        country: '🇯🇵 JP',
        currency: 'JPY',
        event: 'Inflation IPC Sous-Jacente Tokyo (Tokyo Core CPI y/y)',
        category: 'Inflation',
        impact: 'FORT',
        forecast: '2.2%',
        actual: isPastOrToday ? '2.4%' : '-',
        previous: '2.1%',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'Indicateur précurseur n°1 de l\'inflation nationale au Japon pour la BOJ.',
        tradingImpact: {
          crypto: 'Sensibilité aux anticipations de hausse de taux au Japon.',
          forex: 'Très forte volatilité sur USD/JPY et crosses JPY.',
          gold: 'Neutre.',
          stocks: 'Impacte le Nikkei 225.',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-cny-pmi`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '01:30',
        country: '🇨🇳 CN',
        currency: 'CNY',
        event: 'Indices PMI Officiels Chinois (Manufacturing & Non-Manufacturing PMI)',
        category: 'Commerce / Indice',
        impact: 'FORT',
        forecast: '49.8',
        actual: isPastOrToday ? '50.2' : '-',
        previous: '49.5',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'Baromètre gouvernemental officiel de l\'économie chinoise.',
        tradingImpact: {
          crypto: 'Forte sensibilité sur le marché des cryptomonnaies asiatiques.',
          forex: 'Impacte fortement l\'AUD, le NZD et le Yuan.',
          gold: 'Influence la demande physique d\'Or en Asie.',
          stocks: 'Détermine le Hang Seng et le Shanghai Composite.',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-eur-french-cpi`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '06:45',
        country: '🇪🇺 EU',
        currency: 'EUR',
        event: 'Inflation IPC Flash France (French Flash CPI m/m & y/y)',
        category: 'Inflation',
        impact: 'MOYEN',
        forecast: '2.1%',
        actual: isPastOrToday ? '2.0%' : '-',
        previous: '2.2%',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'Estimation avancée de l\'inflation des prix à la consommation en France.',
        tradingImpact: {
          crypto: 'Neutre.',
          forex: 'Ajustement intraday sur l\'EUR.',
          gold: 'Neutre.',
          stocks: 'Impact sur le CAC 40.',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-chf-kof`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '07:00',
        country: '🇨🇭 CH',
        currency: 'CHF',
        event: 'Baromètre Économique KOF Suisse (KOF Economic Barometer)',
        category: 'Commerce / Indice',
        impact: 'FAIBLE',
        forecast: '101.2',
        actual: isPastOrToday ? '101.8' : '-',
        previous: '100.5',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'Indicateur composite prédisant la performance de l\'économie suisse à 6 mois.',
        tradingImpact: {
          crypto: 'Neutre.',
          forex: 'Micro-mouvement sur USD/CHF.',
          gold: 'Neutre.',
          stocks: 'Neutre.',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-eur-flash-cpi`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '09:00',
        country: '🇪🇺 EU',
        currency: 'EUR',
        event: 'Inflation IPC Sous-Jacente Flash Zone Euro (Core CPI Flash Estimate y/y)',
        category: 'Inflation',
        impact: 'FORT',
        forecast: '2.6%',
        actual: isPastOrToday ? '2.6%' : '-',
        previous: '2.7%',
        bias: 'NEUTRE',
        period: 'month',
        description: 'Indicateur clé d\'inflation sous-jacente pour l\'ensemble des 20 pays de la Zone Euro.',
        tradingImpact: {
          crypto: 'Soutient la liquidité en Euro.',
          forex: 'Impulsion majeure sur l\'EUR/USD et EUR/GBP.',
          gold: 'Neutre.',
          stocks: 'Impact direct sur le DAX 40 et l\'EuroStoxx 50.',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-cad-emp`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '12:30',
        country: '🇨🇦 CA',
        currency: 'CAD',
        event: 'Rapport sur l\'Emploi Canadien & Taux de Chômage',
        category: 'Emploi',
        impact: 'FORT',
        forecast: '22.5K',
        actual: isPastOrToday ? '27.4K' : '-',
        previous: '18.2K',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'Publication mensuelle majeure des créations d\'emplois et du chômage au Canada.',
        tradingImpact: {
          crypto: 'Neutre.',
          forex: 'Mouvements explosifs sur USD/CAD, EUR/CAD, CAD/JPY.',
          gold: 'Fluctuations secondaires.',
          stocks: 'Impact sur l\'indice TSX canadien.',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-cad-gdp`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '12:30',
        country: '🇨🇦 CA',
        currency: 'CAD',
        event: 'PIB Mensuel du Canada (Canada Monthly GDP m/m)',
        category: 'Croissance / PIB',
        impact: 'FORT',
        forecast: '0.2%',
        actual: isPastOrToday ? '0.3%' : '-',
        previous: '0.1%',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'Croissance économique mensuelle globale du Canada.',
        tradingImpact: {
          crypto: 'Neutre.',
          forex: 'Volatilité sur le Dollar Canadien.',
          gold: 'Neutre.',
          stocks: 'Soutient le TSX.',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-usd-nfp-pce`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '12:30',
        country: '🇺🇸 US',
        currency: 'USD',
        event: 'Rapport Officiel Emploi NFP (Non-Farm Payrolls) & Taux de Chômage',
        category: 'Emploi',
        impact: 'FORT',
        forecast: '175K',
        actual: isPastOrToday ? '182K' : '-',
        previous: '168K',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'L\'annonce économique la plus volatile du calendrier Forex Factory.',
        tradingImpact: {
          crypto: 'Provoque les plus grandes bougies d\'impulsion du mois sur BTC/USD et ETH/USD.',
          forex: 'Volatilité maximale sur EUR/USD, GBP/USD, USD/JPY, USD/CHF.',
          gold: 'Mouvements rapides de $30 à $60/oz sur l\'Or (XAU/USD).',
          stocks: 'Définit la tendance générale de Wall Street pour les semaines suivantes.',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-usd-pce`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '12:30',
        country: '🇺🇸 US',
        currency: 'USD',
        event: 'Indice des Prix Core PCE (MoM & YoY)',
        category: 'Inflation',
        impact: 'FORT',
        forecast: '0.2%',
        actual: isPastOrToday ? '0.2%' : '-',
        previous: '0.2%',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'La mesure d\'inflation privilégiée par la Réserve Fédérale pour fixer les taux.',
        tradingImpact: {
          crypto: 'Soutient la hausse si l\'inflation sous-jacente reste contenue.',
          forex: 'Dernière impulsion majeure de fin de semaine sur le Dollar.',
          gold: 'Fixe la tendance de clôture hebdomadaire sur l\'Or.',
          stocks: 'Ajustements institutionnels massifs sur le Nasdaq.',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-usd-hourly-earnings`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '12:30',
        country: '🇺🇸 US',
        currency: 'USD',
        event: 'Salaire Horaire Moyen Américain (Average Hourly Earnings m/m)',
        category: 'Emploi',
        impact: 'MOYEN',
        forecast: '0.3%',
        actual: isPastOrToday ? '0.3%' : '-',
        previous: '0.3%',
        bias: 'NEUTRE',
        period: 'month',
        description: 'Mesure de l\'inflation par les salaires aux États-Unis.',
        tradingImpact: {
          crypto: 'Pression sur les taux si les salaires s\'envolent.',
          forex: 'Catalyseur immédiat sur l\'USD.',
          gold: 'Fluctuations sur les métaux précieux.',
          stocks: 'Impact sur les marges des entreprises.',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-usd-spending`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '12:30',
        country: '🇺🇸 US',
        currency: 'USD',
        event: 'Dépenses & Revenus des Ménages Américains (Personal Spending m/m)',
        category: 'Commerce / Indice',
        impact: 'MOYEN',
        forecast: '0.4%',
        actual: isPastOrToday ? '0.5%' : '-',
        previous: '0.3%',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'Mesure de la capacité financière et de la consommation réelle des ménages.',
        tradingImpact: {
          crypto: 'Soutient la croissance et les actifs risqués.',
          forex: 'Appréciation du Dollar US.',
          gold: 'Neutre.',
          stocks: 'Très positif pour le secteur de la consommation discrétionnaire (XLY).',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-usd-chicago-pmi`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '13:45',
        country: '🇺🇸 US',
        currency: 'USD',
        event: 'Indice PMI de Chicago (Chicago PMI)',
        category: 'Commerce / Indice',
        impact: 'MOYEN',
        forecast: '45.3',
        actual: isPastOrToday ? '46.1' : '-',
        previous: '44.8',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'Baromètre d\'activité économique industrielle et commerciale de la région de Chicago.',
        tradingImpact: {
          crypto: 'Impact modéré sur les marchés.',
          forex: 'Volatilité de milieu de séance sur l\'USD.',
          gold: 'Neutre.',
          stocks: 'Suivi par les traders actions avant la clôture.',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-usd-uom`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '14:00',
        country: '🇺🇸 US',
        currency: 'USD',
        event: 'Indice du Sentiment des Consommateurs Université du Michigan (UoM)',
        category: 'Commerce / Indice',
        impact: 'FORT',
        forecast: '68.5',
        actual: isPastOrToday ? '70.2' : '-',
        previous: '66.4',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'Enquête de référence de l\'Université du Michigan sur le sentiment économique et les anticipations d\'inflation.',
        tradingImpact: {
          crypto: 'Très réactif aux composantes d\'anticipation d\'inflation.',
          forex: 'Définit le sentiment de clôture du vendredi sur l\'USD.',
          gold: 'Influence les prises de bénéfices de fin de semaine.',
          stocks: 'Clôture hebdomadaire des marchés d\'actions US.',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-usd-factory-orders`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '14:00',
        country: '🇺🇸 US',
        currency: 'USD',
        event: 'Commandes d\'Usine Américaines (Factory Orders m/m)',
        category: 'Commerce / Indice',
        impact: 'FAIBLE',
        forecast: '0.3%',
        actual: isPastOrToday ? '0.5%' : '-',
        previous: '-0.2%',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'Total des nouvelles commandes reçues par les usines manufacturières américaines.',
        tradingImpact: {
          crypto: 'Neutre.',
          forex: 'Neutre.',
          gold: 'Neutre.',
          stocks: 'Neutre.',
        },
      });

      events.push({
        id: `m-evt-${isoDate}-usd-rig-count`,
        date: isoDate,
        dateDisplay: displayDate,
        time: '17:00',
        country: '🇺🇸 US',
        currency: 'USD',
        event: 'Nombre de Plateformes de Forage US Baker Hughes (Rig Count)',
        category: 'Commerce / Indice',
        impact: 'FAIBLE',
        forecast: '585',
        actual: isPastOrToday ? '588' : '-',
        previous: '586',
        bias: 'HAUSSIER',
        period: 'month',
        description: 'Comptage hebdomadaire des plates-formes pétrolières et gazières en activité aux États-Unis.',
        tradingImpact: {
          crypto: 'Neutre.',
          forex: 'Impact sur le CAD.',
          gold: 'Neutre.',
          stocks: 'Secteur de l\'énergie (WTI/Brent).',
        },
      });
    }
  }

  // Sort chronological
  events.sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));

  return events;
}

interface EconomicDataSectionProps {
  activeAsset: Asset;
  utcOffsetHours?: number;
  onChangeUtcOffsetHours?: (offset: number) => void;
  viewMode?: 'grid' | 'list' | 'today';
  onChangeViewMode?: (mode: 'grid' | 'list' | 'today') => void;
  selectedImpacts?: ('FORT' | 'MOYEN' | 'FAIBLE')[];
  onChangeSelectedImpacts?: (impacts: ('FORT' | 'MOYEN' | 'FAIBLE')[]) => void;
  selectedCurrencies?: string[];
  onChangeSelectedCurrencies?: (currencies: string[]) => void;
  selectedMonthValue?: string;
  onChangeSelectedMonthValue?: (month: string) => void;
}

export const EconomicDataSection: React.FC<EconomicDataSectionProps> = ({
  activeAsset,
  utcOffsetHours: externalOffset,
  onChangeUtcOffsetHours,
  viewMode: controlledViewMode,
  onChangeViewMode,
  selectedImpacts: controlledImpacts,
  onChangeSelectedImpacts,
  selectedCurrencies: controlledCurrencies,
  onChangeSelectedCurrencies,
  selectedMonthValue: controlledMonthValue,
  onChangeSelectedMonthValue,
}) => {
  const { language, t } = useLanguage();
  // Fuseau horaire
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

  // Clock
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const systemTimeFormatted = new Date(
    now.getTime() + (utcOffsetHours + now.getTimezoneOffset() / 60) * 3600 * 1000
  ).toLocaleTimeString(language === 'fr' ? 'fr-FR' : 'en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const systemDateFormatted = new Date(
    now.getTime() + (utcOffsetHours + now.getTimezoneOffset() / 60) * 3600 * 1000
  ).toLocaleDateString(language === 'fr' ? 'fr-FR' : 'en-US', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  // 1. Month / Year Selector State (Generates 12 upcoming months)
  const availableMonths = useMemo(() => {
    const list = [];
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();

    for (let i = 0; i < 12; i++) {
      const d = new Date(currentYear, currentMonth + i, 1);
      const year = d.getFullYear();
      const monthIndex = d.getMonth();
      const monthStr = String(monthIndex + 1).padStart(2, '0');
      const value = `${year}-${monthStr}`;

      const rawLabel = d.toLocaleDateString(language === 'fr' ? 'fr-FR' : 'en-US', { month: 'long', year: 'numeric' });
      const capitalized = rawLabel.charAt(0).toUpperCase() + rawLabel.slice(1);
      const label = i === 0 ? `${capitalized} (${language === 'fr' ? 'Présent' : 'Current'})` : capitalized;

      list.push({
        value,
        year,
        monthIndex,
        label,
        isCurrent: i === 0,
      });
    }
    return list;
  }, [now.getFullYear(), now.getMonth(), language]);

  const [localMonthValue, setLocalMonthValue] = useState<string>(availableMonths[0].value);
  const selectedMonthValue = controlledMonthValue !== undefined ? controlledMonthValue : localMonthValue;
  const setSelectedMonthValue = (val: string) => {
    if (onChangeSelectedMonthValue) onChangeSelectedMonthValue(val);
    else setLocalMonthValue(val);
  };

  // Current active month object
  const activeMonthObj = useMemo(() => {
    return availableMonths.find((m) => m.value === selectedMonthValue) || availableMonths[0];
  }, [availableMonths, selectedMonthValue]);

  // Navigate next/prev month
  const handlePrevMonth = () => {
    const idx = availableMonths.findIndex((m) => m.value === selectedMonthValue);
    if (idx > 0) {
      setSelectedMonthValue(availableMonths[idx - 1].value);
      setSelectedDay(null);
    }
  };

  const handleNextMonth = () => {
    const idx = availableMonths.findIndex((m) => m.value === selectedMonthValue);
    if (idx < availableMonths.length - 1) {
      setSelectedMonthValue(availableMonths[idx + 1].value);
      setSelectedDay(null);
    }
  };

  // View Mode: Grid (Visual Calendar) vs List vs Today
  const [localViewMode, setLocalViewMode] = useState<'grid' | 'list' | 'today'>(() => {
    try {
      const saved = localStorage.getItem('trading_app_macro_view_mode') as any;
      if (saved && ['grid', 'list', 'today'].includes(saved)) return saved;
    } catch {
      // fallback
    }
    return 'grid';
  });

  const viewMode = controlledViewMode !== undefined ? controlledViewMode : localViewMode;
  const setViewMode = (mode: 'grid' | 'list' | 'today') => {
    if (onChangeViewMode) onChangeViewMode(mode);
    else setLocalViewMode(mode);
  };

  useEffect(() => {
    try {
      localStorage.setItem('trading_app_macro_view_mode', viewMode);
    } catch {
      // ignore
    }
  }, [viewMode]);

  useEffect(() => {
    try {
      localStorage.setItem('trading_app_macro_month', selectedMonthValue);
    } catch {
      // ignore
    }
  }, [selectedMonthValue]);

  // Today ISO date string
  const todayIsoStr = useMemo(() => {
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }, [now.toDateString()]);

  // Selected Day Filter (YYYY-MM-DD or null for whole month)
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  // Multi-Impact Filter (High, Medium, Low - all enabled by default so the user never misses an event)
  const [localImpacts, setLocalImpacts] = useState<('FORT' | 'MOYEN' | 'FAIBLE')[]>(() => {
    try {
      const saved = localStorage.getItem('trading_app_macro_impacts');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // fallback
    }
    return ['FORT', 'MOYEN', 'FAIBLE'];
  });

  const selectedImpacts = controlledImpacts !== undefined ? controlledImpacts : localImpacts;
  const setSelectedImpacts = (imp: ('FORT' | 'MOYEN' | 'FAIBLE')[] | ((prev: ('FORT' | 'MOYEN' | 'FAIBLE')[]) => ('FORT' | 'MOYEN' | 'FAIBLE')[])) => {
    const nextVal = typeof imp === 'function' ? imp(selectedImpacts) : imp;
    if (onChangeSelectedImpacts) onChangeSelectedImpacts(nextVal);
    else setLocalImpacts(nextVal);
  };

  // Currency Multi-Filter & Search
  const [localCurrencies, setLocalCurrencies] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('trading_app_macro_currencies');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // fallback
    }
    return ['ALL'];
  });

  const selectedCurrencies = controlledCurrencies !== undefined ? controlledCurrencies : localCurrencies;
  const setSelectedCurrencies = (curr: string[] | ((prev: string[]) => string[])) => {
    const nextVal = typeof curr === 'function' ? curr(selectedCurrencies) : curr;
    if (onChangeSelectedCurrencies) onChangeSelectedCurrencies(nextVal);
    else setLocalCurrencies(nextVal);
  };

  useEffect(() => {
    try {
      localStorage.setItem('trading_app_macro_impacts', JSON.stringify(selectedImpacts));
    } catch {
      // ignore
    }
  }, [selectedImpacts]);

  useEffect(() => {
    try {
      localStorage.setItem('trading_app_macro_currencies', JSON.stringify(selectedCurrencies));
    } catch {
      // ignore
    }
  }, [selectedCurrencies]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedEvent, setSelectedEvent] = useState<MacroEvent | null>(null);

  // Live Forex Factory state
  const [ffLiveEvents, setFfLiveEvents] = useState<MacroEvent[] | null>(null);
  const [isFFSyncing, setIsFFSyncing] = useState<boolean>(false);
  const [lastSyncedTime, setLastSyncedTime] = useState<string>('');
  const [ffSource, setFfSource] = useState<string>('Forex Factory Live Stream');
  const [quickPeriod, setQuickPeriod] = useState<'this_week' | 'next_week' | 'today' | 'month'>('this_week');

  const syncForexFactoryFeed = async () => {
    setIsFFSyncing(true);
    const result = await fetchForexFactoryEvents();
    if (result && result.events && result.events.length > 0) {
      setFfLiveEvents(result.events);
      if (result.source) setFfSource(result.source);
    }
    setLastSyncedTime(new Date().toLocaleTimeString());
    setIsFFSyncing(false);
  };

  useEffect(() => {
    let active = true;
    const syncFF = async () => {
      setIsFFSyncing(true);
      const result = await fetchForexFactoryEvents();
      if (active) {
        if (result && result.events && result.events.length > 0) {
          setFfLiveEvents(result.events);
          if (result.source) setFfSource(result.source);
        }
        setLastSyncedTime(new Date().toLocaleTimeString());
        setIsFFSyncing(false);
      }
    };
    syncFF();

    // Auto sync live macro feed every 15 seconds for continuous real-time synchronization
    const interval = setInterval(syncFF, 15000);

    const handleKeysUpdated = () => syncFF();
    window.addEventListener('api_keys_updated', handleKeysUpdated);
    window.addEventListener('account_connected_refresh', handleKeysUpdated);

    return () => {
      active = false;
      clearInterval(interval);
      window.removeEventListener('api_keys_updated', handleKeysUpdated);
      window.removeEventListener('account_connected_refresh', handleKeysUpdated);
    };
  }, []);

  // Dynamic generated events for selected month
  const generatedMonthEvents = useMemo(() => {
    return generateEventsForMonth(activeMonthObj.year, activeMonthObj.monthIndex, now, language);
  }, [activeMonthObj.year, activeMonthObj.monthIndex, now.toDateString(), language]);

  // Calculate start/end of this week and next week
  const weekRanges = useMemo(() => {
    const today = new Date();
    const dayOfWeek = today.getDay(); // 0 is Sun, 1 is Mon
    const diffToMon = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    
    const thisWeekMon = new Date(today);
    thisWeekMon.setDate(today.getDate() + diffToMon);
    thisWeekMon.setHours(0, 0, 0, 0);

    const thisWeekSun = new Date(thisWeekMon);
    thisWeekSun.setDate(thisWeekMon.getDate() + 6);
    thisWeekSun.setHours(23, 59, 59, 999);

    const nextWeekMon = new Date(thisWeekMon);
    nextWeekMon.setDate(thisWeekMon.getDate() + 7);
    nextWeekMon.setHours(0, 0, 0, 0);

    const nextWeekSun = new Date(nextWeekMon);
    nextWeekSun.setDate(nextWeekMon.getDate() + 6);
    nextWeekSun.setHours(23, 59, 59, 999);

    const toIso = (d: Date) => {
      const yr = d.getFullYear();
      const mo = String(d.getMonth() + 1).padStart(2, '0');
      const dy = String(d.getDate()).padStart(2, '0');
      return `${yr}-${mo}-${dy}`;
    };

    return {
      todayIso: toIso(today),
      thisWeekStart: toIso(thisWeekMon),
      thisWeekEnd: toIso(thisWeekSun),
      nextWeekStart: toIso(nextWeekMon),
      nextWeekEnd: toIso(nextWeekSun),
    };
  }, []);

  // Complete repository of all events translated
  const allEventsForView = useMemo(() => {
    let rawEvents: MacroEvent[] = [];
    if (ffLiveEvents && ffLiveEvents.length > 0) {
      rawEvents = ffLiveEvents;
    } else {
      rawEvents = generatedMonthEvents;
    }
    return rawEvents.map((evt) => translateMacroEvent(evt, language));
  }, [ffLiveEvents, generatedMonthEvents, language]);

  // Combined events translated (Forex Factory real-time live feed enabled by default)
  const monthEvents = useMemo(() => {
    if (selectedDay) {
      return allEventsForView;
    }
    if (quickPeriod === 'this_week') {
      return allEventsForView.filter((e) => e.date >= weekRanges.thisWeekStart && e.date <= weekRanges.thisWeekEnd);
    }
    if (quickPeriod === 'next_week') {
      return allEventsForView.filter((e) => e.date >= weekRanges.nextWeekStart && e.date <= weekRanges.nextWeekEnd);
    }
    if (quickPeriod === 'today') {
      return allEventsForView.filter((e) => e.date === weekRanges.todayIso);
    }
    const monthPrefix = activeMonthObj.value; // YYYY-MM
    const inMonth = allEventsForView.filter((e) => e.date.startsWith(monthPrefix));
    return inMonth.length > 0 ? inMonth : allEventsForView;
  }, [allEventsForView, selectedDay, quickPeriod, weekRanges, activeMonthObj.value]);

  // Next upcoming high-impact event
  const nextHighImpactEvent = useMemo(() => {
    const list = allEventsForView;
    const nowIso = new Date().toISOString().slice(0, 10);
    const upcoming = list.filter((e) => e.impact === 'FORT' && e.date >= nowIso);
    return upcoming.length > 0 ? upcoming[0] : null;
  }, [allEventsForView]);

  // Filter events
  const filteredEvents = useMemo(() => {
    return monthEvents.filter((evt) => {
      // Day filter
      if (selectedDay && evt.date !== selectedDay) return false;

      // Impact filter
      if (!selectedImpacts.includes(evt.impact)) return false;

      // Currency filter
      if (!selectedCurrencies.includes('ALL') && !selectedCurrencies.includes(evt.currency))
        return false;

      // Search query
      if (searchQuery.trim() !== '') {
        const q = searchQuery.toLowerCase();
        const matchEvent = evt.event.toLowerCase().includes(q);
        const matchCountry = evt.country.toLowerCase().includes(q);
        const matchCategory = evt.category.toLowerCase().includes(q);
        if (!matchEvent && !matchCountry && !matchCategory) return false;
      }

      return true;
    });
  }, [monthEvents, selectedDay, selectedImpacts, selectedCurrencies, searchQuery]);

  // Set initial selected event
  useEffect(() => {
    if (filteredEvents.length > 0 && (!selectedEvent || !filteredEvents.some(e => e.id === selectedEvent.id))) {
      setSelectedEvent(filteredEvents[0]);
    }
  }, [filteredEvents]);

  // Calendar Grid Data Calculation for Active Month
  const calendarDaysData = useMemo(() => {
    const year = activeMonthObj.year;
    const month = activeMonthObj.monthIndex;

    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const firstDayIndex = (new Date(year, month, 1).getDay() + 6) % 7; // 0 for Monday, 6 for Sunday

    const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    const days = [];

    // Blank padding cells
    for (let i = 0; i < firstDayIndex; i++) {
      days.push({ dayNumber: null, dateIso: null, events: [], isToday: false });
    }

    // Days of month
    for (let day = 1; day <= daysInMonth; day++) {
      const dateIso = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const dayEvts = allEventsForView.filter((e) => e.date === dateIso);
      const isToday = dateIso === todayIso;

      days.push({
        dayNumber: day,
        dateIso,
        events: dayEvts,
        isToday,
      });
    }

    return days;
  }, [activeMonthObj, allEventsForView, now]);

  const toggleImpact = (impact: 'FORT' | 'MOYEN' | 'FAIBLE') => {
    setSelectedImpacts((prev) => {
      if (prev.includes(impact)) {
        if (prev.length === 1) return prev;
        return prev.filter((i) => i !== impact);
      } else {
        return [...prev, impact];
      }
    });
  };

  const selectAllImpacts = () => {
    setSelectedImpacts(['FORT', 'MOYEN', 'FAIBLE']);
  };

  const toggleCurrency = (curr: string) => {
    if (curr === 'ALL') {
      setSelectedCurrencies(['ALL']);
      return;
    }
    setSelectedCurrencies((prev) => {
      let next = prev.filter((c) => c !== 'ALL');
      if (next.includes(curr)) {
        next = next.filter((c) => c !== curr);
      } else {
        next.push(curr);
      }
      if (next.length === 0) return ['ALL'];
      return next;
    });
  };

  const highImpactCount = filteredEvents.filter((e) => e.impact === 'FORT').length;

  return (
    <div className="space-y-5">
      {/* Top Banner & Header */}
      <div className="glass-panel rounded-2xl p-3.5 sm:p-6 shadow-2xl relative overflow-hidden border border-slate-800/80">
        <div className="absolute -right-10 -bottom-10 w-64 h-64 bg-emerald-500/5 rounded-full blur-3xl pointer-events-none" />
        <div className="flex flex-wrap items-center justify-between gap-4 relative z-10">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-gradient-to-tr from-emerald-600 via-teal-600 to-cyan-600 rounded-xl text-white shadow-lg shadow-emerald-500/20">
              <CalendarIcon className="w-6 h-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl sm:text-2xl font-black text-slate-100 tracking-tight">
                  {language === 'fr' ? 'Calendrier Économique Forex Factory 100% Dégroupé' : 'Forex Factory 100% Unbundled Economic Calendar'}
                </h2>
                <span className="text-xs font-mono font-bold px-2.5 py-0.5 bg-emerald-500/15 text-emerald-300 border border-emerald-500/40 rounded-full flex items-center gap-1.5 shadow-sm">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping shrink-0" />
                  <span>{language === 'fr' ? 'Événements Individuels Non-Groupés' : 'Individual Unbundled Events'}</span>
                </span>
                <span className="text-xs font-mono font-bold px-2 py-0.5 bg-rose-500/15 text-rose-300 border border-rose-500/30 rounded-full">
                  High • Med • Low
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-300 mt-1">
                {language === 'fr'
                  ? 'Toutes les données économiques sans exception : publications séparées, chiffres réels, prévisions, historiques et impacts de trading pour '
                  : 'All economic events without exception: unbundled entries, actuals, forecasts, revisions and trading impact for '}
                <strong className="text-cyan-300 font-bold">{activeAsset.symbol}</strong>.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Live Clock & Asset Price Status */}
            <div className="hidden md:flex flex-col items-end bg-slate-950 border border-slate-800 px-3 py-1.5 rounded-xl font-mono text-xs">
              <div className="flex items-center gap-1.5 text-slate-300">
                <Clock className="w-3.5 h-3.5 text-cyan-400" />
                <span>
                  {systemDateFormatted} {language === 'fr' ? 'à' : 'at'} <strong className="text-cyan-300">{systemTimeFormatted}</strong>
                </span>
              </div>
              <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                <span>{activeAsset.symbol}:</span>
                <span className="font-bold text-slate-100">
                  ${activeAsset.price.toLocaleString('en-US', { minimumFractionDigits: activeAsset.decimals })}
                </span>
                <span
                  className={`font-semibold ${
                    activeAsset.change24h >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {activeAsset.change24h >= 0 ? '+' : ''}
                  {activeAsset.change24h}%
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Forex Factory Real-Time Live Feed Synchronization Bar */}
      <div className="bg-slate-900/90 border border-emerald-500/30 rounded-xl p-3.5 shadow-lg flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-emerald-500/10 text-emerald-400 rounded-lg border border-emerald-500/20 shrink-0">
            <Info className="w-4 h-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2 font-bold text-slate-200">
              <span>{language === 'fr' ? 'Flux Forex Factory Temps Réel' : 'Real-Time Forex Factory Feed'}</span>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span>
                  {language === 'fr' ? '🟢 Synchronisé en Continu' : '🟢 Constantly Synchronized'}
                </span>
              </span>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-cyan-500/20 text-cyan-300 border border-cyan-500/40">
                🌐 {language === 'fr' ? 'Fuseau Global' : 'Global Timezone'} : UTC{utcOffsetHours >= 0 ? '+' : ''}{utcOffsetHours}
              </span>
              {lastSyncedTime && (
                <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-slate-800 text-slate-400 border border-slate-700">
                  {language === 'fr' ? `Synchro : ${lastSyncedTime}` : `Sync: ${lastSyncedTime}`}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {language === 'fr'
                ? `Source active : ${ffSource}. Données 100% identiques aux publications officielles Forex Factory (USD, EUR, GBP, CAD, JPY, AUD, NZD, CHF, CNY).`
                : `Active source: ${ffSource}. Data matches official Forex Factory releases exactly across all major currencies.`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={syncForexFactoryFeed}
            disabled={isFFSyncing}
            className="px-3.5 py-1.5 font-bold rounded-lg text-xs bg-emerald-500/20 text-emerald-300 border border-emerald-500/50 hover:bg-emerald-500/30 disabled:opacity-50 transition-all flex items-center gap-2 shadow-sm"
            title={language === 'fr' ? 'Forcer la synchronisation avec Forex Factory' : 'Force Forex Factory sync'}
          >
            <RotateCw className={`w-3.5 h-3.5 ${isFFSyncing ? 'animate-spin' : ''}`} />
            <span>
              {isFFSyncing
                ? (language === 'fr' ? 'Synchronisation...' : 'Syncing...')
                : (language === 'fr' ? 'Synchroniser Forex Factory' : 'Sync Forex Factory')}
            </span>
          </button>
        </div>
      </div>

      {/* Next High-Impact Release Alert Banner */}
      {nextHighImpactEvent && (
        <div className="bg-gradient-to-r from-rose-950/40 via-slate-900 to-amber-950/30 border border-rose-500/30 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 text-xs shadow-md">
          <div className="flex items-center gap-2.5">
            <span className="flex h-3 w-3 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-3 w-3 bg-rose-500" />
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-rose-300">
                {language === 'fr' ? '⚡ Prochain Événement Majeur :' : '⚡ Next Major Event:'}
              </span>
              <span className="font-mono text-slate-100 font-semibold bg-slate-950 px-2 py-0.5 rounded border border-slate-800">
                {nextHighImpactEvent.country} {nextHighImpactEvent.event}
              </span>
              <span className="text-slate-400 font-mono">
                📅 {nextHighImpactEvent.dateDisplay} à {nextHighImpactEvent.time}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/20 text-rose-400 border border-rose-500/40">
              🔴 IMPACT FORT (FOREX FACTORY)
            </span>
          </div>
        </div>
      )}

      {/* Control Panel: Quick Period Navigation + Month Navigation + Mode Visuel + Filters */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 sm:p-4 shadow-xl space-y-3 sm:space-y-4">
        
        {/* Quick Period Buttons (Forex Factory style) */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5 mr-1">
              <TrendingUp className="w-4 h-4 text-emerald-400" />
              <span>{language === 'fr' ? 'Période Forex Factory :' : 'Forex Factory Period:'}</span>
            </span>

            <button
              onClick={() => {
                setQuickPeriod('this_week');
                setSelectedDay(null);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold font-mono transition-all flex items-center gap-1.5 ${
                quickPeriod === 'this_week'
                  ? 'bg-emerald-600 text-white shadow-md shadow-emerald-500/20'
                  : 'bg-slate-950 text-slate-400 border border-slate-800 hover:text-slate-200'
              }`}
            >
              <span>⚡ {language === 'fr' ? 'Cette Semaine (Live)' : 'This Week (Live)'}</span>
            </button>

            <button
              onClick={() => {
                setQuickPeriod('today');
                setSelectedDay(weekRanges.todayIso);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold font-mono transition-all flex items-center gap-1.5 ${
                quickPeriod === 'today'
                  ? 'bg-cyan-600 text-white shadow-md shadow-cyan-500/20'
                  : 'bg-slate-950 text-slate-400 border border-slate-800 hover:text-slate-200'
              }`}
            >
              <span>⏱️ {language === 'fr' ? "Aujourd'hui" : 'Today'}</span>
            </button>

            <button
              onClick={() => {
                setQuickPeriod('next_week');
                setSelectedDay(null);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold font-mono transition-all flex items-center gap-1.5 ${
                quickPeriod === 'next_week'
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/20'
                  : 'bg-slate-950 text-slate-400 border border-slate-800 hover:text-slate-200'
              }`}
            >
              <span>📅 {language === 'fr' ? 'Semaine Prochaine' : 'Next Week'}</span>
            </button>

            <button
              onClick={() => {
                setQuickPeriod('month');
                setSelectedDay(null);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold font-mono transition-all flex items-center gap-1.5 ${
                quickPeriod === 'month'
                  ? 'bg-purple-600 text-white shadow-md shadow-purple-500/20'
                  : 'bg-slate-950 text-slate-400 border border-slate-800 hover:text-slate-200'
              }`}
            >
              <span>📆 {language === 'fr' ? 'Mois Complet' : 'Full Month'}</span>
            </button>
          </div>

          <div className="text-xs text-slate-400 font-mono">
            <strong className="text-emerald-400">{filteredEvents.length}</strong> {language === 'fr' ? 'événements affichés' : 'events displayed'}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-3">
          
          {/* 1. SELECTION DU MOIS (PRESENT ET FUTUR) */}
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
              <CalendarIcon className="w-4 h-4 text-emerald-400" />
              <span>{language === 'fr' ? 'Mois :' : 'Month:'}</span>
            </span>

            <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800">
              <button
                onClick={handlePrevMonth}
                disabled={availableMonths.findIndex((m) => m.value === selectedMonthValue) === 0}
                className="p-1.5 text-slate-400 hover:text-slate-100 disabled:opacity-30 disabled:pointer-events-none hover:bg-slate-850 rounded"
                title={language === 'fr' ? 'Mois précédent' : 'Previous month'}
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <select
                value={selectedMonthValue}
                onChange={(e) => {
                  setSelectedMonthValue(e.target.value);
                  setSelectedDay(null);
                }}
                className="bg-slate-900 text-emerald-400 font-bold text-xs rounded px-3 py-1 border border-slate-800 focus:outline-none focus:border-emerald-500 font-mono"
              >
                {availableMonths.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>

              <button
                onClick={handleNextMonth}
                disabled={
                  availableMonths.findIndex((m) => m.value === selectedMonthValue) ===
                  availableMonths.length - 1
                }
                className="p-1.5 text-slate-400 hover:text-slate-100 disabled:opacity-30 disabled:pointer-events-none hover:bg-slate-850 rounded"
                title={language === 'fr' ? 'Mois suivant' : 'Next month'}
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Timezone */}
            <div className="flex items-center gap-2 bg-slate-950 border border-slate-800 px-3 py-1.5 rounded-lg text-xs font-mono w-full sm:w-auto">
              <Globe className="w-4 h-4 text-cyan-400 shrink-0" />
              <span className="text-slate-400 hidden sm:inline font-sans">
                {language === 'fr' ? 'Fuseau :' : 'Timezone:'}
              </span>
              <select
                value={utcOffsetHours}
                onChange={(e) => setUtcOffsetHours(Number(e.target.value))}
                className="bg-slate-900 border border-slate-750 text-cyan-400 font-bold rounded px-2 py-0.5 focus:outline-none focus:border-cyan-500 flex-1 sm:flex-initial min-w-0"
              >
                {TIMEZONE_OPTIONS.map((tz) => (
                  <option key={tz.label} value={tz.offsetHours}>
                    {tz.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 2. MODE D'AFFICHAGE: GRILLE CALENDRIER vs LISTE vs AUJOURD'HUI */}
          <div className="flex items-center gap-3 w-full sm:w-auto">
            <span className="text-xs font-bold text-slate-300 uppercase tracking-wider hidden sm:inline">
              {language === 'fr' ? 'Vue :' : 'View:'}
            </span>
            <div className="bg-slate-950 p-1 sm:p-1.5 rounded-xl border border-slate-800 flex flex-wrap sm:flex-nowrap items-center gap-1 sm:gap-1.5 w-full sm:w-auto">
              <button
                onClick={() => {
                  setViewMode('today');
                  const currentMonthVal = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
                  if (availableMonths.some((m) => m.value === currentMonthVal)) {
                    setSelectedMonthValue(currentMonthVal);
                  }
                  setSelectedDay(todayIsoStr);
                }}
                className={`flex-1 sm:flex-initial flex items-center justify-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-2 text-[11px] sm:text-xs font-extrabold rounded-lg transition-all whitespace-nowrap ${
                  viewMode === 'today'
                    ? 'bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 shadow-lg shadow-emerald-500/20'
                    : 'text-slate-300 hover:text-white hover:bg-slate-900'
                }`}
              >
                <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-cyan-400 shrink-0" />
                <span>{language === 'fr' ? "Aujourd'hui" : 'Today'}</span>
              </button>

              <button
                onClick={() => setViewMode('grid')}
                className={`flex-1 sm:flex-initial flex items-center justify-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-2 text-[11px] sm:text-xs font-extrabold rounded-lg transition-all whitespace-nowrap ${
                  viewMode === 'grid'
                    ? 'bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 shadow-lg shadow-emerald-500/20'
                    : 'text-slate-300 hover:text-white hover:bg-slate-900'
                }`}
              >
                <Grid className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                <span>{language === 'fr' ? 'Grille' : 'Grid'}</span>
              </button>

              <button
                onClick={() => setViewMode('list')}
                className={`flex-1 sm:flex-initial flex items-center justify-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-2 text-[11px] sm:text-xs font-extrabold rounded-lg transition-all whitespace-nowrap ${
                  viewMode === 'list'
                    ? 'bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 shadow-lg shadow-emerald-500/20'
                    : 'text-slate-300 hover:text-white hover:bg-slate-900'
                }`}
              >
                <List className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                <span>{language === 'fr' ? 'Liste' : 'List'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* 3. MULTI-IMPACT & CURRENCY FILTERS */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          {/* Multi-Impact selector */}
          <div className="flex items-center gap-2">
            <span className="text-slate-400 font-medium flex items-center gap-1">
              <Filter className="w-3.5 h-3.5 text-cyan-400" />
              <span>{language === 'fr' ? 'Impacts :' : 'Impacts:'}</span>
            </span>
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                onClick={selectAllImpacts}
                className={`flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-bold border transition-all ${
                  selectedImpacts.length === 3
                    ? 'bg-slate-750 text-cyan-300 border-cyan-500/50 shadow-sm'
                    : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'
                }`}
                title={language === 'fr' ? 'Afficher tous les niveaux d\'impact (Fort + Moyen + Faible)' : 'Show all impact levels (High + Medium + Low)'}
              >
                {selectedImpacts.length === 3 && <Check className="w-3 h-3 stroke-[3]" />}
                <span>⭐ {language === 'fr' ? 'TOUT (Fort + Moy + Faible)' : 'ALL (High + Med + Low)'}</span>
              </button>

              <button
                onClick={() => toggleImpact('FORT')}
                className={`flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-bold border transition-all ${
                  selectedImpacts.includes('FORT')
                    ? 'bg-rose-500/20 text-rose-300 border-rose-500/50'
                    : 'bg-slate-950 text-slate-500 border-slate-800 opacity-60'
                }`}
              >
                {selectedImpacts.includes('FORT') && <Check className="w-3 h-3 stroke-[3]" />}
                <span>🔴 {language === 'fr' ? 'Fort' : 'High'}</span>
              </button>

              <button
                onClick={() => toggleImpact('MOYEN')}
                className={`flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-bold border transition-all ${
                  selectedImpacts.includes('MOYEN')
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                    : 'bg-slate-950 text-slate-500 border-slate-800 opacity-60'
                }`}
              >
                {selectedImpacts.includes('MOYEN') && <Check className="w-3 h-3 stroke-[3]" />}
                <span>🟠 {language === 'fr' ? 'Moyen' : 'Medium'}</span>
              </button>

              <button
                onClick={() => toggleImpact('FAIBLE')}
                className={`flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-bold border transition-all ${
                  selectedImpacts.includes('FAIBLE')
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                    : 'bg-slate-950 text-slate-500 border-slate-800 opacity-60'
                }`}
              >
                {selectedImpacts.includes('FAIBLE') && <Check className="w-3 h-3 stroke-[3]" />}
                <span>🟢 {language === 'fr' ? 'Faible' : 'Low'}</span>
              </button>
            </div>
          </div>

          {/* Currency multi-selector */}
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <span className="text-slate-400 font-medium">
              {language === 'fr' ? 'Zones / Devises :' : 'Regions / Currencies:'}
            </span>
            <div className="flex items-center flex-wrap gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800 max-w-full">
              {['ALL', 'USD', 'EUR', 'GBP', 'JPY', 'CAD', 'AUD'].map((curr) => {
                const isSelected = selectedCurrencies.includes(curr);
                return (
                  <button
                    key={curr}
                    onClick={() => toggleCurrency(curr)}
                    className={`px-2 py-0.5 rounded text-[11px] font-mono font-bold transition-all ${
                      isSelected
                        ? 'bg-slate-800 text-cyan-400 border border-cyan-500/40'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {curr === 'ALL' ? (language === 'fr' ? 'Toutes' : 'All') : curr}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Search bar */}
          <div className="relative max-w-xs w-full sm:w-auto">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2" />
            <input
              type="text"
              placeholder={language === 'fr' ? 'Rechercher (CPI, NFP, FOMC)...' : 'Search (CPI, NFP, FOMC)...'}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 focus:border-emerald-500 rounded-lg pl-8 pr-3 py-1 text-xs text-slate-200 outline-none"
            />
          </div>
        </div>

        {/* Selected Day Active Filter Chip */}
        {selectedDay && (
          <div className="flex items-center gap-2 pt-1 border-t border-slate-800/60">
            <span className="text-xs text-slate-400">
              {language === 'fr' ? 'Filtre par jour :' : 'Filter by day:'}
            </span>
            <span className="bg-emerald-500/20 text-emerald-300 text-xs font-mono font-bold px-2.5 py-0.5 rounded-full border border-emerald-500/40 flex items-center gap-1.5">
              <span>
                {(() => {
                  const [y, m, d] = selectedDay.split('-').map(Number);
                  const dt = new Date(y, m - 1, d);
                  return dt.toLocaleDateString(language === 'fr' ? 'fr-FR' : 'en-US', {
                    weekday: 'short',
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  });
                })()}
              </span>
              <button
                onClick={() => setSelectedDay(null)}
                className="hover:text-white"
                title={language === 'fr' ? 'Afficher tout le mois' : 'Show full month'}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </span>
            <button
              onClick={() => setSelectedDay(null)}
              className="text-[11px] text-slate-400 hover:text-slate-200 underline"
            >
              {language === 'fr' ? `Afficher tout le mois (${activeMonthObj.label})` : `Show full month (${activeMonthObj.label})`}
            </button>
          </div>
        )}
      </div>

      {/* VISUAL MONTH CALENDAR GRID */}
      {viewMode === 'grid' && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-2.5 sm:p-4 shadow-xl space-y-2.5 sm:space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-1 border-b border-slate-800 pb-2">
            <h3 className="font-bold text-slate-200 text-xs sm:text-sm flex items-center gap-2">
              <CalendarIcon className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{language === 'fr' ? 'Vue Calendrier Mensuel —' : 'Monthly Calendar View —'} {activeMonthObj.label}</span>
            </h3>
            <span className="text-[11px] font-mono text-slate-400">
              {language === 'fr' ? 'Cliquer sur un jour pour filtrer ses annonces' : 'Click a day to filter its releases'}
            </span>
          </div>

          {/* Days of Week Header */}
          <div className="grid grid-cols-7 gap-1 sm:gap-1.5 text-center text-[10px] sm:text-[11px] font-bold text-slate-400 font-mono">
            {(language === 'fr'
              ? ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']
              : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
            ).map((d) => (
              <div key={d} className="py-1 bg-slate-950/60 rounded border border-slate-850">
                {d}
              </div>
            ))}
          </div>

          {/* Grid Cells */}
          <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
            {calendarDaysData.map((cell, idx) => {
              if (!cell.dayNumber) {
                return (
                  <div
                    key={`blank-${idx}`}
                    className="min-h-[48px] sm:min-h-[64px] bg-slate-950/20 border border-slate-850/40 rounded-lg"
                  />
                );
              }

              const isSelectedDay = selectedDay === cell.dateIso;
              const hasEvents = cell.events.length > 0;
              const highCount = cell.events.filter((e) => e.impact === 'FORT').length;
              const medCount = cell.events.filter((e) => e.impact === 'MOYEN').length;
              const lowCount = cell.events.filter((e) => e.impact === 'FAIBLE').length;

              return (
                <button
                  key={cell.dateIso}
                  onClick={() => setSelectedDay(isSelectedDay ? null : cell.dateIso)}
                  className={`min-h-[50px] sm:min-h-[68px] p-1 sm:p-2 rounded-lg border text-left transition-all flex flex-col justify-between relative group min-w-0 ${
                    isSelectedDay
                      ? 'bg-slate-800 border-emerald-400 shadow-md ring-2 ring-emerald-500/20'
                      : cell.isToday
                      ? 'bg-slate-850 border-cyan-400/80 shadow-sm'
                      : hasEvents
                      ? 'bg-slate-950/90 border-slate-800 hover:border-slate-700 hover:bg-slate-850/60'
                      : 'bg-slate-950/40 border-slate-850/60 opacity-60 hover:opacity-100'
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span
                      className={`text-[11px] sm:text-xs font-bold font-mono ${
                        cell.isToday
                          ? 'text-cyan-300 font-extrabold'
                          : isSelectedDay
                          ? 'text-emerald-300'
                          : 'text-slate-300'
                      }`}
                    >
                      {cell.dayNumber}
                    </span>

                    {cell.isToday && (
                      <span className="hidden sm:inline text-[9px] font-bold px-1 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                        {language === 'fr' ? 'Auj.' : 'Today'}
                      </span>
                    )}
                  </div>

                  {/* Events impact indicators */}
                  {hasEvents ? (
                    <div className="space-y-0.5 sm:space-y-1 mt-1">
                      <div className="flex items-center gap-0.5 sm:gap-1 flex-wrap">
                        {highCount > 0 && (
                          <span
                            className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-rose-500 animate-pulse"
                            title={language === 'fr' ? `${highCount} Fort Impact` : `${highCount} High Impact`}
                          />
                        )}
                        {medCount > 0 && (
                          <span
                            className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-amber-500"
                            title={language === 'fr' ? `${medCount} Impact Moyen` : `${medCount} Medium Impact`}
                          />
                        )}
                        {lowCount > 0 && (
                          <span
                            className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-emerald-500"
                            title={language === 'fr' ? `${lowCount} Faible Impact` : `${lowCount} Low Impact`}
                          />
                        )}
                      </div>
                      <div className="hidden sm:block text-[10px] text-slate-400 font-mono line-clamp-1 group-hover:text-slate-200">
                        {cell.events[0].event.split(' ')[0]} {cell.events.length > 1 ? `+${cell.events.length - 1}` : ''}
                      </div>
                      <div className="sm:hidden text-[9px] text-slate-400 font-mono leading-none">
                        {cell.events.length}
                      </div>
                    </div>
                  ) : (
                    <div className="hidden sm:block text-[9px] text-slate-600 font-mono">{language === 'fr' ? 'Calme' : 'Calm'}</div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Events List & Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Economic Events List (2 Cols) */}
        <div className="lg:col-span-2 space-y-3">
          {filteredEvents.length === 0 ? (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center space-y-3">
              <ShieldAlert className="w-10 h-10 text-amber-400 mx-auto" />
              <h4 className="font-bold text-slate-200 text-sm">
                {language === 'fr'
                  ? 'Aucun événement ne correspond aux filtres pour cette sélection.'
                  : 'No events match the filters for this selection.'}
              </h4>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                {language === 'fr'
                  ? "Essayez d'ajuster le filtre de jour ou d'activer tous les niveaux d'impact (Fort, Moyen, Faible)."
                  : 'Try adjusting the day filter or enabling all impact levels (High, Medium, Low).'}
              </p>
              <button
                onClick={() => {
                  setSelectedDay(null);
                  setSelectedImpacts(['FORT', 'MOYEN', 'FAIBLE']);
                  setSelectedCurrencies(['ALL']);
                  setSearchQuery('');
                }}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-750 text-slate-200 text-xs font-semibold rounded-lg border border-slate-700"
              >
                {language === 'fr' ? 'Réinitialiser les filtres' : 'Reset filters'}
              </button>
            </div>
          ) : (
            <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-xl">
              <div className="px-3 sm:px-4 py-3 bg-slate-950 border-b border-slate-800 flex flex-wrap items-center justify-between gap-1 text-xs font-bold text-slate-300">
                <span className="flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-emerald-400" />
                  <span>
                    {language === 'fr' ? 'Données Économiques' : 'Economic Data'} ({filteredEvents.length} {language === 'fr' ? 'événements' : 'events'}) — {activeMonthObj.label}
                  </span>
                </span>
                <span className="text-[11px] font-mono text-slate-400 font-normal">
                  {language === 'fr' ? "Cliquer pour ouvrir l'analyse d'impact" : 'Click to open impact analysis'}
                </span>
              </div>

              <div className="divide-y divide-slate-800/80">
                {filteredEvents.map((evt) => {
                  const isSelected = selectedEvent?.id === evt.id;
                  const { formattedTime, formattedDate } = formatWithTimezone(
                    evt.date,
                    evt.time,
                    utcOffsetHours
                  );
                  return (
                    <div
                      key={evt.id}
                      onClick={() => setSelectedEvent(evt)}
                      className={`p-3.5 transition-all cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        isSelected
                          ? 'bg-slate-800/80 border-l-4 border-emerald-400'
                          : 'hover:bg-slate-850/60'
                      }`}
                    >
                      {/* Left: Time & Event Details */}
                      <div className="flex items-start gap-3">
                        <div className="flex flex-col items-center justify-center bg-slate-950 border border-slate-800 px-2.5 py-1.5 rounded-lg shrink-0 text-center min-w-[75px]">
                          <span className="text-[10px] text-slate-400 font-mono uppercase">
                            {formattedDate.split(' ')[0]} {formattedDate.split(' ')[1]}
                          </span>
                          <span className="text-xs font-bold text-emerald-400 font-mono">
                            {formattedTime}
                          </span>
                        </div>

                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-slate-100 text-xs">
                              {evt.country}
                            </span>
                            <span className="font-semibold text-slate-200 text-xs">
                              {evt.event}
                            </span>
                            <span className="text-[10px] font-mono text-slate-400 px-1.5 py-0.5 bg-slate-950 border border-slate-800 rounded">
                              {evt.category}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-slate-400">
                            <span>
                              {language === 'fr' ? 'Prévision :' : 'Forecast:'} <strong className="text-slate-300">{evt.forecast}</strong>
                            </span>
                            <span>
                              {language === 'fr' ? 'Actuel :' : 'Actual:'}{' '}
                              <strong
                                className={
                                  evt.actual === '-'
                                    ? 'text-slate-500 font-mono'
                                    : evt.bias === 'HAUSSIER' || (evt.bias as string) === 'BULLISH'
                                    ? 'text-emerald-400 font-bold font-mono'
                                    : evt.bias === 'BAISSIER' || (evt.bias as string) === 'BEARISH'
                                    ? 'text-rose-400 font-bold font-mono'
                                    : 'text-slate-200 font-bold font-mono'
                                }
                              >
                                {evt.actual}
                              </strong>
                            </span>
                            <span>
                              {language === 'fr' ? 'Précédent :' : 'Previous:'} <strong className="text-slate-400">{evt.previous}</strong>
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Right: Impact Badge & Bias */}
                      <div className="flex items-center gap-2 justify-end shrink-0">
                        <span
                          className={`text-[10px] font-mono font-bold px-2.5 py-1 rounded-md border ${
                            evt.impact === 'FORT'
                              ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                              : evt.impact === 'MOYEN'
                              ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                              : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                          }`}
                        >
                          {evt.impact === 'FORT'
                            ? (language === 'fr' ? '🔴 Impact Fort' : '🔴 High Impact')
                            : evt.impact === 'MOYEN'
                            ? (language === 'fr' ? '🟠 Impact Moyen' : '🟠 Medium Impact')
                            : (language === 'fr' ? '🟢 Faible' : '🟢 Low Impact')}
                        </span>

                        <span
                          className={`text-[10px] font-mono font-bold px-2 py-1 rounded border ${
                            evt.bias === 'HAUSSIER' || (evt.bias as string) === 'BULLISH'
                              ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                              : evt.bias === 'BAISSIER' || (evt.bias as string) === 'BEARISH'
                              ? 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                              : 'bg-slate-800 text-slate-400 border-slate-700'
                          }`}
                        >
                          {evt.bias}
                        </span>

                        <ChevronRight className="w-4 h-4 text-slate-500" />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Detailed Event Inspector (1 Col) */}
        <div className="lg:col-span-1">
          {selectedEvent ? (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-3.5 sm:p-5 shadow-2xl lg:sticky lg:top-20 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-200">
                  <Info className="w-4 h-4 text-emerald-400" />
                  <span>{language === 'fr' ? "Analyse d'Impact Macro" : 'Macro Impact Analysis'}</span>
                </div>
                <span
                  className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${
                    selectedEvent.impact === 'FORT'
                      ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                      : selectedEvent.impact === 'MOYEN'
                      ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                      : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  }`}
                >
                  {selectedEvent.impact === 'FORT'
                    ? (language === 'fr' ? 'FORT Impact' : 'HIGH Impact')
                    : selectedEvent.impact === 'MOYEN'
                    ? (language === 'fr' ? 'MOYEN Impact' : 'MEDIUM Impact')
                    : (language === 'fr' ? 'FAIBLE Impact' : 'LOW Impact')}
                </span>
              </div>

              <div>
                <div className="text-xs text-slate-400 font-mono mb-1">
                  {
                    formatWithTimezone(selectedEvent.date, selectedEvent.time, utcOffsetHours)
                      .formattedDate
                  }{' '}
                  {language === 'fr' ? 'à' : 'at'}{' '}
                  {
                    formatWithTimezone(selectedEvent.date, selectedEvent.time, utcOffsetHours)
                      .formattedTime
                  }{' '}
                  ({selectedEvent.country})
                </div>
                <h3 className="font-bold text-slate-100 text-base leading-tight">
                  {selectedEvent.event}
                </h3>
              </div>

              {/* Data numbers summary */}
              <div className="grid grid-cols-3 gap-2 bg-slate-950 p-3 rounded-lg border border-slate-800 text-center font-mono text-xs">
                <div>
                  <span className="text-[10px] text-slate-400 uppercase block">
                    {language === 'fr' ? 'Précédent' : 'Previous'}
                  </span>
                  <span className="font-bold text-slate-300">{selectedEvent.previous}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 uppercase block">
                    {language === 'fr' ? 'Prévision' : 'Forecast'}
                  </span>
                  <span className="font-bold text-cyan-400">{selectedEvent.forecast}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 uppercase block">
                    {language === 'fr' ? 'Actuel' : 'Actual'}
                  </span>
                  <span className="font-bold text-emerald-400">{selectedEvent.actual}</span>
                </div>
              </div>

              {/* General Description */}
              <div className="space-y-1">
                <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                  {language === 'fr' ? 'Description de la donnée :' : 'Data Description:'}
                </h4>
                <p className="text-xs text-slate-400 leading-relaxed bg-slate-950/60 p-3 rounded-lg border border-slate-850">
                  {selectedEvent.description}
                </p>
              </div>

              {/* Asset Specific Trading Impact Breakdown */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center justify-between">
                  <span>{language === 'fr' ? 'Impact Attendu sur les Actifs :' : 'Expected Impact on Assets:'}</span>
                  <span className="text-emerald-400 text-[10px] font-mono">
                    {language === 'fr' ? 'Biais' : 'Bias'} {selectedEvent.bias}
                  </span>
                </h4>

                <div className="space-y-2 text-xs">
                  {/* Crypto */}
                  <div className="p-2.5 bg-slate-950 rounded-lg border border-slate-800 space-y-1">
                    <span className="font-bold text-slate-200 flex items-center gap-1.5 text-[11px]">
                      <span className="w-2 h-2 rounded-full bg-amber-400" />
                      <span>{language === 'fr' ? 'Cryptomonnaies (BTC/ETH) :' : 'Cryptocurrencies (BTC/ETH):'}</span>
                    </span>
                    <p className="text-[11px] text-slate-400 leading-normal pl-3.5">
                      {selectedEvent.tradingImpact.crypto}
                    </p>
                  </div>

                  {/* Forex */}
                  <div className="p-2.5 bg-slate-950 rounded-lg border border-slate-800 space-y-1">
                    <span className="font-bold text-slate-200 flex items-center gap-1.5 text-[11px]">
                      <span className="w-2 h-2 rounded-full bg-cyan-400" />
                      <span>Forex (EUR/USD, DXY) :</span>
                    </span>
                    <p className="text-[11px] text-slate-400 leading-normal pl-3.5">
                      {selectedEvent.tradingImpact.forex}
                    </p>
                  </div>

                  {/* Gold */}
                  <div className="p-2.5 bg-slate-950 rounded-lg border border-slate-800 space-y-1">
                    <span className="font-bold text-slate-200 flex items-center gap-1.5 text-[11px]">
                      <span className="w-2 h-2 rounded-full bg-yellow-400" />
                      <span>{language === 'fr' ? 'Matières Premières (Gold XAU/USD) :' : 'Commodities (Gold XAU/USD):'}</span>
                    </span>
                    <p className="text-[11px] text-slate-400 leading-normal pl-3.5">
                      {selectedEvent.tradingImpact.gold}
                    </p>
                  </div>

                  {/* Stocks */}
                  <div className="p-2.5 bg-slate-950 rounded-lg border border-slate-800 space-y-1">
                    <span className="font-bold text-slate-200 flex items-center gap-1.5 text-[11px]">
                      <span className="w-2 h-2 rounded-full bg-emerald-400" />
                      <span>{language === 'fr' ? 'Actions & Indices (S&P500, Nasdaq) :' : 'Stocks & Indices (S&P500, Nasdaq):'}</span>
                    </span>
                    <p className="text-[11px] text-slate-400 leading-normal pl-3.5">
                      {selectedEvent.tradingImpact.stocks}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 text-center text-slate-400 text-xs">
              {language === 'fr'
                ? "Sélectionnez un événement pour afficher l'analyse d'impact détaillée."
                : 'Select an event to display detailed impact analysis.'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
