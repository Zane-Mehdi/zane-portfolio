import { Color, type Material } from 'three';
import { COLORS } from './kit';

type Shader = Parameters<Material['onBeforeCompile']>[0];

/** Adds a few lines to a material that is otherwise left alone. */
function extend(material: Material, uniforms: Shader['uniforms'], name: string, body: string) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float worldX;\nvarying float ownY;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nworldX = (modelMatrix * vec4(position, 1.0)).x;\nownY = position.y;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying float worldX;\nvarying float ownY;\nuniform float front;\nuniform vec3 blue, chalk;',
      )
      .replace('#include <color_fragment>', `#include <color_fragment>\n${body}`);
  };
  material.customProgramCacheKey = () => name;
}

/**
 * A chalk line that crosses the pitch from the home end. Behind it the turf is blue
 * and the home side wear white, so the line-up looks like a new place, not the match.
 */
export class Sweep {
  private front = { value: -99 };
  private uniforms = {
    front: this.front,
    blue: { value: new Color(COLORS.blue) },
    chalk: { value: new Color(COLORS.chalk) },
  };

  turf(material: Material) {
    extend(
      material,
      this.uniforms,
      'sweep-turf',
      `{
        float soft = max(fwidth(worldX), 0.001);
        float behind = front - worldX;
        diffuseColor.rgb *= mix(vec3(1.0), blue / diffuse, clamp(behind / soft + 0.5, 0.0, 1.0));
        float line = clamp((0.045 - abs(behind)) / soft + 0.5, 0.0, 1.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, chalk, 0.85 * line);
      }`,
    );
  }

  /** Swaps blue for white, apart from the shorts. Nothing the away side wears is blue. */
  kit(material: Material) {
    extend(
      material,
      this.uniforms,
      'sweep-kit',
      `{
        float behind = clamp((front - worldX) / max(fwidth(worldX), 0.001) + 0.5, 0.0, 1.0);
        float isBlue = smoothstep(0.12, 0.3, vColor.b - vColor.r);
        float shorts = step(0.4, ownY) * step(ownY, 0.66);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(chalk, blue, shorts), behind * isBlue);
      }`,
    );
  }

  /** 0 is all green, 1 is all blue. Starts and ends off screen. */
  set(t: number, portrait: boolean) {
    const [from, to] = portrait ? [-14, 29] : [-22, 13];
    this.front.value = t <= 0 ? -99 : t >= 1 ? 99 : from + (to - from) * t;
  }
}
