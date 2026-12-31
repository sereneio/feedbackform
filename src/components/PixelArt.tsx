interface NunFigureProps {
  id?: string;
  className?: string;
  variant?: 'background' | 'ending';
}

export function NunFigure({
  id,
  className = '',
  variant = 'background',
}: NunFigureProps) {
  const isEnding = variant === 'ending';
  return (
    <svg
      id={id}
      className={className}
      viewBox="0 0 32 48"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <rect x="11" y="2" width="10" height="2" fill={isEnding ? '#171010' : '#0d0909'} />
      <rect x="9" y="4" width="14" height="3" fill={isEnding ? '#120c0c' : '#0b0707'} />
      <rect x="8" y="7" width="16" height="9" fill={isEnding ? '#0d0808' : '#080505'} />
      <rect x="7" y="13" width="18" height="8" fill={isEnding ? '#0a0606' : '#080505'} />
      <rect x="5" y="18" width="22" height="5" fill={isEnding ? '#080505' : '#070404'} />
      <rect x="4" y="23" width="24" height="8" fill={isEnding ? '#060404' : '#060303'} />
      <rect x="3" y="31" width="26" height={isEnding ? 17 : 10} fill={isEnding ? '#040202' : '#050303'} />
      {!isEnding && (
        <>
          <rect x="2" y="41" width="28" height="7" fill="#040202" />
          <rect x="5" y="45" width="3" height="3" fill="#090505" />
          <rect x="13" y="46" width="5" height="2" fill="#090505" />
          <rect x="24" y="44" width="4" height="4" fill="#090505" />
          <rect x="11" y="2" width="10" height="1" fill="#3a2c29" />
          <rect x="9" y="4" width="1" height="6" fill="#2c201e" />
          <rect x="22" y="4" width="1" height="6" fill="#2c201e" />
        </>
      )}
      <rect x="10" y="7" width="12" height="2" fill={isEnding ? '#dcd1c0' : '#c7b9a6'} />
      <rect x="10" y="9" width="2" height="6" fill={isEnding ? '#c2b4a0' : '#a89a87'} />
      <rect x="20" y="9" width="2" height="6" fill={isEnding ? '#c2b4a0' : '#a89a87'} />
      <rect x="9" y="15" width="14" height="3" fill={isEnding ? '#cfc1ae' : '#bfb19e'} />
      <rect x="11" y="18" width="10" height="3" fill={isEnding ? '#9c8e7b' : '#8f8272'} />
      {!isEnding && <rect x="13" y="21" width="6" height="2" fill="#6d6255" />}
      <rect x="12" y="9" width="8" height="6" fill={isEnding ? '#5e4f47' : '#4f433d'} />
      <rect x="13" y="10" width="6" height="4" fill={isEnding ? '#463832' : '#3c312c'} />
      <rect x="13" y="11" width="2" height="2" fill={isEnding ? '#050202' : '#040202'} />
      <rect x="17" y="11" width="2" height="2" fill={isEnding ? '#050202' : '#040202'} />
      <g className={isEnding ? undefined : 'nun-eye-glow'}>
        <rect x="13" y="12" width="1" height="1" fill={isEnding ? '#ff4242' : '#e03a3a'} />
        <rect x="18" y="12" width="1" height="1" fill={isEnding ? '#ff4242' : '#e03a3a'} />
      </g>
      <rect x="14" y="14" width="4" height="1" fill={isEnding ? '#180808' : '#170d0c'} />
      <rect x="15" y="23" width="2" height="8" fill={isEnding ? '#8b1111' : '#6e1a1a'} />
      <rect x="13" y="25" width="6" height="2" fill={isEnding ? '#8b1111' : '#6e1a1a'} />
      {!isEnding && (
        <>
          <rect x="15" y="24" width="1" height="1" fill="#c7b9a6" />
          <rect x="8" y="26" width="1" height="18" fill="#160f0e" />
          <rect x="23" y="26" width="1" height="18" fill="#160f0e" />
        </>
      )}
    </svg>
  );
}

export function WaxSeal() {
  return (
    <svg
      className="wax-seal"
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <rect x="4" y="1" width="8" height="1" fill="#6b0f0f" />
      <rect x="2" y="2" width="12" height="2" fill="#8b1111" />
      <rect x="1" y="4" width="14" height="8" fill="#8b1111" />
      <rect x="2" y="12" width="12" height="2" fill="#6b0f0f" />
      <rect x="4" y="14" width="8" height="1" fill="#4f0909" />
      <rect x="3" y="3" width="10" height="10" fill="#a31818" />
      <rect x="4" y="4" width="8" height="8" fill="#7d0f0f" />
      <rect x="7" y="4" width="2" height="8" fill="#d9a5a5" opacity="0.72" />
      <rect x="5" y="6" width="6" height="2" fill="#d9a5a5" opacity="0.72" />
      <rect x="11" y="12" width="1" height="3" fill="#8b1111" />
      <rect x="12" y="13" width="1" height="1" fill="#6b0f0f" />
    </svg>
  );
}

const CANDLE_HEIGHTS = [10, 12, 13, 14, 16];

export function PixelCandleSvg({ index }: { index: number }) {
  const waxH = CANDLE_HEIGHTS[index] ?? 12;
  const waxY = 26 - waxH;
  const wickY = waxY - 3;
  const flameY = wickY - 6;

  return (
    <svg
      viewBox="0 0 18 28"
      className="candle-svg"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <g className="candle-halo">
        <rect
          x="3"
          y={Math.max(0, flameY - 1)}
          width="12"
          height="10"
          fill="#d97724"
          opacity="0.2"
        />
        <rect x="5" y={flameY} width="8" height="8" fill="#ff9c42" opacity="0.28" />
      </g>
      <rect x="3" y="25" width="12" height="2" fill="#4d392d" />
      <rect x="4" y="24" width="10" height="1" fill="#6f5340" />
      <rect x="6" y={waxY} width="6" height={waxH} fill="#d9cebc" />
      <rect x="10" y={waxY} width="2" height={waxH} fill="#a79986" />
      <rect x="6" y={waxY} width="2" height={waxH} fill="#efe6d8" />
      <rect x="5" y={waxY + 1} width="1" height={3 + (index % 2)} fill="#d9cebc" />
      <rect x="12" y={waxY + 2} width="1" height={2 + ((index + 1) % 3)} fill="#b3a592" />
      <rect x="8" y={wickY} width="2" height="3" fill="#2a201b" />
      <g className="candle-flame">
        <rect x="8" y={flameY} width="2" height="2" fill="#dc2626" />
        <rect x="7" y={flameY + 2} width="4" height="3" fill="#f08c2e" />
        <rect x="8" y={flameY + 2} width="2" height="3" fill="#ffbe66" />
        <rect x="8" y={flameY + 4} width="2" height="2" fill="#fff5db" />
      </g>
    </svg>
  );
}
