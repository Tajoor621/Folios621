import { useEffect, useState } from "react";
import { Notice, Panel, PrimaryButton, fieldClass } from "@/components/halden/ui";
import { formatWhen, toLocalInput } from "@/lib/halden/format";
import { SAMPLE_BUILDING_ID, SAMPLE_RENT_ID } from "@/lib/halden/seed";
import type { ActionResult, PlatformKind, VaultData } from "@/lib/halden/types";

type Props = {
  data: VaultData;
  saving: boolean;
  onMatch: (input: {
    platform: PlatformKind;
    chatId: string;
    at: string;
    text: string;
    removed: boolean;
    key: string;
  }) => Promise<ActionResult>;
};

export function SignalPanel({ data, saving, onMatch }: Props) {
  const [platform, setPlatform] = useState<PlatformKind | "pending">("pending");
  const [chatId, setChatId] = useState(data.chats[0]?.id ?? "");
  const [when, setWhen] = useState("");
  const [noticeKey, setNoticeKey] = useState("wa-17");
  const [text, setText] = useState("This message was deleted");
  const [removed, setRemoved] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    const ua = navigator.userAgent;
    if (/iPad|iPhone|iPod/.test(ua)) setPlatform("ios");
    else if (/Android/i.test(ua)) setPlatform("android");
    else setPlatform("desktop");
  }, []);

  useEffect(() => {
    const latest = data.messages
      .filter((message) => message.chatId === chatId)
      .sort((a, b) => Date.parse(b.receivedAt) - Date.parse(a.receivedAt))[0];
    if (latest) setWhen(toLocalInput(latest.receivedAt));
  }, [chatId, data.messages]);

  if (platform === "pending") {
    return (
      <Panel title="Signal" lede="Checking whether this device can listen for notifications.">
        <p className="text-sm text-muted">One moment.</p>
      </Panel>
    );
  }

  if (platform === "ios") {
    return (
      <Panel title="Signal" lede="Notification listening is unsupported on iOS.">
        <Notice>
          UNSUPPORTED_ON_IOS. This iPhone cannot read WhatsApp’s notifications. Deleted messages can only be recovered from the
          archive, and only if the original was stored before the revoke.
        </Notice>
        <EventList events={data.events} />
      </Panel>
    );
  }

  const rent = data.messages.find((message) => message.id === SAMPLE_RENT_ID);

  return (
    <Panel
      title="Signal"
      lede={
        platform === "android"
          ? "On Android, a removed notification plus a deletion notice can mark a row that is already archived. It cannot create the missing text."
          : "This browser cannot read WhatsApp’s notifications. The matcher below still runs against the archive, which is the only source of truth."
      }
    >
      {note ? <Notice>{note}</Notice> : null}
      <form
        className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4"
        onSubmit={(event) => {
          event.preventDefault();
          const at = new Date(when).toISOString();
          void onMatch({ platform, chatId, at, text, removed, key: noticeKey }).then((result) => setNote(result.detail));
        }}
      >
        <label className="flex flex-col gap-2 text-sm text-muted">
          Chat
          <select className={fieldClass} value={chatId} onChange={(event) => setChatId(event.target.value)}>
            {data.chats.map((chat) => (
              <option key={chat.id} value={chat.id}>
                {chat.title}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-2 text-sm text-muted">
          Notification time
          <input className={fieldClass} type="datetime-local" value={when} onChange={(event) => setWhen(event.target.value)} />
        </label>
        <label className="flex flex-col gap-2 text-sm text-muted">
          Notification key
          <input className={fieldClass} value={noticeKey} onChange={(event) => setNoticeKey(event.target.value)} />
        </label>
        <label className="flex flex-col gap-2 text-sm text-muted">
          Replacement text
          <textarea className={`${fieldClass} min-h-24 py-3`} value={text} onChange={(event) => setText(event.target.value)} />
        </label>
        <label className="flex min-h-12 items-center gap-3 text-sm text-ivory">
          <input type="checkbox" className="size-5 accent-brass" checked={removed} onChange={(event) => setRemoved(event.target.checked)} />
          The previous alert with this key was removed
        </label>
        <PrimaryButton type="submit" disabled={saving || data.chats.length === 0}>
          Match against the archive
        </PrimaryButton>
      </form>
      {rent ? (
        <button
          type="button"
          disabled={saving}
          className="min-h-11 self-start text-sm text-brass"
          onClick={() => {
            void onMatch({
              platform,
              chatId: SAMPLE_BUILDING_ID,
              at: rent.receivedAt,
              text: "This message was deleted",
              removed: true,
              key: "wa-rent",
            }).then((result) => setNote(result.detail));
          }}
        >
          Match the sample deletion notice
        </button>
      ) : null}
      <EventList events={data.events} />
    </Panel>
  );
}

function EventList({ events }: { events: VaultData["events"] }) {
  if (events.length === 0) return <p className="text-sm text-muted">No protocol events yet.</p>;
  return (
    <ol className="flex flex-col gap-3">
      {events.map((event) => (
        <li key={event.id} className="rounded-card border border-line bg-surface px-4 py-3">
          <time className="text-xs tabular-nums text-muted" dateTime={event.at}>
            {formatWhen(event.at)}
          </time>
          <p className="mt-1 text-sm leading-relaxed text-ivory">{event.summary}</p>
        </li>
      ))}
    </ol>
  );
}
