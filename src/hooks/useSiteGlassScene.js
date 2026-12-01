import { useCallback, useEffect, useRef } from "react";

// Keep the optical renderer out of the initial application bundle.
// The public module is shared with the standalone static deployment.
export default function useSiteGlassScene(kind) {
  const hostRef = useRef(null);
  const sceneRef = useRef(null);
  const backdropFrame = useCallback((canvas, now) => {
    sceneRef.current?.frame(canvas, now);
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    let cancelled = false;
    let scene;
    const moduleURL = "/js/site-glass.js";
    import(/* @vite-ignore */ moduleURL).then(({ mountSiteGlassScene }) => {
      if (cancelled) return;
      scene = mountSiteGlassScene(host, { kind });
      sceneRef.current = scene;
    }).catch(error => {
      if (!cancelled) {
        host.dataset.lgGpuState = "css-module-error";
        console.warn("[site glass module]", error);
      }
    });
    return () => {
      cancelled = true;
      if (sceneRef.current === scene) sceneRef.current = null;
      scene?.destroy();
      delete host.dataset.lgGpuState;
    };
  }, [kind]);
  return { hostRef, backdropFrame };
}
