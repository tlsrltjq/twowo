import { z } from 'zod';

export const moodSchema = z.enum(['great', 'good', 'okay', 'bad']); // BR-4
export type Mood = z.infer<typeof moodSchema>;

export const MOODS: { id: Mood; label: string }[] = [
  { id: 'great', label: '최고' }, { id: 'good', label: '좋음' }, { id: 'okay', label: '보통' }, { id: 'bad', label: '별로' },
];
export const moodLabel = (mood: Mood): string => MOODS.find(m => m.id === mood)?.label ?? '';

/** 새로 쓰는 한 줄의 길이. 예전에 쓴 긴 메모(200자까지)는 그대로 보여 준다. */
export const MEMO_MAX = 60;

export const moodCheckInputSchema = z.object({
  coupleId: z.string().min(1),
  userId:   z.string().min(1),
  mood:     moodSchema,                              // BR-4
  canMeet:  z.boolean(),
  memo:     z.string().trim().max(MEMO_MAX).optional(), // BR-5
});

export type MoodCheckInput = z.infer<typeof moodCheckInputSchema>;

export interface MoodCheck {
  id:        string;   // {coupleId}_{userId}_{YYYY-MM-DD}
  userId:    string;
  date:      string;   // 'YYYY-MM-DD' (KST)
  mood:      Mood;
  canMeet:   boolean;
  memo:      string | null;
  updatedAt: Date;
}
