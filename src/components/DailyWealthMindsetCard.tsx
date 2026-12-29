import React, { useState, useMemo, useEffect } from 'react';
import {
  Sparkles,
  Quote,
  RefreshCw,
  TrendingUp,
  Award,
  Crown,
  Lightbulb,
  CheckCircle2,
  Calendar,
  Share2,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export interface WealthQuote {
  id: number;
  author: string;
  titleFr: string;
  titleEn: string;
  quoteFr: string;
  quoteEn: string;
  principleFr: string;
  principleEn: string;
  actionableFr: string;
  actionableEn: string;
  wealthStats: string;
}

export const WEALTH_QUOTES: WealthQuote[] = [
  {
    id: 1,
    author: 'Warren Buffett',
    titleFr: "L'Oracle d'Omaha & Fondateur de Berkshire Hathaway",
    titleEn: 'Oracle of Omaha & Founder of Berkshire Hathaway',
    quoteFr: "La bourse est un moyen de transférer l'argent des impatients vers les patients.",
    quoteEn: 'The stock market is a device for transferring money from the impatient to the patient.',
    principleFr: 'Patience Asymétrique & Intérêts Composés',
    principleEn: 'Asymmetric Patience & Compounding',
    actionableFr: "Ne forcez aucun trade aujourd'hui. Attendez que votre configuration optimale se présente à 100% sans FOMO.",
    actionableEn: 'Do not force any trade today. Wait for your setup to present itself 100% without FOMO.',
    wealthStats: 'Fortune : ~$130+ Milliards USD',
  },
  {
    id: 2,
    author: 'Paul Tudor Jones',
    titleFr: 'Légende du Macro Trading & Fondateur de Tudor Investment',
    titleEn: 'Macro Trading Legend & Founder of Tudor Investment',
    quoteFr: "Je pense toujours à ce que je peux perdre avant de penser à ce que je peux gagner. La défense est 10 fois plus importante que l'attaque.",
    quoteEn: 'I always think about what I can lose before I think about what I can gain. Defense is 10 times more important than offense.',
    principleFr: 'Gestion du Risque 5:1 & Préservation du Capital',
    principleEn: '5:1 Risk Management & Capital Preservation',
    actionableFr: "Placez systématiquement votre Stop Loss avant d'entrer en position. Ne risquez jamais plus de 1% à 2% de votre capital par trade.",
    actionableEn: 'Always set your Stop Loss before entering a position. Never risk more than 1% to 2% of your equity per trade.',
    wealthStats: 'Fortune : ~$8 Milliards USD',
  },
  {
    id: 3,
    author: 'Charlie Munger',
    titleFr: 'Génie Polymath & Vice-Président de Berkshire Hathaway',
    titleEn: 'Polymath Genius & Vice Chairman of Berkshire Hathaway',
    quoteFr: "Le grand argent ne se fait pas dans l'achat ou la vente, mais dans l'attente disciplinée.",
    quoteEn: "The big money is not in the buying and the selling, but in the disciplined waiting.",
    principleFr: 'Inaction Stratégique & Clarté Mentale',
    principleEn: 'Strategic Inaction & Mental Clarity',
    actionableFr: "Rester en liquidité (cash) est aussi une position active. Si le marché est chaotique ou en range indécis, préservez votre énergie.",
    actionableEn: 'Staying in cash is an active position. If the market is choppy or indecisive, preserve your mental energy.',
    wealthStats: 'Légende de la Finance',
  },
  {
    id: 4,
    author: 'Ray Dalio',
    titleFr: 'Fondateur de Bridgewater Associates (Le plus grand Hedge Fund au monde)',
    titleEn: 'Founder of Bridgewater Associates (World largest Hedge Fund)',
    quoteFr: "Celui qui vit par la boule de cristal finira par manger du verre pilé. Diversifiez vos scénarios et comprenez la machine macroéconomique.",
    quoteEn: 'He who lives by the crystal ball will end up eating ground glass. Diversify your scenarios and understand the macro machine.',
    principleFr: 'Compréhension Systémique & Humilité Radicale',
    principleEn: 'Systemic Understanding & Radical Humility',
    actionableFr: "Ne pariez jamais sur une certitude absolue. Surveillez les corrélations (Taux ➔ USD ➔ Or ➔ Actions) pour valider vos thèses.",
    actionableEn: 'Never bet on absolute certainty. Monitor correlations (Yields ➔ USD ➔ Gold ➔ Equities) to validate theses.',
    wealthStats: 'Fortune : ~$19 Milliards USD',
  },
  {
    id: 5,
    author: 'Mark Douglas',
    titleFr: 'Auteur culte de "Trading in the Zone" & Mentor de Psychologie',
    titleEn: 'Author of "Trading in the Zone" & Trading Psychology Master',
    quoteFr: "Les meilleurs traders n'ont pas peur. Ils ont éliminé la peur en acceptant totalement le risque avant d'appuyer sur la gâchette.",
    quoteEn: 'The best traders have no fear. They have eliminated fear by completely accepting the risk before pulling the trigger.',
    principleFr: 'Pensée Probabiliste & Détachement Émotionnel',
    principleEn: 'Probabilistic Thinking & Emotional Detachment',
    actionableFr: "Un trade perdant ne remet pas en cause votre valeur. Ce n'est qu'une donnée statistique dans une série de 100 trades bien exécutés.",
    actionableEn: 'A losing trade is not a personal failure. It is simply one statistical data point across a series of 100 executed trades.',
    wealthStats: 'Pionnier de la Psychologie de Marché',
  },
  {
    id: 6,
    author: 'Naval Ravikant',
    titleFr: 'Philosophe Moderne, Investisseur & Fondateur d’AngelList',
    titleEn: 'Modern Philosopher, Investor & AngelList Founder',
    quoteFr: "Les riches recherchent la richesse (des actifs qui travaillent pendant qu'ils dorment), les pauvres recherchent de l'argent ou du statut social.",
    quoteEn: 'Wealth is assets that earn while you sleep. Money is how we transfer time and wealth. Status is your place in the hierarchy.',
    principleFr: 'Effet de Levier Positif & Propriété d’Actifs',
    principleEn: 'Positive Leverage & Asset Ownership',
    actionableFr: "Réinvestissez régulièrement vos gains de trading dans des actifs solides à long terme (actions à dividendes, ETF, métaux précieux).",
    actionableEn: 'Reinvest your trading profits steadily into durable long-term assets (dividend stocks, index ETFs, precious metals).',
    wealthStats: 'Investisseur de Référence',
  },
  {
    id: 7,
    author: 'Jim Simons',
    titleFr: 'Mathématicien & Fondateur du Medallion Fund (Renaissance Technologies)',
    titleEn: 'Mathematician & Founder of the Medallion Fund (Renaissance Technologies)',
    quoteFr: "Nous n'avons aucun avis ou émotion sur le marché. Nous avons des modèles mathématiques rigoureux et une discipline d'exécution absolue.",
    quoteEn: 'We have no opinions or emotions about the market. We have rigorous mathematical models and absolute execution discipline.',
    principleFr: 'Avantage Statistique & Zéro Émotion',
    principleEn: 'Statistical Edge & Zero Emotion',
    actionableFr: "Respectez votre plan de trading à la lettre. Ne déplacez jamais un Stop Loss pour éviter d'encaisser une perte normale.",
    actionableEn: 'Follow your trading checklist strictly. Never move a Stop Loss backwards to avoid taking a planned loss.',
    wealthStats: 'Performance record : +66%/an pendant 30 ans',
  },
  {
    id: 8,
    author: 'Stanley Druckenmiller',
    titleFr: 'Stratège Macro Légendaire (30 ans sans aucune année négative)',
    titleEn: 'Legendary Macro Strategist (30 consecutive profitable years)',
    quoteFr: "Ce n'est pas d'avoir raison ou tort qui compte, mais combien vous gagnez quand vous avez raison et combien vous perdez quand vous avez tort.",
    quoteEn: 'It is not whether you are right or wrong, but how much money you make when you are right and how much you lose when you are wrong.',
    principleFr: 'Asymétrie des Gains (Cut Losers, Let Winners Run)',
    principleEn: 'Asymmetry of P&L (Cut Losers, Let Winners Run)',
    actionableFr: "Coupez rapidement les trades qui ne réagissent pas comme prévu. Laissez courir vos positions gagnantes en sécurisant avec un Trailing Stop.",
    actionableEn: 'Cut trades quickly that do not confirm your thesis. Let winning positions run by trailing your profit stops.',
    wealthStats: 'Fortune : ~$6.5 Milliards USD',
  },
  {
    id: 9,
    author: 'Nassim Nicholas Taleb',
    titleFr: 'Auteur du "Cygne Noir" & Spécialiste de l’Antifragilité',
    titleEn: 'Author of "The Black Swan" & Antifragility Expert',
    quoteFr: "Ne me dites pas ce que vous pensez du marché, montrez-moi ce qu'il y a dans votre portefeuille.",
    quoteEn: "Don't tell me what you think, tell me what you have in your portfolio. Skin in the game is everything.",
    principleFr: 'Skin in the Game & Protection Antifragile',
    principleEn: 'Skin in the Game & Antifragile Protection',
    actionableFr: "Préparez toujours votre portefeuille aux chocs inattendus (Cygnes Noirs). L'or et la gestion stricte du levier protègent votre capital.",
    actionableEn: 'Always insulate your portfolio against unexpected shock events. Gold and conservative leverage protect longevity.',
    wealthStats: 'Penseur & Ancien Trader de Dérivés',
  },
  {
    id: 10,
    author: 'Jesse Livermore',
    titleFr: 'Pionnier du Price Action & Héros de "Mémoires d’un grand spéculateur"',
    titleEn: 'Pioneer of Price Action & Protagonist of "Reminiscences of a Stock Operator"',
    quoteFr: "Le marché a toujours raison. Les traders qui essaient d'avoir raison contre le marché finissent ruinés.",
    quoteEn: 'Markets are never wrong — opinions often are.',
    principleFr: 'Alignement avec la Tendance Majeure',
    principleEn: 'Alignment with the Dominant Trend',
    actionableFr: "Tradez ce que vous voyez sur l'écran, pas ce que vous aimeriez voir. Ne vous battez jamais contre la tendance de fond.",
    actionableEn: 'Trade what you see on the charts, not what you hope to see. Never fight the dominant macroeconomic trend.',
    wealthStats: 'Légende Historique de Wall Street',
  },
  {
    id: 11,
    author: 'John D. Rockefeller',
    titleFr: 'Premier Milliardaire Moderne & Bâtisseur de la Standard Oil',
    titleEn: 'First Modern Billionaire & Builder of Standard Oil',
    quoteFr: "Savez-vous la seule chose qui me donne du plaisir ? C'est de voir mes dividendes arriver chaque trimestre.",
    quoteEn: 'Do you know the only thing that gives me pleasure? It is to see my dividends coming in.',
    principleFr: 'Flux de Trésorerie Passif & Réinvestissement',
    principleEn: 'Passive Cash Flow & Systematic Reinvestment',
    actionableFr: "Construisez une machine à cash. Utilisez les profits générés par le trading pour accumuler des actifs à dividendes croissants.",
    actionableEn: 'Build a cash-flow machine. Funnel trading profits into reliable dividend-paying compounders.',
    wealthStats: 'Plus grande fortune relative de l’histoire',
  },
  {
    id: 12,
    author: 'Peter Lynch',
    titleFr: 'Gérant d’exception du Fonds Magellan chez Fidelity (+29% annuel)',
    titleEn: 'Legendary Manager of Fidelity Magellan Fund (+29% annualized)',
    quoteFr: "Dans cette industrie, si vous avez raison 6 fois sur 10, vous êtes un génie. Vous n'avez pas besoin d'avoir raison 9 fois sur 10.",
    quoteEn: 'In this business, if you are good, you are right six times out of ten. You are never going to be right nine times out of ten.',
    principleFr: 'Acceptation de l’Erreur & Edge Statistiquement Positif',
    principleEn: 'Error Tolerance & Positive Mathematical Expectancy',
    actionableFr: "Ne cherchez pas la perfection à 100%. Focalisez-vous sur un bon ratio Risk/Reward (1:2 ou 1:3) pour être rentable même avec 50% de réussite.",
    actionableEn: 'Stop looking for 100% win rate. Focus on a solid 1:2 or 1:3 Risk/Reward ratio to achieve huge profitability even at 50% accuracy.',
    wealthStats: 'Investisseur Légendaire',
  },
];

export const getTodayDateKey = (date: Date = new Date()): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

interface DailyWealthMindsetCardProps {
  onClose?: () => void;
  dayKey?: string;
}

export const DailyWealthMindsetCard: React.FC<DailyWealthMindsetCardProps> = ({
  onClose,
  dayKey,
}) => {
  const { language } = useLanguage();
  const effectiveDayKey = dayKey || getTodayDateKey();

  // Calculate day-of-year to determine today's quote deterministically
  const todayIndex = useMemo(() => {
    const [year, month, day] = effectiveDayKey.split('-').map(Number);
    const current = new Date(year, (month || 1) - 1, day || 1);
    const start = new Date(current.getFullYear(), 0, 0);
    const diff = current.getTime() - start.getTime();
    const oneDay = 1000 * 60 * 60 * 24;
    const dayOfYear = Math.floor(diff / oneDay);
    return dayOfYear % WEALTH_QUOTES.length;
  }, [effectiveDayKey]);

  const [currentIndex, setCurrentIndex] = useState<number>(todayIndex);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setCurrentIndex(todayIndex);
  }, [todayIndex]);

  const quote = WEALTH_QUOTES[currentIndex] || WEALTH_QUOTES[0];
  const isTodayQuote = currentIndex === todayIndex;

  const handleNextQuote = () => {
    setCurrentIndex((prev) => (prev + 1) % WEALTH_QUOTES.length);
  };

  const handleResetToday = () => {
    setCurrentIndex(todayIndex);
  };

  const handleShare = () => {
    const text = `💡 Pensée de Riche du Jour - ${quote.author}\n"${language === 'fr' ? quote.quoteFr : quote.quoteEn}"\n\n📌 Principe : ${language === 'fr' ? quote.principleFr : quote.principleEn}\n🎯 Action : ${language === 'fr' ? quote.actionableFr : quote.actionableEn}`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const formattedDate = useMemo(() => {
    const d = new Date();
    return d.toLocaleDateString(language === 'fr' ? 'fr-FR' : 'en-US', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  }, [language]);

  return (
    <div className="relative overflow-hidden bg-gradient-to-br from-amber-950/30 via-slate-900/90 to-slate-950 border border-amber-500/30 rounded-2xl p-3 sm:p-5 shadow-[0_10px_35px_rgba(245,158,11,0.08)]">
      {/* Background ambient lighting */}
      <div className="absolute top-0 right-0 w-72 h-72 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-10 -left-10 w-60 h-60 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

      {/* Header bar */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-amber-500/20">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-gradient-to-br from-amber-400/20 to-amber-600/30 border border-amber-500/40 rounded-xl text-amber-300 shadow-[0_0_15px_rgba(245,158,11,0.25)] shrink-0">
            <Crown className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm sm:text-base md:text-lg font-extrabold text-amber-200 tracking-wide flex flex-wrap items-center gap-1.5 sm:gap-2">
                <span>{language === 'fr' ? 'Pensée de Riche & Mindset du Jour' : 'Daily Wealth Mindset & Wisdom'}</span>
                <span className="inline-flex items-center gap-1 text-[9px] sm:text-[10px] uppercase font-mono px-1.5 sm:px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 font-bold">
                  <Sparkles className="w-2.5 h-2.5 sm:w-3 sm:h-3 animate-pulse" />
                  {isTodayQuote
                    ? language === 'fr'
                      ? "Aujourd'hui"
                      : 'Today'
                    : language === 'fr'
                    ? 'Découverte'
                    : 'Explore'}
                </span>
              </h3>
            </div>
            <p className="text-[11px] sm:text-xs text-slate-400 capitalize flex flex-wrap items-center gap-1.5 mt-0.5">
              <span className="flex items-center gap-1">
                <Calendar className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-400/80" />
                <span>{formattedDate}</span>
              </span>
              <span className="text-slate-600 hidden xs:inline">•</span>
              <span className="text-amber-400/90 font-medium">
                {language === 'fr' ? 'Discipline & Psychologie' : 'Daily Discipline & Edge'}
              </span>
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          {!isTodayQuote && (
            <button
              onClick={handleResetToday}
              className="px-2 py-1 text-xs font-semibold rounded-lg bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 border border-slate-700 transition-all"
            >
              {language === 'fr' ? "Aujourd'hui" : 'Today'}
            </button>
          )}

          <button
            onClick={handleNextQuote}
            className="px-2.5 sm:px-3 py-1 sm:py-1.5 text-xs font-bold rounded-lg bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 border border-amber-500/40 transition-all flex items-center gap-1.5 shadow-sm"
            title={language === 'fr' ? 'Découvrir une autre pensée de maître' : 'Discover another wisdom quote'}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{language === 'fr' ? 'Autre Pensée' : 'Next Quote'}</span>
          </button>

          <button
            onClick={handleShare}
            className="p-1.5 text-xs rounded-lg bg-slate-800/80 text-slate-300 hover:text-amber-300 hover:bg-slate-800 border border-slate-700 transition-all"
            title={language === 'fr' ? 'Copier la pensée' : 'Copy quote'}
          >
            {copied ? <CheckCircle2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-400" /> : <Share2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-xs rounded-lg bg-slate-800/90 text-slate-300 hover:text-white hover:bg-slate-700 border border-slate-700 transition-all cursor-pointer"
              title={language === 'fr' ? 'Fermer' : 'Close'}
              aria-label={language === 'fr' ? 'Fermer' : 'Close'}
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Quote Body */}
      <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-6 mt-3 sm:mt-4 items-center">
        {/* Left Column: Big Quote */}
        <div className="lg:col-span-8 space-y-2 sm:space-y-3">
          <div className="flex gap-2 sm:gap-3 items-start">
            <Quote className="w-6 h-6 sm:w-8 sm:h-8 text-amber-400/40 shrink-0 rotate-180 -mt-1 hidden xs:block" />
            <div className="space-y-2">
              <blockquote className="text-sm sm:text-base md:text-xl font-serif italic font-medium text-slate-100 leading-relaxed tracking-wide">
                "{language === 'fr' ? quote.quoteFr : quote.quoteEn}"
              </blockquote>
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 pt-1">
                <span className="text-xs sm:text-sm font-bold text-amber-300 flex items-center gap-1">
                  <Award className="w-3.5 h-3.5 text-amber-400" />
                  {quote.author}
                </span>
                <span className="text-slate-500">•</span>
                <span className="text-[11px] sm:text-xs text-slate-400 font-medium">
                  {language === 'fr' ? quote.titleFr : quote.titleEn}
                </span>
                <span className="text-[10px] sm:text-xs font-mono text-emerald-400/90 font-semibold px-1.5 sm:px-2 py-0.5 bg-emerald-500/10 border border-emerald-500/20 rounded">
                  {quote.wealthStats}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Principle & Practical Trader Action */}
        <div className="lg:col-span-4 bg-slate-950/70 border border-amber-500/20 rounded-xl p-3 sm:p-4 space-y-2">
          <div>
            <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-amber-400">
              <TrendingUp className="w-3.5 h-3.5" />
              <span>{language === 'fr' ? 'Principe Clé de Richesse' : 'Core Wealth Principle'}</span>
            </div>
            <p className="text-xs font-semibold text-slate-200 mt-0.5">
              {language === 'fr' ? quote.principleFr : quote.principleEn}
            </p>
          </div>

          <div className="pt-2 border-t border-slate-800">
            <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-cyan-400">
              <Lightbulb className="w-3.5 h-3.5" />
              <span>{language === 'fr' ? 'Application Trading du Jour' : 'Daily Trader Action'}</span>
            </div>
            <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
              {language === 'fr' ? quote.actionableFr : quote.actionableEn}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

interface DailyWealthMindsetModalProps {
  isOpen: boolean;
  onClose: () => void;
  dayKey: string;
}

export const DailyWealthMindsetModal: React.FC<DailyWealthMindsetModalProps> = ({
  isOpen,
  onClose,
  dayKey,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Pensée de Riche du Jour"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-2xl shadow-2xl my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <DailyWealthMindsetCard onClose={onClose} dayKey={dayKey} />
      </div>
    </div>
  );
};
