import { installOverlayHints } from './overlay-hints';
import React, { type ComponentType } from 'react';
import ReactDOM from 'react-dom/client';
import './styles.css';
import { getClickFeedbackPosition } from './click-feedback';
import { installScrollPerformance } from './scroll-performance';
import { installMiddleMouseAutoscroll } from './middle-mouse-autoscroll';

type RendererPage =
  | 'overlay'
  | 'settings'
  | 'close-confirm'
  | 'new-run-confirm'
  | 'update'
  | 'companion'
  | 'info'
  | 'report'
  | 'community'
  | 'support';

type PageLoader = () => Promise<ComponentType>;

declare global {
  interface Window {
    __POE2_RENDERER_PAGE__?: string;
  }
}

const pageLoaders: Record<RendererPage, PageLoader> = {
  overlay: async () => (await import('./pages/OverlayPage')).OverlayPage,
  settings: async () => (await import('./pages/SettingsPage')).SettingsPage,
  'close-confirm': async () => (await import('./pages/CloseConfirmPage')).CloseConfirmPage,
  'new-run-confirm': async () => (await import('./pages/NewRunConfirmPage')).NewRunConfirmPage,
  update: async () => (await import('./pages/UpdatePage')).UpdatePage,
  companion: async () => (await import('./pages/CompanionPage')).CompanionPage,
  info: async () => (await import('./pages/InfoPage')).InfoPage,
  report: async () => (await import('./pages/ReportIssuePage')).ReportIssuePage,
  community: async () => (await import('./pages/CommunityPage')).CommunityPage,
  support: async () => (await import('./pages/SupportPage')).SupportPage
};

const CLICK_FEEDBACK_SCOPE_SELECTOR = [
  '.overlay-page',
  '.companion-page',
  '.settings-page',
  '.report-page',
  '.update-page',
  '.close-confirm-page',
  '.info-page',
  '.community-page',
  '.support-page'
].join(', ');

const CLICK_FEEDBACK_TARGET_SELECTOR = [
  'button:not([data-click-feedback="off"])'
].join(', ');

const CLICK_FEEDBACK_BURST_CLASS = 'click-feedback-burst';
const CLICK_FEEDBACK_ACTIVE_CLASS = 'is-click-feedback-active';
const clickFeedbackTimers = new WeakMap<HTMLElement, number>();

function getRendererPageCandidate(value: string | null | undefined): RendererPage | null {
  const normalized = String(value ?? '').trim().toLowerCase().replace(/\.html$/, '');

  return normalized && normalized in pageLoaders ? (normalized as RendererPage) : null;
}

function getRendererPageFromLocation(): RendererPage | null {
  const params = new URLSearchParams(window.location.search);
  const searchPage = getRendererPageCandidate(params.get('page'));

  if (searchPage) {
    return searchPage;
  }

  const hashPage = getRendererPageCandidate(window.location.hash.replace(/^#\/?/, ''));

  if (hashPage) {
    return hashPage;
  }

  const pathPage = getRendererPageCandidate(window.location.pathname.split('/').pop());

  return pathPage;
}

function getRendererPage(): RendererPage {
  const explicitPage = getRendererPageCandidate(window.__POE2_RENDERER_PAGE__);
  const bodyPage = getRendererPageCandidate(document.body.dataset.page);

  return explicitPage ?? bodyPage ?? getRendererPageFromLocation() ?? 'overlay';
}

function getClickFeedbackTarget(event: PointerEvent): HTMLElement | null {
  if (event.pointerType === 'mouse' && event.button !== 0) {
    return null;
  }

  const rawTarget = event.target;

  if (!(rawTarget instanceof Element)) {
    return null;
  }

  const target = rawTarget.closest(CLICK_FEEDBACK_TARGET_SELECTOR);

  if (!(target instanceof HTMLElement) || !target.closest(CLICK_FEEDBACK_SCOPE_SELECTOR)) {
    return null;
  }

  if (
    target.matches(':disabled, [aria-disabled="true"], .is-disabled, .resize-grip') ||
    target.closest('[inert]')
  ) {
    return null;
  }

  if (target.classList.contains('toggle-card')) {
    const input = target.querySelector('input');
    return input?.disabled ? null : target;
  }

  if (rawTarget.closest('input, select, textarea')) {
    return null;
  }

  return target;
}

function triggerClickFeedback(event: PointerEvent, target: HTMLElement): void {
  const { x, y } = getClickFeedbackPosition(target, event);
  const previousBurst = target.querySelector(`:scope > .${CLICK_FEEDBACK_BURST_CLASS}`);
  const previousTimer = clickFeedbackTimers.get(target);

  if (previousTimer) {
    window.clearTimeout(previousTimer);
  }

  previousBurst?.remove();
  target.classList.remove(CLICK_FEEDBACK_ACTIVE_CLASS);
  void target.offsetWidth;

  const burst = document.createElement('span');
  burst.className = CLICK_FEEDBACK_BURST_CLASS;
  burst.setAttribute('aria-hidden', 'true');
  burst.style.setProperty('--click-x', `${x}%`);
  burst.style.setProperty('--click-y', `${y}%`);

  target.appendChild(burst);
  target.classList.add(CLICK_FEEDBACK_ACTIVE_CLASS);

  const cleanupTimer = window.setTimeout(() => {
    burst.remove();
    target.classList.remove(CLICK_FEEDBACK_ACTIVE_CLASS);
    clickFeedbackTimers.delete(target);
  }, 420);

  clickFeedbackTimers.set(target, cleanupTimer);
}

function installClickFeedback(): void {
  if (document.documentElement.dataset.clickFeedbackInstalled === 'true') {
    return;
  }

  document.documentElement.dataset.clickFeedbackInstalled = 'true';
  document.addEventListener(
    'pointerdown',
    (event) => {
      const target = getClickFeedbackTarget(event);

      if (!target) {
        return;
      }

      triggerClickFeedback(event, target);
    },
    { capture: true }
  );
}

async function bootstrapRenderer() {
  const root = document.getElementById('root');

  if (!root) {
    throw new Error('Root element was not found');
  }

  installClickFeedback();
  installScrollPerformance(document);

  const page = getRendererPage();
  if (page === 'overlay' && navigator.platform.startsWith('Linux')) installOverlayHints();
  if (page !== 'overlay') installMiddleMouseAutoscroll(document);
  const Page = await pageLoaders[page]();

  ReactDOM.createRoot(root).render(
    <React.StrictMode>
      <Page />
    </React.StrictMode>
  );
}

void bootstrapRenderer();
