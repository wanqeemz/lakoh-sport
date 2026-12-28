"use client";
// PAPARAN 3D JERSI (React Three Fiber / Three.js): model 3D, tekstur reka bentuk,
// lampu studio, zum, pusing dan tangkap gambar pratonton.

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { ContactShadows, Environment, OrbitControls } from "@react-three/drei";
import { Component, Suspense, useEffect, useMemo, useRef, type MutableRefObject, type ReactNode } from "react";
import * as THREE from "three";

import { pieceColor, type JerseyDesign, type JerseyPiece } from "@/lib/jersey-design";
import type { JerseyTemplate } from "./template/jersey-template";
import { renderTemplate, textureTransform, type Player } from "./template/render-template";

// React Three Fiber 9 masih mencipta THREE.Clock di dalamnya (bukan kod kita), jadi
// Three.js baharu memberi amaran "Clock deprecated". Tapis amaran itu SAHAJA;
// mesej Three.js lain tetap dipaparkan seperti biasa.
const CLOCK_DEPRECATED = "THREE.Clock: This module has been deprecated";
const previousConsole = THREE.getConsoleFunction();
THREE.setConsoleFunction((type, message, ...params) => {
  if (type === "warn" && message.startsWith(CLOCK_DEPRECATED)) return;
  if (previousConsole) previousConsole(type, message, ...params);
  else console[type](message, ...params);
});

/**
 * 3D output of the jersey template. The template (2D pattern pieces) is drawn
 * into the shirt's UV texture with the same renderer as the editor, then lit
 * like fabric — so folds and shading fall over the print like a mockup.
 */

const MODEL_HEIGHT = 2.5; // world units on screen
const MODEL_UNITS_HEIGHT = 38; // jersey models are normalised to 38 units tall
const TEXTURE_SIZE = 2048;

// CaptureFn: fungsi yang mengambil gambar pratonton jersi (depan dan belakang) sebagai fail PNG.
export type CaptureFn = () => Promise<Blob>;

/** "light": bright product shot. "dark": charcoal studio with a top spotlight and rim lights. */
// StudioMode: dua suasana cahaya: light (latar terang) dan dark (studio gelap dengan lampu sorot).
export type StudioMode = "light" | "dark";
const ENVIRONMENT_INTENSITY: Record<StudioMode, number> = { light: 0.55, dark: 0.2 };

type CustomJersey3DProps = {
  template: JerseyTemplate;
  design: JerseyDesign;
  images: Map<string, CanvasImageSource>;
  /** Changes whenever images or fonts finish loading. */
  assetsVersion: number;
  player: Player;
  /** Part to show; the camera turns to it whenever nonce changes. */
  view: { piece: JerseyPiece; nonce: number };
  /** Zoom buttons: step -1 = closer, 1 = further; applied whenever nonce changes. */
  zoom?: { step: number; nonce: number };
  captureRef?: MutableRefObject<CaptureFn | null>;
  studio?: StudioMode;
  /** The graphics card dropped the view and the browser didn't bring it back. */
  onContextLost?: () => void;
};

/** Fine polyester-knit bump pattern, tiled over the whole shirt. */
// Tekstur 'kain rajut' supaya permukaan jersi nampak seperti fabrik sebenar.
// FUNGSI: makeKnitBumpTexture - jana tekstur 'kain rajut' halus secara prosedural (tanpa fail gambar), supaya permukaan jersi nampak seperti fabrik sebenar.
function makeKnitBumpTexture(repeatU: number, repeatV: number) {
  const size = 128;
  const cells = 8;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#7a7a7a";
    ctx.fillRect(0, 0, size, size);
    const cell = size / cells;
    for (let row = 0; row < cells; row++) {
      for (let col = 0; col < cells; col++) {
        // Offset every other row, like knitted loops.
        const cx = (col + (row % 2 ? 0.5 : 0)) * cell + cell / 2;
        const cy = row * cell + cell / 2;
        for (const dx of [0, size]) {
          const gradient = ctx.createRadialGradient(cx - dx, cy, 0, cx - dx, cy, cell * 0.55);
          gradient.addColorStop(0, "#d0d0d0");
          gradient.addColorStop(1, "rgba(122,122,122,0)");
          ctx.fillStyle = gradient;
          ctx.beginPath();
          ctx.ellipse(cx - dx, cy, cell * 0.45, cell * 0.55, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatU, repeatV); // about one knit cell per 2 cm
  texture.colorSpace = THREE.NoColorSpace;
  return texture;
}

/** Draw the template into the shirt texture. */
// Lukis reka bentuk 2D ke tekstur yang dibalut pada model 3D.
/**
 * FUNGSI: paintTexture
 * APA: Lukis reka bentuk semasa pada kanvas tekstur, menggunakan renderTemplate dalam mod "texture",
 *   kemudian beritahu Three.js bahawa tekstur sudah berubah (needsUpdate) supaya model 3D dikemas kini.
 */
function paintTexture(
  canvas: HTMLCanvasElement,
  texture: THREE.CanvasTexture,
  props: Pick<CustomJersey3DProps, "template" | "design" | "images" | "player">
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = pieceColor(props.design, "FRONT");
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  renderTemplate(ctx, {
    template: props.template,
    design: props.design,
    images: props.images,
    player: props.player,
    transform: textureTransform(props.template, canvas.width),
    mode: "texture",
  });
  texture.needsUpdate = true;
}

// Model jersi 3D dengan tekstur reka bentuk.
/**
 * KOMPONEN: JerseyModel
 * APA: Model jersi 3D. Kanvas 2D (TEXTURE_SIZE x TEXTURE_SIZE) dijadikan CanvasTexture dan dibalut pada model
 *   melalui koordinat UV. Setiap kali reka bentuk berubah, paintTexture melukis semula, jadi 3D berubah serta-merta.
 *   flipY = false kerana UV fail glTF bermula dari atas.
 */
function JerseyModel({ template, design, images, assetsVersion, player }: Omit<CustomJersey3DProps, "view" | "captureRef">) {
  // --- Shirt texture drawn from the template -------------------------------
  const canvas = useMemo(() => {
    const element = document.createElement("canvas");
    element.width = TEXTURE_SIZE;
    element.height = TEXTURE_SIZE;
    return element;
  }, []);
  const texture = useMemo(() => {
    const map = new THREE.CanvasTexture(canvas);
    map.flipY = false; // glTF UVs: v = 0 is the first row
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    return map;
  }, [canvas]);

  // Repaint (at most once per frame) whenever the design or assets change.
  useEffect(() => {
    const frame = requestAnimationFrame(() => paintTexture(canvas, texture, { template, design, images, player }));
    return () => cancelAnimationFrame(frame);
  }, [canvas, texture, template, design, images, player, assetsVersion]);

  // --- Lit fabric material --------------------------------------------------
  const knit = useMemo(() => makeKnitBumpTexture(template.width, template.height), [template]);
  const material = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: texture,
        roughness: 0.82,
        metalness: 0,
        bumpMap: knit,
        bumpScale: 0.6,
        side: THREE.DoubleSide,
      }),
    [texture, knit]
  );
  useEffect(
    () => () => {
      material.dispose();
      knit.dispose();
    },
    [material, knit]
  );
  useEffect(() => () => texture.dispose(), [texture]);

  // Buttons and armhole binding: solid trim (collar) colour.
  const trimColor = pieceColor(design, "COLLAR");

  // Every model is 38 units tall, centred in x/z with its hem at y = 0.
  const scale = MODEL_HEIGHT / MODEL_UNITS_HEIGHT;

  return (
    <group position={[0, -MODEL_HEIGHT / 2, 0]} scale={scale}>
      {template.parts.map(({ piece, geometry }) => (
        <mesh key={piece} geometry={geometry} material={material} castShadow receiveShadow />
      ))}
      {template.trims.map((geometry, index) => (
        <mesh key={index} geometry={geometry} castShadow receiveShadow>
          <meshStandardMaterial color={trimColor} roughness={0.6} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * Where the camera looks for each part: angle around the shirt (0 = front,
 * +90 = the wearer's left), height above it and the point it looks at
 * (screen units; the shirt is 2.5 tall, centred on 0).
 */
const PART_VIEWS: Record<JerseyPiece, { azimuth: number; elevation: number; targetY: number; distance: number }> = {
  FRONT: { azimuth: 0, elevation: 4, targetY: 0, distance: 5 },
  BACK: { azimuth: 180, elevation: 4, targetY: 0, distance: 5 },
  SLEEVE_LEFT: { azimuth: 75, elevation: 12, targetY: 0.45, distance: 3.9 },
  SLEEVE_RIGHT: { azimuth: -75, elevation: 12, targetY: 0.45, distance: 3.9 },
  SIDE_LEFT: { azimuth: 90, elevation: 0, targetY: -0.2, distance: 4.4 },
  SIDE_RIGHT: { azimuth: -90, elevation: 0, targetY: -0.2, distance: 4.4 },
  COLLAR: { azimuth: 0, elevation: 35, targetY: 0.9, distance: 3.4 },
  PLACKET: { azimuth: 0, elevation: 15, targetY: 0.7, distance: 3.4 },
  CUFF_LEFT: { azimuth: 80, elevation: 8, targetY: 0.25, distance: 3.6 },
  CUFF_RIGHT: { azimuth: -80, elevation: 8, targetY: 0.25, distance: 3.6 },
  WAIST: { azimuth: 0, elevation: -12, targetY: -1, distance: 3.8 },
};

/** Glide the camera to the part the page asks for. */
// How close / far the camera may go (the whole shirt fits at about 5).
// MIN/MAX_CAMERA_DISTANCE: had zum kamera, supaya pengguna tidak masuk ke dalam jersi atau terlalu jauh.
export const MIN_CAMERA_DISTANCE = 2.4;
export const MAX_CAMERA_DISTANCE = 14;
const ZOOM_FACTOR = 1.35;

/** Glides the camera closer or further along its current line of sight. */
// Kawal zum kamera.
// KOMPONEN: ZoomController - butang zum + / - menggerakkan kamera mendekat atau menjauh dengan lancar.
function ZoomController({ zoom }: { zoom?: CustomJersey3DProps["zoom"] }) {
  const camera = useThree((state) => state.camera);
  const controls = useThree((state) => state.controls) as unknown as { update?: () => void; target?: THREE.Vector3 } | null;
  const goal = useRef<{ position: THREE.Vector3; frames: number } | null>(null);

  useEffect(() => {
    if (!zoom || zoom.nonce === 0 || !controls?.target) return;
    const offset = camera.position.clone().sub(controls.target);
    const distance = THREE.MathUtils.clamp(
      offset.length() * (zoom.step > 0 ? ZOOM_FACTOR : 1 / ZOOM_FACTOR),
      MIN_CAMERA_DISTANCE,
      MAX_CAMERA_DISTANCE
    );
    goal.current = { position: controls.target.clone().add(offset.setLength(distance)), frames: 30 };
    // Only a new button press should start a glide.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom?.nonce]);

  useFrame(() => {
    const current = goal.current;
    if (!current) return;
    camera.position.lerp(current.position, current.frames <= 1 ? 1 : 0.18);
    controls?.update?.();
    current.frames -= 1;
    if (current.frames <= 0) goal.current = null;
  });

  return null;
}

// Pusing kamera ke pandangan depan/belakang/sisi.
// KOMPONEN: ViewController - putar kamera ke bahagian yang dipilih (depan, belakang, lengan) bila butang ditekan.
function ViewController({ view }: { view: CustomJersey3DProps["view"] }) {
  const camera = useThree((state) => state.camera);
  const controls = useThree((state) => state.controls) as unknown as {
    update?: () => void;
    target?: THREE.Vector3;
    addEventListener?: (type: string, listener: () => void) => void;
    removeEventListener?: (type: string, listener: () => void) => void;
  } | null;
  const goal = useRef<{ position: THREE.Vector3; target: THREE.Vector3; frames: number } | null>(null);

  useEffect(() => {
    if (view.nonce === 0) return;
    const { azimuth, elevation, targetY, distance } = PART_VIEWS[view.piece];
    const [a, e] = [(azimuth * Math.PI) / 180, (elevation * Math.PI) / 180];
    const target = new THREE.Vector3(0, targetY, 0);
    const position = target.clone().add(new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)).multiplyScalar(distance));
    goal.current = { position, target, frames: 40 };
  }, [view]);

  // Dragging the view yourself stops the glide.
  useEffect(() => {
    if (!controls?.addEventListener) return;
    const stop = () => (goal.current = null);
    controls.addEventListener("start", stop);
    return () => controls.removeEventListener?.("start", stop);
  }, [controls]);

  useFrame(() => {
    const current = goal.current;
    if (!current || !controls?.target) return;
    // Ease out: close 15% of the remaining distance each frame, land exactly on the last one.
    const alpha = current.frames <= 1 ? 1 : 0.15;
    camera.position.lerp(current.position, alpha);
    controls.target.lerp(current.target, alpha);
    controls.update?.();
    current.frames -= 1;
    if (current.frames <= 0) goal.current = null;
  });

  return null;
}

/**
 * Exposes capture(): renders the front and back with a fixed camera and
 * returns one PNG with both views side by side (used as the order preview).
 */
// Tangkap gambar pratonton 3D (disimpan bersama pesanan).
/**
 * KOMPONEN: CaptureBridge
 * APA: Sediakan fungsi tangkap gambar pratonton: kamera dipusing ke depan dan belakang, setiap satu dilukis dengan
 *   studio cerah (walaupun pelanggan sedang melihat studio gelap), digabung menjadi satu PNG, kemudian kamera dikembalikan.
 *   Gambar ini dimuat naik sebagai PREVIEW dan dipaparkan dalam troli, pesanan dan My Designs.
 */
function CaptureBridge({ captureRef }: { captureRef: MutableRefObject<CaptureFn | null> }) {
  const { gl, scene, camera, controls } = useThree();

  useEffect(() => {
    captureRef.current = async () => {
      const savedPosition = camera.position.clone();
      const savedQuaternion = camera.quaternion.clone();
      const shots: HTMLCanvasElement[] = [];

      // Previews are always taken with the light studio, whatever the customer is viewing.
      const rigs = ["studio-light", "studio-dark"].map((name) => scene.getObjectByName(name));
      const savedVisible = rigs.map((rig) => rig?.visible ?? false);
      const savedEnvironment = scene.environmentIntensity;
      if (rigs[0]) rigs[0].visible = true;
      if (rigs[1]) rigs[1].visible = false;
      scene.environmentIntensity = ENVIRONMENT_INTENSITY.light;

      for (const z of [5.2, -5.2]) {
        camera.position.set(0, 0.15, z);
        camera.lookAt(0, 0, 0);
        camera.updateMatrixWorld();
        gl.render(scene, camera);
        const shot = document.createElement("canvas");
        shot.width = gl.domElement.width;
        shot.height = gl.domElement.height;
        shot.getContext("2d")?.drawImage(gl.domElement, 0, 0);
        shots.push(shot);
      }

      rigs.forEach((rig, index) => {
        if (rig) rig.visible = savedVisible[index];
      });
      scene.environmentIntensity = savedEnvironment;
      camera.position.copy(savedPosition);
      camera.quaternion.copy(savedQuaternion);
      (controls as unknown as { update?: () => void } | null)?.update?.();

      // Combine front + back on a light background, max 640px per view.
      const ratio = Math.min(1, 640 / shots[0].width);
      const w = Math.round(shots[0].width * ratio);
      const h = Math.round(shots[0].height * ratio);
      const out = document.createElement("canvas");
      out.width = w * 2;
      out.height = h;
      const ctx = out.getContext("2d");
      if (!ctx) throw new Error("Unable to create preview");
      ctx.fillStyle = "#EEF1F5";
      ctx.fillRect(0, 0, out.width, out.height);
      shots.forEach((shot, index) => ctx.drawImage(shot, index * w, 0, w, h));

      return new Promise<Blob>((resolve, reject) =>
        out.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Unable to create preview"))), "image/png")
      );
    };

    return () => {
      captureRef.current = null;
    };
  }, [captureRef, gl, scene, camera, controls]);

  return null;
}

/**
 * Both lighting rigs stay mounted; only the chosen one is visible (switching is
 * instant, and the preview capture can borrow the light rig).
 */
// Lampu studio (terang atau gelap).
// KOMPONEN: StudioLights - susunan lampu dan latar bagi studio cerah atau gelap.
function StudioLights({ mode }: { mode: StudioMode }) {
  const scene = useThree((state) => state.scene);
  const spot = useRef<THREE.SpotLight>(null);

  useEffect(() => {
    const light = spot.current;
    if (!light) return;
    light.target.position.set(0, -0.4, 0);
    scene.add(light.target);
    return () => {
      scene.remove(light.target);
    };
  }, [scene]);

  return (
    <>
      <group name="studio-light" visible={mode === "light"}>
        {/* Soft studio lighting with a clear key light so folds shade the print. */}
        <hemisphereLight args={["#ffffff", "#9aa3ad", 0.45]} />
        <directionalLight
          position={[2.5, 4, 5]}
          intensity={2.2}
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-bias={-0.0004}
          shadow-normalBias={0.02}
        />
        <directionalLight position={[-4, 2, -4]} intensity={0.9} />
        <directionalLight position={[-3, 1, 4]} intensity={0.5} />
        <ContactShadows position={[0, -1.35, 0]} opacity={0.3} scale={4} blur={2.5} />
      </group>

      <group name="studio-dark" visible={mode === "dark"}>
        {/* Very little ambient light, so the shape comes from the spot and the rims. */}
        <hemisphereLight args={["#dfe6f0", "#0b0d12", 0.22]} />
        {/* Top spotlight: bright shoulders and chest, falling off towards the hem. */}
        <spotLight
          ref={spot}
          position={[0, 6.5, 2.2]}
          angle={0.45}
          penumbra={0.9}
          intensity={95}
          distance={16}
          decay={1.7}
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-bias={-0.0004}
          shadow-normalBias={0.02}
        />
        {/* Gentle front fill keeps the print readable without flattening the folds. */}
        <directionalLight position={[0, 1.2, 5]} intensity={0.6} />
        {/* Rim lights from behind: a cool edge on the left, a warm edge on the right. */}
        <directionalLight position={[-4.5, 2.5, -3]} intensity={2.1} color="#d8e6ff" />
        <directionalLight position={[4.5, 2.5, -3]} intensity={1.7} color="#fff0dc" />
        {/* Soft contact shadow under the shirt (the lit floor spot is drawn behind the canvas). */}
        <ContactShadows position={[0, -1.35, 0]} opacity={0.7} scale={3.4} blur={2.8} far={2} color="#000000" />
      </group>
    </>
  );
}

/** Reflections are only polish: without them the shirt is still lit by StudioLights. */
// Jika fail cahaya gagal dimuat, jersi tetap dipaparkan.
class OptionalReflections extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** Phones drop WebGL when memory is low. Usually it comes back by itself; if not, start the view again. */
// Pulihkan paparan 3D jika pelayar melepaskan kad grafik.
/**
 * KOMPONEN: ContextGuard
 * APA: Jika kad grafik "kehilangan" paparan 3D (WebGL context lost) dan pelayar tidak memulihkannya dalam 3 saat,
 *   beritahu designer supaya ia menunjukkan pratonton 2D. Halaman kekal boleh digunakan.
 */
function ContextGuard({ onLost }: { onLost: () => void }) {
  const canvas = useThree((state) => state.gl.domElement);
  const callback = useRef(onLost);
  useEffect(() => {
    callback.current = onLost;
  }, [onLost]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const lost = () => {
      timer = setTimeout(() => canvas.isConnected && callback.current(), 3000);
    };
    const restored = () => clearTimeout(timer);
    canvas.addEventListener("webglcontextlost", lost);
    canvas.addEventListener("webglcontextrestored", restored);
    return () => {
      clearTimeout(timer);
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", restored);
    };
  }, [canvas]);

  return null;
}

// Komponen utama paparan 3D.
/**
 * KOMPONEN: CustomJersey3D (paparan 3D utama)
 * APA: Kanvas React Three Fiber yang mengandungi model jersi, lampu studio, bayang, dan OrbitControls
 *   (seret untuk pusing, skrol untuk zum).
 * React Three Fiber membolehkan Three.js ditulis sebagai komponen React: <Canvas>, <mesh>, dan lain-lain.
 */
export function CustomJersey3D({ captureRef, view, zoom, studio = "light", onContextLost, ...modelProps }: CustomJersey3DProps) {
  return (
    <Canvas
      camera={{ position: [0, 0.2, 5], fov: 42 }}
      // PCF biasa (Three.js baharu sudah buang PCFSoft; ini yang memang digunakan).
      shadows="percentage"
      gl={{ antialias: true, alpha: true, preserveDrawingBuffer: true }}
    >
      <Suspense fallback={null}>
        <StudioLights mode={studio} />

        <JerseyModel {...modelProps} />
      </Suspense>

      {/* Own file and own Suspense: the jersey must never wait for the reflections. */}
      <OptionalReflections>
        <Suspense fallback={null}>
          <Environment files="/hdri/studio_small_03_1k.hdr" environmentIntensity={ENVIRONMENT_INTENSITY[studio]} />
        </Suspense>
      </OptionalReflections>

      <OrbitControls
        makeDefault
        enablePan={false}
        minDistance={MIN_CAMERA_DISTANCE}
        maxDistance={MAX_CAMERA_DISTANCE}
        minPolarAngle={Math.PI / 4}
        maxPolarAngle={Math.PI / 1.6}
      />
      <ViewController view={view} />
      <ZoomController zoom={zoom} />
      {onContextLost && <ContextGuard onLost={onContextLost} />}
      {captureRef && <CaptureBridge captureRef={captureRef} />}
    </Canvas>
  );
}
