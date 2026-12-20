/**
 * نقطهٔ ورود واحد نظام آیکن آراسند.
 * مصرف‌کنندگان دامنه‌ای باید کلید معنایی (`IconSemanticKey`) را از
 * `ICON_SEMANTICS` به `<Icon semantic="..." />` بدهند.
 */
export {
  ICON_SEMANTICS,
  ICON_SEMANTIC_KEYS,
  semanticDefinition,
  type IconCategory,
  type IconSemanticKey,
  type IconTone,
  type SemanticIconDefinition,
} from './semantics';
export {
  LEGACY_ICON_MAP,
  LEGACY_ICON_NAMES,
  resolveIconGlyph,
  type LegacyIconName,
} from './legacy';
export { TABLER_OUTLINE, type TablerOutlineName } from './tabler-outline';
export { TABLER_FILLED, type TablerFilledName } from './tabler-filled';
