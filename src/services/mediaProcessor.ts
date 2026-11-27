export async function generateImageThumbnail(file: Blob): Promise<string | null> {
  if (typeof document === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return null;
  }

  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      try {
        const maxDim = 360;
        const scale = Math.min(1, maxDim / Math.max(img.width || maxDim, img.height || maxDim));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/webp', 0.8);
        resolve(dataUrl);
      } catch {
        resolve(null);
      } finally {
        URL.revokeObjectURL(url);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };

    img.src = url;
  });
}

let workerInitialized = false;

export async function loadPdfJs() {
  const pdfjs = await import('pdfjs-dist');
  if (!workerInitialized && typeof window !== 'undefined') {
    const workerModule = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
    pdfjs.GlobalWorkerOptions.workerSrc = workerModule.default;
    workerInitialized = true;
  }
  return pdfjs;
}

export async function extractPdfText(blob: Blob, maxPages = 15): Promise<string> {
  try {
    const pdfjs = await loadPdfJs();
    const buffer = await blob.arrayBuffer();
    const loadingTask = pdfjs.getDocument({ data: buffer });
    const doc = await loadingTask.promise;
    const pageLimit = Math.min(doc.numPages, maxPages);
    const chunks: string[] = [];

    for (let pageNo = 1; pageNo <= pageLimit; pageNo++) {
      const page = await doc.getPage(pageNo);
      const content = await page.getTextContent();
      const text = content.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ')
        .trim();
      if (text) chunks.push(text);
    }

    await doc.cleanup();
    await loadingTask.destroy();
    return chunks.join('\n').slice(0, 100_000);
  } catch {
    return '';
  }
}

export async function extractPlainText(blob: Blob): Promise<string> {
  try {
    const text = await blob.text();
    return text.slice(0, 100_000);
  } catch {
    return '';
  }
}
