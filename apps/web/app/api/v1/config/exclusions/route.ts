import { ExclusionsConfigSchema } from "@daam/contracts";
import exclusions from "../../../../../../extension/src/config/exclusions.json";
import { configResponse } from "@/src/config/configResponse";

const parsedExclusions = ExclusionsConfigSchema.parse(exclusions);

export function GET(request: Request): Response {
	return configResponse(request, parsedExclusions, parsedExclusions.version);
}
