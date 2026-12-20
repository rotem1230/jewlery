import { randomUUID } from 'crypto';
import { OutboxProcessor } from '../../src/common/outbox/outbox.processor';
import { API, createTestApp, TestApp } from '../utils/test-app';
import { registerVerified } from '../utils/factories';

const INBOX = 'support-inbox@example.test';

/**
 * "Contact and support" (the client's notes of 17.12): a form in the app — name, phone, e-mail and
 * what it is about — that reaches the support mailbox through the server.
 */
describe('POST /support/requests', () => {
  let t: TestApp;
  const body = (over: Record<string, unknown> = {}) => ({
    name: 'דנה לוי',
    phone: '+972501234567',
    email: 'dana@example.test',
    message: 'הטבעת שעיצבתי לא נשמרה',
    ...over,
  });
  const deliver = () => t.app.get(OutboxProcessor).processPending(200);

  beforeAll(async () => {
    t = await createTestApp({ env: { SUPPORT_INBOX: INBOX } });
  });
  afterAll(async () => {
    await t.close();
  });
  beforeEach(async () => {
    // One address sends every request of this file: each test starts with its own budget.
    const limiter = t.app.get((await import('../../src/common/rate-limit/rate-limiter.service')).RateLimiterService) as unknown as {
      memory: Map<string, unknown>;
    };
    limiter.memory.clear();
  });

  it('keeps the request and mails it once to the support mailbox, with every detail in the body', async () => {
    const user = await registerVerified(t);
    const marker = randomUUID();
    const res = await t.http.post(`${API}/support/requests`).set(user.auth).send(body({ message: `תקלה ${marker}` })).expect(201);
    expect(Object.keys(res.body.data)).toEqual(['id']);
    const row = await t.prisma.supportRequest.findUniqueOrThrow({ where: { id: res.body.data.id } });
    expect(row).toMatchObject({ userId: user.id, name: 'דנה לוי', phone: '+972501234567', email: 'dana@example.test' });
    // Suites share the test database. Older batches can be ahead of this request.
    const pending = await t.prisma.outboxEvent.count({ where: { processedAt: null, deadAt: null } });
    for (let offset = 0; offset < pending; offset += 200) {
      await deliver();
      if ((await t.prisma.supportRequest.findUniqueOrThrow({ where: { id: row.id } })).mailedAt) break;
    }
    await deliver();
    const mails = t.mailbox.to(INBOX).filter((mail) => mail.body.includes(marker));
    expect(mails).toHaveLength(1);
    for (const part of ['דנה לוי', '+972501234567', 'dana@example.test']) expect(mails[0].body).toContain(part);
    // What a person typed never reaches a mail header.
    expect(mails[0].subject).not.toContain('דנה');
    expect((await t.prisma.supportRequest.findUniqueOrThrow({ where: { id: row.id } })).mailedAt).not.toBeNull();
  });

  it('works signed out too, with no user on the request', async () => {
    const res = await t.http.post(`${API}/support/requests`).send(body()).expect(201);
    expect((await t.prisma.supportRequest.findUniqueOrThrow({ where: { id: res.body.data.id } })).userId).toBeNull();
  });

  it.each([
    ['no name', { name: ' ' }],
    ['a bad e-mail', { email: 'dana' }],
    ['a phone with letters', { phone: 'call me' }],
    ['an empty message', { message: '   ' }],
    ['a message too long', { message: 'x'.repeat(4001) }],
    ['a user of its own choosing', { userId: randomUUID() }],
  ])('refuses %s', async (_name, over) => {
    await t.http.post(`${API}/support/requests`).send(body(over)).expect(400);
  });

  it('at most five an hour from one place', async () => {
    const codes: number[] = [];
    for (let i = 0; i < 6; i++) codes.push((await t.http.post(`${API}/support/requests`).send(body())).status);
    expect(codes).toEqual([201, 201, 201, 201, 201, 429]);
  });

  it('a name is one line, whatever is in it: no line of the mail is made up', async () => {
    const res = await t.http.post(`${API}/support/requests`).send(body({ name: 'דנה\nדוא״ל: someone@else.test' })).expect(201);
    const row = await t.prisma.supportRequest.findUniqueOrThrow({ where: { id: res.body.data.id } });
    expect(row.name).toBe('דנה דוא״ל: someone@else.test');
  });

  it('a flood from many places does not fill the mailbox', async () => {
    const limiter = t.app.get((await import('../../src/common/rate-limit/rate-limiter.service')).RateLimiterService);
    for (let i = 0; i < 100; i++) await limiter.consume('support:all', 100, 60 * 60 * 1000);
    const refused = await t.http.post(`${API}/support/requests`).send(body()).expect(429);
    expect(refused.body.code).toBe('SUPPORT_LIMIT');
  });

  it('goes with the account when it is deleted', async () => {
    const user = await registerVerified(t);
    const res = await t.http.post(`${API}/support/requests`).set(user.auth).send(body()).expect(201);
    await t.http.delete(`${API}/users/me`).set(user.auth);
    expect(await t.prisma.supportRequest.findUnique({ where: { id: res.body.data.id } })).toBeNull();
    // The mail still waiting has nothing to send, and does not fail for ever.
    await expect(deliver()).resolves.toBeGreaterThan(0);
  });
});
