import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { localDb } from '../../db/indexedDb';
import type { QuickSavePrefill } from './QuickSaveModal';

interface ShareTargetHandlerProps {
  onPrefillQuickSave: (prefill: QuickSavePrefill) => void;
}

export function ShareTargetHandler({ onPrefillQuickSave }: ShareTargetHandlerProps) {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;

    void (async () => {
      const handoffId = searchParams.get('handoff');
      if (handoffId) {
        const all = await localDb.listShareHandoffs();
        const match = all.find((h) => h.id === handoffId);
        if (match && active) {
          const files = match.files.map(
            (f) => new File([f.blob], f.name, { type: f.type }),
          );
          const urlCandidate = match.url || (match.text && /^https?:\/\//i.test(match.text.trim()) ? match.text.trim() : '');
          onPrefillQuickSave({
            tab: files.length > 0 ? 'file' : urlCandidate ? 'link' : 'note',
            files,
            url: urlCandidate || undefined,
            title: match.title || undefined,
            noteContent: !files.length && !urlCandidate ? match.text : undefined,
          });
          await localDb.deleteShareHandoff(match.id);
        }
      } else {
        const title = searchParams.get('title') || '';
        const text = searchParams.get('text') || '';
        const url = searchParams.get('url') || (/^https?:\/\//i.test(text.trim()) ? text.trim() : '');
        if ((title || text || url) && active) {
          onPrefillQuickSave({
            tab: url ? 'link' : 'note',
            url: url || undefined,
            title: title || undefined,
            noteContent: !url ? text : undefined,
          });
        }
      }

      if (active) {
        navigate('/', { replace: true });
      }
    })();

    return () => {
      active = false;
    };
  }, [navigate, onPrefillQuickSave, searchParams]);

  return (
    <div className="sv-glass rounded-2xl p-8 text-center text-sm text-[var(--sv-text-secondary)]">
      Preparing shared study material...
    </div>
  );
}
