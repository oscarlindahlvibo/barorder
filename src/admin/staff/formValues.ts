export const optional = (v: string | undefined) => v?.trim() || null;
export function integer(value: string, minimum = 0): number { const n = Number(value); if (!value || !Number.isSafeInteger(n) || n < minimum) throw new Error(`Ange ett heltal som är minst ${minimum}.`); return n; }
