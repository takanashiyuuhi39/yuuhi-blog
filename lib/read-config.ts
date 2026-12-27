import { cache } from "react";
import { readSiteConfig } from "./config-repository";

// Reuse the same snapshot in metadata, the root layout and the page during one request.
export const getSiteConfig = cache(readSiteConfig);
