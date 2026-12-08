export const ruleMessages: Record<string, string> = {
  H_TEAMREQ: 'Funktionären måste vara antagen till eventet.', H_AGE: 'Ålderskravet är inte uppfyllt eller födelsedatum saknas.',
  H_AVAIL: 'Passet saknar full tillgänglighet eller överlappar tid då personen inte kan.', H_OVERLAP: 'Personen har redan ett överlappande ordinarie pass.',
  H_REST: 'Vilan mellan passen är för kort.', H_MAXCOUNT: 'Maximal bemanning eller antal reserver är uppnått.',
  H_MINCOUNT: 'Minst ett pass saknar minimibemanning.', H_SKILL: 'Bemanningen saknar en obligatorisk kompetens.',
  S_PREF: 'Tillgängligheten är obesvarad eller personen kan bara vid behov.',
};
export function ruleText(code: string): string { return `${ruleMessages[code] ?? 'Okänd schemaregel – kontakta systemansvarig.'} (${code})`; }
export function errorText(error: unknown): string {
  const e = error as { message?: string; code?: string } | null;
  const rules = Object.keys(ruleMessages).filter(code => e?.message?.includes(code));
  if (rules.length) return rules.map(ruleText).join(' ');
  if (e?.code === '42501') return 'Åtgärden nekades. Kontrollera din behörighet och att passet är aktuellt.';
  if (e?.code === '23505') return 'Posten finns redan. Läs om vyn innan du försöker igen.';
  if (e?.code === '23503') return 'En kopplad post saknas eller används. Läs om vyn.';
  if (e?.code === '55000') return 'Personalliggaren är arkiverad eller skrivskyddad.';
  if (e?.code === '23514') return `Uppgifterna kunde inte sparas: ${e.message ?? 'kontrollera värdena.'}`;
  if (error instanceof Error && !e?.code && !(error instanceof TypeError)) return error.message;
  return 'Åtgärden kunde inte genomföras. Kontrollera anslutning och behörighet och försök igen.';
}
