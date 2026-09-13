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
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const element = wrapperRef.current;
    if (!element) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        visibilityRef.current.inView = entry.isIntersecting;
      },
      { threshold: 0.12 },
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const updateHidden = () => {
      visibilityRef.current.hidden = document.hidden;
    };

    updateHidden();
    document.addEventListener("visibilitychange", updateHidden);
    return () => document.removeEventListener("visibilitychange", updateHidden);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrapper = wrapperRef.current;
    if (!canvas || !wrapper) return;

    const context = canvas.getContext("2d");
    if (!context) return;

    const draw = (time: number) => {
      const { width, height } = canvas;
      const centerX = width / 2;
      const centerY = height / 2;
      const maxRadius = Math.min(width, height) * 0.42;

      context.clearRect(0, 0, width, height);
      context.fillStyle = "#09120f";
      context.fillRect(0, 0, width, height);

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
        const orbit = reducedMotion ? particle.angle : particle.angle + time * particle.speed;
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

      if (!reducedMotion && !paused && visibilityRef.current.inView && !visibilityRef.current.hidden) {
        frameRef.current = window.requestAnimationFrame(draw);
      } else {
        frameRef.current = null;
      }
    };

    const resize = () => {
      const rect = wrapper.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(280, Math.floor(rect.width));
      const height = Math.max(240, Math.floor(rect.height));
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      particlesRef.current = createParticles(width < 700 ? 34 : 68, width, height);
      draw(performance.now());
    };

    resize();
    window.addEventListener("resize", resize);

    return () => {
      window.removeEventListener("resize", resize);
      if (frameRef.current) {
        window.cancelAnimationFrame(frameRef.current);
      }
    };
  }, [paused, reducedMotion]);

  return (
    <div ref={wrapperRef} className="discovery-canvas-shell" aria-hidden="true">
      <canvas ref={canvasRef} className="discovery-canvas" />
    </div>
  );
}
