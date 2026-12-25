import { registerPlugin } from '@capacitor/core';
import type { DownloadsPlugin } from './DownloadsPlugin.js';

export const Downloads = registerPlugin<DownloadsPlugin>('Downloads');
