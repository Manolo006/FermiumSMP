import React, { useEffect, useRef } from 'react';
import { prefersReducedMotion } from '../../utils/motion';
import { COMPLETE, DEPART, LOOP, drawLogo, type LogoStyle } from './logoMotion';

interface FermiumLogoProps {
  className?: string;
  /**
   * `enter` assembles once when scrolled into view, `hover` starts complete,
   * `loop` never stops. The first two replay when the pointer enters the logo,
   * or its closest `[data-logo-trigger]` ancestor.
   */
  play?: 'enter' | 'hover' | 'loop';
  /** Heavier lines and no inner outline, for sizes under about 64px. */
  small?: boolean;
}

const INK: LogoStyle['ink'] = [238, 246, 248];
const ACCENT: LogoStyle['accent'] = [34, 211, 238];

/** Decorative: always sits next to the Fermium name or a status text. */
export const FermiumLogo: React.FC<FermiumLogoProps> = ({
  className = '',
  play = 'hover',
  small = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const style: LogoStyle = {
      ink: INK,
      accent: ACCENT,
      weight: small ? 3.4 : 1,
      detail: !small,
    };
    const still = prefersReducedMotion();
    let frame = 0;
    let time = still || play === 'hover' ? COMPLETE : 0;

    const draw = () => drawLogo(ctx, canvas.width, time % LOOP, style);

    const run = (from: number, to: number) => {
      cancelAnimationFrame(frame);
      const startedAt = performance.now();
      const tick = (now: number) => {
        time = Math.min(to, from + Math.max(0, now - startedAt) / 1000);
        draw();
        frame = time < to ? requestAnimationFrame(tick) : 0;
      };
      frame = requestAnimationFrame(tick);
    };

    const resize = new ResizeObserver(() => {
      const size = Math.round(canvas.clientWidth * Math.min(window.devicePixelRatio || 1, 2));
      if (!size || size === canvas.width) return;
      canvas.width = size;
      canvas.height = size;
      draw();
    });
    resize.observe(canvas);

    if (still) return () => resize.disconnect();

    let entered = play === 'hover';
    const view = new IntersectionObserver(
      ([entry]) => {
        if (play === 'loop') {
          if (entry.isIntersecting) run(time % LOOP, Infinity);
          else cancelAnimationFrame(frame);
        } else if (entry.isIntersecting && !entered) {
          entered = true;
          run(0, COMPLETE);
        }
      },
      { threshold: play === 'loop' ? 0 : 0.4 }
    );
    view.observe(canvas);

    const trigger = canvas.closest<HTMLElement>('[data-logo-trigger]') ?? canvas;
    const replay = () => {
      if (play !== 'loop' && entered && !frame) run(DEPART, LOOP + COMPLETE);
    };
    trigger.addEventListener('pointerenter', replay);

    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      view.disconnect();
      trigger.removeEventListener('pointerenter', replay);
    };
  }, [play, small]);

  return <canvas ref={canvasRef} aria-hidden="true" className={`block aspect-square ${className}`} />;
};
