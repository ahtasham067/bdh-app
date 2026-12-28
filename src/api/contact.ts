// The contact form (API_CONTRACT "Endpoints the app uses"): POST /api/contact, the website's own form's fields.
import { api, call } from '@/api/client';

export interface ContactMessage {
  name: string;
  email: string;
  subject: string;
  message: string;
}

/** The server's limits, as the website's route checks them. */
export const CONTACT_LIMITS: Record<keyof ContactMessage, number> = { name: 100, email: 254, subject: 150, message: 5000 };

/** Sends the message; the server's words when it is sent. */
export async function sendContactMessage(message: ContactMessage): Promise<string> {
  const data = (await call(api.POST('/api/contact', { body: message }))) as { message?: unknown } | null;
  return typeof data?.message === 'string' && data.message ? data.message : 'Your message has been sent successfully!';
}
