import { type ActionKeys, actionKeys } from "@jovi/shared";
import { useState } from "react";

/** The shared keys (B334), kept while the page is open. */
export const useActionKeys = (): ActionKeys =>
  useState(() => actionKeys(() => crypto.randomUUID()))[0];
