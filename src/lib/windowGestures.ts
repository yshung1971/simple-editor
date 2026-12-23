export type WindowDragDoubleClickAction = "new-tab" | "toggle-maximize";

export function windowDragDoubleClickAction(event: {
  ctrlKey?: boolean;
  metaKey?: boolean;
}): WindowDragDoubleClickAction {
  return event.ctrlKey || event.metaKey ? "toggle-maximize" : "new-tab";
}
