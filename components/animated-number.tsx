"use client";

import { useEffect, useRef, useState } from "react";

type AnimatedNumberProps = {
  value: number;
  format: (value: number) => string;
  duration?: number;
};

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

export function AnimatedNumber({ value, format, duration = 900 }: AnimatedNumberProps) {
  const prefersReducedMotion = usePrefersReducedMotion();
  const frameRef = useRef<number | null>(null);
  const previousValueRef = useRef(value);
  const [displayValue, setDisplayValue] = useState(value);

  useEffect(() => {
    if (prefersReducedMotion || previousValueRef.current === value) {
      previousValueRef.current = value;
      setDisplayValue(value);
      return;
    }

    const startedAt = performance.now();
    const from = previousValueRef.current;
    const delta = value - from;

    const step = (timestamp: number) => {
      const progress = Math.min(1, (timestamp - startedAt) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const nextValue = from + delta * eased;
      setDisplayValue(progress >= 1 ? value : nextValue);
      if (progress < 1) {
        frameRef.current = window.requestAnimationFrame(step);
      } else {
        frameRef.current = null;
        previousValueRef.current = value;
      }
    };

    if (frameRef.current) window.cancelAnimationFrame(frameRef.current);
    frameRef.current = window.requestAnimationFrame(step);

    return () => {
      if (frameRef.current) {
        window.cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }
    };
  }, [duration, prefersReducedMotion, value]);

  return <>{format(displayValue)}</>;
}
