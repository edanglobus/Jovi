// The street's pictures (B673), drawn from design/v4/backgrounds/scenes. The sky stretches; the houses
// keep their size. `no-inline`: Vite would put these small files inside the script.
import housesEvening from "./assets/street-houses-evening.svg?no-inline";
import housesMorning from "./assets/street-houses-morning.svg?no-inline";
import housesNight from "./assets/street-houses-night.svg?no-inline";
import skyEvening from "./assets/street-sky-evening.svg?no-inline";
import skyMorning from "./assets/street-sky-morning.svg?no-inline";
import skyNight from "./assets/street-sky-night.svg?no-inline";

export const streetPictures = {
  morning: { sky: skyMorning, houses: housesMorning },
  evening: { sky: skyEvening, houses: housesEvening },
  night: { sky: skyNight, houses: housesNight },
};
