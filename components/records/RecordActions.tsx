import { Pencil, Trash2 } from 'lucide-react-native';

import { showAlert } from '../../core/utils/alert';
import { haptic } from '../../design-system/haptics';
import { SaveFailed } from '../../design-system/LoadFailed';
import { SheetAction } from '../../design-system/SheetAction';
import { useSubmit } from '../useSubmit';

interface RecordActionsProps {
  /** 지울 때 묻는 말. 예: '이 노래를 지울까요?' */
  question: string;
  note?: string;
  onEdit: () => void;
  /** 지울 수 있는 사람에게만 준다 */
  onDelete?: (() => Promise<unknown>) | undefined;
  onDeleted: () => void;
}

/** 시트 맨 아래의 고치기와 지우기 */
export function RecordActions({ question, note, onEdit, onDelete, onDeleted }: RecordActionsProps) {
  const erase = useSubmit('record-delete', { quiet: true });
  const confirm = () => showAlert(question, note, [
    { text: '그만두기', style: 'cancel' },
    { text: '지우기', style: 'destructive', onPress: () => { haptic.warning(); void erase.submit(onDelete!, onDeleted); } },
  ]);
  return (
    <>
      <SheetAction icon={Pencil} label="고치기" onPress={onEdit} disabled={erase.busy} testID="btn-edit" />
      {onDelete && <SheetAction icon={Trash2} label="지우기" onPress={confirm} busy={erase.busy} danger testID="btn-delete" />}
      {erase.failed && <SaveFailed message="지우지 못했어요. 다시 눌러 주세요" />}
    </>
  );
}
