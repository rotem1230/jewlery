import { Injectable } from '@nestjs/common';
import { ContentPageStatus, Prisma } from '@prisma/client';

type Tx = Prisma.TransactionClient;

/** The CMS page holding the terms of use and privacy policy; Hebrew is the binding text. */
export const TERMS_SLUG = 'tos';
export const TERMS_LOCALE = 'he';

export type ConsentSource =
  | 'signup'
  | 'signup_older_app'
  | 'oauth_signup'
  | 'preferences'
  | 'checkout'
  | 'change_plan'
  | 'publish'
  | 'jeweler_handoff'
  | 'studio_render'
  | 'terms_update'
  | 'terms_notice';

/** What the sign-up screen sends: the terms box (required), the version shown, the marketing box. */
export type SignupConsent = { acceptTerms?: boolean; termsVersion?: number; marketingConsent?: boolean };

/** Where a decision was made from (kept as evidence with it). */
export type ConsentContext = { ip?: string | null; userAgent?: string | null };

const MAX_USER_AGENT = 300;

/**
 * Evidence of what each user agreed to (click-wrap): the terms of use and privacy policy, with the
 * version accepted, and — separately, as the anti-spam law asks — marketing messages. Every call
 * runs inside the caller's transaction, so an account is never created without its consent rows.
 */
@Injectable()
export class ConsentsService {
  /** The binding CMS revision sets the minimum age at the same time it takes effect. */
  adultTerms(db: Tx) {
    return db.contentPage.findFirst({
      where: { slug: TERMS_SLUG, locale: TERMS_LOCALE, status: ContentPageStatus.PUBLISHED, body: { path: ['minimumAge'], equals: 18 } },
      orderBy: { version: 'desc' },
      select: { version: true },
    });
  }

  /** At sign-up: the terms (accepted: the app does not let an account be created otherwise) and the marketing choice. */
  async recordSignup(tx: Tx, userId: string, consent: SignupConsent, source: ConsentSource, context: ConsentContext): Promise<void> {
    const documentVersion = await this.termsVersion(tx, consent.termsVersion);
    const marketing = consent.marketingConsent === true;
    const where = whereFrom(context);
    await tx.userConsent.createMany({
      data: [
        { userId, kind: 'TERMS', granted: true, documentVersion, source, ...where },
        { userId, kind: 'MARKETING', granted: marketing, documentVersion: null, source, ...where },
      ],
    });
    if (marketing) {
      await tx.userPreference.upsert({
        where: { userId },
        create: { userId, notifyMarketingEnabled: true },
        update: { notifyMarketingEnabled: true },
      });
    }
  }

  /** A change of the marketing choice made later (the preferences screen). */
  async recordMarketing(tx: Tx, userId: string, granted: boolean, source: ConsentSource, context: ConsentContext = {}): Promise<void> {
    await tx.userConsent.create({ data: { userId, kind: 'MARKETING', granted, documentVersion: null, source, ...whereFrom(context) } });
  }

  /**
   * A decision about one thing (the client's QA 04.03, 03.01, 05.03): the three purchase declarations
   * for a plan (PURCHASE), the gallery licence for a design version (GALLERY_LICENSE), handing a design
   * to a jeweler (JEWELER_HANDOFF), sending one photo of oneself to the AI provider (AI_BODY_PHOTO, the
   * client's notes of 17.12; the subject is the creation). Kept with the terms version in force, the time and where from.
   */
  async recordDecision(
    tx: Tx,
    userId: string,
    decision: { kind: 'PURCHASE' | 'GALLERY_LICENSE' | 'JEWELER_HANDOFF' | 'AI_BODY_PHOTO'; subject: string; subjectVersion?: number | null; source: ConsentSource },
    context: ConsentContext = {},
  ): Promise<void> {
    const documentVersion = await this.termsVersion(tx, undefined);
    await tx.userConsent.create({
      data: {
        userId,
        kind: decision.kind,
        granted: true,
        documentVersion,
        source: decision.source,
        subject: decision.subject,
        subjectVersion: decision.subjectVersion ?? null,
        ...whereFrom(context),
      },
    });
  }

  /**
   * Where the user stands with the terms (the client's QA 01.04, message 09.46): the version in
   * force and the last one they accepted; told of a newer version, or asked to accept it again when
   * a version since requires it.
   */
  async termsStatus(db: Tx, userId: string) {
    // Every version ever published (older ones are archived when a newer one is published): one
    // since the user's that required acceptance asks for it again.
    const published = await db.contentPage.findMany({
      where: { slug: TERMS_SLUG, locale: TERMS_LOCALE, status: { in: [ContentPageStatus.PUBLISHED, ContentPageStatus.ARCHIVED] }, publishedAt: { not: null } },
      select: { version: true, publishedAt: true, requiresAcceptance: true, changeSummary: true, status: true },
      orderBy: [{ version: 'desc' }],
    });
    // The version in force: the highest published (versions are numbered in order; see admin-cms).
    const current = published.find((page) => page.status === ContentPageStatus.PUBLISHED);
    const accepted = await db.userConsent.findFirst({
      where: { userId, kind: 'TERMS', granted: true, documentVersion: { not: null } },
      orderBy: [{ documentVersion: 'desc' }],
      select: { documentVersion: true },
    });
    const acceptedVersion = accepted?.documentVersion ?? null;
    if (!current) {
      return { currentVersion: null, acceptedVersion, publishedAt: null, changeSummary: null, mustAccept: false, notice: false };
    }
    const behind = acceptedVersion === null || acceptedVersion < current.version;
    const mustAccept =
      behind &&
      published.some((page) => page.requiresAcceptance && page.version <= current.version && (acceptedVersion === null || page.version > acceptedVersion));
    return {
      currentVersion: current.version,
      acceptedVersion,
      publishedAt: current.publishedAt,
      changeSummary: current.changeSummary,
      mustAccept,
      notice: behind && !mustAccept,
    };
  }

  /** The user accepts (or, told of it, acknowledges) the version in force; only that version. */
  async acceptCurrentTerms(db: Tx, userId: string, version: number, context: ConsentContext): Promise<boolean> {
    const status = await this.termsStatus(db, userId);
    if (status.currentVersion === null || version !== status.currentVersion) return false;
    // Already accepted: kept once.
    if (status.acceptedVersion === version) return true;
    await db.userConsent.create({
      data: {
        userId,
        kind: 'TERMS',
        granted: true,
        documentVersion: version,
        source: status.mustAccept ? 'terms_update' : 'terms_notice',
        ...whereFrom(context),
      },
    });
    return true;
  }

  /**
   * The version accepted: the one the app showed when it is a published version, otherwise the
   * version published now (an older app sends none). Null only when no terms are published.
   */
  private async termsVersion(tx: Tx, shown: number | undefined): Promise<number | null> {
    const published = await tx.contentPage.findMany({
      where: { slug: TERMS_SLUG, locale: TERMS_LOCALE, status: ContentPageStatus.PUBLISHED },
      select: { version: true },
      orderBy: [{ version: 'desc' }],
    });
    if (shown !== undefined && published.some((page) => page.version === shown)) return shown;
    return published[0]?.version ?? null;
  }
}

function whereFrom(context: ConsentContext): { ip: string | null; userAgent: string | null } {
  return { ip: context.ip || null, userAgent: context.userAgent ? context.userAgent.slice(0, MAX_USER_AGENT) : null };
}
