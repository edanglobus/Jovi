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
/** Something that looks over an edge: it starts at 20%, is cut at 50%, and two hands hang lower. */
export const peek = shape(
  100,
  100,
  '<rect x="25" y="20" width="50" height="30" fill="royalblue"/><rect x="30" y="45" width="10" height="15" rx="5" fill="orange"/><rect x="60" y="45" width="10" height="15" rx="5" fill="orange"/>',
);
/** A figure with room around it. */
export const figure = shape(
  100,
  100,
  '<rect x="25" y="25" width="50" height="45" rx="4" fill="royalblue"/><rect x="35" y="70" width="8" height="20" fill="black"/><rect x="57" y="70" width="8" height="20" fill="black"/>',
);
