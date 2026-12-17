import { useRef, type MouseEvent, type ReactNode, type RefObject } from "react";
import { useModalFocus } from "../lib/useModalFocus";

type ModalFocusLayerProps = {
  backdropClassName?: string;
  className: string;
  role: "dialog" | "alertdialog";
  ariaModal?: boolean;
  labelledBy?: string;
  describedBy?: string;
  initialFocusRef?: RefObject<HTMLElement | null>;
  onEscape: () => void;
  onBackdropMouseDown?: () => void;
  fallbackFocus?: () => void;
  children: ReactNode;
};

export function ModalFocusLayer({
  backdropClassName = "",
  className,
  role,
  ariaModal = true,
  labelledBy,
  describedBy,
  initialFocusRef,
  onEscape,
  onBackdropMouseDown,
  fallbackFocus,
  children,
}: ModalFocusLayerProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useModalFocus({
    containerRef: dialogRef,
    initialFocusRef,
    onEscape,
    fallbackFocus,
  });

  const onMouseDown = (event: MouseEvent<HTMLDivElement>) => {
    if (event.button === 0 && event.target === event.currentTarget) {
      onBackdropMouseDown?.();
    }
  };

  return (
    <div
      className={`modal-backdrop ${backdropClassName}`.trim()}
      onMouseDown={onMouseDown}
    >
      <div
        className={className}
        ref={dialogRef}
        role={role}
        aria-modal={ariaModal}
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        tabIndex={-1}
      >
        {children}
      </div>
    </div>
  );
}
