import { useEffect, useRef, useState } from 'react';

import { useSubmit } from './useSubmit';

/**
 * 하루에 하나 적고 고치는 글(한 마디, 고마움)의 입력. saved 는 서버에 닿은 내 글이다.
 * 저장하지 못했다고 한 글이 뒤늦게 닿으면(useAttempt) 저장한 것으로 친다. 그사이 고쳐 적은 글이 있으면 고치는 중으로 이어 간다.
 */
export function useDailyText(name: string, saved: string | null, save: (text: string) => Promise<unknown>) {
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState(false);
  const { busy, failed, submit, clear } = useSubmit(name);
  const tried = useRef('');

  const stop = () => { setEditing(false); setDraft(''); clear(); };
  const landed = failed && saved === tried.current;
  useEffect(() => {
    if (!landed) return;
    if (draft.trim() === saved) stop();
    else { setEditing(true); clear(); }
  }, [landed]); // eslint-disable-line react-hooks/exhaustive-deps -- 닿은 순간에 한 번만 본다

  return {
    draft, setDraft, editing, busy, failed, stop,
    start: (text: string) => { clear(); setDraft(text); setEditing(true); },
    send: () => {
      const text = draft.trim();
      if (!text) return;
      tried.current = text;
      void submit(() => save(text), stop);
    },
  };
}
