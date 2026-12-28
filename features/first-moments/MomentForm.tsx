import { AlignLeft } from 'lucide-react-native';
import { useState } from 'react';

import { keepPhoto, PhotoDraft } from '../../components/form/PhotoSlot';
import { RecordForm } from '../../components/records/RecordForm';
import { useMembers } from '../../core/members';
import { useAuthStore } from '../../core/stores/auth.store';
import { useTodayKST } from '../../core/utils/useToday';
import { FirstMoment, momentSchema, newMomentId, saveMoment, TITLE_MAX } from './index';

/** 새로 적을 때 미리 채워 둘 것. 지난 일정에서 남기면 그 일정의 제목·날짜·대표 사진이다. */
export interface MomentDraft { title: string; date: string; photo?: PhotoDraft; eventId?: string }

interface MomentFormProps {
  moment?: FirstMoment | undefined;
  draft?: MomentDraft | null;
  onSaved: () => void;
  onForm: (state: { dirty: boolean; busy: boolean }) => void;
}

export function MomentForm({ moment, draft, onSaved, onForm }: MomentFormProps) {
  const coupleId = useAuthStore(s => s.coupleId);
  const { me } = useMembers();
  const today = useTodayKST();
  // 일정에서 남기는 것은 그 일정의 ID 를 그대로 쓴다. 두 사람이 함께 남겨도 둘이 되지 않는다(BR-FM9).
  const [{ id, editing }] = useState(() => ({ id: moment?.id ?? draft?.eventId ?? newMomentId(), editing: moment !== undefined }));
  return (
    <RecordForm
      heading={editing ? '고치기' : '처음 남기기'} schema={momentSchema} onSaved={onSaved} onForm={onForm}
      initial={{ title: moment?.title ?? draft?.title ?? '', date: moment?.date ?? draft?.date ?? today, memo: moment?.memo ?? '' }}
      photo={draft?.photo ?? keepPhoto(moment)}
      title={{ name: 'title', label: '제목', placeholder: '무엇을 처음 했어요?', maxLength: TITLE_MAX }} day="date"
      lines={[{ name: 'memo', icon: AlignLeft, label: '메모', maxLength: 100, multiline: true }]}
      required={['title']}
      onSave={(values, photo, changed) => saveMoment(coupleId!, me.uid, id, values, photo, { eventId: draft?.eventId ?? null, changed: editing ? changed : null })}
    />
  );
}
