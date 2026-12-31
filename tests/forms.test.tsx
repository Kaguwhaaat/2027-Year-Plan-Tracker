import { renderToString } from "react-dom/server";
import { expect, it } from "vitest";
import { z } from "zod";
import { Form, TextField } from "@/components/ui";

it("can't put a password in the address before the page is ready", () => {
  const html = renderToString(<Form schema={z.object({ password: z.string() })} onValid={() => {}}><TextField label="Password" name="password" type="password" /></Form>);
  expect(html).toMatch(/<form[^>]*method="post"/);
  expect(html).toMatch(/<fieldset[^>]*disabled=""/);
});
