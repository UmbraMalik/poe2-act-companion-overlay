import { useEffect, useState, type KeyboardEvent, type ReactNode } from 'react';
import { autoUpdate, flip, hide, offset, shift, size, useFloating } from '@floating-ui/react-dom';
import { createPortal } from 'react-dom';
import { UiIcon } from '../UiIcon';
import { useEntranceMotion } from '../use-entrance-motion';

export interface SettingsSelectOption<T extends string | number> {
  value: T;
  label: ReactNode;
}

interface SettingsSelectProps<T extends string | number> {
  ariaLabel: string;
  value: T;
  options: Array<SettingsSelectOption<T>>;
  onChange: (value: T) => void;
}

const VIEWPORT_MARGIN = 12;
const selectMiddleware = [
  offset(8),
  flip({ padding: VIEWPORT_MARGIN }),
  shift({ padding: VIEWPORT_MARGIN }),
  size({
    padding: VIEWPORT_MARGIN,
    apply({ availableWidth, availableHeight, rects, elements }) {
      const width = Math.max(0, Math.min(rects.reference.width, availableWidth));
      const height = Math.max(0, Math.min(280, availableHeight));
      // The portal shell's width is driven by this variable in the existing CSS.
      elements.floating.style.setProperty('--settings-select-width', `${width}px`);
      elements.floating.style.maxHeight = `${height}px`;
    }
  }),
  hide({ strategy: 'referenceHidden' })
];

export function SettingsSelect<T extends string | number>({
  ariaLabel,
  value,
  options,
  onChange
}: SettingsSelectProps<T>) {
  const [isOpen, setIsOpen] = useState(false);
  const { refs, elements, floatingStyles, isPositioned, middlewareData } = useFloating({
    open: isOpen,
    placement: 'bottom-start',
    strategy: 'fixed',
    transform: false,
    middleware: selectMiddleware,
    whileElementsMounted: autoUpdate
  });
  const selectedIndex = Math.max(0, options.findIndex((option) => option.value === value));
  const selectedOption = options[selectedIndex] ?? options[0] ?? null;
  const settingsRoot = elements.reference instanceof Element
    ? elements.reference.closest('.settings-page, .report-page')
    : null;
  const portalThemeClassName = settingsRoot
    ? Array.from(settingsRoot.classList)
      .filter((className) => className.startsWith('theme-') || className.startsWith('fx-'))
      .join(' ')
    : '';
  const menuVisible = isOpen && isPositioned && !middlewareData.hide?.referenceHidden;
  const menuMotionRef = useEntranceMotion(menuVisible && !settingsRoot?.classList.contains('fx-off'), menuVisible, 0.35);

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) {
        return;
      }

      const reference = refs.reference.current;
      if ((reference instanceof Node && reference.contains(target)) || refs.floating.current?.contains(target)) {
        return;
      }

      setIsOpen(false);
    };

    document.addEventListener('pointerdown', handlePointerDown);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [isOpen, refs]);

  const chooseValue = (nextValue: T) => {
    onChange(nextValue);
    setIsOpen(false);
  };

  const moveSelection = (direction: 1 | -1) => {
    if (options.length === 0) {
      return;
    }

    const nextIndex = (selectedIndex + direction + options.length) % options.length;
    chooseValue(options[nextIndex].value);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        if (isOpen) {
          moveSelection(1);
        } else {
          setIsOpen(true);
        }
        break;
      case 'ArrowUp':
        event.preventDefault();
        if (isOpen) {
          moveSelection(-1);
        } else {
          setIsOpen(true);
        }
        break;
      case 'Enter':
      case ' ':
        event.preventDefault();
        setIsOpen((current) => !current);
        break;
      case 'Escape':
        event.preventDefault();
        setIsOpen(false);
        break;
      default:
        break;
    }
  };

  return (
    <div
      className={`settings-select${isOpen ? ' is-open' : ''}`}
      onBlur={(event) => {
        const nextTarget = event.relatedTarget;
        if (!(nextTarget instanceof Node) || !event.currentTarget.contains(nextTarget)) {
          setIsOpen(false);
        }
      }}
    >
      <button
        ref={refs.setReference}
        type="button"
        className="settings-select-button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((current) => !current)}
        onKeyDown={handleKeyDown}
      >
        <span className="settings-select-value">{selectedOption?.label ?? '—'}</span>
        <span className="settings-select-chevron" aria-hidden="true">
          <UiIcon name="chevron-down" />
        </span>
      </button>

      {isOpen &&
        createPortal(
          <div
            ref={refs.setFloating}
            className={`settings-select-layer settings-page ${portalThemeClassName}`}
            style={{ ...floatingStyles, visibility: menuVisible ? 'visible' : 'hidden' }}
          >
            <div ref={menuMotionRef} className="settings-select-menu" role="listbox" aria-label={ariaLabel}>
              {options.map((option) => (
                <button
                  type="button"
                  className={`settings-select-option${option.value === value ? ' is-selected' : ''}`}
                  role="option"
                  aria-selected={option.value === value}
                  key={String(option.value)}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => chooseValue(option.value)}
                >
                  <span>{option.label}</span>
                </button>
              ))}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
