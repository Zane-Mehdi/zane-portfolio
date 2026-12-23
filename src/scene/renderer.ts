import {
  HalfFloatType,
  Mesh,
  PCFShadowMap,
  PerspectiveCamera,
  PMREMGenerator,
  WebGLRenderer,
  WebGLRenderTarget,
  type Camera,
  type Material,
  type Object3D,
  type Texture,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/** Phones get smaller textures, because their screens cannot show the difference. */
export const isPhone = () => Math.min(innerWidth, innerHeight) < 700;

/** The settings every canvas shares. */
export function createRenderer(canvas: HTMLCanvasElement, alpha = true) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  // Checking for errors makes the page stop and wait for every shader.
  renderer.debug.checkShaderErrors = import.meta.env.DEV;
  return renderer;
}

/** Lets the page draw a frame, so heavy work can be split up around scrolling. */
export const pause = () => new Promise<void>((done) => requestAnimationFrame(() => setTimeout(done)));

/** Prepares everything in a scene for its first drawing, without holding up the page. */
export async function prepare(
  renderer: WebGLRenderer,
  scene: Object3D,
  camera: Camera,
  target: WebGLRenderTarget | null = null,
) {
  renderer.setRenderTarget(target);
  const compiled = renderer.compileAsync(scene, camera);
  renderer.setRenderTarget(null);
  await compiled;
  const textures = new Set<Texture>();
  scene.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    for (const { map } of [o.material].flat() as (Material & { map?: Texture | null })[]) {
      if (map && !map.isRenderTargetTexture) textures.add(map);
    }
  });
  for (const texture of textures) {
    renderer.initTexture(texture);
    await pause();
  }
}

/** Soft light from all around, as if the models stood in a photo studio. */
export async function roomLight(renderer: WebGLRenderer) {
  const room = new RoomEnvironment();
  const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType });
  await prepare(renderer, room, new PerspectiveCamera(), target);
  target.dispose();
  const pmrem = new PMREMGenerator(renderer);
  const { texture } = pmrem.fromScene(room, 0.04);
  pmrem.dispose();
  room.dispose();
  await pause();
  return texture;
}
