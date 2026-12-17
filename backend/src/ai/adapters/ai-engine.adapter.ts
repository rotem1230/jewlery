import type { DesignChoices } from '../design-choices';

export type AiGenerateRequest = {
  prompt: string;
  itemCode: string;
  /** The designer's inspiration picture: when present the new picture is made from it. */
  image?: { bytes: Buffer; mimeType: string };
  /** What the design is made of (metal, stones, setting…): the picture follows it. */
  choices?: DesignChoices;
  /**
   * The design worn (the client's notes of 17.12): `image` is the designer's own photo, and this a
   * picture of their design; the new picture is the photo with that piece on.
   */
  piece?: { bytes: Buffer; mimeType: string };
};

export type AiPicture = { bytes: Buffer; mimeType: string };

export type AiGenerateResult = {
  /** The generated inspiration picture. */
  image: Buffer;
  mimeType: string;
  providerRef: string;
};

/** Boundary for the image-generation provider of the inspiration step (PRD 5.4 step 7). */
export interface AiEngineAdapter {
  /** Whether a provider is configured; without one generation is refused up front. */
  isConfigured(): boolean;
  generate(request: AiGenerateRequest): Promise<AiGenerateResult>;
  /** A picture of `description` as one solid black shape on white, for a personal element. */
  silhouette(description: string): Promise<AiGenerateResult>;
  /** What a piece in a picture is made of, as JSON of the given schema (checked by the caller). */
  describe(request: { prompt: string; itemCode: string; image: AiPicture; schema: Record<string, unknown> }): Promise<{ answer: unknown; providerRef: string }>;
}

export const AI_ENGINE_ADAPTER = Symbol('AI_ENGINE_ADAPTER');
