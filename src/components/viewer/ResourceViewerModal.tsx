import { useEffect, useLayoutEffect, useCallback, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Smartphone,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Pin,
  Star,
  Trash2,
  ZoomIn,
  ZoomOut,
  Save,
} from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import { useWorkspace } from '../../contexts/WorkspaceContext';
import { loadPdfJs } from '../../services/mediaProcessor';
import { formatFileSize, getResourceTypeLabel } from '../../services/resourceClassifier';
import type { Resource } from '../../types/models';
import { ResourceTypeIcon } from '../common/SubjectIcon';

interface PdfDocWrapper {
  numPages: number;
  getPage: (n: number) => Promise<{
    getViewport: (opts: { scale: number }) => { width: number; height: number };
    render: (ctx: {
      canvasContext: CanvasRenderingContext2D;
      viewport: { width: number; height: number };
    }) => { cancel: () => void; promise: Promise<void> };
  }>;
  destroy: () => Promise<void>;
}

interface ResourceViewerModalProps {
  resource: Resource | null;
  onClose: () => void;
  onSelectResource: (resource: Resource) => void;
}

/**
 * Individual PDF Page Canvas — renders fast base DPI, CSS-scales to zoom level,
 * and seamlessly upgrades visible pages offscreen when zoomed in.
 */
const PdfPageItem = function PdfPageItem({
  pdfDoc,
  pageNum,
  zoom,
  containerWidth,
  defaultAspectRatio,
}: {
  pdfDoc: PdfDocWrapper;
  pageNum: number;
  zoom: number;
  containerWidth: number;
  defaultAspectRatio: number;
}) {
  const itemRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isVisible, setIsVisible] = useState(pageNum <= 3);
  const [isNearViewport, setIsNearViewport] = useState(pageNum <= 2);
  const [rendered, setRendered] = useState(false);
  const [aspectRatio, setAspectRatio] = useState<number | null>(null);
  const renderedBaseWidthRef = useRef(0);
  const renderedScaleRef = useRef(0);

  const padding = containerWidth < 640 ? 16 : 48;
  const baseWidth = Math.max(200, containerWidth - padding);

  useEffect(() => {
    const el = itemRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setIsVisible(true);
      setIsNearViewport(true);
      return;
    }

    const loadObserver = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setIsVisible(true);
          loadObserver.disconnect();
        }
      },
      { rootMargin: '1500px 0px' },
    );

    const viewportObserver = new IntersectionObserver(
      (entries) => {
        setIsNearViewport(Boolean(entries[0]?.isIntersecting));
      },
      { rootMargin: '250px 0px' },
    );

    if (pageNum > 3) {
      loadObserver.observe(el);
    } else {
      setIsVisible(true);
    }
    viewportObserver.observe(el);

    return () => {
      loadObserver.disconnect();
      viewportObserver.disconnect();
    };
  }, [pageNum]);

  // Initial base render once visible (or if container baseWidth changes significantly)
  useEffect(() => {
    if (!isVisible) return;
    if (rendered && Math.abs(baseWidth - renderedBaseWidthRef.current) < 20) return;

    let active = true;
    let renderTask: { cancel: () => void; promise: Promise<void> } | null = null;

    void (async () => {
      try {
        const page = await pdfDoc.getPage(pageNum);
        if (!active) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const ratio = baseViewport.height / baseViewport.width;
        setAspectRatio(ratio);

        const fitScale = baseWidth / baseViewport.width;
        const pixelRatio = Math.min(Math.max(window.devicePixelRatio || 1, 2.0), 2.5);
        const maxDim = Math.max(baseViewport.width, baseViewport.height);
        const targetScale = Math.min(fitScale * pixelRatio, 2200 / maxDim);
        const renderViewport = page.getViewport({ scale: targetScale });

        const canvas = canvasRef.current;
        if (!canvas) return;
        canvas.width = Math.max(1, Math.round(renderViewport.width));
        canvas.height = Math.max(1, Math.round(renderViewport.height));

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        renderTask = page.render({ canvasContext: ctx, viewport: renderViewport });
        await renderTask.promise;
        if (!active) return;

        renderedBaseWidthRef.current = baseWidth;
        renderedScaleRef.current = targetScale;
        setRendered(true);
      } catch (err: unknown) {
        if (
          err &&
          typeof err === 'object' &&
          'name' in err &&
          err.name === 'RenderingCancelledException'
        ) {
          return;
        }
      }
    })();

    return () => {
      active = false;
      if (renderTask) {
        try {
          renderTask.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [isVisible, pdfDoc, pageNum, baseWidth, rendered]);

  // Seamless offscreen hi-res upgrade ONLY for pages currently near viewport when zoomed in
  useEffect(() => {
    if (!rendered || !isNearViewport || zoom <= 1.35) return;

    let active = true;
    let renderTask: { cancel: () => void; promise: Promise<void> } | null = null;
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const page = await pdfDoc.getPage(pageNum);
          if (!active) return;

          const baseViewport = page.getViewport({ scale: 1 });
          const fitScale = baseWidth / baseViewport.width;
          const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 1.5), 2.5);
          const maxDim = Math.max(baseViewport.width, baseViewport.height);
          const targetScale = Math.min(fitScale * dpr * zoom, 2200 / maxDim);

          if (targetScale <= renderedScaleRef.current * 1.18) return;

          const renderViewport = page.getViewport({ scale: targetScale });
          const offscreen = document.createElement('canvas');
          offscreen.width = Math.max(1, Math.round(renderViewport.width));
          offscreen.height = Math.max(1, Math.round(renderViewport.height));

          const offCtx = offscreen.getContext('2d');
          if (!offCtx) return;

          renderTask = page.render({ canvasContext: offCtx, viewport: renderViewport });
          await renderTask.promise;
          if (!active) return;

          const liveCanvas = canvasRef.current;
          if (!liveCanvas) return;
          liveCanvas.width = offscreen.width;
          liveCanvas.height = offscreen.height;
          const liveCtx = liveCanvas.getContext('2d');
          if (liveCtx) {
            liveCtx.drawImage(offscreen, 0, 0);
            renderedScaleRef.current = targetScale;
          }
        } catch {
          // ignore cancellations
        }
      })();
    }, 180);

    return () => {
      active = false;
      window.clearTimeout(timer);
      if (renderTask) {
        try {
          renderTask.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [rendered, isNearViewport, zoom, pdfDoc, pageNum, baseWidth]);

  const effectiveRatio = aspectRatio ?? defaultAspectRatio;
  const displayWidth = Math.round(baseWidth * zoom);
  const displayHeight = Math.round(baseWidth * effectiveRatio * zoom);

  return (
    <div ref={itemRef} className="my-2.5 flex flex-col items-center select-none">
      <div
        data-page-box={pageNum}
        className="relative overflow-hidden rounded-lg bg-white shadow-2xl"
        style={{
          width: `${displayWidth}px`,
          height: `${displayHeight}px`,
        }}
      >
        {!rendered && (
          <div className="flex h-full w-full items-center justify-center bg-gray-100 text-xs text-gray-400 animate-pulse">
            Page {pageNum}
          </div>
        )}
        <canvas
          ref={canvasRef}
          className={`block w-full h-full object-contain pointer-events-none select-none ${rendered ? 'opacity-100' : 'opacity-0'}`}
        />
      </div>
      <span className="mt-1.5 rounded-full bg-black/60 px-2.5 py-0.5 text-[10px] font-medium text-gray-300 backdrop-blur-sm pointer-events-none">
        Page {pageNum} of {pdfDoc.numPages}
      </span>
    </div>
  );
};

interface ZoomAnchor {
  el: HTMLElement;
  pageNum: number;
  normX: number;
  normY: number;
  targetClientX: number;
  targetClientY: number;
}

const MIN_PDF_ZOOM = 1.0;
const MAX_PDF_ZOOM = 3.5;

function clampPdfZoom(value: number): number {
  const clamped = Math.min(MAX_PDF_ZOOM, Math.max(MIN_PDF_ZOOM, value));
  return Math.round(clamped * 1000) / 1000;
}

/**
 * Find the page card element closest to focalClientY using binary search
 * over vertically stacked [data-page-box] elements.
 */
function findAnchorAtPoint(
  container: HTMLElement,
  focalClientX: number,
  focalClientY: number,
): ZoomAnchor | null {
  const boxes = container.querySelectorAll<HTMLElement>('[data-page-box]');
  if (boxes.length === 0) return null;

  let lo = 0;
  let hi = boxes.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (boxes[mid].getBoundingClientRect().bottom < focalClientY) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }

  let bestEl = boxes[lo];
  let bestRect = bestEl.getBoundingClientRect();
  let bestDist =
    focalClientY < bestRect.top
      ? bestRect.top - focalClientY
      : focalClientY > bestRect.bottom
        ? focalClientY - bestRect.bottom
        : 0;

  if (lo > 0 && bestDist > 0) {
    const prevEl = boxes[lo - 1];
    const prevRect = prevEl.getBoundingClientRect();
    const prevDist =
      focalClientY < prevRect.top
        ? prevRect.top - focalClientY
        : focalClientY > prevRect.bottom
          ? focalClientY - prevRect.bottom
          : 0;
    if (prevDist < bestDist) {
      bestEl = prevEl;
      bestRect = prevRect;
    }
  }

  const pageNum = Number(bestEl.dataset.pageBox || '1');
  const normX = bestRect.width > 0 ? (focalClientX - bestRect.left) / bestRect.width : 0.5;
  const normY = bestRect.height > 0 ? (focalClientY - bestRect.top) / bestRect.height : 0.5;

  return {
    el: bestEl,
    pageNum,
    normX,
    normY,
    targetClientX: focalClientX,
    targetClientY: focalClientY,
  };
}

/**
 * Native-Scroll PDF Viewer with Anchor-Exact Pinch-to-Zoom
 *
 * - Container uses native overflow:auto for 120fps compositor scrolling
 * - Stage wrapper uses w-max min-w-full so zoomed pages expand cleanly rightward (no left clip)
 * - During pinch: live transformOrigin(0,0) + translate3d + scale tracks BOTH zoom and two-finger pan
 * - On commit: useLayoutEffect clears transform, resizes pages, and aligns exact [data-page-box]
 *   normalized point back under the fingers BEFORE paint -> 0-pixel jump on any page
 */
function PdfContinuousViewer({
  pdfDoc,
  chromeVisible,
  onToggleChrome,
  onHideChrome,
  onControlsInteract,
}: {
  pdfDoc: PdfDocWrapper;
  chromeVisible: boolean;
  onToggleChrome: () => void;
  onHideChrome: () => void;
  onControlsInteract: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const zoomPillRef = useRef<HTMLSpanElement>(null);

  const [containerWidth, setContainerWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 600,
  );
  const [defaultAspectRatio, setDefaultAspectRatio] = useState<number>(1.414);
  const [zoomState, setZoomState] = useState<{ zoom: number; tick: number }>({
    zoom: 1.0,
    tick: 0,
  });

  const zoomRef = useRef(1.0);
  zoomRef.current = zoomState.zoom;

  const pendingAnchorRef = useRef<ZoomAnchor | null>(null);

  const pinchRef = useRef({
    active: false,
    startDist: 0,
    startZoom: 1,
    originX: 0,
    originY: 0,
    lastFocalClientX: 0,
    lastFocalClientY: 0,
    currentVisualZoom: 1,
  });

  const singleTouchRef = useRef({
    startX: 0,
    startY: 0,
    startTime: 0,
    wasMultiTouch: false,
  });

  const lastTapRef = useRef({
    time: 0,
    x: 0,
    y: 0,
  });

  const windowListenersAttachedRef = useRef(false);
  const singleTapTimerRef = useRef<number | null>(null);
  const lastTouchTimeRef = useRef(0);
  const ignoreScrollUntilRef = useRef(0);
  const chromeVisibleRef = useRef(chromeVisible);
  chromeVisibleRef.current = chromeVisible;

  const callbacksRef = useRef({ onToggleChrome, onHideChrome, onControlsInteract });
  callbacksRef.current = { onToggleChrome, onHideChrome, onControlsInteract };

  // Pre-read page 1 aspect ratio immediately so slides/landscape/letter PDFs size accurately upfront
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const page1 = await pdfDoc.getPage(1);
        if (!active) return;
        const vp = page1.getViewport({ scale: 1 });
        if (vp.width > 0 && vp.height > 0) {
          setDefaultAspectRatio(vp.height / vp.width);
        }
      } catch {
        // keep 1.414 fallback
      }
    })();
    return () => {
      active = false;
    };
  }, [pdfDoc]);

  // Measure container width on mount & window resize
  useEffect(() => {
    const updateWidth = () => {
      if (containerRef.current) {
        setContainerWidth(containerRef.current.clientWidth);
      }
    };
    updateWidth();
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, []);

  // Synchronously reconcile transform & apply pixel-exact scroll anchor BEFORE browser paint
  useLayoutEffect(() => {
    const container = containerRef.current;
    const stage = stageRef.current;
    const content = contentRef.current;

    if (content) {
      content.style.transform = '';
      content.style.transformOrigin = '';
      content.style.willChange = '';
    }
    if (stage) {
      stage.style.minWidth = '';
      stage.style.minHeight = '';
    }

    const anchor = pendingAnchorRef.current;
    if (anchor && container) {
      pendingAnchorRef.current = null;
      const pageEl = anchor.el.isConnected
        ? anchor.el
        : container.querySelector<HTMLElement>(`[data-page-box="${anchor.pageNum}"]`);
      if (pageEl) {
        const newRect = pageEl.getBoundingClientRect();
        const currentPointX = newRect.left + anchor.normX * newRect.width;
        const currentPointY = newRect.top + anchor.normY * newRect.height;

        const deltaX = currentPointX - anchor.targetClientX;
        const deltaY = currentPointY - anchor.targetClientY;

        ignoreScrollUntilRef.current = performance.now() + 140;
        container.scrollLeft += deltaX;
        container.scrollTop += deltaY;
      }
    }
  }, [zoomState]);

  // Sync zoom percentage pill
  useEffect(() => {
    if (zoomPillRef.current) {
      zoomPillRef.current.textContent = `${Math.round(zoomState.zoom * 100)}%`;
    }
  }, [zoomState]);

  // Commit zoom while pinning exact focal PDF page coordinate under (focalClientX, focalClientY)
  const commitZoom = useCallback(
    (rawTargetZoom: number, focalClientX: number, focalClientY: number) => {
      const container = containerRef.current;
      if (!container) return;

      const clampedZoom = clampPdfZoom(rawTargetZoom);
      pendingAnchorRef.current = findAnchorAtPoint(container, focalClientX, focalClientY);
      setZoomState((prev) => ({ zoom: clampedZoom, tick: prev.tick + 1 }));
    },
    [],
  );

  const handleWindowTouchMove = useCallback((e: TouchEvent) => {
    if (!pinchRef.current.active || e.touches.length < 2) return;
    if (e.cancelable) e.preventDefault();

    const container = containerRef.current;
    const content = contentRef.current;
    if (!container || !content) return;

    const t1 = e.touches[0];
    const t2 = e.touches[1];
    const currentDist = Math.max(12, Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY));
    const curClientX = (t1.clientX + t2.clientX) / 2;
    const curClientY = (t1.clientY + t2.clientY) / 2;

    pinchRef.current.lastFocalClientX = curClientX;
    pinchRef.current.lastFocalClientY = curClientY;

    const factor = currentDist / pinchRef.current.startDist;
    const rawScale = pinchRef.current.startZoom * factor;

    // Gentle rubber-band resistance only past [MIN_PDF_ZOOM, MAX_PDF_ZOOM]
    let visualZoom = rawScale;
    if (rawScale < MIN_PDF_ZOOM) {
      visualZoom = Math.max(0.75, MIN_PDF_ZOOM - (MIN_PDF_ZOOM - rawScale) * 0.28);
    } else if (rawScale > MAX_PDF_ZOOM) {
      visualZoom = Math.min(MAX_PDF_ZOOM + 0.5, MAX_PDF_ZOOM + (rawScale - MAX_PDF_ZOOM) * 0.25);
    }
    pinchRef.current.currentVisualZoom = rawScale;

    const cssScale = visualZoom / pinchRef.current.startZoom;
    const rect = container.getBoundingClientRect();
    const curRelX = curClientX - rect.left;
    const curRelY = curClientY - rect.top;

    // Keep start content coordinate (originX, originY) locked to live finger midpoint (curRelX, curRelY)
    const tx = curRelX + container.scrollLeft - pinchRef.current.originX * cssScale;
    const ty = curRelY + container.scrollTop - pinchRef.current.originY * cssScale;

    content.style.transformOrigin = '0 0';
    content.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${cssScale})`;

    if (zoomPillRef.current) {
      zoomPillRef.current.textContent = `${Math.round(visualZoom * 100)}%`;
    }
  }, []);

  const detachWindowPinchListeners = useCallback(
    (onTouchEnd: (e: TouchEvent) => void) => {
      if (windowListenersAttachedRef.current) {
        window.removeEventListener('touchmove', handleWindowTouchMove);
        window.removeEventListener('touchend', onTouchEnd);
        window.removeEventListener('touchcancel', onTouchEnd);
        windowListenersAttachedRef.current = false;
      }
    },
    [handleWindowTouchMove],
  );

  // Attach stable touch + wheel + mouse drag listeners once per pdfDoc
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleWindowTouchEnd = (e: TouchEvent) => {
      if (!pinchRef.current.active) return;

      if (e.touches.length < 2) {
        pinchRef.current.active = false;
        detachWindowPinchListeners(handleWindowTouchEnd);

        commitZoom(
          pinchRef.current.currentVisualZoom,
          pinchRef.current.lastFocalClientX,
          pinchRef.current.lastFocalClientY,
        );
      }
    };

    const clearSingleTapTimer = () => {
      if (singleTapTimerRef.current !== null) {
        window.clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
    };

    const handleTouchStart = (e: TouchEvent) => {
      lastTouchTimeRef.current = Date.now();
      if (e.touches.length >= 2) {
        clearSingleTapTimer();
        singleTouchRef.current.wasMultiTouch = true;
        lastTapRef.current.time = 0;
        if (chromeVisibleRef.current) {
          callbacksRef.current.onHideChrome();
        }

        if (pinchRef.current.active) return;
        if (e.cancelable) e.preventDefault();

        const t1 = e.touches[0];
        const t2 = e.touches[1];
        const dist = Math.max(12, Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY));
        const focalClientX = (t1.clientX + t2.clientX) / 2;
        const focalClientY = (t1.clientY + t2.clientY) / 2;
        const rect = container.getBoundingClientRect();

        const stage = stageRef.current;
        const content = contentRef.current;
        if (stage) {
          stage.style.minWidth = `${Math.max(container.clientWidth, stage.offsetWidth)}px`;
          stage.style.minHeight = `${Math.max(container.clientHeight, stage.offsetHeight)}px`;
        }
        if (content) {
          content.style.willChange = 'transform';
        }

        const startZoom = zoomRef.current;
        pinchRef.current = {
          active: true,
          startDist: dist,
          startZoom,
          originX: container.scrollLeft + (focalClientX - rect.left),
          originY: container.scrollTop + (focalClientY - rect.top),
          lastFocalClientX: focalClientX,
          lastFocalClientY: focalClientY,
          currentVisualZoom: startZoom,
        };

        if (!windowListenersAttachedRef.current) {
          window.addEventListener('touchmove', handleWindowTouchMove, { passive: false });
          window.addEventListener('touchend', handleWindowTouchEnd);
          window.addEventListener('touchcancel', handleWindowTouchEnd);
          windowListenersAttachedRef.current = true;
        }
      } else if (e.touches.length === 1 && !pinchRef.current.active) {
        const t = e.touches[0];
        singleTouchRef.current = {
          startX: t.clientX,
          startY: t.clientY,
          startTime: Date.now(),
          wasMultiTouch: false,
        };
      }
    };

    let lastKnownScrollTop = container.scrollTop;
    let lastKnownScrollLeft = container.scrollLeft;

    const handleScroll = () => {
      const currentTop = container.scrollTop;
      const currentLeft = container.scrollLeft;
      const deltaMax = Math.max(
        Math.abs(currentTop - lastKnownScrollTop),
        Math.abs(currentLeft - lastKnownScrollLeft),
      );
      lastKnownScrollTop = currentTop;
      lastKnownScrollLeft = currentLeft;

      if (performance.now() < ignoreScrollUntilRef.current) return;
      if (deltaMax > 12 && chromeVisibleRef.current) {
        clearSingleTapTimer();
        callbacksRef.current.onHideChrome();
      }
    };

    const handleContainerTouchEnd = (e: TouchEvent) => {
      lastTouchTimeRef.current = Date.now();
      if (pinchRef.current.active || singleTouchRef.current.wasMultiTouch || e.touches.length > 0) {
        return;
      }

      const t = e.changedTouches[0];
      if (!t) return;

      const now = Date.now();
      const duration = now - singleTouchRef.current.startTime;
      const moveDist = Math.hypot(
        t.clientX - singleTouchRef.current.startX,
        t.clientY - singleTouchRef.current.startY,
      );

      if (duration < 240 && moveDist < 14) {
        const dt = now - lastTapRef.current.time;
        const tapDist = Math.hypot(
          t.clientX - lastTapRef.current.x,
          t.clientY - lastTapRef.current.y,
        );

        if (dt < 260 && tapDist < 36) {
          clearSingleTapTimer();
          lastTapRef.current.time = 0;
          const nextZoom = zoomRef.current > 1.25 ? 1.0 : 2.2;
          commitZoom(nextZoom, t.clientX, t.clientY);
          return;
        }

        lastTapRef.current = { time: now, x: t.clientX, y: t.clientY };
        clearSingleTapTimer();
        singleTapTimerRef.current = window.setTimeout(() => {
          singleTapTimerRef.current = null;
          callbacksRef.current.onToggleChrome();
        }, 250);
      } else {
        lastTapRef.current.time = 0;
      }
    };

    const handleWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const sensitivity = Math.abs(e.deltaY) >= 50 ? 0.0022 : 0.007;
        const nextZoom = zoomRef.current * Math.exp(-e.deltaY * sensitivity);
        commitZoom(nextZoom, e.clientX, e.clientY);
      }
    };

    // Desktop mouse click-to-toggle + drag-to-pan + double-click zoom
    let mouseDownActive = false;
    let dragging = false;
    let dragStartX = 0;
    let dragStartY = 0;
    let dragStartTime = 0;
    let dragScrollLeft = 0;
    let dragScrollTop = 0;
    let lastMouseClickTime = 0;
    let lastMouseClickX = 0;
    let lastMouseClickY = 0;

    const handleMouseDown = (e: MouseEvent) => {
      if (e.button !== 0 || Date.now() - lastTouchTimeRef.current < 700) return;
      mouseDownActive = true;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      dragStartTime = Date.now();
      dragScrollLeft = container.scrollLeft;
      dragScrollTop = container.scrollTop;
      dragging = zoomRef.current > 1.02;
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (!dragging) return;
      container.scrollLeft = dragScrollLeft - (e.clientX - dragStartX);
      container.scrollTop = dragScrollTop - (e.clientY - dragStartY);
    };

    const handleMouseUp = (e: MouseEvent) => {
      const wasDown = mouseDownActive;
      mouseDownActive = false;
      dragging = false;
      if (!wasDown || e.button !== 0 || Date.now() - lastTouchTimeRef.current < 700) return;

      const moveDist = Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY);
      const duration = Date.now() - dragStartTime;
      if (moveDist < 6 && duration < 300) {
        const now = Date.now();
        const dt = now - lastMouseClickTime;
        const dist = Math.hypot(e.clientX - lastMouseClickX, e.clientY - lastMouseClickY);
        if (dt < 260 && dist < 16) {
          clearSingleTapTimer();
          lastMouseClickTime = 0;
          const nextZoom = zoomRef.current > 1.25 ? 1.0 : 2.2;
          commitZoom(nextZoom, e.clientX, e.clientY);
          return;
        }
        lastMouseClickTime = now;
        lastMouseClickX = e.clientX;
        lastMouseClickY = e.clientY;
        clearSingleTapTimer();
        singleTapTimerRef.current = window.setTimeout(() => {
          singleTapTimerRef.current = null;
          callbacksRef.current.onToggleChrome();
        }, 230);
      }
    };

    container.addEventListener('touchstart', handleTouchStart, { passive: false });
    container.addEventListener('touchend', handleContainerTouchEnd, { passive: true });
    container.addEventListener('scroll', handleScroll, { passive: true });
    container.addEventListener('wheel', handleWheel, { passive: false });
    container.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);

    return () => {
      clearSingleTapTimer();
      container.removeEventListener('touchstart', handleTouchStart);
      container.removeEventListener('touchend', handleContainerTouchEnd);
      container.removeEventListener('scroll', handleScroll);
      container.removeEventListener('wheel', handleWheel);
      container.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      detachWindowPinchListeners(handleWindowTouchEnd);
    };
  }, [pdfDoc, commitZoom, handleWindowTouchMove, detachWindowPinchListeners]);

  const handleZoomIn = () => {
    onControlsInteract();
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    commitZoom(zoomRef.current + 0.35, rect.left + rect.width / 2, rect.top + rect.height / 2);
  };

  const handleZoomOut = () => {
    onControlsInteract();
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    commitZoom(zoomRef.current - 0.35, rect.left + rect.width / 2, rect.top + rect.height / 2);
  };

  const handleResetZoom = () => {
    onControlsInteract();
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    commitZoom(1.0, rect.left + rect.width / 2, rect.top + rect.height / 2);
  };

  const pageNumbers = useMemo(
    () => Array.from({ length: pdfDoc.numPages }, (_, i) => i + 1),
    [pdfDoc.numPages],
  );

  return (
    <div className="relative flex flex-col h-full w-full overflow-hidden bg-[#0a0e1a]">
      {/* Native-scroll container — 120fps compositor-thread scrolling */}
      <div
        ref={containerRef}
        className={`flex-1 w-full h-full select-none ${zoomState.zoom > 1.02 ? 'cursor-grab active:cursor-grabbing' : ''}`}
        style={{
          overflowX: 'auto',
          overflowY: 'auto',
          scrollBehavior: 'auto',
          WebkitOverflowScrolling: 'touch',
          touchAction: 'pan-x pan-y',
          overscrollBehavior: 'contain',
        }}
      >
        <div ref={stageRef} className="min-w-full w-max">
          <div
            ref={contentRef}
            className="flex flex-col items-center py-4 px-2 min-w-full w-max"
          >
            {pageNumbers.map((pageNum) => (
              <PdfPageItem
                key={pageNum}
                pdfDoc={pdfDoc}
                pageNum={pageNum}
                zoom={zoomState.zoom}
                containerWidth={containerWidth}
                defaultAspectRatio={defaultAspectRatio}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Floating Bottom Zoom Pill — auto-hides & toggles cleanly with header */}
      <div
        onPointerDown={onControlsInteract}
        className={`absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 rounded-full border border-white/20 bg-black/85 px-3 py-1.5 shadow-2xl backdrop-blur-md text-xs text-white z-20 transition-all duration-300 ease-out ${
          chromeVisible
            ? 'translate-y-0 opacity-100 pointer-events-auto'
            : 'translate-y-6 opacity-0 pointer-events-none'
        }`}
      >
        <button
          type="button"
          onClick={handleZoomOut}
          aria-label="Zoom out"
          className="rounded-full p-1 hover:bg-white/20 text-gray-300 hover:text-white"
        >
          <ZoomOut className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={handleResetZoom}
          className="px-2 font-mono text-[11px] font-semibold text-sky-300 hover:text-white"
        >
          <span ref={zoomPillRef}>100%</span>
        </button>
        <button
          type="button"
          onClick={handleZoomIn}
          aria-label="Zoom in"
          className="rounded-full p-1 hover:bg-white/20 text-gray-300 hover:text-white"
        >
          <ZoomIn className="h-4 w-4" />
        </button>
        <div className="h-3.5 w-[1px] bg-white/20 mx-0.5" />
        <span className="text-[11px] text-gray-300 font-medium whitespace-nowrap pr-1">
          {pdfDoc.numPages} {pdfDoc.numPages === 1 ? 'page' : 'pages'}
        </span>
      </div>
    </div>
  );
}
function ImagePinchViewer({
  src,
  alt,
  chromeVisible,
  onToggleChrome,
  onControlsInteract,
}: {
  src: string;
  alt: string;
  chromeVisible: boolean;
  onToggleChrome: () => void;
  onControlsInteract: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const zoomPillRef = useRef<HTMLSpanElement>(null);

  const transformRef = useRef({ x: 0, y: 0, scale: 1.0 });
  const chromeCallbacksRef = useRef({ onToggleChrome, onControlsInteract });
  chromeCallbacksRef.current = { onToggleChrome, onControlsInteract };

  const applyTransform = (smooth = false) => {
    if (!imgRef.current) return;
    imgRef.current.style.transition = smooth
      ? 'transform 0.22s cubic-bezier(0.16, 1, 0.3, 1)'
      : 'none';
    const { x, y, scale } = transformRef.current;
    imgRef.current.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${scale})`;
    if (zoomPillRef.current) {
      zoomPillRef.current.textContent = `${Math.round(scale * 100)}%`;
    }
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let isPinching = false;
    let wasMultiTouch = false;
    let startDist = 0;
    let startScale = 1;
    let startX = 0;
    let startY = 0;
    let startFocalX = 0;
    let startFocalY = 0;
    let lastTouchX = 0;
    let lastTouchY = 0;
    let touchStartX = 0;
    let touchStartY = 0;
    let touchStartTime = 0;
    let lastTapTime = 0;
    let lastTapX = 0;
    let lastTapY = 0;
    let lastTouchEndAt = 0;
    let singleTapTimer: number | null = null;

    const clearTapTimer = () => {
      if (singleTapTimer !== null) {
        window.clearTimeout(singleTapTimer);
        singleTapTimer = null;
      }
    };

    const clamp = (val: number, min: number, max: number) => Math.min(max, Math.max(min, val));

    const getBounds = (s: number) => {
      const containerW = container.clientWidth;
      const containerH = container.clientHeight;
      const maxPanX = Math.max(0, (containerW * (s - 1)) / 2);
      const maxPanY = Math.max(0, (containerH * (s - 1)) / 2);
      return {
        minX: -maxPanX,
        maxX: maxPanX,
        minY: -maxPanY,
        maxY: maxPanY,
      };
    };

    const triggerDoubleTapZoom = (clientX: number, clientY: number) => {
      const rect = container.getBoundingClientRect();
      if (transformRef.current.scale > 1.2) {
        transformRef.current = { scale: 1.0, x: 0, y: 0 };
        applyTransform(true);
      } else {
        const tapX = clientX - rect.left - rect.width / 2;
        const tapY = clientY - rect.top - rect.height / 2;
        const newScale = 2.5;
        const bounds = getBounds(newScale);
        transformRef.current = {
          scale: newScale,
          x: clamp(-tapX * (newScale - 1), bounds.minX, bounds.maxX),
          y: clamp(-tapY * (newScale - 1), bounds.minY, bounds.maxY),
        };
        applyTransform(true);
      }
    };

    const handleTouchStart = (e: TouchEvent) => {
      const rect = container.getBoundingClientRect();

      if (e.touches.length >= 2) {
        clearTapTimer();
        isPinching = true;
        wasMultiTouch = true;
        const t1 = e.touches[0];
        const t2 = e.touches[1];
        startDist = Math.max(12, Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY));
        startScale = transformRef.current.scale;
        startX = transformRef.current.x;
        startY = transformRef.current.y;
        startFocalX = (t1.clientX + t2.clientX) / 2 - rect.left - rect.width / 2;
        startFocalY = (t1.clientY + t2.clientY) / 2 - rect.top - rect.height / 2;
      } else if (e.touches.length === 1) {
        isPinching = false;
        wasMultiTouch = false;
        const t = e.touches[0];
        lastTouchX = t.clientX;
        lastTouchY = t.clientY;
        touchStartX = t.clientX;
        touchStartY = t.clientY;
        touchStartTime = Date.now();
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault();
      const rect = container.getBoundingClientRect();

      if (e.touches.length === 2 && isPinching && startDist > 0) {
        const t1 = e.touches[0];
        const t2 = e.touches[1];
        const currentDist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
        const currentFocalX = (t1.clientX + t2.clientX) / 2 - rect.left - rect.width / 2;
        const currentFocalY = (t1.clientY + t2.clientY) / 2 - rect.top - rect.height / 2;

        const factor = currentDist / startDist;
        const newScale = clamp(startScale * factor, 0.85, 4.5);

        const newX = currentFocalX - (startFocalX - startX) * (newScale / startScale);
        const newY = currentFocalY - (startFocalY - startY) * (newScale / startScale);

        transformRef.current = { scale: newScale, x: newX, y: newY };
        applyTransform(false);
      } else if (e.touches.length === 1 && !isPinching) {
        const t = e.touches[0];
        const dx = t.clientX - lastTouchX;
        const dy = t.clientY - lastTouchY;
        lastTouchX = t.clientX;
        lastTouchY = t.clientY;

        if (transformRef.current.scale > 1.02) {
          const bounds = getBounds(transformRef.current.scale);
          transformRef.current.x = clamp(transformRef.current.x + dx, bounds.minX - 40, bounds.maxX + 40);
          transformRef.current.y = clamp(transformRef.current.y + dy, bounds.minY - 40, bounds.maxY + 40);
          applyTransform(false);
        }
      }
    };

    const handleTouchEnd = (e: TouchEvent) => {
      lastTouchEndAt = Date.now();

      if (e.touches.length < 2 && isPinching) {
        isPinching = false;
        startDist = 0;
      }

      if (e.touches.length === 0) {
        let { scale, x, y } = transformRef.current;
        if (scale < 1.05) {
          scale = 1.0;
          x = 0;
          y = 0;
        } else {
          const bounds = getBounds(scale);
          x = clamp(x, bounds.minX, bounds.maxX);
          y = clamp(y, bounds.minY, bounds.maxY);
        }
        transformRef.current = { scale, x, y };
        applyTransform(true);

        if (!wasMultiTouch) {
          const t = e.changedTouches[0];
          if (t) {
            const now = Date.now();
            const duration = now - touchStartTime;
            const moveDist = Math.hypot(t.clientX - touchStartX, t.clientY - touchStartY);
            if (duration < 240 && moveDist < 14) {
              const dt = now - lastTapTime;
              const tapDist = Math.hypot(t.clientX - lastTapX, t.clientY - lastTapY);
              if (dt < 260 && tapDist < 36) {
                clearTapTimer();
                lastTapTime = 0;
                triggerDoubleTapZoom(t.clientX, t.clientY);
                return;
              }
              lastTapTime = now;
              lastTapX = t.clientX;
              lastTapY = t.clientY;
              clearTapTimer();
              singleTapTimer = window.setTimeout(() => {
                singleTapTimer = null;
                chromeCallbacksRef.current.onToggleChrome();
              }, 250);
            } else {
              lastTapTime = 0;
            }
          }
        }
      }
    };

    let mouseDownAt = 0;
    let mouseStartX = 0;
    let mouseStartY = 0;
    let lastMouseClickAt = 0;
    let lastMouseX = 0;
    let lastMouseY = 0;

    const handleMouseDown = (e: MouseEvent) => {
      if (e.button !== 0 || Date.now() - lastTouchEndAt < 700) return;
      mouseDownAt = Date.now();
      mouseStartX = e.clientX;
      mouseStartY = e.clientY;
    };

    const handleMouseUp = (e: MouseEvent) => {
      if (e.button !== 0 || mouseDownAt === 0 || Date.now() - lastTouchEndAt < 700) return;
      const moveDist = Math.hypot(e.clientX - mouseStartX, e.clientY - mouseStartY);
      const duration = Date.now() - mouseDownAt;
      mouseDownAt = 0;
      if (moveDist < 6 && duration < 300) {
        const now = Date.now();
        if (now - lastMouseClickAt < 260 && Math.hypot(e.clientX - lastMouseX, e.clientY - lastMouseY) < 16) {
          clearTapTimer();
          lastMouseClickAt = 0;
          triggerDoubleTapZoom(e.clientX, e.clientY);
          return;
        }
        lastMouseClickAt = now;
        lastMouseX = e.clientX;
        lastMouseY = e.clientY;
        clearTapTimer();
        singleTapTimer = window.setTimeout(() => {
          singleTapTimer = null;
          chromeCallbacksRef.current.onToggleChrome();
        }, 230);
      }
    };

    container.addEventListener('touchstart', handleTouchStart, { passive: false });
    container.addEventListener('touchmove', handleTouchMove, { passive: false });
    container.addEventListener('touchend', handleTouchEnd);
    container.addEventListener('touchcancel', handleTouchEnd);
    container.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('mouseup', handleMouseUp);

    return () => {
      clearTapTimer();
      container.removeEventListener('touchstart', handleTouchStart);
      container.removeEventListener('touchmove', handleTouchMove);
      container.removeEventListener('touchend', handleTouchEnd);
      container.removeEventListener('touchcancel', handleTouchEnd);
      container.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, []);

  const handleZoomIn = () => {
    onControlsInteract();
    const nextScale = Math.min(4.0, Number((transformRef.current.scale + 0.4).toFixed(2)));
    transformRef.current.scale = nextScale;
    applyTransform(true);
  };

  const handleZoomOut = () => {
    onControlsInteract();
    const nextScale = Math.max(1.0, Number((transformRef.current.scale - 0.4).toFixed(2)));
    transformRef.current.scale = nextScale;
    if (nextScale === 1.0) {
      transformRef.current.x = 0;
      transformRef.current.y = 0;
    }
    applyTransform(true);
  };

  const handleResetZoom = () => {
    onControlsInteract();
    transformRef.current = { scale: 1.0, x: 0, y: 0 };
    applyTransform(true);
  };

  return (
    <div className="relative flex flex-col h-full w-full overflow-hidden bg-black/60 rounded-2xl select-none touch-none">
      <div
        ref={containerRef}
        className="flex-1 w-full h-full flex items-center justify-center overflow-hidden p-2 cursor-grab active:cursor-grabbing"
      >
        <img
          ref={imgRef}
          src={src}
          alt={alt}
          style={{
            transform: 'translate3d(0px, 0px, 0px) scale(1)',
            transformOrigin: 'center center',
          }}
          className="max-h-full max-w-full rounded-lg object-contain pointer-events-none select-none will-change-transform"
          draggable={false}
        />
      </div>

      {/* Floating Bottom Pill — auto-hides & toggles cleanly with header */}
      <div
        onPointerDown={onControlsInteract}
        className={`absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-2 rounded-full border border-white/20 bg-black/80 px-3.5 py-1.5 shadow-2xl backdrop-blur-md text-xs text-white z-20 transition-all duration-300 ease-out ${
          chromeVisible
            ? 'translate-y-0 opacity-100 pointer-events-auto'
            : 'translate-y-6 opacity-0 pointer-events-none'
        }`}
      >
        <button
          type="button"
          onClick={handleZoomOut}
          aria-label="Zoom out"
          className="rounded-full p-1 hover:bg-white/20 text-gray-300 hover:text-white"
        >
          <ZoomOut className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={handleResetZoom}
          className="px-1.5 font-mono text-[11px] font-semibold text-sky-300 hover:text-white"
        >
          <span ref={zoomPillRef}>100%</span>
        </button>
        <button
          type="button"
          onClick={handleZoomIn}
          aria-label="Zoom in"
          className="rounded-full p-1 hover:bg-white/20 text-gray-300 hover:text-white"
        >
          <ZoomIn className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

export function ResourceViewerModal({
  resource,
  onClose,
  onSelectResource,
}: ResourceViewerModalProps) {
  const {
    resources,
    subjects,
    getResourceBlob,
    toggleFavorite,
    togglePin,
    markResourceViewed,
    updateResource,
    deleteResources,
  } = useWorkspace();
  const { showToast } = useToast();

  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [blobError, setBlobError] = useState<string | null>(null);
  const [loadingBlob, setLoadingBlob] = useState(false);
  const [pdfDoc, setPdfDoc] = useState<PdfDocWrapper | null>(null);

  // Editable Note state
  const [noteDraft, setNoteDraft] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Immersive auto-hide state for top header & bottom zoom bar (PDF / Image viewer)
  const [chromeVisible, setChromeVisible] = useState(true);
  const modalChromeVisibleRef = useRef(true);
  modalChromeVisibleRef.current = chromeVisible;
  const chromeHideTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const liveResource = useMemo(
    () => (resource ? resources.find((r) => r.id === resource.id) ?? resource : null),
    [resource, resources],
  );

  const siblingImages = useMemo(() => {
    if (!liveResource || liveResource.resourceType !== 'image') return [];
    return resources.filter(
      (r) => r.resourceType === 'image' && r.subjectId === liveResource.subjectId,
    );
  }, [liveResource, resources]);

  useEffect(() => {
    if (!liveResource) return;
    setNoteDraft(liveResource.noteContent ?? '');
    setConfirmDelete(false);
    setChromeVisible(true);
    void markResourceViewed(liveResource.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveResource?.id]);

  const isImmersiveMedia = Boolean(
    liveResource &&
      !loadingBlob &&
      !blobError &&
      ((liveResource.resourceType === 'pdf' && pdfDoc) ||
        (liveResource.resourceType === 'image' && blobUrl)),
  );

  const clearChromeTimer = useCallback(() => {
    if (chromeHideTimerRef.current !== null) {
      window.clearTimeout(chromeHideTimerRef.current);
      chromeHideTimerRef.current = null;
    }
  }, []);

  const scheduleHideChrome = useCallback(
    (delayMs: number) => {
      clearChromeTimer();
      chromeHideTimerRef.current = window.setTimeout(() => {
        chromeHideTimerRef.current = null;
        setChromeVisible(false);
      }, delayMs);
    },
    [clearChromeTimer],
  );

  // Auto-hide header & zoom bar shortly after opening file (paused during delete confirmation)
  useEffect(() => {
    clearChromeTimer();
    if (!isImmersiveMedia) {
      setChromeVisible(true);
      return;
    }
    if (confirmDelete) {
      setChromeVisible(true);
      return;
    }
    scheduleHideChrome(1400);
    return clearChromeTimer;
  }, [isImmersiveMedia, confirmDelete, liveResource?.id, scheduleHideChrome, clearChromeTimer]);

  const handleToggleChrome = useCallback(() => {
    const next = !modalChromeVisibleRef.current;
    setChromeVisible(next);
    if (next && !confirmDelete) {
      scheduleHideChrome(3000);
    } else {
      clearChromeTimer();
    }
  }, [confirmDelete, scheduleHideChrome, clearChromeTimer]);

  const handleHideChrome = useCallback(() => {
    if (confirmDelete) return;
    clearChromeTimer();
    setChromeVisible(false);
  }, [confirmDelete, clearChromeTimer]);

  const handleControlsInteract = useCallback(() => {
    if (isImmersiveMedia && !confirmDelete) {
      setChromeVisible(true);
      scheduleHideChrome(3000);
    }
  }, [isImmersiveMedia, confirmDelete, scheduleHideChrome]);

  // Load binary blob when viewing files
  useEffect(() => {
    if (!liveResource) return;
    if (
      liveResource.resourceType === 'youtube' ||
      liveResource.resourceType === 'chatgpt' ||
      liveResource.resourceType === 'gemini' ||
      liveResource.resourceType === 'link' ||
      (liveResource.resourceType === 'note' && !liveResource.originalFilename)
    ) {
      setBlobUrl(null);
      setBlobError(null);
      return;
    }

    let cancelled = false;
    let objectUrl: string | null = null;
    let activeLoadingTask: { destroy: () => Promise<void> } | null = null;
    setLoadingBlob(true);
    setBlobError(null);

    void (async () => {
      try {
        const blob = await getResourceBlob(liveResource);
        if (cancelled) return;
        if (!blob) {
          setBlobError(
            navigator.onLine
              ? 'File not found in storage.'
              : 'This file is not cached offline on this device.',
          );
          return;
        }
        objectUrl = URL.createObjectURL(blob);
        setBlobUrl(objectUrl);

        if (liveResource.resourceType === 'pdf') {
          const pdfjs = await loadPdfJs();
          const buffer = await blob.arrayBuffer();
          const loadingTask = pdfjs.getDocument({ data: buffer });
          activeLoadingTask = loadingTask;
          const doc = await loadingTask.promise;
          if (cancelled) {
            await loadingTask.destroy();
            return;
          }
          setPdfDoc(doc as unknown as PdfDocWrapper);
        }
      } catch (err) {
        if (!cancelled) {
          setBlobError(err instanceof Error ? err.message : 'Unable to load file preview.');
        }
      } finally {
        if (!cancelled) setLoadingBlob(false);
      }
    })();

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      if (activeLoadingTask) void activeLoadingTask.destroy();
      setPdfDoc(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveResource?.id]);

  if (!liveResource) return null;

  const subjectName = liveResource.subjectId
    ? subjects.find((s) => s.id === liveResource.subjectId)?.name ?? 'Subject'
    : 'Universal Inbox';

  const isExternalLink =
    liveResource.resourceType === 'youtube' ||
    liveResource.resourceType === 'chatgpt' ||
    liveResource.resourceType === 'gemini' ||
    liveResource.resourceType === 'link';

  const handleDownload = async () => {
    const blob = await getResourceBlob(liveResource);
    if (!blob) {
      showToast({ kind: 'error', title: 'File unavailable for download' });
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = liveResource.originalFilename || `${liveResource.title}.pdf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast({ kind: 'success', title: 'Download started' });
  };

  const handleOpenInPhoneApps = async () => {
    if (!liveResource) return;
    const blob = await getResourceBlob(liveResource);
    if (!blob) {
      showToast({ kind: 'error', title: 'File not available' });
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = liveResource.originalFilename || `${liveResource.title}.pdf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 15000);
    showToast({
      kind: 'info',
      title: 'Opening in Phone Apps',
      description: 'Tap "Open" on the download notification to view in Drive PDF Viewer or Files',
    });
  };

  const handleOpenExternal = () => {
    if (blobUrl) {
      window.open(blobUrl, '_blank');
    }
  };

  const handleSaveNote = async () => {
    await updateResource(liveResource.id, {
      noteContent: noteDraft,
    });
    showToast({ kind: 'success', title: 'Saved note changes' });
  };

  const handleDelete = async () => {
    await deleteResources([liveResource.id]);
    showToast({ kind: 'info', title: 'Resource deleted' });
    onClose();
  };

  const currentImgIdx = siblingImages.findIndex((i) => i.id === liveResource.id);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#070b16] sm:bg-black/80 sm:backdrop-blur-md sm:items-center sm:justify-center sm:p-4">
      <div className="sv-modal-panel sv-backdrop relative flex flex-col h-full w-full sm:max-h-[94vh] sm:max-w-4xl sm:rounded-3xl overflow-hidden shadow-2xl">
        {/* Clean, Non-wrapping Top Bar — auto-hides over PDF/Image viewer for edge-to-edge reading */}
        <div
          onPointerDown={handleControlsInteract}
          className={`flex items-center justify-between gap-2 border-b border-[var(--sv-border-glass)] bg-[#070b16]/85 px-3 py-2.5 sm:px-5 sm:py-3 text-xs shrink-0 backdrop-blur-md transition-all duration-300 ease-out ${
            isImmersiveMedia
              ? `absolute top-0 left-0 right-0 z-30 ${
                  chromeVisible
                    ? 'translate-y-0 opacity-100 pointer-events-auto'
                    : '-translate-y-full opacity-0 pointer-events-none'
                }`
              : ''
          }`}
        >
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={onClose}
              aria-label="Back"
              className="rounded-xl border border-[var(--sv-border-glass)] bg-white/5 p-2 text-white hover:bg-white/15"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <h2 className="truncate text-xs sm:text-sm font-bold text-white">
                {liveResource.title}
              </h2>
              <p className="truncate text-[10px] sm:text-xs text-[var(--sv-text-muted)]">
                {getResourceTypeLabel(liveResource.resourceType)} • {subjectName}
                {liveResource.fileSize ? ` • ${formatFileSize(liveResource.fileSize)}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
                        {/* Open with Phone Apps (Drive / Files) */}
            {blobUrl && (
              <button
                type="button"
                onClick={() => void handleOpenInPhoneApps()}
                title="Open in Google Drive / Phone Apps"
                className="flex items-center gap-1 rounded-xl bg-purple-500/20 px-2.5 py-1.5 font-medium text-purple-200 hover:bg-purple-500/30"
              >
                <Smartphone className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Drive / App</span>
              </button>
            )}

            {/* Open in Browser / Drive PDF Viewer */}
            {blobUrl && (
              <button
                type="button"
                onClick={handleOpenExternal}
                title="Open in Browser / Drive PDF Viewer"
                className="flex items-center gap-1 rounded-xl bg-indigo-500/20 px-2.5 py-1.5 font-medium text-indigo-200 hover:bg-indigo-500/30"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Open in Tab</span>
              </button>
            )}

            {/* Direct Download */}
            {blobUrl && (
              <button
                type="button"
                onClick={() => void handleDownload()}
                title="Download file"
                className="rounded-xl border border-[var(--sv-border-glass)] bg-white/5 p-2 text-white hover:bg-white/10"
              >
                <Download className="h-3.5 w-3.5" />
              </button>
            )}

            {/* Pin to top */}
            <button
              type="button"
              onClick={() => void togglePin(liveResource.id)}
              title={liveResource.isPinned ? 'Unpin from top' : 'Pin to top'}
              aria-label={liveResource.isPinned ? 'Unpin from top' : 'Pin to top'}
              className={`rounded-xl border border-[var(--sv-border-glass)] bg-white/5 p-2 ${
                liveResource.isPinned
                  ? 'text-sky-300'
                  : 'text-[var(--sv-text-muted)] hover:bg-white/10'
              }`}
            >
              <Pin
                className="h-3.5 w-3.5"
                fill={liveResource.isPinned ? 'currentColor' : 'none'}
              />
            </button>

            {/* Favorite */}
            <button
              type="button"
              onClick={() => void toggleFavorite(liveResource.id)}
              title="Toggle favorite"
              className={`rounded-xl border border-[var(--sv-border-glass)] bg-white/5 p-2 ${
                liveResource.isFavorite
                  ? 'text-amber-300'
                  : 'text-[var(--sv-text-muted)] hover:bg-white/10'
              }`}
            >
              <Star
                className="h-3.5 w-3.5"
                fill={liveResource.isFavorite ? 'currentColor' : 'none'}
              />
            </button>

            {/* Delete */}
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              title="Delete resource"
              className="rounded-xl border border-[var(--sv-border-glass)] bg-white/5 p-2 text-[var(--sv-text-muted)] hover:bg-rose-500/15 hover:text-rose-300"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Viewer Content Body */}
        <div className="flex-1 overflow-hidden relative flex flex-col">
          {loadingBlob && (
            <div className="flex flex-1 items-center justify-center p-8 text-sm text-[var(--sv-text-secondary)]">
              <div className="text-center space-y-2">
                <div className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-indigo-400 border-t-transparent" />
                <p>Loading document...</p>
              </div>
            </div>
          )}

          {blobError && (
            <div className="m-4 rounded-2xl border border-amber-400/30 bg-amber-500/10 p-6 text-center text-sm text-amber-100">
              {blobError}
            </div>
          )}

          {/* Continuous Multi-Page PDF Viewer */}
          {liveResource.resourceType === 'pdf' && pdfDoc && (
            <PdfContinuousViewer
              pdfDoc={pdfDoc}
              chromeVisible={chromeVisible}
              onToggleChrome={handleToggleChrome}
              onHideChrome={handleHideChrome}
              onControlsInteract={handleControlsInteract}
            />
          )}

          {/* Full Photo / Image Viewer */}
          {liveResource.resourceType === 'image' && blobUrl && (
            <div className="relative flex flex-col flex-1 h-full w-full overflow-hidden bg-black/40 p-2 sm:p-4">
              {siblingImages.length > 1 && (
                <div
                  onPointerDown={handleControlsInteract}
                  className={`absolute top-14 sm:top-16 right-3 z-20 flex items-center gap-2 rounded-full border border-white/15 bg-black/75 px-2.5 py-1 text-xs backdrop-blur-md transition-all duration-300 ease-out ${
                    chromeVisible
                      ? 'translate-y-0 opacity-100 pointer-events-auto'
                      : '-translate-y-3 opacity-0 pointer-events-none'
                  }`}
                >
                  <button
                    type="button"
                    disabled={currentImgIdx <= 0}
                    onClick={() => {
                      handleControlsInteract();
                      onSelectResource(siblingImages[currentImgIdx - 1]);
                    }}
                    className="rounded-full bg-white/10 p-1 disabled:opacity-30"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <span className="text-[11px] text-gray-300">
                    {currentImgIdx + 1} / {siblingImages.length}
                  </span>
                  <button
                    type="button"
                    disabled={currentImgIdx >= siblingImages.length - 1}
                    onClick={() => {
                      handleControlsInteract();
                      onSelectResource(siblingImages[currentImgIdx + 1]);
                    }}
                    className="rounded-full bg-white/10 p-1 disabled:opacity-30"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              )}

              <ImagePinchViewer
                src={blobUrl}
                alt={liveResource.title}
                chromeVisible={chromeVisible}
                onToggleChrome={handleToggleChrome}
                onControlsInteract={handleControlsInteract}
              />
            </div>
          )}

          {/* Text Revision Note Reader & Editor */}
          {liveResource.resourceType === 'note' && (
            <div className="flex flex-col flex-1 p-4 space-y-3">
              <textarea
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                className="flex-1 w-full rounded-2xl border border-[var(--sv-border-glass)] p-4 text-sm leading-relaxed focus:outline-none resize-none"
                style={{ background: 'var(--sv-input-bg)' }}
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => void handleSaveNote()}
                  className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white"
                  style={{ background: 'var(--sv-cta-gradient)' }}
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>Save Note</span>
                </button>
              </div>
            </div>
          )}

          {/* External Links / AI Threads */}
          {isExternalLink && (
            <div className="p-6 space-y-4 max-w-lg mx-auto my-auto text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10 mx-auto">
                <ResourceTypeIcon type={liveResource.resourceType} className="h-7 w-7" />
              </div>
              <div>
                <h3 className="text-base font-bold">{liveResource.title}</h3>
                <p className="mt-1 text-xs text-[var(--sv-text-muted)]">
                  {liveResource.externalUrl}
                </p>
              </div>
              {liveResource.externalUrl && (
                <button
                  type="button"
                  onClick={() => {
                    if (liveResource.externalUrl) {
                      window.open(liveResource.externalUrl, '_blank');
                    }
                  }}
                  className="inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold text-white"
                  style={{ background: 'var(--sv-cta-gradient)' }}
                >
                  <ExternalLink className="h-4 w-4" />
                  <span>Open Link / App</span>
                </button>
              )}
            </div>
          )}

          {/* Other Documents / Presentations Fallback */}
          {(liveResource.resourceType === 'document' ||
            liveResource.resourceType === 'presentation') &&
            blobUrl && (
              <div className="p-8 text-center max-w-md mx-auto my-auto">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10 mx-auto mb-3">
                  <ResourceTypeIcon type={liveResource.resourceType} className="h-7 w-7" />
                </div>
                <h3 className="text-base font-bold">{liveResource.title}</h3>
                <p className="mt-1 text-xs text-[var(--sv-text-muted)]">
                  {liveResource.originalFilename} • {formatFileSize(liveResource.fileSize)}
                </p>
                <div className="mt-5 flex justify-center gap-2">
                  <button
                    type="button"
                    onClick={handleOpenExternal}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-500/20 px-4 py-2 text-xs font-semibold text-indigo-200 hover:bg-indigo-500/30"
                  >
                    <ExternalLink className="h-4 w-4" />
                    <span>Open in Browser</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDownload()}
                    className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white"
                    style={{ background: 'var(--sv-cta-gradient)' }}
                  >
                    <Download className="h-4 w-4" />
                    <span>Download</span>
                  </button>
                </div>
              </div>
            )}
        </div>

        {/* Delete Confirmation Bar */}
        {confirmDelete && (
          <div className="border-t border-rose-400/30 bg-rose-950/80 px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-2 shrink-0">
            <span>Delete &ldquo;{liveResource.title}&rdquo;?</span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="rounded-lg border border-white/20 px-3 py-1 text-white hover:bg-white/10"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleDelete()}
                className="rounded-lg bg-rose-600 px-3 py-1 font-semibold text-white hover:bg-rose-500"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
