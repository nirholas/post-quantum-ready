import { describe, expect, it } from "vitest";
import { errorBadge, gradeBadge, renderBadge } from "@/lib/badge";

describe("badge", () => {
  it("renders grade and score with the grade colour", () => {
    const s = gradeBadge("A+", 98);
    expect(s).toContain("<svg");
    expect(s).toContain("post-quantum: A+ 98");
    expect(s).toContain("#0a7f53");
  });
  it("escapes XML in label and message", () => {
    const s = renderBadge("a<b", 'x"&', "#000");
    expect(s).not.toContain("a<b");
    expect(s).toContain("a&lt;b");
    expect(s).toContain("x&quot;&amp;");
  });
  it("uses a neutral colour for errors and unknown grades", () => {
    expect(errorBadge("unreachable")).toContain("#6b7280");
    expect(gradeBadge("Z", 0)).toContain("#6b7280");
  });
});
