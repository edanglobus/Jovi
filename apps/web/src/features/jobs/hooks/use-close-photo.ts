// The open done job's close photo (B314): asked when the drawer opens, with a new link each time
// (nothing kept), and the full size overlay's open state. Words in ../close-photo.ts.
import type { ClosePhoto, JobStatus } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { readClosePhoto } from "../api";
import { asksClosePhoto, type ClosePhotoCardView, closePhotoCard } from "../close-photo";

export type ClosePhotoView = {
  card: ClosePhotoCardView;
  photo: ClosePhoto | null;
  overlayOpen: boolean;
  onImageFailed: (url: string) => void;
  onRetry: () => void;
  onOpen: () => void;
  onCloseOverlay: () => void;
};

export function useClosePhoto(
  businessId: string | null,
  jobId: string | null,
  status: JobStatus | undefined,
  timeZone: string,
): ClosePhotoView {
  const query = useQuery({
    queryKey: ["jobs", "closePhoto", businessId, jobId],
    queryFn: () => readClosePhoto(businessId as string, jobId as string),
    enabled: businessId !== null && jobId !== null && asksClosePhoto(status),
    // The link lives 5 minutes: a new one each time the drawer opens.
    staleTime: 0,
    gcTime: 0,
  });
  const [imageFailedFor, setImageFailedFor] = useState<string | null>(null);
  // The job whose overlay is open, so another job's drawer never opens with it.
  const [overlayFor, setOverlayFor] = useState<string | null>(null);
  const card = asksClosePhoto(status)
    ? closePhotoCard(query, imageFailedFor, timeZone)
    : ({ kind: "none" } as const);
  return {
    card,
    photo: query.data ?? null,
    overlayOpen: overlayFor !== null && overlayFor === jobId && card.kind === "photo",
    onImageFailed: setImageFailedFor,
    onRetry: () => void query.refetch(),
    onOpen: () => setOverlayFor(jobId),
    onCloseOverlay: () => setOverlayFor(null),
  };
}
