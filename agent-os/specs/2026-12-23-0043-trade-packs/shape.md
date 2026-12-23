# Shape: trade packs for six more trades (B471)

Rows B471 and B488. Parent spec, approved by Edan on 2026-12-22:
`../2026-12-22-2340-setup-and-business-settings` (steps 1 and 4, "Trade packs (B471)"). Pictures:
`design/v4/onboarding/web-setup-1-trade.png`, `web-setup-3-jobs-and-prices.png`,
`web-setup-4-techs-and-share.png`.

Today: one pack (locksmith), and Get started's first step counts only after a save.

## The packs

Data only, one file per trade in `packages/shared/src/trade-packs/`, same shape as `locksmith.ts`. No
prices, no custom fields. Durations are starting guesses the owner can change. Order: most common first.
Every filled pack ends with Other (`other`, `wrench`, 60), as the locksmith pack does.

`tradePackKeys`, in the order of step 1: `locksmith`, `plumbing`, `electrical`, `heating_and_air`,
`garage_doors`, `appliance_repair`, `other`.

A pack gets an `icon`, for the trade's tile in step 1. The locksmith pack only gains this icon.

| Pack               | Name             | Icon       |
| ------------------ | ---------------- | ---------- |
| `locksmith`        | Locksmith        | `key`      |
| `plumbing`         | Plumbing         | `droplets` |
| `electrical`       | Electrical       | `zap`      |
| `heating_and_air`  | Heating and air  | `air-vent` |
| `garage_doors`     | Garage doors     | `garage`   |
| `appliance_repair` | Appliance repair | `washer`   |
| `other`            | Something else   | `more`     |

### Plumbing (names and order from the picture)

| Key                | Name             | Icon       | Minutes |
| ------------------ | ---------------- | ---------- | ------- |
| `drain_cleaning`   | Drain cleaning   | `droplets` | 60      |
| `leak_repair`      | Leak repair      | `droplets` | 90      |
| `water_heater`     | Water heater     | `flame`    | 120     |
| `toilet_repair`    | Toilet repair    | `toilet`   | 60      |
| `faucet_or_sink`   | Faucet or sink   | `faucet`   | 60      |
| `sewer_line`       | Sewer line       | `wrench`   | 180     |
| `garbage_disposal` | Garbage disposal | `wrench`   | 60      |

### Electrical

| Key                | Name             | Icon        | Minutes |
| ------------------ | ---------------- | ----------- | ------- |
| `outlet_or_switch` | Outlet or switch | `plug`      | 60      |
| `light_fixture`    | Light fixture    | `lightbulb` | 60      |
| `breaker_repair`   | Breaker repair   | `zap`       | 60      |
| `power_loss`       | Power loss       | `zap`       | 90      |
| `ceiling_fan`      | Ceiling fan      | `fan`       | 90      |
| `wiring`           | Wiring           | `plug`      | 180     |
| `panel_upgrade`    | Panel upgrade    | `zap`       | 480     |
| `ev_charger`       | EV charger       | `car`       | 240     |

### Heating and air

| Key              | Name           | Icon          | Minutes |
| ---------------- | -------------- | ------------- | ------- |
| `ac_repair`      | AC repair      | `snowflake`   | 90      |
| `heating_repair` | Heating repair | `flame`       | 90      |
| `tune_up`        | Tune-up        | `wrench`      | 60      |
| `thermostat`     | Thermostat     | `thermometer` | 60      |
| `refrigerant`    | Refrigerant    | `snowflake`   | 60      |
| `duct_work`      | Duct work      | `air-vent`    | 180     |
| `system_install` | System install | `air-vent`    | 480     |

### Garage doors

| Key                  | Name               | Icon     | Minutes |
| -------------------- | ------------------ | -------- | ------- |
| `spring_replacement` | Spring replacement | `garage` | 60      |
| `opener_repair`      | Opener repair      | `garage` | 60      |
| `door_off_track`     | Door off track     | `garage` | 90      |
| `cable_or_roller`    | Cable or roller    | `garage` | 60      |
| `opener_install`     | Opener install     | `garage` | 120     |
| `panel_replacement`  | Panel replacement  | `garage` | 120     |
| `new_door`           | New door           | `garage` | 240     |
| `tune_up`            | Tune-up            | `wrench` | 45      |

### Appliance repair

| Key             | Name          | Icon        | Minutes |
| --------------- | ------------- | ----------- | ------- |
| `refrigerator`  | Refrigerator  | `fridge`    | 90      |
| `washer`        | Washer        | `washer`    | 60      |
| `dryer`         | Dryer         | `washer`    | 60      |
| `dishwasher`    | Dishwasher    | `droplets`  | 60      |
| `oven_or_stove` | Oven or stove | `stove`     | 60      |
| `microwave`     | Microwave     | `microwave` | 60      |
| `ice_maker`     | Ice maker     | `snowflake` | 60      |

### Something else

No job types. `tradePackSchema` drops its "at least one job type" rule. `jobs.load_trade_pack` already
takes an empty list and `createBusiness` answers `jobTypes: []`.

### A retry with another trade

The first pick stays. `createBusiness` sent again with the same id and another `tradePack` answers the
business and the job types it has, and loads nothing: two packs would mix. `jobs.load_trade_pack` checks it
under a per business lock, so two requests at once can't load two packs. An archived job type still counts as a pick.
After "other" there is nothing to mix with, so the new pack loads. The owner edits the types on the next step.

## Icons

No app draws a job type's icon yet, and most of the names are missing from the shared map. So "one the
phone and the web can draw" means: every trade and job type icon is a name in `JOB_TYPE_ICONS`
(`packages/ui/src/icons/job-type-names.ts`), imported in each door's icon file, from the icon's own file.

The web's first load is nearly full (350,000 bytes) and `Icon` is in it, so the web draws these with its own
component, `JobTypeIcon` (`@jovi/ui/web`), which only pages that load on demand import. The phone has no
first load to guard: its one `Icon` draws both maps.

- `jobTypeIcons` gains `droplets`, `faucet`, `toilet`, `flame`, `zap`, `plug`, `lightbulb`, `fan`, `air-vent`,
  `snowflake`, `thermometer`, `garage`, `washer`, `fridge`, `stove`, `microwave`. The old eight stay. It is the
  `icon` enum of `addJobType` too, so that route accepts more; nothing accepted today is refused
- `JOB_TYPE_ICONS` holds every `jobTypeIcons` name, and `more` for the "Something else" tile. `home` and `more` are
  in `ICONS` too; `ICONS` itself does not change
- Lucide files that differ from the name: `key` is `key-round`, `car-key` is `key-square`, `safe` is `vault`,
  `garage` is `warehouse`, `washer` is `washing-machine`, `fridge` is `refrigerator`, `stove` is `cooking-pot`

## Confirm: Continue counts with nothing changed

A save that changes nothing leaves no audit row, and "I work alone" saves nothing at all. So Continue needs
its own small call, and the business keeps the time of it.

| Method | Path                            | Access            | Input            | Answer                 | Errors                                                            |
| ------ | ------------------------------- | ----------------- | ---------------- | ---------------------- | ----------------------------------------------------------------- |
| POST   | `/v1/get-started/confirm-setup` | `business.manage` | `{ businessId }` | 200 `getStartedSchema` | 400 `validation_failed`, 403 `permission_denied`, 404 `not_found` |

Contract: `confirmGetStartedSetup` in `packages/shared/src/contract/analytics.ts`, exported, not yet in
`analyticsRoutes` (`test-writer` adds it and runs `pnpm contract`). `createBusiness` keeps its shape; its
`tradePack` accepts the new keys.

Database, one additive migration `20261223222000_get_started_confirm.sql` (the newest elsewhere is
`20261223221000` in #776; check again before the build commit):

- `analytics.get_started` gains `setup_confirmed_at timestamptz` (null: never), with its `audit.columns` row, not
  personal. Who did it is in the audit log, so no second column, foreign key or index
- New `analytics.confirm_get_started_setup(business uuid)`: the same live checks and answers as
  `hide_get_started`. The first time is kept; a second call writes nothing. Granted to `jovi_api` only
- `analytics.get_started`: `job_types_and_split` is done when a save was made (as today) or
  `setup_confirmed_at` is set
- `jobs.load_trade_pack`: skips the load when another pack was loaded first (see "A retry with another trade")
- `analytics.hide_get_started`: a row can now exist without a hide, so `on conflict do nothing` would lose
  the Hide. It becomes an update only where `hidden_at is null`; the first hide time is still kept

## Who calls it, and B488

**This item covers B488**; the run can close that row with this one. Today's `/setup/job-types` Continue
sends the confirm after its saves, before it goes to the invite. This is the only screen change here.

- A failed confirm never blocks setup, like a logo: go on to the invite. The step stays open in Get started
- A confirm with no answer after 5 seconds counts as failed: setup goes on
- A failed job type save sends no confirm
- B322 keeps the call when it rebuilds the step. B472 moves it to step 4, for "I have techs" and "I work
  alone". B473 does the same on the phone

## Small choices (Claude's, easy to change)

- Other ends every filled pack, so a call that fits nothing still gets a job. The step 1 picture stops at
  the seventh plumbing type; B322's preview shows the first seven
- No custom fields in the new packs: a required field nobody asked for slows New job

## Touches

`packages/shared/src/trade-packs`, `packages/shared/src/contract/analytics.ts`, `packages/shared/src/index.ts`,
`packages/ui/src/icons`, the phone `Icon.tsx`, the web `JobTypeIcon.tsx`, `apps/api/src/modules/analytics`, `apps/api/openapi.yaml`,
`apps/web/src/features/setup`, `supabase/migrations` (one new file), `supabase/tests`. Table:
`analytics.get_started`. Function: `jobs.load_trade_pack`.
