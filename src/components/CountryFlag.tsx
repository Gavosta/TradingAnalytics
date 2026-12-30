import React from 'react';

interface CountryFlagProps {
  code?: string;
  className?: string;
}

function resolveRegion(raw?: string): string {
  const clean = String(raw || '').toUpperCase().replace(/[^A-Z]/g, '');
  if (clean.includes('USD') || clean === 'US' || clean === 'USA') return 'US';
  if (clean.includes('EUR') || clean === 'EU' || clean === 'DE' || clean === 'FR' || clean === 'IT' || clean === 'ES') return 'EU';
  if (clean.includes('GBP') || clean === 'UK' || clean === 'GB') return 'GB';
  if (clean.includes('JPY') || clean === 'JP') return 'JP';
  if (clean.includes('CAD') || clean === 'CA') return 'CA';
  if (clean.includes('AUD') || clean === 'AU') return 'AU';
  if (clean.includes('NZD') || clean === 'NZ') return 'NZ';
  if (clean.includes('CHF') || clean === 'CH') return 'CH';
  if (clean.includes('CNY') || clean === 'CN' || clean === 'CNH') return 'CN';
  return clean.slice(0, 2) || 'GLOBAL';
}

export const CountryFlag: React.FC<CountryFlagProps> = ({ code, className = 'w-4 h-3 rounded-[2px] shrink-0 inline-block shadow-sm' }) => {
  const region = resolveRegion(code);

  switch (region) {
    case 'US':
      return (
        <svg viewBox="0 0 24 16" className={className} role="img" aria-label="USA">
          <rect width="24" height="16" fill="#B22234" />
          <path d="M0 1.23h24M0 3.69h24M0 6.15h24M0 8.62h24M0 11.08h24M0 13.54h24" stroke="#FFF" strokeWidth="1.23" />
          <rect width="10" height="8.62" fill="#3C3B6E" />
          <g fill="#FFF">
            <circle cx="2" cy="1.8" r="0.6" />
            <circle cx="5" cy="1.8" r="0.6" />
            <circle cx="8" cy="1.8" r="0.6" />
            <circle cx="3.5" cy="3.4" r="0.6" />
            <circle cx="6.5" cy="3.4" r="0.6" />
            <circle cx="2" cy="5.0" r="0.6" />
            <circle cx="5" cy="5.0" r="0.6" />
            <circle cx="8" cy="5.0" r="0.6" />
            <circle cx="3.5" cy="6.6" r="0.6" />
            <circle cx="6.5" cy="6.6" r="0.6" />
          </g>
        </svg>
      );
    case 'EU':
      return (
        <svg viewBox="0 0 24 16" className={className} role="img" aria-label="EU">
          <rect width="24" height="16" fill="#003399" />
          <g fill="#FFCC00">
            <circle cx="12" cy="3.2" r="0.7" />
            <circle cx="12" cy="12.8" r="0.7" />
            <circle cx="7.2" cy="8" r="0.7" />
            <circle cx="16.8" cy="8" r="0.7" />
            <circle cx="8.6" cy="4.6" r="0.7" />
            <circle cx="15.4" cy="4.6" r="0.7" />
            <circle cx="8.6" cy="11.4" r="0.7" />
            <circle cx="15.4" cy="11.4" r="0.7" />
          </g>
        </svg>
      );
    case 'GB':
      return (
        <svg viewBox="0 0 24 16" className={className} role="img" aria-label="UK">
          <rect width="24" height="16" fill="#012169" />
          <path d="M0 0L24 16M24 0L0 16" stroke="#FFF" strokeWidth="3.2" />
          <path d="M0 0L24 16M24 0L0 16" stroke="#C8102E" strokeWidth="1.6" />
          <path d="M12 0V16M0 8H24" stroke="#FFF" strokeWidth="5" />
          <path d="M12 0V16M0 8H24" stroke="#C8102E" strokeWidth="3" />
        </svg>
      );
    case 'JP':
      return (
        <svg viewBox="0 0 24 16" className={className} role="img" aria-label="Japan">
          <rect width="24" height="16" fill="#FFF" />
          <circle cx="12" cy="8" r="4.5" fill="#BC002D" />
        </svg>
      );
    case 'CA':
      return (
        <svg viewBox="0 0 24 16" className={className} role="img" aria-label="Canada">
          <rect width="24" height="16" fill="#FFF" />
          <rect width="6" height="16" fill="#D52B1E" />
          <rect x="18" width="6" height="16" fill="#D52B1E" />
          <path d="M12 3.4l1.1 2.7 2.2-.8-.9 2.2 2 .8-2.3 1.4.4 1.3-2-.3v2.3h-1V10.7l-2 .3.4-1.3-2.3-1.4 2-.8-.9-2.2 2.2.8z" fill="#D52B1E" />
        </svg>
      );
    case 'CH':
      return (
        <svg viewBox="0 0 24 16" className={className} role="img" aria-label="Switzerland">
          <rect width="24" height="16" fill="#D52B1E" />
          <rect x="10.2" y="3.5" width="3.6" height="9" fill="#FFF" />
          <rect x="7.5" y="6.2" width="9" height="3.6" fill="#FFF" />
        </svg>
      );
    case 'CN':
      return (
        <svg viewBox="0 0 24 16" className={className} role="img" aria-label="China">
          <rect width="24" height="16" fill="#DE2910" />
          <circle cx="5" cy="5" r="2.2" fill="#FFDE00" />
          <circle cx="9.2" cy="2.6" r="0.7" fill="#FFDE00" />
          <circle cx="10.4" cy="4.4" r="0.7" fill="#FFDE00" />
          <circle cx="10.2" cy="6.6" r="0.7" fill="#FFDE00" />
          <circle cx="8.8" cy="8.1" r="0.7" fill="#FFDE00" />
        </svg>
      );
    case 'AU':
    case 'NZ':
      return (
        <svg viewBox="0 0 24 16" className={className} role="img" aria-label={region}>
          <rect width="24" height="16" fill="#012169" />
          <path d="M0 0L12 8M12 0L0 8" stroke="#FFF" strokeWidth="1.8" />
          <path d="M0 0L12 8M12 0L0 8" stroke="#C8102E" strokeWidth="0.9" />
          <path d="M6 0V8M0 4H12" stroke="#FFF" strokeWidth="2.8" />
          <path d="M6 0V8M0 4H12" stroke="#C8102E" strokeWidth="1.6" />
          <g fill={region === 'NZ' ? '#CC142B' : '#FFF'}>
            <circle cx="18" cy="4.2" r="0.9" />
            <circle cx="20.5" cy="7.5" r="0.8" />
            <circle cx="15.8" cy="8" r="0.8" />
            <circle cx="18" cy="12" r="1" />
          </g>
        </svg>
      );
    default:
      return (
        <span className="inline-flex items-center justify-center px-1 py-0.5 text-[9px] font-mono font-bold bg-slate-800 text-slate-300 rounded">
          {region}
        </span>
      );
  }
};
