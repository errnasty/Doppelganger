import { z } from "zod";

/**
 * What an action is handed comes from the browser, whatever its types say. The
 * app's own screens only send real ids, so anything else is refused outright.
 */
export const Id = z.string().uuid();
/** Several at once: a selection, never a whole library by accident. */
export const Ids = z.array(Id).max(5_000);
