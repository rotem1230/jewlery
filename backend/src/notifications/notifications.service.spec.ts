import { NotificationsService } from './notifications.service';

/** The settings menu's notification switches (images §4): what each one stops. */
describe('NotificationsService: the user preferences decide the e-mail', () => {
  const setup = (preference: Record<string, boolean> | null) => {
    const mail = { send: jest.fn(async () => undefined) };
    const prisma = {
      notification: { create: jest.fn(async (args: { data: unknown }) => args.data), updateMany: jest.fn(async () => ({ count: 0 })) },
      user: { findUnique: jest.fn(async () => ({ email: 'a@b.test' })) },
      userPreference: { findUnique: jest.fn(async () => preference) },
      deviceToken: { findMany: jest.fn(async () => []) },
    };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const service = new NotificationsService(prisma as any, mail as any);
    return { service, mail };
  };
  const flush = () => new Promise<void>((resolve) => setTimeout(() => resolve(), 0));
  const chat = { conversationId: 'c1', designId: 'd1', designTitle: 'Ring', senderName: 'Dana' };

  it('a new chat message is e-mailed unless chat messages are turned off', async () => {
    const on = setup(null);
    await on.service.conversationActivity('u1', chat);
    await flush();
    expect(on.mail.send).toHaveBeenCalledTimes(1);

    const off = setup({ notifyEmailEnabled: true, notifyChatEnabled: false, notifyPushEnabled: true });
    await off.service.conversationActivity('u1', chat);
    await flush();
    expect(off.mail.send).not.toHaveBeenCalled();
  });

  it('chat turned off does not stop other updates; e-mail turned off stops them all', async () => {
    const chatOff = setup({ notifyEmailEnabled: true, notifyChatEnabled: false, notifyPushEnabled: true });
    await chatOff.service.createInApp('u1', 'quote.received', 'A quote', 'You received a quote');
    await flush();
    expect(chatOff.mail.send).toHaveBeenCalledTimes(1);

    const emailOff = setup({ notifyEmailEnabled: false, notifyChatEnabled: true, notifyPushEnabled: true });
    await emailOff.service.createInApp('u1', 'quote.received', 'A quote', 'You received a quote');
    await flush();
    expect(emailOff.mail.send).not.toHaveBeenCalled();
  });
});
