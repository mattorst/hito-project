
import UPNG from "@pdf-lib/upng";
import {
  decode,
  encode,
} from "base64-arraybuffer";

/**
 * Convierte el fondo negro de la composición
 * Hito en transparencia PNG real.
 *
 * Solo debe utilizarse en tarjetas que contienen
 * textos blancos y recorrido verde lima.
 */
export function removeBlackBackground(
  pngBase64: string,
): string {
  const input = decode(pngBase64);
  const image = UPNG.decode(input);

  const rgba = new Uint8Array(
    UPNG.toRGBA8(image)[0],
  );

  for (let i = 0; i < rgba.length; i += 4) {
    const r = rgba[i];
    const g = rgba[i + 1];
    const b = rgba[i + 2];
    const a = rgba[i + 3];

    // Negro o casi negro: fondo transparente.
    if (r <= 12 && g <= 12 && b <= 12) {
      rgba[i] = 0;
      rgba[i + 1] = 0;
      rgba[i + 2] = 0;
      rgba[i + 3] = 0;
      continue;
    }

    // Conservar los píxeles de estadísticas y ruta.
    rgba[i + 3] = a;
  }

  const output = UPNG.encode(
    [rgba.buffer],
    image.width,
    image.height,
    0,
  );

  return encode(output);
}
