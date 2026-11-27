import {
  Atom,
  BookOpen,
  Cpu,
  FileImage,
  FileSpreadsheet,
  FileText,
  Globe,
  Layers,
  Link2,
  MessageSquare,
  Presentation,
  Sparkles,
  Video,
} from 'lucide-react';
import type { ResourceType, SubjectIconId } from '../../types/models';

export const SUBJECT_ICON_OPTIONS: Array<{ id: SubjectIconId; label: string }> = [
  { id: 'code', label: 'Code / Java' },
  { id: 'database', label: 'Database / DBMS' },
  { id: 'sigma', label: 'Mathematics' },
  { id: 'network', label: 'DSA / Networks' },
  { id: 'book', label: 'Literature / Theory' },
  { id: 'cpu', label: 'OS / Hardware' },
  { id: 'atom', label: 'Physics / Science' },
  { id: 'globe', label: 'Web / Cloud' },
  { id: 'layers', label: 'Architecture' },
  { id: 'sparkles', label: 'AI / Electives' },
];

export function SubjectIcon({
  icon,
  className = 'h-7 w-7',
  style,
}: {
  icon: SubjectIconId;
  className?: string;
  style?: React.CSSProperties;
}) {
  // Custom sculpted duotone SVGs for signature subjects (Java/Code, DBMS, Math, DSA)
  if (icon === 'code') {
    return (
      <svg viewBox="0 0 36 36" className={className} style={style} fill="none">
        {/* Steam plumes */}
        <path d="M12 7C11.5 9 13.5 10.5 13 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        <path d="M17 5C16.5 7.5 18.5 9 18 11.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M22 7C21.5 9 23.5 10.5 23 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        {/* Cup body */}
        <path d="M8 14H25V23C25 26.5 22 29 16.5 29C11 29 8 26.5 8 23V14Z" fill="currentColor" fillOpacity="0.32" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
        {/* Cup handle */}
        <path d="M25 16H27C29 16 30.5 17.5 30.5 19.5C30.5 21.5 29 23 27 23H24.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        {/* Saucer */}
        <path d="M6 31H27" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    );
  }

  if (icon === 'database') {
    return (
      <svg viewBox="0 0 36 36" className={className} style={style} fill="none">
        <ellipse cx="18" cy="8.5" rx="12" ry="4.5" fill="currentColor" fillOpacity="0.45" stroke="currentColor" strokeWidth="2.2" />
        <path d="M6 8.5V16C6 18.5 11.4 20.5 18 20.5C24.6 20.5 30 18.5 30 16V8.5" stroke="currentColor" strokeWidth="2.2" />
        <path d="M6 16V23.5C6 26 11.4 28 18 28C24.6 28 30 26 30 23.5V16" stroke="currentColor" strokeWidth="2.2" />
        <path d="M6 23.5V30C6 32.5 11.4 34.5 18 34.5C24.6 34.5 30 32.5 30 30V23.5" fill="currentColor" fillOpacity="0.25" stroke="currentColor" strokeWidth="2.2" />
      </svg>
    );
  }

  if (icon === 'sigma') {
    return (
      <svg viewBox="0 0 36 36" className={className} style={style} fill="none">
        <rect x="4" y="4" width="28" height="28" rx="8" fill="currentColor" fillOpacity="0.18" />
        <path
          d="M26 9H11L19 18L11 27H26"
          stroke="currentColor"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <line x1="11" y1="9" x2="26" y2="9" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" />
        <line x1="11" y1="27" x2="26" y2="27" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" />
      </svg>
    );
  }

  if (icon === 'network') {
    return (
      <svg viewBox="0 0 36 36" className={className} style={style} fill="none">
        <path d="M18 9L9 22M18 9L27 22M9 22L18 29M27 22L18 29M9 22H27" stroke="currentColor" strokeWidth="2.2" strokeOpacity="0.75" strokeLinecap="round" />
        <circle cx="18" cy="9" r="4.2" fill="currentColor" />
        <circle cx="9" cy="22" r="3.8" fill="currentColor" />
        <circle cx="27" cy="22" r="3.8" fill="currentColor" />
        <circle cx="18" cy="29" r="3.8" fill="currentColor" />
      </svg>
    );
  }

  switch (icon) {
    case 'book':
      return <BookOpen className={className} style={style} />;
    case 'cpu':
      return <Cpu className={className} style={style} />;
    case 'atom':
      return <Atom className={className} style={style} />;
    case 'globe':
      return <Globe className={className} style={style} />;
    case 'layers':
      return <Layers className={className} style={style} />;
    case 'sparkles':
      return <Sparkles className={className} style={style} />;
  }
}

export function ResourceTypeIcon({
  type,
  className = 'h-4 w-4',
}: {
  type: ResourceType;
  className?: string;
}) {
  switch (type) {
    case 'pdf':
      return <FileText className={`${className} text-rose-400`} />;
    case 'image':
      return <FileImage className={`${className} text-sky-400`} />;
    case 'document':
      return <FileSpreadsheet className={`${className} text-indigo-400`} />;
    case 'presentation':
      return <Presentation className={`${className} text-amber-400`} />;
    case 'note':
      return <FileText className={`${className} text-emerald-400`} />;
    case 'youtube':
      return <Video className={`${className} text-red-400`} />;
    case 'chatgpt':
      return <MessageSquare className={`${className} text-teal-400`} />;
    case 'gemini':
      return <Sparkles className={`${className} text-violet-400`} />;
    case 'link':
      return <Link2 className={`${className} text-cyan-400`} />;
  }
}
