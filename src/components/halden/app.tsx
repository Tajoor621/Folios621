import { Archive, EyeOff, Radio, CircleDashed, SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { ArchivePanel } from "@/components/halden/archive-panel";
import { OncePanel } from "@/components/halden/once-panel";
import { SetupPanel } from "@/components/halden/setup-panel";
import { SignalPanel } from "@/components/halden/signal-panel";
import { StatusPanel } from "@/components/halden/status-panel";
import { PrimaryButton } from "@/components/halden/ui";
import { useVault } from "@/lib/halden/vault";

type Tab = "archive" | "once" | "status" | "signal" | "setup";

const TABS: { id: Tab; label: string; icon: typeof Archive }[] = [
  { id: "archive", label: "Archive", icon: Archive },
  { id: "once", label: "Once", icon: EyeOff },
  { id: "status", label: "Status", icon: CircleDashed },
  { id: "signal", label: "Signal", icon: Radio },
  { id: "setup", label: "Setup", icon: SlidersHorizontal },
];

export function HaldenApp() {
  const vault = useVault();
  if (vault.phase === "boot") return <Boot />;
  if (vault.phase === "broken") return <Broken reason={vault.reason} />;
  if (vault.phase === "locked") return <Locked onTakeOver={vault.takeOver} />;
  if (!vault.data.acceptance) return <RiskGate onAccept={vault.acceptRisk} saving={vault.saving} />;
  return <Shell vault={vault} />;
}

function Boot() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-3 px-6">
      <p className="text-sm font-medium tracking-widest text-brass">HALDEN</p>
      <h1 className="text-4xl text-ivory">Opening the sealed archive</h1>
      <p className="text-sm leading-relaxed text-muted">Checking that a write succeeds before anything is shown as kept.</p>
    </main>
  );
}

function Broken({ reason }: { reason: string }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-6">
      <p className="text-sm font-medium tracking-widest text-brass">HALDEN</p>
      <h1 className="text-4xl text-ivory">The archive stopped</h1>
      <p className="text-base leading-relaxed text-muted">{reason}</p>
      <PrimaryButton type="button" onClick={() => window.location.reload()}>
        Try again
      </PrimaryButton>
    </main>
  );
}

function Locked({ onTakeOver }: { onTakeOver: () => void }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-6">
      <p className="text-sm font-medium tracking-widest text-brass">HALDEN</p>
      <h1 className="text-4xl text-ivory">This session is already open</h1>
      <p className="text-base leading-relaxed text-muted">
        Only one tab may hold the archive at a time. The other tab is the daemon until you move it here.
      </p>
      <PrimaryButton type="button" onClick={onTakeOver}>
        Use this tab
      </PrimaryButton>
    </main>
  );
}

function RiskGate({ onAccept, saving }: { onAccept: () => Promise<void>; saving: boolean }) {
  const [checked, setChecked] = useState(false);
  return (
    <main className="mx-auto grid min-h-dvh max-w-5xl md:grid-cols-2">
      <section className="flex flex-col justify-end gap-5 px-6 py-10 md:justify-center md:px-10">
        <p className="text-sm font-medium tracking-widest text-brass">HALDEN</p>
        <h1 className="text-4xl text-ivory md:text-5xl">What reached you stays on this device.</h1>
        <p className="max-w-md text-base leading-relaxed text-muted">
          Deleted messages remain if they were archived first. View-once files are saved before any receipt. Status is opened
          here, and the author is not told.
        </p>
      </section>
      <section className="flex items-center px-6 pb-10 md:px-10">
        <form
          className="flex w-full flex-col gap-4 rounded-card border border-line bg-surface p-5"
          onSubmit={(event) => {
            event.preventDefault();
            if (checked) void onAccept();
          }}
        >
          <h2 className="font-display text-2xl text-ivory">Read this before anything is kept</h2>
          <ul className="flex list-disc flex-col gap-2 pl-5 text-sm leading-relaxed text-muted">
            <li>An unofficial WhatsApp client breaks WhatsApp’s terms.</li>
            <li>Meta actively detects those clients.</li>
            <li>The account can be restricted or banned.</li>
            <li>Use a spare number if you ever link one. This browser does not link a session.</li>
          </ul>
          <label className="flex min-h-12 items-start gap-3 text-sm leading-relaxed text-ivory">
            <input
              type="checkbox"
              className="mt-1 size-5 shrink-0 accent-brass"
              checked={checked}
              onChange={(event) => setChecked(event.target.checked)}
            />
            I understand the ban risk, and I know Halden is not WhatsApp.
          </label>
          <PrimaryButton type="submit" disabled={!checked || saving}>
            Continue on this device
          </PrimaryButton>
        </form>
      </section>
    </main>
  );
}

function Shell({ vault }: { vault: Extract<ReturnType<typeof useVault>, { phase: "ready" }> }) {
  const [tab, setTab] = useState<Tab>("archive");
  return (
    <div className="mx-auto grid min-h-dvh w-full max-w-5xl md:grid-cols-4">
      <aside className="hidden border-r border-line md:col-span-1 md:flex md:flex-col md:gap-6 md:px-5 md:py-8">
        <div>
          <p className="text-sm font-medium tracking-widest text-brass">HALDEN</p>
          <p className="mt-3 text-sm leading-relaxed text-muted">Local daemon. Nothing is uploaded.</p>
        </div>
        <nav className="flex flex-col gap-1" aria-label="Sections">
          {TABS.map((item) => (
            <NavButton key={item.id} item={item} current={tab} onSelect={setTab} rail />
          ))}
        </nav>
        <p className="mt-auto text-xs leading-relaxed text-muted">
          Transport local. Receipts stay off unless you record a local ack. The rate limit cannot be disabled.
        </p>
      </aside>
      <div className="dock-pad md:col-span-3 md:pb-0">
        <header className="flex items-center justify-between border-b border-line px-4 py-4 md:hidden">
          <p className="font-display text-2xl text-ivory">Halden</p>
          <p className="text-xs text-brass">Local</p>
        </header>
        {tab === "archive" ? (
          <ArchivePanel
            data={vault.data}
            saving={vault.saving}
            onRecord={vault.recordMessage}
            onRevoke={vault.revokeMessage}
            onImport={vault.importExport}
          />
        ) : null}
        {tab === "once" ? (
          <OncePanel
            data={vault.data}
            saving={vault.saving}
            onFile={vault.addViewOnceFile}
            onPurged={vault.addPurgedViewOnce}
            onRetry={vault.retryViewOnce}
            openMedia={(id) => vault.openMedia(id, "once")}
          />
        ) : null}
        {tab === "status" ? (
          <StatusPanel
            data={vault.data}
            saving={vault.saving}
            onOpen={vault.openStatus}
            onDownload={vault.downloadStatus}
            onText={vault.addStatusText}
            onFile={vault.addStatusFile}
            openMedia={(id) => vault.openMedia(id, "status")}
          />
        ) : null}
        {tab === "signal" ? <SignalPanel data={vault.data} saving={vault.saving} onMatch={vault.applyNotification} /> : null}
        {tab === "setup" ? (
          <SetupPanel
            data={vault.data}
            saving={vault.saving}
            alert={vault.alert}
            onPolicy={vault.setReceiptPolicy}
            onRate={vault.setRateLimits}
            onCheck={vault.historyCheck}
            onReset={vault.resetDevice}
            onRestore={vault.restoreSamples}
          />
        ) : null}
      </div>
      <nav className="dock-safe fixed inset-x-0 bottom-0 z-20 border-t border-line bg-ink md:hidden" aria-label="Sections">
        <div className="mx-auto flex max-w-5xl">
          {TABS.map((item) => (
            <NavButton key={item.id} item={item} current={tab} onSelect={setTab} />
          ))}
        </div>
      </nav>
    </div>
  );
}

function NavButton({
  item,
  current,
  onSelect,
  rail = false,
}: {
  item: (typeof TABS)[number];
  current: Tab;
  onSelect: (tab: Tab) => void;
  rail?: boolean;
}) {
  const Icon = item.icon;
  const active = current === item.id;
  return (
    <button
      type="button"
      aria-current={active ? "page" : undefined}
      onClick={() => onSelect(item.id)}
      className={
        rail
          ? `flex min-h-11 items-center gap-3 rounded-xl px-3 text-left text-sm ${active ? "bg-surface text-brass" : "text-ivory"}`
          : `flex min-h-16 flex-1 flex-col items-center justify-center gap-1 text-xs ${active ? "text-brass" : "text-muted"}`
      }
    >
      <Icon className="size-5" aria-hidden="true" />
      {item.label}
    </button>
  );
}
