import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { MIN_PAGE_ZOOM, keepPointUnderFingers, readPinchZoom } from './pagePinch';
import type { ScrollAnchor } from './pagePinch';

interface PinchStart {
  distance: number;
  zoom: number;
}

/**
 * Nyp med två fingrar zoomar sidan i rutan som rullar (ägarens önskan), i
 * stället för att webbläsaren zoomar hela appen. Zoomen börjar om på varje ny
 * sida (`resetKey`). Lyssnarna läggs direkt på rutan, eftersom bara en
 * lyssnare som inte är passiv kan hindra webbläsarens egen zoom.
 */
export function usePagePinch(frameRef: RefObject<HTMLElement | null>, resetKey: unknown): number {
  const [zoomed, setZoomed] = useState({ key: resetKey, zoom: MIN_PAGE_ZOOM });
  const zoom = zoomed.key === resetKey ? zoomed.zoom : MIN_PAGE_ZOOM;
  const zoomRef = useRef(zoom);
  const resetKeyRef = useRef(resetKey);
  const pinchStart = useRef<PinchStart | undefined>(undefined);
  const pendingAnchor = useRef<ScrollAnchor | undefined>(undefined);

  useEffect(() => {
    zoomRef.current = zoom;
    resetKeyRef.current = resetKey;
  }, [zoom, resetKey]);

  useLayoutEffect(() => {
    const frame = frameRef.current;
    const anchor = pendingAnchor.current;
    pendingAnchor.current = undefined;
    if (!frame || !anchor) return;
    const { left, top } = keepPointUnderFingers(anchor);
    frame.scrollTo({ left, top });
  }, [zoom, frameRef]);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;

    function handleTouchStart(event: TouchEvent) {
      if (event.touches.length !== 2) return;
      pinchStart.current = { distance: measureDistance(event.touches), zoom: zoomRef.current };
    }

    function handleTouchMove(event: TouchEvent) {
      const start = pinchStart.current;
      if (!start || event.touches.length !== 2 || !frame) return;
      event.preventDefault();
      const nextZoom = readPinchZoom(start.zoom, start.distance, measureDistance(event.touches));
      if (nextZoom === zoomRef.current) return;
      const box = frame.getBoundingClientRect();
      const [first, second] = readTwoTouches(event.touches);
      pendingAnchor.current = {
        scrollLeft: frame.scrollLeft,
        scrollTop: frame.scrollTop,
        offsetX: (first.clientX + second.clientX) / 2 - box.left,
        offsetY: (first.clientY + second.clientY) / 2 - box.top,
        fromZoom: zoomRef.current,
        toZoom: nextZoom,
      };
      zoomRef.current = nextZoom;
      setZoomed({ key: resetKeyRef.current, zoom: nextZoom });
    }

    function handleTouchEnd(event: TouchEvent) {
      if (event.touches.length < 2) pinchStart.current = undefined;
    }

    // Safari på iPhone zoomar hela sidan med sina egna gesthändelser om de inte stoppas.
    function preventPageZoom(event: Event) {
      event.preventDefault();
    }

    frame.addEventListener('touchstart', handleTouchStart, { passive: true });
    frame.addEventListener('touchmove', handleTouchMove, { passive: false });
    frame.addEventListener('touchend', handleTouchEnd);
    frame.addEventListener('touchcancel', handleTouchEnd);
    frame.addEventListener('gesturestart', preventPageZoom, { passive: false });
    return () => {
      frame.removeEventListener('touchstart', handleTouchStart);
      frame.removeEventListener('touchmove', handleTouchMove);
      frame.removeEventListener('touchend', handleTouchEnd);
      frame.removeEventListener('touchcancel', handleTouchEnd);
      frame.removeEventListener('gesturestart', preventPageZoom);
    };
  }, [frameRef]);

  return zoom;
}

function measureDistance(touches: TouchList): number {
  const [first, second] = readTwoTouches(touches);
  return Math.hypot(second.clientX - first.clientX, second.clientY - first.clientY);
}

/** De två fingrarna; anropas bara när två fingrar rör vid rutan. */
function readTwoTouches(touches: TouchList): [Point, Point] {
  const first = touches.item(0);
  const second = touches.item(1);
  return [first ?? NO_TOUCH, second ?? first ?? NO_TOUCH];
}

interface Point {
  clientX: number;
  clientY: number;
}

const NO_TOUCH: Point = { clientX: 0, clientY: 0 };
