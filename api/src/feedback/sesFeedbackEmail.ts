import { SESv2Client, SendEmailCommand } from '@aws-sdk/client-sesv2';
import type { SendFeedbackEmail } from './SendFeedbackEmail.js';

let ses: SESv2Client | undefined;

export const sesFeedbackEmail: SendFeedbackEmail = async (request, user) => {
  ses ??= new SESv2Client({});
  const lines = [
    request.message,
    '',
    '---',
    `From: ${request.email}`,
    `Account: ${user === undefined ? 'not signed in' : user.sub}`,
    `Site: ${process.env.WEB_ORIGIN}`,
  ];
  await ses.send(
    new SendEmailCommand({
      FromEmailAddress: String(process.env.FEEDBACK_FROM),
      Destination: { ToAddresses: [String(process.env.FEEDBACK_TO)] },
      ReplyToAddresses: [request.email],
      Content: {
        Simple: {
          Subject: { Data: 'Poster Walls feedback' },
          Body: { Text: { Data: lines.join('\n') } },
        },
      },
    }),
  );
};
