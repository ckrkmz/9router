import { getMachineId } from "@/shared/utils/machine";
import EndpointPageClient from "./EndpointPageClient";

import { dashboardPageRole } from "@/lib/auth/dashboardPageRole";
import ViewerEndpoint from "./ViewerEndpoint";

export default async function EndpointPage() {
  if (await dashboardPageRole() !== "admin") return <ViewerEndpoint />;
  const machineId = await getMachineId();
  return <EndpointPageClient machineId={machineId} />;
}
