export interface CalculatorHandoff {
  typeId: string | null;
  languageId: string | null;
  sourcePageCount: number | null;
  deliveryHours: number | null;
  urgent: boolean;
}

export interface CalculatorDeliveryParts {
  value: string;
  unit: 'hour' | 'day' | 'week';
}

export function deliveryPartsFromHours(hours: unknown): CalculatorDeliveryParts | null;

export function buildCalculatorOrderHref(input: {
  typeId?: string | null;
  languageId?: string | null;
  sourcePageCount?: number | null;
  deliveryHours?: number | null;
  urgent?: boolean;
}): string;

export function buildLoginHref(orderHref: string): string;

export function parseCalculatorHandoff(
  search: string | null | undefined,
): CalculatorHandoff | null;
