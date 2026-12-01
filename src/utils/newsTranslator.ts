import { NewsItem } from '../types';

/**
 * Universal financial news translator for FR / EN
 */

// Dictionary for common headline translations (EN <-> FR)
const HEADLINE_DICTIONARY: Array<{ en: RegExp | string; fr: string }> = [
  // Forex Factory / General NFP & Employment
  { en: /Official NFP Employment Report & US Unemployment Rate/i, fr: "Rapport Officiel Emploi NFP & Taux de Chômage US" },
  { en: /Non-Farm Payrolls & Unemployment Rate/i, fr: "Créations d'emplois Non-Agricoles (NFP) & Taux de Chômage" },
  { en: /JOLTS Job Openings/i, fr: "Rapport JOLTS - Offres d'Emploi" },
  { en: /ADP Private Employment Report/i, fr: "Rapport ADP Emploi Privé" },
  { en: /Weekly Unemployment Claims/i, fr: "Inscriptions Hebdomadaires au Chômage" },
  
  // Inflation & Central Banks
  { en: /Consumer Price Index \(CPI/i, fr: "Indice des Prix à la Consommation (IPC" },
  { en: /Producer Price Index \(PPI/i, fr: "Indice des Prix à la Production (IPP" },
  { en: /Core PCE Price Index/i, fr: "Indice des Prix Core PCE" },
  { en: /FOMC Interest Rate Decision/i, fr: "Décision de Taux de la FOMC / Fed" },
  { en: /Fed Rate Decision & Press Conference/i, fr: "Décision de Taux de la Fed & Conférence de Presse" },
  { en: /ECB Rate Decision & Press Conference/i, fr: "Décision de Taux de la BCE & Conférence de Presse" },
  { en: /Bank of Canada Rate Decision/i, fr: "Décision de Taux de la Banque du Canada (BOC)" },
  { en: /Bank of Japan Rate Decision/i, fr: "Décision de Taux de la Banque du Japon (BOJ)" },
  { en: /Reserve Bank of Australia/i, fr: "Banque d'Australie (RBA)" },
  
  // GDP & Growth
  { en: /Advance GDP/i, fr: "PIB Trimestriel (Estimation Avancée)" },
  { en: /Retail Sales/i, fr: "Ventes au Détail" },
  { en: /ISM Manufacturing PMI/i, fr: "Indice ISM Manufacturier US" },
  { en: /ISM Services PMI/i, fr: "Indice ISM Services US" },

  // General Market Phrases
  { en: /surges as tech stocks rally/i, fr: "en forte hausse portée par le rebond des valeurs technologiques" },
  { en: /hits all-time high/i, fr: "atteint un nouveau sommet historique" },
  { en: /breaks out above resistance/i, fr: "franchit ses résistances majeures" },
  { en: /steady as inflation cools/i, fr: "stable face au ralentissement de l'inflation" },
  { en: /institutional inflows reach/i, fr: "les flux institutionnels atteignent" },
  { en: /gold surges on safe-haven demand/i, fr: "l'Or s'envole porté par la demande de valeur refuge" },
  { en: /dollar index consolidates/i, fr: "l'indice Dollar (DXY) consolide" },
  { en: /oil prices decline/i, fr: "les prix du pétrole s'allègent" },
];

const FR_TO_EN_DICTIONARY: Array<{ fr: RegExp | string; en: string }> = [
  { fr: /Rapport Officiel sur l’Emploi NFP & Taux de Chômage US/i, en: "Official NFP Employment Report & US Unemployment Rate" },
  { fr: /Rapport Officiel Emploi NFP & Taux de Chômage/i, en: "Official NFP Employment & Unemployment Rate Report" },
  { fr: /Décision de Taux de la BCE & Conférence de Presse/i, en: "ECB Rate Decision & Press Conference" },
  { fr: /Indice des Prix à la Consommation IPC \(CPI MoM\/YoY\)/i, en: "Consumer Price Index CPI (MoM/YoY)" },
  { fr: /Rebond soutenu par le secteur technologique et la baisse de l’inflation/i, en: "Rebound supported by technology sector and inflation slowdown" },
  { fr: /La Réserve Fédérale confirme sa trajectoire monétaire/i, en: "Federal Reserve confirms monetary policy trajectory" },
  { fr: /Les flux institutionnels atteignent un sommet historique/i, en: "Institutional inflows reach an all-time high" },
  { fr: /Nouvelle avancée dans la livraison de puces IA de nouvelle génération/i, en: "New breakthrough in next-generation AI chip deliveries" },
  { fr: /Réaction suite aux déclarations de la BCE/i, en: "Market reaction following ECB statements" },
  { fr: /Progression des ventes et intégration des puces graphiques avancées/i, en: "Sales growth and advanced graphics chip integration" },
  { fr: /S&P 500 & Nasdaq à un sommet avec la reprise des géants de la Tech/i, en: "S&P 500 & Nasdaq hit highs as tech giants rally" },
  { fr: /Le Dollar US \(DXY\) se stabilise avant les déclarations/i, en: "US Dollar Index (DXY) stabilizes ahead of central bank statements" },
  { fr: /Bitcoin franchit de nouveaux seuils sous l’impulsion des ETF Spot/i, en: "Bitcoin breaks new thresholds driven by Spot ETFs" },
];

/**
 * Translates a given news title into target language
 */
export function translateNewsTitle(title: string, lang: 'fr' | 'en'): string {
  if (!title) return '';

  if (lang === 'fr') {
    let text = title;
    // Common English word replacements in titles
    text = text
      .replace(/\bSurges\b/gi, "S'envole")
      .replace(/\bRallies\b/gi, "Bondit")
      .replace(/\bJumps\b/gi, "En forte hausse")
      .replace(/\bPlunges\b/gi, "S'effondre")
      .replace(/\bDrops\b/gi, "Chute")
      .replace(/\bSlips\b/gi, "Recule")
      .replace(/\bHolds Steady\b/gi, "Se stabilise")
      .replace(/\bRecord High\b/gi, "Sommet Historique")
      .replace(/\bInterest Rates\b/gi, "Taux Directeurs")
      .replace(/\bUnemployment Rate\b/gi, "Taux de Chômage")
      .replace(/\bRetail Sales\b/gi, "Ventes au Détail")
      .replace(/\bConsumer Price Index\b/gi, "Indice des Prix à la Consommation")
      .replace(/\bFederal Reserve\b/gi, "Réserve Fédérale (Fed)")
      .replace(/\bCentral Bank\b/gi, "Banque Centrale")
      .replace(/\bTech Giants\b/gi, "Géants de la Tech")
      .replace(/\bWall Street\b/gi, "Wall Street")
      .replace(/\bInflows\b/gi, "Entrées de Capitaux");

    for (const rule of HEADLINE_DICTIONARY) {
      if (typeof rule.en === 'string') {
        text = text.replace(new RegExp(rule.en, 'gi'), rule.fr);
      } else {
        text = text.replace(rule.en, rule.fr);
      }
    }
    return text;
  } else {
    // Target EN
    let text = title;
    text = text
      .replace(/\[Forex Factory\]/g, '[Forex Factory]')
      .replace(/Annonce Macroéconomique/g, 'Macroeconomic Release')
      .replace(/Rapport Officiel/g, 'Official Report')
      .replace(/Taux de Chômage/g, 'Unemployment Rate')
      .replace(/Décision de Taux/g, 'Rate Decision')
      .replace(/Conférence de Presse/g, 'Press Conference')
      .replace(/Indice des Prix à la Consommation/g, 'Consumer Price Index')
      .replace(/Ventes au Détail/g, 'Retail Sales')
      .replace(/Réserve Fédérale/g, 'Federal Reserve')
      .replace(/Banque Centrale Européenne/g, 'European Central Bank')
      .replace(/Sommet Historique/g, 'All-Time High')
      .replace(/Flux Institutionnels/g, 'Institutional Inflows')
      .replace(/Matières Premières/g, 'Commodities');

    for (const rule of FR_TO_EN_DICTIONARY) {
      if (typeof rule.fr === 'string') {
        text = text.replace(new RegExp(rule.fr, 'gi'), rule.en);
      } else {
        text = text.replace(rule.fr, rule.en);
      }
    }
    return text;
  }
}

/**
 * Translates news summary into target language
 */
export function translateNewsSummary(summary: string, lang: 'fr' | 'en'): string {
  if (!summary) return '';

  if (lang === 'fr') {
    let text = summary;
    text = text
      .replace(/🔴 High Impact/gi, '🔴 Impact Fort')
      .replace(/🟠 Medium Impact/gi, '🟠 Impact Moyen')
      .replace(/🟡 Low Impact/gi, '🟡 Impact Faible')
      .replace(/Impact Fort/gi, 'Impact Fort')
      .replace(/Forex Factory Economic Release/gi, 'Annonce Macroéconomique Forex Factory')
      .replace(/Affected Currency/gi, 'Devise affectée')
      .replace(/Forecast/gi, 'Prévision')
      .replace(/Previous/gi, 'Précédent')
      .replace(/Actual/gi, 'Actuel')
      .replace(/Date :/gi, 'Date :')
      .replace(/Live news from international financial markets/gi, 'Actualité en direct des marchés financiers internationaux.')
      .replace(/US stock futures/gi, 'Les contrats à terme américains')
      .replace(/show strong upward momentum/gi, 'affichent une forte dynamique haussière')
      .replace(/pulls back slightly/gi, 'recule légèrement')
      .replace(/favoring risk assets/gi, 'favorisant les actifs à risque')
      .replace(/stabilizes around/gi, 'se stabilise autour de')
      .replace(/recorded solid gains/gi, 'enregistre de solides gains')
      .replace(/thanks to industrial and financial stocks/gi, 'grâce aux valeurs industrielles et financières')
      .replace(/recorded their strongest week of inflows/gi, 'enregistrent leur plus forte semaine de flux d’inflows')
      .replace(/following US inflation figures/gi, 'suite aux chiffres de l’inflation aux États-Unis')
      .replace(/deemed favorable by analysts/gi, 'jugés favorables par les analystes')
      .replace(/announced major strategic partnerships/gi, 'annonce des partenariats stratégiques majeurs')
      .replace(/to accelerate the deployment of/gi, 'pour accélérer le déploiement de')
      .replace(/consolidate as investors analyze/gi, 'consolident alors que les investisseurs analysent')
      .replace(/the trajectory of European benchmark rates/gi, 'la trajectoire des taux directeurs européens')
      .replace(/global vehicle deliveries/gi, 'les livraisons mondiales de véhicules')
      .replace(/beat Wall Street analyst estimates/gi, 'dépassent les prévisions des analystes de Wall Street');
    return text;
  } else {
    // Target EN
    let text = summary;
    text = text
      .replace(/🔴 Impact Fort/gi, '🔴 High Impact')
      .replace(/🟠 Impact Moyen/gi, '🟠 Medium Impact')
      .replace(/🟡 Impact Faible/gi, '🟡 Impact Faible')
      .replace(/Annonce Macroéconomique Forex Factory/gi, 'Forex Factory Macroeconomic Release')
      .replace(/Devise affectée/gi, 'Affected Currency')
      .replace(/Prévision/gi, 'Forecast')
      .replace(/Précédent/gi, 'Previous')
      .replace(/Actuel/gi, 'Actual')
      .replace(/publication majeure du calendrier Forex Factory/gi, 'major release on the Forex Factory calendar')
      .replace(/Les chiffres du marché du travail détermineront la politique monétaire de la Fed/gi, 'Labor market figures will determine Fed monetary policy')
      .replace(/et orienteront le Dollar US \(DXY\) ainsi que l’indice Nasdaq \(NAS100\)/gi, 'and drive the US Dollar (DXY) as well as the Nasdaq index (NAS100)')
      .replace(/La Banque Centrale Européenne annonce sa décision de taux d’intérêt/gi, 'The European Central Bank announces its interest rate decision')
      .replace(/suivie de la conférence de Christine Lagarde/gi, 'followed by Christine Lagarde press conference')
      .replace(/Haute volatilité attendue sur les paires EUR\/USD et GER40/gi, 'High volatility expected on EUR/USD and GER40')
      .replace(/Mesure clé de l’inflation américaine/gi, 'Key measurement of US inflation')
      .replace(/Prévisions des analystes Forex Factory/gi, 'Forex Factory analyst forecast')
      .replace(/Un résultat au-dessus des prévisions renforcerait les taux obligataires et le Dollar/gi, 'A result above expectations would strengthen bond yields and the Dollar')
      .replace(/Les contrats à terme sur le Nasdaq 100 et le S&P 500 affichent une dynamique haussière marquée/gi, 'Nasdaq 100 and S&P 500 futures show strong bullish momentum')
      .replace(/L’indice Dollar US \(USDX \/ DXY\) recule légèrement, favorisant les actifs à risque/gi, 'The US Dollar Index (USDX / DXY) pulls back slightly, favoring risk assets')
      .replace(/Le Dollar Index \(DXY\) se stabilise autour des 99\.92 points/gi, 'The Dollar Index (DXY) stabilizes around 99.92 points')
      .replace(/Le Dow Jones \(US30\) enregistre de solides gains grâce aux valeurs industrielles et financières/gi, 'The Dow Jones (US30) posts solid gains driven by industrial and financial shares')
      .replace(/Les ETFs Bitcoin et Ethereum enregistrent leur plus forte semaine d’inflows de l’année/gi, 'Bitcoin and Ethereum ETFs post their strongest inflow week of the year')
      .replace(/suite aux chiffres d’inflation aux États-Unis jugés favorables par les analystes/gi, 'following US inflation figures deemed favorable by analysts')
      .replace(/NVIDIA annonce des partenariats stratégiques majeurs pour accélérer le déploiement/gi, 'NVIDIA announces major strategic partnerships to accelerate deployment')
      .replace(/des centres de données haute performance en Europe et en Asie/gi, 'of high-performance data centers in Europe and Asia')
      .replace(/L’Euro et l’indice allemand DAX 40 \(GER40\) consolident alors que les investisseurs analysent/gi, 'The Euro and German DAX 40 index (GER40) consolidate as investors analyze')
      .replace(/la trajectoire des taux directeurs européens/gi, 'the trajectory of European benchmark rates')
      .replace(/Les livraisons mondiales de véhicules Tesla dépassent les prévisions des analystes/gi, 'Global Tesla vehicle deliveries exceed analyst forecasts')
      .replace(/propulsées par la demande en Amérique du Nord/gi, 'propelled by demand in North America')
      .replace(/Les marchés boursiers américains ouvrent en hausse soutenus par les prévisions trimestrielles/gi, 'US stock markets open higher supported by quarterly forecasts')
      .replace(/L’indice DXY oscille autour des 100 points alors que la paire EUR\/USD/gi, 'The DXY index hovers around 100 points as EUR/USD')
      .replace(/et le Yen ajustent leurs positions en prévision des chiffres hebdomadaires du travail/gi, 'and Yen adjust positions ahead of weekly labor figures')
      .replace(/L’engouement pour les produits dérivés crypto propulse le Bitcoin/gi, 'Surge in crypto derivatives propels Bitcoin')
      .replace(/et Solana vers des sommets mensuels\. Les volumes d’échange dépassent les moyennes/gi, 'and Solana towards monthly highs. Trading volumes exceed averages');
    return text;
  }
}

/**
 * Translates overall sentiment label into target language
 */
export function translateSentimentLabel(
  label: 'Bullish' | 'Somewhat-Bullish' | 'Neutral' | 'Somewhat-Bearish' | 'Bearish',
  lang: 'fr' | 'en'
): string {
  if (lang === 'fr') {
    switch (label) {
      case 'Bullish':
        return 'Haussier';
      case 'Somewhat-Bullish':
        return 'Légèrement Haussier';
      case 'Neutral':
        return 'Neutre';
      case 'Somewhat-Bearish':
        return 'Légèrement Baissier';
      case 'Bearish':
        return 'Baissier';
      default:
        return 'Neutre';
    }
  } else {
    return label;
  }
}

/**
 * Full news item translation wrapper
 */
export function translateNewsItem(item: NewsItem, lang: 'fr' | 'en'): NewsItem {
  return {
    ...item,
    title: translateNewsTitle(item.title, lang),
    summary: translateNewsSummary(item.summary, lang),
  };
}
