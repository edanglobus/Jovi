// Door of the estimates feature (B485): the page of a job's estimate and its card on both job pages.
// The parts are required on first render, so a feature tested in node can import this door. It never
// imports a job page: they import it.
import { type ComponentProps, createElement } from "react";
import type * as Card from "./components/EstimateCard";
import type * as Screen from "./screens/EstimateScreen";

export { estimateRoute } from "./routes";

export function EstimateCard(props: ComponentProps<typeof Card.EstimateCard>) {
  const { EstimateCard: card } = require("./components/EstimateCard") as typeof Card;
  return createElement(card, props);
}

export function EstimateScreen(props: ComponentProps<typeof Screen.EstimateScreen>) {
  const { EstimateScreen: screen } = require("./screens/EstimateScreen") as typeof Screen;
  return createElement(screen, props);
}
