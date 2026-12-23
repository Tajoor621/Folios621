import { useEffect, useRef, useState } from "react";
import { Notice, Panel, PrimaryButton, QuietButton, fieldClass } from "@/components/halden/ui";
import { formatWhen } from "@/lib/halden/format";
import { receiptLabel } from "@/lib/halden/receipts";
import type { ActionResult, VaultData } from "@/lib/halden/types";

type Props = {
  data: VaultData;
  saving: boolean;
  onFile: (file: File, chatTitle: string, sender: string) => Promise<ActionResult>;
  onPurged: (chatTitle: string, sender: string) => Promise<ActionResult>;
  onRetry: (id: string) => Promise<ActionResult>;
  openMedia: (id: string) => Promise<string | null>;
};

export function OncePanel({ data, saving, onFile, onPurged, onRetry, openMedia }: Props) {
  const [note, setNote] = useState<string | null>(null);
  const [chatTitle, setChatTitle] = useState("Lab group");
  const [sender, setSender] = useState("Amina");
  const [viewId, setViewId] = useState<string | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const viewing = data.viewOnce.find((item) => item.id === viewId) ?? null;
  const openRef = useRef(openMedia);
  openRef.current = openMedia;

  useEffect(() => {
    if (!viewId) return;
    let dead = false;
    let current: string | null = null;
    void openRef.current(viewId).then((next) => {
      if (dead) {
        if (next) URL.revokeObjectURL(next);
        return;
      }
      current = next;
      setUrl(next);
    });
    return () => {
      dead = true;
      if (current) URL.revokeObjectURL(current);
    };
  }, [viewId]);

  return (
    <Panel
      title="View once"
      lede="A file is sealed into this device before any receipt decision. The default is to send nothing. A missing file is not invented."
    >
      {note ? <Notice>{note}</Notice> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-2 text-sm text-muted">
          Chat
          <input className={fieldClass} value={chatTitle} onChange={(event) => setChatTitle(event.target.value)} />
        </label>
        <label className="flex flex-col gap-2 text-sm text-muted">
          Sender
          <input className={fieldClass} value={sender} onChange={(event) => setSender(event.target.value)} />
        </label>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <label className="flex min-h-12 flex-1 cursor-pointer items-center justify-center rounded-xl bg-brass px-4 text-center text-base font-semibold text-onbrass">
          Save a file first
          <input
            className="sr-only"
            type="file"
            accept="image/*,video/*,text/plain"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              void onFile(file, chatTitle, sender).then((result) => setNote(result.detail));
            }}
          />
        </label>
        <QuietButton
          type="button"
          disabled={saving}
          onClick={() => {
            void onPurged(chatTitle, sender).then((result) => setNote(result.detail));
          }}
        >
          Log a purged file
        </QuietButton>
      </div>
      <ul className="flex flex-col gap-3">
        {data.viewOnce.map((item) => (
          <li key={item.id} className="rounded-card border border-line bg-surface p-4">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="font-display text-xl text-ivory">{item.sender}</h2>
              <time className="text-xs tabular-nums text-muted" dateTime={item.savedAt}>
                {formatWhen(item.savedAt)}
              </time>
            </div>
            <p className="mt-1 text-sm text-muted">{item.chatTitle}</p>
            <p className="mt-3 text-sm leading-relaxed text-ivory">{item.note}</p>
            <p className="mt-2 text-sm text-brass">{item.purged ? "Media gone" : receiptLabel(item.receipt)}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {item.purged ? null : (
                <QuietButton type="button" className="min-h-11" onClick={() => setViewId(item.id)}>
                  Open sandbox copy
                </QuietButton>
              )}
              <QuietButton
                type="button"
                className="min-h-11"
                disabled={saving}
                onClick={() => {
                  void onRetry(item.id).then((result) => setNote(result.detail));
                }}
              >
                Manual retry once
              </QuietButton>
            </div>
          </li>
        ))}
      </ul>
      {viewing ? (
        <div className="fixed inset-0 z-30 flex flex-col bg-ink px-4 py-5">
          <div className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4">
            <button type="button" className="min-h-11 self-start text-sm text-brass" onClick={() => setViewId(null)}>
              Close
            </button>
            <h2 className="font-display text-3xl text-ivory">{viewing.sender}</h2>
            <p className="text-sm text-brass">{receiptLabel(viewing.receipt)}</p>
            <div className="flex flex-1 items-center justify-center overflow-hidden rounded-card border border-line bg-surface">
              {url && viewing.mime.startsWith("image/") ? (
                <img src={url} alt={`Saved view-once file from ${viewing.sender}`} className="media-frame w-full object-contain" />
              ) : url && viewing.mime.startsWith("video/") ? (
                <video src={url} controls className="media-frame w-full" />
              ) : (
                <p className="px-4 py-8 text-sm leading-relaxed text-muted">{viewing.note}</p>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </Panel>
  );
}
