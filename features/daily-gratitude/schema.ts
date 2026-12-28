import { z } from 'zod';

export const MESSAGE_MAX = 100;

export const gratitudeInputSchema = z.object({
  coupleId: z.string().min(1),
  userId:   z.string().min(1),
  message:  z.string().trim().min(1).max(MESSAGE_MAX), // BR-3
});

export type GratitudeInput = z.infer<typeof gratitudeInputSchema>;

export interface GratitudeEntry {
  id:        string;  // {coupleId}_{userId}_{YYYY-MM-DD}
  userId:    string;
  date:      string;  // 'YYYY-MM-DD' (KST)
  message:   string;
  updatedAt: Date;
}
