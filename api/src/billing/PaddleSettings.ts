export interface PaddleSettings {
  environment: 'sandbox' | 'production';
  /** Only subscriptions to this product grant Pro; the Paddle account may sell other apps too. */
  proProductId: string | null;
}
