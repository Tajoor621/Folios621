import { useEffect, useState } from "react";
import { Notice, Panel, PrimaryButton, QuietButton } from "@/components/halden/ui";
import { formatWhen } from "@/lib/halden/format";
import { rateUsage } from "@/lib/halden/rate";
import type { ActionResult, ReceiptPolicy, VaultData } from "@/lib/halden/types";

type Props = {
  data: VaultData;
  saving: boolean;
  alert: string | null;
  onPolicy: (policy: ReceiptPolicy) => Promise<void>;
  onRate: (perSecond: number, perMinute: number) => Promise<ActionResult>;
  onCheck: () => Promise<ActionResult>;
  onReset: () => Promise<void>;
  onRestore: () => Promise<ActionResult>;
};

export function SetupPanel({ data, saving, alert, onPolicy, onRate, onCheck, onReset, onRestore }: Props) {
  const [now, setNow] = useState(() => Date.now());
  const [note, setNote] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [platform, setPlatform] = useState("This browser");
  const usage = rateUsage(data.rate, now);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    const ua = navigator.userAgent;
    if (/iPad|iPhone|iPod/.test(ua)) setPlatform("iOS · notification listener off");
    else if (/Android/i.test(ua)) setPlatform("Android · supplement available");
    else setPlatform("Desktop browser · no system notifications");
    return () => window.clearInterval(timer);
  }, []);

  return (
    <Panel title="Setup" lede="The daemon in this browser is local. Limits stay on. Nothing on this page contacts WhatsApp.">
      {alert ? <Notice>{alert}</Notice> : null}
      {note ? <Notice>{note}</Notice> : null}
      <dl className="grid gap-px overflow-hidden rounded-card border border-line bg-line">
        <Row label="Transport" value="Local" />
        <Row label="Tunnel" value="Unavailable in this browser" />
        <Row label="Daemon" value="Connected on this device" />
        <Row label="Archive writes" value={alert ? "Last write failed" : "Passing"} />
        <Row label="Device" value={platform} />
        <Row label="Receipts" value={data.receiptPolicy === "never" ? "Not sent" : "Local ack after save"} />
        <Row label="Rate limit" value={`${data.rate.perSecond}/s · ${data.rate.perMinute}/min · always on`} />
        <Row label="Used now" value={`${usage.second}/${data.rate.perSecond} this second · ${usage.minute}/${data.rate.perMinute} this minute`} />
      </dl>
      <fieldset className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4">
        <legend className="px-1 text-sm text-muted">Receipt policy</legend>
        <Policy
          name="never"
          checked={data.receiptPolicy === "never"}
          label="Never send a receipt"
          onChange={() => void onPolicy("never")}
        />
        <Policy
          name="after"
          checked={data.receiptPolicy === "after-download"}
          label="After a file is saved, record a local ack only"
          onChange={() => void onPolicy("after-download")}
        />
        <p className="text-sm leading-relaxed text-muted">Status views ignore this. Neither option can notify a sender from this build.</p>
      </fieldset>
      <fieldset className="flex flex-col gap-4 rounded-card border border-line bg-surface p-4">
        <legend className="px-1 text-sm text-muted">Hard limit</legend>
        <label className="flex flex-col gap-2 text-sm text-ivory">
          <span className="tabular-nums">Per second · {data.rate.perSecond}</span>
          <input
            type="range"
            min={1}
            max={2}
            step={1}
            value={data.rate.perSecond}
            className="accent-brass"
            onChange={(event) => void onRate(Number(event.target.value), data.rate.perMinute)}
          />
        </label>
        <label className="flex flex-col gap-2 text-sm text-ivory">
          <span className="tabular-nums">Per minute · {data.rate.perMinute}</span>
          <input
            type="range"
            min={1}
            max={30}
            step={1}
            value={data.rate.perMinute}
            className="accent-brass"
            onChange={(event) => void onRate(data.rate.perSecond, Number(event.target.value))}
          />
        </label>
        <p className="text-sm leading-relaxed text-muted">You can tighten the cap. You cannot turn it off or raise it past 2 per second and 30 per minute.</p>
      </fieldset>
      <PrimaryButton
        type="button"
        disabled={saving}
        onClick={() => {
          void onCheck().then((result) => setNote(result.detail));
        }}
      >
        Run history check
      </PrimaryButton>
      <section className="flex flex-col gap-3">
        <h2 className="font-display text-2xl text-ivory">Audit</h2>
        {data.audit.length === 0 ? (
          <p className="text-sm text-muted">No outbound-class action yet. A history check or a media retry will appear here, with secrets stripped.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {data.audit.map((entry) => (
              <li key={entry.id} className="rounded-card border border-line bg-surface px-4 py-3">
                <p className="text-xs tabular-nums text-muted">
                  {formatWhen(entry.at)} · {entry.action} · {entry.result}
                </p>
                <p className="mt-1 text-sm leading-relaxed text-ivory">{entry.detail}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="rounded-card border border-line bg-surface p-4">
        <h2 className="font-display text-2xl text-ivory">Account risk</h2>
        <ul className="mt-3 flex list-disc flex-col gap-2 pl-5 text-sm leading-relaxed text-muted">
          <li>An unofficial WhatsApp client breaks WhatsApp’s terms.</li>
          <li>Meta actively detects those clients.</li>
          <li>The account can be restricted or banned.</li>
          <li>Use a spare number if you ever link one. This browser does not link one.</li>
        </ul>
        {data.acceptance ? (
          <p className="mt-3 text-sm text-ivory">Accepted {formatWhen(data.acceptance.acceptedAt)}.</p>
        ) : null}
      </section>
      <div className="flex flex-col gap-2 sm:flex-row">
        <QuietButton
          type="button"
          disabled={saving}
          onClick={() => {
            void onRestore().then((result) => setNote(result.detail));
          }}
        >
          Restore samples
        </QuietButton>
        {confirmClear ? (
          <PrimaryButton
            type="button"
            disabled={saving}
            onClick={() => {
              setConfirmClear(false);
              void onReset();
            }}
          >
            Confirm clear
          </PrimaryButton>
        ) : (
          <QuietButton type="button" onClick={() => setConfirmClear(true)}>
            Clear this device
          </QuietButton>
        )}
      </div>
    </Panel>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 bg-surface px-4 py-3">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="text-right text-sm text-ivory">{value}</dd>
    </div>
  );
}

function Policy({ name, checked, label, onChange }: { name: string; checked: boolean; label: string; onChange: () => void }) {
  return (
    <label className="flex min-h-12 items-center gap-3 text-sm text-ivory">
      <input type="radio" name="receipt" value={name} className="size-5 accent-brass" checked={checked} onChange={onChange} />
      {label}
    </label>
  );
}
