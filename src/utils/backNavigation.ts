import { useEffect, useRef } from 'react';

type BackHandlerEntry = {
  id: string;
  onBack: () => void;
};

const backStack: BackHandlerEntry[] = [];

export function pushBrowserHistoryStep(label: string) {
  if (typeof window === 'undefined') return;
  try {
    window.history.pushState({ mitallerNav: true, label, ts: Date.now() }, '');
  } catch {
    // Ignore history errors in restricted environments
  }
}

export function ensureExitGuardHistoryStep() {
  if (typeof window === 'undefined') return;
  try {
    if (!window.history.state?.mitallerExitGuard) {
      window.history.pushState({ mitallerNav: true, mitallerExitGuard: true, ts: Date.now() }, '');
    }
  } catch {
    // Ignore history errors in restricted environments
  }
}

export function registerBackHandler(id: string, onBack: () => void): () => void {
  const idx = backStack.findIndex((entry) => entry.id === id);
  if (idx !== -1) {
    backStack.splice(idx, 1);
  }
  backStack.push({ id, onBack });
  return () => {
    const removeIdx = backStack.findIndex((entry) => entry.id === id);
    if (removeIdx !== -1) {
      backStack.splice(removeIdx, 1);
    }
  };
}

export function consumeTopBackHandler(): boolean {
  const top = backStack[backStack.length - 1];
  if (!top) return false;
  top.onBack();
  return true;
}

/**
 * Registers an open modal/drawer with the mobile/browser back button stack
 * so pressing Back closes the modal instead of leaving the app.
 */
export function useBackButtonModal(isOpen: boolean, onClose: () => void, label = 'modal') {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;
    const id = `${label}_${Math.random().toString(36).slice(2, 9)}`;
    pushBrowserHistoryStep(label);
    return registerBackHandler(id, () => {
      onCloseRef.current();
    });
  }, [isOpen, label]);
}
