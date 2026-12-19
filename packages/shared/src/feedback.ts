import { z } from 'zod';

export const FEEDBACK_MESSAGE_MAX = 4000;

export const FeedbackRequestSchema = z.object({
  email: z.email().max(254),
  message: z.string().trim().min(1).max(FEEDBACK_MESSAGE_MAX),
});
export type FeedbackRequest = z.infer<typeof FeedbackRequestSchema>;
