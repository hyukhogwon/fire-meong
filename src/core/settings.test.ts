import { describe, expect, it } from "vitest";
import { safeStore } from "./storage";
import { loadGuitarEnabled, saveGuitarEnabled } from "./settings";

describe("기타 소리 설정", () => {
  it("기본값은 켜짐이고 저장한 값을 다시 불러온다", () => {
    const store = safeStore();

    expect(loadGuitarEnabled(store)).toBe(true);
    saveGuitarEnabled(store, false);
    expect(loadGuitarEnabled(store)).toBe(false);
    saveGuitarEnabled(store, true);
    expect(loadGuitarEnabled(store)).toBe(true);
  });
});
