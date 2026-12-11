import { API, createTestApp, TestApp } from '../utils/test-app';
import { createDraftDesign, registerVerified } from '../utils/factories';

/**
 * QA 07.07 (the privacy screen: view, correct, withdraw consent, delete) and the client's settings
 * menu (images §4): the user reads their preferences and what is kept about them.
 */
describe('my preferences and what is kept about me', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(async () => {
    await t.close();
  });

  it('preferences read back as saved; none saved yet: the defaults', async () => {
    const user = await registerVerified(t);
    const defaults = await t.http.get(`${API}/users/me/preferences`).set(user.auth).expect(200);
    expect(defaults.body.data).toMatchObject({
      locale: 'he',
      preferredSizeStandard: null,
      notifyPushEnabled: true,
      notifyEmailEnabled: true,
      notifyChatEnabled: true,
      notifyMarketingEnabled: false,
    });
    await t.http.patch(`${API}/users/me/preferences`).set(user.auth).send({ notifyChatEnabled: false, preferredSizeStandard: 'US', locale: 'en' }).expect(200);
    const saved = await t.http.get(`${API}/users/me/preferences`).set(user.auth).expect(200);
    expect(saved.body.data).toMatchObject({ notifyChatEnabled: false, preferredSizeStandard: 'US', locale: 'en' });
    await t.http.get(`${API}/users/me/preferences`).expect(401);
  });

  it('what is kept: the account, its consents and how many designs, chats and subscriptions; never the password', async () => {
    const user = await registerVerified(t);
    await createDraftDesign(t, user);
    await createDraftDesign(t, user);
    const res = await t.http.get(`${API}/users/me/data`).set(user.auth).expect(200);
    const data = res.body.data;
    expect(data.account).toMatchObject({ id: user.id, email: user.email, firstName: 'Test', lastName: 'User' });
    expect(JSON.stringify(data)).not.toContain('passwordHash');
    expect(data.counts).toMatchObject({ designs: 2, conversations: 0, subscriptions: 0 });
    expect(data.consents).toEqual(expect.arrayContaining([expect.objectContaining({ kind: 'TERMS' })]));
    expect(data.preferences).toMatchObject({ locale: 'he' });
    await t.http.get(`${API}/users/me/data`).expect(401);
  });
});
