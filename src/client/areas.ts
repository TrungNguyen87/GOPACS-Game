import type { Action, Area, Place } from '../core/scenario';

/** Colour of each district, the ink that is readable on it, and its place in the picture (west to east). */
export const LOOK: Record<Area, { mark: string; ink: string; index: number }> = {
  hemweg: { mark: '#eaa82b', ink: '#15181d', index: 0 },
  noord: { mark: '#20a89b', ink: '#15181d', index: 1 },
  kadijk: { mark: '#145ec1', ink: '#ffffff', index: 2 },
  meer: { mark: '#8d2157', ink: '#ffffff', index: 3 },
};

export const PLACES: readonly Place[] = ['kadijk', 'hemweg'];
export const ACTIONS: readonly Action[] = ['less', 'more'];
export const KADIJK = LOOK.kadijk.index;
