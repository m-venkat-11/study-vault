import { useEffect, useLayoutEffect, useCallback, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Smartphone,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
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
 * Individual PDF Page Canvas rendered with retina sharpness & offscreen double-buffering
 */
/**
 * Individual PDF Page Canvas rendered with lazy-loading & retina sharpness
 */
/**
 * Individual PDF Page Canvas rendered with lazy-loading & retina sharpness
 */
/**
 * Individual PDF Page Canvas — renders once at high DPI, CSS-scaled to zoom level.
 * Uses IntersectionObserver for lazy loading with generous rootMargin.
 */
const PdfPageItem = function PdfPageItem({
  pdfDoc,
  pageNum,
  zoom,
  containerWidth,
}: {
  pdfDoc: PdfDocWrapper;
  pageNum: number;
  zoom: number;
  containerWidth: number;
}) {
  const itemRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isVisible, setIsVisible] = useState(pageNum <= 3);
  const [rendered, setRendered] = useState(false);
  const [aspectRatio, setAspectRatio] = useState(1.414);
  // Track the baseWidth we last rendered at to avoid unnecessary re-renders
  const renderedBaseWidthRef = useRef(0);

  const padding = containerWidth < 640 ? 16 : 48;
  const baseWidth = Math.max(280, containerWidth - padding);

  useEffect(() => {
    if (pageNum <= 3) {
      setIsVisible(true);
      return;
    }
    const el = itemRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setIsVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setIsVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '1500px 0px' },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [pageNum]);

  // Render canvas ONCE at high DPI resolution (independent of zoom).
  // Only re-renders if baseWidth changes significantly (>20px).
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
        const pixelRatio = Math.min(window.devicePixelRatio || 1, 2.5);
        const renderViewport = page.getViewport({ scale: fitScale * pixelRatio });

        const canvas = canvasRef.current;
        if (!canvas) return;
        canvas.width = renderViewport.width;
        canvas.height = renderViewport.height;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        renderTask = page.render({ canvasContext: ctx, viewport: renderViewport });
        await renderTask.promise;
        if (!active) return;

        renderedBaseWidthRef.current = baseWidth;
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

  // Page dimensions scale with zoom — the browser scrollbar adjusts automatically
  const displayWidth = Math.round(baseWidth * zoom);
  const displayHeight = Math.round(baseWidth * aspectRatio * zoom);

  return (
    <div ref={itemRef} className="my-2.5 flex flex-col items-center w-full select-none">
      <div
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

/**
 * Native-Scroll PDF Viewer with CSS Transform Pinch-to-Zoom
 * 
 * Architecture (mirrors Google Drive PDF viewer):
 * - Container uses native overflow:auto for butter-smooth 120fps scrolling
 * - Pages are sized via CSS (baseWidth*zoom × baseHeight*zoom) so scrollbar is accurate
 * - Pinch gesture: temporary CSS transform on content wrapper for instant visual feedback
 * - On pinch end: CSS transform removed, zoom state updated, scroll position corrected
 *   synchronously in useLayoutEffect (before browser paint = zero visible jump)
 * - Single-finger scroll is 100% native — never intercepted by JavaScript
 */
function PdfContinuousViewer({
  pdfDoc,
}: {
  pdfDoc: PdfDocWrapper;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const zoomPillRef = useRef<HTMLSpanElement>(null);

  const [containerWidth, setContainerWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 600,
  );

  const [zoom, setZoom] = useState(1.0);

  // Pending scroll correction to apply synchronously before paint
  const pendingScrollRef = useRef<{ scrollLeft: number; scrollTop: number } | null>(null);

  // Pinch state refs (never cause re-renders)
  const pinchRef = useRef({
    active: false,
    startDist: 0,
    startZoom: 1,
    focalScreenX: 0,
    focalScreenY: 0,
    currentFactor: 1,
  });

  // Double-tap detection
  const doubleTapRef = useRef({
    lastTime: 0,
    lastX: 0,
    lastY: 0,
  });

  // Track whether window touchmove listener is attached
  const windowListenerRef = useRef(false);

  // Measure container width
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

  // Apply pending scroll correction synchronously before paint when zoom changes
  useLayoutEffect(() => {
    if (pendingScrollRef.current && containerRef.current) {
      containerRef.current.scrollLeft = pendingScrollRef.current.scrollLeft;
      containerRef.current.scrollTop = pendingScrollRef.current.scrollTop;
      pendingScrollRef.current = null;
    }
  }, [zoom]);

  // Update zoom pill display
  useEffect(() => {
    if (zoomPillRef.current) {
      zoomPillRef.current.textContent = `${Math.round(zoom * 100)}%`;
    }
  }, [zoom]);

  // Commit zoom: calculate scroll correction so the focal point stays fixed
  const commitZoom = useCallback((newZoom: number, focalScreenX: number, focalScreenY: number) => {
    const container = containerRef.current;
    if (!container) return;

    const clampedZoom = Math.min(3.5, Math.max(1.0, newZoom));
    const oldZoom = zoom;
    const ratio = clampedZoom / oldZoom;

    // Calculate where the focal point is in the content coordinate space
    const oldScrollLeft = container.scrollLeft;
    const oldScrollTop = container.scrollTop;
    const containerRect = container.getBoundingClientRect();
    const focalRelX = focalScreenX - containerRect.left;
    const focalRelY = focalScreenY - containerRect.top;

    // The content point under the focal point was at:
    // contentX = oldScrollLeft + focalRelX
    // After scaling, it moves to contentX * ratio
    // We want it to still be at focalRelX from the container edge:
    // newScrollLeft = contentX * ratio - focalRelX = (oldScrollLeft + focalRelX) * ratio - focalRelX
    const newScrollLeft = (oldScrollLeft + focalRelX) * ratio - focalRelX;
    const newScrollTop = (oldScrollTop + focalRelY) * ratio - focalRelY;

    pendingScrollRef.current = {
      scrollLeft: Math.max(0, newScrollLeft),
      scrollTop: Math.max(0, newScrollTop),
    };

    // Clear any lingering CSS transform on content
    if (contentRef.current) {
      contentRef.current.style.transform = '';
      contentRef.current.style.transformOrigin = '';
    }

    setZoom(clampedZoom);
  }, [zoom]);

  // Window-level touchmove handler for pinch (non-passive to allow preventDefault)
  const handleWindowTouchMove = useCallback((e: TouchEvent) => {
    if (!pinchRef.current.active || e.touches.length < 2) return;
    e.preventDefault();

    const t1 = e.touches[0];
    const t2 = e.touches[1];
    const currentDist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
    const factor = currentDist / pinchRef.current.startDist;
    pinchRef.current.currentFactor = factor;

    // Apply temporary CSS transform for instant visual feedback
    const content = contentRef.current;
    if (!content) return;

    const rawScale = pinchRef.current.startZoom * factor;
    const visualScale = Math.min(4.0, Math.max(0.5, rawScale));
    const cssScale = visualScale / pinchRef.current.startZoom;

    // Transform origin at the focal point in content coordinates
    const container = containerRef.current;
    if (!container) return;
    const containerRect = container.getBoundingClientRect();
    const focalContentX = container.scrollLeft + (pinchRef.current.focalScreenX - containerRect.left);
    const focalContentY = container.scrollTop + (pinchRef.current.focalScreenY - containerRect.top);

    content.style.transformOrigin = `${focalContentX}px ${focalContentY}px`;
    content.style.transform = `scale(${cssScale})`;

    // Update zoom pill in real-time
    if (zoomPillRef.current) {
      zoomPillRef.current.textContent = `${Math.round(visualScale * 100)}%`;
    }
  }, []);

  const removeWindowListeners = useCallback(() => {
    if (windowListenerRef.current) {
      window.removeEventListener('touchmove', handleWindowTouchMove);
      windowListenerRef.current = false;
    }
  }, [handleWindowTouchMove]);

  const handleWindowTouchEnd = useCallback((e: TouchEvent) => {
    if (!pinchRef.current.active) return;

    if (e.touches.length < 2) {
      // Pinch ended — commit the zoom
      pinchRef.current.active = false;
      removeWindowListeners();
      window.removeEventListener('touchend', handleWindowTouchEnd);
      window.removeEventListener('touchcancel', handleWindowTouchEnd);

      const newZoom = pinchRef.current.startZoom * pinchRef.current.currentFactor;
      commitZoom(newZoom, pinchRef.current.focalScreenX, pinchRef.current.focalScreenY);
    }
  }, [commitZoom, removeWindowListeners]);

  // Container-level touch handlers
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        // Start pinch — intercept
        const t1 = e.touches[0];
        const t2 = e.touches[1];
        const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);

        pinchRef.current = {
          active: true,
          startDist: dist,
          startZoom: zoom,
          focalScreenX: (t1.clientX + t2.clientX) / 2,
          focalScreenY: (t1.clientY + t2.clientY) / 2,
          currentFactor: 1,
        };

        // Add non-passive touchmove to window to intercept ALL move events
        if (!windowListenerRef.current) {
          window.addEventListener('touchmove', handleWindowTouchMove, { passive: false });
          windowListenerRef.current = true;
        }
        window.addEventListener('touchend', handleWindowTouchEnd);
        window.addEventListener('touchcancel', handleWindowTouchEnd);
      } else if (e.touches.length === 1) {
        // Single finger — let native scroll handle it completely.
        // Just check for double-tap.
        const t = e.touches[0];
        const now = Date.now();
        const dt = now - doubleTapRef.current.lastTime;
        const dist = Math.hypot(
          t.clientX - doubleTapRef.current.lastX,
          t.clientY - doubleTapRef.current.lastY,
        );

        if (dt < 300 && dist < 30) {
          // Double tap detected
          if (e.cancelable) e.preventDefault();
          const currentZoom = zoom;
          if (currentZoom > 1.2) {
            // Zoom out to 1.0 — center the scroll
            const containerRect = container.getBoundingClientRect();
            const centerX = containerRect.left + containerRect.width / 2;
            const centerY = containerRect.top + containerRect.height / 2;
            commitZoom(1.0, centerX, centerY);
          } else {
            // Zoom in to 2.2x at the tap point
            commitZoom(2.2, t.clientX, t.clientY);
          }
          doubleTapRef.current.lastTime = 0;
        } else {
          doubleTapRef.current = { lastTime: now, lastX: t.clientX, lastY: t.clientY };
        }
      }
    };

    // Passive touchstart so we don't block native scrolling on 1-finger
    container.addEventListener('touchstart', handleTouchStart, { passive: false });

    // Ctrl+Wheel zoom (desktop)
    const handleWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const delta = e.deltaY > 0 ? -0.15 : 0.15;
        const newZoom = zoom + delta;
        commitZoom(newZoom, e.clientX, e.clientY);
      }
      // Normal wheel scrolling is handled natively by overflow:auto
    };

    container.addEventListener('wheel', handleWheel, { passive: false });

    return () => {
      container.removeEventListener('touchstart', handleTouchStart);
      container.removeEventListener('wheel', handleWheel);
      removeWindowListeners();
      window.removeEventListener('touchend', handleWindowTouchEnd);
      window.removeEventListener('touchcancel', handleWindowTouchEnd);
    };
  }, [zoom, commitZoom, handleWindowTouchMove, handleWindowTouchEnd, removeWindowListeners]);

  const handleZoomIn = () => {
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    commitZoom(zoom + 0.35, rect.left + rect.width / 2, rect.top + rect.height / 2);
  };

  const handleZoomOut = () => {
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    commitZoom(zoom - 0.35, rect.left + rect.width / 2, rect.top + rect.height / 2);
  };

  const handleResetZoom = () => {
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
        className="flex-1 w-full h-full select-none"
        style={{
          overflowX: 'auto',
          overflowY: 'auto',
          WebkitOverflowScrolling: 'touch',
          touchAction: 'pan-x pan-y',
          overscrollBehavior: 'contain',
        }}
      >
        <div
          ref={contentRef}
          className="flex flex-col items-center py-4 px-2 will-change-transform"
        >
          {pageNumbers.map((pageNum) => (
            <PdfPageItem
              key={pageNum}
              pdfDoc={pdfDoc}
              pageNum={pageNum}
              zoom={zoom}
              containerWidth={containerWidth}
            />
          ))}
        </div>
      </div>

      {/* Floating Bottom Zoom Pill */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 rounded-full border border-white/20 bg-black/85 px-3 py-1.5 shadow-2xl backdrop-blur-md text-xs text-white z-20">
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
}: {
  src: string;
  alt: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const zoomPillRef = useRef<HTMLSpanElement>(null);

  const transformRef = useRef({ x: 0, y: 0, scale: 1.0 });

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
    let startDist = 0;
    let startScale = 1;
    let startX = 0;
    let startY = 0;
    let startFocalX = 0;
    let startFocalY = 0;
    let lastTouchX = 0;
    let lastTouchY = 0;
    let lastTapTime = 0;
    let lastTapX = 0;
    let lastTapY = 0;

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

    const handleTouchStart = (e: TouchEvent) => {
      const rect = container.getBoundingClientRect();

      if (e.touches.length === 2) {
        isPinching = true;
        const t1 = e.touches[0];
        const t2 = e.touches[1];
        startDist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
        startScale = transformRef.current.scale;
        startX = transformRef.current.x;
        startY = transformRef.current.y;
        startFocalX = (t1.clientX + t2.clientX) / 2 - rect.left - rect.width / 2;
        startFocalY = (t1.clientY + t2.clientY) / 2 - rect.top - rect.height / 2;
      } else if (e.touches.length === 1) {
        isPinching = false;
        const t = e.touches[0];
        lastTouchX = t.clientX;
        lastTouchY = t.clientY;

        const now = Date.now();
        const tapDist = Math.hypot(t.clientX - lastTapX, t.clientY - lastTapY);
        if (now - lastTapTime < 300 && tapDist < 35) {
          if (e.cancelable) e.preventDefault();
          if (transformRef.current.scale > 1.2) {
            transformRef.current = { scale: 1.0, x: 0, y: 0 };
            applyTransform(true);
          } else {
            transformRef.current = { scale: 2.5, x: 0, y: 0 };
            applyTransform(true);
          }
          lastTapTime = 0;
          return;
        }
        lastTapTime = now;
        lastTapX = t.clientX;
        lastTapY = t.clientY;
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
      }
    };

    container.addEventListener('touchstart', handleTouchStart, { passive: false });
    container.addEventListener('touchmove', handleTouchMove, { passive: false });
    container.addEventListener('touchend', handleTouchEnd);
    container.addEventListener('touchcancel', handleTouchEnd);

    return () => {
      container.removeEventListener('touchstart', handleTouchStart);
      container.removeEventListener('touchmove', handleTouchMove);
      container.removeEventListener('touchend', handleTouchEnd);
      container.removeEventListener('touchcancel', handleTouchEnd);
    };
  }, []);

  const handleZoomIn = () => {
    const nextScale = Math.min(4.0, Number((transformRef.current.scale + 0.4).toFixed(2)));
    transformRef.current.scale = nextScale;
    applyTransform(true);
  };

  const handleZoomOut = () => {
    const nextScale = Math.max(1.0, Number((transformRef.current.scale - 0.4).toFixed(2)));
    transformRef.current.scale = nextScale;
    if (nextScale === 1.0) {
      transformRef.current.x = 0;
      transformRef.current.y = 0;
    }
    applyTransform(true);
  };

  const handleResetZoom = () => {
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

      {/* Floating Bottom Pill */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-2 rounded-full border border-white/20 bg-black/80 px-3.5 py-1.5 shadow-2xl backdrop-blur-md text-xs text-white z-20">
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
    void markResourceViewed(liveResource.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveResource?.id]);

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
      <div className="sv-modal-panel sv-backdrop flex flex-col h-full w-full sm:max-h-[94vh] sm:max-w-4xl sm:rounded-3xl overflow-hidden shadow-2xl">
        {/* Clean, Non-wrapping Top Bar */}
        <div className="flex items-center justify-between gap-2 border-b border-[var(--sv-border-glass)] bg-black/40 px-3 py-2.5 sm:px-5 sm:py-3 text-xs shrink-0">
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

          {/* Continuous Multi-Page PDF Viewer (60fps GPU-Accelerated) */}
          {liveResource.resourceType === 'pdf' && pdfDoc && (
            <PdfContinuousViewer pdfDoc={pdfDoc} />
          )}

          {/* Full Photo / Image Viewer (60fps GPU-Accelerated) */}
          {liveResource.resourceType === 'image' && blobUrl && (
            <div className="flex flex-col flex-1 h-full w-full overflow-hidden bg-black/40 p-2 sm:p-4">
              {siblingImages.length > 1 && (
                <div className="flex items-center justify-end pb-2 text-xs">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={currentImgIdx <= 0}
                      onClick={() => onSelectResource(siblingImages[currentImgIdx - 1])}
                      className="rounded-xl bg-white/10 p-1.5 disabled:opacity-30"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <span className="text-[11px] text-gray-300">
                      {currentImgIdx + 1} / {siblingImages.length}
                    </span>
                    <button
                      type="button"
                      disabled={currentImgIdx >= siblingImages.length - 1}
                      onClick={() => onSelectResource(siblingImages[currentImgIdx + 1])}
                      className="rounded-xl bg-white/10 p-1.5 disabled:opacity-30"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}

              <ImagePinchViewer src={blobUrl} alt={liveResource.title} />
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
