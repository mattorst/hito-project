
import { forwardRef, memo } from "react";
import Svg, {
  G,
  Path,
  Text as SvgText,
} from "react-native-svg";

import type {
  ShareCoordinate,
  TrekkingShareData,
} from "../services/trekkingShareData";

const LIME = "#C6FF4D";
const WHITE = "#FFFFFF";

const WIDTH = 360;
const HEIGHT = 640;

const MAP_WIDTH = 320;
const MAP_HEIGHT = 195;

export const SHARE_CARD_WIDTH = WIDTH;
export const SHARE_CARD_HEIGHT = HEIGHT;

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) {
    return "—";
  }

  const total = Math.round(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;

  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }

  return `${minutes}m ${String(secs).padStart(2, "0")}s`;
}

function formatPace(seconds: number | null): string {
  if (
    seconds === null ||
    !Number.isFinite(seconds) ||
    seconds <= 0
  ) {
    return "—";
  }

  const rounded = Math.round(seconds);
  const minutes = Math.floor(rounded / 60);
  const secs = rounded % 60;

  return `${minutes}:${String(secs).padStart(2, "0")} /km`;
}

function createPaths(
  coordinates: ShareCoordinate[],
): string[] {
  if (coordinates.length < 2) {
    return [];
  }

  // Conservamos los límites geográficos,
  // el orden y los cortes del recorrido GPS.
  const valid = coordinates.filter(
    (point) =>
      Number.isFinite(point.latitude) &&
      Number.isFinite(point.longitude) &&
      point.latitude >= -90 &&
      point.latitude <= 90 &&
      point.longitude >= -180 &&
      point.longitude <= 180,
  );

  if (valid.length < 2) {
    return [];
  }

  let minLat = Infinity;
  let maxLat = -Infinity;
  let sumLat = 0;

  for (const point of valid) {
    minLat = Math.min(minLat, point.latitude);
    maxLat = Math.max(maxLat, point.latitude);
    sumLat += point.latitude;
  }

  const meanLat = sumLat / valid.length;

  const lonScale = Math.max(
    0.05,
    Math.cos((meanLat * Math.PI) / 180),
  );

  const xs: number[] = [];

  let minX = Infinity;
  let maxX = -Infinity;

  for (const point of valid) {
    const x = point.longitude * lonScale;
    xs.push(x);

    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
  }

  const rangeX = Math.max(maxX - minX, 0.000001);
  const rangeY = Math.max(maxLat - minLat, 0.000001);

  // La escala se comparte entre ambos ejes,
  // evitando deformar el recorrido.
  const scale = Math.min(
    265 / rangeX,
    160 / rangeY,
  );

  const offsetX = (MAP_WIDTH - rangeX * scale) / 2;
  const offsetY = (MAP_HEIGHT - rangeY * scale) / 2;

  const paths: string[] = [];

  let currentPath = "";
  let count = 0;

  valid.forEach((point, index) => {
    const x = offsetX + (xs[index] - minX) * scale;
    const y = offsetY + (maxLat - point.latitude) * scale;

    const command = `${x.toFixed(1)} ${y.toFixed(1)}`;

    if (point.breakBefore || count === 0) {
      if (count >= 2) {
        paths.push(currentPath);
      }

      currentPath = `M ${command}`;
      count = 1;
    } else {
      currentPath += ` L ${command}`;
      count += 1;
    }
  });

  if (count >= 2) {
    paths.push(currentPath);
  }

  return paths;
}

function Stat({
  label,
  value,
  labelY,
}: {
  label: string;
  value: string;
  labelY: number;
}) {
  return (
    <G>
      <SvgText
        x={WIDTH / 2}
        y={labelY}
        fontSize={13}
        fontFamily="sans-serif"
        fontWeight="500"
        fill={WHITE}
        textAnchor="middle"
      >
        {label}
      </SvgText>

      <SvgText
        x={WIDTH / 2}
        y={labelY + 38}
        fontSize={32}
        fontFamily="sans-serif"
        fontWeight="800"
        letterSpacing={-0.8}
        fill={WHITE}
        textAnchor="middle"
      >
        {value}
      </SvgText>
    </G>
  );
}

function shortenTrailName(name: string): string {
  const clean = name.trim() || "Sendero";

  // Evita que un nombre largo se salga
  // de los límites de la imagen.
  if (clean.length > 39) {
    return `${clean.slice(0, 36).trimEnd()}…`;
  }

  return clean;
}

const TrekkingShareCardBase = forwardRef<
  Svg,
  { data: TrekkingShareData }
>(function TrekkingShareCard({ data }, ref) {
  const paths = createPaths(data.coordinates);

  const distance =
    data.distanceKm !== null &&
    Number.isFinite(data.distanceKm)
      ? `${data.distanceKm.toFixed(2)} km`
      : "—";

  const altitude =
    data.maxAltitudeMeters !== null &&
    Number.isFinite(data.maxAltitudeMeters)
      ? `${Math.round(data.maxAltitudeMeters)} m`
      : "—";

  return (
    <Svg
      ref={ref}
      width={WIDTH}
      height={HEIGHT}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
    >
      {/* No agregar un Rect de fondo.
          Todo lo no dibujado queda transparente. */}

      <Stat
        label="Distancia"
        value={distance}
        labelY={48}
      />

      <Stat
        label="Ritmo"
        value={formatPace(data.paceSecondsPerKm)}
        labelY={123}
      />

      <Stat
        label="Duración"
        value={formatDuration(data.durationSeconds)}
        labelY={198}
      />

      <Stat
        label="Altitud máxima"
        value={altitude}
        labelY={273}
      />

      {/* Ruta real debajo de la altitud */}

      <G x={20} y={344}>
        {paths.length > 0 ? (
          paths.map((path, index) => (
            <Path
              key={index}
              d={path}
              fill="none"
              stroke={LIME}
              strokeWidth={3}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))
        ) : (
          <SvgText
            x={MAP_WIDTH / 2}
            y={MAP_HEIGHT / 2}
            fontSize={12}
            fontFamily="sans-serif"
            fill={WHITE}
            opacity={0.75}
            textAnchor="middle"
          >
            Sin trazado GPS disponible
          </SvgText>
        )}
      </G>

      {/* Nombre real del sendero */}

      <SvgText
        x={WIDTH / 2}
        y={579}
        fontSize={12}
        fontFamily="sans-serif"
        fontWeight="600"
        letterSpacing={0.7}
        fill={WHITE}
        textAnchor="middle"
      >
        {shortenTrailName(
          data.trailName,
        ).toUpperCase()}
      </SvgText>

      {/* Firma HITO, pequeña y sin efectos */}

      <SvgText
        x={WIDTH / 2}
        y={615}
        fontSize={23}
        fontFamily="sans-serif"
        fontWeight="900"
        letterSpacing={2.8}
        fill={WHITE}
        textAnchor="middle"
      >
        HITO
      </SvgText>
    </Svg>
  );
});

export const TrekkingShareCard = memo(
  TrekkingShareCardBase,
);
