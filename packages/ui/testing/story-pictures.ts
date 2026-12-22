// Story pictures. Plain shapes stand in for the app's own pictures.
const shape = (width: number, height: number, inside: string) => ({
  uri: `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">${inside}</svg>`,
  )}`,
});
export const mark = shape(36, 36, '<rect width="36" height="36" fill="royalblue"/>');
export const phone = shape(
  438,
  924,
  '<rect width="438" height="924" rx="66" fill="black"/><rect x="11" y="11" width="416" height="902" rx="56" fill="white"/>',
);
