import { ForbiddenException } from '@nestjs/common';

/** The client's QA 01.05: no account under 14; 14–17 with a parent's approval; 18 an adult. */
export const MIN_AGE = 14;
export const ADULT_AGE = 18;

/** The parts of the app a parent approves (message 09.06: the tools alone are not the gallery or jewelers). */
export const GUARDIAN_SCOPES = ['USE', 'GALLERY', 'JEWELERS'] as const;
export type GuardianScope = (typeof GUARDIAN_SCOPES)[number];

export type AgeStatus = 'ADULT' | 'MINOR_PENDING' | 'MINOR_APPROVED' | 'UNKNOWN';

type AgedUser = { birthDate: Date | null; guardianScopes?: string[] | null };

/** Whole years from `birthDate` to `now` (UTC dates). */
export function ageOn(birthDate: Date, now: Date = new Date()): number {
  let age = now.getUTCFullYear() - birthDate.getUTCFullYear();
  const before = now.getUTCMonth() < birthDate.getUTCMonth() || (now.getUTCMonth() === birthDate.getUTCMonth() && now.getUTCDate() < birthDate.getUTCDate());
  if (before) age -= 1;
  return age;
}

/** An adult; a minor waiting for the parent, or approved; or no birth date given (an older account). */
export function ageStatus(user: AgedUser, now: Date = new Date()): AgeStatus {
  if (!user.birthDate) return 'UNKNOWN';
  if (ageOn(user.birthDate, now) >= ADULT_AGE) return 'ADULT';
  return (user.guardianScopes ?? []).includes('USE') ? 'MINOR_APPROVED' : 'MINOR_PENDING';
}

/** A minor without the parent's approval for `scope` is refused (an adult, or an unknown age, is not). */
export function assertGuardianScope(user: AgedUser, scope: GuardianScope): void {
  const status = ageStatus(user);
  if (status !== 'MINOR_PENDING' && status !== 'MINOR_APPROVED') return;
  if ((user.guardianScopes ?? []).includes(scope)) return;
  throw new ForbiddenException({
    success: false,
    message: 'This needs a parent or guardian approval',
    code: 'GUARDIAN_APPROVAL_REQUIRED',
    scope,
  });
}

/** A minor whose parent has not approved `scope` (an adult, or an unknown age, is not). */
export function isMinorWithout(user: AgedUser, scope: GuardianScope): boolean {
  const status = ageStatus(user);
  return (status === 'MINOR_PENDING' || status === 'MINOR_APPROVED') && !(user.guardianScopes ?? []).includes(scope);
}

/** A minor never buys (message 09.28): a parent buys for them. */
export function assertNotMinor(user: AgedUser): void {
  const status = ageStatus(user);
  if (status === 'MINOR_PENDING' || status === 'MINOR_APPROVED') {
    throw new ForbiddenException({ success: false, message: 'Purchases are made by an adult', code: 'MINOR_CANNOT_PURCHASE' });
  }
}

/** A photo of a minor is never sent to the AI provider, a parent's approval or not (the client's notes of 17.12). */
export function assertAdultPhoto(user: AgedUser): void {
  const status = ageStatus(user);
  if (status === 'MINOR_PENDING' || status === 'MINOR_APPROVED') {
    throw new ForbiddenException({ success: false, message: 'AI pictures on a photo are for adults only', code: 'AI_PHOTO_ADULTS_ONLY' });
  }
}

/** A birth date as given (YYYY-MM-DD), or null when it is not one. */
export function parseBirthDate(value: unknown, now: Date = new Date()): Date | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value || date > now) return null;
  if (ageOn(date, now) > 120) return null;
  return date;
}
