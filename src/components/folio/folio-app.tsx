import { useEffect, useState, type ReactNode } from "react";
import { format } from "date-fns";
import {
  Archive,
  Eye,
  ImagePlus,
  LockKeyhole,
  Radio,
  Settings2,
  ShieldAlert,
} from "lucide-react";
import { rateRemaining, receiptsSent } from "@/lib/folio/engine";
import { SWATCHES } from "@/lib/folio/seed";
import { useFolio } from "@/lib/folio/store";
import type { FolioError, StatusItem } from "@/lib/folio/types";

type Tab = "ledger" | "once" | "status" | "desk";

const ERROR_TEXT: Record<FolioError, string> = {
  RISK_ACCEPTANCE_REQUIRED: "Accept the notice before starting a session.",
  SPARE_NUMBER_REQUIRED: "Confirm you would use a spare number for any real unofficial client.",
  RATE_LIMITED: "Rate limit reached. It cannot be turned off.",
  SESSION_LOCKED: "This browser already holds the only session lock.",
  UNSUPPORTED_ON_IOS: "Notification listening is unsupported on iOS.",
  ARCHIVE_WRITE_FAILED: "The archive refused the write. Nothing new was stored.",
  MEDIA_GONE: "The file is gone, and the sender did not re-upload it.",
  RECEIPT_FORBIDDEN: "No read receipt is allowed on this path.",
  DAEMON_OFFLINE: "The session is offline, so that event was not applied.",
  NOT_IN_ARCHIVE: "There is no saved copy to recover.",
  ALREADY_SAVED: "That file is already in the sandbox.",
  EMPTY: "Add the missing text first.",
};

function say(error: FolioError | null, ok: string) {
  return error ? ERROR_TEXT[error] : ok;
}

function when(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return format(date, "d MMM, HH:mm");
}

function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

const primary =
  "inline-flex min-h-11 items-center justify-center rounded-full bg-teal px-4 text-sm font-medium text-foam disabled:opacity-40";
const quiet =
  "inline-flex min-h-11 items-center justify-center rounded-full border border-line bg-surface px-4 text-sm font-medium text-ink disabled:opacity-40";
const field =
  "w-full min-h-11 rounded-2xl border border-line bg-surface px-3 text-base text-ink outline-none focus:border-teal";

export function FolioApp() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    void useFolio.persist.rehydrate().finally(() => setReady(true));
  }, []);

  if (!ready) {
    return (
      <main className="min-h-screen bg-paper text-ink">
        <div className="mx-auto max-w-md px-5 pt-16">
          <p className="font-display text-5xl text-ink">Folio</p>
          <p className="mt-2 text-muted">Opening the ledger…</p>
        </div>
      </main>
    );
  }

  return <Desk />;
}

function Desk() {
  const accepted = useFolio((s) => s.riskAcceptedAt);
  if (!accepted) return <RiskGate />;
  return <Shell />;
}

function RiskGate() {
  const acceptRisk = useFolio((s) => s.acceptRisk);
  const [spare, setSpare] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  return (
    <main className="min-h-screen bg-desk text-ink">
      <article className="mx-auto flex min-h-screen max-w-md flex-col bg-paper px-5 py-10">
        <p className="text-xs font-medium tracking-widest text-brass uppercase">Private ledger</p>
        <h1 className="mt-3 font-display text-5xl leading-none text-ink">Read this first.</h1>
        <p className="mt-4 text-base leading-relaxed text-muted">
          Folio keeps a ledger in this browser. It does not sign into WhatsApp, and it cannot
          read live chats, statuses, or view-once messages from WhatsApp’s servers.
        </p>
        <ol className="mt-6 space-y-4">
          <Point n="1" title="Unofficial clients are detected">
            A real companion-device client breaks WhatsApp’s terms. Meta looks for those
            connections.
          </Point>
          <Point n="2" title="The account can be banned">
            Restriction or a ban is a normal outcome, not a rare one. A spare number is the only
            sensible account to put on an unofficial client.
          </Point>
          <Point n="3" title="This desk stays local">
            Nothing here is uploaded. Read receipts are not sent. iOS cannot listen to other
            apps’ notifications, and this build does not pretend it can.
          </Point>
        </ol>
        <label className="mt-8 flex items-start gap-3 rounded-2xl border border-line bg-surface p-4">
          <input
            type="checkbox"
            className="mt-1 size-5 accent-teal"
            checked={spare}
            onChange={(event) => setSpare(event.target.checked)}
          />
          <span className="text-sm leading-relaxed">
            I understand an unofficial WhatsApp client can get an account banned, and I would use
            a spare number for any real session.
          </span>
        </label>
        {note ? (
          <p className="mt-3 text-sm text-clay" role="alert">
            {note}
          </p>
        ) : null}
        <button
          type="button"
          className={`${primary} mt-5 w-full`}
          onClick={() => {
            const error = acceptRisk(spare);
            setNote(say(error, ""));
          }}
        >
          Open the ledger
        </button>
      </article>
    </main>
  );
}

function Point({ n, title, children }: { n: string; title: string; children: string }) {
  return (
    <li className="flex gap-3">
      <span className="font-display text-2xl leading-none text-teal">{n}</span>
      <span>
        <span className="block font-medium text-ink">{title}</span>
        <span className="mt-1 block text-sm leading-relaxed text-muted">{children}</span>
      </span>
    </li>
  );
}

function Shell() {
  const [tab, setTab] = useState<Tab>("ledger");
  const phase = useFolio((s) => s.phase);
  const alerts = useFolio((s) => s.alerts);
  const dismissAlert = useFolio((s) => s.dismissAlert);
  const phaseLabel = phase === "connected" ? "Session on" : phase === "pairing" ? "Pairing" : "Offline";

  return (
    <div className="min-h-screen bg-desk text-ink">
      <div className="mx-auto flex min-h-screen max-w-md flex-col bg-paper">
        <header className="sticky top-0 z-20 border-b border-line bg-paper px-4 py-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="font-display text-3xl leading-none">Folio</p>
              <p className="mt-1 text-xs text-muted">On this device only. Not linked to WhatsApp.</p>
            </div>
            <p
              className={
                phase === "connected"
                  ? "rounded-full bg-teal-soft px-3 py-2 text-xs font-medium text-teal"
                  : "rounded-full bg-clay-soft px-3 py-2 text-xs font-medium text-clay"
              }
            >
              {phaseLabel}
            </p>
          </div>
        </header>
        <main className="flex-1 px-4 pt-4 pb-28">
          {alerts.map((alert, index) => (
            <button
              key={alert}
              type="button"
              className="mb-3 w-full rounded-2xl bg-clay-soft px-4 py-3 text-left text-sm text-clay"
              onClick={() => dismissAlert(index)}
            >
              {alert}
              <span className="mt-1 block text-xs">Tap to dismiss</span>
            </button>
          ))}
          {tab === "ledger" ? <LedgerPanel /> : null}
          {tab === "once" ? <OncePanel /> : null}
          {tab === "status" ? <StatusPanel /> : null}
          {tab === "desk" ? <DeskPanel /> : null}
        </main>
        <nav className="fixed bottom-0 left-1/2 z-30 w-full max-w-md -translate-x-1/2 border-t border-line bg-surface">
          <div className="grid grid-cols-4">
            <NavButton active={tab === "ledger"} onClick={() => setTab("ledger")} label="Ledger" icon={<Archive className="size-5" />} />
            <NavButton active={tab === "once"} onClick={() => setTab("once")} label="Once" icon={<ImagePlus className="size-5" />} />
            <NavButton active={tab === "status"} onClick={() => setTab("status")} label="Status" icon={<Eye className="size-5" />} />
            <NavButton active={tab === "desk"} onClick={() => setTab("desk")} label="Desk" icon={<Settings2 className="size-5" />} />
          </div>
        </nav>
      </div>
    </div>
  );
}

function NavButton({
  active,
  onClick,
  label,
  icon,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  icon: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={
        active
          ? "flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-medium text-teal"
          : "flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-medium text-muted"
      }
    >
      {icon}
      {label}
    </button>
  );
}

function LedgerPanel() {
  const messages = useFolio((s) => s.messages);
  const platform = useFolio((s) => s.platform);
  const phase = useFolio((s) => s.phase);
  const ingestText = useFolio((s) => s.ingestText);
  const revokeMessage = useFolio((s) => s.revokeMessage);
  const notificationSupplement = useFolio((s) => s.notificationSupplement);
  const [chat, setChat] = useState("Weekend");
  const [sender, setSender] = useState("Maya R.");
  const [text, setText] = useState("");
  const [filter, setFilter] = useState<"all" | "recovered">("all");
  const [note, setNote] = useState<string | null>(null);

  const visible = messages.filter((m) => (filter === "recovered" ? m.deleted : true));
  const recovered = messages.filter((m) => m.deleted).length;

  return (
    <section>
      <div className="flex items-end justify-between gap-3">
        <h2 className="font-display text-3xl">Ledger</h2>
        <p className="pb-1 text-sm text-muted tabular-nums">
          {messages.length} kept · {recovered} recovered
        </p>
      </div>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        A message is stored the moment it arrives. A later revoke hides nothing that was already
        written. If the session is offline when it first arrives, it is gone.
      </p>
      {platform === "ios" ? (
        <p className="mt-3 rounded-2xl bg-desk px-4 py-3 text-sm text-ink">
          Notification listening is <span className="font-medium">unsupported on iOS</span>. Recovery
          uses the ledger only.
        </p>
      ) : (
        <p className="mt-3 text-sm text-muted">
          Android can mark a stored row from a deletion notification. It cannot invent text that was
          never archived.
        </p>
      )}

      <form
        className="mt-4 space-y-2 rounded-2xl border border-line bg-surface p-3"
        onSubmit={(event) => {
          event.preventDefault();
          const error = ingestText({ chatLabel: chat, senderLabel: sender, text });
          setNote(say(error, "Archived immediately."));
          if (!error) setText("");
        }}
      >
        <div className="grid grid-cols-2 gap-2">
          <input className={field} value={chat} onChange={(e) => setChat(e.target.value)} aria-label="Chat" />
          <input className={field} value={sender} onChange={(e) => setSender(e.target.value)} aria-label="Sender" />
        </div>
        <textarea
          className={`${field} min-h-24 py-3`}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Message that just arrived"
          aria-label="Message"
        />
        <button className={`${primary} w-full`} type="submit" disabled={phase !== "connected"}>
          Archive arrival
        </button>
        {phase !== "connected" ? (
          <p className="text-sm text-clay">Start the session on Desk before new messages can be kept.</p>
        ) : null}
      </form>
      {note ? <p className="mt-3 text-sm text-ink">{note}</p> : null}

      <div className="mt-4 flex gap-2">
        <Filter on={filter === "all"} label="All" onClick={() => setFilter("all")} />
        <Filter on={filter === "recovered"} label="Recovered" onClick={() => setFilter("recovered")} />
      </div>

      <ul className="mt-4 space-y-3">
        {visible.length === 0 ? (
          <li className="rounded-2xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">
            Nothing in this view yet.
          </li>
        ) : null}
        {visible.map((message) => (
          <li key={message.id} className="rounded-2xl border border-line bg-surface p-4">
            <div className="flex items-baseline justify-between gap-3">
              <p className="font-medium">{message.senderLabel}</p>
              <p className="text-xs text-muted tabular-nums">{when(message.receivedAt)}</p>
            </div>
            <p className="text-xs text-muted">{message.chatLabel}</p>
            <p className="mt-2 text-base leading-relaxed break-words">{message.text}</p>
            {message.deleted ? (
              <p className="mt-3 text-xs font-medium tracking-wide text-clay uppercase">
                Deleted, still here
                {message.recoverySource === "notification-supplement" ? " · notification" : " · protocol"}
              </p>
            ) : (
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  className={quiet}
                  onClick={() => setNote(say(revokeMessage(message.id), "Marked deleted. The text stayed."))}
                >
                  Sender revokes
                </button>
                {platform === "android" ? (
                  <button
                    type="button"
                    className={quiet}
                    onClick={() =>
                      setNote(
                        say(
                          notificationSupplement(message.id),
                          "Notification matched this row. The text stayed.",
                        ),
                      )
                    }
                  >
                    Notification deleted
                  </button>
                ) : null}
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Filter({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={on ? primary : quiet}
      aria-pressed={on}
    >
      {label}
    </button>
  );
}

function OncePanel() {
  const items = useFolio((s) => s.viewOnce);
  const phase = useFolio((s) => s.phase);
  const policy = useFolio((s) => s.receiptPolicy);
  const captureViewOnce = useFolio((s) => s.captureViewOnce);
  const capturePurgedViewOnce = useFolio((s) => s.capturePurgedViewOnce);
  const manualRetry = useFolio((s) => s.manualRetry);
  const releaseReceipt = useFolio((s) => s.releaseReceipt);
  const [sender, setSender] = useState("Lina Q.");
  const [note, setNote] = useState<string | null>(null);
  const [swatch, setSwatch] = useState(0);
  const study = SWATCHES[swatch % SWATCHES.length];

  function arrive(purged: boolean) {
    const input = {
      chatLabel: sender.trim() || "Direct",
      senderLabel: sender.trim() || "Someone",
      mime: "image/svg+xml",
      url: study.url,
    };
    const error = purged ? capturePurgedViewOnce(input) : captureViewOnce(input);
    setSwatch((n) => n + 1);
    setNote(
      say(
        error,
        purged
          ? "CDN was empty. No receipt was sent."
          : "Saved in the sandbox before any receipt.",
      ),
    );
  }

  return (
    <section>
      <h2 className="font-display text-3xl">View once</h2>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        A sealed photo is written into the sandbox as soon as it arrives. The default is to send
        no read receipt. A retry is one tap, and the rate limit can refuse it.
      </p>
      <div className="mt-4 space-y-2 rounded-2xl border border-line bg-surface p-3">
        <input className={field} value={sender} aria-label="From" onChange={(e) => setSender(e.target.value)} />
        <div className="flex flex-wrap gap-2">
          <button type="button" className={primary} disabled={phase !== "connected"} onClick={() => arrive(false)}>
            Receive {study.label}
          </button>
          <button type="button" className={quiet} disabled={phase !== "connected"} onClick={() => arrive(true)}>
            Receive purged
          </button>
          <label className={`${quiet} cursor-pointer`}>
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (!file) return;
                void shrinkImage(file)
                  .then((url) => {
                    const error = captureViewOnce({
                      chatLabel: sender.trim() || "Direct",
                      senderLabel: sender.trim() || "Someone",
                      mime: "image/jpeg",
                      url,
                    });
                    setNote(say(error, "Photo saved in the sandbox. Receipt withheld."));
                  })
                  .catch(() => setNote("That file could not be read as an image."));
              }}
            />
            Upload a photo
          </label>
        </div>
        {phase !== "connected" ? (
          <p className="text-sm text-clay">New view-once items wait for a session.</p>
        ) : null}
      </div>
      {note ? <p className="mt-3 text-sm">{note}</p> : null}
      <ul className="mt-4 space-y-3">
        {items.map((item) => (
          <li key={item.id} className="overflow-hidden rounded-2xl border border-line bg-surface">
            {item.sandboxUrl ? (
              <img src={item.sandboxUrl} alt="" className="aspect-square w-full object-cover" />
            ) : (
              <div className="flex aspect-square flex-col items-center justify-center gap-2 bg-desk px-6 text-center">
                <ShieldAlert className="size-6 text-clay" />
                <p className="text-sm text-ink">The file was already gone.</p>
                <p className="text-xs text-muted">No receipt was sent.</p>
              </div>
            )}
            <div className="space-y-3 p-4">
              <div className="flex items-baseline justify-between gap-3">
                <p className="font-medium">{item.senderLabel}</p>
                <p className="text-xs text-muted tabular-nums">{when(item.arrivedAt)}</p>
              </div>
              <p className="text-sm text-muted">
                {item.sandboxUrl
                  ? item.receiptDecision === "released-local"
                    ? "Local receipt flag only. No server was told."
                    : "Receipt withheld."
                  : "Nothing saved yet."}
              </p>
              <div className="flex flex-wrap gap-2">
                {!item.sandboxUrl ? (
                  <button
                    type="button"
                    className={primary}
                    onClick={() => {
                      const result = manualRetry(item.id);
                      const wait =
                        result.error === "RATE_LIMITED" && result.retryAfterMs
                          ? ` Try again in ${Math.ceil(result.retryAfterMs / 1000)}s.`
                          : "";
                      setNote(`${say(result.error, "Re-upload saved. Receipt still withheld.")}${wait}`);
                    }}
                  >
                    Ask for one re-upload
                  </button>
                ) : null}
                {policy === "after-download" && item.sandboxUrl && item.receiptDecision === "withheld" ? (
                  <button
                    type="button"
                    className={quiet}
                    onClick={() => setNote(say(releaseReceipt(item.id), "Flagged locally. Nothing was sent."))}
                  >
                    Release local flag
                  </button>
                ) : null}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function StatusPanel() {
  const statuses = useFolio((s) => s.statuses);
  const viewStatus = useFolio((s) => s.viewStatus);
  const saveStatus = useFolio((s) => s.saveStatus);
  const sent = useFolio(receiptsSent);
  const [open, setOpen] = useState<StatusItem | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const current = open ? statuses.find((s) => s.id === open.id) ?? open : null;

  return (
    <section>
      <div className="flex items-end justify-between gap-3">
        <h2 className="font-display text-3xl">Status</h2>
        <p className="pb-1 text-sm text-muted tabular-nums">Receipts sent {sent}</p>
      </div>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        Opening a status marks it seen only on this device. Folio never sends a seen record.
      </p>
      {note ? <p className="mt-3 text-sm">{note}</p> : null}
      <ul className="mt-4 space-y-3">
        {statuses.map((status) => (
          <li key={status.id}>
            <button
              type="button"
              className="flex w-full items-center gap-3 rounded-2xl border border-line bg-surface p-3 text-left"
              onClick={() => {
                const error = viewStatus(status.id);
                setNote(say(error, "Opened locally. No seen record was sent."));
                if (!error) setOpen(status);
              }}
            >
              <span className="size-14 shrink-0 overflow-hidden rounded-full border border-line">
                <img src={status.mediaUrl} alt="" className="size-full object-cover" />
              </span>
              <span className="min-w-0">
                <span className="block font-medium">{status.authorLabel}</span>
                <span className="mt-1 block text-sm text-muted">
                  {status.localViewedAt ? `Seen here ${when(status.localViewedAt)}` : "Not opened here"}
                  {" · receipt not sent"}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {current ? (
        <div className="fixed inset-0 z-40 flex flex-col bg-ink text-paper">
          <div className="flex items-center justify-between px-4 py-3">
            <div>
              <p className="font-medium">{current.authorLabel}</p>
              <p className="text-xs text-desk">{when(current.postedAt)} · receipt not sent</p>
            </div>
            <button type="button" className="min-h-11 rounded-full bg-paper px-4 text-sm font-medium text-ink" onClick={() => setOpen(null)}>
              Close
            </button>
          </div>
          <img src={current.mediaUrl} alt="" className="min-h-0 w-full flex-1 object-contain" />
          <div className="space-y-3 px-4 py-4">
            <p className="text-base leading-relaxed">{current.caption}</p>
            <button
              type="button"
              className="inline-flex min-h-11 w-full items-center justify-center rounded-full bg-paper text-sm font-medium text-ink"
              onClick={() => setNote(say(saveStatus(current.id), "Saved in the sandbox. Still no receipt."))}
            >
              {current.sandboxUrl ? "Saved in the sandbox" : "Save a sandbox copy"}
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function DeskPanel() {
  const now = useNow();
  const store = useFolio();
  const left = rateRemaining(store.outboundStamps, now, store.rate);
  const [note, setNote] = useState<string | null>(null);

  return (
    <section className="space-y-4">
      <h2 className="font-display text-3xl">Desk</h2>
      <p className="text-sm leading-relaxed text-muted">
        Transport, the session lock, and the rate limit live here. Outbound actions cannot skip the
        limiter.
      </p>

      <Card title="Session" icon={<LockKeyhole className="size-4" />}>
        <p className="text-sm text-muted">
          {store.transport === "unix-socket" ? "Local socket" : "Tunnel label only"} · lock{" "}
          {store.lockHeld ? "held" : "free"}
          {store.tokenHint ? ` · token ····${store.tokenHint}` : ""}
        </p>
        {store.phase === "offline" ? (
          <button
            type="button"
            className={`${primary} mt-3 w-full`}
            onClick={() => setNote(say(store.beginPairing(), "Pairing code issued. It is not a WhatsApp code."))}
          >
            Start local session
          </button>
        ) : null}
        {store.phase === "pairing" && store.pairingCode ? (
          <div className="mt-3 rounded-2xl bg-desk p-4">
            <p className="text-xs tracking-widest text-muted uppercase">Shown once</p>
            <p className="mt-1 font-display text-3xl break-all">{store.pairingCode}</p>
            <p className="mt-2 text-sm text-muted">Locks this browser only. Not a WhatsApp pairing code.</p>
            <button
              type="button"
              className={`${primary} mt-3 w-full`}
              onClick={() => setNote(say(store.confirmPairing(), "Session locked. Archive probe passed."))}
            >
              Confirm and lock
            </button>
          </div>
        ) : null}
        {store.phase === "connected" ? (
          <button
            type="button"
            className={`${quiet} mt-3 w-full`}
            onClick={() => {
              store.endSession();
              setNote("Session closed. A revoke that arrives now will not be applied.");
            }}
          >
            Close session
          </button>
        ) : null}
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Toggle
            on={store.transport === "unix-socket"}
            label="Socket"
            onClick={() => store.setTransport("unix-socket")}
          />
          <Toggle on={store.transport === "tunnel"} label="Tunnel" onClick={() => store.setTransport("tunnel")} />
        </div>
      </Card>

      <Card title="Phone" icon={<Radio className="size-4" />}>
        <div className="grid grid-cols-2 gap-2">
          <Toggle on={store.platform === "android"} label="Android" onClick={() => store.setPlatform("android")} />
          <Toggle on={store.platform === "ios"} label="iOS" onClick={() => store.setPlatform("ios")} />
        </div>
        <p className="mt-3 text-sm text-muted">
          {store.platform === "ios"
            ? "UNSUPPORTED_ON_IOS — the notification bridge is not in this build."
            : "Notification listening is a supplement. The ledger is still the source of truth."}
        </p>
      </Card>

      <Card title="Receipts" icon={<Eye className="size-4" />}>
        <div className="grid grid-cols-2 gap-2">
          <Toggle
            on={store.receiptPolicy === "never"}
            label="Never send"
            onClick={() => store.setReceiptPolicy("never")}
          />
          <Toggle
            on={store.receiptPolicy === "after-download"}
            label="After save"
            onClick={() => store.setReceiptPolicy("after-download")}
          />
        </div>
        <p className="mt-3 text-sm text-muted">
          Default is never. After save only sets a local flag, and only once the file is already in
          the sandbox. Receipts sent: <span className="tabular-nums">{receiptsSent(store)}</span>.
        </p>
      </Card>

      <Card title="Rate limit" icon={<ShieldAlert className="size-4" />}>
        <p className="text-sm text-muted tabular-nums">
          {left.secondLeft} left this second · {left.minuteLeft} left this minute. Cap {left.perSecond}/s
          and {left.perMinute}/min.
        </p>
        <label className="mt-3 block text-sm">
          Per second
          <input
            className="mt-2 w-full accent-teal"
            type="range"
            min={1}
            max={2}
            step={1}
            value={store.rate.perSecond}
            onChange={(event) => store.setRate({ ...store.rate, perSecond: Number(event.target.value) })}
          />
        </label>
        <label className="mt-3 block text-sm">
          Per minute
          <input
            className="mt-2 w-full accent-teal"
            type="range"
            min={1}
            max={30}
            step={1}
            value={store.rate.perMinute}
            onChange={(event) => store.setRate({ ...store.rate, perMinute: Number(event.target.value) })}
          />
        </label>
        <p className="mt-2 text-xs text-muted">There is no off switch. The ceiling cannot be raised.</p>
        <button
          type="button"
          className={`${quiet} mt-3 w-full`}
          onClick={() => {
            const result = store.historySync();
            const wait =
              result.error === "RATE_LIMITED" && result.retryAfterMs
                ? ` Wait ${Math.ceil(result.retryAfterMs / 1000)}s.`
                : "";
            setNote(`${say(result.error, "Remote history was refused. The local ledger did not change.")}${wait}`);
          }}
        >
          Guarded history sync
        </button>
        <label className="mt-3 flex items-center justify-between gap-3 text-sm">
          Sender can re-upload
          <input
            type="checkbox"
            className="size-5 accent-teal"
            checked={store.senderCanReupload}
            onChange={(event) => store.setSenderCanReupload(event.target.checked)}
          />
        </label>
        <label className="mt-3 flex items-center justify-between gap-3 text-sm">
          Archive writable
          <input
            type="checkbox"
            className="size-5 accent-teal"
            checked={store.archiveWritable}
            onChange={(event) => store.setArchiveWritable(event.target.checked)}
          />
        </label>
      </Card>

      {note ? <p className="text-sm">{note}</p> : null}

      <Card title="Audit" icon={<Archive className="size-4" />}>
        <ul className="max-h-80 space-y-3 overflow-y-auto">
          {store.audit.map((entry) => (
            <li key={entry.id} className="border-b border-line pb-3 last:border-0">
              <p className="text-sm font-medium">{entry.action}</p>
              <p className="text-sm text-muted">{entry.result}</p>
              <p className="text-xs text-muted tabular-nums">{when(entry.at)}</p>
            </li>
          ))}
        </ul>
      </Card>

      <button
        type="button"
        className={`${quiet} w-full`}
        onClick={() => {
          store.resetLedger();
        }}
      >
        Reset this browser’s ledger
      </button>
    </section>
  );
}

function Card({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-4">
      <h3 className="flex items-center gap-2 font-display text-2xl">
        {icon}
        {title}
      </h3>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function Toggle({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={on ? primary : quiet}>
      {label}
    </button>
  );
}

function shrinkImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("read"));
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, 720 / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("canvas"));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.onerror = () => reject(new Error("image"));
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
