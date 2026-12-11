import { API, createTestApp, TestApp } from '../utils/test-app';
import { createPublishedDesign, createPublishedJeweler, createQuote, registerVerified } from '../utils/factories';

/**
 * Safety in the chat (the client's QA 05.08; messages 09.25, 09.44): a participant reports a
 * conversation (kept for review) and blocks the other side — no messages either way and no new
 * conversation between them until unblocked. Only participants report or block.
 */
describe('chat: report and block', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(async () => {
    await t.close();
  });

  async function scenario() {
    const designer = await registerVerified(t);
    const design = await createPublishedDesign(t, designer);
    const jeweler = await createPublishedJeweler(t);
    const chat = await t.http.post(`${API}/conversations`).set(jeweler.auth).send({ designId: design.id, participantUserIds: [designer.id] }).expect(201);
    return { designer, jeweler, design, conversationId: chat.body.data.id as string };
  }
  const say = (who: { auth: Record<string, string> }, id: string, body = 'שלום') =>
    t.http.post(`${API}/conversations/${id}/messages`).set(who.auth).send({ type: 'TEXT', body });

  it('a participant reports the conversation; it is kept for review; an outsider cannot', async () => {
    const { designer, jeweler, conversationId } = await scenario();
    await t.http.post(`${API}/conversations/${conversationId}/report`).set(designer.auth).send({ reason: 'ספאם' }).expect(201);
    const kept = await t.prisma.chatReport.findMany({ where: { conversationId } });
    expect(kept).toHaveLength(1);
    expect(kept[0]).toMatchObject({ reporterUserId: designer.id, reportedUserId: jeweler.id, reason: 'ספאם', reviewedAt: null });
    const outsider = await registerVerified(t);
    await t.http.post(`${API}/conversations/${conversationId}/report`).set(outsider.auth).send({}).expect(403);
  });

  it('blocking stops messages both ways and new conversations; unblocking opens them again', async () => {
    const { designer, jeweler, conversationId } = await scenario();
    await say(jeweler, conversationId).expect(201);
    await t.http.post(`${API}/conversations/${conversationId}/block`).set(designer.auth).expect(201);
    // Twice: still one block.
    await t.http.post(`${API}/conversations/${conversationId}/block`).set(designer.auth).expect(201);
    expect(await t.prisma.userBlock.count({ where: { blockerUserId: designer.id, blockedUserId: jeweler.id } })).toBe(1);

    const mine = await t.http.get(`${API}/conversations/${conversationId}`).set(designer.auth).expect(200);
    expect(mine.body.data.blockedByMe).toBe(true);
    expect((await say(jeweler, conversationId).expect(403)).body.code).toBe('BLOCKED');
    expect((await say(designer, conversationId).expect(403)).body.code).toBe('BLOCKED');
    // The jeweler cannot open another conversation with the designer.
    const another = await createPublishedDesign(t, designer);
    const fresh = await t.http.post(`${API}/conversations`).set(jeweler.auth).send({ designId: another.id, participantUserIds: [designer.id] }).expect(403);
    expect(fresh.body.code).toBe('BLOCKED');

    await t.http.delete(`${API}/conversations/${conversationId}/block`).set(designer.auth).expect(200);
    await say(jeweler, conversationId).expect(201);
    const after = await t.http.get(`${API}/conversations/${conversationId}`).set(designer.auth).expect(200);
    expect(after.body.data.blockedByMe).toBe(false);
  });

  it('only a participant blocks', async () => {
    const { conversationId } = await scenario();
    const outsider = await registerVerified(t);
    await t.http.post(`${API}/conversations/${conversationId}/block`).set(outsider.auth).expect(403);
  });

  it('a block also stops quotes, and requests to the jeweler who was blocked or who blocked', async () => {
    const { designer, jeweler, design, conversationId } = await scenario();
    await t.http.post(`${API}/conversations/${conversationId}/block`).set(designer.auth).expect(201);
    const quote = await t.http
      .post(`${API}/quotes`)
      .set(jeweler.auth)
      .send({ conversationId, designId: design.id, materialsCost: 100, laborCost: 50, etaBusinessDays: 10 })
      .expect(403);
    expect(quote.body.code).toBe('BLOCKED');
    const request = await t.http
      .post(`${API}/atelier/requests`)
      .set(designer.auth)
      .send({ designId: design.id, mode: 'TARGETED', handoffConsent: true, targetJewelerProfileIds: [jeweler.profileId] })
      .expect(403);
    expect(request.body.code).toBe('BLOCKED');
    // Unblocked: quotes again.
    await t.http.delete(`${API}/conversations/${conversationId}/block`).set(designer.auth).expect(200);
    await createQuote(t, jeweler, conversationId, design.id);
  });
});
