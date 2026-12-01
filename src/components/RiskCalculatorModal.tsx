import React from 'react';
import { LotSizeCalculatorModal } from './LotSizeCalculatorModal';
import { Asset, TradeScenario, Timeframe } from '../types';

interface RiskCalculatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  asset?: Asset;
  assets?: Asset[];
  timeframe?: Timeframe;
  initialEntry?: number;
  initialSl?: number;
  initialTp?: number;
  initialDirection?: 'BUY' | 'SELL';
  onSaveScenario?: (scenario: TradeScenario) => void;
}

export const RiskCalculatorModal: React.FC<RiskCalculatorModalProps> = ({
  isOpen,
  onClose,
  asset,
  assets = [],
  timeframe = '15m',
  initialEntry,
  initialSl,
  initialTp,
  initialDirection,
  onSaveScenario,
}) => {
  return (
    <LotSizeCalculatorModal
      isOpen={isOpen}
      onClose={onClose}
      assets={assets}
      initialAsset={asset}
      timeframe={timeframe}
      initialEntry={initialEntry}
      initialSl={initialSl}
      initialTp={initialTp}
      initialDirection={initialDirection}
      onSaveScenario={onSaveScenario}
    />
  );
};

export { LotSizeCalculatorModal };
