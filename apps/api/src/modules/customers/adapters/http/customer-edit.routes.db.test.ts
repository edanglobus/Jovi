// Edit a customer on a real Postgres (B503). Spec: agent-os/specs/2026-12-23-0651-calendar-customers
import { randomUUID } from "node:crypto";
import type { ApiError, CustomerCard } from "@jovi/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  expectNoCrash,
  inOrderAtRow,
  startTestDb,
  type TestDb,
  untilWaiting,
} from "../../../../platform/testing";

let db: TestDb;

beforeAll(async () => {
  db = await startTestDb();
});

afterAll(async () => {
  await db?.stop();
});

const send = async (userId: string, method: string, path: string, body: unknown) => {
  const { bearer } = await db.tokenFor(userId);
  return db.app().request(path, {
    method,
    headers: { "content-type": "application/json", authorization: `Bearer ${bearer}` },
    body: JSON.stringify(body),
  });
};

async function addBusiness(userId: string) {
  const businessId = randomUUID();
  const created = await send(userId, "POST", "/v1/businesses", {
    id: businessId,
    name: "Key Pro",
    timeZone: "America/Chicago",
    tradePack: "locksmith",
  });
  expect(created.status, await created.clone().text()).toBe(201);
  return businessId;
}

/** An owner made through the API, as a pilot owner would be. */
async function ownerWithBusiness(phone: string) {
  const userId = await db.signUp(phone);
  return { userId, businessId: await addBusiness(userId) };
}

/** A technician of the business, added as an invite would. */
async function techOf(businessId: string, phone: string, name = "Tech") {
  const userId = await db.signUp(phone);
  await db.admin`update identity.users set name = ${name} where id = ${userId}`;
  await db.admin`
    insert into identity.memberships (business_id, user_id, role_id, active)
    select ${businessId}, ${userId}, id, true from identity.roles
     where business_id = ${businessId} and key = 'technician'`;
  return userId;
}

async function customerOf(businessId: string, phone: string, name: string) {
  const [row] = await db.admin<{ id: string }[]>`
    insert into customers.customers (business_id, phone, name, last_address, email, job_count)
    values (${businessId}, ${phone}, ${name}, '9 Oak Ave, Austin', 'old@example.com', 0)
    returning id`;
  return row?.id as string;
}

const rowOf = async (customerId: string) => {
  const [row] = await db.admin`select * from customers.customers where id = ${customerId}`;
  return row;
};

const edit = (userId: string, customerId: string, body: Record<string, unknown>) =>
  send(userId, "PATCH", `/v1/customers/${customerId}`, body);

const codeOf = async (response: Response) => ((await response.json()) as ApiError).error.code;

describe("PATCH /v1/customers/{customerId} against the real database", () => {
  it("Given an owner, when they edit a name, phone, email or address, then it is saved, the audit log names the fields without the values, and the answer is the card", async () => {
    const a = await ownerWithBusiness("+15125556001");
    const carla = await customerOf(a.businessId, "+15125556091", "Carla");

    const response = await edit(a.userId, carla, {
      businessId: a.businessId,
      name: "Carla Ruiz",
      phone: "(512) 555-6092",
      email: "New@Example.com",
      lastAddress: "7 New St, Austin",
    });

    expect(response.status, await response.clone().text()).toBe(200);
    const { customer } = (await response.json()) as { customer: CustomerCard };
    const { bearer } = await db.tokenFor(a.userId);
    const card = await db.app().request(`/v1/customers/${carla}?businessId=${a.businessId}`, {
      headers: { authorization: `Bearer ${bearer}` },
    });
    expect({ customer }).toEqual(await card.json());
    expect(await rowOf(carla)).toMatchObject({
      name: "Carla Ruiz",
      phone: "+15125556092",
      email: "new@example.com",
      last_address: "7 New St, Austin",
    });
    const logged = await db.admin`
      select * from audit.log
       where table_name = 'customers.customers' and row_id = ${carla}
         and action = 'customers.customers.update'`;
    expect(logged).toHaveLength(1);
    expect(logged[0]?.actor_user_id).toBe(a.userId);
    expect(logged[0]?.changed_columns).toEqual(
      expect.arrayContaining(["email", "last_address", "name", "phone"]),
    );
    expect(JSON.stringify(logged)).not.toMatch(
      /Carla|512555609|new@example|old@example|New St|Oak Ave/i,
    );
  });

  // Spec: agent-os/specs/2026-12-25-2300-clients-companies-properties (B620)
  it("Given an owner, when they save a company and properties, then the card has them, a search by either finds the customer, and the audit log has no value", async () => {
    const a = await ownerWithBusiness("+15125556003");
    const carla = await customerOf(a.businessId, "+15125556291", "Carla");
    const properties = [
      { label: "Oak building", address: "12 Oak St" },
      { label: null, address: "40 Pine Rd" },
    ];

    const response = await edit(a.userId, carla, {
      businessId: a.businessId,
      company: "Ruiz Homes",
      properties,
    });

    expect(response.status, await response.clone().text()).toBe(200);
    const { customer } = (await response.json()) as { customer: CustomerCard };
    expect(customer).toMatchObject({ name: "Carla", company: "Ruiz Homes", properties });
    for (const q of ["ruiz ho", "pine rd"]) {
      const found = await send(a.userId, "POST", "/v1/customers/search", {
        businessId: a.businessId,
        q,
      });
      expect(await found.json()).toMatchObject({ items: [{ id: carla, company: "Ruiz Homes" }] });
    }
    const logged = await db.admin`
      select * from audit.log where table_name = 'customers.customers' and row_id = ${carla}`;
    expect(JSON.stringify(logged)).not.toMatch(/Ruiz|Oak building|Pine Rd/);
  });

  it("Given a phone another customer of the business has, when it is saved with a new name, then the answer is 409 and nothing changes", async () => {
    const a = await ownerWithBusiness("+15125556002");
    const carla = await customerOf(a.businessId, "+15125556191", "Carla");
    const dana = await customerOf(a.businessId, "+15125556192", "Dana");
    const before = [await rowOf(carla), await rowOf(dana)];

    const response = await edit(a.userId, carla, {
      businessId: a.businessId,
      name: "Changed",
      phone: "+15125556192",
    });

    expect(response.status).toBe(409);
    const text = await response.text();
    expect((JSON.parse(text) as ApiError).error.code).toBe("customer_phone_taken");
    expect(text).not.toContain("Dana");
    expect([await rowOf(carla), await rowOf(dana)]).toEqual(before);
  });

  it("Given a tech, or an owner of another business, when they edit a customer, then they are refused and nothing changes", async () => {
    const a = await ownerWithBusiness("+15125556003");
    const b = await ownerWithBusiness("+15125556004");
    const tech = await techOf(a.businessId, "+15125556005");
    const carla = await customerOf(a.businessId, "+15125556291", "Carla");
    const before = await rowOf(carla);

    const refused = [
      await edit(tech, carla, { businessId: a.businessId, name: "X" }),
      await edit(b.userId, carla, { businessId: a.businessId, name: "X" }),
      await edit(b.userId, carla, { businessId: b.businessId, name: "X" }),
    ];
    const after = await rowOf(carla);
    const byOwner = await edit(a.userId, carla, { businessId: a.businessId, name: "X" });

    expect(byOwner.status).toBe(200);
    expect(refused.map((answer) => answer.status)).toEqual([403, 404, 404]);
    expect(after).toEqual(before);
  });

  it("Given an owner of two businesses, when they edit a customer, then only the business of the record works, and a phone the other business has is free", async () => {
    const a = await ownerWithBusiness("+15125556006");
    const second = await addBusiness(a.userId);
    const carla = await customerOf(a.businessId, "+15125556391", "Carla");
    const same = await customerOf(second, "+15125556392", "Other Carla");
    const before = await rowOf(same);

    const wrong = await edit(a.userId, carla, { businessId: second, name: "Wrong" });
    const right = await edit(a.userId, carla, { businessId: a.businessId, phone: "+15125556392" });

    expect(right.status, await right.clone().text()).toBe(200);
    expect(wrong.status).toBe(404);
    expect(await codeOf(wrong)).toBe("not_found");
    expect(await rowOf(carla)).toMatchObject({ name: "Carla", phone: "+15125556392" });
    expect(await rowOf(same)).toEqual(before);
  });

  /** Runs `first` in an open transaction, starts the edit, and commits once the edit waits for it. */
  async function editBehind(
    first: (tx: Pick<TestDb["admin"], "unsafe">) => Promise<unknown>,
    editing: () => Promise<Response>,
  ) {
    let answer: Promise<Response> | undefined;
    await db.admin.begin(async (tx) => {
      const [me] = await tx`select pg_backend_pid() as pid`;
      await first(tx);
      answer = editing();
      // The race ends the wait at once when the edit answers without waiting.
      await Promise.race([untilWaiting(db.admin, me?.pid as number, 1), answer]);
    });
    return (await answer) as Response;
  }

  it("Given two edits at the same moment that take the same phone, when both finish, then the second answers 409, not 500, and one customer has it", async () => {
    const a = await ownerWithBusiness("+15125556007");
    const carla = await customerOf(a.businessId, "+15125556491", "Carla");
    const dana = await customerOf(a.businessId, "+15125556492", "Dana");

    const second = await editBehind(
      (tx) =>
        tx.unsafe("update customers.customers set phone = '+15125556499' where id = $1", [carla]),
      () => edit(a.userId, dana, { businessId: a.businessId, phone: "+15125556499" }),
    );

    expect(second.status).toBe(409);
    expect(await codeOf(second)).toBe("customer_phone_taken");
    expect((await rowOf(carla))?.phone).toBe("+15125556499");
    expect((await rowOf(dana))?.phone).toBe("+15125556492");
  });

  it("Given two edits at the same moment of different fields, when both finish, then both stay", async () => {
    const a = await ownerWithBusiness("+15125556008");
    const carla = await customerOf(a.businessId, "+15125556591", "Carla");

    const second = await editBehind(
      (tx) =>
        tx.unsafe("update customers.customers set email = 'first@example.com' where id = $1", [
          carla,
        ]),
      () => edit(a.userId, carla, { businessId: a.businessId, name: "Second" }),
    );

    expect(second.status).toBe(200);
    expect(await rowOf(carla)).toMatchObject({ email: "first@example.com", name: "Second" });
  });

  it("Given an erase at the same moment, when the edit comes after it, then the answer is 404 and no detail comes back", async () => {
    const a = await ownerWithBusiness("+15125556009");
    const carla = await customerOf(a.businessId, "+15125556691", "Carla");
    const eve = await customerOf(a.businessId, "+15125556692", "Eve");

    const late = await editBehind(
      (tx) =>
        tx.unsafe(
          `update customers.customers set phone = null, name = null, last_address = null,
                  email = null, deleted_at = now() where id = $1`,
          [carla],
        ),
      () =>
        edit(a.userId, carla, { businessId: a.businessId, name: "Back", phone: "+15125556693" }),
    );
    const live = await edit(a.userId, eve, { businessId: a.businessId, name: "Eve Stone" });

    expect(live.status).toBe(200);
    expect(late.status).toBe(404);
    expect(await rowOf(carla)).toMatchObject({ phone: null, name: null, email: null });
  });

  it("Given a name or address with a NUL, when it is saved, then the answer is 400, not 500, and nothing changes", async () => {
    const a = await ownerWithBusiness("+15125556010");
    const carla = await customerOf(a.businessId, "+15125556791", "Carla");
    const before = await rowOf(carla);

    for (const fields of [{ name: "Car\u0000la" }, { lastAddress: "9\u0000 Oak" }]) {
      const answer = await edit(a.userId, carla, { businessId: a.businessId, ...fields });
      expect(answer.status).toBe(400);
      expect(await codeOf(answer)).toBe("validation_failed");
    }

    expect(await rowOf(carla)).toEqual(before);
  });

  /** A tech adds a job for `phone`, typing every field. */
  async function addJob(tech: string, businessId: string, phone: string, customerName: string) {
    const [type] = await db.admin<{ id: string }[]>`
      select id from jobs.job_types
       where business_id = ${businessId} and fields = '[]'::jsonb order by sort limit 1`;
    const id = randomUUID();
    const answer = await send(tech, "POST", "/v1/own-jobs", {
      id,
      businessId,
      phone,
      customerName,
      customerEmail: "typed@example.com",
      address: "1 Typed St, Austin",
      jobTypeId: type?.id,
      customFields: {},
      allowOpenJob: true,
    });
    return { id, answer };
  }

  // Spec: agent-os/specs/2026-12-25-2000-customer-email-added-by (B596)
  it("Given a customer whose email Dani typed, when Olive changes the email, then the answer has `emailAddedBy` null; a new name keeps Dani's", async () => {
    const olive = await ownerWithBusiness("+15125555971");
    const dani = await techOf(olive.businessId, "+15125555972", "Dani Reyes");
    const added = await addJob(dani, olive.businessId, "+15125555992", "Carla");
    expect(added.answer.status, await added.answer.clone().text()).toBe(201);
    const [row] = await db.admin<{ id: string }[]>`
      select id from customers.customers where business_id = ${olive.businessId}`;
    const change = async (fields: Record<string, unknown>) => {
      const answer = await edit(olive.userId, row?.id as string, {
        businessId: olive.businessId,
        ...fields,
      });
      return ((await answer.json()) as { customer: CustomerCard }).customer;
    };

    const renamed = await change({ name: "Carla Ruiz" });
    const replaced = await change({ email: "real@example.com" });

    expect(renamed).toMatchObject({
      email: "typed@example.com",
      emailAddedBy: { name: "Dani Reyes" },
    });
    expect(replaced).toMatchObject({ email: "real@example.com", emailAddedBy: null });
  });

  // Both wait at the customer's row, so they run at once, in the order given.
  it.each([
    { tech: "undoes their add", first: "edit" },
    { tech: "undoes their add", first: "tech" },
    { tech: "adds a job", first: "edit" },
    { tech: "adds a job", first: "tech" },
  ])(
    "Given an owner's edit while a tech $tech for that customer, when the $first is first, then both work and the owner's values stay",
    async ({ tech: does, first }) => {
      const run = `${does === "adds a job" ? 1 : 0}${first === "edit" ? 1 : 0}`;
      const a = await ownerWithBusiness(`+151255570${run}`);
      const tech = await techOf(a.businessId, `+151255571${run}`);
      const phone = `+151255572${run}`;
      // An older add of a second tech holds typed values that an undo could bring back.
      const other = await techOf(a.businessId, `+151255573${run}`);
      const made = await addJob(tech, a.businessId, phone, "Tom");
      expect(made.answer.status, await made.answer.clone().text()).toBe(201);
      const older = await addJob(other, a.businessId, phone, "Tim");
      expect(older.answer.status).toBe(201);
      const [customer] = await db.admin<{ id: string }[]>`
        select id from customers.customers where business_id = ${a.businessId}`;
      const customerId = customer?.id as string;

      const byOwner = () =>
        edit(a.userId, customerId, { businessId: a.businessId, name: "Real", email: null });
      const byTech = async () =>
        does === "adds a job"
          ? (await addJob(tech, a.businessId, phone, "Tia")).answer
          : send(tech, "POST", `/v1/own-jobs/${made.id}/undo`, { businessId: a.businessId });
      const answers = await inOrderAtRow(
        db.admin,
        (tx) => tx`select 1 from customers.customers where id = ${customerId} for update`,
        first === "edit" ? [byOwner, byTech] : [byTech, byOwner],
      );

      await expectNoCrash(answers);
      const techStatus = does === "adds a job" ? 201 : 200;
      expect(answers.map((answer) => answer.status)).toEqual(
        first === "edit" ? [200, techStatus] : [techStatus, 200],
      );
      // An add after the edit may fill the email the owner emptied, as any add does.
      const filled = does === "adds a job" && first === "edit";
      expect(await rowOf(customerId)).toMatchObject({
        name: "Real",
        email: filled ? "typed@example.com" : null,
        last_address: "1 Typed St, Austin",
        phone,
        deleted_at: null,
        job_count: does === "adds a job" ? 3 : 1,
      });
    },
  );
});
