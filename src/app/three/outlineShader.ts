/**
 * Skuggningen som ritar ramen runt en vald sektion ovanpå 3D-vyn. Masken är
 * vit där sektionen syns, svart där annat syns och genomskinlig där inget är.
 * En bildpunkt utanför sektionen blir gul när den ligger inom ramens bredd
 * från sektionen och inte står framför den, så att ramen bara går runt de
 * ytterkanter som syns och aldrig över något som skymmer sektionen.
 */
export const OUTLINE_VERTEX_SHADER = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

/** Antal riktningar som söks efter sektionen runt varje bildpunkt. */
const SEARCH_DIRECTIONS = 16;
/** Längsta sökningen i bildpunkter, även på en skärm med tre bildpunkter per CSS-pixel. */
export const MAX_OUTLINE_SEARCH_PX = 16;

export const OUTLINE_FRAGMENT_SHADER = /* glsl */ `
uniform sampler2D maskTexture;
uniform sampler2D depthTexture;
uniform vec2 texelSize;
uniform float widthPx;
uniform vec3 color;
varying vec2 vUv;

const int DIRECTIONS = ${SEARCH_DIRECTIONS};
const int MAX_STEPS = ${MAX_OUTLINE_SEARCH_PX};
const float DEPTH_TOLERANCE = 1e-5;

void main() {
  if (texture2D(maskTexture, vUv).r > 0.5) discard;
  float depthHere = texture2D(depthTexture, vUv).x;
  float nearest = widthPx + 1.0;
  for (int direction = 0; direction < DIRECTIONS; direction++) {
    float angle = float(direction) * 6.28318530718 / float(DIRECTIONS);
    vec2 step = vec2(cos(angle), sin(angle)) * texelSize;
    for (int index = 1; index <= MAX_STEPS; index++) {
      float distance = float(index);
      if (distance >= nearest) break;
      vec2 uv = vUv + step * distance;
      if (texture2D(maskTexture, uv).r > 0.5) {
        // Står bildpunkten framför sektionen skymmer den sektionen, och där går ingen ram.
        if (depthHere >= texture2D(depthTexture, uv).x - DEPTH_TOLERANCE) nearest = distance;
        break;
      }
    }
  }
  float alpha = clamp(widthPx + 0.5 - nearest, 0.0, 1.0);
  if (alpha <= 0.0) discard;
  gl_FragColor = vec4(color, alpha);
  #include <colorspace_fragment>
}
`;
