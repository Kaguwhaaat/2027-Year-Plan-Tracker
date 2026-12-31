import { z } from "zod";

// Zod otherwise tests whether it may build code from text, which the security policy forbids and reports.
z.config({ jitless: true });
export { z };
