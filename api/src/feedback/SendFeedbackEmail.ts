import type { FeedbackRequest } from '@pwe/shared';
import type { AuthedUser } from '../auth.js';

export type SendFeedbackEmail = (request: FeedbackRequest, user: AuthedUser | undefined) => Promise<void>;
