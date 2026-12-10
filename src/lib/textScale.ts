import { StyleSheet, type StyleProp, type TextStyle } from 'react-native';

/** Text at least this big is already easy to read, so it grows only a little. */
const LARGE_TEXT = 28;
const LARGE_TEXT_MAX_SCALE = 1.1;

/** Enlarges a text style's font size and line height by `scale`, leaving everything else as it is. */
export function scaleTextStyle<S extends TextStyle>(style: StyleProp<S>, scale: number): StyleProp<S> {
  if (scale === 1) return style;
  const flat = StyleSheet.flatten(style) as S | undefined;
  if (!flat || typeof flat.fontSize !== 'number') return style;
  // Big headings and scores would otherwise break mid-word on a phone.
  const k = flat.fontSize >= LARGE_TEXT ? Math.min(scale, LARGE_TEXT_MAX_SCALE) : scale;
  return {
    ...flat,
    fontSize: flat.fontSize * k,
    ...(typeof flat.lineHeight === 'number' ? { lineHeight: flat.lineHeight * k } : null),
  };
}
