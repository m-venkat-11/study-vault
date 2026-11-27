import type { ResourceType } from '../types/models';

const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'svg', 'heic']);
const DOC_EXTENSIONS = new Set(['doc', 'docx', 'rtf', 'odt']);
const SLIDE_EXTENSIONS = new Set(['ppt', 'pptx', 'odp', 'key']);
const NOTE_EXTENSIONS = new Set(['txt', 'md', 'markdown']);

export function getFileExtension(filename: string): string {
  const lastDot = filename.lastIndexOf('.');
  if (lastDot <= 0 || lastDot === filename.length - 1) return '';
  return filename.slice(lastDot + 1).toLowerCase();
}

export function detectFileResourceType(filename: string, mimeType: string): ResourceType {
  const mime = mimeType.toLowerCase();
  const ext = getFileExtension(filename);

  if (mime === 'application/pdf' || ext === 'pdf') return 'pdf';
  if (mime.startsWith('image/') || IMAGE_EXTENSIONS.has(ext)) return 'image';
  if (
    mime.includes('presentation') ||
    mime.includes('powerpoint') ||
    SLIDE_EXTENSIONS.has(ext)
  ) {
    return 'presentation';
  }
  if (
    mime.includes('wordprocessingml') ||
    mime === 'application/msword' ||
    DOC_EXTENSIONS.has(ext)
  ) {
    return 'document';
  }
  if (mime === 'text/plain' || mime === 'text/markdown' || NOTE_EXTENSIONS.has(ext)) {
    return 'note';
  }
  return 'document';
}

export function titleFromFilename(filename: string): string {
  const withoutExt = filename.replace(/\.[^/.]+$/, '');
  const cleaned = withoutExt.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned || filename || 'Untitled Resource';
}

export function extractYouTubeVideoId(url: string): string | null {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'youtu.be') {
      const id = parsed.pathname.split('/').filter(Boolean)[0];
      return id || null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
      if (parsed.pathname === '/watch') {
        return parsed.searchParams.get('v');
      }
      const parts = parsed.pathname.split('/').filter(Boolean);
      if (parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live') {
        return parts[1] || null;
      }
    }
    return null;
  } catch {
    return null;
  }
}

export interface ClassifiedUrl {
  normalizedUrl: string;
  resourceType: Extract<ResourceType, 'youtube' | 'chatgpt' | 'gemini' | 'link'>;
  domain: string;
  suggestedTitle: string;
  thumbnailUrl: string | null;
}

export function normalizeUrlInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function classifyExternalUrl(rawUrl: string): ClassifiedUrl {
  const normalizedUrl = normalizeUrlInput(rawUrl);
  const parsed = new URL(normalizedUrl);
  const domain = parsed.hostname.replace(/^www\./i, '').toLowerCase();

  const ytId = extractYouTubeVideoId(normalizedUrl);
  if (ytId || domain.includes('youtube.com') || domain === 'youtu.be') {
    return {
      normalizedUrl,
      resourceType: 'youtube',
      domain,
      suggestedTitle: ytId ? `YouTube Video (${ytId})` : 'YouTube Study Video',
      thumbnailUrl: ytId ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg` : null,
    };
  }

  if (domain === 'chatgpt.com' || domain === 'chat.openai.com') {
    return {
      normalizedUrl,
      resourceType: 'chatgpt',
      domain,
      suggestedTitle: 'ChatGPT Shared Conversation',
      thumbnailUrl: null,
    };
  }

  if (domain === 'gemini.google.com' || domain === 'g.co' || domain === 'bard.google.com') {
    return {
      normalizedUrl,
      resourceType: 'gemini',
      domain,
      suggestedTitle: 'Gemini Shared Conversation',
      thumbnailUrl: null,
    };
  }

  const slug = parsed.pathname
    .split('/')
    .filter(Boolean)
    .pop()
    ?.replace(/[-_]+/g, ' ')
    .trim();

  return {
    normalizedUrl,
    resourceType: 'link',
    domain,
    suggestedTitle: slug ? `${domain} — ${slug}` : domain,
    thumbnailUrl: null,
  };
}

export function formatFileSize(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function getResourceTypeLabel(type: ResourceType): string {
  switch (type) {
    case 'pdf':
      return 'PDF';
    case 'image':
      return 'Image';
    case 'document':
      return 'Document';
    case 'presentation':
      return 'Slides';
    case 'note':
      return 'Text Note';
    case 'youtube':
      return 'YouTube';
    case 'chatgpt':
      return 'ChatGPT Link';
    case 'gemini':
      return 'Gemini Link';
    case 'link':
      return 'Web Link';
  }
}
