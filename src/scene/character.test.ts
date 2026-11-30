import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createCharacter } from "./character";

afterEach(() => vi.unstubAllGlobals());

describe("어쿠스틱 기타를 든 캠퍼", () => {
  it("기타는 그림자를 만들지 않고 두 손은 지정된 연주 위치에 둔다", () => {
    vi.stubGlobal("document", {
      createElement: () => ({
        width: 0,
        height: 0,
        getContext: () => ({
          fillStyle: "",
          fillRect: vi.fn(),
          setTransform: vi.fn(),
          createRadialGradient: () => ({ addColorStop: vi.fn() }),
        }),
      }),
    });

    const camper = createCharacter({
      shirt: "#6c8ef5",
      skin: "#f6d2b0",
      hat: "none",
      hatColor: "#3b4a6b",
    });
    const noShadow: THREE.Object3D[] = [];
    const hands: THREE.Mesh[] = [];

    camper.group.traverse((object) => {
      if (object.userData.castShadow === false) noShadow.push(object);
      if (
        object instanceof THREE.Mesh &&
        object.geometry instanceof THREE.SphereGeometry &&
        object.geometry.parameters.radius === 0.078
      )
        hands.push(object);
    });

    expect(noShadow.length).toBeGreaterThan(60);
    expect(hands).toHaveLength(2);
    expect(hands[0].position.toArray()).toEqual([
      expect.closeTo(-0.281, 3),
      expect.closeTo(0.73, 3),
      expect.closeTo(0.47, 3),
    ]);
    expect(hands[1].position.toArray()).toEqual([
      expect.closeTo(0.274, 3),
      expect.closeTo(0.874, 3),
      expect.closeTo(0.35, 3),
    ]);
  });
});
