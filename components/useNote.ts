import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

const SHOWN_MS = 2500;

/** 잠깐 보였다 사라지는 한 줄("복사했어요"). 화면을 소리로 읽는 사람에게도 들려준다. */
export function useNote(): [note: string | null, tell: (text: string | null) => void] {
  const [note, tell] = useState<string | null>(null);
  useEffect(() => {
    if (note === null) return;
    AccessibilityInfo.announceForAccessibility(note);
    const timer = setTimeout(() => tell(null), SHOWN_MS);
    return () => clearTimeout(timer);
  }, [note]);
  return [note, tell];
}
