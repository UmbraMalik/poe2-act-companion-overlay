import type { ReactNode } from 'react';

export type UiIconName =
  | 'snowflake'
  | 'flame'
  | 'heart'
  | 'droplet'
  | 'shield'
  | 'branch'
  | 'swords'
  | 'skip-forward'
  | 'zap'
  | 'alert-triangle'
  | 'arrow-right'
  | 'arrow-left'
  | 'check'
  | 'bell'
  | 'chart'
  | 'compass'
  | 'flag'
  | 'chest'
  | 'gift'
  | 'map'
  | 'panel-collapse'
  | 'panel-expand'
  | 'timer'
  | 'chevron-down'
  | 'chevron-up'
  | 'circle'
  | 'close'
  | 'diamond'
  | 'lock'
  | 'menu'
  | 'moon'
  | 'more'
  | 'panel'
  | 'pause'
  | 'play'
  | 'settings'
  | 'sun'
  | 'unlock';

interface UiIconProps {
  name: UiIconName;
  size?: number | string;
  strokeWidth?: number;
  className?: string;
}

function getIconShape(name: UiIconName): ReactNode {
  switch (name) {
    case 'snowflake':
      return <path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9 4l3 3 3-3M9 20l3-3 3 3M3 10l4-1-1-4m15 9-4 1 1 4M3 14l4 1-1 4m15-9-4-1 1-4" />;
    case 'flame':
      return <path d="M12 2c1 5 6 6 6 12a6 6 0 0 1-12 0c0-3 1-5 4-8-1 4 2 5 2 5s2-4 0-9Z" />;
    case 'heart':
      return <path d="M12 21 4 13C-2 7 6 1 12 7c6-6 14 0 8 6Z" />;
    case 'droplet':
      return <path d="M12 2C9 7 5 11 5 15a7 7 0 0 0 14 0c0-4-4-8-7-13Z" />;
    case 'shield':
      return <path d="M12 3 4 6v6c0 5 4 8 8 10 4-2 8-5 8-10V6Z" />;
    case 'branch':
      return <><path d="M6 4v16M6 14c0-5 12-3 12-10" /><circle cx="6" cy="4" r="2" /><circle cx="6" cy="20" r="2" /><circle cx="18" cy="4" r="2" /></>;
    case 'swords':
      return <><path d="m3 3 4 1 12 12-3 3L4 7 3 3ZM14 18l4-4m-1 3 4 4M21 3l-4 1-5 5m-3 3-4 4 3 3 4-4M6 14l4 4m-3-1-4 4" /></>;
    case 'skip-forward':
      return <><path d="m5 5 10 7-10 7V5ZM19 5v14" /></>;
    case 'zap':
      return <path d="m13 2-9 12h7l-1 8 10-12h-7l1-8Z" />;
    case 'alert-triangle':
      return <><path d="M12 3 2 20h20L12 3ZM12 9v4" /><circle cx="12" cy="16.5" r=".7" fill="currentColor" stroke="none" /></>;
    case 'arrow-left':
      return <><path d="M19 12H5" /><path d="m10 7-5 5 5 5" /></>;
    case 'arrow-right':
      return <><path d="M5 12h14" /><path d="m14 7 5 5-5 5" /></>;
    case 'check':
      return <path d="m5 12.5 4.1 4.1L19 6.8" />;
    case 'bell':
      return <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9Z" /><path d="M10 21h4" /></>;
    case 'chart':
      return <><path d="M4 20V4M4 20h17" /><path d="M8 16V12M12.5 16V7M17 16V10" /></>;
    case 'compass':
      return <><circle cx="12" cy="12" r="9" /><path d="m15.7 8.3-2.4 5-5 2.4 2.4-5 5-2.4Z" /></>;
    case 'flag':
      return <><path d="M5 21V4" /><path d="M5 5c4-3 7 3 12 0v11c-5 3-8-3-12 0" /></>;
    case 'chest':
      return <><path d="M3 10V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v3" /><rect x="3" y="10" width="18" height="10" rx="2" /><path d="M9 3v7m6-7v7M3 14h7m4 0h7" /><rect x="10" y="10" width="4" height="6" rx="1" /></>;
    case 'gift':
      return <><rect x="3" y="10" width="18" height="11" rx="2" /><path d="M3 14h18M12 10v11M3 10V7h18v3" /><path d="M12 7C9 7 6 6 6 4.5A2 2 0 0 1 8 2.5c2 0 4 4.5 4 4.5Zm0 0c3 0 6-1 6-2.5A2 2 0 0 0 16 2.5C14 2.5 12 7 12 7Z" /></>;
    case 'map':
      return <><path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2V5Z" /><path d="M9 3v16M15 5v16" /></>;
    case 'panel-collapse':
      return <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16m8-11-3 3 3 3" /></>;
    case 'panel-expand':
      return <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16m5-11 3 3-3 3" /></>;
    case 'timer':
      return <><circle cx="12" cy="13" r="8" /><path d="M12 8v5l3 2M9 2h6" /></>;
    case 'chevron-down':
      return <path d="m6.5 9.5 5.5 5 5.5-5" />;
    case 'chevron-up':
      return <path d="m6.5 14.5 5.5-5 5.5 5" />;
    case 'circle':
      return <circle cx="12" cy="12" r="6.5" />;
    case 'close':
      return <><path d="M6.5 6.5 17.5 17.5" /><path d="m17.5 6.5-11 11" /></>;
    case 'diamond':
      return <><path d="m12 3 9 9-9 9-9-9 9-9Z" /><circle cx="12" cy="12" r="2" fill="currentColor" stroke="none" /></>;
    case 'lock':
      return <><rect x="5" y="10" width="14" height="10" rx="2.5" /><path d="M8.5 10V7.5a3.5 3.5 0 0 1 7 0V10" /><path d="M12 14.2v2.6" /></>;
    case 'unlock':
      return <><rect x="5" y="10" width="14" height="10" rx="2.5" /><path d="M8.5 10V7.5a3.5 3.5 0 0 1 6.6-1.6" /><path d="M12 14.2v2.6" /></>;
    case 'menu':
      return <><path d="M5 7h14M5 12h14M5 17h14" /><circle cx="3" cy="7" r=".7" fill="currentColor" stroke="none" /><circle cx="3" cy="12" r=".7" fill="currentColor" stroke="none" /><circle cx="3" cy="17" r=".7" fill="currentColor" stroke="none" /></>;
    case 'moon':
      return <path d="M20.7 14.3A8.7 8.7 0 0 1 9.7 3.3 8.8 8.8 0 1 0 20.7 14.3Z" />;
    case 'more':
      return <><circle cx="5" cy="12" r="1.35" fill="currentColor" stroke="none" /><circle cx="12" cy="12" r="1.35" fill="currentColor" stroke="none" /><circle cx="19" cy="12" r="1.35" fill="currentColor" stroke="none" /></>;
    case 'panel':
      return <><rect x="3" y="4" width="18" height="16" rx="3" /><path d="M8.5 4v16" /><path d="m12 9 2.5 3-2.5 3" /></>;
    case 'pause':
      return <><rect x="6.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" stroke="none" /><rect x="13.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" stroke="none" /></>;
    case 'play':
      return <path d="m8 5.4 11 6.6-11 6.6V5.4Z" fill="currentColor" stroke="none" />;
    case 'settings':
      // A solid eight-tooth silhouette remains recognisable at compact HUD sizes.
      return <path d="M9.61,5.05 L9.78,1.53 L14.22,1.53 L14.39,5.05 L15.22,5.39 L17.83,3.03 L20.97,6.17 L18.61,8.78 L18.95,9.61 L22.47,9.78 L22.47,14.22 L18.95,14.39 L18.61,15.22 L20.97,17.83 L17.83,20.97 L15.22,18.61 L14.39,18.95 L14.22,22.47 L9.78,22.47 L9.61,18.95 L8.78,18.61 L6.17,20.97 L3.03,17.83 L5.39,15.22 L5.05,14.39 L1.53,14.22 L1.53,9.78 L5.05,9.61 L5.39,8.78 L3.03,6.17 L6.17,3.03 L8.78,5.39 Z M12 8.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 1 0 0-7.6Z" fill="currentColor" fillRule="evenodd" stroke="none" />;
    case 'sun':
      return <><circle cx="12" cy="12" r="3.6" /><path d="M12 2.4v2.1M12 19.5v2.1M2.4 12h2.1M19.5 12h2.1M5.2 5.2l1.5 1.5M17.3 17.3l1.5 1.5M18.8 5.2l-1.5 1.5M6.7 17.3l-1.5 1.5" /></>;
    default:
      return null;
  }
}

export function UiIcon({ name, size = '1em', strokeWidth = 1.8, className = '' }: UiIconProps) {
  return (
    <svg
      className={`ui-icon ui-icon-${name}${className ? ` ${className}` : ''}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {getIconShape(name)}
    </svg>
  );
}
