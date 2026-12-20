// Partes leves da etiqueta, sem a biblioteca de PDF: a tela do painel carrega isto logo de início.

/** Dados de uma etiqueta (já editados no painel). */
export type LabelData = {
  key: string; number: number;
  name: string; street: string; district: string; city: string; phone: string; reference: string;
};

export const instagramUrl = (handle: string) => `https://instagram.com/${handle.replace(/^@/, "").trim()}`;
