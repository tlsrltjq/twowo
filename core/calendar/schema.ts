import { z } from 'zod';

export const eventTypeSchema = z.enum(['date', 'exercise', 'general']); // BR-2
export type EventType = z.infer<typeof eventTypeSchema>;

export const moodSchema = z.enum(['great', 'good', 'okay', 'bad']);
export type Mood = z.infer<typeof moodSchema>;

/** 'HH:mm'(KST). 없으면 하루 종일이다. */
export const eventTimeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

/** 전날(시각은 휴대폰마다 고른다), 1시간 전(시간이 있는 일정만) */
export const reminderSchema = z.enum(['dayBefore', 'hourBefore']);
export type Reminder = z.infer<typeof reminderSchema>;

const exerciseDataSchema = z.object({
  exerciseType:    z.string().min(1),
  durationMinutes: z.number().int().positive(),
  distanceKm:      z.number().positive().optional(),
  memo:            z.string().optional(),
});

const dateDataSchema = z.object({
  mood:   moodSchema.optional(),
  rating: z.number().int().min(1).max(5).optional(), // BR-4
});

export const calendarEventSchema = z
  .object({
    coupleId:      z.string(),
    createdBy:     z.string(),
    type:          eventTypeSchema,
    title:         z.string().min(1).max(100),
    date:          z.date(),
    endDate:       z.date().optional(),
    time:          eventTimeSchema.nullish(),
    reminders:     z.array(reminderSchema).optional(),
    placeName:     z.string().max(100).optional(),
    placeAddress:  z.string().max(200).optional(),
    memo:          z.string().max(500).optional(),
    tags:          z.array(z.string()).optional(),
    exerciseData:  exerciseDataSchema.optional(),
    dateData:      dateDataSchema.optional(),
  })
  .superRefine((val, ctx) => { // BR-3: exercise 타입이면 exerciseData 필수
    if (val.type === 'exercise' && !val.exerciseData) {
      ctx.addIssue({ code: 'custom', path: ['exerciseData'], message: 'exerciseData is required for exercise events' });
    }
  });

export type CalendarEventInput = z.infer<typeof calendarEventSchema>;

/** 새 일정과 고치기 화면의 입력 */
export const eventFormSchema = z.object({
  title:     z.string().trim().min(1).max(100),
  type:      eventTypeSchema,
  /** 고른 날 'YYYY-MM-DD' */
  day:       z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time:      eventTimeSchema.nullable(),
  placeName: z.string().trim().max(100),
  memo:      z.string().trim().max(500),
  reminders: z.array(reminderSchema),
});
export type EventForm = z.infer<typeof eventFormSchema>;

export interface CalendarEvent extends CalendarEventInput {
  id:        string;
  time:      string | null;
  reminders: Reminder[];
  photoIds:  string[];
  /** 고른 대표 사진. 없으면 마지막 사진을 쓴다(coverOf). */
  coverPhotoId: string | null;
  createdAt: Date;
  updatedAt: Date;
}
