export interface PaddleSettings {
  environment: 'sandbox' | 'production';
  /** Only subscriptions to this product grant Pro; the Paddle account may sell other apps too. */
  proProductId: string | null;
  /** The only prices a checkout may be opened for. */
  priceIds: string[];
  /** This app's own checkout page, so Paddle's links for its transactions open here rather than at the account's default. */
  checkoutUrl: string;
}
