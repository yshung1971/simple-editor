import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

type TooltipState = {
  text: string;
  anchorTop: number;
  anchorBottom: number;
  anchorCenter: number;
  left: number;
  top: number;
  above: boolean;
};

export function TooltipLayer() {
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let timer: number | undefined;
    let activeTarget: HTMLElement | null = null;

    const hide = () => {
      if (timer !== undefined) {
        window.clearTimeout(timer);
        timer = undefined;
      }
      activeTarget = null;
      setTooltip(null);
    };

    const show = (target: HTMLElement) => {
      const text = target.dataset.tooltip?.trim();
      if (!text) {
        return;
      }

      const rect = target.getBoundingClientRect();
      const maxWidth = Math.min(520, window.innerWidth - 16);
      const estimatedWidth = Math.min(
        maxWidth,
        Math.max(120, text.length * 6.4 + 20),
      );
      const center = rect.left + rect.width / 2;
      const left = Math.min(
        window.innerWidth - estimatedWidth / 2 - 8,
        Math.max(estimatedWidth / 2 + 8, center),
      );
      const above = rect.top > 54;

      setTooltip({
        text,
        anchorTop: rect.top,
        anchorBottom: rect.bottom,
        anchorCenter: center,
        left,
        top: above ? rect.top - 7 : rect.bottom + 7,
        above,
      });
    };

    const schedule = (target: HTMLElement) => {
      if (activeTarget === target && timer !== undefined) {
        return;
      }
      if (activeTarget === target) {
        return;
      }
      hide();
      activeTarget = target;
      timer = window.setTimeout(() => {
        timer = undefined;
        show(target);
      }, 320);
    };

    const getTarget = (eventTarget: EventTarget | null) =>
      eventTarget instanceof Element
        ? eventTarget.closest<HTMLElement>("[data-tooltip]")
        : null;

    const onPointerOver = (event: PointerEvent) => {
      const target = getTarget(event.target);
      if (target) {
        schedule(target);
      }
    };
    const onPointerOut = (event: PointerEvent) => {
      const target = getTarget(event.target);
      if (!target) {
        return;
      }
      const next = event.relatedTarget;
      if (!(next instanceof Node) || !target.contains(next)) {
        hide();
      }
    };
    const onFocusIn = (event: FocusEvent) => {
      const target = getTarget(event.target);
      if (target) {
        schedule(target);
      }
    };
    const onFocusOut = () => hide();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        hide();
      }
    };

    document.addEventListener("pointerover", onPointerOver);
    document.addEventListener("pointerout", onPointerOut);
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("blur", hide);
    window.addEventListener("resize", hide);
    document.addEventListener("scroll", hide, true);

    return () => {
      hide();
      document.removeEventListener("pointerover", onPointerOver);
      document.removeEventListener("pointerout", onPointerOut);
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("blur", hide);
      window.removeEventListener("resize", hide);
      document.removeEventListener("scroll", hide, true);
    };
  }, []);

  useLayoutEffect(() => {
    const element = tooltipRef.current;
    if (!tooltip || !element) {
      return;
    }

    const rect = element.getBoundingClientRect();
    const margin = 8;
    const gap = 7;
    const above = tooltip.anchorTop >= rect.height + gap + margin;
    const top = above
      ? tooltip.anchorTop - rect.height - gap
      : tooltip.anchorBottom + gap;
    const left = Math.min(
      window.innerWidth - rect.width - margin,
      Math.max(margin, tooltip.anchorCenter - rect.width / 2),
    );
    const clampedTop = Math.min(
      window.innerHeight - rect.height - margin,
      Math.max(margin, top),
    );

    if (
      Math.abs(left - tooltip.left) > 0.5 ||
      Math.abs(clampedTop - tooltip.top) > 0.5 ||
      above !== tooltip.above
    ) {
      setTooltip((current) =>
        current
          ? {
              ...current,
              left,
              top: clampedTop,
              above,
            }
          : null,
      );
    }
  }, [tooltip]);

  if (!tooltip) {
    return null;
  }

  return createPortal(
    <div
      ref={tooltipRef}
      className={`app-tooltip ${tooltip.above ? "is-above" : "is-below"}`}
      role="tooltip"
      style={{ left: tooltip.left, top: tooltip.top }}
    >
      {tooltip.text}
    </div>,
    document.body,
  );
}
