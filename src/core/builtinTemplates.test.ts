import { describe, expect, it } from "vitest";
import { BUILTIN_TEMPLATES, TEMPLATE_CATEGORIES } from "./builtinTemplates";

describe("built-in offline templates", () => {
  it("provides unique ids across valid categories with zero meeting templates", () => {
    const ids = new Set<string>();
    for (const tpl of BUILTIN_TEMPLATES) {
      expect(ids.has(tpl.id)).toBe(false);
      ids.add(tpl.id);
      expect(TEMPLATE_CATEGORIES).toContain(tpl.category);
      expect(tpl.title.toLowerCase()).not.toContain("meeting");
      const doc = tpl.buildDoc();
      expect(doc.type).toBe("doc");
      expect((doc.content ?? []).length).toBeGreaterThan(0);
    }
    expect(BUILTIN_TEMPLATES.length).toBeGreaterThanOrEqual(18);
  });
});
