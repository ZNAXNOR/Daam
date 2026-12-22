import { SelectorsConfigSchema } from "@daam/contracts";
import selectors from "../../../../../../extension/src/config/selectors.json";
import { configResponse } from "@/src/config/configResponse";

const parsedSelectors = SelectorsConfigSchema.parse(selectors);

export function GET(request: Request): Response {
	return configResponse(request, parsedSelectors, parsedSelectors.version);
}
