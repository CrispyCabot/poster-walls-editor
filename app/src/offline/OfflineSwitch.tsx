import { isNativeApp } from '../platform.js';
import type { OfflineSwitchProps } from './OfflineSwitchProps.js';
import { useOnline } from './useOnline.js';

/** Only the app works offline; the website always shows `online`. */
export function OfflineSwitch({ online, offline }: OfflineSwitchProps) {
  const isOnline = useOnline();
  return isNativeApp && !isOnline ? offline : online;
}
