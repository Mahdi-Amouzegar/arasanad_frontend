export type ReferenceState = 'open' | 'expired' | 'approved' | 'rejected' | 'failed';

export const REFERENCE_STATES: readonly ReferenceState[];
export const REFERENCE_STATE_LABELS: Readonly<Record<string, string>>;
export const REFERENCE_STATE_TONES: Readonly<Record<string, string>>;
export const REFERENCE_STATE_FILTERS: ReadonlyArray<{ value: string; label: string }>;
export function referenceStateLabel(state: string): string;
export function referenceStateTone(state: string): string;
export const REFERENCE_PURPOSE_LABELS: Readonly<Record<string, string>>;
export function referencePurposeLabel(purpose: string): string;
export function referenceValidityLabel(referenceState: string, hasExpiry: boolean): string;
