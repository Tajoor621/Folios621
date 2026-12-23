import * as Dialog from "@radix-ui/react-dialog";
import { ChevronLeft, FileUp, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { Field, Notice, Panel, PrimaryButton, QuietButton, fieldClass } from "@/components/halden/ui";
import { formatWhen } from "@/lib/halden/format";
import type { ActionResult, VaultData } from "@/lib/halden/types";

type Props = {
  data: VaultData;
  saving: boolean;
  onRecord: (input: { chatId: string | null; chatTitle: string; sender: string; body: string }) => Promise<ActionResult>;
  onRevoke: (id: string) => Promise<ActionResult>;
  onImport: (raw: string, title: string) => Promise<ActionResult>;
};

export function ArchivePanel({ data, saving, onRecord, onRevoke, onImport }: Props) {
  const [chatId, setChatId] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "recovered">("all");
  const [note, setNote] = useState<string | null>(null);
  const [recordOpen, setRecordOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  const chats = useMemo(() => {
    return data.chats
      .map((chat) => {
        const messages = data.messages
          .filter((message) => message.chatId === chat.id)
          .sort((a, b) => Date.parse(b.receivedAt) - Date.parse(a.receivedAt));
        const recovered = messages.filter((message) => message.deleted).length;
        return { chat, latest: messages[0], recovered, count: messages.length };
      })
      .filter((row) => (filter === "recovered" ? row.recovered > 0 : true));
  }, [data.chats, data.messages, filter]);

  const active = data.chats.find((chat) => chat.id === chatId) ?? null;
  const thread = data.messages
    .filter((message) => message.chatId === chatId)
    .sort((a, b) => Date.parse(a.receivedAt) - Date.parse(b.receivedAt));

  if (active) {
    return (
      <section className="flex flex-col gap-3 px-4 py-5 md:px-8 md:py-8">
        <button type="button" onClick={() => setChatId(null)} className="flex min-h-11 items-center gap-2 self-start text-sm text-brass">
          <ChevronLeft className="size-4" aria-hidden="true" />
          All chats
        </button>
        <h1 className="text-3xl text-ivory">{active.title}</h1>
        <p className="text-sm leading-relaxed text-muted">A revoke marks the row. It does not remove the text that was archived first.</p>
        {note ? <Notice>{note}</Notice> : null}
        <div className="flex flex-col gap-3">
          {thread.map((message) => (
            <article key={message.id} className="flex gap-3 rounded-card border border-line bg-surface p-4">
              {message.deleted ? <span className="w-1 shrink-0 rounded-full bg-brass" aria-hidden="true" /> : null}
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="font-sans text-sm font-semibold text-ivory">{message.sender}</h2>
                  <time className="shrink-0 text-xs tabular-nums text-muted" dateTime={message.receivedAt}>
                    {formatWhen(message.receivedAt)}
                  </time>
                </div>
                <p className="mt-2 text-base leading-relaxed text-ivory">{message.body}</p>
                {message.deleted ? (
                  <p className="mt-3 text-sm text-brass">
                    Recovered · {message.recoverySource === "notification" ? "Android notice" : "protocol revoke"}
                  </p>
                ) : (
                  <button
                    type="button"
                    disabled={saving}
                    className="mt-3 min-h-11 text-sm text-brass"
                    onClick={() => {
                      void onRevoke(message.id).then((result) => setNote(result.detail));
                    }}
                  >
                    Mark revoked
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      </section>
    );
  }

  return (
    <Panel
      title="Archive"
      lede="Messages are written as soon as they are recorded. If the sender deletes one later, the copy remains."
      action={
        <div className="flex gap-2">
          <QuietButton type="button" aria-label="Import a chat export" onClick={() => setImportOpen(true)} className="px-3">
            <FileUp className="size-5" aria-hidden="true" />
          </QuietButton>
          <PrimaryButton type="button" aria-label="Record an incoming message" onClick={() => setRecordOpen(true)} className="px-3">
            <Plus className="size-5" aria-hidden="true" />
          </PrimaryButton>
        </div>
      }
    >
      {note ? <Notice>{note}</Notice> : null}
      <div className="flex gap-2">
        <FilterChip active={filter === "all"} onClick={() => setFilter("all")}>
          All
        </FilterChip>
        <FilterChip active={filter === "recovered"} onClick={() => setFilter("recovered")}>
          Recovered
        </FilterChip>
      </div>
      {chats.length === 0 ? (
        <p className="rounded-card border border-line bg-surface px-4 py-6 text-sm leading-relaxed text-muted">
          Nothing is archived yet. Record a message you received, or import a chat export from your phone.
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {chats.map(({ chat, latest, recovered }) => (
            <li key={chat.id}>
              <button
                type="button"
                onClick={() => {
                  setNote(null);
                  setChatId(chat.id);
                }}
                className="flex w-full min-h-16 flex-col items-start gap-1 rounded-card border border-line bg-surface px-4 py-3 text-left"
              >
                <span className="flex w-full items-baseline justify-between gap-3">
                  <span className="font-display text-xl text-ivory">{chat.title}</span>
                  {recovered > 0 ? (
                    <span className="shrink-0 text-xs tabular-nums text-brass">{recovered} recovered</span>
                  ) : null}
                </span>
                <span className="line-clamp-2 text-sm text-muted">
                  {latest ? `${latest.sender} · ${latest.body}` : "No messages"}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <RecordDialog
        open={recordOpen}
        saving={saving}
        chats={data.chats}
        onOpenChange={setRecordOpen}
        onSubmit={async (input) => {
          const result = await onRecord(input);
          setNote(result.detail);
          if (result.ok) setRecordOpen(false);
          return result;
        }}
      />
      <ImportDialog
        open={importOpen}
        saving={saving}
        onOpenChange={setImportOpen}
        onSubmit={async (raw, title) => {
          const result = await onImport(raw, title);
          setNote(result.detail);
          if (result.ok) setImportOpen(false);
          return result;
        }}
      />
    </Panel>
  );
}

function FilterChip({ active, children, onClick }: { active: boolean; children: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`min-h-11 rounded-full px-4 text-sm ${active ? "bg-brass text-onbrass" : "border border-line bg-surface text-ivory"}`}
    >
      {children}
    </button>
  );
}

function RecordDialog({
  open,
  saving,
  chats,
  onOpenChange,
  onSubmit,
}: {
  open: boolean;
  saving: boolean;
  chats: VaultData["chats"];
  onOpenChange: (open: boolean) => void;
  onSubmit: (input: { chatId: string | null; chatTitle: string; sender: string; body: string }) => Promise<ActionResult>;
}) {
  const [chatId, setChatId] = useState("new");
  const [title, setTitle] = useState("");
  const [sender, setSender] = useState("");
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-ink/80" />
        <Dialog.Content className="fixed inset-x-4 top-16 bottom-4 z-50 mx-auto flex max-w-md flex-col gap-4 overflow-y-auto rounded-card border border-line bg-surface p-5 text-ivory">
          <Dialog.Title className="font-display text-2xl">Record what you received</Dialog.Title>
          <Dialog.Description className="text-sm leading-relaxed text-muted">
            This writes to the local archive only. It does not send a reply.
          </Dialog.Description>
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              void onSubmit({
                chatId: chatId === "new" ? null : chatId,
                chatTitle: title,
                sender,
                body,
              }).then((result) => {
                if (!result.ok) setError(result.detail);
                else {
                  setError(null);
                  setBody("");
                }
              });
            }}
          >
            <Field label="Chat">
              <select className={fieldClass} value={chatId} onChange={(event) => setChatId(event.target.value)}>
                <option value="new">New chat</option>
                {chats.map((chat) => (
                  <option key={chat.id} value={chat.id}>
                    {chat.title}
                  </option>
                ))}
              </select>
            </Field>
            {chatId === "new" ? (
              <Field label="Chat name">
                <input className={fieldClass} value={title} onChange={(event) => setTitle(event.target.value)} />
              </Field>
            ) : null}
            <Field label="Sender">
              <input className={fieldClass} value={sender} onChange={(event) => setSender(event.target.value)} />
            </Field>
            <Field label="Message">
              <textarea className={`${fieldClass} min-h-28 py-3`} value={body} onChange={(event) => setBody(event.target.value)} />
            </Field>
            {error ? <Notice>{error}</Notice> : null}
            <PrimaryButton type="submit" disabled={saving}>
              Keep in the archive
            </PrimaryButton>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function ImportDialog({
  open,
  saving,
  onOpenChange,
  onSubmit,
}: {
  open: boolean;
  saving: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (raw: string, title: string) => Promise<ActionResult>;
}) {
  const [title, setTitle] = useState("");
  const [raw, setRaw] = useState("");
  const [error, setError] = useState<string | null>(null);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-ink/80" />
        <Dialog.Content className="fixed inset-x-4 top-16 bottom-4 z-50 mx-auto flex max-w-md flex-col gap-4 overflow-y-auto rounded-card border border-line bg-surface p-5 text-ivory">
          <Dialog.Title className="font-display text-2xl">Import a chat export</Dialog.Title>
          <Dialog.Description className="text-sm leading-relaxed text-muted">
            Use the .txt file from WhatsApp’s Export chat. The messages are kept here, not uploaded.
          </Dialog.Description>
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              void onSubmit(raw, title).then((result) => {
                if (!result.ok) setError(result.detail);
                else setError(null);
              });
            }}
          >
            <Field label="Archive name">
              <input className={fieldClass} value={title} placeholder="Imported chat" onChange={(event) => setTitle(event.target.value)} />
            </Field>
            <Field label="Export file">
              <input
                className={fieldClass}
                type="file"
                accept=".txt,text/plain"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (!file) return;
                  void file.text().then((text) => {
                    setRaw(text);
                    if (!title) setTitle(file.name.replace(/\.txt$/i, ""));
                  });
                }}
              />
            </Field>
            <Field label="Or paste the export">
              <textarea className={`${fieldClass} min-h-28 py-3`} value={raw} onChange={(event) => setRaw(event.target.value)} />
            </Field>
            {error ? <Notice>{error}</Notice> : null}
            <PrimaryButton type="submit" disabled={saving}>
              Write the import
            </PrimaryButton>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
