import type { ReactElement } from 'react';

export interface PublicPage {
  path: string;
  title: string;
  description: string;
  element: ReactElement;
}
