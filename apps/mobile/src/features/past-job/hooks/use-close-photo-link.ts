// The close photo with a fresh signed link (B314): asked each time Past job opens, never kept.
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../../auth";
import { closePhotoQuery } from "../past-job";

export function useClosePhotoLink(businessId: string, jobId: string) {
  const query = useQuery(closePhotoQuery(api, { jobId, businessId }));
  // The url whose image failed to load (expired link, no signal); a new link clears it.
  const [imageFailedFor, setImageFailedFor] = useState<string | null>(null);
  return {
    read: {
      isPending: query.isPending,
      isError: query.isError,
      data: query.data,
      imageFailedFor,
    },
    photo: query.data ?? null,
    imageFailed: (url: string) => setImageFailedFor(url),
    retry: () => void query.refetch(),
  };
}
