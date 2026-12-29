import { useCallback, useEffect, useRef, useState } from 'react';

import { showAlert } from '../../core/utils/alert';

export interface RecordSheet<P> {
  mode: 'view' | 'form' | null;
  /** 보고 있거나 고치는 것. 새로 적는 중이면 null */
  id: string | null;
  /** 새로 적을 때 미리 채워 둘 것 */
  prefill: P | null;
  view: (id: string) => void;
  add: (prefill?: P) => void;
  edit: () => void;
  close: () => void;
  /** 폼이 알려 준다: 처음과 달라졌는지, 저장하는 중인지 */
  onForm: (state: { dirty: boolean; busy: boolean }) => void;
  /** <Sheet> 에 그대로 넘긴다 */
  sheet: { visible: boolean; onClose: () => void; locked: boolean };
}

/** 누르면 올라오는 시트 하나로 보기와 고치기를 오간다. 쓰던 것이 있으면 닫기 전에 묻는다. ids 에서 사라지면(상대가 지움) 닫는다. */
export function useRecordSheet<P = never>(ids: string[] | undefined): RecordSheet<P> {
  const [open, setOpen] = useState<{ mode: 'view' | 'form'; id: string | null; prefill: P | null } | null>(null);
  const [form, setForm] = useState({ dirty: false, busy: false });
  const close = useCallback(() => setOpen(null), []);
  const asking = useRef(false);
  // 닫힌 폼은 시트가 다 내려갈 때까지 살아 있어 뒤늦게 상태를 알려 온다. 폼을 연 동안의 것만 믿는다.
  const { dirty, busy } = open?.mode === 'form' ? form : { dirty: false, busy: false };

  const gone = open?.mode === 'view' && ids !== undefined && !ids.includes(open.id!);
  useEffect(() => { if (gone) close(); }, [gone, close]);

  const askClose = () => {
    if (!dirty) { close(); return; }
    if (asking.current) return;
    asking.current = true;
    const answered = (then?: () => void) => () => { asking.current = false; then?.(); };
    showAlert('쓰던 내용을 버릴까요?', undefined, [
      { text: '계속 쓰기', style: 'cancel', onPress: answered() },
      { text: '버리기', style: 'destructive', onPress: answered(close) },
    ]);
  };

  return {
    mode: open?.mode ?? null, id: open?.id ?? null, prefill: open?.prefill ?? null, close,
    view: useCallback((id: string) => setOpen({ mode: 'view', id, prefill: null }), []),
    add:  useCallback((prefill?: P) => setOpen({ mode: 'form', id: null, prefill: prefill ?? null }), []),
    edit: useCallback(() => setOpen(prev => prev && { ...prev, mode: 'form' }), []),
    onForm: setForm,
    sheet: { visible: open !== null, onClose: askClose, locked: busy },
  };
}
