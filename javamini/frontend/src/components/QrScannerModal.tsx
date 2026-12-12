import React, { useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, CameraOff, X } from 'lucide-react';

interface QrScannerModalProps {
  open: boolean;
  onClose: () => void;
  onDetected: (token: string) => void;
  onSwitchToManual: () => void;
}

export const QrScannerModal: React.FC<QrScannerModalProps> = ({
  open,
  onClose,
  onDetected,
  onSwitchToManual,
}) => {
  const regionId = useId().replace(/:/g, '_');
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    const readerElementId = `qr-reader-${regionId}`;

    async function startCamera() {
      setCameraError(null);
      setStarting(true);

      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setStarting(false);
        setCameraError(
          'Camera access is unavailable in this browser or context (HTTPS is required for remote hosts). Please use manual code entry.'
        );
        return;
      }

      try {
        const scanner = new Html5Qrcode(readerElementId);
        scannerRef.current = scanner;
        await scanner.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 220, height: 220 } },
          (decodedText) => {
            if (!cancelled) {
              cancelled = true;
              void scanner
                .stop()
                .catch(() => {})
                .finally(() => {
                  scannerRef.current = null;
                  onDetected(decodedText);
                });
            }
          },
          () => {
            // Ignore per-frame decode misses while scanning
          }
        );
        if (!cancelled) {
          setStarting(false);
        }
      } catch (err) {
        if (!cancelled) {
          setStarting(false);
          const msg = err instanceof Error ? err.message : String(err);
          if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('notallowed')) {
            setCameraError('Camera permission was denied. You can enter the attendance code manually instead.');
          } else {
            setCameraError('No usable camera was found or camera could not be started. Please enter the code manually.');
          }
        }
      }
    }

    void startCamera();

    return () => {
      cancelled = true;
      const current = scannerRef.current;
      scannerRef.current = null;
      if (current) {
        void current.stop().catch(() => {});
      }
    };
  }, [open, regionId, onDetected]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-scanner-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
    >
      <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Camera className="h-5 w-5 text-brand-600" aria-hidden="true" />
            <h2 id="qr-scanner-title" className="text-lg font-semibold text-slate-900">
              Scan Session QR Code
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR scanner"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div aria-live="polite" className="space-y-3">
          {starting && !cameraError && (
            <p className="text-sm text-slate-600">Requesting camera permission…</p>
          )}

          {cameraError ? (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
              <div className="flex items-start gap-2.5">
                <CameraOff className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
                <div>
                  <p className="font-semibold">Camera unavailable</p>
                  <p className="mt-1">{cameraError}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSwitchToManual();
                }}
                className="mt-4 w-full rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
              >
                Enter Code Manually
              </button>
            </div>
          ) : (
            <div
              id={`qr-reader-${regionId}`}
              className="min-h-[260px] w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-900"
            />
          )}
        </div>

        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => {
              onClose();
              onSwitchToManual();
            }}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Use Manual Code
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
};
