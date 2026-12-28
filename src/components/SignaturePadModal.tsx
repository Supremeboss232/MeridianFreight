import React, { useEffect, useRef, useState } from 'react';
import { Camera, Eraser, Check, X } from 'lucide-react';
import type { ShipmentRecord } from '../lib/types.ts';

interface SignaturePadModalProps {
  shipment: ShipmentRecord;
  defaultSignerName?: string;
  onClose: () => void;
  onSubmit: (payload: {
    signerName: string;
    signatureDataUrl: string;
    photoDataUrl?: string;
    notes?: string;
  }) => Promise<void>;
}

export function SignaturePadModal({
  shipment,
  defaultSignerName = '',
  onClose,
  onSubmit,
}: SignaturePadModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const [hasStroke, setHasStroke] = useState(false);
  const [signerName, setSignerName] = useState(defaultSignerName || shipment.receiverName);
  const [photoDataUrl, setPhotoDataUrl] = useState<string>('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }, []);

  const getCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    drawingRef.current = true;
    const pt = getCoords(e);
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const pt = getCoords(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    setHasStroke(true);
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    setHasStroke(false);
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPhotoDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!signerName.trim()) {
      setError('Signer full name is required.');
      return;
    }
    if (!hasStroke) {
      setError('Please capture a digital signature inside the signature box.');
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) return;
    const signatureDataUrl = canvas.toDataURL('image/png');
    setSubmitting(true);
    try {
      await onSubmit({
        signerName: signerName.trim(),
        signatureDataUrl,
        photoDataUrl: photoDataUrl || undefined,
        notes: notes.trim() || undefined,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save proof of delivery.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pod-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 space-y-5 max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="pod-modal-title" className="text-lg font-semibold text-slate-900">
              Capture Proof of Delivery
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 font-[var(--font-mono)]">
              {shipment.trackingCode} · {shipment.destCity}, {shipment.destCountry}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close proof of delivery modal"
            className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="pod-signer-name" className="block text-xs font-medium text-slate-700 mb-1">
              Receiver / Signer Name
            </label>
            <input
              id="pod-signer-name"
              type="text"
              value={signerName}
              onChange={(e) => setSignerName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              required
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-medium text-slate-700">Digital Signature</span>
              <button
                type="button"
                onClick={clearCanvas}
                className="text-xs text-slate-600 hover:text-slate-900 inline-flex items-center gap-1"
              >
                <Eraser className="w-3.5 h-3.5" aria-hidden="true" />
                Clear
              </button>
            </div>
            <canvas
              ref={canvasRef}
              data-testid="signature-canvas"
              width={460}
              height={150}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={handlePointerUp}
              className="w-full h-36 border border-slate-300 rounded-lg bg-white touch-none cursor-crosshair"
            />
          </div>

          <div>
            <label htmlFor="pod-photo" className="block text-xs font-medium text-slate-700 mb-1">
              Photo Proof of Delivery (Optional)
            </label>
            <label
              htmlFor="pod-photo"
              className="flex items-center justify-center gap-2 px-4 py-3 border border-dashed border-slate-300 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Camera className="w-4 h-4 text-slate-500" aria-hidden="true" />
              {photoDataUrl ? 'Replace Delivery Photo' : 'Upload Delivery Photo'}
            </label>
            <input
              id="pod-photo"
              type="file"
              accept="image/*"
              onChange={handlePhotoUpload}
              className="sr-only"
            />
            {photoDataUrl && (
              <img
                src={photoDataUrl}
                alt="Uploaded proof of delivery"
                className="mt-2 h-28 w-full object-cover rounded-lg border border-slate-200"
              />
            )}
          </div>

          <div>
            <label htmlFor="pod-notes" className="block text-xs font-medium text-slate-700 mb-1">
              Handover Notes
            </label>
            <input
              id="pod-notes"
              type="text"
              placeholder="e.g. Left with warehouse clerk at bay 4"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          {error && (
            <p className="text-xs text-red-700 font-medium" role="alert">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 inline-flex items-center gap-1.5"
            >
              <Check className="w-4 h-4" aria-hidden="true" />
              {submitting ? 'Submitting...' : 'Confirm Delivery'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
