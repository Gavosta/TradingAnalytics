import React, { useState } from 'react';
import {
  ShieldCheck,
  Building2,
  Coins,
  TrendingUp,
  Percent,
  Calculator,
  Landmark,
  FileText,
  Scale,
  Sparkles,
  ArrowRight,
  CheckCircle2,
  Clock,
  Briefcase,
  Layers,
  ChevronRight,
  Zap,
  Globe,
  Home,
  PiggyBank,
  Award,
  RefreshCw,
  HelpCircle,
  BarChart3,
  DollarSign
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

interface TaxOptimizationSectionProps {
  activeTab?: 'strategies' | 'simulators' | 'profiles' | 'succession' | 'checklist';
  onChangeActiveTab?: (tab: 'strategies' | 'simulators' | 'profiles' | 'succession' | 'checklist') => void;
  checkedItems?: Record<string, boolean>;
  onToggleChecklist?: (id: string) => void;
  assetValue?: number;
  onChangeAssetValue?: (val: number) => void;
  cashNeeded?: number;
  onChangeCashNeeded?: (val: number) => void;
  holdInitialCapital?: number;
  onChangeHoldInitialCapital?: (val: number) => void;
}

type TaxRegionId = 'ca' | 'us' | 'eu';

interface TaxRegionPreset {
  id: TaxRegionId;
  flag: string;
  labelFr: string;
  labelEn: string;
  currencyCode: 'CAD' | 'USD' | 'EUR';
  currencySymbol: string;
  capitalGainsTaxRate: number;
  capitalGainsLabelFr: string;
  capitalGainsLabelEn: string;
  lombardRate: number;
  loanLabelFr: string;
  loanLabelEn: string;
  corporateTaxRate: number;
  corporateTaxLabelFr: string;
  corporateTaxLabelEn: string;
  marginalTaxRate: number;
  socialTaxRate: number;
  shelteredTitleFr: string;
  shelteredTitleEn: string;
  shelteredDescFr: string;
  shelteredDescEn: string;
  holdingTitleFr: string;
  holdingTitleEn: string;
  holdingDescFr: string;
  holdingDescEn: string;
  realEstateTitleFr: string;
  realEstateTitleEn: string;
  realEstateDescFr: string;
  realEstateDescEn: string;
  retirementTitleFr: string;
  retirementTitleEn: string;
  retirementDescFr: string;
  retirementDescEn: string;
  estateTitleFr: string;
  estateTitleEn: string;
  estateDescFr: string;
  estateDescEn: string;
  cryptoDescFr: string;
  cryptoDescEn: string;
}

const TAX_REGIONS: Record<TaxRegionId, TaxRegionPreset> = {
  ca: {
    id: 'ca',
    flag: '🇨🇦',
    labelFr: 'Canada / Québec',
    labelEn: 'Canada / Quebec',
    currencyCode: 'CAD',
    currencySymbol: '$',
    capitalGainsTaxRate: 26.7,
    capitalGainsLabelFr: 'Gains en capital effectif (50% inclus)',
    capitalGainsLabelEn: 'Effective Capital Gains (50% inclusion)',
    lombardRate: 5.5,
    loanLabelFr: 'Taux Marge / Prêt sur titres (%)',
    loanLabelEn: 'Margin / Asset-Backed Loan Rate (%)',
    corporateTaxRate: 12.2,
    corporateTaxLabelFr: 'Impôt Société PME (DPE Féd. + QC) (%)',
    corporateTaxLabelEn: 'Small Business Corp Tax (Fed + QC) (%)',
    marginalTaxRate: 47.5,
    socialTaxRate: 0,
    shelteredTitleFr: 'Maximiser CELI, REER & CELIAPP',
    shelteredTitleEn: 'Max Out TFSA, RRSP & FHSA',
    shelteredDescFr: 'Croissance et retraits libres d’impôt dans le CELI, déduction fiscale immédiate dans le REER et le CELIAPP.',
    shelteredDescEn: 'Tax-free compounding and withdrawals in TFSA; immediate income tax deductions in RRSP and FHSA.',
    holdingTitleFr: 'Société par actions / Holding (Inc.)',
    holdingTitleEn: 'Canadian Corporation / Holding (Inc.)',
    holdingDescFr: 'Reporter l’impôt personnel en réinvestissant les bénéfices actifs (12,2 % PME) avant versement en dividende.',
    holdingDescEn: 'Defer personal tax by reinvesting active profits (12.2% SBD) before paying personal dividends.',
    realEstateTitleFr: 'Immobilier Locatif & DPA (CCA)',
    realEstateTitleEn: 'Rental Real Estate & CCA Depreciation',
    realEstateDescFr: 'Déduire les intérêts hypothécaires, frais et la déduction pour amortissement (DPA) pour réduire le revenu locatif imposable.',
    realEstateDescEn: 'Deduct mortgage interest, expenses, and Capital Cost Allowance (CCA) to reduce taxable rental income.',
    retirementTitleFr: 'Cotisations REER Déductibles',
    retirementTitleEn: 'Tax-Deductible RRSP Contributions',
    retirementDescFr: 'Jusqu’à 18 % du revenu gagné déduit directement de votre tranche marginale d’imposition (fédéral + provincial).',
    retirementDescEn: 'Up to 18% of earned income deducted directly against your combined federal + provincial marginal bracket.',
    estateTitleFr: 'Fiducie Familiale & Gel Successoral',
    estateTitleEn: 'Family Trust & Estate Freeze',
    estateDescFr: 'Figer la valeur des actions pour transférer la croissance future aux héritiers et planifier la disposition réputée au décès.',
    estateDescEn: 'Freeze share value to shift future growth to heirs and mitigate deemed disposition tax at death.',
    cryptoDescFr: 'Déclarer les dispositions au coût moyen pondéré (PBR) et utiliser les pertes en capital pour compenser les gains (sur 3 ans antérieurs ou report illimité).',
    cryptoDescEn: 'Track Adjusted Cost Base (ACB) and carry capital losses back 3 years or forward indefinitely against gains.',
  },
  us: {
    id: 'us',
    flag: '🇺🇸',
    labelFr: 'États-Unis',
    labelEn: 'United States',
    currencyCode: 'USD',
    currencySymbol: '$',
    capitalGainsTaxRate: 20,
    capitalGainsLabelFr: 'Gains en capital long terme (LTCG)',
    capitalGainsLabelEn: 'Long-Term Capital Gains (LTCG)',
    lombardRate: 5.5,
    loanLabelFr: 'Taux SBLOC / Marge sur titres (%)',
    loanLabelEn: 'SBLOC / Margin Loan Rate (%)',
    corporateTaxRate: 21,
    corporateTaxLabelFr: 'Impôt Société C-Corp Fédéral (%)',
    corporateTaxLabelEn: 'Federal C-Corp Tax Rate (%)',
    marginalTaxRate: 32,
    socialTaxRate: 0,
    shelteredTitleFr: 'Maximiser Roth IRA, 401(k) & HSA',
    shelteredTitleEn: 'Max Out Roth IRA, 401(k) & HSA',
    shelteredDescFr: 'Croissance et retraits à 0 % d’impôt dans le Roth IRA/HSA ; report d’impôt immédiat dans le 401(k) traditionnel.',
    shelteredDescEn: 'Tax-free growth and withdrawals in Roth IRA/HSA; immediate pre-tax deferral in traditional 401(k).',
    holdingTitleFr: 'Structure LLC / S-Corp / C-Corp',
    holdingTitleEn: 'LLC / S-Corp / C-Corp Structuring',
    holdingDescFr: 'Optimiser la rémunération (S-Corp), la déductibilité des frais et le taux fédéral C-Corp à 21 %.',
    holdingDescEn: 'Optimize payroll/distributions (S-Corp), business deductions, and the 21% federal C-Corp rate.',
    realEstateTitleFr: 'Amortissement 27,5 ans & 1031 Exchange',
    realEstateTitleEn: '27.5-Year Depreciation & 1031 Exchange',
    realEstateDescFr: 'Amortir l’immeuble résidentiel sur 27,5 ans et reporter l’impôt sur la plus-value via un échange 1031.',
    realEstateDescEn: 'Depreciate residential property over 27.5 years and defer capital gains via a like-kind 1031 Exchange.',
    retirementTitleFr: 'Plafonds 401(k) & Backdoor Roth IRA',
    retirementTitleEn: '401(k) Deferrals & Backdoor Roth IRA',
    retirementDescFr: 'Réduire le revenu imposable via le 401(k) et profiter du Backdoor Roth pour les hauts revenus.',
    retirementDescEn: 'Lower taxable income with pre-tax 401(k) contributions and use Backdoor Roth conversions.',
    estateTitleFr: 'Step-Up in Basis & Exclusion Fédérale',
    estateTitleEn: 'Step-Up in Basis & Estate Exemption',
    estateDescFr: 'À la succession, la base fiscale des actifs est réévaluée à la valeur du jour, effaçant les plus-values latentes.',
    estateDescEn: 'Assets reset to fair market value at death, eliminating unrealized capital gains for heirs.',
    cryptoDescFr: 'Conserver > 1 an pour bénéficier du taux LTCG (0–20 %) au lieu du taux ordinaire court terme, et récolter les pertes fiscales.',
    cryptoDescEn: 'Hold > 1 year for long-term capital gains rates (0–20%) and harvest unrealized losses before Dec 31.',
  },
  eu: {
    id: 'eu',
    flag: '🇪🇺',
    labelFr: 'Europe / France',
    labelEn: 'Europe / France',
    currencyCode: 'EUR',
    currencySymbol: '€',
    capitalGainsTaxRate: 30,
    capitalGainsLabelFr: 'Flat Tax / PFU (France / UE moy.)',
    capitalGainsLabelEn: 'Flat Tax / PFU (France / EU avg.)',
    lombardRate: 3.5,
    loanLabelFr: 'Taux Emprunt Lombard (%)',
    loanLabelEn: 'Lombard Loan Rate (%)',
    corporateTaxRate: 15,
    corporateTaxLabelFr: 'Impôt Sociétés Holding (IS réduit) (%)',
    corporateTaxLabelEn: 'Holding Corporate Tax (Reduced IS) (%)',
    marginalTaxRate: 30,
    socialTaxRate: 17.2,
    shelteredTitleFr: 'PEA (Plafond 150 000 €) & Assurance-Vie',
    shelteredTitleEn: 'PEA (€150,000 Cap) & Life Insurance',
    shelteredDescFr: 'Exonération d’impôt sur le revenu après 5 ans sur le PEA (seuls les prélèvements sociaux de 17,2 % restent).',
    shelteredDescEn: 'Income tax exemption after 5 years inside PEA (only social charges apply).',
    holdingTitleFr: 'Holding Patrimoniale (SASU / SPF)',
    holdingTitleEn: 'Holding Company (SASU / SPF)',
    holdingDescFr: 'Isoler les gains pour réinvestir à 100 % brut à l’IS (15 % réduit / 25 % normal) sans flat tax immédiate.',
    holdingDescEn: 'Retain profits inside a corporate holding to reinvest gross without immediate personal flat tax.',
    realEstateTitleFr: 'LMNP au Réel / SCI à l’IS',
    realEstateTitleEn: 'Furnished Rental (LMNP) / Corporate Property',
    realEstateDescFr: 'Amortir comptablement le bâti et le mobilier pour réduire fortement l’imposition sur les loyers.',
    realEstateDescEn: 'Depreciate building and furniture to shield rental cash flow from immediate income tax.',
    retirementTitleFr: 'Versements PER Déductibles',
    retirementTitleEn: 'Tax-Deductible Pension (PER)',
    retirementDescFr: 'Déduire jusqu’à 10 % des revenus professionnels de son assiette d’impôt sur le revenu.',
    retirementDescEn: 'Deduct eligible pension contributions from your marginal income tax bracket.',
    estateTitleFr: 'Démembrement & Donation (100 000 € / 15 ans)',
    estateTitleEn: 'Usufruct Split & Periodic Gifting (€100k / 15 yrs)',
    estateDescFr: 'Donner la nue-propriété avec décote et profiter de l’abattement de 100 000 € par parent et par enfant tous les 15 ans.',
    estateDescEn: 'Transfer bare ownership at a discount and use the €100k allowance per parent per child every 15 years.',
    cryptoDescFr: 'Donner des cryptos valorisées à un proche avant la vente pour purger la plus-value latente selon le cadre applicable.',
    cryptoDescEn: 'Review local EU gifting rules before liquidation to legally optimize unrealized crypto gains.',
  },
};

const TAX_REGION_STORAGE_KEY = 'trading_app_tax_region_v1';

export const TaxOptimizationSection: React.FC<TaxOptimizationSectionProps> = ({
  activeTab: controlledActiveTab,
  onChangeActiveTab,
  checkedItems: controlledCheckedItems,
  onToggleChecklist,
  assetValue: controlledAssetValue,
  onChangeAssetValue,
  cashNeeded: controlledCashNeeded,
  onChangeCashNeeded,
  holdInitialCapital: controlledHoldCapital,
  onChangeHoldInitialCapital,
}) => {
  const { language } = useLanguage();
  const [localActiveTab, setLocalActiveTab] = useState<'strategies' | 'simulators' | 'profiles' | 'succession' | 'checklist'>('strategies');
  const activeTab = controlledActiveTab !== undefined ? controlledActiveTab : localActiveTab;
  const setActiveTab = (tab: 'strategies' | 'simulators' | 'profiles' | 'succession' | 'checklist') => {
    if (onChangeActiveTab) onChangeActiveTab(tab);
    else setLocalActiveTab(tab);
  };

  // Simulator 1: Buy, Borrow, Die vs Sell
  const [localAssetValue, setLocalAssetValue] = useState<number>(500000);
  const assetValue = controlledAssetValue !== undefined ? controlledAssetValue : localAssetValue;
  const setAssetValue = (val: number) => {
    if (onChangeAssetValue) onChangeAssetValue(val);
    else setLocalAssetValue(val);
  };

  const [localCashNeeded, setLocalCashNeeded] = useState<number>(100000);
  const cashNeeded = controlledCashNeeded !== undefined ? controlledCashNeeded : localCashNeeded;
  const setCashNeeded = (val: number) => {
    if (onChangeCashNeeded) onChangeCashNeeded(val);
    else setLocalCashNeeded(val);
  };

  // Active Fiscal Region (Canada/QC, US, Europe/FR)
  const [taxRegion, setTaxRegion] = useState<TaxRegionId>(() => {
    try {
      const saved = localStorage.getItem(TAX_REGION_STORAGE_KEY);
      if (saved === 'ca' || saved === 'us' || saved === 'eu') return saved;
    } catch {
      // ignore
    }
    return 'ca';
  });

  const activeRegion = TAX_REGIONS[taxRegion];

  const [annualAssetReturn, setAnnualAssetReturn] = useState<number>(8);
  const [lombardRate, setLombardRate] = useState<number>(TAX_REGIONS[taxRegion].lombardRate);
  const [simYears, setSimYears] = useState<number>(5);
  const [capitalGainsTaxRate, setCapitalGainsTaxRate] = useState<number>(TAX_REGIONS[taxRegion].capitalGainsTaxRate);

  // Simulator 2: Holding Company vs Individual (Compound Tax Deferral)
  const [localHoldInitialCapital, setLocalHoldInitialCapital] = useState<number>(100000);
  const holdInitialCapital = controlledHoldCapital !== undefined ? controlledHoldCapital : localHoldInitialCapital;
  const setHoldInitialCapital = (val: number) => {
    if (onChangeHoldInitialCapital) onChangeHoldInitialCapital(val);
    else setLocalHoldInitialCapital(val);
  };

  const [holdAnnualGain, setHoldAnnualGain] = useState<number>(12);
  const [holdYears, setHoldYears] = useState<number>(10);
  const [holdCorporateTaxRate, setHoldCorporateTaxRate] = useState<number>(TAX_REGIONS[taxRegion].corporateTaxRate);

  // Simulator 3: Real estate depreciation vs Bare Rental
  const [propertyPrice, setPropertyPrice] = useState<number>(200000);
  const [annualRent, setAnnualRent] = useState<number>(12000);
  const [marginalTaxRate, setMarginalTaxRate] = useState<number>(TAX_REGIONS[taxRegion].marginalTaxRate);

  const handleSelectRegion = (nextId: TaxRegionId) => {
    const preset = TAX_REGIONS[nextId];
    setTaxRegion(nextId);
    setLombardRate(preset.lombardRate);
    setCapitalGainsTaxRate(preset.capitalGainsTaxRate);
    setHoldCorporateTaxRate(preset.corporateTaxRate);
    setMarginalTaxRate(preset.marginalTaxRate);
    try {
      localStorage.setItem(TAX_REGION_STORAGE_KEY, nextId);
    } catch {
      // ignore
    }
  };

  const formatMoney = (amount: number, showSign = false): string => {
    const rounded = Math.round(amount);
    const absStr = Math.abs(rounded).toLocaleString(language === 'fr' ? 'fr-FR' : 'en-US');
    const sign = rounded < 0 ? '-' : showSign && rounded > 0 ? '+' : '';
    if (activeRegion.currencyCode === 'EUR') return `${sign}${absStr} €`;
    if (activeRegion.currencyCode === 'CAD') return `${sign}${absStr} $ CA`;
    return `${sign}$${absStr}`;
  };

  // Checklist state
  const [localCheckedItems, setLocalCheckedItems] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem('trading_app_tax_checklist');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const checkedItems = controlledCheckedItems !== undefined ? controlledCheckedItems : localCheckedItems;

  const toggleChecklist = (id: string) => {
    if (onToggleChecklist) {
      onToggleChecklist(id);
    } else {
      setLocalCheckedItems((prev) => {
        const next = { ...prev, [id]: !prev[id] };
        try {
          localStorage.setItem('trading_app_tax_checklist', JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    }
  };

  // Calculations for Simulator 1: Buy, Borrow, Die
  // If selling: Capital is reduced immediately by capital gains tax on the cash extracted
  const taxPaidOnSale = (cashNeeded * (capitalGainsTaxRate / 100));
  const remainingAssetIfSold = assetValue - cashNeeded;
  const portfolioAfterYearsIfSold = remainingAssetIfSold * Math.pow(1 + annualAssetReturn / 100, simYears);

  // If borrowing (Lombard): keep 100% of assetValue invested, pay annual loan interest
  const fullPortfolioAfterYears = assetValue * Math.pow(1 + annualAssetReturn / 100, simYears);
  const totalInterestPaid = cashNeeded * (lombardRate / 100) * simYears;
  const netWealthBorrowing = fullPortfolioAfterYears - cashNeeded - totalInterestPaid;
  const wealthAdvantageBorrowing = netWealthBorrowing - portfolioAfterYearsIfSold;

  // Calculations for Simulator 2: Holding vs Individual
  // Individual: each year gains are taxed or when trading actively, taxed at Flat Tax (30%) -> net compounding rate = return * (1 - 0.30)
  const individualNetRate = (holdAnnualGain * (1 - capitalGainsTaxRate / 100)) / 100;
  const individualFinalCapital = holdInitialCapital * Math.pow(1 + individualNetRate, holdYears);

  // Holding: reinvesting almost 100% gross (corporate tax on profit, remaining 85%-100% compounds inside corporate envelope)
  const holdingNetRate = (holdAnnualGain * (1 - holdCorporateTaxRate / 100)) / 100;
  const holdingFinalCapital = holdInitialCapital * Math.pow(1 + holdingNetRate, holdYears);
  const holdingAdvantage = holdingFinalCapital - individualFinalCapital;

  // Calculations for Simulator 3: Rental Depreciation vs Standard Rental
  const totalTaxRateNue = (marginalTaxRate + activeRegion.socialTaxRate) / 100;
  const annualTaxNue = annualRent * totalTaxRateNue;
  const tenYearTaxNue = annualTaxNue * 10;
  const annualDepreciation = (propertyPrice * 0.85) / 25 + (10000 / 7);
  const taxableProfitLMNP = Math.max(0, annualRent - annualDepreciation - 2000);
  const annualTaxLMNP = taxableProfitLMNP * totalTaxRateNue;
  const tenYearTaxLMNP = annualTaxLMNP * 10;
  const realEstateTaxSaved = tenYearTaxNue - tenYearTaxLMNP;

  // Checklist items adapted to the active fiscal region
  const CHECKLIST_ITEMS = [
    {
      id: 'chk_holding',
      category: language === 'fr' ? 'Structures' : 'Corporate',
      title: language === 'fr' ? activeRegion.holdingTitleFr : activeRegion.holdingTitleEn,
      desc: language === 'fr' ? activeRegion.holdingDescFr : activeRegion.holdingDescEn,
    },
    {
      id: 'chk_pea',
      category: language === 'fr' ? 'Enveloppes' : 'Tax-Sheltered',
      title: language === 'fr' ? activeRegion.shelteredTitleFr : activeRegion.shelteredTitleEn,
      desc: language === 'fr' ? activeRegion.shelteredDescFr : activeRegion.shelteredDescEn,
    },
    {
      id: 'chk_lmnp',
      category: language === 'fr' ? 'Immobilier' : 'Real Estate',
      title: language === 'fr' ? activeRegion.realEstateTitleFr : activeRegion.realEstateTitleEn,
      desc: language === 'fr' ? activeRegion.realEstateDescFr : activeRegion.realEstateDescEn,
    },
    {
      id: 'chk_lombard',
      category: language === 'fr' ? 'Crédit' : 'Credit',
      title: language === 'fr' ? 'Mise en place d’un Prêt garanti par Actifs' : 'Asset-Backed Loan / Credit Line',
      desc:
        language === 'fr'
          ? 'Emprunter contre son portefeuille d’actions ou d’or pour financer un besoin de liquidité sans déclencher de vente imposable.'
          : 'Borrow against your equities or gold portfolio for liquidity rather than triggering a taxable sale.',
    },
    {
      id: 'chk_loss_harvest',
      category: language === 'fr' ? 'Trading' : 'Trading',
      title: language === 'fr' ? 'Tax-Loss Harvesting en Fin d’Année' : 'Year-End Tax-Loss Harvesting',
      desc:
        language === 'fr'
          ? 'Clôturer tactiquement les positions perdantes pour compenser les gains en capital imposables de l’année.'
          : 'Strategically harvest realized losses to offset taxable capital gains before fiscal year end.',
    },
    {
      id: 'chk_per',
      category: language === 'fr' ? 'Retraite' : 'Retirement',
      title: language === 'fr' ? activeRegion.retirementTitleFr : activeRegion.retirementTitleEn,
      desc: language === 'fr' ? activeRegion.retirementDescFr : activeRegion.retirementDescEn,
    },
    {
      id: 'chk_donation',
      category: language === 'fr' ? 'Succession' : 'Estate',
      title: language === 'fr' ? activeRegion.estateTitleFr : activeRegion.estateTitleEn,
      desc: language === 'fr' ? activeRegion.estateDescFr : activeRegion.estateDescEn,
    },
    {
      id: 'chk_crypto_purge',
      category: 'Crypto',
      title: language === 'fr' ? 'Optimisation Fiscale Crypto' : 'Crypto Tax Optimization',
      desc: language === 'fr' ? activeRegion.cryptoDescFr : activeRegion.cryptoDescEn,
    },
  ];

  const completedCount = Object.values(checkedItems).filter(Boolean).length;
  const scorePercent = Math.round((completedCount / CHECKLIST_ITEMS.length) * 100);

  return (
    <div className="w-full space-y-4 sm:space-y-6">
      {/* Fiscal Region Selector Bar */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 sm:p-3.5 flex flex-wrap items-center gap-2">
        <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5 mr-1">
          <Globe className="w-4 h-4 text-cyan-400 shrink-0" />
          <span>{language === 'fr' ? 'Juridiction fiscale :' : 'Tax Jurisdiction:'}</span>
        </span>
        <div className="inline-flex flex-wrap items-center gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800">
          {(['ca', 'us', 'eu'] as TaxRegionId[]).map((id) => {
            const r = TAX_REGIONS[id];
            const isSelected = taxRegion === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleSelectRegion(id)}
                className={`px-2.5 py-1.5 rounded-md text-xs font-bold transition-colors whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                  isSelected
                    ? 'bg-cyan-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800'
                }`}
              >
                <span>{r.flag}</span>
                <span>{language === 'fr' ? r.labelFr : r.labelEn}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Navigation Sub-Tabs */}
      <div className="flex items-center bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs overflow-x-auto no-scrollbar gap-1">
        <button
          onClick={() => setActiveTab('strategies')}
          className={`flex items-center gap-1.5 px-3 py-2 rounded-lg font-bold transition-all whitespace-nowrap ${
            activeTab === 'strategies'
              ? 'bg-gradient-to-r from-indigo-600/30 to-blue-600/30 text-indigo-200 border border-indigo-500/40 shadow-sm'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Building2 className="w-4 h-4 text-indigo-400" />
          <span>{language === 'fr' ? '🏛️ Les 6 Piliers des Riches' : '🏛️ The 6 Pillars'}</span>
        </button>

        <button
          onClick={() => setActiveTab('simulators')}
          className={`flex items-center gap-1.5 px-3 py-2 rounded-lg font-bold transition-all whitespace-nowrap ${
            activeTab === 'simulators'
              ? 'bg-gradient-to-r from-emerald-600/30 to-teal-600/30 text-emerald-200 border border-emerald-500/40 shadow-sm'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Calculator className="w-4 h-4 text-emerald-400" />
          <span>{language === 'fr' ? '🎮 Simulateurs Interactifs' : '🎮 Live Simulators'}</span>
        </button>

        <button
          onClick={() => setActiveTab('profiles')}
          className={`flex items-center gap-1.5 px-3 py-2 rounded-lg font-bold transition-all whitespace-nowrap ${
            activeTab === 'profiles'
              ? 'bg-gradient-to-r from-cyan-600/30 to-blue-600/30 text-cyan-200 border border-cyan-500/40 shadow-sm'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Briefcase className="w-4 h-4 text-cyan-400" />
          <span>{language === 'fr' ? '💼 Fiches par Profil (Trader, Crypto, Immo)' : '💼 Investor Blueprints'}</span>
        </button>

        <button
          onClick={() => setActiveTab('succession')}
          className={`flex items-center gap-1.5 px-3 py-2 rounded-lg font-bold transition-all whitespace-nowrap ${
            activeTab === 'succession'
              ? 'bg-gradient-to-r from-amber-600/30 to-orange-600/30 text-amber-200 border border-amber-500/40 shadow-sm'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Scale className="w-4 h-4 text-amber-400" />
          <span>{language === 'fr' ? '🏰 Transmission & Succession' : '🏰 Estate & Succession'}</span>
        </button>

        <button
          onClick={() => setActiveTab('checklist')}
          className={`flex items-center gap-1.5 px-3 py-2 rounded-lg font-bold transition-all whitespace-nowrap ${
            activeTab === 'checklist'
              ? 'bg-gradient-to-r from-purple-600/30 to-indigo-600/30 text-purple-200 border border-purple-500/40 shadow-sm'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 text-purple-400" />
          <span>
            {language === 'fr' ? '📋 Diagnostic & Score Fiscal' : '📋 Tax Health Score'}
            <span className="ml-1.5 px-1.5 py-0.2 rounded bg-purple-500/20 text-purple-300 font-mono text-[10px]">
              {scorePercent}%
            </span>
          </span>
        </button>
      </div>

      {/* TAB 1: THE 6 PILLARS */}
      {activeTab === 'strategies' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* Pillar 1: Buy, Borrow, Die */}
            <div className="bg-slate-900/90 border border-indigo-500/30 hover:border-indigo-500/60 transition-all rounded-2xl p-4 sm:p-5 flex flex-col justify-between shadow-lg group">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="p-2.5 rounded-xl bg-indigo-500/20 border border-indigo-500/40 text-indigo-300 font-mono text-xs font-extrabold flex items-center gap-1.5">
                    <PiggyBank className="w-4 h-4" />
                    <span>{language === 'fr' ? 'PILIER #1' : 'PILLAR #1'}</span>
                  </div>
                  <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-bold">
                    {language === 'fr' ? 'La Dette = 0% Impôt' : 'Debt = 0% Tax'}
                  </span>
                </div>

                <div>
                  <h3 className="text-base sm:text-lg font-bold text-white group-hover:text-indigo-300 transition-colors">
                    « Buy, Borrow, Die »
                  </h3>
                  <p className="text-xs text-slate-400 mt-1">
                    {language === 'fr'
                      ? 'La stratégie ultime d’Elon Musk, Jeff Bezos et Bernard Arnault pour financer leur train de vie sans jamais vendre une seule action.'
                      : 'The master strategy used by billionaires to fund their lifestyle without ever triggering taxable asset sales.'}
                  </p>
                </div>

                <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 space-y-2 text-xs">
                  <div className="flex items-start gap-2">
                    <span className="text-emerald-400 font-bold">1.</span>
                    <span className="text-slate-300">
                      <strong>{language === 'fr' ? 'Acheter / Conserver (Buy) :' : 'Buy & Hold :'}</strong>{' '}
                      {language === 'fr'
                        ? 'Vos actions, cryptos ou biens immobiliers prennent de la valeur au fil des décennies.'
                        : 'Your equities, crypto, or real estate appreciate tax-free over decades.'}
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="text-cyan-400 font-bold">2.</span>
                    <span className="text-slate-300">
                      <strong>{language === 'fr' ? 'Emprunter (Borrow) :' : 'Borrow (Lombard Loan) :'}</strong>{' '}
                      {language === 'fr'
                        ? "Vous demandez un Prêt Lombard à la banque (garanti par vos actifs). Vous obtenez du cash à 2-3% d'intérêt. Un emprunt n'est PAS un revenu : $0 d'impôt !"
                        : 'You take out an asset-backed loan against your portfolio. Loan proceeds are NOT taxable income: $0 capital gains tax!'}
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="text-indigo-400 font-bold">3.</span>
                    <span className="text-slate-300">
                      <strong>{language === 'fr' ? 'Transmettre (Die) :' : 'Step-Up in Basis (Die) :'}</strong>{' '}
                      {language === 'fr'
                        ? "À votre décès, vos héritiers remboursent le prêt en vendant une partie des actifs avec réévaluation de la valeur de base (effacement des plus-values latentes)."
                        : 'Upon succession, heirs inherit assets with a stepped-up cost basis, wiping out lifetime capital gains taxes.'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between text-xs text-indigo-300 font-bold">
                <span>{language === 'fr' ? "Économie d'impôt : 30% à 45%" : 'Tax Savings: 30% to 45%'}</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </div>
            </div>

            {/* Pillar 2: Holding & Cascading Wealth */}
            <div className="bg-slate-900/90 border border-cyan-500/30 hover:border-cyan-500/60 transition-all rounded-2xl p-4 sm:p-5 flex flex-col justify-between shadow-lg group">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="p-2.5 rounded-xl bg-cyan-500/20 border border-cyan-500/40 text-cyan-300 font-mono text-xs font-extrabold flex items-center gap-1.5">
                    <Building2 className="w-4 h-4" />
                    <span>{language === 'fr' ? 'PILIER #2' : 'PILLAR #2'}</span>
                  </div>
                  <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 font-bold">
                    {language === 'fr' ? 'Régime Mère-Fille' : 'Holding Company'}
                  </span>
                </div>

                <div>
                  <h3 className="text-base sm:text-lg font-bold text-white group-hover:text-cyan-300 transition-colors">
                    {language === 'fr' ? 'Société Holding & Régime Mère-Fille' : 'Corporate Holding & Subsidiary Flow'}
                  </h3>
                  <p className="text-xs text-slate-400 mt-1">
                    {language === 'fr'
                      ? 'Faire remonter les bénéfices de vos activités de trading ou d’entreprise pour réinvestir 100% de la trésorerie brute.'
                      : 'Move operating profits into a parent holding entity to reinvest full gross capital with 95% tax exemption.'}
                  </p>
                </div>

                <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 space-y-2 text-xs">
                  <div className="flex items-start gap-2">
                    <span className="text-emerald-400 font-bold">✓</span>
                    <span className="text-slate-300">
                      <strong>{language === 'fr' ? 'Exonération à 95% :' : '95% Dividend Exemption :'}</strong>{' '}
                      {language === 'fr'
                        ? "Les dividendes transférés de votre filiale à votre holding ne sont imposés que sur une quote-part de 5% (soit moins de 1.25% d'impôt réel)."
                        : 'Dividends routed from trading/operating subs to your holding wrapper are 95% exempt from corporate tax.'}
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="text-emerald-400 font-bold">✓</span>
                    <span className="text-slate-300">
                      <strong>{language === 'fr' ? 'Apport-Cession :' : 'Tax Deferral on Roll-Over :'}</strong>{' '}
                      {language === 'fr'
                        ? "Revente de parts d'entreprise avec report d'imposition total à 100% si réinvesti dans l'économie active sous 3 ans."
                        : 'Sell corporate equity with 100% tax deferral if proceeds are redeployed into active businesses within 3 years.'}
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="text-emerald-400 font-bold">✓</span>
                    <span className="text-slate-300">
                      <strong>{language === 'fr' ? 'Déduction des charges :' : 'Full Expense Deductions :'}</strong>{' '}
                      {language === 'fr'
                        ? 'Déduction légale du matériel informatique, abonnements financiers, formations et bureaux professionnels.'
                        : 'Write off high-end hardware, Bloomberg/TradingView feeds, advisory, and dedicated workspace.'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between text-xs text-cyan-300 font-bold">
                <span>{language === 'fr' ? 'Multiplication du capital : +40% à +80%' : 'Compounding Advantage: +40% to +80%'}</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </div>
            </div>

            {/* Pillar 3: Real Estate Depreciation (LMNP / SCI IS) */}
            <div className="bg-slate-900/90 border border-amber-500/30 hover:border-amber-500/60 transition-all rounded-2xl p-4 sm:p-5 flex flex-col justify-between shadow-lg group">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="p-2.5 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-300 font-mono text-xs font-extrabold flex items-center gap-1.5">
                    <Home className="w-4 h-4" />
                    <span>{language === 'fr' ? 'PILIER #3' : 'PILLAR #3'}</span>
                  </div>
                  <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 font-bold">
                    {language === 'fr' ? 'Déficit Fictif' : 'Depreciation Shield'}
                  </span>
                </div>

                <div>
                  <h3 className="text-base sm:text-lg font-bold text-white group-hover:text-amber-300 transition-colors">
                    {language === 'fr' ? 'LMNP & Amortissement Immobilier' : 'Real Estate Depreciation (Cost Segregation)'}
                  </h3>
                  <p className="text-xs text-slate-400 mt-1">
                    {language === 'fr'
                      ? 'L’astuce légale la plus puissante en immobilier : déduire l’usure comptable des murs pour effacer 100% de l’impôt sur les loyers.'
                      : 'The most powerful real estate tool: deduct non-cash building and furniture depreciation to achieve zero taxable rental profit.'}
                  </p>
                </div>

                <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 space-y-2 text-xs">
                  <div className="flex items-start gap-2">
                    <span className="text-amber-400 font-bold">🏠</span>
                    <span className="text-slate-300">
                      <strong>{language === 'fr' ? 'Amortissement de la Pierre (85%) :' : 'Structure Depreciation (85%) :'}</strong>{' '}
                      {language === 'fr'
                        ? "Vous déduisez chaque année 3% à 4% de la valeur de l'immeuble sur vos revenus locatifs."
                        : 'Deduct 3% to 4% of physical property value yearly against gross rental income.'}
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="text-amber-400 font-bold">🛋️</span>
                    <span className="text-slate-300">
                      <strong>{language === 'fr' ? 'Amortissement du Mobilier (100%) :' : 'Furniture & Fixtures (100%) :'}</strong>{' '}
                      {language === 'fr'
                        ? 'Meubles, électroménager et équipements amortis sur 5 à 10 ans.'
                        : 'Appliances, furniture, and fittings fully written off over 5 to 10 years.'}
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="text-amber-400 font-bold">📉</span>
                    <span className="text-slate-300">
                      <strong>{language === 'fr' ? "$0 d'Impôt pendant 15-20 ans :" : '$0 Tax for 15-20 Years :'}</strong>{' '}
                      {language === 'fr'
                        ? "Le cashflow rentre directement dans votre poche alors que la comptabilité affiche un résultat nul ou déficitaire grâce à l'amortissement."
                        : 'Pocket positive net cash flow while taxable accounting income shows zero or loss.'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between text-xs text-amber-300 font-bold">
                <span>{language === 'fr' ? 'Économie vs Location Nue : 47.2% / an' : 'Advantage vs Bare Rental: 47.2% / yr'}</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </div>
            </div>

            {/* Pillar 4: Tax Sheltered Wrappers */}
            <div className="bg-slate-900/90 border border-emerald-500/30 hover:border-emerald-500/60 transition-all rounded-2xl p-4 sm:p-5 flex flex-col justify-between shadow-lg group">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="p-2.5 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-mono text-xs font-extrabold flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4" />
                    <span>{language === 'fr' ? 'PILIER #4' : 'PILLAR #4'}</span>
                  </div>
                  <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-bold">
                    {language === 'fr' ? 'Enveloppes Blindées' : 'Tax-Free Wrappers'}
                  </span>
                </div>

                <div>
                  <h3 className="text-base sm:text-lg font-bold text-white group-hover:text-emerald-300 transition-colors">
                    {language === 'fr' ? 'Enveloppes Fiscales Exonérées & Assurance-Vie Lux' : 'Tax-Sheltered Accounts & International Life Insurance'}
                  </h3>
                  <p className="text-xs text-slate-400 mt-1">
                    {language === 'fr'
                      ? 'Profiter des niches d’exonération totale d’impôt sur le revenu et des super-privilèges de sécurité bancaire.'
                      : 'Utilize specialized accounts with total income tax exemption and elite asset protection.'}
                  </p>
                </div>

                <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 space-y-2 text-xs">
                  <div className="flex items-start gap-2">
                    <span className="text-emerald-400 font-bold">🛡️</span>
                    <span className="text-slate-300">
                      <strong>{language === 'fr' ? 'Comptes Défiscalisés (Plafond $150k+) :' : 'Tax-Sheltered Accounts ($150k+ Cap) :'}</strong>{' '}
                      {language === 'fr'
                        ? "0% d'impôt sur le revenu sur les plus-values et dividendes (PEA, Roth IRA, TFSA). Arbitrage d'actions et ETFs 100% défiscalisé sans friction annuelle."
                        : '0% capital gains tax on stock & ETF trades inside tax-advantaged retirement/investment wrappers.'}
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="text-emerald-400 font-bold">🇱🇺</span>
                    <span className="text-slate-300">
                      <strong>{language === 'fr' ? 'Assurance-Vie Lux (Triangle de Sécurité) :' : 'Luxembourg Life Policy (Super Privilege) :'}</strong>{' '}
                      {language === 'fr'
                        ? "Protection totale de vos dépôts (fonds cantonnés insaisissables par l'État), neutralité fiscale internationale et crédit lombard simplifié."
                        : 'Total depositor protection via ring-fenced bank assets, international tax neutrality, and effortless Lombard credit lines.'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between text-xs text-emerald-300 font-bold">
                <span>{language === 'fr' ? 'Zéro frottement fiscal lors des arbitrages' : 'Zero tax drag on rebalancing trades'}</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </div>
            </div>

            {/* Pillar 5: Tax-Loss Harvesting */}
            <div className="bg-slate-900/90 border border-rose-500/30 hover:border-rose-500/60 transition-all rounded-2xl p-4 sm:p-5 flex flex-col justify-between shadow-lg group">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="p-2.5 rounded-xl bg-rose-500/20 border border-rose-500/40 text-rose-300 font-mono text-xs font-extrabold flex items-center gap-1.5">
                    <TrendingUp className="w-4 h-4" />
                    <span>{language === 'fr' ? 'PILIER #5' : 'PILLAR #5'}</span>
                  </div>
                  <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40 font-bold">
                    {language === 'fr' ? 'Effacement Fiscal' : 'Loss Harvesting'}
                  </span>
                </div>

                <div>
                  <h3 className="text-base sm:text-lg font-bold text-white group-hover:text-rose-300 transition-colors">
                    {language === 'fr' ? 'Tax-Loss Harvesting (Purger les Pertes)' : 'Tax-Loss Harvesting (Wipe Out Gains)'}
                  </h3>
                  <p className="text-xs text-slate-400 mt-1">
                    {language === 'fr'
                      ? 'La technique utilisée par les hedge funds chaque fin d’année pour ramener leur assiette imposable à zéro.'
                      : 'The hedge fund technique to systematically offset capital gains with realized tax losses before December 31.'}
                  </p>
                </div>

                <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 space-y-2 text-xs">
                  <div className="flex items-start gap-2">
                    <span className="text-rose-400 font-bold">1.</span>
                    <span className="text-slate-300">
                      {language === 'fr'
                        ? 'Vous avez réalisé +$50,000 de gains imposables sur l’année.'
                        : 'You realized +$50,000 in taxable trading gains throughout the year.'}
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="text-rose-400 font-bold">2.</span>
                    <span className="text-slate-300">
                      {language === 'fr'
                        ? 'Vous vendez des positions en perte latente de -$30,000 en décembre pour acter la perte fiscale.'
                        : 'You harvest -$30,000 in unrealized losses before year end to offset taxable income.'}
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="text-rose-400 font-bold">3.</span>
                    <span className="text-slate-300">
                      {language === 'fr'
                        ? 'Votre gain net imposable passe de $50,000 à $20,000. Vous rachetez immédiatement le même actif ou un actif corrélé (ex: Nasdaq vs S&P 500).'
                        : 'Your net taxable gain falls to $20,000. You immediately redeploy into correlated assets.'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between text-xs text-rose-300 font-bold">
                <span>{language === 'fr' ? "Économie directe : jusqu'à 30% du montant des pertes" : 'Direct savings: up to 30% of harvested losses'}</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </div>
            </div>

            {/* Pillar 6: International Relocation & Dual Tax Treaties */}
            <div className="bg-slate-900/90 border border-purple-500/30 hover:border-purple-500/60 transition-all rounded-2xl p-4 sm:p-5 flex flex-col justify-between shadow-lg group">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="p-2.5 rounded-xl bg-purple-500/20 border border-purple-500/40 text-purple-300 font-mono text-xs font-extrabold flex items-center gap-1.5">
                    <Globe className="w-4 h-4" />
                    <span>{language === 'fr' ? 'PILIER #6' : 'PILLAR #6'}</span>
                  </div>
                  <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-500/40 font-bold">
                    {language === 'fr' ? 'Géofiscalité' : 'International Jurisdictions'}
                  </span>
                </div>

                <div>
                  <h3 className="text-base sm:text-lg font-bold text-white group-hover:text-purple-300 transition-colors">
                    {language === 'fr' ? 'Arbitrage Territorial & Résidence Fiscale' : 'Territorial Arbitrage & Tax Residency'}
                  </h3>
                  <p className="text-xs text-slate-400 mt-1">
                    {language === 'fr'
                      ? 'Comment les investisseurs internationaux choisissent des juridictions à fiscalité 0% ou réduite sur les plus-values.'
                      : 'How global investors legally optimize their residency across jurisdictions with zero capital gains tax.'}
                  </p>
                </div>

                <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 space-y-2 text-xs">
                  <div className="flex items-start gap-2">
                    <span className="text-purple-400 font-bold">🇦🇪</span>
                    <span className="text-slate-300">
                      <strong>{language === 'fr' ? 'Émirats / Dubaï :' : 'UAE / Dubai :'}</strong>{' '}
                      {language === 'fr'
                        ? "0% d'impôt sur le revenu, 0% sur les plus-values de trading, 0% sur les cryptomonnaies."
                        : '0% personal income tax, 0% capital gains tax on trading, 0% tax on crypto.'}
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="text-purple-400 font-bold">🇦🇩</span>
                    <span className="text-slate-300">
                      <strong>{language === 'fr' ? 'Andorre :' : 'Andorra :'}</strong>{' '}
                      {language === 'fr'
                        ? "Impôt plafonné à 10% maximum, 0% sur les plus-values d'actions cotées internationales."
                        : 'Personal income tax capped at 10%, 0% tax on listed international equities.'}
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="text-purple-400 font-bold">🇨🇭</span>
                    <span className="text-slate-300">
                      <strong>{language === 'fr' ? 'Suisse (Investisseur Privé) :' : 'Switzerland (Private Wealth) :'}</strong>{' '}
                      {language === 'fr'
                        ? "Exonération totale d'impôt sur les gains en capital mobiliers pour les particuliers."
                        : 'Complete exemption from capital gains tax on movable assets for non-professional investors.'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between text-xs text-purple-300 font-bold">
                <span>{language === 'fr' ? 'Respect strict des 183 jours & substance' : 'Strict 183-day rule & economic substance'}</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: LIVE SIMULATORS */}
      {activeTab === 'simulators' && (
        <div className="space-y-6">
          {/* Simulator 1: Buy, Borrow, Die Calculator */}
          <div className="bg-slate-900/95 border border-indigo-500/40 rounded-2xl p-3.5 sm:p-6 shadow-xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-500/20 pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
                  <Calculator className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-white">
                    {language === 'fr' ? 'Simulateur 1 : « Buy, Borrow, Die » vs « Vendre ses Actifs »' : 'Simulator 1: Buy, Borrow, Die vs Liquidating Assets'}
                  </h3>
                  <p className="text-xs text-slate-400">
                    {language === 'fr'
                      ? `Comparez l’impact d’un emprunt collatéralisé (${lombardRate}%) vs la vente d’actifs soumise à l’impôt (${capitalGainsTaxRate}% — ${activeRegion.labelFr}).`
                      : `Compare taking a collateralized loan (${lombardRate}%) vs selling assets subject to ${capitalGainsTaxRate}% tax (${activeRegion.labelEn}).`}
                  </p>
                </div>
              </div>
              <span className="px-3 py-1 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 text-xs font-mono font-bold">
                {activeRegion.flag} {activeRegion.currencyCode}
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Inputs */}
              <div className="lg:col-span-5 space-y-4 bg-slate-950 p-4 rounded-xl border border-slate-800 text-xs">
                <div>
                  <div className="flex justify-between font-bold text-slate-300 mb-1">
                    <span>{language === 'fr' ? "Valeur du Portefeuille d'Actifs" : 'Asset Portfolio Value'}</span>
                    <span className="text-cyan-400 font-mono">{formatMoney(assetValue)}</span>
                  </div>
                  <input
                    type="range"
                    min="50000"
                    max="5000000"
                    step="50000"
                    value={assetValue}
                    onChange={(e) => setAssetValue(Number(e.target.value))}
                    className="w-full accent-cyan-500 cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex justify-between font-bold text-slate-300 mb-1">
                    <span>{language === 'fr' ? 'Besoin de Liquidité (Cash)' : 'Liquidity / Cash Needed'}</span>
                    <span className="text-emerald-400 font-mono">{formatMoney(cashNeeded)}</span>
                  </div>
                  <input
                    type="range"
                    min="10000"
                    max={Math.min(assetValue * 0.6, 1000000)}
                    step="10000"
                    value={cashNeeded}
                    onChange={(e) => setCashNeeded(Number(e.target.value))}
                    className="w-full accent-emerald-500 cursor-pointer"
                  />
                  <span className="text-[10px] text-slate-500 block mt-0.5">
                    {language === 'fr'
                      ? `Ratio LTV : ${((cashNeeded / assetValue) * 100).toFixed(1)}% (sécurisé < 50%)`
                      : `LTV Ratio: ${((cashNeeded / assetValue) * 100).toFixed(1)}% (safe < 50%)`}
                  </span>
                </div>

                <div className="grid grid-cols-1 xs:grid-cols-2 gap-2.5 sm:gap-3">
                  <div>
                    <label className="block text-slate-400 font-medium mb-1">
                      {language === 'fr' ? 'Rendement Annuel Actif (%)' : 'Annual Asset Growth (%)'}
                    </label>
                    <input
                      type="number"
                      value={annualAssetReturn}
                      onChange={(e) => setAnnualAssetReturn(Number(e.target.value))}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg p-2 text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 font-medium mb-1">
                      {language === 'fr' ? activeRegion.loanLabelFr : activeRegion.loanLabelEn}
                    </label>
                    <input
                      type="number"
                      value={lombardRate}
                      step="0.1"
                      onChange={(e) => setLombardRate(Number(e.target.value))}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg p-2 text-white font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 xs:grid-cols-2 gap-2.5 sm:gap-3">
                  <div>
                    <label className="block text-slate-400 font-medium mb-1">
                      {language === 'fr' ? 'Durée (Années)' : 'Duration (Years)'}
                    </label>
                    <input
                      type="number"
                      value={simYears}
                      min="1"
                      max="20"
                      onChange={(e) => setSimYears(Number(e.target.value))}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg p-2 text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 font-medium mb-1">
                      {language === 'fr' ? `${activeRegion.capitalGainsLabelFr} (%)` : `${activeRegion.capitalGainsLabelEn} (%)`}
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={capitalGainsTaxRate}
                      onChange={(e) => setCapitalGainsTaxRate(Number(e.target.value))}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg p-2 text-white font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Outputs & Comparison */}
              <div className="lg:col-span-7 space-y-4 flex flex-col justify-between">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Option A: Sell Assets */}
                  <div className="bg-rose-950/30 border border-rose-500/40 rounded-xl p-4 space-y-2">
                    <span className="text-xs font-mono font-bold text-rose-300 uppercase block">
                      {language === 'fr' ? "Option A : Vendre l'Actif" : 'Option A: Sell Asset for Cash'}
                    </span>
                    <div className="text-xl sm:text-2xl font-black text-white font-mono">
                      {formatMoney(portfolioAfterYearsIfSold)}
                    </div>
                    <div className="text-xs text-rose-200/80 space-y-1 pt-1 border-t border-rose-500/20">
                      <div>
                        {language === 'fr' ? 'Impôt immédiat perdu : ' : 'Immediate Tax Paid: '}
                        <strong>-{formatMoney(taxPaidOnSale)}</strong>
                      </div>
                      <div>
                        {language === 'fr' ? 'Capital restant qui travaille : ' : 'Remaining Invested Capital: '}
                        <strong>{formatMoney(assetValue - cashNeeded)}</strong>
                      </div>
                    </div>
                  </div>

                  {/* Option B: Borrow against Asset */}
                  <div className="bg-emerald-950/40 border border-emerald-500/50 rounded-xl p-4 space-y-2 shadow-[0_0_20px_rgba(16,185,129,0.15)]">
                    <span className="text-xs font-mono font-bold text-emerald-300 uppercase block">
                      {language === 'fr' ? 'Option B : Buy & Borrow' : 'Option B: Buy & Borrow (0% Tax)'}
                    </span>
                    <div className="text-xl sm:text-2xl font-black text-emerald-300 font-mono">
                      {formatMoney(netWealthBorrowing)}
                    </div>
                    <div className="text-xs text-emerald-200/80 space-y-1 pt-1 border-t border-emerald-500/20">
                      <div>
                        {language === 'fr' ? 'Impôt sur le cash : ' : 'Tax on Cash Extracted: '}
                        <strong>{formatMoney(0)} ({language === 'fr' ? 'Dette non-imposable' : 'Non-Taxable Debt'})</strong>
                      </div>
                      <div>
                        {language === 'fr' ? "Intérêts d'emprunt payés : " : 'Total Loan Interest Paid: '}
                        <strong>-{formatMoney(totalInterestPaid)}</strong>
                      </div>
                      <div>
                        {language === 'fr' ? 'Capital initial intact : ' : 'Compounding Asset Base: '}
                        <strong>{formatMoney(assetValue)}</strong>
                      </div>
                    </div>
                  </div>
                </div>

                {/* The Net Advantage Banner */}
                <div className="bg-gradient-to-r from-emerald-900/60 to-teal-900/60 border border-emerald-500/50 rounded-xl p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="text-xs uppercase font-mono text-emerald-300 font-bold block">
                      {language === 'fr' ? 'Gain Net de Patrimoine (Grâce à l’Emprunt) :' : 'Net Wealth Advantage (Via Collateralized Debt):'}
                    </span>
                    <div className="text-2xl sm:text-3xl font-black text-white font-mono">
                      {formatMoney(wealthAdvantageBorrowing, true)}
                    </div>
                  </div>
                  <div className="p-3 bg-emerald-500/20 rounded-xl text-emerald-300 border border-emerald-500/40 shrink-0">
                    <TrendingUp className="w-6 h-6" />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Simulator 2: Holding Company vs Individual */}
          <div className="bg-slate-900/95 border border-cyan-500/40 rounded-2xl p-3.5 sm:p-6 shadow-xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/20 pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-white">
                    {language === 'fr' ? 'Simulateur 2 : Intérêts Composés — Holding IS vs Particulier Flat-Tax' : 'Simulator 2: Compound Tax Deferral — Holding vs Individual'}
                  </h3>
                  <p className="text-xs text-slate-400">
                    {language === 'fr'
                      ? `Comparez la capitalisation en société (${holdCorporateTaxRate}%) vs en personnel (${capitalGainsTaxRate}%) selon ${activeRegion.labelFr}.`
                      : `Compare compounding inside a corporation (${holdCorporateTaxRate}%) vs personally (${capitalGainsTaxRate}%) for ${activeRegion.labelEn}.`}
                  </p>
                </div>
              </div>
              <span className="px-3 py-1 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 text-xs font-mono font-bold">
                {activeRegion.flag} {activeRegion.currencyCode}
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 space-y-4 bg-slate-950 p-4 rounded-xl border border-slate-800 text-xs">
                <div>
                  <div className="flex justify-between font-bold text-slate-300 mb-1">
                    <span>{language === 'fr' ? 'Capital Initial de Départ' : 'Initial Starting Capital'}</span>
                    <span className="text-cyan-400 font-mono">{formatMoney(holdInitialCapital)}</span>
                  </div>
                  <input
                    type="range"
                    min="10000"
                    max="1000000"
                    step="10000"
                    value={holdInitialCapital}
                    onChange={(e) => setHoldInitialCapital(Number(e.target.value))}
                    className="w-full accent-cyan-500 cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex justify-between font-bold text-slate-300 mb-1">
                    <span>{language === 'fr' ? 'Performance Annuelle Moyenne (%)' : 'Average Annual Gross Gain (%)'}</span>
                    <span className="text-emerald-400 font-mono">{holdAnnualGain}% / {language === 'fr' ? 'an' : 'yr'}</span>
                  </div>
                  <input
                    type="range"
                    min="4"
                    max="30"
                    step="1"
                    value={holdAnnualGain}
                    onChange={(e) => setHoldAnnualGain(Number(e.target.value))}
                    className="w-full accent-emerald-500 cursor-pointer"
                  />
                </div>

                <div className="grid grid-cols-1 xs:grid-cols-2 gap-2.5 sm:gap-3">
                  <div>
                    <label className="block text-slate-400 font-medium mb-1">
                      {language === 'fr' ? 'Horizon (Années)' : 'Time Horizon (Years)'}
                    </label>
                    <input
                      type="number"
                      value={holdYears}
                      min="1"
                      max="30"
                      onChange={(e) => setHoldYears(Number(e.target.value))}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg p-2 text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 font-medium mb-1">
                      {language === 'fr' ? activeRegion.corporateTaxLabelFr : activeRegion.corporateTaxLabelEn}
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={holdCorporateTaxRate}
                      onChange={(e) => setHoldCorporateTaxRate(Number(e.target.value))}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg p-2 text-white font-mono"
                    />
                  </div>
                </div>
              </div>

              <div className="lg:col-span-7 space-y-4 flex flex-col justify-between">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="bg-slate-950 border border-rose-500/40 rounded-xl p-4 space-y-2">
                    <span className="text-xs font-mono font-bold text-rose-300 uppercase block">
                      {language === 'fr'
                        ? `Particulier (Impôt ${capitalGainsTaxRate}%)`
                        : `Individual (Annual ${capitalGainsTaxRate}% Tax Drag)`}
                    </span>
                    <div className="text-xl sm:text-2xl font-black text-white font-mono">
                      {formatMoney(individualFinalCapital)}
                    </div>
                    <p className="text-[11px] text-slate-400">
                      {language === 'fr'
                        ? `Rendement net annuel composé rogné à ${(holdAnnualGain * (1 - capitalGainsTaxRate / 100)).toFixed(1)}% à cause des ponctions fiscales annuelles.`
                        : `Net compound annual return reduced to ${(holdAnnualGain * (1 - capitalGainsTaxRate / 100)).toFixed(1)}% due to yearly tax friction.`}
                    </p>
                  </div>

                  <div className="bg-cyan-950/40 border border-cyan-500/50 rounded-xl p-4 space-y-2 shadow-[0_0_20px_rgba(6,182,212,0.15)]">
                    <span className="text-xs font-mono font-bold text-cyan-300 uppercase block">
                      {language === 'fr' ? `Société / Holding (${holdCorporateTaxRate}%)` : `Corporate Wrapper (${holdCorporateTaxRate}%)`}
                    </span>
                    <div className="text-xl sm:text-2xl font-black text-cyan-300 font-mono">
                      {formatMoney(holdingFinalCapital)}
                    </div>
                    <p className="text-[11px] text-cyan-200/80">
                      {language === 'fr'
                        ? `Rendement net composé conservé à ${(holdAnnualGain * (1 - holdCorporateTaxRate / 100)).toFixed(1)}% à l'intérieur de la société.`
                        : `Net compound return sustained at ${(holdAnnualGain * (1 - holdCorporateTaxRate / 100)).toFixed(1)}% inside the corporate structure.`}
                    </p>
                  </div>
                </div>

                <div className="bg-gradient-to-r from-cyan-900/60 to-blue-900/60 border border-cyan-500/50 rounded-xl p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="text-xs uppercase font-mono text-cyan-300 font-bold block">
                      {language === 'fr' ? 'Surplus de Capital Généré par la Société :' : 'Extra Capital Generated by Corporate Wrapper:'}
                    </span>
                    <div className="text-2xl sm:text-3xl font-black text-white font-mono">
                      {formatMoney(holdingAdvantage, true)}
                    </div>
                  </div>
                  <div className="p-3 bg-cyan-500/20 rounded-xl text-cyan-300 border border-cyan-500/40 shrink-0">
                    <Sparkles className="w-6 h-6" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: INVESTOR BLUEPRINTS */}
      {activeTab === 'profiles' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Blueprint: Day-Trader & Scalper */}
            <div className="bg-slate-900/90 border border-indigo-500/30 rounded-2xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                  <TrendingUp className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-base font-bold text-white">
                    {language === 'fr' ? 'Profil 1 : Trader Actif & Prop Firm Trader' : 'Profile 1: Active Trader & Prop Firm Trader'}
                  </h4>
                  <span className="text-[10px] font-mono text-indigo-400 uppercase">
                    {language === 'fr' ? "Stratégie Société à l'IS (SASU / LLC)" : 'Corporate Entity Strategy (IS / LLC)'}
                  </span>
                </div>
              </div>
              <p className="text-xs text-slate-300">
                {language === 'fr'
                  ? 'Si vous tradez activement (Forex, Indices, Crypto) ou recevez des paiements de Prop Firms (FTMO, FundedNext) :'
                  : 'If you actively trade (Forex, Indices, Crypto) or receive payouts from Prop Firms (FTMO, FundedNext):'}
              </p>
              <div className="space-y-2 text-xs bg-slate-950 p-3 rounded-xl border border-slate-800">
                <div className="flex items-start gap-2">
                  <span className="text-indigo-400 font-bold">1.</span>
                  <span className="text-slate-300">
                    <strong>{language === 'fr' ? 'Créer une Société (SASU / LLC) :' : 'Incorporate an Entity (LLC / Corp) :'}</strong>{' '}
                    {language === 'fr'
                      ? "Vos gains ne sont plus taxés à titre personnel. Vous passez au régime d'Impôt sur les Sociétés (15% jusqu'à $42,500 de bénéfice)."
                      : 'Profits are protected from direct personal income tax, qualifying for lower corporate tax brackets.'}
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="text-indigo-400 font-bold">2.</span>
                  <span className="text-slate-300">
                    <strong>{language === 'fr' ? 'Déduire 100% de vos Outils de Travail :' : 'Deduct 100% of Trading Expenses :'}</strong>{' '}
                    {language === 'fr'
                      ? 'Écrans, ordinateurs, abonnement TradingView, flux Reuters, frais de challenges Prop Firm, internet, électricité et bureau.'
                      : 'Monitors, trading workstations, TradingView/Bloomberg feeds, evaluation fees, gigabit internet, and office space.'}
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="text-indigo-400 font-bold">3.</span>
                  <span className="text-slate-300">
                    <strong>{language === 'fr' ? 'Report Illimité des Pertes :' : 'Indefinite Loss Carryforward :'}</strong>{' '}
                    {language === 'fr'
                      ? 'Si vous subissez un mois négatif, la perte vient en déduction directe des bénéfices futurs sans prescription temporelle.'
                      : 'Drawdown months generate loss deductions that directly offset future profits with no expiration.'}
                  </span>
                </div>
              </div>
            </div>

            {/* Blueprint: Crypto Long Term Investor */}
            <div className="bg-slate-900/90 border border-amber-500/30 rounded-2xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-500/30">
                  <Coins className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-base font-bold text-white">
                    {language === 'fr' ? 'Profil 2 : Investisseur Crypto & DeFi' : 'Profile 2: Crypto & DeFi Investor'}
                  </h4>
                  <span className="text-[10px] font-mono text-amber-400 uppercase">
                    {language === 'fr' ? 'Don-Cession & Emprunts Collatéraux' : 'Donation-Sale & Collateralized Loans'}
                  </span>
                </div>
              </div>
              <p className="text-xs text-slate-300">
                {language === 'fr'
                  ? 'Comment sortir ou utiliser ses gains en crypto (BTC, ETH, SOL) sans payer 30% de Flat Tax :'
                  : 'How to monetize and utilize crypto gains (BTC, ETH, SOL) without triggering 30% tax events:'}
              </p>
              <div className="space-y-2 text-xs bg-slate-950 p-3 rounded-xl border border-slate-800">
                <div className="flex items-start gap-2">
                  <span className="text-amber-400 font-bold">1.</span>
                  <span className="text-slate-300">
                    <strong>{language === 'fr' ? 'Stablecoins & Arbitrage Crypto-to-Crypto :' : 'Crypto-to-Crypto Swaps :'}</strong>{' '}
                    {language === 'fr'
                      ? "L'échange entre cryptomonnaies (ex: BTC ➔ USDT) n'est pas un fait générateur d'impôt dans la plupart des juridictions."
                      : 'Swapping between crypto assets (e.g. BTC to USDT) is non-taxable in many jurisdictions until fiat off-ramp.'}
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="text-amber-400 font-bold">2.</span>
                  <span className="text-slate-300">
                    <strong>{language === 'fr' ? 'Don-Cession de Cryptos :' : 'Gift & Step-Up in Basis :'}</strong>{' '}
                    {language === 'fr'
                      ? "Donner des cryptos à un enfant ou conjoint (abattement de $100k). La plus-value latente est purgée au moment du don. Le bénéficiaire peut vendre à $0 d'impôt."
                      : 'Gift appreciated coins to family under gift allowances; unrealized capital gains are legally wiped clean before liquidation.'}
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="text-amber-400 font-bold">3.</span>
                  <span className="text-slate-300">
                    <strong>{language === 'fr' ? 'Emprunt DeFi / CeFi :' : 'DeFi / CeFi Overcollateralized Loans :'}</strong>{' '}
                    {language === 'fr'
                      ? "Déposer du Bitcoin en collatéral pour emprunter des USDC ou USD₮. Le cash obtenu n'est pas imposable."
                      : 'Lock BTC as collateral on Aave/Compound to borrow USDC. Cash obtained from debt is 100% tax-free.'}
                  </span>
                </div>
              </div>
            </div>

            {/* Blueprint: Entrepreneur & Freelance */}
            <div className="bg-slate-900/90 border border-cyan-500/30 rounded-2xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                  <Briefcase className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-base font-bold text-white">
                    {language === 'fr' ? 'Profil 3 : Entrepreneur & Consultant' : 'Profile 3: Entrepreneur & Consultant'}
                  </h4>
                  <span className="text-[10px] font-mono text-cyan-400 uppercase">
                    {language === 'fr' ? 'Arbitrage Rémunération & PEE' : 'Salary vs Dividend Optimization'}
                  </span>
                </div>
              </div>
              <p className="text-xs text-slate-300">
                {language === 'fr'
                  ? "Optimisation du package de rémunération et de capitalisation d'entreprise :"
                  : 'Executive compensation structuring and tax-free retained earnings:'}
              </p>
              <div className="space-y-2 text-xs bg-slate-950 p-3 rounded-xl border border-slate-800">
                <div className="flex items-start gap-2">
                  <span className="text-cyan-400 font-bold">1.</span>
                  <span className="text-slate-300">
                    <strong>{language === 'fr' ? 'Salaire Minimum + Dividendes :' : 'Optimal Salary + Dividends :'}</strong>{' '}
                    {language === 'fr'
                      ? 'Prendre juste assez de salaire pour valider ses trimestres de retraite, et verser le reste en dividendes ou capitaliser dans la holding.'
                      : 'Take base statutory salary for pension credits, channeling remainder via corporate dividends or holding capitalization.'}
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="text-cyan-400 font-bold">2.</span>
                  <span className="text-slate-300">
                    <strong>{language === 'fr' ? "Plan d'Épargne Entreprise (PEE / 401k) :" : 'Corporate Profit Sharing (401k / PEE) :'}</strong>{' '}
                    {language === 'fr'
                      ? "Verser de l'intéressement et de l'abondement (jusqu'à ~$10k/an) exonéré d'impôt sur le revenu et de cotisations patronales."
                      : 'Allocate tax-exempt profit-sharing bonuses directly into company-sponsored investment savings.'}
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="text-cyan-400 font-bold">3.</span>
                  <span className="text-slate-300">
                    <strong>{language === 'fr' ? "PER / Retraite d'Entreprise :" : 'Deductible Retirement Plans :'}</strong>{' '}
                    {language === 'fr'
                      ? "Déduction immédiate du résultat de l'entreprise tout en construisant une rente ou un capital non-imposé à l'entrée."
                      : 'Direct deduction from corporate gross profit while accumulating tax-deferred compound returns.'}
                  </span>
                </div>
              </div>
            </div>

            {/* Blueprint: Real Estate Investor */}
            <div className="bg-slate-900/90 border border-emerald-500/30 rounded-2xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  <Home className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-base font-bold text-white">
                    {language === 'fr' ? 'Profil 4 : Investisseur Immobilier' : 'Profile 4: Real Estate Tycoon'}
                  </h4>
                  <span className="text-[10px] font-mono text-emerald-400 uppercase">
                    {language === 'fr' ? "Amortissement Réel & Société à l'IS" : 'Depreciation & Real Estate Entities'}
                  </span>
                </div>
              </div>
              <p className="text-xs text-slate-300">
                {language === 'fr'
                  ? "Bâtir un parc immobilier à haut rendement sans payer d'impôt sur les loyers :"
                  : 'Building high cash flow real estate portfolios with zero tax leakage:'}
              </p>
              <div className="space-y-2 text-xs bg-slate-950 p-3 rounded-xl border border-slate-800">
                <div className="flex items-start gap-2">
                  <span className="text-emerald-400 font-bold">1.</span>
                  <span className="text-slate-300">
                    <strong>{language === 'fr' ? 'Bannir la Location Nue :' : 'Avoid Bare Unfurnished Rentals :'}</strong>{' '}
                    {language === 'fr'
                      ? 'La location nue sans déduction d’amortissement est taxée à la tranche marginale + prélèvements sociaux (plus de 50% d’impôt).'
                      : 'Direct unfurnished rents without non-cash depreciation face harsh top marginal tax brackets (>45%).'}
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="text-emerald-400 font-bold">2.</span>
                  <span className="text-slate-300">
                    <strong>{language === 'fr' ? 'Amortissement Comptable au Réel :' : 'Cost Segregation & Depreciation :'}</strong>{' '}
                    {language === 'fr'
                      ? "Permet d'amortir la valeur du bien sans réintégration de l'amortissement lors de la revente dans les régimes privilégiés."
                      : 'Deduct annual structural and fixture depreciation to offset 100% of collected rent.'}
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="text-emerald-400 font-bold">3.</span>
                  <span className="text-slate-300">
                    <strong>{language === 'fr' ? "Société à l'IS pour les Gros Parcs :" : 'Real Estate LLCs for Large Portfolios :'}</strong>{' '}
                    {language === 'fr'
                      ? 'Idéal pour réinvestir les cashflows dans de nouveaux biens sans fiscalité personnelle.'
                      : 'Reinvest gross cash flow straight into new acquisitions without personal dividend taxes.'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: ESTATE & SUCCESSION */}
      {activeTab === 'succession' && (
        <div className="space-y-4">
          <div className="bg-slate-900/95 border border-amber-500/40 rounded-2xl p-4 sm:p-6 shadow-xl space-y-4">
            <div className="flex items-center gap-3 border-b border-amber-500/20 pb-3">
              <div className="p-2.5 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-500/30">
                <Scale className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base sm:text-lg font-bold text-white">
                  {language === 'fr' ? 'Transmission & Succession des Grandes Fortunes' : 'Estate Planning & Generational Wealth Transfer'}
                </h3>
                <p className="text-xs text-slate-400">
                  {language === 'fr'
                    ? 'Comment transmettre des millions de dollars à ses enfants sans payer 45% de droits de succession.'
                    : 'Techniques used by multi-generational dynasties to legally eliminate inheritance tax.'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {taxRegion === 'ca' ? (
                <>
                  <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
                    <span className="text-xs font-mono font-bold text-amber-300 uppercase block">
                      {language === 'fr' ? '1. Gel Successoral' : '1. Estate Freeze'}
                    </span>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {language === 'fr'
                        ? 'Convertir les actions ordinaires en actions privilégiées à valeur fixe afin de transférer toute la croissance future aux héritiers ou à une fiducie.'
                        : 'Convert common shares into fixed-value preferred shares so future growth accrues to heirs or a family trust.'}
                    </p>
                  </div>
                  <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
                    <span className="text-xs font-mono font-bold text-emerald-300 uppercase block">
                      {language === 'fr' ? '2. Disposition Réputée & Exonération' : '2. Deemed Disposition & LCGE'}
                    </span>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {language === 'fr'
                        ? 'Au Canada, le décès déclenche une disposition réputée des actifs (hors roulement au conjoint). Planifier avec la résidence principale et l’ECGC pour PME admissibles.'
                        : 'At death, Canada triggers a deemed disposition (unless rolled over to a spouse). Use the principal residence exemption and LCGE where eligible.'}
                    </p>
                  </div>
                  <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
                    <span className="text-xs font-mono font-bold text-cyan-300 uppercase block">
                      {language === 'fr' ? '3. Assurance-Vie & Fiducie Familiale' : '3. Life Insurance & Family Trust'}
                    </span>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {language === 'fr'
                        ? 'Le capital-décès d’une assurance-vie est versé libre d’impôt pour couvrir la facture fiscale finale sans forcer la vente d’immeubles ou d’actions.'
                        : 'Life insurance death benefits pay out tax-free to cover final tax liabilities without forcing asset liquidations.'}
                    </p>
                  </div>
                </>
              ) : taxRegion === 'us' ? (
                <>
                  <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
                    <span className="text-xs font-mono font-bold text-amber-300 uppercase block">
                      {language === 'fr' ? '1. Step-Up in Basis' : '1. Step-Up in Basis'}
                    </span>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {language === 'fr'
                        ? 'Au décès, la base fiscale des actions et immeubles transmis est réévaluée à la valeur de marché, effaçant les plus-values latentes accumulées.'
                        : 'Inherited equities and real estate reset to fair market value at death, erasing unrealized capital gains.'}
                    </p>
                  </div>
                  <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
                    <span className="text-xs font-mono font-bold text-emerald-300 uppercase block">
                      {language === 'fr' ? '2. Annual Gift Exclusion' : '2. Annual Gift Exclusion'}
                    </span>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {language === 'fr'
                        ? 'Chaque donateur peut donner annuellement par bénéficiaire en franchise de déclaration fédérale (en sus de l’exemption successorale à vie).'
                        : 'Each donor can gift up to the annual IRS exclusion per recipient tax-free without touching the lifetime estate exemption.'}
                    </p>
                  </div>
                  <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
                    <span className="text-xs font-mono font-bold text-cyan-300 uppercase block">
                      {language === 'fr' ? '3. Revocable & Irrevocable Trusts' : '3. Revocable & Irrevocable Trusts'}
                    </span>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {language === 'fr'
                        ? 'Éviter le probate (homologation) et protéger le patrimoine familial hors de l’assiette taxable via des trusts dédiés.'
                        : 'Avoid probate and shield multi-generational family wealth outside the taxable estate using structured trusts.'}
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
                    <span className="text-xs font-mono font-bold text-amber-300 uppercase block">
                      {language === 'fr' ? '1. Démembrement de Propriété' : '1. Split Usufruct & Bare Ownership'}
                    </span>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {language === 'fr' ? (
                        <>
                          Vous donnez la <strong>Nue-Propriété</strong> de vos biens ou parts de holding à vos enfants et conservez <strong>l’Usufruit</strong> (les revenus). Au décès, l’usufruit rejoint la nue-propriété <strong>sans impôt supplémentaire</strong>.
                        </>
                      ) : (
                        <>
                          Transfer <strong>Bare Ownership</strong> of properties or holding shares to heirs while retaining the <strong>Usufruct</strong> (income). At death, full ownership reunites with <strong>€0 extra estate tax</strong>.
                        </>
                      )}
                    </p>
                  </div>

                  <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
                    <span className="text-xs font-mono font-bold text-emerald-300 uppercase block">
                      {language === 'fr' ? '2. Abattement Périodique' : '2. Periodic Tax-Free Allowances'}
                    </span>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {language === 'fr' ? (
                        <>
                          En France, chaque parent peut donner <strong>100 000 € par enfant tous les 15 ans</strong> en franchise totale d’impôt (soit <strong>400 000 €</strong> pour un couple avec 2 enfants).
                        </>
                      ) : (
                        <>
                          In France, each parent can gift <strong>€100,000 per child every 15 years</strong> tax-free (<strong>€400,000</strong> for a couple with 2 children).
                        </>
                      )}
                    </p>
                  </div>

                  <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
                    <span className="text-xs font-mono font-bold text-cyan-300 uppercase block">
                      {language === 'fr' ? '3. Assurance-Vie & Trusts' : '3. Life Policies & Family Trusts'}
                    </span>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {language === 'fr' ? (
                        <>
                          En France, les versements avant 70 ans bénéficient d’un <strong>abattement de 152 500 € par bénéficiaire</strong> désigné, hors succession classique.
                        </>
                      ) : (
                        <>
                          Contributions before age 70 in France enjoy a <strong>€152,500 exemption per designated beneficiary</strong> outside the standard estate.
                        </>
                      )}
                    </p>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: CHECKLIST & SCORE */}
      {activeTab === 'checklist' && (
        <div className="space-y-4">
          <div className="bg-slate-900/95 border border-purple-500/40 rounded-2xl p-4 sm:p-6 shadow-xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-purple-500/20 pb-3">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-purple-500/20 text-purple-300 border border-purple-500/30">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-white">
                    {language === 'fr' ? 'Diagnostic d’Optimisation Fiscale Personnalisé' : 'Personalized Tax Optimization Health Check'}
                  </h3>
                  <p className="text-xs text-slate-400">
                    {language === 'fr'
                      ? 'Cochez les stratégies déjà mises en place pour mesurer votre indice d’efficacité patrimoniale.'
                      : 'Check the strategies you have implemented to calculate your wealth efficiency score.'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-950 px-3 sm:px-4 py-2 rounded-xl border border-purple-500/30 w-full md:w-auto">
                <span className="text-xs text-slate-300 font-bold">
                  {language === 'fr' ? "Indice d'Efficacité :" : 'Efficiency Score:'}
                </span>
                <span className="text-xl font-black text-purple-300 font-mono">{scorePercent}%</span>
                <div className="w-24 bg-slate-800 h-2.5 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-purple-500 to-emerald-400 transition-all duration-500"
                    style={{ width: `${scorePercent}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Checklist items */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {CHECKLIST_ITEMS.map((item) => {
                const isChecked = !!checkedItems[item.id];
                return (
                  <button
                    key={item.id}
                    onClick={() => toggleChecklist(item.id)}
                    className={`p-3.5 rounded-xl border text-left transition-all flex items-start gap-3 ${
                      isChecked
                        ? 'bg-purple-950/30 border-purple-500/50 shadow-sm'
                        : 'bg-slate-950/80 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div
                      className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                        isChecked
                          ? 'bg-purple-500 border-purple-400 text-white'
                          : 'border-slate-600 bg-slate-900'
                      }`}
                    >
                      {isChecked && <CheckCircle2 className="w-4 h-4" />}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                        <span className="text-xs font-bold text-white">{item.title}</span>
                        <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-slate-800 text-slate-400">
                          {item.category}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">{item.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
