// The business's imports and taking one back.
import type { JobImport } from "@jovi/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { readImports, undoImport } from "../api";

export function usePastImports(businessId: string) {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ["imports", businessId],
    queryFn: () => readImports(businessId),
  });
  const [asking, setAsking] = useState<JobImport | null>(null);
  const undo = useMutation({
    mutationFn: (importId: string) => undoImport(businessId, importId),
    onSuccess: () => {
      setAsking(null);
      // What it brought in shows on nearly every page.
      void client.invalidateQueries();
    },
  });
  return {
    imports: query.data ?? [],
    asking,
    ask: (one: JobImport) => {
      undo.reset();
      setAsking(one);
    },
    keep: () => setAsking(null),
    confirm: () => {
      if (asking && !undo.isPending) undo.mutate(asking.id);
    },
    undoing: undo.isPending,
    hasFailed: undo.isError,
    /** What the last undo took back. */
    undone: undo.data ?? null,
  };
}

export type PastImports = ReturnType<typeof usePastImports>;
