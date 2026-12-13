import { useCallback, useEffect, useState } from 'react';
import { isEmbeddedLaunch } from '../installLaunch';

interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}
const nav = navigator as Navigator & {
  standalone?: boolean;
  install?: () => Promise<unknown>;
  getInstalledRelatedApps?: () => Promise<{ platform: string; url?: string; id?: string }[]>;
};
const standalone = matchMedia('(display-mode: standalone), (display-mode: minimal-ui), (display-mode: window-controls-overlay)');

function isInstallCancellation(error: unknown) {
  if (!(error instanceof Error) || error.name !== 'AbortError') return false;
  // Some hosts use AbortError even when they explicitly report a policy or platform restriction.
  return !/not supported|unsupported|not allowed|not permitted|unavailable|not available|restricted|blocked|permission denied/i.test(error.message);
}

type Eligibility = 'checking' | 'unconfirmed' | 'related-app' | 'installed';
type RequestStatus = 'idle' | 'pending' | 'canceled' | 'failed';

const messages: Record<RequestStatus, string> = {
  idle: '',
  pending: '',
  canceled: 'Installation canceled. You can keep playing here.',
  failed: 'The installer could not open. Try again or use your browser’s install menu.',
};

function clearFeedback(status: RequestStatus): RequestStatus {
  return status === 'pending' ? status : 'idle';
}

async function findInstalledGame(manifest: string | undefined) {
  if (!manifest || !nav.getInstalledRelatedApps) return undefined;
  const apps = await nav.getInstalledRelatedApps();
  const id = new URL('./', manifest).href;
  return apps.some(app => app.platform === 'webapp' && (app.url === manifest || app.id === id));
}

export function useInstall() {
  const [embedded] = useState(isEmbeddedLaunch);
  const [appMode, setAppMode] = useState(standalone.matches);
  const [eligibility, setEligibility] = useState<Eligibility>('checking');
  const [offerSeen, setOfferSeen] = useState(false);
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [apiUnavailable, setApiUnavailable] = useState(false);
  const [status, setStatus] = useState<RequestStatus>('idle');

  const rememberOffer = useCallback(() => {
    setOfferSeen(true);
    setStatus(clearFeedback);
  }, []);

  const confirmInstall = useCallback(() => {
    setEligibility('installed');
    setPrompt(null);
    setStatus('idle');
  }, []);

  useEffect(() => {
    const manifest = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')?.href;
    let latestCheck = 0;

    // An embedded browser can hang or deny the lookup. A late positive result still counts.
    const allowFallback = () => setEligibility(current => current === 'checking' ? 'unconfirmed' : current);
    let deadline = window.setTimeout(allowFallback, 600);
    const checkInstalled = async () => {
      const check = ++latestCheck;
      const found = await findInstalledGame(manifest).catch(() => undefined);
      if (check !== latestCheck) return;
      window.clearTimeout(deadline);
      if (found === undefined) {
        allowFallback();
        return;
      }
      // A completed installation is stronger evidence than a stale negative lookup.
      setEligibility(current => {
        if (current === 'installed') return current;
        return found ? 'related-app' : 'unconfirmed';
      });
    };
    const restoreVisit = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      setOfferSeen(Boolean(document.querySelector('dialog.install-dialog[open]')));
      setEligibility('checking');
      setApiUnavailable(false);
      setStatus(clearFeedback);
      window.clearTimeout(deadline);
      deadline = window.setTimeout(allowFallback, 600);
      void checkInstalled();
    };
    const reflect = () => setAppMode(standalone.matches);
    const capture = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPrompt);
      setStatus(clearFeedback);
      setEligibility(current => current === 'installed' ? 'unconfirmed' : current);
    };

    const listeners = new AbortController();
    const { signal } = listeners;
    if (document.readyState === 'complete') void checkInstalled();
    else window.addEventListener('load', checkInstalled, { once: true, signal });
    standalone.addEventListener('change', reflect, { signal });
    window.addEventListener('focus', checkInstalled, { signal });
    window.addEventListener('beforeinstallprompt', capture, { signal });
    window.addEventListener('appinstalled', confirmInstall, { signal });
    window.addEventListener('pageshow', restoreVisit, { signal });
    return () => {
      latestCheck++;
      window.clearTimeout(deadline);
      listeners.abort();
    };
  }, [confirmInstall]);

  const canUseInstallApi = !apiUnavailable && window.top === window.self && typeof nav.install === 'function';
  const canPrompt = window.isSecureContext && Boolean(canUseInstallApi || prompt);
  const pending = status === 'pending';

  const request = async () => {
    if (pending || !canPrompt) return;
    setStatus('pending');
    try {
      if (canUseInstallApi && nav.install) {
        await nav.install();
        confirmInstall();
      } else if (prompt) {
        // A captured prompt can be used once, even when the player dismisses it.
        setPrompt(null);
        await prompt.prompt();
        if ((await prompt.userChoice).outcome === 'accepted') confirmInstall();
        else setStatus('canceled');
      }
    } catch (error) {
      if (isInstallCancellation(error)) {
        setStatus('canceled');
        return;
      }
      setApiUnavailable(true);
      setPrompt(current => current === prompt ? null : current);
      setStatus('failed');
    }
  };
  // A parent app can supply standalone display mode without Glow Words being installed.
  const ownWindow = !embedded && (nav.standalone ?? appMode);
  const installed = ownWindow || eligibility === 'installed' || eligibility === 'related-app';
  return {
    installed,
    embedded,
    shouldOffer: eligibility === 'unconfirmed' && !installed && !offerSeen,
    rememberOffer,
    canPrompt,
    pending,
    message: messages[status],
    request,
  };
}
