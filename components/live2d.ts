// Loaded on demand. The widget owns document-level listeners and Cubism globals;
// each mount gets a dedicated realm that can be disposed as a unit.
interface Model {
  on(event: "loaded", fn: () => void): void;
  setParams(values: Record<string, number>): void;
  getCanvas(): HTMLCanvasElement;
  destroy(): void;
}
type StageWindow = Window &
  typeof globalThis & {
    L2D_WIDGET: { createWidget(options: object): { l2d: Model } };
  };

export function mount(
  stage: HTMLIFrameElement,
  path: string,
  ready: () => void,
  fail: () => void,
) {
  const win = stage.contentWindow as StageWindow;
  const doc = win.document;
  doc.body.style.cssText = "margin:0;overflow:hidden;background:transparent";
  let disposed = false,
    model: Model | undefined,
    reset = 0;
  // Keep the SDK viewport stable while fitting the model to the rail.
  const observer = new ResizeObserver(([entry]) => {
    stage.style.transform = `scale(${entry.contentRect.width / 342})`;
  });
  observer.observe(stage.parentElement!);
  const timeout = window.setTimeout(fail, 20000);
  const script = doc.createElement("script");
  // Only gate the isolated widget's animation frames, never the page's.
  const request = win.requestAnimationFrame.bind(win);
  const cancel = win.cancelAnimationFrame.bind(win);
  const pending = new Map<number, FrameRequestCallback>();
  let frame = 0,
    sequence = 0;
  function schedule() {
    if (disposed || document.hidden || frame || !pending.size) return;
    frame = request((time) => {
      frame = 0;
      if (disposed || document.hidden) return;
      const callbacks = Array.from(pending.values());
      pending.clear();
      callbacks.forEach((fn) => fn(time));
    });
  }
  win.requestAnimationFrame = (fn) => {
    pending.set(++sequence, fn);
    schedule();
    return sequence;
  };
  win.cancelAnimationFrame = (id) => {
    pending.delete(id);
  };
  function visibility() {
    if (document.hidden) {
      cancel(frame);
      frame = 0;
    } else schedule();
  }
  function gaze(e: PointerEvent) {
    if (document.hidden || !e.isPrimary) return;
    const box = stage.getBoundingClientRect();
    const fraction = (v: number) => Math.min(1, Math.max(0, 0.5 + v * 0.5));
    doc.dispatchEvent(
      new win.MouseEvent("mousemove", {
        clientX:
          win.innerWidth *
          fraction((e.clientX - box.left - box.width / 2) / innerWidth),
        clientY:
          win.innerHeight *
          fraction((e.clientY - box.top - box.height / 2) / innerHeight),
      }),
    );
  }
  document.addEventListener("visibilitychange", visibility);
  win.addEventListener("unhandledrejection", fail);
  win.addEventListener("error", fail);
  doc.addEventListener("webglcontextlost", fail, true);
  script.onerror = fail;
  script.onload = () => {
    if (disposed) return;
    try {
      model = win.L2D_WIDGET.createWidget({
        model: { path, scale: 1, tips: false, volume: 0 },
        menus: { items: [] },
        transitionType: "fade",
        transitionDuration: 0,
        size: { width: win.innerWidth, height: win.innerHeight },
      }).l2d;
      model.on("loaded", () => {
        if (disposed) return;
        clearTimeout(timeout);
        document.addEventListener("pointermove", gaze, { passive: true });
        document.addEventListener("pointerdown", gaze, { passive: true });
        ready();
      });
    } catch {
      fail();
    }
  };
  script.src = "/mascot/runtime/l2d-widget.min.js";
  doc.head.append(script);
  return {
    greet() {
      model?.setParams({
        ParamCheek: 0.9,
        ParamMouthForm: 1,
        ParamMouthOpenY: 0.35,
        ParamEyeLSmile: 1,
        ParamEyeRSmile: 1,
      });
      clearTimeout(reset);
      reset = window.setTimeout(() => model?.setParams({}), 1300);
    },
    dispose() {
      disposed = true;
      observer.disconnect();
      clearTimeout(timeout);
      clearTimeout(reset);
      script.onload = script.onerror = null;
      win.removeEventListener("unhandledrejection", fail);
      win.removeEventListener("error", fail);
      doc.removeEventListener("webglcontextlost", fail, true);
      document.removeEventListener("pointermove", gaze);
      document.removeEventListener("pointerdown", gaze);
      document.removeEventListener("visibilitychange", visibility);
      cancel(frame);
      pending.clear();
      const gl = model?.getCanvas()?.getContext("webgl2");
      try {
        model?.destroy();
      } finally {
        gl?.getExtension("WEBGL_lose_context")?.loseContext();
      }
    },
  };
}
