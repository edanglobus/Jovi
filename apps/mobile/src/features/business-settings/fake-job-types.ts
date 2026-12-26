// Test support: an API that holds the job types of two businesses (B582), for the tests of the Job types
// page. As the real one: an edit makes a new version with a new id, and the old id is not found any more.
import type { JobType, PermissionKey } from "@jovi/shared";
import { bad, fakeRoutes, good, open, type Page, seen, settle } from "../../../test/screen.fake";
import { A, B, member } from "./fake-business";
import { JobTypesScreen } from "./screens/JobTypesScreen";

export { A, B };
export const AC = "0193b6a0-7c00-7000-8000-0000000000a1";
export const WATER = "0193b6a0-7c00-7000-8000-0000000000a2";
export const OWNER: PermissionKey[] = ["business.manage", "team.manage"];
export const OWN = "Each tech's own share";

type Answer = ReturnType<typeof bad>;
type Held = JobType & { percent: number | null };

const held = (id: string, name: string, more: Partial<Held>): Held => ({
  id,
  key: name.toLowerCase().replaceAll(" ", "_"),
  name,
  icon: "wrench",
  durationMinutes: 60,
  priceMinCents: null,
  priceMaxCents: null,
  fields: [],
  percent: null,
  ...more,
});

export function jobTypesApi() {
  const start = () => [
    held(AC, "AC service call", { priceMinCents: 15_000, priceMaxCents: 25_000 }),
    held(WATER, "Water heater repair", { percent: 40 }),
  ];
  const world = {
    types: { [A]: start(), [B]: start() } as Record<string, Held[]>,
    /** This route answers so, and does nothing. */
    refuses: {} as Record<string, Answer | undefined>,
    /** This route does its work, but no answer comes. */
    loses: new Set<string>(),
    /** This route answers once this is over. */
    waits: {} as Record<string, Promise<unknown> | undefined>,
  };
  let made = 0;
  const newId = () => `0193b6a0-7c00-7000-8000-${String(++made).padStart(12, "0")}`;
  const typesOf = (businessId: unknown) => world.types[String(businessId)] ?? [];
  const jobTypeOf = ({ percent: _, ...jobType }: Held): JobType => jobType;
  type Input = Parameters<Parameters<typeof fakeRoutes>[0][string]>[0];

  /** Finds the type of the path, or answers 404. */
  const withType =
    (work: (type: Held, input: Input) => unknown) =>
    (input: Input): unknown => {
      const id = input.params?.jobTypeId;
      const type = typesOf(input.body?.businessId).find((one) => one.id === id);
      return type ? good(work(type, input)) : bad("not_found", 404);
    };
  const routes: Record<string, (input: Input) => unknown> = {
    listJobTypes: ({ query }) => good({ jobTypes: typesOf(query?.businessId).map(jobTypeOf) }),
    listJobTypePercents: ({ query }) =>
      good({
        percents: typesOf(query?.businessId).map(({ id, name, percent }) => ({
          jobTypeId: id,
          name,
          techPercent: percent,
        })),
      }),
    listMembers: () => good({ members: [member("Dani")] }),
    getBusinessSplit: ({ params }) =>
      good({ split: { businessId: params?.businessId, defaultTechPercent: 35 } }),
    addJobType: ({ body }) => {
      const { businessId, name, ...more } = body ?? {};
      const added = held(newId(), String(name), more as Partial<Held>);
      typesOf(businessId).push(added);
      return good({ jobType: jobTypeOf(added) });
    },
    editJobType: withType((type, { body }) => {
      const { businessId: _, ...change } = body ?? {};
      Object.assign(type, change, { id: newId() });
      return { jobType: jobTypeOf(type) };
    }),
    archiveJobType: withType((type, { body }) => {
      const businessId = String(body?.businessId);
      world.types[businessId] = typesOf(businessId).filter((one) => one !== type);
      return { jobType: jobTypeOf(type) };
    }),
    setJobTypePercent: withType((type, { body }) => {
      type.percent = body?.techPercent as number | null;
      return { percent: { jobTypeId: type.id, name: type.name, techPercent: type.percent } };
    }),
  };
  const writes: { id: string; input: Input }[] = [];
  const answer = (id: string) => async (input: Input) => {
    if (!/^(list|get)/.test(id)) writes.push({ id, input });
    await world.waits[id];
    const refusal = world.refuses[id];
    if (refusal) return refusal;
    const done = routes[id]?.(input);
    return world.loses.has(id) ? bad("service_unavailable") : done;
  };
  const api = fakeRoutes(Object.fromEntries(Object.keys(routes).map((id) => [id, answer(id)])));
  return { ...api, world, writes };
}
export type JobTypesApi = ReturnType<typeof jobTypesApi>;

export async function openPage(businessId = A) {
  return open(JobTypesScreen, { businessId });
}

/** What the button with these words was given. */
export const buttonOf = (page: Page, label: string) =>
  page
    .all()
    .find(
      ({ type, props, kids }) =>
        ["Button", "LegacyButton"].includes(type) &&
        (props.label === label || kids.includes(label)),
    )?.props;

/** The sheet as a person reads it: its fields, its share, its Save. */
export function sheetOf(page: Page) {
  const inputs = () => page.parts("Input");
  const input = (what: "name" | "from" | "to") => {
    const label = { name: /^name$/i, from: /lowest|\bfrom\b/i, to: /highest|\bto\b/i }[what];
    return inputs().find((one) => label.test(String(one.label)));
  };
  const share = () => page.parts("ShareChoices")[0];
  return {
    isOpen: () => page.canPress("Save"),
    input,
    values: () => [input("name")?.value, input("from")?.value, input("to")?.value],
    async type(what: "name" | "from" | "to", text: string) {
      const found = input(what);
      if (!found) throw new Error(`no ${what} field: ${page.text()}`);
      (found.onChangeText as (typed: string) => void)(text);
      await settle();
    },
    /** Picks a custom share, `up` over where it starts; null: each tech's own. */
    async pickShare(up: number | null) {
      const found = share();
      if (!found) throw new Error(`no share choices: ${page.text()}`);
      (found.onPick as (choice: string) => void)(up === null ? "follow" : "custom");
      await settle();
      for (let step = 0; step < (up ?? 0); step++) {
        (share()?.onStep as ((by: number) => void) | undefined)?.(1);
        await settle();
      }
    },
    share: () => {
      const { follow, custom } = (share() ?? {}) as {
        follow?: { picked: boolean };
        custom?: { picked: boolean; percent: number };
      };
      if (!follow || !custom) return undefined;
      return custom.picked ? custom.percent : "own";
    },
    save: () => page.press("Save"),
    isSaveOff: () => buttonOf(page, "Save")?.disabled === true,
  };
}

/** The question before Stop offering; undefined: it is not asked. */
export const dialogOf = (page: Page) =>
  page.parts("Dialog").find(({ visible }) => visible !== false) as
    | {
        title: string;
        body: string;
        failed?: string | null;
        main: { label: string };
        second: { label: string; danger?: boolean; onPress: () => void };
        onClose: () => void;
      }
    | undefined;

export const signIn = (businesses: Record<string, PermissionKey[]>) => {
  seen.businesses = businesses;
};
