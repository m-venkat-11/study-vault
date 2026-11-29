import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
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
const PdfPageItem = function PdfPageItem({
  pdfDoc,
  pageNum,
  containerWidth,
}: {
  pdfDoc: PdfDocWrapper;
  pageNum: number;
  containerWidth: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [pageDimensions, setPageDimensions] = useState<{ width: number; height: number } | null>(
    null,
  );
  const [rendering, setRendering] = useState(true);

  useEffect(() => {
    let active = true;
    let renderTask: { cancel: () => void; promise: Promise<void> } | null = null;

    void (async () => {
      try {
        const page = await pdfDoc.getPage(pageNum);
        if (!active) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const padding = containerWidth < 640 ? 16 : 48;
        const targetWidth = Math.max(280, containerWidth - padding);
        const fitScale = targetWidth / baseViewport.width;

        // High retina resolution (2.5x) so text is crystal clear even when zoomed
        const pixelRatio = Math.min(window.devicePixelRatio || 1, 2.5);
        const renderViewport = page.getViewport({ scale: fitScale * pixelRatio });

        const displayWidth = Math.round(baseViewport.width * fitScale);
        const displayHeight = Math.round(baseViewport.height * fitScale);

        // Offscreen double-buffering prevents any canvas flicker/blanking
        const tempCanvas = document.createElement('canvas');
        tempCanvas.width = renderViewport.width;
        tempCanvas.height = renderViewport.height;
        const tempCtx = tempCanvas.getContext('2d');
        if (!tempCtx) return;

        renderTask = page.render({ canvasContext: tempCtx, viewport: renderViewport });
        await renderTask.promise;
        if (!active) return;

        const canvas = canvasRef.current;
        if (!canvas) return;
        canvas.width = renderViewport.width;
        canvas.height = renderViewport.height;
        canvas.style.width = `${displayWidth}px`;
        canvas.style.height = `${displayHeight}px`;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(tempCanvas, 0, 0);

        setPageDimensions({ width: displayWidth, height: displayHeight });
        setRendering(false);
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
  }, [pdfDoc, pageNum, containerWidth]);

  return (
    <div className="my-2.5 flex flex-col items-center w-full">
      <div
        className="relative overflow-hidden rounded-lg bg-white shadow-2xl transition-all"
        style={{
          width: pageDimensions ? `${pageDimensions.width}px` : '100%',
          minHeight: pageDimensions ? `${pageDimensions.height}px` : '320px',
        }}
      >
        {rendering && !pageDimensions && (
          <div className="flex h-72 w-full items-center justify-center bg-gray-100 text-xs text-gray-500 animate-pulse">
            Loading page {pageNum}...
          </div>
        )}
        <canvas ref={canvasRef} className="block w-full h-auto" />
      </div>
      <span className="mt-1.5 rounded-full bg-black/60 px-2.5 py-0.5 text-[10px] font-medium text-gray-300 backdrop-blur-sm">
        Page {pageNum} of {pdfDoc.numPages}
      </span>
    </div>
  );
};

/**
 * 60fps/120fps GPU-accelerated PDF viewer with native Google Drive-style pinch-to-zoom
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

  // Direct GPU transform state: { x, y, scale }
  const transformRef = useRef({ x: 0, y: 0, scale: 1.0 });

  const applyTransform = (smooth = false) => {
    if (!contentRef.current) return;
    contentRef.current.style.transition = smooth
      ? 'transform 0.22s cubic-bezier(0.16, 1, 0.3, 1)'
      : 'none';
    const { x, y, scale } = transformRef.current;
    contentRef.current.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${scale})`;
    if (zoomPillRef.current) {
      zoomPillRef.current.textContent = `${Math.round(scale * 100)}%`;
    }
  };

  useEffect(() => {
    const updateWidth = () => {
      if (containerRef.current) {
        setContainerWidth(containerRef.current.clientWidth);
      } else {
        setContainerWidth(window.innerWidth);
      }
    };
    updateWidth();
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, []);

  // Multi-touch gestures & inertia panning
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
      const contentH = contentRef.current ? contentRef.current.offsetHeight : 1200;
      const scaledW = containerW * s;
      const scaledH = contentH * s;

      let minX = 0;
      let maxX = 0;
      if (scaledW > containerW) {
        minX = containerW - scaledW;
        maxX = 0;
      }

      const minY = Math.min(0, containerH - scaledH);
      const maxY = 0;

      return { minX, maxX, minY, maxY };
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
        startFocalX = (t1.clientX + t2.clientX) / 2 - rect.left;
        startFocalY = (t1.clientY + t2.clientY) / 2 - rect.top;
      } else if (e.touches.length === 1) {
        isPinching = false;
        const t = e.touches[0];
        lastTouchX = t.clientX;
        lastTouchY = t.clientY;

        // Double-tap recognition
        const now = Date.now();
        const tapDist = Math.hypot(t.clientX - lastTapX, t.clientY - lastTapY);
        if (now - lastTapTime < 300 && tapDist < 35) {
          if (e.cancelable) e.preventDefault();
          const focalX = t.clientX - rect.left;
          const focalY = t.clientY - rect.top;

          if (transformRef.current.scale > 1.2) {
            // Reset to 100% fit-width
            transformRef.current.scale = 1.0;
            transformRef.current.x = 0;
            const bounds = getBounds(1.0);
            transformRef.current.y = clamp(transformRef.current.y, bounds.minY, bounds.maxY);
            applyTransform(true);
          } else {
            // Zoom smoothly into 2.2x centered on tapped point
            const targetScale = 2.2;
            const newX = focalX - (focalX - transformRef.current.x) * (targetScale / transformRef.current.scale);
            const newY = focalY - (focalY - transformRef.current.y) * (targetScale / transformRef.current.scale);
            const bounds = getBounds(targetScale);
            transformRef.current.scale = targetScale;
            transformRef.current.x = clamp(newX, bounds.minX, bounds.maxX);
            transformRef.current.y = clamp(newY, bounds.minY, bounds.maxY);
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
        const currentFocalX = (t1.clientX + t2.clientX) / 2 - rect.left;
        const currentFocalY = (t1.clientY + t2.clientY) / 2 - rect.top;

        const factor = currentDist / startDist;
        const newScale = clamp(startScale * factor, 0.85, 4.0);

        // Focal point pinned transform math
        const newX = currentFocalX - (startFocalX - startX) * (newScale / startScale);
        const newY = currentFocalY - (startFocalY - startY) * (newScale / startScale);

        transformRef.current.scale = newScale;
        transformRef.current.x = newX;
        transformRef.current.y = newY;
        applyTransform(false);
      } else if (e.touches.length === 1 && !isPinching) {
        const t = e.touches[0];
        const dx = t.clientX - lastTouchX;
        const dy = t.clientY - lastTouchY;
        lastTouchX = t.clientX;
        lastTouchY = t.clientY;

        const bounds = getBounds(transformRef.current.scale);

        if (transformRef.current.scale > 1.05) {
          // 2D Pan when zoomed in
          transformRef.current.x = clamp(transformRef.current.x + dx, bounds.minX - 50, bounds.maxX + 50);
          transformRef.current.y = clamp(transformRef.current.y + dy, bounds.minY - 50, bounds.maxY + 50);
        } else {
          // Vertical scroll when fit-width
          transformRef.current.x = 0;
          transformRef.current.y = clamp(transformRef.current.y + dy, bounds.minY - 60, bounds.maxY + 60);
        }
        applyTransform(false);
      }
    };

    const handleTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2 && isPinching) {
        isPinching = false;
        startDist = 0;
      }

      if (e.touches.length === 0) {
        // Settle / spring back into valid bounds smoothly
        let { scale, x, y } = transformRef.current;
        if (scale < 1.05) {
          scale = 1.0;
          x = 0;
        }

        const bounds = getBounds(scale);
        x = clamp(x, bounds.minX, bounds.maxX);
        y = clamp(y, bounds.minY, bounds.maxY);

        transformRef.current = { x, y, scale };
        applyTransform(true);
      }
    };

    // Desktop trackpad pinch & wheel pan support
    const handleWheel = (e: WheelEvent) => {
      if (e.ctrlKey) {
        e.preventDefault();
        const rect = container.getBoundingClientRect();
        const focalX = e.clientX - rect.left;
        const focalY = e.clientY - rect.top;
        const delta = -e.deltaY * 0.01;
        const newScale = clamp(transformRef.current.scale + delta, 1.0, 4.0);
        const newX = focalX - (focalX - transformRef.current.x) * (newScale / transformRef.current.scale);
        const newY = focalY - (focalY - transformRef.current.y) * (newScale / transformRef.current.scale);
        const bounds = getBounds(newScale);
        transformRef.current = {
          scale: newScale,
          x: clamp(newX, bounds.minX, bounds.maxX),
          y: clamp(newY, bounds.minY, bounds.maxY),
        };
        applyTransform(false);
      } else {
        const bounds = getBounds(transformRef.current.scale);
        transformRef.current.y = clamp(transformRef.current.y - e.deltaY, bounds.minY, bounds.maxY);
        if (transformRef.current.scale > 1.05) {
          transformRef.current.x = clamp(transformRef.current.x - e.deltaX, bounds.minX, bounds.maxX);
        }
        applyTransform(false);
      }
    };

    container.addEventListener('touchstart', handleTouchStart, { passive: false });
    container.addEventListener('touchmove', handleTouchMove, { passive: false });
    container.addEventListener('touchend', handleTouchEnd);
    container.addEventListener('touchcancel', handleTouchEnd);
    container.addEventListener('wheel', handleWheel, { passive: false });

    return () => {
      container.removeEventListener('touchstart', handleTouchStart);
      container.removeEventListener('touchmove', handleTouchMove);
      container.removeEventListener('touchend', handleTouchEnd);
      container.removeEventListener('touchcancel', handleTouchEnd);
      container.removeEventListener('wheel', handleWheel);
    };
  }, []);

  const handleZoomIn = () => {
    const targetScale = Math.min(3.5, Number((transformRef.current.scale + 0.35).toFixed(2)));
    const container = containerRef.current;
    if (!container) return;
    const containerW = container.clientWidth;
    const containerH = container.clientHeight;
    const contentH = contentRef.current ? contentRef.current.offsetHeight : 1200;
    const scaledW = containerW * targetScale;
    const scaledH = contentH * targetScale;
    const minX = containerW - scaledW;
    const minY = Math.min(0, containerH - scaledH);

    const ratio = targetScale / transformRef.current.scale;
    const newX = Math.min(0, Math.max(minX, transformRef.current.x * ratio));
    const newY = Math.min(0, Math.max(minY, transformRef.current.y * ratio));

    transformRef.current = { scale: targetScale, x: newX, y: newY };
    applyTransform(true);
  };

  const handleZoomOut = () => {
    const targetScale = Math.max(1.0, Number((transformRef.current.scale - 0.35).toFixed(2)));
    const container = containerRef.current;
    if (!container) return;
    const containerW = container.clientWidth;
    const containerH = container.clientHeight;
    const contentH = contentRef.current ? contentRef.current.offsetHeight : 1200;
    const scaledW = containerW * targetScale;
    const scaledH = contentH * targetScale;
    const minX = targetScale === 1.0 ? 0 : containerW - scaledW;
    const minY = Math.min(0, containerH - scaledH);

    const ratio = targetScale / transformRef.current.scale;
    const newX = targetScale === 1.0 ? 0 : Math.min(0, Math.max(minX, transformRef.current.x * ratio));
    const newY = Math.min(0, Math.max(minY, transformRef.current.y * ratio));

    transformRef.current = { scale: targetScale, x: newX, y: newY };
    applyTransform(true);
  };

  const handleResetZoom = () => {
    transformRef.current = { scale: 1.0, x: 0, y: 0 };
    applyTransform(true);
  };

  const pageNumbers = useMemo(
    () => Array.from({ length: pdfDoc.numPages }, (_, i) => i + 1),
    [pdfDoc.numPages],
  );

  return (
    <div className="relative flex flex-col h-full w-full overflow-hidden bg-[#0a0e1a]">
      {/* 60fps GPU Touch Surface */}
      <div
        ref={containerRef}
        className="flex-1 w-full h-full overflow-hidden select-none touch-none cursor-grab active:cursor-grabbing"
      >
        <div
          ref={contentRef}
          className="flex flex-col items-center py-4 px-2 will-change-transform"
          style={{
            transform: 'translate3d(0px, 0px, 0px) scale(1)',
            transformOrigin: '0 0',
            width: `${containerWidth}px`,
          }}
        >
          {pageNumbers.map((pageNum) => (
            <PdfPageItem
              key={pageNum}
              pdfDoc={pdfDoc}
              pageNum={pageNum}
              containerWidth={containerWidth}
            />
          ))}
        </div>
      </div>

      {/* Floating Bottom Zoom Pill */}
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
        <div className="h-3 w-[1px] bg-white/20 mx-1" />
        <span className="text-[11px] text-gray-300 font-medium whitespace-nowrap">
          {pdfDoc.numPages} {pdfDoc.numPages === 1 ? 'page' : 'pages'}
        </span>
      </div>
    </div>
  );
}

/**
 * 60fps GPU-accelerated Image Viewer with native pinch-to-zoom and pan
 */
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
