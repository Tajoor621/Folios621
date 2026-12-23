import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { loadKey, probeArchiveWrite, readMedia, readVault, removeMedia, writeMedia, writeVault } from "@/lib/halden/crypto";
import { clearVaultRows } from "@/lib/halden/idb";
import {
  acceptRisk,
  addPurgedViewOnce,
  addStatus,
  addViewOnce,
  applyNotification,
  emptyVault,
  historyCheck,
  importExport,
  markStatusDownloaded,
  openStatus,
  recordMessage,
  replaceContent,
  retryViewOnce,
  revokeMessage,
  setRateLimits,
  setReceiptPolicy,
} from "@/lib/halden/reduce";
import { createSeed, plateFallbackText, SAMPLE_PLATE_ID } from "@/lib/halden/seed";
import type { ActionResult, PlatformKind, ReceiptPolicy, VaultData } from "@/lib/halden/types";
import { onceMediaKey, statusMediaKey } from "@/lib/halden/format";

const LOCK_NAME = "halden-session";

type ReadyApi = {
  phase: "ready";
  data: VaultData;
  saving: boolean;
  alert: string | null;
  clearAlert: () => void;
  acceptRisk: () => Promise<void>;
  recordMessage: (input: { chatId: string | null; chatTitle: string; sender: string; body: string }) => Promise<ActionResult>;
  revokeMessage: (id: string) => Promise<ActionResult>;
  importExport: (raw: string, title: string) => Promise<ActionResult>;
  applyNotification: (input: {
    platform: PlatformKind;
    chatId: string;
    at: string;
    text: string;
    removed: boolean;
    key: string;
  }) => Promise<ActionResult>;
  addViewOnceFile: (file: File, chatTitle: string, sender: string) => Promise<ActionResult>;
  addPurgedViewOnce: (chatTitle: string, sender: string) => Promise<ActionResult>;
  retryViewOnce: (id: string) => Promise<ActionResult>;
  openStatus: (id: string) => Promise<ActionResult>;
  downloadStatus: (id: string) => Promise<ActionResult>;
  addStatusText: (author: string, text: string) => Promise<ActionResult>;
  addStatusFile: (file: File, author: string, text: string) => Promise<ActionResult>;
  setReceiptPolicy: (policy: ReceiptPolicy) => Promise<void>;
  setRateLimits: (perSecond: number, perMinute: number) => Promise<ActionResult>;
  historyCheck: () => Promise<ActionResult>;
  openMedia: (id: string, kind: "once" | "status") => Promise<string | null>;
  resetDevice: () => Promise<void>;
  restoreSamples: () => Promise<ActionResult>;
};

type VaultContextValue =
  | { phase: "boot" }
  | { phase: "broken"; reason: string }
  | { phase: "locked"; takeOver: () => void }
  | ReadyApi;

const VaultContext = createContext<VaultContextValue>({ phase: "boot" });

export function VaultProvider({ children }: { children: ReactNode }) {
  const [value, setValue] = useState<VaultContextValue>({ phase: "boot" });
  const keyRef = useRef<CryptoKey | null>(null);
  const dataRef = useRef<VaultData | null>(null);
  const tabRef = useRef("");
  const queueRef = useRef(Promise.resolve());
  const channelRef = useRef<BroadcastChannel | null>(null);

  const enqueue = <T,>(job: () => Promise<T>): Promise<T> => {
    const run = queueRef.current.then(job, job);
    queueRef.current = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  };

  useEffect(() => {
    const tab = crypto.randomUUID();
    tabRef.current = tab;
    let stopped = false;
    let holding = false;
    let releaseHold: () => void = () => {};
    const hold = new Promise<void>((resolve) => {
      releaseHold = resolve;
    });
    let channel: BroadcastChannel | null = null;

    const fail = (reason: string) => {
      if (!stopped) setValue({ phase: "broken", reason });
    };

    const publishReady = (data: VaultData) => {
      dataRef.current = data;
      if (stopped) return;
      setValue(buildReady(data, false, null));
    };

    const persist = async (next: VaultData): Promise<boolean> => {
      const key = keyRef.current;
      if (!key) return false;
      try {
        await writeVault(key, next);
        publishReady(next);
        return true;
      } catch {
        if (dataRef.current && !stopped) {
          setValue(buildReady(dataRef.current, false, "Archive write failed. The last change was not kept."));
        }
        return false;
      }
    };

    const mutate = (recipe: (data: VaultData) => { data: VaultData; result: ActionResult }) =>
      enqueue(async () => {
        const current = dataRef.current;
        if (!current) return { ok: false, code: "CLOSED", detail: "The archive is not open." } satisfies ActionResult;
        setValue(buildReady(current, true, null));
        const next = recipe(current);
        const saved = await persist(next.data);
        if (!saved) return { ok: false, code: "ARCHIVE_WRITE_FAILED", detail: "Archive write failed. The last change was not kept." };
        return next.result;
      });

    async function openFromDisk(): Promise<void> {
      await probeArchiveWrite();
      if (stopped) return;
      const key = await loadKey();
      if (stopped) return;
      keyRef.current = key;
      const existing = await readVault(key);
      if (stopped) return;
      if (existing) {
        publishReady(existing);
        return;
      }
      const seed = await createSeed();
      if (stopped) return;
      if (seed.plate) {
        const bytes = await seed.plate.arrayBuffer();
        await writeMedia(key, onceMediaKey(SAMPLE_PLATE_ID), bytes);
      } else {
        const bytes = new TextEncoder().encode(plateFallbackText());
        const item = seed.data.viewOnce.find((entry) => entry.id === SAMPLE_PLATE_ID);
        if (item) item.byteLength = bytes.byteLength;
        await writeMedia(key, onceMediaKey(SAMPLE_PLATE_ID), bytes.slice().buffer);
      }
      if (stopped) return;
      await writeVault(key, seed.data);
      publishReady(seed.data);
    }

    function requestLock() {
      if (!navigator.locks) {
        void openFromDisk().catch(() => fail("The archive could not be written. Halden will not pretend a message was kept."));
        return;
      }
      void navigator.locks.request(LOCK_NAME, async () => {
        if (stopped) return;
        holding = true;
        try {
          await openFromDisk();
        } catch (error) {
          const corrupt = error instanceof Error && /OperationError|decrypt|CORRUPT/i.test(error.message);
          fail(
            corrupt
              ? "The sealed archive could not be opened. Halden did not replace it."
              : "The archive could not be written. Halden will not pretend a message was kept.",
          );
          holding = false;
          return;
        }
        if (stopped) return;
        await hold;
        holding = false;
      });
    }

    function takeOver() {
      channel?.postMessage({ type: "release", tab });
      stopped = false;
      setValue({ phase: "boot" });
      requestLock();
    }

    try {
      channel = new BroadcastChannel("halden-lock");
      channelRef.current = channel;
      channel.onmessage = (event) => {
        if (event.data?.type === "release" && event.data.tab !== tab) {
          stopped = true;
          releaseHold();
          dataRef.current = null;
          setValue({ phase: "locked", takeOver });
        }
      };
    } catch {
      channel = null;
    }

    const watch = window.setTimeout(() => {
      void (async () => {
        if (stopped || holding || dataRef.current) return;
        if (!navigator.locks) return;
        const query = await navigator.locks.query();
        const taken = (query.held ?? []).some((lock) => lock.name === LOCK_NAME);
        if (taken && !holding && !dataRef.current) setValue({ phase: "locked", takeOver });
      })();
    }, 500);

    requestLock();

    return () => {
      stopped = true;
      window.clearTimeout(watch);
      releaseHold();
      channel?.close();
    };

    function buildReady(data: VaultData, saving: boolean, alert: string | null): ReadyApi {
      return {
        phase: "ready",
        data,
        saving,
        alert,
        clearAlert: () => {
          if (dataRef.current) setValue(buildReady(dataRef.current, false, null));
        },
        acceptRisk: () =>
          enqueue(async () => {
            const current = dataRef.current;
            if (!current) return;
            setValue(buildReady(current, true, null));
            await persist(acceptRisk(current, Date.now()));
          }),
        recordMessage: (input) => mutate((current) => recordMessage(current, input, Date.now())),
        revokeMessage: (id) => mutate((current) => revokeMessage(current, id, Date.now())),
        importExport: (raw, title) => mutate((current) => importExport(current, raw, title, Date.now())),
        applyNotification: (input) => mutate((current) => applyNotification(current, input, Date.now())),
        addViewOnceFile: (file, chatTitle, sender) =>
          enqueue(async () => {
            if (file.size > 25 * 1024 * 1024) {
              return { ok: false, code: "TOO_LARGE", detail: "Files over 25 MB are refused so the archive can still be written." };
            }
            if (!file.type.startsWith("image/") && !file.type.startsWith("video/") && file.type !== "text/plain") {
              return { ok: false, code: "TYPE", detail: "Keep an image, a video, or a plain text file." };
            }
            const current = dataRef.current;
            const key = keyRef.current;
            if (!current || !key) return { ok: false, code: "CLOSED", detail: "The archive is not open." };
            const id = crypto.randomUUID();
            const bytes = await file.arrayBuffer();
            try {
              await writeMedia(key, onceMediaKey(id), bytes);
            } catch {
              return { ok: false, code: "ARCHIVE_WRITE_FAILED", detail: "The file could not be sealed into the sandbox." };
            }
            setValue(buildReady(current, true, null));
            const next = addViewOnce(
              current,
              {
                id,
                chatTitle,
                sender,
                mime: file.type,
                fileName: file.name || "view-once",
                byteLength: bytes.byteLength,
                note: "Saved to the sandbox before any receipt decision.",
              },
              Date.now(),
            );
            const saved = await persist(next.data);
            if (!saved) {
              await removeMedia(onceMediaKey(id));
              return { ok: false, code: "ARCHIVE_WRITE_FAILED", detail: "Archive write failed. The file was removed again." };
            }
            return next.result;
          }),
        addPurgedViewOnce: (chatTitle, sender) =>
          mutate((current) => addPurgedViewOnce(current, { chatTitle, sender }, Date.now())),
        retryViewOnce: (id) => mutate((current) => retryViewOnce(current, id, Date.now())),
        openStatus: (id) => mutate((current) => openStatus(current, id, Date.now())),
        downloadStatus: (id) =>
          enqueue(async () => {
            const current = dataRef.current;
            const key = keyRef.current;
            if (!current || !key) return { ok: false, code: "CLOSED", detail: "The archive is not open." };
            const item = current.statuses.find((entry) => entry.id === id);
            if (!item) return { ok: false, code: "MISSING", detail: "That status is not stored here." };
            let blob: Blob;
            let name: string;
            if (item.mime) {
              const bytes = await readMedia(key, statusMediaKey(id));
              if (!bytes) return { ok: false, code: "MEDIA_GONE", detail: "The status file is not in the sandbox." };
              blob = new Blob([bytes], { type: item.mime });
              name = item.fileName || "status";
            } else {
              blob = new Blob([item.text], { type: "text/plain" });
              name = `${item.author.replace(/\s+/g, "-").toLowerCase()}-status.txt`;
            }
            const url = URL.createObjectURL(blob);
            const anchor = document.createElement("a");
            anchor.href = url;
            anchor.download = name;
            anchor.click();
            URL.revokeObjectURL(url);
            setValue(buildReady(current, true, null));
            const saved = await persist(markStatusDownloaded(current, id, Date.now()));
            if (!saved) return { ok: false, code: "ARCHIVE_WRITE_FAILED", detail: "The file downloaded, but the archive could not record that." };
            return { ok: true, code: "DOWNLOADED", detail: "Saved from the sandbox. No viewer receipt was sent." };
          }),
        addStatusText: (author, text) =>
          mutate((current) => addStatus(current, { id: crypto.randomUUID(), author, text, mime: null, fileName: null }, Date.now())),
        addStatusFile: (file, author, text) =>
          enqueue(async () => {
            if (!file.type.startsWith("image/") && !file.type.startsWith("video/")) {
              return { ok: false, code: "TYPE", detail: "Status media must be an image or a video." };
            }
            if (file.size > 25 * 1024 * 1024) {
              return { ok: false, code: "TOO_LARGE", detail: "Files over 25 MB are refused." };
            }
            const current = dataRef.current;
            const key = keyRef.current;
            if (!current || !key) return { ok: false, code: "CLOSED", detail: "The archive is not open." };
            const id = crypto.randomUUID();
            const bytes = await file.arrayBuffer();
            try {
              await writeMedia(key, statusMediaKey(id), bytes);
            } catch {
              return { ok: false, code: "ARCHIVE_WRITE_FAILED", detail: "The status file could not be sealed." };
            }
            setValue(buildReady(current, true, null));
            const next = addStatus(
              current,
              { id, author, text, mime: file.type, fileName: file.name || "status", },
              Date.now(),
            );
            const saved = await persist(next.data);
            if (!saved) {
              await removeMedia(statusMediaKey(id));
              return { ok: false, code: "ARCHIVE_WRITE_FAILED", detail: "Archive write failed. The status file was removed again." };
            }
            return next.result;
          }),
        setReceiptPolicy: (policy) =>
          enqueue(async () => {
            const current = dataRef.current;
            if (!current) return;
            setValue(buildReady(current, true, null));
            await persist(setReceiptPolicy(current, policy, Date.now()));
          }),
        setRateLimits: (perSecond, perMinute) => mutate((current) => setRateLimits(current, perSecond, perMinute, Date.now())),
        historyCheck: () => mutate((current) => historyCheck(current, Date.now())),
        openMedia: async (id, kind) => {
          const key = keyRef.current;
          if (!key) return null;
          const bytes = await readMedia(key, kind === "once" ? onceMediaKey(id) : statusMediaKey(id));
          if (!bytes) return null;
          const item =
            kind === "once"
              ? dataRef.current?.viewOnce.find((entry) => entry.id === id)
              : dataRef.current?.statuses.find((entry) => entry.id === id);
          const mime = item && "mime" in item && item.mime ? item.mime : "application/octet-stream";
          return URL.createObjectURL(new Blob([bytes], { type: mime }));
        },
        resetDevice: () =>
          enqueue(async () => {
            const key = keyRef.current;
            if (!key) return;
            await clearVaultRows();
            const blank = emptyVault();
            await writeVault(key, blank);
            publishReady(blank);
          }),
        restoreSamples: () =>
          enqueue(async () => {
            const current = dataRef.current;
            const key = keyRef.current;
            if (!current || !key) return { ok: false, code: "CLOSED", detail: "The archive is not open." };
            const seed = await createSeed();
            if (seed.plate) await writeMedia(key, onceMediaKey(SAMPLE_PLATE_ID), await seed.plate.arrayBuffer());
            else await writeMedia(key, onceMediaKey(SAMPLE_PLATE_ID), new TextEncoder().encode(plateFallbackText()).slice().buffer);
            const next = replaceContent(current, seed.data);
            setValue(buildReady(current, true, null));
            const saved = await persist(next);
            if (!saved) return { ok: false, code: "ARCHIVE_WRITE_FAILED", detail: "Samples could not be written." };
            return { ok: true, code: "RESTORED", detail: "Sample archive restored on this device." };
          }),
      };
    }
  }, []);

  const shown = useMemo(() => value, [value]);
  return <VaultContext.Provider value={shown}>{children}</VaultContext.Provider>;
}

export function useVault(): VaultContextValue {
  return useContext(VaultContext);
}
