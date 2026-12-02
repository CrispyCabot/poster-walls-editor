/** A browser form POST straight to S3. */
export interface PresignedUpload {
  url: string;
  fields: Record<string, string>;
}
