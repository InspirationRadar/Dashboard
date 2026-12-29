import { describe, expect, it } from "vitest";
import { safeHttpUrl, tipsportEmailFromLocal } from "./security";

describe("Tipsport registration and source safety",()=>{
  it("creates only an exact tipsport.cz address",()=>{
    expect(tipsportEmailFromLocal("jan.novak")).toBe("jan.novak@tipsport.cz");
    expect(tipsportEmailFromLocal("jan@evil.cz")).toBeNull();
  });
  it("accepts only absolute HTTP(S) URLs",()=>{
    expect(safeHttpUrl("https://example.com/article")).toBe("https://example.com/article");
    expect(safeHttpUrl("javascript:alert(1)")).toBeNull();
    expect(safeHttpUrl("/relative/article")).toBeNull();
  });
});
