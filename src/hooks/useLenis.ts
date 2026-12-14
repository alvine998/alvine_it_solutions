import { useEffect } from "react";
import Lenis from "lenis";

export function useLenis() {
  useEffect(() => {
    const smoothScroll = window.matchMedia(
      "(prefers-reduced-motion: no-preference) and (hover: hover) and (pointer: fine) and (min-width: 731px)",
    );
    let lenis: Lenis | undefined;

    function update() {
      lenis?.destroy();
      lenis = smoothScroll.matches ? new Lenis({ autoRaf: true, lerp: 0.12 }) : undefined;
    }

    update();
    smoothScroll.addEventListener("change", update);
    return () => {
      smoothScroll.removeEventListener("change", update);
      lenis?.destroy();
    };
  }, []);
}
