import { router } from "expo-router";
import { useSignedIn } from "../../auth";
import { newJobAction } from "../new-job-action";

/** The "+" for the tab bar, from the token as it is now; null for someone who can't create a job. */
export const useNewJobAction = () => newJobAction(useSignedIn()?.businesses, router);
