import { useSyncExternalStore } from 'react';
import { getPrefs, subscribePrefs, type AppearancePrefs } from '../game/appearance';

const subscribe = (onChange: () => void) => subscribePrefs(onChange);

export const usePrefs = (): AppearancePrefs => useSyncExternalStore(subscribe, getPrefs);
