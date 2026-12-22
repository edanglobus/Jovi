// Web Toast: three tones at the bottom end, kept open for the screenshot.
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { useEffect } from "react";
import { ToastProvider, useToast } from "./Toast";

const meta: Meta = { title: "Web/Toast" };
export default meta;

function ShowSome() {
  const toast = useToast();
  // biome-ignore lint/correctness/useExhaustiveDependencies: show them once, on load.
  useEffect(() => {
    toast.show({ title: "Invite sent", description: "Dani gets a text with the link." });
    toast.show({ title: "Couldn't save", description: "Check your connection.", tone: "error" });
    toast.show({ title: "Job closed", description: "$185.00 split with Dani.", tone: "success" });
  }, []);
  return null;
}

export const Tones: StoryObj = {
  render: () => (
    <div className="h-[400px] bg-bg-page font-sans">
      <ToastProvider label="Notifications" closeLabel="Dismiss" timeout={0}>
        <ShowSome />
      </ToastProvider>
    </div>
  ),
};
