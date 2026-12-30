import { customerRoute } from "../features/customers";
import { newJobRoute, useNewJobAction } from "../features/new-job";
import { FindScreen } from "../features/search";

export default function FindRoute() {
  return (
    <FindScreen
      customerRoute={customerRoute}
      newJobRoute={newJobRoute}
      newJob={useNewJobAction()}
    />
  );
}
