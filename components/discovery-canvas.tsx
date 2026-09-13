"use client";

import { useEffect, useRef, useState } from "react";

type DiscoveryCanvasProps = {
  paused: boolean;
};

type Particle = {
  angle: number;
  radius: number;
  speed: number;
  size: number;
  drift: number;
  hue: number;
};

type CanvasSize = {
  width: number;
  height: number;
  dpr: number;
};

function createParticles(count: number, width: number, height: number) {
  const maxRadius = Math.min(width, height) * 0.42;

  return Array.from({ length: count }, (_, index) => ({
    angle: (index / count) * Math.PI * 2,
    radius: maxRadius * (0.18 + (index % 11) / 12),
    speed: 0.0015 + (index % 7) * 0.00028,
    size: 1.5 + (index % 5) * 0.65,
    drift: 0.18 + (index % 9) * 0.03,
    hue: index % 4,
  })) satisfies Particle[];
}

export function DiscoveryCanvas({ paused }: DiscoveryCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const frameRef = useRef<number | null>(null);
  const particlesRef = useRef<Particle[]>([]);
  const visibilityRef = useRef({ inView: true, hidden: false });
  const pausedRef = useRef(paused);
  const reducedMotionRef = useRef(false);
  const sizeRef = useRef<CanvasSize>({ width: 0, height: 0, dpr: 1 });
  const activeTimeRef = useRef(0);
  const lastTimestampRef = useRef<number | null>(null);
  const syncAnimationRef = useRef<(() => void) | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    pausedRef.current = paused;
    syncAnimationRef.current?.();
  }, [paused]);

  useEffect(() => {
    reducedMotionRef.current = reducedMotion;
    syncAnimationRef.current?.();
  }, [reducedMotion]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrapper = wrapperRef.current;
    if (!canvas || !wrapper) return;

    const context = canvas.getContext("2d");
    if (!context) return;

    const cancelFrame = () => {
      if (frameRef.current !== null) {
        window.cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }
      lastTimestampRef.current = null;
    };

    const canAnimate = () =>
      !pausedRef.current &&
      !reducedMotionRef.current &&
      visibilityRef.current.inView &&
      !visibilityRef.current.hidden;

    const renderFrame = (time: number) => {
      const { width, height, dpr } = sizeRef.current;
      if (!width || !height) return;

      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.fillStyle = "#09120f";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.setTransform(dpr, 0, 0, dpr, 0, 0);

      const centerX = width / 2;
      const centerY = height / 2;
      const maxRadius = Math.min(width, height) * 0.42;

      const ringStops = [0.26, 0.49, 0.72];
      ringStops.forEach((stop, index) => {
        context.beginPath();
        context.strokeStyle = `rgba(231, 185, 117, ${0.08 - index * 0.016})`;
        context.lineWidth = 1;
        context.ellipse(centerX, centerY, maxRadius * stop, maxRadius * stop * 0.66, 0, 0, Math.PI * 2);
        context.stroke();
      });

      context.beginPath();
      context.fillStyle = "rgba(243, 240, 231, 0.04)";
      context.ellipse(centerX, centerY, maxRadius * 0.22, maxRadius * 0.15, 0, 0, Math.PI * 2);
      context.fill();

      for (const particle of particlesRef.current) {
        const orbit = reducedMotionRef.current ? particle.angle : particle.angle + time * particle.speed;
        const radiusShift = Math.sin(time * 0.00045 + particle.radius) * particle.drift * 14;
        const radius = particle.radius + radiusShift;
        const x = centerX + Math.cos(orbit) * radius;
        const y = centerY + Math.sin(orbit) * radius * 0.62;
        const glow = context.createRadialGradient(x, y, 0, x, y, particle.size * 5.5);
        const color =
          particle.hue % 2 === 0 ? "rgba(231, 185, 117, 0.95)" : "rgba(188, 209, 196, 0.85)";

        glow.addColorStop(0, color);
        glow.addColorStop(1, "rgba(231, 185, 117, 0)");
        context.beginPath();
        context.fillStyle = glow;
        context.arc(x, y, particle.size * 5.5, 0, Math.PI * 2);
        context.fill();
      }
    };

    const loop = (timestamp: number) => {
      frameRef.current = null;

      if (!canAnimate()) {
        lastTimestampRef.current = null;
        renderFrame(activeTimeRef.current);
        return;
      }

      if (lastTimestampRef.current !== null) {
        activeTimeRef.current += timestamp - lastTimestampRef.current;
      }
      lastTimestampRef.current = timestamp;

      renderFrame(activeTimeRef.current);
      frameRef.current = window.requestAnimationFrame(loop);
    };

    const syncAnimation = () => {
      if (canAnimate()) {
        if (frameRef.current === null) {
          lastTimestampRef.current = null;
          frameRef.current = window.requestAnimationFrame(loop);
        }
        return;
      }

      cancelFrame();
      renderFrame(activeTimeRef.current);
    };

    syncAnimationRef.current = syncAnimation;

    const resize = () => {
      cancelFrame();

      const rect = wrapper.getBoundingClientRect();
      const width = Math.max(280, Math.floor(rect.width));
      const height = Math.max(240, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      sizeRef.current = { width, height, dpr };
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      particlesRef.current = createParticles(width < 700 ? 34 : 68, width, height);
      renderFrame(activeTimeRef.current);
      syncAnimation();
    };

    const intersectionObserver = new IntersectionObserver(
      ([entry]) => {
        visibilityRef.current.inView = entry.isIntersecting;
        syncAnimation();
      },
      { threshold: 0.12 },
    );

    intersectionObserver.observe(wrapper);

    const resizeObserver = new ResizeObserver(() => {
      resize();
    });

    resizeObserver.observe(wrapper);

    const updateHidden = () => {
      visibilityRef.current.hidden = document.hidden;
      syncAnimation();
    };

    updateHidden();
    document.addEventListener("visibilitychange", updateHidden);
    window.addEventListener("resize", resize);

    resize();

    return () => {
      cancelFrame();
      intersectionObserver.disconnect();
      resizeObserver.disconnect();
      document.removeEventListener("visibilitychange", updateHidden);
      window.removeEventListener("resize", resize);
      syncAnimationRef.current = null;
    };
  }, []);

  return (
    <div ref={wrapperRef} className="discovery-canvas-shell" aria-hidden="true">
      <canvas ref={canvasRef} className="discovery-canvas" />
    </div>
  );
}
