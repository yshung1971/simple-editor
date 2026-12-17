import { useCallback, useEffect, useRef, type RefObject } from "react";

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type='hidden'])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

export function focusableElements(container: HTMLElement) {
  return Array.from(
    container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
  ).filter(
    (element) =>
      !element.hasAttribute("hidden") &&
      element.getAttribute("aria-hidden") !== "true" &&
      element.getClientRects().length > 0,
  );
}

type ModalFocusOptions = {
  containerRef: RefObject<HTMLElement | null>;
  initialFocusRef?: RefObject<HTMLElement | null>;
  onEscape: () => void;
  fallbackFocus?: () => void;
  restoreOnUnmount?: boolean;
};

export function useModalFocus({
  containerRef,
  initialFocusRef,
  onEscape,
  fallbackFocus,
  restoreOnUnmount = true,
}: ModalFocusOptions) {
  const onEscapeRef = useRef(onEscape);
  const fallbackFocusRef = useRef(fallbackFocus);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const restoreOnUnmountRef = useRef(restoreOnUnmount);
  onEscapeRef.current = onEscape;
  fallbackFocusRef.current = fallbackFocus;
  restoreOnUnmountRef.current = restoreOnUnmount;

  const restoreFocus = useCallback(() => {
    const previous = previousFocusRef.current;
    if (previous?.isConnected) {
      previous.focus();
    } else {
      fallbackFocusRef.current?.();
    }
  }, []);

  useEffect(() => {
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement &&
      document.activeElement !== document.body
        ? document.activeElement
        : null;
    const frame = requestAnimationFrame(() => {
      const container = containerRef.current;
      const target =
        initialFocusRef?.current ??
        (container ? focusableElements(container)[0] : null) ??
        container;
      target?.focus();
    });

    const onKeyDown = (event: KeyboardEvent) => {
      const container = containerRef.current;
      if (!container) {
        return;
      }
      if (event.isComposing || event.keyCode === 229) {
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onEscapeRef.current();
        return;
      }
      if (event.key !== "Tab") {
        return;
      }
      const focusable = focusableElements(container);
      if (focusable.length === 0) {
        event.preventDefault();
        container.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || !container.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (
        !event.shiftKey &&
        (active === last || !container.contains(active))
      ) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", onKeyDown, true);
      if (restoreOnUnmountRef.current) {
        requestAnimationFrame(restoreFocus);
      }
    };
  }, [containerRef, initialFocusRef, restoreFocus]);

  return restoreFocus;
}
