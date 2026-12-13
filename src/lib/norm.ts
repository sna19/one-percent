/**
 * Words to compare: lower case, ё as е; Hebrew without niqqud and geresh (צ׳יפס = צ'יפס = ציפס) and with the final
 * letters as the ordinary ones, so a word typed halfway still matches.
 */
const FINAL: Record<string, string> = { ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ' };
export const norm = (s: string) =>
	s
		.toLowerCase()
		.replace(/[\u0591-\u05C7]/g, '')
		.replace(/ё/g, 'е')
		.replace(/[ךםןףץ]/g, (c) => FINAL[c])
		.replace(/['"`’׳״]/g, '')
		.replace(/[^\p{L}\p{N}%]+/gu, ' ')
		.trim();
