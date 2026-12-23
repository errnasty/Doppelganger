import { XMLParser, type X2jOptions } from "fast-xml-parser";

/**
 * An XML reader for whole pages. The library stops at 1,000 written-out
 * characters like &amp; or &lt;, to guard against files made to blow up.
 * Real pages hold more: Google News writes its descriptions that way, and a long
 * list of feeds has one in most addresses. The guard on the size they add up to
 * is what matters, and stays.
 */
export const xmlParser = (options: X2jOptions = {}) =>
  new XMLParser({ ...options, processEntities: { enabled: true, maxTotalExpansions: 1_000_000, maxExpandedLength: 20_000_000 } });
