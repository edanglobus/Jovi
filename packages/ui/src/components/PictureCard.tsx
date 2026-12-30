// Phone PictureCard (design/v4/servlex-look/11-empty-and-error.webp): the card of a page with nothing to show. A 3D
// picture on pale blue, then what it is and the one next step. The web's twin is EmptyState with an `object`.
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { WhiteCard } from "../group-look";
import { useAnnounce } from "../use-announce";
import { PaleBlue } from "./PaleBlue";

export type PictureCardProps = {
  /** Decoration: silent, so the words must say it all. It fills the pale blue. */
  picture: ReactNode;
  title: string;
  /** One or two short lines. */
  body?: string | undefined;
  /** The Button, or two side by side in a row. */
  children?: ReactNode;
  /** Read aloud when it appears: it came in the place of something. */
  isAnnounced?: boolean;
};

export function PictureCard({
  picture,
  title,
  body,
  children,
  isAnnounced = false,
}: PictureCardProps) {
  useAnnounce(isAnnounced ? [title, body].filter(Boolean).join(". ") : undefined);
  return (
    <View className="overflow-hidden rounded-sheet bg-bg-card">
      {/* No room under it: the shadow in the picture ends at the edge. */}
      <View aria-hidden className="h-44 items-center justify-center px-3 pt-3">
        <PaleBlue />
        {picture}
      </View>
      <View className="gap-1.5 px-4 pt-4 pb-4">
        <Text role="heading" className="font-sans text-heading-2 text-text-primary">
          {title}
        </Text>
        {body ? <Text className="font-sans text-body text-text-secondary">{body}</Text> : null}
        {children ? (
          <WhiteCard>
            <View className="mt-3">{children}</View>
          </WhiteCard>
        ) : null}
      </View>
    </View>
  );
}
