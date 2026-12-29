import { describe, expect, it } from "vitest";
import { outlineSvg } from "./outline-svg";

describe("outlineSvg", () => {
  it("contains the US outline only", () => {
    expect(outlineSvg().startsWith("<svg xmlns=")).toBe(true);
    expect(outlineSvg().match(/<path/g)).toHaveLength(1);
  });
});
