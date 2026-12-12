import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';

interface QrCodeCanvasProps {
  value: string;
  size?: number;
  label?: string;
}

export const QrCodeCanvas: React.FC<QrCodeCanvasProps> = ({
  value,
  size = 240,
  label = 'Session attendance QR code',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !value) return;
    let active = true;
    QRCode.toCanvas(
      canvas,
      value,
      {
        width: size,
        margin: 2,
        color: { dark: '#0f172a', light: '#ffffff' },
      },
      (err) => {
        if (active) {
          setError(err ? 'Unable to render QR code' : null);
        }
      }
    );
    return () => {
      active = false;
    };
  }, [value, size]);

  if (error) {
    return (
      <div className="flex h-60 w-60 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 p-4 text-center text-sm text-rose-800">
        {error}
      </div>
    );
  }

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={label}
      className="rounded-xl border border-slate-200 bg-white p-2 shadow-sm"
    />
  );
};
