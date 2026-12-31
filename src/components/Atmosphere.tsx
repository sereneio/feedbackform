import { useEffect, useRef } from 'react';
import { NunFigure } from './PixelArt';

interface AtmosphereProps {
  flashesEnabled: boolean;
  completedCount: number;
  paused: boolean;
}

interface AshParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  swayPhase: number;
  swaySpeed: number;
  color: string;
}

function getNunMetrics(stage: number) {
  const table = [
    { scale: 0.34, y: 18, opacity: 0.14, duration: 1100 },
    { scale: 0.5, y: 14, opacity: 0.19, duration: 1300 },
    { scale: 0.72, y: 10, opacity: 0.24, duration: 1500 },
    { scale: 0.96, y: 7, opacity: 0.3, duration: 1700 },
    { scale: 1.2, y: 4, opacity: 0.36, duration: 2000 },
  ];
  return table[Math.min(4, Math.max(0, stage))];
}

export function Atmosphere({
  flashesEnabled,
  completedCount,
  paused,
}: AtmosphereProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const candleLightRef = useRef<HTMLDivElement | null>(null);
  const nunRef = useRef<HTMLDivElement | null>(null);
  const flashesRef = useRef(flashesEnabled);
  const pausedRef = useRef(paused);
  const completedRef = useRef(completedCount);
  const lastCompletedRef = useRef(completedCount);
  const nunHideTimerRef = useRef<number | null>(null);

  useEffect(() => {
    flashesRef.current = flashesEnabled;
  }, [flashesEnabled]);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    completedRef.current = completedCount;
  }, [completedCount]);

  // Occasional background nun glimpse & proximity closer as fields are completed
  useEffect(() => {
    const nunWrap = nunRef.current;
    if (!nunWrap) return;

    if (!flashesEnabled || paused) {
      nunWrap.classList.remove('is-peeking');
      if (nunHideTimerRef.current !== null) {
        window.clearTimeout(nunHideTimerRef.current);
      }
      return;
    }

    const triggerPeek = (forced: boolean) => {
      if (!flashesRef.current || pausedRef.current || !nunRef.current) return;
      const stage = completedRef.current;
      const metrics = getNunMetrics(stage);
      const xOffset = forced ? 0 : Math.round((Math.random() - 0.5) * 44);

      nunRef.current.classList.remove(
        'nun-stage-0',
        'nun-stage-1',
        'nun-stage-2',
        'nun-stage-3',
        'nun-stage-4'
      );
      nunRef.current.classList.add(`nun-stage-${stage}`);
      nunRef.current.style.setProperty('--nun-opacity', String(metrics.opacity));
      nunRef.current.style.transform = `translate3d(${xOffset}%, ${metrics.y}%, 0) scale(${metrics.scale})`;
      nunRef.current.classList.add('is-peeking');

      if (nunHideTimerRef.current !== null) {
        window.clearTimeout(nunHideTimerRef.current);
      }
      nunHideTimerRef.current = window.setTimeout(() => {
        nunRef.current?.classList.remove('is-peeking');
      }, metrics.duration);
    };

    if (completedCount > lastCompletedRef.current) {
      triggerPeek(true);
    }
    lastCompletedRef.current = completedCount;

    let timerId = 0;
    const schedule = () => {
      const stage = completedRef.current;
      const minDelay = Math.max(9500, 17500 - stage * 1800);
      timerId = window.setTimeout(() => {
        triggerPeek(false);
        schedule();
      }, minDelay + Math.random() * 11000);
    };
    schedule();

    return () => {
      window.clearTimeout(timerId);
      if (nunHideTimerRef.current !== null) {
        window.clearTimeout(nunHideTimerRef.current);
      }
    };
  }, [flashesEnabled, completedCount, paused]);

  // Occasional subtle screen glitch
  useEffect(() => {
    if (!flashesEnabled || paused) {
      document.body.classList.remove('is-glitching');
      return;
    }

    let timerId = 0;
    let clearId = 0;
    const schedule = () => {
      timerId = window.setTimeout(() => {
        if (!flashesRef.current || pausedRef.current) return;
        document.body.classList.add('is-glitching');
        clearId = window.setTimeout(() => {
          document.body.classList.remove('is-glitching');
        }, 95 + Math.random() * 95);
        schedule();
      }, 11000 + Math.random() * 13000);
    };
    schedule();

    return () => {
      window.clearTimeout(timerId);
      window.clearTimeout(clearId);
      document.body.classList.remove('is-glitching');
    };
  }, [flashesEnabled, paused]);

  // Pixel ash canvas & cursor candle-light follow
  useEffect(() => {
    const canvas = canvasRef.current;
    const lightEl = candleLightRef.current;
    if (!canvas || !lightEl) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const pointer = {
      x: window.innerWidth * 0.5,
      y: window.innerHeight * 0.38,
      tx: window.innerWidth * 0.5,
      ty: window.innerHeight * 0.38,
      active: false,
    };

    const onPointer = (e: PointerEvent) => {
      pointer.tx = e.clientX;
      pointer.ty = e.clientY;
      pointer.active = true;
    };

    window.addEventListener('pointermove', onPointer, { passive: true });
    window.addEventListener('pointerdown', onPointer, { passive: true });

    let canvasW = window.innerWidth;
    let canvasH = window.innerHeight;
    let particles: AshParticle[] = [];

    const createParticle = (randomY: boolean): AshParticle => {
      const isEmber = Math.random() < 0.14;
      const size = isEmber ? 2 : Math.random() < 0.65 ? 2 : 3;
      return {
        x: Math.random() * canvasW,
        y: randomY ? Math.random() * canvasH : -8 - Math.random() * 30,
        vx: (Math.random() - 0.5) * 0.25,
        vy: 0.32 + Math.random() * 0.58,
        size,
        alpha: isEmber ? 0.55 + Math.random() * 0.3 : 0.22 + Math.random() * 0.42,
        swayPhase: Math.random() * Math.PI * 2,
        swaySpeed: 0.008 + Math.random() * 0.015,
        color: isEmber
          ? '#f08c2e'
          : Math.random() < 0.5
          ? '#c7baa8'
          : '#8c7f73',
      };
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvasW = window.innerWidth;
      canvasH = window.innerHeight;
      canvas.width = Math.floor(canvasW * dpr);
      canvas.height = Math.floor(canvasH * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const targetCount = canvasW < 640 ? 40 : 82;
      if (particles.length !== targetCount) {
        particles = Array.from({ length: targetCount }, () => createParticle(true));
      }
    };

    resize();
    window.addEventListener('resize', resize, { passive: true });

    let rafId = 0;
    const tick = () => {
      pointer.x += (pointer.tx - pointer.x) * 0.12;
      pointer.y += (pointer.ty - pointer.y) * 0.12;
      lightEl.style.transform = `translate3d(${pointer.x.toFixed(1)}px, ${pointer.y.toFixed(1)}px, 0)`;

      ctx.clearRect(0, 0, canvasW, canvasH);
      const moveFactor = flashesRef.current ? 1 : 0.18;
      const repelRadius = canvasW < 640 ? 95 : 135;
      const repelRadiusSq = repelRadius * repelRadius;

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.swayPhase += p.swaySpeed * moveFactor;
        p.x += (Math.sin(p.swayPhase) * 0.28 + p.vx) * moveFactor;
        p.y += p.vy * moveFactor;

        if (pointer.active && flashesRef.current) {
          const dx = p.x - pointer.x;
          const dy = p.y - pointer.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < repelRadiusSq && distSq > 1) {
            const dist = Math.sqrt(distSq);
            const push = (1 - dist / repelRadius) * 0.42;
            p.vx += (dx / dist) * push;
            p.vy += (dy / dist) * push * 0.35;
          }
        }

        p.vx *= 0.96;
        const targetVy = 0.34 + (i % 5) * 0.11;
        p.vy += (targetVy - p.vy) * 0.04;

        if (p.y > canvasH + 10 || p.x < -20 || p.x > canvasW + 20) {
          particles[i] = createParticle(false);
        }

        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
      }

      ctx.globalAlpha = 1;
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointer);
      window.removeEventListener('pointerdown', onPointer);
    };
  }, []);

  return (
    <>
      <canvas ref={canvasRef} id="ash-canvas" aria-hidden="true" />
      <div className="nun-layer" aria-hidden="true">
        <div ref={nunRef} className="nun-figure-wrap">
          <NunFigure className="nun-figure-svg" variant="background" />
        </div>
      </div>
      <div ref={candleLightRef} className="candle-light" aria-hidden="true" />
      <div className="fog-wrap" aria-hidden="true">
        <div className="fog-band fog-band--back" />
        <div className="fog-band fog-band--front" />
      </div>
      <div className="glitch-bar" aria-hidden="true" />
    </>
  );
}
