import type { EditorView, Panel } from "@codemirror/view";
import { createRoot } from "react-dom/client";
import { EditorSearchPanelView } from "./EditorSearchPanelView";

export function createEditorSearchPanel(view: EditorView): Panel {
  const dom = document.createElement("div");
  dom.className = "simple-find-panel-host";
  const root = createRoot(dom);
  let rendered = false;

  const render = () => {
    root.render(<EditorSearchPanelView view={view} />);
  };

  return {
    dom,
    top: false,
    mount() {
      rendered = true;
      render();
    },
    update() {
      if (rendered) {
        render();
      }
    },
    destroy() {
      root.unmount();
    },
  };
}
