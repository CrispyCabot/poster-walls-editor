import {
  logEvent as sendEvent,
  logScreen as sendScreen,
  startGoogleAnalytics,
} from '@chrisbridewell/analytics';
import { useEffect } from 'react';
import { useLocation } from 'react-router';
import type { AnalyticsEvents } from './AnalyticsEvents.js';

const measurementId: string = import.meta.env.VITE_GA_MEASUREMENT_ID ?? '';

/** Off unless the build was given a GA4 measurement ID. */
export const analyticsBuiltIn = measurementId !== '';

export function startAnalytics(): void {
  if (analyticsBuiltIn) startGoogleAnalytics(measurementId);
}

/** A page_view whose path is the screen name, so project ids in real URLs never reach Analytics. */
export function logScreen(screenName: string): void {
  sendScreen(`/${screenName}`);
}

export function useScreenView(screenName: string): void {
  const { pathname } = useLocation();
  useEffect(() => logScreen(screenName), [screenName, pathname]);
}

export function logEvent<K extends keyof AnalyticsEvents>(name: K, params: AnalyticsEvents[K]): void {
  sendEvent(name, params);
}
