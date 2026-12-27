import { useEffect, useState } from "react";
import { Download, Share, X, PlusSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LogoMark } from "@/components/Logo";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const DISMISS_KEY = "iticket:install-dismissed-at";
const SNOOZE_DAYS = 7;

const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone === true;

const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) && !/crios|fxios/i.test(navigator.userAgent);

const recentlyDismissed = () => {
  const at = Number(localStorage.getItem(DISMISS_KEY) || 0);
  return at > 0 && Date.now() - at < SNOOZE_DAYS * 864e5;
};

/**
 * Small "Install iticket" card in the bottom-right corner.
 * - Chrome / Edge / Android: uses the browser's install prompt.
 * - iPhone Safari: shows the Share → Add to Home Screen steps.
 * Hidden when already installed, and for 7 days after "Not now".
 */
const InstallPrompt = () => {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIos, setShowIos] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (isStandalone() || recentlyDismissed()) return;

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
      setTimeout(() => setVisible(true), 4000); // don't jump at people immediately
    };
    const onInstalled = () => { setVisible(false); setDeferred(null); };

    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);

    let t: ReturnType<typeof setTimeout> | undefined;
    if (isIos()) {
      t = setTimeout(() => { setShowIos(true); setVisible(true); }, 4000);
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      if (t) clearTimeout(t);
    };
  }, []);

  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, String(Date.now()));
    setVisible(false);
  };

  const install = async () => {
    if (!deferred) return;
    await deferred.prompt();
    const { outcome } = await deferred.userChoice;
    setDeferred(null);
    setVisible(false);
    if (outcome === "dismissed") localStorage.setItem(DISMISS_KEY, String(Date.now()));
  };

  if (!visible || (!deferred && !showIos)) return null;

  return (
    <div
      role="dialog"
      aria-label="Install iticket"
      className="fixed bottom-24 right-3 z-[60] w-[calc(100vw-1.5rem)] max-w-[320px] animate-in fade-in slide-in-from-bottom-4 duration-300 sm:bottom-5 sm:right-5"
    >
      <div className="rounded-2xl border border-border/60 bg-background/95 p-3.5 shadow-2xl backdrop-blur">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#141414]">
            <LogoMark className="h-8 w-8" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">Install the iticket app</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Open your tickets in one tap, even with a weak connection.
            </p>
          </div>
          <button onClick={dismiss} aria-label="Close" className="-mr-1 -mt-1 rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground">
            <X className="h-4 w-4" />
          </button>
        </div>

        {showIos && !deferred ? (
          <p className="mt-3 flex flex-wrap items-center gap-1 rounded-xl bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
            Tap <Share className="h-3.5 w-3.5 text-foreground" /> <b className="text-foreground">Share</b>, then
            <PlusSquare className="h-3.5 w-3.5 text-foreground" /> <b className="text-foreground">Add to Home Screen</b>.
          </p>
        ) : (
          <div className="mt-3 flex gap-2">
            <Button size="sm" variant="ghost" className="flex-1 text-xs" onClick={dismiss}>Not now</Button>
            <Button size="sm" className="flex-1 gap-1.5 text-xs" onClick={install}>
              <Download className="h-3.5 w-3.5" /> Install
            </Button>
          </div>
        )}
      </div>
    </div>
  );
};

export default InstallPrompt;
