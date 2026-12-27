import React from 'react';
import { isWheelEngine } from '../../../lib/extendedCatalog';
import { CatalogGamePlayer } from '../CatalogGamePlayer';
import { DiamondRushGame } from './DiamondRushGame';
import { KenoGoldGame } from './KenoGoldGame';
import { MultiplierLadderGame } from './MultiplierLadderGame';
import { PlinkoBrassGame } from './PlinkoBrassGame';
import { ScratchRvisionGame } from './ScratchRvisionGame';
import { WheelGameProps } from './WheelKit';
import { WheelOfFortuneGame } from './WheelOfFortuneGame';

/**
 * Extended catalog entry point. Wheel games get their own screen, rules and animation;
 * the remaining engine modes still use the shared catalog player.
 */
export const WheelGameRouter: React.FC<WheelGameProps> = (props) => {
  if (!isWheelEngine(props.game.engineMode)) return <CatalogGamePlayer {...props} />;
  switch (props.game.engineMode) {
    case 'wheel_fortune':
      return <WheelOfFortuneGame {...props} />;
    case 'wheel_diamond':
      return <DiamondRushGame {...props} />;
    case 'plinko':
      return <PlinkoBrassGame {...props} />;
    case 'keno':
      return <KenoGoldGame {...props} />;
    case 'scratch':
      return <ScratchRvisionGame {...props} />;
    case 'ladder':
      return <MultiplierLadderGame {...props} />;
  }
};
