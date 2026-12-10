import {
  RAIN_SKY_SCALE,
  initialRain,
  rainLevel,
  type RainState,
} from "../core/rain";
import { createRain } from "./rain";
import { createTarp } from "./tarp";
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import type { Identity } from "../core/identity";
import { NAMETAG_Y, createCharacter } from "./character";
import { createDog } from "./dog";
import { HORIZON, createEnvironment } from "./environment";
import { createFire } from "./fire";
import { createCookfire } from "./cookfire";
import { createSky, type Sky } from "./sky";
import { createMarshmallowSkewers } from "./marshmallow";
import { RUG_THICKNESS, createRug } from "./rug";
import { createNametag } from "./nametag";
import { MeteorShower } from "./meteors";
import { auroraLevel } from "../core/aurora";

const MAX_FPS = 30;
const MAX_PIXEL_RATIO = 1.5;
const BASE_FOV = 42;
const CAMERA_POS = new THREE.Vector3(0.7, 2.6, 7.2);
const CAMERA_TARGET = new THREE.Vector3(0, 1.55, -0.6);
/** The dog lies at the camper's side nearer the camera (seat-local x, z). */
const DOG_OFFSET = { x: -1.45, z: -0.15, turn: 0.35 };
const FRAME_ASPECT = 1.4;
const FOG_NEAR = 9;
const FOG_FAR = 24;
/** Seat: 2.2 from the fire, behind-left as seen from the camera, facing the fire. */
const SEAT = new THREE.Vector3(-1.35, 0, -1.74);
/** Small cooking fire beside the campfire, clear of its stone ring and skewers. */
const COOKFIRE_AT = new THREE.Vector3(-1.6, 0, 0.4);

function disposeTree(obj: THREE.Object3D) {
  obj.traverse((o) => {
    const mesh = o as THREE.Mesh;
    mesh.geometry?.dispose();
    const m = mesh.material;
    (Array.isArray(m) ? m : m ? [m] : []).forEach((x) => {
      (x as THREE.SpriteMaterial).map?.dispose();
      x.dispose();
    });
  });
}

export class Stage {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly composer: EffectComposer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(BASE_FOV, 1, 0.1, 200);
  private readonly fire = createFire();
  private readonly cookfire = createCookfire();
  private readonly environment = createEnvironment();
  private readonly dog = createDog();
  private self: ReturnType<typeof createCharacter> | null = null;
  private guitarOn = true;
  private readonly seat = new THREE.Group();
  private readonly timer = new THREE.Timer();
  private sinceRender = 0;
  private sky: Sky | null = null;
  private skyDim = 1;
  private rain = initialRain(false);
  private readonly rainfall = createRain();
  private readonly tarp = createTarp();
  private readonly meteors = new MeteorShower();
  private aurora: { startedAt: number; colors: readonly string[] } | null =
    null;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: "low-power",
    });
    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO),
    );
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = true;

    // HDR pipeline: scene → bloom (only the fire's over-bright parts) → tone mapping.
    const target = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      samples: 4,
    });
    this.composer = new EffectComposer(this.renderer, target);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(
      new UnrealBloomPass(new THREE.Vector2(1, 1), 0.32, 0.6, 1.0),
    );
    this.composer.addPass(new OutputPass());

    this.scene.background = HORIZON;
    this.scene.fog = new THREE.Fog(HORIZON, FOG_NEAR, FOG_FAR);

    // Pulled back and tilted up a little so more of the night sky shows.
    this.camera.position.set(CAMERA_POS.x, CAMERA_POS.y, CAMERA_POS.z);
    this.camera.lookAt(CAMERA_TARGET);

    this.scene.add(new THREE.HemisphereLight(0x4a5f8a, 0x0e140e, 0.75));
    const moon = new THREE.DirectionalLight(0x8fa6d6, 0.5);
    moon.position.set(-6, 10, -4);
    this.scene.add(moon);

    this.scene.add(this.environment.group);
    this.updateSky(new Date());
    this.scene.add(this.fire.group);
    this.cookfire.group.position.copy(COOKFIRE_AT);
    this.scene.add(this.cookfire.group);
    this.scene.add(this.meteors.mesh, this.rainfall.mesh);

    // Raised by the rug's thickness: the camper sits on it.
    this.seat.position.set(SEAT.x, RUG_THICKNESS, SEAT.z);
    this.seat.rotation.y = Math.atan2(-SEAT.x, -SEAT.z);
    this.scene.add(this.seat);
    // Separate rig with the seat's transform so rerolling the character keeps it.
    this.tarp.group.position.copy(SEAT);
    this.tarp.group.rotation.y = this.seat.rotation.y;
    this.scene.add(this.tarp.group);
    this.tarp.group.add(createRug());
    this.tarp.group.updateMatrixWorld(true);
    this.rainfall.setShelter(
      this.tarp.group.matrixWorld.clone().invert(),
      this.tarp.shelter,
    );

    // The dog lies beside the seat, nose toward the fire.
    const turn = this.seat.rotation.y;
    this.dog.group.position.set(
      SEAT.x + DOG_OFFSET.x * Math.cos(turn) + DOG_OFFSET.z * Math.sin(turn),
      RUG_THICKNESS,
      SEAT.z - DOG_OFFSET.x * Math.sin(turn) + DOG_OFFSET.z * Math.cos(turn),
    );
    const d = this.dog.group.position;
    this.dog.group.rotation.y = Math.atan2(-d.x, -d.z) + DOG_OFFSET.turn;
    this.dog.group.traverse((o) => {
      o.castShadow = true;
      o.receiveShadow = true;
    });
    this.scene.add(this.dog.group);
    this.scene.add(createMarshmallowSkewers());

    this.timer.connect(document);
    this.resize();
    window.addEventListener("resize", this.resize);
    // rAF-backed: pauses automatically while the tab is hidden.
    this.renderer.setAnimationLoop(this.tick);
  }

  setGuitar(on: boolean): void {
    this.guitarOn = on;
    this.self?.setGuitar(on);
  }

  setSelf(identity: Identity): void {
    this.seat.children.slice().forEach((c) => {
      this.seat.remove(c);
      disposeTree(c);
    });
    this.self = createCharacter(identity.appearance);
    this.self.setGuitar(this.guitarOn);
    this.self.group.traverse((o) => {
      // A part may opt out of casting by setting `userData.castShadow = false`.
      o.castShadow = o.userData.castShadow !== false;
      o.receiveShadow = true;
    });
    this.seat.add(this.self.group);
    const tag = createNametag(identity.name);
    tag.position.y = NAMETAG_Y;
    this.seat.add(tag);
  }

  /** Rebuilds the star field for the night that `now` belongs to. */
  updateSky(now: Date): void {
    if (this.sky) {
      this.scene.remove(this.sky.group);
      disposeTree(this.sky.group);
    }
    this.sky = createSky(now);
    this.sky.setDim(this.skyDim);
    this.scene.add(this.sky.group);
  }

  flare(): void {
    this.fire.flare();
  }

  /** Starts a short meteor shower; wall-clock timing catches up after a hidden tab. */
  startWish(startedAt: number): void {
    this.meteors.start(startedAt, Math.random);
  }

  /** Throws aurora powder on the fire: coloured flames for a while, by wall clock. */
  startAurora(startedAt: number, colors: readonly string[]): void {
    this.aurora = { startedAt, colors };
  }

  setRain(state: RainState): void {
    this.rain = state;
  }

  dispose(): void {
    this.renderer.setAnimationLoop(null);
    this.timer.dispose();
    window.removeEventListener("resize", this.resize);
    disposeTree(this.scene);
    this.composer.dispose();
    this.renderer.dispose();
  }

  private readonly resize = () => {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(w, h);
    const aspect = w / h;
    this.camera.aspect = aspect;
    // Keep the fire and the seat in frame on narrow/portrait windows by
    // holding the horizontal field of view at what BASE_FOV gives at FRAME_ASPECT.
    const half = THREE.MathUtils.degToRad(BASE_FOV / 2);
    this.camera.fov =
      aspect >= FRAME_ASPECT
        ? BASE_FOV
        : Math.min(
            100,
            THREE.MathUtils.radToDeg(
              2 * Math.atan((Math.tan(half) * FRAME_ASPECT) / aspect),
            ),
          );
    this.camera.updateProjectionMatrix();
    const bufferH = h * this.renderer.getPixelRatio();
    const pxPerUnit =
      bufferH / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)));
    this.fire.setPointScale(pxPerUnit);
    this.cookfire.setPointScale(pxPerUnit);
    this.environment.setPointScale(pxPerUnit);
  };

  private readonly tick = (timestamp: number) => {
    this.timer.update(timestamp);
    // Clamp so returning from a hidden tab doesn't jump the simulation.
    const dt = Math.min(this.timer.getDelta(), 0.1);
    this.sinceRender += dt;
    if (this.sinceRender < 1 / MAX_FPS - 0.002) return;
    const rain = rainLevel(this.rain, Date.now());
    this.fire.setRain(rain);
    this.fire.update(this.sinceRender);
    this.cookfire.setRain(rain);
    this.cookfire.update(this.sinceRender);
    const elapsed = this.timer.getElapsed();
    this.environment.setRain(rain);
    this.environment.update(elapsed, this.fire.light);
    this.rainfall.update(elapsed, rain, this.fire.light);
    this.skyDim = THREE.MathUtils.lerp(1, RAIN_SKY_SCALE, rain);
    this.sky?.setDim(this.skyDim);
    const fog = this.scene.fog as THREE.Fog;
    fog.near = THREE.MathUtils.lerp(FOG_NEAR, 5, rain);
    fog.far = THREE.MathUtils.lerp(FOG_FAR, 16, rain);
    this.self?.update(elapsed);
    this.dog.update(elapsed);
    if (this.aurora) {
      const level = auroraLevel(this.aurora.startedAt, Date.now());
      this.fire.setAurora(this.aurora.colors, level);
      // Keep it through the first frame (level 0 at the very start), drop it once burnt out.
      if (level === 0 && Date.now() > this.aurora.startedAt) this.aurora = null;
    }
    this.meteors.update(
      Date.now(),
      this.camera,
      this.canvas.clientHeight || window.innerHeight,
    );
    this.sinceRender = 0;
    this.composer.render();
  };
}
