import * as Haptics from 'expo-haptics';

/** 햅틱은 뜻이 있을 때만, 정해진 종류로 낸다. 언제 무엇을 내는지는 docs/specs/redesign.md 의 "햅틱" 표. */
export const haptic = {
  /** 칩·스위치·날짜를 고름 */
  select:  () => { void Haptics.selectionAsync(); },
  /** 하트를 남김, 빙고 칸을 채움 */
  light:   () => { void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); },
  /** 저장·보내기·올리기가 끝남, 빙고 줄 완성, "둘 다 좋아" */
  success: () => { void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); },
  /** 저장하지 못함, 지우기를 확정함 */
  warning: () => { void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning); },
};
