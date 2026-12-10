import * as THREE from "three";
import type { Appearance } from "../core/appearance";
import { type Actor, blob, limb, mat } from "./parts";

function hat(kind: Appearance["hat"], color: string): THREE.Object3D | null {
  const m = mat(color, 0.9);
  const g = new THREE.Group();
  switch (kind) {
    case "none":
      return null;
    case "beanie": {
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.36, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2),
        m,
      );
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.06, 8, 24), m);
      rim.rotation.x = Math.PI / 2;
      const pom = new THREE.Mesh(
        new THREE.SphereGeometry(0.09, 12, 8),
        mat("#f5f0e6", 1),
      );
      pom.position.y = 0.36;
      g.add(dome, rim, pom);
      g.position.y = 0.08;
      return g;
    }
    case "cap": {
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.35, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2),
        m,
      );
      const brim = new THREE.Mesh(
        new THREE.CylinderGeometry(
          0.22,
          0.22,
          0.03,
          20,
          1,
          false,
          -Math.PI / 2,
          Math.PI,
        ),
        m,
      );
      brim.position.set(0, 0.0, 0.3);
      brim.scale.set(1.1, 1, 1.3);
      g.add(dome, brim);
      g.position.y = 0.1;
      return g;
    }
    case "straw": {
      const brim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.62, 0.62, 0.03, 28),
        m,
      );
      const crown = new THREE.Mesh(
        new THREE.CylinderGeometry(0.27, 0.32, 0.22, 20),
        m,
      );
      crown.position.y = 0.12;
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(0.325, 0.325, 0.06, 20),
        mat("#7a4e2d"),
      );
      band.position.y = 0.04;
      g.add(brim, crown, band);
      g.position.y = 0.2;
      return g;
    }
  }
}

type V3 = [number, number, number];

/**
 * Upper half of a dreadnought outline in the guitar's own x/y (x along the
 * neck, butt end at -x), as cubic Bézier segments [c1x, c1y, c2x, c2y, x, y]
 * from the butt at (-0.291, 0) to the neck joint. Mirrored for the lower half.
 */
const BODY_START: [number, number] = [-0.291, 0];
const BODY_UPPER: ReadonlyArray<
  [number, number, number, number, number, number]
> = [
  [-0.291, 0.149, -0.222, 0.23, -0.107, 0.23], // butt round to the widest lower bout
  [-0.004, 0.23, 0.031, 0.158, 0.089, 0.158], // into the waist
  [0.146, 0.158, 0.181, 0.19, 0.238, 0.186], // out to the upper bout
  [0.295, 0.183, 0.33, 0.138, 0.33, 0.06], // squarish shoulder to the neck joint
];

function bodyShape(): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(...BODY_START);
  for (const [c1x, c1y, c2x, c2y, x, y] of BODY_UPPER)
    s.bezierCurveTo(c1x, c1y, c2x, c2y, x, y);
  const last = BODY_UPPER[BODY_UPPER.length - 1];
  s.lineTo(last[4], -last[5]);
  // Walk the same curves back, mirrored, to close the lower half.
  for (let i = BODY_UPPER.length - 1; i >= 0; i--) {
    const [c1x, c1y, c2x, c2y] = BODY_UPPER[i];
    const [px, py] = i > 0 ? BODY_UPPER[i - 1].slice(4) : BODY_START;
    s.bezierCurveTo(c2x, -c2y, c1x, -c1y, px, -py);
  }
  return s;
}

/** Guitar body depth, and the front face's z (soundboard). */
const GUITAR_DEPTH = 0.11;
const FACE = GUITAR_DEPTH / 2;
/** Saddle and nut along the guitar's x; the neck runs long, as in the design. */
const SADDLE_X = -0.141;
const NUT_X = 0.9;

/** Body outline bounds in the guitar's x/y, for mapping the top's texture. */
const BODY_MIN_X = BODY_START[0];
const BODY_LEN = BODY_UPPER[BODY_UPPER.length - 1][4] - BODY_MIN_X;
const BODY_HALF_W = 0.23;

/**
 * Sunburst finish for the soundboard: amber at the lower bout's heart,
 * burning through red-brown to near black at the rim.
 */
function sunburst(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d")!;
  g.fillStyle = "#2a0d06";
  g.fillRect(0, 0, size, size);
  // An ellipse stretched along the body, centred a little toward the lower bout.
  g.setTransform(1.35, 0, 0, 1, size * 0.4 * (1 - 1.35), 0);
  const burst = g.createRadialGradient(
    size * 0.4,
    size / 2,
    0,
    size * 0.4,
    size / 2,
    size * 0.52,
  );
  burst.addColorStop(0, "#f0a246");
  burst.addColorStop(0.3, "#dc7a26");
  burst.addColorStop(0.55, "#8e2c12");
  burst.addColorStop(0.75, "#3e1008");
  burst.addColorStop(1, "#2a0d06");
  g.fillStyle = burst;
  g.fillRect(-size, 0, size * 3, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  // The extruded caps carry the outline's own x/y as UVs; map the body's box onto 0..1.
  tex.repeat.set(1 / BODY_LEN, 1 / (BODY_HALF_W * 2));
  tex.offset.set(-BODY_MIN_X / BODY_LEN, 0.5);
  return tex;
}

/**
 * A steel-string acoustic held across the lap. Built along its own +x (body at
 * the origin, headstock at +x) with the soundboard facing +z.
 */
function acousticGuitar(): THREE.Group {
  const g = new THREE.Group();
  const top = new THREE.MeshStandardMaterial({
    map: sunburst(),
    roughness: 0.35,
  });
  const mahogany = mat("#4e1a0c", 0.45);
  const neckWood = mat("#3a2014", 0.5);
  const rosewood = mat("#1f120b", 0.7);
  const ivory = mat("#f2ece0", 0.4);
  const tortoise = mat("#120c0a", 0.3);
  const metal = new THREE.MeshStandardMaterial({
    color: "#d9d4c8",
    roughness: 0.3,
    metalness: 0.8,
  });
  const hollow = mat("#120b07", 1);

  // Body: the outline extruded with a slight bevel, sunburst top over dark sides.
  const shape = bodyShape();
  const bevel = 0.006;
  const bodyGeo = new THREE.ExtrudeGeometry(shape, {
    depth: GUITAR_DEPTH - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 28,
  });
  bodyGeo.translate(0, 0, -(GUITAR_DEPTH - bevel * 2) / 2);
  g.add(new THREE.Mesh(bodyGeo, [top, mahogany]));

  // Cream binding around the top edge.
  const rim = shape
    .getPoints(48)
    .map((p) => new THREE.Vector3(p.x, p.y, FACE));
  const binding = new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(rim, true),
    160,
    0.005,
    6,
    true,
  );
  g.add(new THREE.Mesh(binding, ivory));

  const onTop = (m: THREE.Mesh, x: number, y: number, lift: number) => {
    m.position.set(x, y, FACE + lift);
    g.add(m);
    return m;
  };
  // Soundhole with a two-ring rosette.
  onTop(
    new THREE.Mesh(new THREE.CircleGeometry(0.063, 28), hollow),
    0.169,
    0,
    0.0006,
  );
  onTop(
    new THREE.Mesh(new THREE.RingGeometry(0.071, 0.082, 32), rosewood),
    0.169,
    0,
    0.0006,
  );
  onTop(
    new THREE.Mesh(new THREE.RingGeometry(0.086, 0.09, 32), rosewood),
    0.169,
    0,
    0.0006,
  );
  // Teardrop pickguard hugging the soundhole on the strumming side.
  const guard = onTop(
    new THREE.Mesh(new THREE.CircleGeometry(0.058, 24), tortoise),
    0.106,
    -0.094,
    0.0008,
  );
  guard.scale.set(1.35, 0.85, 1);
  guard.rotation.z = -0.55;
  // Bridge with a bone saddle and six pins.
  onTop(
    new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.17, 0.01), rosewood),
    SADDLE_X - 0.006,
    0,
    0.005,
  );
  onTop(
    new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.07, 0.006), ivory),
    SADDLE_X,
    0,
    0.012,
  );
  for (let i = 0; i < 6; i++) {
    const pin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.003, 0.003, 0.006, 6),
      ivory,
    );
    pin.rotation.x = Math.PI / 2;
    onTop(pin, SADDLE_X - 0.015, (i - 2.5) * 0.011, 0.011);
  }

  // Neck, heel, and a fretboard that runs onto the body up to the soundhole.
  const neck = new THREE.Mesh(
    new THREE.BoxGeometry(NUT_X - 0.3, 0.056, 0.03),
    neckWood,
  );
  neck.position.set((NUT_X + 0.3) / 2, 0, FACE - 0.015);
  const heel = new THREE.Mesh(
    new THREE.BoxGeometry(0.04, 0.05, 0.05),
    neckWood,
  );
  heel.position.set(0.345, 0, FACE - 0.035);
  const boardStart = 0.244;
  const fretboard = new THREE.Mesh(
    new THREE.BoxGeometry(NUT_X - boardStart, 0.058, 0.01),
    rosewood,
  );
  fretboard.position.set((NUT_X + boardStart) / 2, 0, FACE + 0.005);
  const nut = new THREE.Mesh(
    new THREE.BoxGeometry(0.006, 0.058, 0.008),
    ivory,
  );
  nut.position.set(NUT_X, 0, FACE + 0.012);
  g.add(neck, heel, fretboard, nut);

  // Frets by the rule of the 12th root of two, with dot inlays.
  const scale = NUT_X - SADDLE_X;
  const fretX = (n: number) =>
    NUT_X - scale * (1 - 2 ** (-n / 12));
  for (let n = 1; fretX(n) > boardStart + 0.005; n++) {
    const fret = new THREE.Mesh(
      new THREE.BoxGeometry(0.003, 0.058, 0.003),
      metal,
    );
    fret.position.set(fretX(n), 0, FACE + 0.0115);
    g.add(fret);
  }
  for (const n of [3, 5, 7, 9, 12, 15]) {
    const x = (fretX(n - 1) + fretX(n)) / 2;
    if (x < boardStart) continue;
    for (const y of n === 12 ? [-0.012, 0.012] : [0]) {
      const dot = new THREE.Mesh(new THREE.CircleGeometry(0.0045, 10), ivory);
      dot.position.set(x, y, FACE + 0.0102);
      g.add(dot);
    }
  }

  // Headstock, tilted back from the nut, with three tuners a side.
  const headstock = new THREE.Group();
  headstock.position.set(NUT_X + 0.003, 0, FACE + 0.002);
  headstock.rotation.y = 0.22;
  const plate = new THREE.Mesh(
    new THREE.BoxGeometry(0.19, 0.08, 0.018),
    neckWood,
  );
  plate.position.set(0.095, 0, -0.009);
  const veneer = new THREE.Mesh(
    new THREE.BoxGeometry(0.19, 0.08, 0.002),
    rosewood,
  );
  veneer.position.set(0.095, 0, 0.001);
  headstock.add(plate, veneer);
  for (const x of [0.04, 0.09, 0.14]) {
    for (const y of [-1, 1]) {
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.004, 0.004, 0.012, 6),
        metal,
      );
      post.rotation.x = Math.PI / 2;
      post.position.set(x, y * 0.022, 0.007);
      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(0.003, 0.003, 0.03, 6),
        metal,
      );
      shaft.position.set(x, y * 0.055, -0.009);
      const button = new THREE.Mesh(
        new THREE.BoxGeometry(0.018, 0.008, 0.012),
        ivory,
      );
      button.position.set(x, y * 0.073, -0.009);
      headstock.add(post, shaft, button);
    }
  }
  g.add(headstock);

  // Six strings from saddle to nut, fanning slightly wider at the bridge.
  for (let i = 0; i < 6; i++) {
    const k = i - 2.5;
    const a: V3 = [SADDLE_X, k * 0.0105, FACE + 0.016];
    const b: V3 = [NUT_X, k * 0.0085, FACE + 0.017];
    g.add(limb(a, b, 0.0012 + (5 - i) * 0.0002, metal));
  }
  return g;
}

/**
 * Where the guitar sits in the torso, and how far its neck tilts up (about
 * 20°, as in the design). The lower bout hangs outboard of the right thigh with
 * the waist resting on it (the thigh presses in at most about 1 cm, at the
 * top of a breath), and the back sits just clear of the chest.
 */
const GUITAR_AT: V3 = [-0.45, 0.7, 0.32];
const GUITAR_TILT = 0.35;
/** Drawn size of the guitar relative to its model; the arms are posed for 1. */
const GUITAR_SCALE = 1;

/** A point on the guitar (its local x along the neck, y across it) in torso coordinates. */
function onGuitar(x: number, y = 0, dz = 0): V3 {
  const c = Math.cos(GUITAR_TILT);
  const s = Math.sin(GUITAR_TILT);
  return [
    GUITAR_AT[0] + GUITAR_SCALE * (x * c - y * s),
    GUITAR_AT[1] + GUITAR_SCALE * (x * s + y * c),
    GUITAR_AT[2] + dz,
  ];
}

/**
 * A seated camper with an acoustic guitar on their lap: right hand over the
 * soundhole, left hand on the neck.
 */
export function createCharacter(a: Appearance): Actor & { setGuitar(on: boolean): void } {
  const root = new THREE.Group();
  const skin = mat(a.skin, 0.65);
  const shirt = mat(a.shirt, 0.9);
  const trim = mat(new THREE.Color(a.shirt).multiplyScalar(0.7), 0.9);
  const scarf = mat(a.hatColor, 0.95);
  const pants = mat("#343a4d", 0.9);
  const boot = mat("#4a3324", 0.7);
  const sole = mat("#16110d", 0.9);
  const hair = mat("#33241b", 0.95);
  const dark = mat("#141414", 0.35);

  const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.95, 14), [
    mat("#5c3a22", 0.95),
    mat("#b08a5a", 0.9),
    mat("#b08a5a", 0.9),
  ]);
  seat.rotation.z = Math.PI / 2;
  seat.position.y = 0.2;
  root.add(seat);

  root.add(blob(0.25, [0, 0.5, 0.02], pants, [1.15, 0.72, 1]));

  // Torso breathes as one piece.
  const torso = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.27, 0.34, 6, 18),
    shirt,
  );
  body.position.y = 0.82;
  const hem = new THREE.Mesh(new THREE.TorusGeometry(0.255, 0.04, 8, 24), trim);
  hem.rotation.x = Math.PI / 2;
  hem.position.y = 0.58;
  const hood = blob(0.2, [0, 1.1, -0.2], shirt, [1.25, 0.8, 0.75]);
  const pocket = blob(0.13, [0, 0.72, 0.23], trim, [1.3, 0.7, 0.4]);
  const wrap = new THREE.Mesh(
    new THREE.TorusGeometry(0.17, 0.065, 10, 24),
    scarf,
  );
  wrap.rotation.x = Math.PI / 2;
  wrap.position.y = 1.13;
  const tail = limb([0.12, 1.1, 0.14], [0.15, 0.86, 0.25], 0.05, scarf);
  torso.add(body, hem, hood, pocket, wrap, tail);
  root.add(torso);

  const guitar = acousticGuitar();
  guitar.position.set(...GUITAR_AT);
  guitar.rotation.z = GUITAR_TILT;
  guitar.scale.setScalar(GUITAR_SCALE);
  // No shadow from the guitar: it would darken the lap and chest it covers.
  guitar.traverse((o) => {
    o.userData.castShadow = false;
  });
  torso.add(guitar);

  // Camper's right (-x) drapes over the lower bout and strums at the
  // soundhole's lower edge; the left (+x) cradles the neck from below.
  const playingPose: Array<{ shoulder: V3; elbow: V3; hand: V3 }> = [
    {
      shoulder: [-0.3, 1.0, 0.02],
      elbow: [-0.52, 0.94, 0.47],
      hand: onGuitar(0.169, -0.03, 0.15),
    },
    {
      shoulder: [0.3, 1.0, 0.02],
      elbow: [0.4, 0.73, 0.15],
      hand: onGuitar(0.74, -0.085, 0.03),
    },
  ];
  function createArms(pose: typeof playingPose) {
    const group = new THREE.Group();
    for (const { shoulder, elbow, hand } of pose) {
      group.add(limb(shoulder, elbow, 0.085, shirt));
      const toHand = new THREE.Vector3(...hand).sub(
        new THREE.Vector3(...elbow),
      );
      const wrist = new THREE.Vector3(...hand).addScaledVector(
        toHand.clone().normalize(),
        -0.07,
      );
      group.add(limb(elbow, wrist.toArray() as V3, 0.075, shirt));
      const cuff = new THREE.Mesh(
        new THREE.TorusGeometry(0.07, 0.022, 6, 14),
        trim,
      );
      cuff.position.copy(wrist);
      cuff.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 0, 1),
        toHand.normalize(),
      );
      group.add(cuff, blob(0.078, hand, skin, [1, 1.05, 0.8]));
    }
    return group;
  }
  const playingArms = createArms(playingPose);
  const restingArms = createArms(playingPose.map(({ shoulder }) => {
    const side = Math.sign(shoulder[0]);
    return {
      shoulder,
      elbow: [side * 0.34, 0.68, 0.13],
      hand: [side * 0.18, 0.62, 0.36],
    };
  }));
  restingArms.visible = false;
  torso.add(playingArms, restingArms);

  const standingTilt = Math.PI / 2 + 0.13;
  guitar.position.set(0, 0, 0);
  guitar.rotation.z = standingTilt;
  const standingBounds = new THREE.Box3().setFromObject(guitar, true);
  const standingAt: V3 = [0.71, -standingBounds.min.y, -0.25];
  guitar.position.set(...GUITAR_AT);
  guitar.rotation.z = GUITAR_TILT;

  for (const side of [-1, 1]) {
    root.add(
      limb([0.13 * side, 0.5, 0.05], [0.15 * side, 0.5, 0.42], 0.105, pants),
    );
    root.add(
      limb([0.15 * side, 0.48, 0.44], [0.15 * side, 0.2, 0.52], 0.09, pants),
    );
    root.add(blob(0.115, [0.15 * side, 0.1, 0.57], boot, [1, 0.85, 1.45]));
    root.add(blob(0.115, [0.15 * side, 0.035, 0.575], sole, [1.05, 0.3, 1.5]));
  }

  const head = new THREE.Group();
  head.position.y = 1.42;
  head.add(blob(0.34, [0, 0, 0], skin, [1, 0.95, 0.97]));
  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.352, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
    hair,
  );
  cap.rotation.x = -0.42;
  head.add(cap, blob(0.03, [0, -0.045, 0.335], skin, [1, 0.9, 1]));
  const smile = new THREE.Mesh(
    new THREE.TorusGeometry(0.055, 0.011, 6, 14, Math.PI),
    dark,
  );
  smile.position.set(0, -0.115, 0.312);
  smile.rotation.set(-0.15, 0, Math.PI);
  head.add(smile);
  const eyes: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    head.add(blob(0.075, [0.325 * side, -0.01, 0], skin, [0.5, 1, 0.8]));
    const eye = blob(
      0.042,
      [0.115 * side, 0.025, 0.305],
      dark,
      [1, 1.25, 0.55],
    );
    eye.add(
      blob(
        0.012,
        [0.012, 0.014, 0.04],
        new THREE.MeshBasicMaterial({ color: "#fff" }),
      ),
    );
    eyes.push(eye);
    const cheek = new THREE.Mesh(
      new THREE.CircleGeometry(0.05, 12),
      new THREE.MeshBasicMaterial({
        color: "#f08a8a",
        transparent: true,
        opacity: 0.5,
      }),
    );
    cheek.position.set(0.19 * side, -0.075, 0.292);
    cheek.lookAt(cheek.position.clone().multiplyScalar(2));
    head.add(eye, cheek);
  }
  const h = hat(a.hat, a.hatColor);
  if (h) head.add(h);
  root.add(head);

  return {
    group: root,
    setGuitar(on) {
      (on ? torso : root).add(guitar);
      guitar.position.set(...(on ? GUITAR_AT : standingAt));
      guitar.rotation.z = on ? GUITAR_TILT : standingTilt;
      playingArms.visible = on;
      restingArms.visible = !on;
    },
    update(t) {
      const breath = Math.sin(t * 1.5);
      torso.scale.set(
        1 + breath * 0.012,
        1 + breath * 0.008,
        1 + breath * 0.02,
      );
      head.position.y = 1.42 + breath * 0.006;
      // Mostly watches the fire, drifting now and then.
      head.rotation.set(
        0.12 + Math.sin(t * 0.21) * 0.03,
        Math.sin(t * 0.13) * 0.14,
        Math.sin(t * 0.17) * 0.02,
      );
      const blink = t % 4.7 < 0.13 ? 0.12 : 1;
      for (const eye of eyes) eye.scale.y = 1.25 * blink;
    },
  };
}

/** Height above the character origin where the name tag sits. */
export const NAMETAG_Y = 2.2;
