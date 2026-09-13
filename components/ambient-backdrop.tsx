"use client";

import { useEffect, useState } from "react";

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;

    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  return reduced;
}

export function AmbientBackdrop() {
  const prefersReducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    const root = document.documentElement;
    let frame = 0;
    let rafLoop = 0;
    let pointerFrame = 0;
    let pointerX = window.innerWidth / 2;
    let pointerY = window.innerHeight / 3;

    const applyFromScroll = () => {
      frame = 0;
      const scrollTop = window.scrollY;
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const progress = Math.min(1, Math.max(0, scrollTop / maxScroll));
      root.style.setProperty("--ambient-scroll-progress", progress.toFixed(4));
      root.style.setProperty("--ambient-scroll-y", `${Math.round(scrollTop)}px`);
      root.style.setProperty("--ambient-scroll-drift", `${(progress * 42).toFixed(2)}px`);
    };

    const requestApply = () => {
      if (!frame) {
        frame = window.requestAnimationFrame(applyFromScroll);
      }
    };

    const applyStatic = () => {
      root.style.setProperty("--ambient-scroll-progress", "0");
      root.style.setProperty("--ambient-scroll-y", "0px");
      root.style.setProperty("--ambient-scroll-drift", "0px");
    };

    const applyPointer = () => {
      pointerFrame = 0;
      root.style.setProperty("--ambient-pointer-x", `${Math.round(pointerX)}px`);
      root.style.setProperty("--ambient-pointer-y", `${Math.round(pointerY)}px`);
      root.style.setProperty("--ambient-pointer-x-normalized", (pointerX / Math.max(1, window.innerWidth)).toFixed(3));
      root.style.setProperty("--ambient-pointer-y-normalized", (pointerY / Math.max(1, window.innerHeight)).toFixed(3));
    };

    const requestPointerApply = () => {
      if (!pointerFrame) pointerFrame = window.requestAnimationFrame(applyPointer);
    };

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      pointerX = event.clientX;
      pointerY = event.clientY;
      requestPointerApply();
    };

    const onPointerLeave = () => {
      pointerX = window.innerWidth / 2;
      pointerY = window.innerHeight / 3;
      requestPointerApply();
    };

    const tick = () => {
      const seconds = performance.now() / 1000;
      root.style.setProperty("--ambient-phase", prefersReducedMotion ? "0" : seconds.toFixed(3));
      rafLoop = window.requestAnimationFrame(tick);
    };

    applyStatic();
    requestApply();

    if (!prefersReducedMotion) {
      applyPointer();
      window.addEventListener("pointermove", onPointerMove, { passive: true });
      document.documentElement.addEventListener("pointerleave", onPointerLeave);
    }

    if (!prefersReducedMotion) {
      rafLoop = window.requestAnimationFrame(tick);
    }

    window.addEventListener("scroll", requestApply, { passive: true });
    window.addEventListener("resize", requestApply);

    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      if (rafLoop) window.cancelAnimationFrame(rafLoop);
      if (pointerFrame) window.cancelAnimationFrame(pointerFrame);
      window.removeEventListener("scroll", requestApply);
      window.removeEventListener("resize", requestApply);
      window.removeEventListener("pointermove", onPointerMove);
      document.documentElement.removeEventListener("pointerleave", onPointerLeave);
      applyStatic();
      root.style.setProperty("--ambient-phase", "0");
      root.style.setProperty("--ambient-pointer-x", "50vw");
      root.style.setProperty("--ambient-pointer-y", "33vh");
    };
  }, [prefersReducedMotion]);

  return (
    <div className="ambient-backdrop" aria-hidden="true">
      <div className="ambient-vignette" />
      <div className="ambient-orb ambient-orb-ember" />
      <div className="ambient-orb ambient-orb-sage" />
      <div className="ambient-orb ambient-orb-bloom" />
      <div className="ambient-pointer-light" />
      <div className="ambient-rings" />
      <div className="ambient-grain" />
    </div>
  );
}
