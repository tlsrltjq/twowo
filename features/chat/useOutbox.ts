import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { PickedPhoto } from '../../core/photos/pick';
import { useBackOnline, useOffline } from '../../core/utils/useOffline';
import { haptic } from '../../design-system/haptics';
import { Message, newMessageId, sendImageMessage, sendMessage } from './index';

interface Common {
  /** 보내고 나면 그대로 메시지의 ID 가 된다. 다시 보내도 둘이 되지 않고 목록의 자리도 그대로다. */
  id: string;
  /** 쓴 사람과 커플. 바뀐 뒤에는 보여 주지도 다시 보내지도 않는다. */
  owner: string;
}
interface OutgoingPhoto extends Common { kind: 'photo'; photo: PickedPhoto; status: 'sending' | 'waiting' | 'failed' }
interface OutgoingText extends Common { kind: 'text'; text: string; status: 'sending' | 'failed' }
export type Outgoing = OutgoingPhoto | OutgoingText;

/**
 * 아직 대화에 오르지 않은 내 것(최신순): 보내지 못한 말, 올리는 중이거나 연결을 기다리는 사진. 앱을 끄면 사라진다.
 * 처음 보내는 말은 Firestore 가 바로 대화에 넣어 주므로 실패했을 때만 여기에 온다.
 */
export function useOutbox(coupleId: string | null, uid: string | null, messages: Message[]) {
  const offline = useOffline();
  const cut = useRef(offline);
  cut.current = offline;
  const [all, setAll] = useState<Outgoing[]>([]);
  /** 보내는 중인 ID. 화면이 다시 그려지기 전에 두 번 눌러도 한 번만 보낸다. */
  const flying = useRef(new Set<string>());
  const line = useRef(Promise.resolve());
  const owner = `${coupleId}/${uid}`;

  const items = useMemo(() => {
    const shown = new Set(messages.map(m => m.id));
    return all.filter(o => o.owner === owner && !shown.has(o.id));
  }, [all, owner, messages]);
  // 서버가 받은 것은 잊는다. 보내는 중인 말은 거절될 수 있어 아직 두고 본다.
  useEffect(() => {
    const saved = new Set(messages.filter(m => !m.pending).map(m => m.id));
    setAll(prev => (prev.some(o => saved.has(o.id)) ? prev.filter(o => !saved.has(o.id)) : prev));
  }, [messages]);

  const mark = useCallback((id: string, status: Outgoing['status']) => setAll(prev => prev.map(o => (o.id === id ? { ...o, status } as Outgoing : o))), []);
  const drop = useCallback((id: string) => setAll(prev => prev.filter(o => o.id !== id)), []);

  const say = useCallback((id: string, text: string) => {
    if (!coupleId || !uid || flying.current.has(id)) return;
    flying.current.add(id);
    sendMessage(coupleId, uid, text, id).then(
      () => { if (!offline) haptic.success(); }, // 끊긴 동안 쓴 말은 한참 뒤에 갈 수 있어 울리지 않는다
      error => {
        console.error('[chat] 말을 보내지 못했어요', error);
        haptic.warning();
        setAll(prev => [{ id, owner, kind: 'text', text, status: 'failed' }, ...prev.filter(o => o.id !== id)]);
      },
    ).finally(() => { flying.current.delete(id); });
  }, [coupleId, uid, owner, offline]);

  /** 고른 순서대로 한 장씩 올린다. 앞에서 올리던 것이 있으면 그 뒤에 선다. */
  const upload = useCallback((photos: OutgoingPhoto[]) => {
    const next = photos.filter(({ id }) => !flying.current.has(id));
    if (!coupleId || !uid || next.length === 0) return;
    next.forEach(({ id }) => { flying.current.add(id); mark(id, 'sending'); });
    line.current = line.current.then(async () => {
      let sent = 0;
      for (const { id, photo } of next) {
        try { await sendImageMessage(coupleId, uid, photo, id); sent++; }
        catch (error) { console.error('[chat] 사진을 보내지 못했어요', error); mark(id, cut.current ? 'waiting' : 'failed'); }
        finally { flying.current.delete(id); }
      }
      if (sent === next.length) haptic.success(); else haptic.warning();
    });
  }, [coupleId, uid, mark]);

  const sendText = useCallback((text: string) => { if (coupleId) say(newMessageId(coupleId), text); }, [coupleId, say]);

  const sendPhotos = useCallback((picked: PickedPhoto[]) => {
    if (!coupleId) return;
    const photos = picked.map((photo): OutgoingPhoto => ({ id: newMessageId(coupleId), owner, kind: 'photo', photo, status: 'waiting' }));
    setAll(prev => [...[...photos].reverse(), ...prev]);
    if (!offline) upload(photos);
  }, [coupleId, owner, offline, upload]);

  useBackOnline(() => upload(items.filter(o => o.kind === 'photo' && o.status === 'waiting').reverse() as OutgoingPhoto[]));

  const resend = useCallback((item: Outgoing) => {
    if (item.kind === 'text') { mark(item.id, 'sending'); say(item.id, item.text); }
    else if (offline) mark(item.id, 'waiting');
    else upload([item]);
  }, [mark, say, offline, upload]);

  return { items, sendText, sendPhotos, resend, drop };
}
