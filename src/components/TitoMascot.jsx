import React, { useEffect, useRef, useState } from 'react';

const TITO_TIPS = [
  'Wed mess dinner = Paneer Butter Masala!',
  'RGPV tip: Percentage = CGPA × 10.',
  'Uniform mandatory Mon, Tue, Thu & Fri.',
  'Need Bus Route 1 (Kolar)? Starts 7:35 AM!',
  'TechnoCrats Fest hits Feb 18–20, 2027!',
  'Sun breakfast special: Masala Dosa!',
  'Press Ctrl+K for instant shortcuts.',
  'MMVY income cap: ≤ ₹6 Lakh / year.',
  '75% attendance required (65% medical).',
  'Bonafide issued in 2 days (Window 5).',
];

export default function TitoMascot({
  mood = 'idle', // 'idle' | 'thinking' | 'happy' | 'listening' | 'guard' | 'error'
  size = 68,
  interactive = true,
  trackCursor = true,
  onClick,
  showTipOnClick = false,
  className = '',
}) {
  const svgRef = useRef(null);
  const [pupil, setPupil] = useState({ x: 0, y: 0 });
  const [hopping, setHopping] = useState(false);
  const [tip, setTip] = useState('');
  const tipTimerRef = useRef(null);

  useEffect(() => {
    if (!trackCursor || mood === 'thinking' || mood === 'guard') {
      setPupil({ x: 0, y: 0 });
      return undefined;
    }

    const onMove = (e) => {
      const el = svgRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      const dist = Math.hypot(dx, dy) || 1;
      const maxShift = 2.6;
      setPupil({
        x: (dx / dist) * Math.min(maxShift, dist / 60),
        y: (dy / dist) * Math.min(maxShift, dist / 60),
      });
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [trackCursor, mood]);

  useEffect(() => {
    return () => clearTimeout(tipTimerRef.current);
  }, []);

  const handleClick = () => {
    if (interactive) {
      setHopping(false);
      requestAnimationFrame(() => setHopping(true));
      setTimeout(() => setHopping(false), 480);

      if (showTipOnClick) {
        const nextTip = TITO_TIPS[Math.floor(Math.random() * TITO_TIPS.length)];
        setTip(nextTip);
        clearTimeout(tipTimerRef.current);
        tipTimerRef.current = setTimeout(() => setTip(''), 3200);
      }
    }
    onClick?.();
  };

  const antennaColor =
    mood === 'guard'
      ? '#e05347'
      : mood === 'listening'
        ? '#58c472'
        : '#dcd455';

  const screenColor = mood === 'guard' ? '#2c1715' : '#1d1d1b';

  const animClass = hopping
    ? 'tito-hop'
    : mood === 'thinking'
      ? 'tito-think'
      : mood === 'happy'
        ? 'tito-hop'
        : 'tito-float';

  return (
    <div
      className={`relative inline-flex items-center justify-center select-none ${className}`}
      style={{ width: size, height: size }}
    >
      {tip && (
        <div
          className="absolute bottom-[calc(100%+8px)] left-1/2 -translate-x-1/2 z-40 whitespace-nowrap bg-[#181816] text-[#f6f5f0] font-mono-tech text-[10.5px] px-3 py-1.5 rounded-full border border-[#dcd455] shadow-[2px_2px_0_#dcd455] animate-fade-up pointer-events-none"
          role="status"
        >
          {tip}
        </div>
      )}

      <button
        type="button"
        onClick={handleClick}
        aria-label={`Tito mascot (${mood}) — click to interact`}
        className={`w-full h-full flex items-center justify-center focus-visible:outline-offset-4 rounded-2xl ${
          interactive ? 'cursor-pointer' : 'cursor-default'
        }`}
      >
        <svg
          ref={svgRef}
          viewBox="0 0 100 100"
          className={`w-full h-full overflow-visible ${animClass}`}
          fill="none"
        >
          {/* Ambient ring when listening or thinking */}
          {mood === 'listening' && (
            <circle
              cx="50"
              cy="52"
              r="38"
              stroke="#dcd455"
              strokeWidth="2.5"
              className="tito-ping"
            />
          )}

          {mood === 'thinking' && (
            <g className="tito-orbit">
              <circle cx="50" cy="4" r="3" fill="#dcd455" stroke="#181816" strokeWidth="1.2" />
              <circle cx="96" cy="52" r="2.6" fill="#181816" />
              <circle cx="6" cy="52" r="2.4" fill="#dcd455" stroke="#181816" strokeWidth="1" />
            </g>
          )}

          {/* Ground shadow */}
          <ellipse cx="50" cy="91" rx="22" ry="4" fill="#181816" opacity="0.14" />

          {/* Antenna */}
          <line x1="50" y1="22" x2="50" y2="11" stroke="#181816" strokeWidth="3.2" strokeLinecap="round" />
          <circle
            cx="50"
            cy="9"
            r="5.5"
            fill={antennaColor}
            stroke="#181816"
            strokeWidth="2.4"
          />
          {mood === 'thinking' && (
            <circle cx="50" cy="9" r="8" stroke="#dcd455" strokeWidth="2" className="tito-ping" />
          )}

          {/* Waving / side arm */}
          <g className={mood === 'happy' ? 'tito-wave' : ''}>
            <rect
              x="81"
              y="46"
              width="9"
              height="16"
              rx="4.5"
              fill={mood === 'happy' ? '#dcd455' : '#e3e2d9'}
              stroke="#181816"
              strokeWidth="2.4"
            />
          </g>

          {/* Left ear pad */}
          <rect
            x="10"
            y="46"
            width="9"
            height="16"
            rx="4.5"
            fill="#dcd455"
            stroke="#181816"
            strokeWidth="2.4"
          />

          {/* Main brutalist rounded head */}
          <rect
            x="21"
            y="24"
            width="58"
            height="48"
            rx="16"
            fill="#181816"
          />
          <rect
            x="18"
            y="21"
            width="58"
            height="48"
            rx="16"
            fill="#f6f5f0"
            stroke="#181816"
            strokeWidth="2.8"
          />

          {/* Dark visor screen */}
          <rect
            x="25"
            y="30"
            width="44"
            height="28"
            rx="10"
            fill={screenColor}
          />

          {/* Subtle visor reflection */}
          <path d="M 31 35 Q 40 32 49 34" stroke="rgba(255,255,255,0.16)" strokeWidth="2" strokeLinecap="round" />

          {/* Eyes based on mood */}
          {mood === 'happy' ? (
            <g stroke="#dcd455" strokeWidth="3.2" strokeLinecap="round" fill="none">
              <path d="M 33 45 Q 37.5 39 42 45" />
              <path d="M 52 45 Q 56.5 39 61 45" />
            </g>
          ) : mood === 'guard' ? (
            <g stroke="#ff867c" strokeWidth="3" strokeLinecap="round" fill="none">
              <line x1="33" y1="40" x2="42" y2="44" />
              <line x1="61" y1="40" x2="52" y2="44" />
              <circle cx="38" cy="46" r="2.2" fill="#ff867c" stroke="none" />
              <circle cx="56" cy="46" r="2.2" fill="#ff867c" stroke="none" />
            </g>
          ) : mood === 'error' ? (
            <g stroke="#dcd455" strokeWidth="2.6" strokeLinecap="round">
              <line x1="34" y1="40" x2="41" y2="47" />
              <line x1="41" y1="40" x2="34" y2="47" />
              <line x1="53" y1="40" x2="60" y2="47" />
              <line x1="60" y1="40" x2="53" y2="47" />
            </g>
          ) : mood === 'thinking' ? (
            <g className="tito-scan">
              <rect x="33" y="40" width="9" height="8" rx="3" fill="#dcd455" />
              <rect x="52" y="40" width="9" height="8" rx="3" fill="#dcd455" />
              <circle cx="39" cy="43" r="1.6" fill="#181816" />
              <circle cx="58" cy="43" r="1.6" fill="#181816" />
            </g>
          ) : (
            <g className="tito-blink">
              <g transform={`translate(${pupil.x.toFixed(2)}, ${pupil.y.toFixed(2)})`}>
                <circle
                  cx="37.5"
                  cy="43.5"
                  r={mood === 'listening' ? '5.4' : '4.6'}
                  fill={mood === 'listening' ? '#7ce091' : '#dcd455'}
                />
                <circle
                  cx="56.5"
                  cy="43.5"
                  r={mood === 'listening' ? '5.4' : '4.6'}
                  fill={mood === 'listening' ? '#7ce091' : '#dcd455'}
                />
                <circle cx="39" cy="42" r="1.5" fill="#181816" />
                <circle cx="58" cy="42" r="1.5" fill="#181816" />
              </g>
            </g>
          )}

          {/* Mouth line / expression */}
          {mood === 'happy' ? (
            <path d="M 41 52 Q 47 56.5 53 52" stroke="#dcd455" strokeWidth="2.2" strokeLinecap="round" fill="none" />
          ) : mood === 'thinking' ? (
            <g>
              <circle cx="42" cy="53" r="1.4" fill="#dcd455" />
              <circle cx="47" cy="53" r="1.4" fill="#dcd455" />
              <circle cx="52" cy="53" r="1.4" fill="#dcd455" />
            </g>
          ) : mood === 'guard' ? (
            <line x1="41" y1="53" x2="53" y2="53" stroke="#ff867c" strokeWidth="2.2" strokeLinecap="round" />
          ) : (
            <path d="M 43 52.5 Q 47 54.5 51 52.5" stroke="#ffffff" strokeOpacity="0.6" strokeWidth="1.9" strokeLinecap="round" fill="none" />
          )}

          {/* Cute compact base / collar badge */}
          <rect
            x="33"
            y="71"
            width="28"
            height="11"
            rx="5.5"
            fill="#181816"
          />
          <rect x="38" y="75" width="7" height="3" rx="1.5" fill="#dcd455" />
          <circle cx="53" cy="76.5" r="1.6" fill="#f6f5f0" />
        </svg>
      </button>
    </div>
  );
}
