/** The parts of Expo Router's tab bar props that a press needs. */
interface TabBarParts {
  state: { index: number; routes: readonly { key: string; name: string }[] };
  emitter: {
    emit(event: { type: "tabPress"; target: string; canPreventDefault: true }): {
      defaultPrevented: boolean;
    };
  };
  navigateToTab(routeKey: string): void;
}

/** A press on a tab, as Expo Router's own bar does it: a screen may stop it, the open tab stays. */
export function pressTab({ state, emitter, navigateToTab }: TabBarParts, id: string): void {
  const index = state.routes.findIndex((route) => route.name === id);
  const route = state.routes[index];
  if (!route) return;
  const event = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
  if (index !== state.index && !event.defaultPrevented) navigateToTab(route.key);
}
