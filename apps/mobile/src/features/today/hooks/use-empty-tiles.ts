import { useCallback, useState } from "react";

/** The businesses whose pressed count is 0, the first pressed first: the mascot stands only with that one. */
export function useEmptyTiles() {
  const [emptyTiles, setEmptyTiles] = useState<readonly string[]>([]);
  const onEmptyTile = useCallback(
    (businessId: string, isEmpty: boolean) =>
      setEmptyTiles((now) => {
        if (now.includes(businessId) === isEmpty) return now;
        return isEmpty ? [...now, businessId] : now.filter((id) => id !== businessId);
      }),
    [],
  );
  return { emptyTiles, onEmptyTile };
}
