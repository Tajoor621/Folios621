import { Download } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Notice, Panel, PrimaryButton, QuietButton, fieldClass } from "@/components/halden/ui";
import { formatWhen } from "@/lib/halden/format";
import type { ActionResult, StatusItem, VaultData } from "@/lib/halden/types";

type Props = {
  data: VaultData;
  saving: boolean;
  onOpen: (id: string) => Promise<ActionResult>;
  onDownload: (id: string) => Promise<ActionResult>;
  onText: (author: string, text: string) => Promise<ActionResult>;
  onFile: (file: File, author: string, text: string) => Promise<ActionResult>;
  openMedia: (id: string) => Promise<string | null>;
};

export function StatusPanel({ data, saving, onOpen, onDownload, onText, onFile, openMedia }: Props) {
  const [note, setNote] = useState<string | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [author, setAuthor] = useState("");
  const [text, setText] = useState("");
  const [url, setUrl] = useState<string | null>(null);
  const item = data.statuses.find((entry) => entry.id === active) ?? null;
  const openRef = useRef(openMedia);
  openRef.current = openMedia;

  useEffect(() => {
    if (!item?.mime || !active) {
      setUrl(null);
      return;
    }
    let dead = false;
    let current: string | null = null;
    void openRef.current(active).then((next) => {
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
  }, [active, item?.mime]);

  return (
    <Panel
      title="Status"
      lede="Opening a status marks it seen on this device only. Halden has no call that tells the author you looked."
    >
      {note ? <Notice>{note}</Notice> : null}
      <form
        className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4"
        onSubmit={(event) => {
          event.preventDefault();
          void onText(author, text).then((result) => {
            setNote(result.detail);
            if (result.ok) setText("");
          });
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-2 text-sm text-muted">
            Author
            <input className={fieldClass} value={author} onChange={(event) => setAuthor(event.target.value)} />
          </label>
          <label className="flex flex-col gap-2 text-sm text-muted">
            Text
            <input className={fieldClass} value={text} onChange={(event) => setText(event.target.value)} />
          </label>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <PrimaryButton type="submit" disabled={saving}>
            Keep text status
          </PrimaryButton>
          <label className="flex min-h-12 cursor-pointer items-center justify-center rounded-xl border border-line bg-raised px-4 text-center text-base text-ivory">
            Keep a photo or video
            <input
              className="sr-only"
              type="file"
              accept="image/*,video/*"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (!file) return;
                void onFile(file, author || "Contact", text).then((result) => setNote(result.detail));
              }}
            />
          </label>
        </div>
      </form>
      <ul className="flex flex-col gap-3">
        {data.statuses.length === 0 ? (
          <li className="rounded-card border border-line bg-surface px-4 py-6 text-sm text-muted">No status is stored yet.</li>
        ) : (
          data.statuses.map((status) => (
            <li key={status.id}>
              <button
                type="button"
                onClick={() => {
                  setActive(status.id);
                  void onOpen(status.id).then((result) => setNote(result.detail));
                }}
                className="flex w-full min-h-16 items-center gap-3 rounded-card border border-line bg-surface px-4 py-3 text-left"
              >
                <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-raised font-display text-lg text-brass">
                  {status.author.slice(0, 1)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="font-semibold text-ivory">{status.author}</span>
                    <span className="text-xs tabular-nums text-muted">{formatWhen(status.postedAt)}</span>
                  </span>
                  <span className="mt-1 block truncate text-sm text-muted">{status.text || status.fileName}</span>
                </span>
                <span className="text-xs text-brass">{status.localSeen ? "Seen here" : "New"}</span>
              </button>
            </li>
          ))
        )}
      </ul>
      {item ? <Viewer item={item} url={url} saving={saving} onClose={() => setActive(null)} onDownload={() => onDownload(item.id).then((result) => setNote(result.detail))} /> : null}
    </Panel>
  );
}

function Viewer({
  item,
  url,
  saving,
  onClose,
  onDownload,
}: {
  item: StatusItem;
  url: string | null;
  saving: boolean;
  onClose: () => void;
  onDownload: () => void;
}) {
  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-ink">
      <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 py-6">
        <button type="button" className="min-h-11 self-start text-sm text-brass" onClick={onClose}>
          Close
        </button>
        <p className="mt-6 text-sm text-brass">Seen only on this device</p>
        <h2 className="mt-2 font-display text-4xl text-ivory">{item.author}</h2>
        <p className="mt-2 text-sm tabular-nums text-muted">{formatWhen(item.postedAt)}</p>
        <div className="mt-6 flex flex-1 flex-col justify-center">
          {url && item.mime?.startsWith("image/") ? (
            <img src={url} alt={`Status kept from ${item.author}`} className="media-frame w-full rounded-card object-contain" />
          ) : url && item.mime?.startsWith("video/") ? (
            <video src={url} controls className="media-frame w-full rounded-card" />
          ) : (
            <p className="font-display text-3xl leading-tight text-ivory">{item.text}</p>
          )}
          {item.text && item.mime ? <p className="mt-4 text-base text-ivory">{item.text}</p> : null}
        </div>
        <p className="text-sm leading-relaxed text-muted">No read receipt was sent. The author is not told that you opened this.</p>
        <QuietButton type="button" className="mt-4" disabled={saving} onClick={onDownload}>
          <span className="inline-flex items-center gap-2">
            <Download className="size-4" aria-hidden="true" />
            Download from sandbox
          </span>
        </QuietButton>
      </div>
    </div>
  );
}
