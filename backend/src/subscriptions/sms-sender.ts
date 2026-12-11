/** Sends a text message; a provider is plugged in once one is chosen (the client's QA 04.06). */
export interface SmsSender {
  isConfigured(): boolean;
  send(phoneE164: string, text: string): Promise<void>;
}

export const SMS_SENDER = Symbol('SMS_SENDER');

/** No provider yet: nothing is sent (the notice is kept as skipped). */
export class NoSmsSender implements SmsSender {
  isConfigured(): boolean {
    return false;
  }

  async send(): Promise<void> {
    throw new Error('No SMS provider is configured');
  }
}
