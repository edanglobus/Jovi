// Spec: agent-os/specs/2026-12-23-0040-web-customer-tech-panel (B469)
import { QueryClient } from "@tanstack/react-query";
import { expect, it } from "vitest";
import { readMoneyAgain } from "./read-again";

it("Given a close or a correction landed, then Money's and Insights' balances are read again too", () => {
  const client = new QueryClient();
  const keys = [
    ["jobs", "search"],
    ["customers", "search"],
    ["team", "a", "balances", "dani"],
    ["money", "a", "balances"],
    ["insights", "balances", "a"],
    ["money", "b", "balances"],
    ["insights", "balances", "b"],
  ];
  for (const key of keys) client.setQueryData(key, 1);

  void readMoneyAgain(client, "a");

  const old = keys.map((key) => client.getQueryState(key)?.isInvalidated);
  expect(old).toEqual([true, true, true, true, true, false, false]);
});
