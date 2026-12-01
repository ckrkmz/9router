// Shared palette keeps route colors readable in both light and dark themes.
// Enigma palette: amber first, then gold / indigo / teal / pink / blue / lime.
export const MODEL_PALETTE = ["#d97706", "#818cf8", "#2dd4a7", "#e5b33a", "#f472b6", "#60a5fa", "#a3e635"];

export function modelColor(model, models = []) {
  const index = Math.max(0, models.indexOf(model));
  return MODEL_PALETTE[index % MODEL_PALETTE.length];
}
