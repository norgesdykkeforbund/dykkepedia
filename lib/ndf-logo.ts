export const logoPositions = {
  title: "Under tittelen",
  history: "Etter historien",
  contact: "Ved kontaktinformasjonen",
};
export type LogoPosition = keyof typeof logoPositions;
export const defaultLogoPosition: LogoPosition = "title";

export function isLogoPosition(value: unknown): value is LogoPosition {
  return typeof value === "string" && Object.hasOwn(logoPositions, value);
}
