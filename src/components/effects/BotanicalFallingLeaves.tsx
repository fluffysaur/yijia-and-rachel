import { useEffect, useRef } from "react";
import { prefersReducedMotion } from "../../lib/reducedMotion";

interface Particle {
  x: number;
  y: number;
  size: number;
  speedY: number;
  speedX: number;
  swayAngle: number;
  swaySpeed: number;
  swayWidth: number;
  rotation: number;
  rotationSpeed: number;
  flipAngle: number;
  flipSpeed: number;
  opacity: number;
  colorIdx: number;
}

// The bloom-* decoration colours from styles.css, each with a deeper edge so pale petals still show on ivory.
const PETAL_COLORS = [
  { main: "rgba(255, 238, 238, ", shadow: "rgba(244, 190, 190, " }, // blush
  { main: "rgba(252, 234, 144, ", shadow: "rgba(240, 206, 96, " }, // butter
  { main: "rgba(255, 190, 166, ", shadow: "rgba(255, 164, 129, " }, // coral
  { main: "rgba(250, 204, 246, ", shadow: "rgba(232, 164, 226, " }, // lilac
  { main: "rgba(248, 164, 214, ", shadow: "rgba(239, 95, 185, " }, // peony
];

interface BotanicalFallingLeavesProps {
  className?: string;
  /** How many petals; defaults to the hero's ambient density. */
  count?: { mobile: number; desktop: number };
  /** Fall once from above the frame and stop, instead of drifting forever (the invite envelope's lift). */
  once?: boolean;
}

const ambientCount = { mobile: 10, desktop: 18 };

export function BotanicalFallingLeaves({
  className = "pointer-events-none absolute inset-0 z-10 h-full w-full",
  count: density = ambientCount,
  once = false,
}: BotanicalFallingLeavesProps) {
  const { mobile, desktop } = density;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    // Respect user's motion preferences
    if (prefersReducedMotion()) {
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    let animId: number;
    const container = canvas.parentElement || document.body;

    let width = (canvas.width = container.clientWidth || window.innerWidth);
    let height = (canvas.height = container.clientHeight || window.innerHeight);

    const updateSize = () => {
      if (!canvas) return;
      const c = canvas.parentElement || document.body;
      width = canvas.width = c.clientWidth || window.innerWidth;
      height = canvas.height = c.clientHeight || window.innerHeight;
    };

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined" && canvas.parentElement) {
      resizeObserver = new ResizeObserver(() => updateSize());
      resizeObserver.observe(canvas.parentElement);
    } else {
      window.addEventListener("resize", updateSize, { passive: true });
    }

    const count = width >= 768 ? desktop : mobile;
    const particles: (Particle | null)[] = [];

    const createParticle = (initialY?: number): Particle => {
      return {
        x: Math.random() * width,
        y: initialY !== undefined ? initialY : Math.random() * height,
        size: 12 + Math.random() * 10,
        speedY: 0.5 + Math.random() * 0.7,
        speedX: -0.2 + Math.random() * 0.4,
        swayAngle: Math.random() * Math.PI * 2,
        swaySpeed: 0.012 + Math.random() * 0.018,
        swayWidth: 0.6 + Math.random() * 1.0,
        rotation: Math.random() * Math.PI * 2,
        rotationSpeed: (Math.random() - 0.5) * 0.015,
        flipAngle: Math.random() * Math.PI * 2,
        flipSpeed: 0.01 + Math.random() * 0.02,
        opacity: 0.4 + Math.random() * 0.3,
        colorIdx: Math.floor(Math.random() * PETAL_COLORS.length),
      };
    };

    for (let i = 0; i < count; i++) {
      if (!once) {
        particles.push(createParticle());
        continue;
      }
      // A one-off fall starts just above the frame, staggered, and falls faster so it clears in a few seconds.
      const particle = createParticle(-30 - Math.random() * height * 0.25);
      particle.speedY *= 3;
      particles.push(particle);
    }

    let isVisible = true;
    const handleVisibilityChange = () => {
      isVisible = document.visibilityState === "visible";
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    const drawPetal = (p: Particle) => {
      const colors = PETAL_COLORS[p.colorIdx];
      const s = p.size;

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.scale(Math.cos(p.flipAngle), 1);

      ctx.beginPath();
      ctx.moveTo(0, -s * 0.6);
      ctx.bezierCurveTo(s * 0.55, -s * 0.55, s * 0.65, s * 0.3, 0, s * 0.7);
      ctx.bezierCurveTo(-s * 0.65, s * 0.3, -s * 0.55, -s * 0.55, 0, -s * 0.6);
      ctx.closePath();

      const grad = ctx.createLinearGradient(0, -s * 0.6, 0, s * 0.7);
      grad.addColorStop(0, `${colors.main}${p.opacity})`);
      grad.addColorStop(1, `${colors.shadow}${p.opacity * 0.85})`);
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.restore();
    };

    const render = () => {
      if (!isVisible) {
        animId = requestAnimationFrame(render);
        return;
      }

      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (!p) continue;

        p.swayAngle += p.swaySpeed;
        p.flipAngle += p.flipSpeed;
        p.rotation += p.rotationSpeed;

        p.x += p.speedX + Math.sin(p.swayAngle) * p.swayWidth;
        p.y += p.speedY;

        if (p.y > height + 30) {
          if (once) {
            particles[i] = null;
            continue;
          }
          particles[i] = createParticle(-30);
        } else if (p.x < -30) {
          p.x = width + 20;
        } else if (p.x > width + 30) {
          p.x = -20;
        }

        drawPetal(p);
      }

      if (once && particles.every((particle) => particle === null)) return;
      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animId);
      if (resizeObserver) {
        resizeObserver.disconnect();
      } else {
        window.removeEventListener("resize", updateSize);
      }
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [mobile, desktop, once]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={className}
    />
  );
}
