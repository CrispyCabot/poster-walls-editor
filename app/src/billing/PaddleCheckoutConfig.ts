export interface PaddleCheckoutConfig {
  environment: 'sandbox' | 'production';
  clientToken: string;
  monthlyPriceId: string;
  yearlyPriceId: string;
}
