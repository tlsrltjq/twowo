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
/** waiting: 차례나 연결을 기다림 · sending: 올리는 중 */
interface OutgoingPhoto extends Common { kind: 'photo'; photo: PickedPhoto; status: 'waiting' | 'sending' | 'failed' }
interface OutgoingText extends Common { kind: 'text'; text: string; status: 'sending' | 'failed' }
export type Outgoing = OutgoingPhoto | OutgoingText;

/**
 * 아직 대화에 오르지 않은 내 것(최신순): 보내지 못한 말, 올리는 중이거나 연결을 기다리는 사진. 앱을 끄면 사라진다.
 * 처음 보내는 말은 Firestore 가 바로 대화에 넣어 주므로 실패했을 때만 여기에 온다.
 */
export function useOutbox(coupleId: string | null, uid: string | null, messages: Message[]) {
  const offline = useOffline();
  const owner = `${coupleId}/${uid}`;
  // 사진을 고르거나 올리는 사이에도 바뀌므로, 기다렸다 이어 가는 일은 그때의 값을 여기서 읽는다.
  const now = useRef({ coupleId, uid, owner, offline });
  now.current = { coupleId, uid, owner, offline };
  const [all, setAll] = useState<Outgoing[]>([]);
  /** 보내는 중인 말의 ID. 화면이 다시 그려지기 전에 두 번 눌러도 한 번만 보낸다. */
  const flying = useRef(new Set<string>());

  const items = useMemo(() => {
    const shown = new Set(messages.map(m => m.id));
    // 이어져 있으면 차례를 기다리는 사진도 보내는 중으로 보인다
    return all.filter(o => o.owner === owner && !shown.has(o.id)).map((o): Outgoing => (o.kind === 'photo' && o.status === 'waiting' && !offline ? { ...o, status: 'sending' } : o));
  }, [all, owner, messages, offline]);
  // 서버가 받은 것은 잊는다. 보내는 중인 말은 거절될 수 있어 아직 두고 본다.
  useEffect(() => {
    const saved = new Set(messages.filter(m => !m.pending).map(m => m.id));
    setAll(prev => (prev.some(o => saved.has(o.id)) ? prev.filter(o => !saved.has(o.id)) : prev));
  }, [messages]);

  const mark = useCallback((id: string, status: Outgoing['status']) => setAll(prev => prev.map(o => (o.id === id ? { ...o, status } as Outgoing : o))), []);

  // ── 말 ──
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

  // ── 사진 ──
  /** 올릴 사진. 고른 순서대로 한 장씩 올린다. */
  const queue = useRef<OutgoingPhoto[]>([]);
  const uploading = useRef(false);
  /** 지금 올리는 사진을 시작한 뒤로 끊긴 적이 있다 */
  const wasCut = useRef(false);
  useEffect(() => { if (offline) wasCut.current = true; }, [offline]);

  const upload = useCallback(async () => {
    if (uploading.current || now.current.offline) return;
    uploading.current = true;
    let [sent, failed] = [0, 0];
    while (queue.current[0] && !now.current.offline) {
      const next = queue.current[0];
      const { coupleId, uid, owner } = now.current;
      if (coupleId && uid && next.owner === owner) {
        wasCut.current = false;
        mark(next.id, 'sending');
        try {
          await sendImageMessage(coupleId, uid, next.photo, next.id);
          sent++;
        } catch (error) {
          console.error('[chat] 사진을 보내지 못했어요', error);
          if (now.current.offline || wasCut.current) { mark(next.id, 'waiting'); continue; } // 끊겨서 못 보낸 것은 맨 앞에 두었다가 이어지면 여기부터
          mark(next.id, 'failed');
          failed++;
        }
      }
      queue.current = queue.current.filter(o => o.id !== next.id);
    }
    uploading.current = false;
    if (failed > 0 || queue.current.length > 0) haptic.warning();
    else if (sent > 0) haptic.success();
  }, [mark]);
  useBackOnline(() => { void upload(); });

  // ── 화면에서 부르는 것 ──
  /** 보낸 말의 ID. 이 말이 목록에 오르면 맨 아래로 간다. */
  const sendText = useCallback((text: string): string | null => {
    if (!coupleId) return null;
    const id = newMessageId(coupleId);
    say(id, text);
    return id;
  }, [coupleId, say]);

  /** 보낸 사진 가운데 맨 아래에 오는 것의 ID */
  const sendPhotos = useCallback((picked: PickedPhoto[]): string | null => {
    if (!coupleId) return null;
    const photos = picked.map((photo): OutgoingPhoto => ({ id: newMessageId(coupleId), owner, kind: 'photo', photo, status: 'waiting' }));
    setAll(prev => [...[...photos].reverse(), ...prev]);
    queue.current = [...queue.current, ...photos];
    void upload();
    return photos.at(-1)?.id ?? null;
  }, [coupleId, owner, upload]);

  const resend = useCallback((item: Outgoing) => {
    if (item.kind === 'text') { mark(item.id, 'sending'); say(item.id, item.text); return; }
    if (queue.current.some(o => o.id === item.id)) return;
    mark(item.id, 'waiting');
    queue.current = [...queue.current, item];
    void upload();
  }, [mark, say, upload]);

  const drop = useCallback((id: string) => {
    queue.current = queue.current.filter(o => o.id !== id);
    setAll(prev => prev.filter(o => o.id !== id));
  }, []);

  return { items, sendText, sendPhotos, resend, drop };
}
