import { JWKS_PROVIDER } from '../../src/auth/oauth/jwks.provider';
import { holdInTransaction, waitForLockWaiters } from '../utils/db-locks';
import { API, createTestApp, TestApp } from '../utils/test-app';
import { nowSeconds, TestIdentityProvider } from '../utils/oauth';

const GOOGLE_CLIENT = 'google-client-test.apps.googleusercontent.com';
const APPLE_CLIENT = 'com.malinvosky.app';
/** A new account is created only with the terms accepted (the app's sign-up checkbox). */
const SIGN_UP = { acceptTerms: true };

async function enableOauth(t: TestApp) {
  await t.prisma.featureFlag.upsert({
    where: { key: 'phase3_oauth' },
    update: { enabled: true, rolloutPct: 100 },
    create: { key: 'phase3_oauth', enabled: true, rolloutPct: 100 },
  });
}

function googleClaims(extra: Record<string, unknown> = {}) {
  const sub = `g-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return {
    iss: 'https://accounts.google.com',
    aud: GOOGLE_CLIENT,
    sub,
    email: `${sub}@gmail.test`,
    email_verified: true,
    iat: nowSeconds(),
    exp: nowSeconds() + 600,
    ...extra,
  };
}

function appleClaims(extra: Record<string, unknown> = {}) {
  return {
    iss: 'https://appleid.apple.com',
    aud: APPLE_CLIENT,
    sub: `a-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    iat: nowSeconds(),
    exp: nowSeconds() + 600,
    ...extra,
  };
}

/**
 * Regressions: OAuth skipped the audience check when client ids were not configured (any
 * Google token for any app was accepted), Apple tokens never expired, and a client-supplied
 * e-mail was stored as verified when the token carried none.
 */
describe('OAuth sign-in', () => {
  const idp = new TestIdentityProvider();
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp({
      env: { GOOGLE_CLIENT_ID: GOOGLE_CLIENT, APPLE_CLIENT_ID: APPLE_CLIENT },
      configure: (b) => b.overrideProvider(JWKS_PROVIDER).useValue({ getKeys: async () => [idp.jwk] }),
    });
    await enableOauth(t);
  });

  afterAll(async () => {
    await t.close();
  });

  it('signs in with a valid Google token and keeps the account linked by subject', async () => {
    const claims = googleClaims();
    const first = await t.http.post(`${API}/auth/oauth/google`).send({ ...SIGN_UP, idToken: idp.sign(claims) }).expect(201);
    expect(first.body.data.user.email).toBe(claims.email);
    const second = await t.http.post(`${API}/auth/oauth/google`).send({ ...SIGN_UP, idToken: idp.sign(claims) }).expect(201);
    expect(second.body.data.user.id).toBe(first.body.data.user.id);
  });

  it('requires an adult birth date and the binding terms on social signup only', async () => {
    const version = 999;
    const page = await t.prisma.contentPage.create({
      data: { version, slug: 'tos', locale: 'he', status: 'PUBLISHED', title: '18+', body: { minimumAge: 18 }, publishedAt: new Date(), requiresAcceptance: true },
    });
    try {
      const idToken = idp.sign(googleClaims());
      const signup = (fields: object) => t.http.post(API + '/auth/oauth/google').send({ idToken, ...SIGN_UP, termsVersion: version, ...fields });
      await signup({}).expect(400);
      await signup({ birthDate: (new Date().getUTCFullYear() - 16) + '-01-01' }).expect(403);
      await signup({ birthDate: '1990-01-01', termsVersion: 1 }).expect(400);
      const created = await signup({ birthDate: '1990-01-01' }).expect(201);
      const account = await t.prisma.user.findUniqueOrThrow({ where: { id: created.body.data.user.id } });
      expect(account.birthDate?.toISOString().slice(0, 10)).toBe('1990-01-01');
      await t.http.post(API + '/auth/oauth/google').send({ idToken }).expect(201);
    } finally {
      await t.prisma.contentPage.delete({ where: { id: page.id } });
    }
  });

  it('rejects a Google token issued for another application', async () => {
    const token = idp.sign(googleClaims({ aud: 'another-app.apps.googleusercontent.com' }));
    await t.http.post(`${API}/auth/oauth/google`).send({ ...SIGN_UP, idToken: token }).expect(401);
  });

  it('rejects a token from an unexpected issuer', async () => {
    const token = idp.sign(googleClaims({ iss: 'https://evil.example' }));
    await t.http.post(`${API}/auth/oauth/google`).send({ ...SIGN_UP, idToken: token }).expect(401);
  });

  it('rejects an expired Apple token', async () => {
    const token = idp.sign(appleClaims({ iat: nowSeconds() - 7200, exp: nowSeconds() - 3600 }));
    await t.http.post(`${API}/auth/oauth/apple`).send({ ...SIGN_UP, idToken: token }).expect(401);
  });

  it('rejects a token signed by an unknown key', async () => {
    const stranger = new TestIdentityProvider(idp.kid);
    await t.http.post(`${API}/auth/oauth/google`).send({ ...SIGN_UP, idToken: stranger.sign(googleClaims()) }).expect(401);
  });

  it('never trusts an e-mail supplied by the client', async () => {
    const claims = googleClaims({ email: undefined, email_verified: undefined });
    const res = await t.http
      .post(`${API}/auth/oauth/google`)
      .send({ ...SIGN_UP, idToken: idp.sign(claims), email: 'victim@corp.test' })
      .expect(201);
    expect(res.body.data.user.email).not.toBe('victim@corp.test');
    expect(await t.prisma.user.count({ where: { email: 'victim@corp.test' } })).toBe(0);
  });

  it('does not adopt a provider e-mail that the provider has not verified', async () => {
    const claims = googleClaims({ email: 'unverified@corp.test', email_verified: false });
    const res = await t.http.post(`${API}/auth/oauth/google`).send({ ...SIGN_UP, idToken: idp.sign(claims) }).expect(201);
    expect(res.body.data.user.email).not.toBe('unverified@corp.test');
  });

  it('rejects a token issued to an app that is not ours (authorized party)', async () => {
    const token = idp.sign(googleClaims({ azp: 'someone-elses-app.apps.googleusercontent.com' }));
    await t.http.post(`${API}/auth/oauth/google`).send({ ...SIGN_UP, idToken: token }).expect(401);
  });

  it('accepts a token whose authorized party is one of our apps', async () => {
    const token = idp.sign(googleClaims({ azp: GOOGLE_CLIENT }));
    await t.http.post(`${API}/auth/oauth/google`).send({ ...SIGN_UP, idToken: token }).expect(201);
  });

  it('an e-mail taken by a password sign-up at the same moment answers 409 EMAIL_EXISTS', async () => {
    const claims = googleClaims();
    const held = await holdInTransaction(t, (tx) =>
      tx.user.create({
        data: { email: claims.email, passwordHash: 'x', roles: ['DESIGNER'], activeRole: 'DESIGNER' },
      }),
    );
    const signingIn = t.http
      .post(`${API}/auth/oauth/google`)
      .send({ ...SIGN_UP, idToken: idp.sign(claims) })
      .then((res) => res);
    await waitForLockWaiters(t, 1);
    await held.release();

    const res = await signingIn;
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('EMAIL_EXISTS');
  });

  it('an old unverified account linked to the identity is activated only by a provider-verified e-mail', async () => {
    const sub = `g-legacy-${Date.now()}`;
    const email = `${sub}@gmail.test`;
    const legacy = await t.prisma.user.create({
      data: {
        email,
        authProvider: 'GOOGLE',
        authProviderSub: sub,
        roles: ['DESIGNER'],
        activeRole: 'DESIGNER',
        status: 'PENDING_VERIFICATION',
      },
    });

    const unverified = idp.sign(googleClaims({ sub, email, email_verified: false }));
    const refused = await t.http.post(`${API}/auth/oauth/google`).send({ ...SIGN_UP, idToken: unverified }).expect(403);
    expect(refused.body.code).toBe('EMAIL_NOT_VERIFIED');

    await t.http.post(`${API}/auth/oauth/google`).send({ ...SIGN_UP, idToken: idp.sign(googleClaims({ sub, email })) }).expect(201);
    const row = await t.prisma.user.findUniqueOrThrow({ where: { id: legacy.id } });
    expect(row.status).toBe('ACTIVE');
    expect(row.emailVerifiedAt).not.toBeNull();
  });

  describe('the terms of use', () => {
    it('a new account needs them accepted: without that nothing is created (TERMS_REQUIRED)', async () => {
      const claims = appleClaims();
      const res = await t.http.post(`${API}/auth/oauth/apple`).send({ idToken: idp.sign(claims) }).expect(403);
      expect(res.body.code).toBe('TERMS_REQUIRED');
      expect(await t.prisma.user.count({ where: { authProviderSub: claims.sub } })).toBe(0);
    });

    it('with them, the version accepted and the marketing choice are recorded with the account', async () => {
      const claims = appleClaims();
      const res = await t.http
        .post(`${API}/auth/oauth/apple`)
        .set('User-Agent', 'MalinvoskyApp/1.0')
        .send({ idToken: idp.sign(claims), acceptTerms: true, termsVersion: 1, marketingConsent: true })
        .expect(201);
      const consents = await t.prisma.userConsent.findMany({ where: { userId: res.body.data.user.id }, orderBy: { kind: 'asc' } });
      expect(consents.map((row) => [row.kind, row.granted, row.documentVersion, row.source])).toEqual([
        ['MARKETING', true, null, 'oauth_signup'],
        ['TERMS', true, 1, 'oauth_signup'],
      ]);
      expect(consents[1].userAgent).toBe('MalinvoskyApp/1.0');
    });

    it('an existing account signs in without them, and nothing new is recorded', async () => {
      const claims = googleClaims();
      const first = await t.http.post(`${API}/auth/oauth/google`).send({ ...SIGN_UP, idToken: idp.sign(claims) }).expect(201);
      const before = await t.prisma.userConsent.count({ where: { userId: first.body.data.user.id } });
      await t.http.post(`${API}/auth/oauth/google`).send({ idToken: idp.sign(claims) }).expect(201);
      expect(await t.prisma.userConsent.count({ where: { userId: first.body.data.user.id } })).toBe(before);
    });
  });
});

describe('OAuth signing-key rotation', () => {
  const idp = new TestIdentityProvider('kid-current');
  const rotated = new TestIdentityProvider('kid-next');
  const fetches: boolean[] = [];
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp({
      env: { GOOGLE_CLIENT_ID: GOOGLE_CLIENT, APPLE_CLIENT_ID: APPLE_CLIENT },
      configure: (b) =>
        b.overrideProvider(JWKS_PROVIDER).useValue({
          getKeys: async (_uri: string, forceRefresh?: boolean) => {
            fetches.push(Boolean(forceRefresh));
            return forceRefresh ? [idp.jwk, rotated.jwk] : [idp.jwk];
          },
        }),
    });
    await enableOauth(t);
  });

  afterAll(async () => {
    await t.close();
  });

  it('picks up a newly published key, but made-up key ids cannot force a refetch on every request', async () => {
    await t.http.post(`${API}/auth/oauth/google`).send({ ...SIGN_UP, idToken: rotated.sign(googleClaims()) }).expect(201);
    const forcedBefore = fetches.filter(Boolean).length;
    for (let i = 0; i < 5; i += 1) {
      const forged = idp.sign(googleClaims(), { kid: `made-up-${i}` });
      await t.http.post(`${API}/auth/oauth/google`).send({ ...SIGN_UP, idToken: forged }).expect(401);
    }
    expect(fetches.filter(Boolean).length).toBe(forcedBefore);
  });
});

describe('OAuth sign-in without configured client ids', () => {
  const idp = new TestIdentityProvider();
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp({
      env: { GOOGLE_CLIENT_ID: '', APPLE_CLIENT_ID: '' },
      configure: (b) => b.overrideProvider(JWKS_PROVIDER).useValue({ getKeys: async () => [idp.jwk] }),
    });
    await enableOauth(t);
  });

  afterAll(async () => {
    await t.close();
  });

  it('fails closed instead of skipping the audience check', async () => {
    const token = idp.sign({
      iss: 'https://accounts.google.com',
      aud: 'any-app.apps.googleusercontent.com',
      sub: 'g-fail-closed',
      iat: nowSeconds(),
      exp: nowSeconds() + 600,
    });
    const res = await t.http.post(`${API}/auth/oauth/google`).send({ ...SIGN_UP, idToken: token }).expect(503);
    expect(res.body.code).toBe('OAUTH_NOT_CONFIGURED');
  });
});

/**
 * Google Sign-In on Android/iOS issues ID tokens whose audience is the WEB client id and whose
 * authorized party (azp) is the native app's own client id: GOOGLE_CLIENT_ID must list all of them.
 */
describe('OAuth sign-in from the native apps', () => {
  const WEB = 'web-client.apps.googleusercontent.com';
  const ANDROID = 'android-client.apps.googleusercontent.com';
  const idp = new TestIdentityProvider();

  async function appWith(clientIds: string) {
    const app = await createTestApp({
      env: { GOOGLE_CLIENT_ID: clientIds },
      configure: (b) => b.overrideProvider(JWKS_PROVIDER).useValue({ getKeys: async () => [idp.jwk] }),
    });
    await enableOauth(app);
    return app;
  }

  it('accepts a token for the web client id issued to our Android app when both ids are configured', async () => {
    const t = await appWith(`${WEB},${ANDROID}`);
    try {
      const token = idp.sign(googleClaims({ aud: WEB, azp: ANDROID }));
      await t.http.post(`${API}/auth/oauth/google`).send({ ...SIGN_UP, idToken: token }).expect(201);
    } finally {
      await t.close();
    }
  });

  it('refuses it when only the web client id is configured (the app id must be listed too)', async () => {
    const t = await appWith(WEB);
    try {
      const token = idp.sign(googleClaims({ aud: WEB, azp: ANDROID }));
      await t.http.post(`${API}/auth/oauth/google`).send({ ...SIGN_UP, idToken: token }).expect(401);
    } finally {
      await t.close();
    }
  });
});
