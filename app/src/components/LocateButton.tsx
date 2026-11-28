import { formatLength } from '@pwe/layout-engine';
import { useEffect, useRef, useState } from 'react';
import type { LocateButtonProps } from './LocateButtonProps.js';
import type { PosterLocation } from './PosterLocation.js';
import { LocateIcon } from './icons.js';

export function LocateButton({ posterName, locations, lengthMode, onLocate }: LocateButtonProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const closeOnOutside = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const closeOnEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', closeOnOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  if (locations.length === 0) return null;

  const choose = (location: PosterLocation) => {
    setOpen(false);
    onLocate(location);
  };

  return (
    <span className="locate" ref={rootRef}>
      <button
        type="button"
        className="btn--small btn--icon"
        aria-label={`Locate ${posterName}`}
        title="Locate"
        aria-haspopup={locations.length > 1 ? 'menu' : undefined}
        aria-expanded={locations.length > 1 ? open : undefined}
        onClick={() => (locations.length === 1 ? choose(locations[0]!) : setOpen(!open))}
      >
        <LocateIcon />
      </button>
      {open && (
        <ul className="locate__menu" role="menu" aria-label={`Where ${posterName} hangs`}>
          {locations.map((location, i) => (
            <li key={`${location.wallId}-${i}`} role="none">
              <button type="button" role="menuitem" onClick={() => choose(location)}>
                <span className="locate__wall">{location.wallName}</span>
                <span className="muted">
                  {formatLength(location.centerXIn, lengthMode)} from left,{' '}
                  {formatLength(location.centerYIn, lengthMode)} up
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </span>
  );
}
