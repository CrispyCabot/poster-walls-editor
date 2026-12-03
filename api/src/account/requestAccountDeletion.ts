import { InvokeCommand, LambdaClient } from '@aws-sdk/client-lambda';
import type { AccountDeletionResult } from './AccountDeletionResult.js';

const REQUESTED_BY = 'poster-walls-editor';

let client: LambdaClient | undefined;

export type RequestAccountDeletion = (sub: string) => Promise<AccountDeletionResult>;

// One attempt only: a retried synchronous invoke could outlive API Gateway's 30 seconds.
export const requestAccountDeletion: RequestAccountDeletion = async (sub) => {
  const functionName = process.env.ACCOUNT_DELETION_FUNCTION;
  if (functionName === undefined || functionName === '') throw new Error('ACCOUNT_DELETION_FUNCTION is not set');
  client ??= new LambdaClient({ maxAttempts: 1 });

  const result = await client.send(
    new InvokeCommand({
      FunctionName: functionName,
      InvocationType: 'RequestResponse',
      Payload: new TextEncoder().encode(JSON.stringify({ sub, requestedBy: REQUESTED_BY })),
    }),
  );
  const body = result.Payload === undefined ? '' : new TextDecoder().decode(result.Payload);
  if (result.FunctionError !== undefined) throw new Error(`account-deletion ${result.FunctionError}: ${body}`);
  return JSON.parse(body) as AccountDeletionResult;
};
