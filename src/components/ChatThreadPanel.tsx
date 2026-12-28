import React, { useState } from 'react';
import { Send } from 'lucide-react';
import type { ShipmentMessage } from '../lib/types.ts';

interface ChatThreadPanelProps {
  trackingCode: string;
  messages: ShipmentMessage[];
  onSendMessage: (body: string) => Promise<void>;
  isOffline?: boolean;
}

export function ChatThreadPanel({
  trackingCode,
  messages,
  onSendMessage,
  isOffline = false,
}: ChatThreadPanelProps) {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setSending(true);
    try {
      await onSendMessage(text);
      setDraft('');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl flex flex-col h-[380px]">
      <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            In-App Dispatch Chat · <span className="font-[var(--font-mono)]">{trackingCode}</span>
          </h3>
          <p className="text-xs text-slate-500">Customer, driver, and dispatcher live thread</p>
        </div>
        {isOffline && (
          <span className="text-xs font-medium text-amber-700">Queued while offline</span>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50">
        {messages.length === 0 ? (
          <p className="text-xs text-slate-500 text-center py-8">
            No messages yet for {trackingCode}. Send a note to coordinate delivery.
          </p>
        ) : (
          messages.map((m) => (
            <div key={m.id} className="bg-white border border-slate-200 rounded-lg p-3 space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-900">
                  {m.senderName} · {m.senderRole}
                </span>
                <span className="text-slate-400 font-[var(--font-mono)] tabular-nums">
                  {new Date(m.createdAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
              <p className="text-sm text-slate-700">{m.body}</p>
            </div>
          ))
        )}
      </div>

      <form onSubmit={handleSubmit} className="p-3 border-t border-slate-200 flex gap-2 bg-white">
        <label htmlFor={`chat-input-${trackingCode}`} className="sr-only">
          Message
        </label>
        <input
          id={`chat-input-${trackingCode}`}
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Message driver or customer..."
          className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg"
        />
        <button
          type="submit"
          disabled={sending || !draft.trim()}
          aria-label="Send message"
          className="px-4 py-2 bg-blue-700 text-white text-sm font-medium rounded-lg hover:bg-blue-800 disabled:opacity-50 inline-flex items-center gap-1.5"
        >
          <Send className="w-3.5 h-3.5" aria-hidden="true" />
          Send
        </button>
      </form>
    </div>
  );
}
