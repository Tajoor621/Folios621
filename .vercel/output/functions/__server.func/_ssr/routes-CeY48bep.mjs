import { r as __toESM } from "../_runtime.mjs";
import { Wt as require_react, y as require_jsx_runtime } from "../_libs/@tanstack/react-router+[...].mjs";
import { t as format } from "../_libs/date-fns.mjs";
import { a as LockKeyhole, c as Archive, i as Radio, n as ShieldAlert, o as ImagePlus, r as Settings2, s as Eye } from "../_libs/lucide-react.mjs";
import { n as persist, r as create, t as createJSONStorage } from "../_libs/zustand.mjs";
// node_modules/.nitro/vite/services/ssr/assets/routes-CeY48bep.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
var MAX_PER_SECOND = 2;
var MAX_PER_MINUTE = 30;
var AUDIT_CAP = 48;
var MESSAGE_CAP = 80;
function clampRate(input) {
	return {
		perSecond: Math.min(MAX_PER_SECOND, Math.max(1, Math.round(Number(input.perSecond)) || 1)),
		perMinute: Math.min(MAX_PER_MINUTE, Math.max(1, Math.round(Number(input.perMinute)) || 1))
	};
}
function tryAcquire(stamps, now, rate) {
	const r = clampRate(rate);
	const windowed = stamps.filter((t) => now - t < 6e4);
	const recentSec = windowed.filter((t) => now - t < 1e3);
	if (recentSec.length >= r.perSecond) {
		const oldest = Math.min(...recentSec);
		return {
			ok: false,
			retryAfterMs: Math.max(0, 1e3 - (now - oldest)),
			stamps: windowed
		};
	}
	if (windowed.length >= r.perMinute) {
		const oldest = Math.min(...windowed);
		return {
			ok: false,
			retryAfterMs: Math.max(0, 6e4 - (now - oldest)),
			stamps: windowed
		};
	}
	return {
		ok: true,
		stamps: [...windowed, now]
	};
}
function rateRemaining(stamps, now, rate) {
	const r = clampRate(rate);
	const windowed = stamps.filter((t) => now - t < 6e4);
	const recentSec = windowed.filter((t) => now - t < 1e3);
	return {
		secondLeft: Math.max(0, r.perSecond - recentSec.length),
		minuteLeft: Math.max(0, r.perMinute - windowed.length),
		perSecond: r.perSecond,
		perMinute: r.perMinute
	};
}
var seq = 0;
function uid(prefix) {
	seq += 1;
	return `${prefix}-${seq.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
function audit(state, action, result, at) {
	return {
		...state,
		audit: [{
			id: uid("audit"),
			at,
			action,
			result
		}, ...state.audit].slice(0, AUDIT_CAP)
	};
}
function alertOnce(state, message) {
	if (state.alerts[0] === message) return state;
	return {
		...state,
		alerts: [message, ...state.alerts].slice(0, 4)
	};
}
function fail(state, error, retryAfterMs) {
	return retryAfterMs === void 0 ? {
		state,
		error
	} : {
		state,
		error,
		retryAfterMs
	};
}
function requireSession(state) {
	if (!state.riskAcceptedAt || !state.spareNumberAcknowledged) return "RISK_ACCEPTANCE_REQUIRED";
	if (state.phase !== "connected" || !state.lockHeld) return "DAEMON_OFFLINE";
	return null;
}
function acceptRisk(state, at, spareNumber) {
	if (!spareNumber) return fail(state, "SPARE_NUMBER_REQUIRED");
	return {
		state: audit({
			...state,
			riskAcceptedAt: at,
			spareNumberAcknowledged: true
		}, "risk notice", "accepted — unofficial client can ban an account", at),
		error: null
	};
}
function beginPairing(state, at) {
	if (!state.riskAcceptedAt || !state.spareNumberAcknowledged) return fail(state, "RISK_ACCEPTANCE_REQUIRED");
	if (state.lockHeld || state.phase === "connected") return fail(state, "SESSION_LOCKED");
	const pairingCode = `folio-${Math.random().toString(36).slice(2, 6)}-${Math.random().toString(36).slice(2, 6)}`;
	return {
		state: audit({
			...state,
			phase: "pairing",
			lockHeld: false
		}, "pairing", "code issued once — value redacted", at),
		error: null,
		pairingCode
	};
}
function confirmPairing(state, at, pairingCode) {
	if (!state.riskAcceptedAt || !state.spareNumberAcknowledged) return fail(state, "RISK_ACCEPTANCE_REQUIRED");
	if (state.phase !== "pairing") return fail(state, "DAEMON_OFFLINE");
	if (!pairingCode || pairingCode.length < 8) return fail(state, "EMPTY");
	const hint = pairingCode.slice(-4);
	let next = {
		...state,
		phase: "connected",
		lockHeld: true,
		tokenHint: hint
	};
	next = audit(next, "session", "lock acquired — token redacted", at);
	if (!next.archiveWritable) {
		next = alertOnce(audit(next, "archive probe", "failed", at), "Archive write failed. New messages are not being kept.");
		return fail(next, "ARCHIVE_WRITE_FAILED");
	}
	next = audit(next, "archive probe", "ok", at);
	return {
		state: next,
		error: null
	};
}
function endSession(state, at) {
	return {
		state: audit({
			...state,
			phase: "offline",
			lockHeld: false
		}, "session", "lock released", at),
		error: null
	};
}
function setTransport(state, transport) {
	return {
		state: {
			...state,
			transport
		},
		error: null
	};
}
function setPlatform(state, platform, at) {
	const note = platform === "ios" ? "notification bridge removed — UNSUPPORTED_ON_IOS" : "notification bridge available as a supplement";
	return {
		state: audit({
			...state,
			platform
		}, "platform", note, at),
		error: null
	};
}
function setReceiptPolicy(state, policy, at) {
	return {
		state: audit({
			...state,
			receiptPolicy: policy
		}, "receipt policy", policy, at),
		error: null
	};
}
function setRate(state, rate, at) {
	const clamped = clampRate(rate);
	return {
		state: audit({
			...state,
			rate: clamped
		}, "rate limit", `${clamped.perSecond}/s · ${clamped.perMinute}/min — cannot disable`, at),
		error: null
	};
}
function setSenderCanReupload(state, value) {
	return {
		state: {
			...state,
			senderCanReupload: value
		},
		error: null
	};
}
function setArchiveWritable(state, value, at) {
	let next = {
		...state,
		archiveWritable: value
	};
	if (!value) next = alertOnce(audit(next, "archive", "marked read-only", at), "Archive write failed. New messages are not being kept.");
	else next = audit({
		...next,
		alerts: next.alerts.filter((a) => !a.startsWith("Archive write"))
	}, "archive", "writable", at);
	return {
		state: next,
		error: null
	};
}
function dismissAlert(state, index) {
	return {
		state: {
			...state,
			alerts: state.alerts.filter((_, i) => i !== index)
		},
		error: null
	};
}
function ingestText(state, input, at) {
	const gate = requireSession(state);
	if (gate) return fail(state, gate);
	const text = input.text.trim();
	const chatLabel = input.chatLabel.trim();
	const senderLabel = input.senderLabel.trim();
	if (!text || !chatLabel || !senderLabel) return fail(state, "EMPTY");
	if (!state.archiveWritable) return fail(alertOnce(audit(state, "archive write", "failed", at), "Archive write failed. New messages are not being kept."), "ARCHIVE_WRITE_FAILED");
	const row = {
		id: uid("msg"),
		chatLabel,
		senderLabel,
		receivedAt: at,
		text,
		deleted: false,
		recoverySource: null
	};
	return {
		state: audit({
			...state,
			messages: [row, ...state.messages].slice(0, MESSAGE_CAP)
		}, "message archived", "written immediately", at),
		error: null
	};
}
function revokeMessage(state, id, at) {
	const gate = requireSession(state);
	if (gate) return fail(state, gate);
	if (!state.messages.find((m) => m.id === id)) return fail(audit(state, "revoke", "no archived body — nothing invented", at), "NOT_IN_ARCHIVE");
	const messages = state.messages.map((m) => m.id === id ? {
		...m,
		deleted: true,
		recoverySource: m.recoverySource === "notification-supplement" ? m.recoverySource : "protocol"
	} : m);
	return {
		state: audit({
			...state,
			messages
		}, "revoke", "marked deleted — body kept", at),
		error: null
	};
}
function notificationSupplement(state, id, at) {
	if (state.platform === "ios") return fail(state, "UNSUPPORTED_ON_IOS");
	const existing = state.messages.find((m) => m.id === id);
	if (!existing) return fail(audit(state, "notification supplement", "no archive row — body not invented", at), "NOT_IN_ARCHIVE");
	if (existing.deleted && existing.recoverySource === "protocol") return {
		state: audit(state, "notification supplement", "already marked by protocol", at),
		error: null
	};
	const messages = state.messages.map((m) => m.id === id ? {
		...m,
		deleted: true,
		recoverySource: "notification-supplement"
	} : m);
	return {
		state: audit({
			...state,
			messages
		}, "notification supplement", "marked deleted — body kept", at),
		error: null
	};
}
function captureViewOnce(state, input, at) {
	const gate = requireSession(state);
	if (gate) return fail(state, gate);
	if (!input.url || !input.chatLabel.trim() || !input.senderLabel.trim()) return fail(state, "EMPTY");
	if (!state.archiveWritable) return fail(alertOnce(audit(state, "view-once write", "failed", at), "Archive write failed. New messages are not being kept."), "ARCHIVE_WRITE_FAILED");
	const item = {
		id: uid("once"),
		chatLabel: input.chatLabel.trim(),
		senderLabel: input.senderLabel.trim(),
		arrivedAt: at,
		mime: input.mime || "image/svg+xml",
		retainedUrl: input.url,
		sandboxUrl: input.url,
		savedAt: at,
		receiptSent: false,
		receiptDecision: "withheld",
		purged: false
	};
	return {
		state: audit({
			...state,
			viewOnce: [item, ...state.viewOnce].slice(0, 24)
		}, "view-once", "saved to sandbox before any receipt", at),
		error: null
	};
}
function capturePurgedViewOnce(state, input, at) {
	const gate = requireSession(state);
	if (gate) return fail(state, gate);
	if (!input.url) return fail(state, "EMPTY");
	if (!state.archiveWritable) return fail(alertOnce(audit(state, "view-once write", "failed", at), "Archive write failed. New messages are not being kept."), "ARCHIVE_WRITE_FAILED");
	const item = {
		id: uid("once"),
		chatLabel: input.chatLabel.trim() || "Direct",
		senderLabel: input.senderLabel.trim() || "Unknown",
		arrivedAt: at,
		mime: input.mime || "image/svg+xml",
		retainedUrl: input.url,
		sandboxUrl: null,
		savedAt: null,
		receiptSent: false,
		receiptDecision: "withheld",
		purged: true
	};
	return {
		state: audit({
			...state,
			viewOnce: [item, ...state.viewOnce].slice(0, 24)
		}, "view-once", "CDN empty — receipt not sent", at),
		error: null
	};
}
function manualRetry(state, id, at, nowMs) {
	const gate = requireSession(state);
	if (gate) return fail(state, gate);
	const item = state.viewOnce.find((v) => v.id === id);
	if (!item) return fail(state, "NOT_IN_ARCHIVE");
	if (item.sandboxUrl) return fail(audit(state, "media retry", "skipped — already in sandbox", at), "ALREADY_SAVED");
	const limited = tryAcquire(state.outboundStamps, nowMs, state.rate);
	if (!limited.ok) return fail(audit({
		...state,
		outboundStamps: limited.stamps
	}, "media retry", "blocked by rate limit", at), "RATE_LIMITED", limited.retryAfterMs);
	const stamped = {
		...state,
		outboundStamps: limited.stamps
	};
	if (!state.senderCanReupload || !item.retainedUrl) return fail(audit(stamped, "media retry", "CDN 404 — sender did not re-upload", at), "MEDIA_GONE");
	const viewOnce = state.viewOnce.map((v) => v.id === id ? {
		...v,
		sandboxUrl: v.retainedUrl,
		savedAt: at,
		purged: false,
		receiptSent: false,
		receiptDecision: "withheld"
	} : v);
	return {
		state: audit({
			...stamped,
			viewOnce
		}, "media retry", "one re-upload saved — receipt withheld", at),
		error: null
	};
}
function releaseReceipt(state, id, at) {
	if (state.receiptPolicy === "never") return fail(state, "RECEIPT_FORBIDDEN");
	const item = state.viewOnce.find((v) => v.id === id);
	if (!item?.savedAt || !item.sandboxUrl) return fail(state, "RECEIPT_FORBIDDEN");
	const viewOnce = state.viewOnce.map((v) => v.id === id ? {
		...v,
		receiptDecision: "released-local",
		receiptSent: false
	} : v);
	return {
		state: audit({
			...state,
			viewOnce
		}, "receipt", "local flag only — server was not told", at),
		error: null
	};
}
function viewStatus(state, id, at) {
	const statuses = state.statuses.map((s) => s.id === id ? {
		...s,
		localViewedAt: s.localViewedAt ?? at,
		receiptSent: false
	} : s);
	if (!state.statuses.some((s) => s.id === id)) return fail(state, "NOT_IN_ARCHIVE");
	return {
		state: audit({
			...state,
			statuses
		}, "status view", "local only — receipt not sent", at),
		error: null
	};
}
function saveStatus(state, id, at) {
	if (!state.statuses.find((s) => s.id === id)) return fail(state, "NOT_IN_ARCHIVE");
	const statuses = state.statuses.map((s) => s.id === id ? {
		...s,
		sandboxUrl: s.mediaUrl,
		receiptSent: false
	} : s);
	return {
		state: audit({
			...state,
			statuses
		}, "status save", "sandbox copy — receipt not sent", at),
		error: null
	};
}
function historySync(state, at, nowMs) {
	const gate = requireSession(state);
	if (gate) return fail(state, gate);
	const limited = tryAcquire(state.outboundStamps, nowMs, state.rate);
	if (!limited.ok) return fail(audit({
		...state,
		outboundStamps: limited.stamps
	}, "history sync", "blocked by rate limit", at), "RATE_LIMITED", limited.retryAfterMs);
	return {
		state: audit({
			...state,
			outboundStamps: limited.stamps
		}, "history sync", "refused — no remote session, local archive unchanged", at),
		error: null
	};
}
function receiptsSent(state) {
	return state.viewOnce.filter((v) => v.receiptSent).length + state.statuses.filter((s) => s.receiptSent).length;
}
function swatch(title, ground, ink, accent) {
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000" viewBox="0 0 800 1000">
  <rect width="800" height="1000" fill="${ground}"/>
  <circle cx="640" cy="210" r="150" fill="${accent}"/>
  <rect x="72" y="760" width="280" height="14" fill="${ink}"/>
  <rect x="72" y="792" width="180" height="8" fill="${ink}" opacity="0.45"/>
  <text x="72" y="700" fill="${ink}" font-family="Georgia, serif" font-size="54">${title}</text>
</svg>`;
	return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
var tide = swatch("Tide", "#d7ebe4", "#14332f", "#1a5f5a");
var clay = swatch("Kiln", "#f0ddd4", "#3d241c", "#8f3d32");
var brass = swatch("Brass", "#f3ead4", "#3a2e16", "#8a6a32");
var night = swatch("Night", "#d9d4cc", "#1c1915", "#6f675c");
var savedOnce = {
	id: "once-tide",
	chatLabel: "Maya R.",
	senderLabel: "Maya R.",
	arrivedAt: "2026-12-22T08:05:00.000Z",
	mime: "image/svg+xml",
	retainedUrl: tide,
	sandboxUrl: tide,
	savedAt: "2026-12-22T08:05:01.000Z",
	receiptSent: false,
	receiptDecision: "withheld",
	purged: false
};
var purgedOnce = {
	id: "once-kiln",
	chatLabel: "Studio",
	senderLabel: "Lina Q.",
	arrivedAt: "2026-12-22T11:40:00.000Z",
	mime: "image/svg+xml",
	retainedUrl: clay,
	sandboxUrl: null,
	savedAt: null,
	receiptSent: false,
	receiptDecision: "withheld",
	purged: true
};
function status(id, author, postedAt, caption, mediaUrl) {
	return {
		id,
		authorLabel: author,
		postedAt,
		caption,
		mediaUrl,
		sandboxUrl: null,
		localViewedAt: null,
		receiptSent: false
	};
}
function initialLedger() {
	return {
		riskAcceptedAt: null,
		spareNumberAcknowledged: false,
		platform: "android",
		transport: "unix-socket",
		phase: "offline",
		lockHeld: false,
		tokenHint: null,
		receiptPolicy: "never",
		rate: {
			perSecond: 2,
			perMinute: 30
		},
		outboundStamps: [],
		messages: [
			{
				id: "msg-gate",
				chatLabel: "Weekend",
				senderLabel: "Maya R.",
				receivedAt: "2026-12-22T07:12:00.000Z",
				text: "Gate B. Don't put this in the group chat.",
				deleted: true,
				recoverySource: "protocol"
			},
			{
				id: "msg-slides",
				chatLabel: "Faculty",
				senderLabel: "Dr. Idris",
				receivedAt: "2026-12-22T09:26:00.000Z",
				text: "Ignore the earlier draft. The slides in the folder are the ones to teach from.",
				deleted: false,
				recoverySource: null
			},
			{
				id: "msg-eight",
				chatLabel: "Lina Q.",
				senderLabel: "Lina Q.",
				receivedAt: "2026-12-22T13:02:00.000Z",
				text: "Running late — I'll be there at 8. Save me a seat by the window.",
				deleted: false,
				recoverySource: null
			}
		],
		viewOnce: [purgedOnce, savedOnce],
		statuses: [
			status("status-brass", "Omar S.", "2026-12-22T06:30:00.000Z", "Studio light, before anyone else arrives.", brass),
			status("status-night", "Hana V.", "2026-12-22T12:15:00.000Z", "The long way home.", night),
			status("status-tide", "Maya R.", "2026-12-22T15:48:00.000Z", "Water is up. Shoes stayed dry.", tide)
		],
		audit: [{
			id: "audit-seed",
			at: "2026-12-22T07:12:02.000Z",
			action: "revoke",
			result: "marked deleted — body kept"
		}],
		alerts: [],
		archiveWritable: true,
		senderCanReupload: true
	};
}
var SWATCHES = [
	{
		id: "tide",
		label: "Tide study",
		url: tide
	},
	{
		id: "clay",
		label: "Kiln study",
		url: clay
	},
	{
		id: "brass",
		label: "Brass study",
		url: brass
	},
	{
		id: "night",
		label: "Night study",
		url: night
	}
];
var DATA_KEYS = [
	"riskAcceptedAt",
	"spareNumberAcknowledged",
	"platform",
	"transport",
	"phase",
	"lockHeld",
	"tokenHint",
	"receiptPolicy",
	"rate",
	"outboundStamps",
	"messages",
	"viewOnce",
	"statuses",
	"audit",
	"alerts",
	"archiveWritable",
	"senderCanReupload"
];
function pickData(state) {
	const out = {};
	for (const key of DATA_KEYS) out[key] = state[key];
	return out;
}
function nowIso() {
	return (/* @__PURE__ */ new Date()).toISOString();
}
var useFolio = create()(persist((set, get) => {
	const commit = (next, pairingCode) => {
		set((current) => ({
			...current,
			...next.state,
			pairingCode: pairingCode === void 0 ? current.pairingCode : pairingCode
		}));
		return next;
	};
	return {
		...initialLedger(),
		pairingCode: null,
		acceptRisk: (spare) => commit(acceptRisk(get(), nowIso(), spare), null).error,
		beginPairing: () => {
			const next = beginPairing(get(), nowIso());
			return commit(next, next.pairingCode ?? null).error;
		},
		confirmPairing: () => {
			const code = get().pairingCode ?? "";
			return commit(confirmPairing(get(), nowIso(), code), null).error;
		},
		endSession: () => {
			commit(endSession(get(), nowIso()), null);
		},
		setTransport: (transport) => {
			commit(setTransport(get(), transport));
		},
		setPlatform: (platform) => {
			commit(setPlatform(get(), platform, nowIso()));
		},
		setReceiptPolicy: (policy) => {
			commit(setReceiptPolicy(get(), policy, nowIso()));
		},
		setRate: (rate) => {
			commit(setRate(get(), rate, nowIso()));
		},
		setSenderCanReupload: (value) => {
			commit(setSenderCanReupload(get(), value));
		},
		setArchiveWritable: (value) => {
			commit(setArchiveWritable(get(), value, nowIso()));
		},
		dismissAlert: (index) => {
			commit(dismissAlert(get(), index));
		},
		ingestText: (input) => commit(ingestText(get(), input, nowIso())).error,
		revokeMessage: (id) => commit(revokeMessage(get(), id, nowIso())).error,
		notificationSupplement: (id) => commit(notificationSupplement(get(), id, nowIso())).error,
		captureViewOnce: (input) => commit(captureViewOnce(get(), input, nowIso())).error,
		capturePurgedViewOnce: (input) => commit(capturePurgedViewOnce(get(), input, nowIso())).error,
		manualRetry: (id) => {
			const next = commit(manualRetry(get(), id, nowIso(), Date.now()));
			return {
				error: next.error,
				retryAfterMs: next.retryAfterMs
			};
		},
		releaseReceipt: (id) => commit(releaseReceipt(get(), id, nowIso())).error,
		viewStatus: (id) => commit(viewStatus(get(), id, nowIso())).error,
		saveStatus: (id) => commit(saveStatus(get(), id, nowIso())).error,
		historySync: () => {
			const next = commit(historySync(get(), nowIso(), Date.now()));
			return {
				error: next.error,
				retryAfterMs: next.retryAfterMs
			};
		},
		resetLedger: () => {
			set((current) => ({
				...current,
				...initialLedger(),
				pairingCode: null
			}));
		}
	};
}, {
	name: "folio-ledger-v1",
	skipHydration: true,
	storage: createJSONStorage(() => localStorage),
	partialize: (state) => pickData(state)
}));
var ERROR_TEXT = {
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
	EMPTY: "Add the missing text first."
};
function say(error, ok) {
	return error ? ERROR_TEXT[error] : ok;
}
function when(iso) {
	const date = new Date(iso);
	if (Number.isNaN(date.getTime())) return iso;
	return format(date, "d MMM, HH:mm");
}
function useNow() {
	const [now, setNow] = (0, import_react.useState)(() => Date.now());
	(0, import_react.useEffect)(() => {
		const id = window.setInterval(() => setNow(Date.now()), 1e3);
		return () => window.clearInterval(id);
	}, []);
	return now;
}
var primary = "inline-flex min-h-11 items-center justify-center rounded-full bg-teal px-4 text-sm font-medium text-foam disabled:opacity-40";
var quiet = "inline-flex min-h-11 items-center justify-center rounded-full border border-line bg-surface px-4 text-sm font-medium text-ink disabled:opacity-40";
var field = "w-full min-h-11 rounded-2xl border border-line bg-surface px-3 text-base text-ink outline-none focus:border-teal";
function FolioApp() {
	const [ready, setReady] = (0, import_react.useState)(false);
	(0, import_react.useEffect)(() => {
		useFolio.persist.rehydrate().finally(() => setReady(true));
	}, []);
	if (!ready) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("main", {
		className: "min-h-screen bg-paper text-ink",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "mx-auto max-w-md px-5 pt-16",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "font-display text-5xl text-ink",
				children: "Folio"
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "mt-2 text-muted",
				children: "Opening the ledger…"
			})]
		})
	});
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Desk, {});
}
function Desk() {
	if (!useFolio((s) => s.riskAcceptedAt)) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RiskGate, {});
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Shell, {});
}
function RiskGate() {
	const acceptRisk = useFolio((s) => s.acceptRisk);
	const [spare, setSpare] = (0, import_react.useState)(false);
	const [note, setNote] = (0, import_react.useState)(null);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("main", {
		className: "min-h-screen bg-desk text-ink",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", {
			className: "mx-auto flex min-h-screen max-w-md flex-col bg-paper px-5 py-10",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "text-xs font-medium tracking-widest text-brass uppercase",
					children: "Private ledger"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
					className: "mt-3 font-display text-5xl leading-none text-ink",
					children: "Read this first."
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "mt-4 text-base leading-relaxed text-muted",
					children: "Folio keeps a ledger in this browser. It does not sign into WhatsApp, and it cannot read live chats, statuses, or view-once messages from WhatsApp’s servers."
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("ol", {
					className: "mt-6 space-y-4",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Point, {
							n: "1",
							title: "Unofficial clients are detected",
							children: "A real companion-device client breaks WhatsApp’s terms. Meta looks for those connections."
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Point, {
							n: "2",
							title: "The account can be banned",
							children: "Restriction or a ban is a normal outcome, not a rare one. A spare number is the only sensible account to put on an unofficial client."
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Point, {
							n: "3",
							title: "This desk stays local",
							children: "Nothing here is uploaded. Read receipts are not sent. iOS cannot listen to other apps’ notifications, and this build does not pretend it can."
						})
					]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
					className: "mt-8 flex items-start gap-3 rounded-2xl border border-line bg-surface p-4",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
						type: "checkbox",
						className: "mt-1 size-5 accent-teal",
						checked: spare,
						onChange: (event) => setSpare(event.target.checked)
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "text-sm leading-relaxed",
						children: "I understand an unofficial WhatsApp client can get an account banned, and I would use a spare number for any real session."
					})]
				}),
				note ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "mt-3 text-sm text-clay",
					role: "alert",
					children: note
				}) : null,
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					className: `${primary} mt-5 w-full`,
					onClick: () => {
						const error = acceptRisk(spare);
						setNote(say(error, ""));
					},
					children: "Open the ledger"
				})
			]
		})
	});
}
function Point({ n, title, children }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
		className: "flex gap-3",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
			className: "font-display text-2xl leading-none text-teal",
			children: n
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
			className: "block font-medium text-ink",
			children: title
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
			className: "mt-1 block text-sm leading-relaxed text-muted",
			children
		})] })]
	});
}
function Shell() {
	const [tab, setTab] = (0, import_react.useState)("ledger");
	const phase = useFolio((s) => s.phase);
	const alerts = useFolio((s) => s.alerts);
	const dismissAlert = useFolio((s) => s.dismissAlert);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "min-h-screen bg-desk text-ink",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "mx-auto flex min-h-screen max-w-md flex-col bg-paper",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("header", {
					className: "sticky top-0 z-20 border-b border-line bg-paper px-4 py-3",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center justify-between gap-3",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "font-display text-3xl leading-none",
							children: "Folio"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "mt-1 text-xs text-muted",
							children: "On this device only. Not linked to WhatsApp."
						})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: phase === "connected" ? "rounded-full bg-teal-soft px-3 py-2 text-xs font-medium text-teal" : "rounded-full bg-clay-soft px-3 py-2 text-xs font-medium text-clay",
							children: phase === "connected" ? "Session on" : phase === "pairing" ? "Pairing" : "Offline"
						})]
					})
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("main", {
					className: "flex-1 px-4 pt-4 pb-28",
					children: [
						alerts.map((alert, index) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							className: "mb-3 w-full rounded-2xl bg-clay-soft px-4 py-3 text-left text-sm text-clay",
							onClick: () => dismissAlert(index),
							children: [alert, /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "mt-1 block text-xs",
								children: "Tap to dismiss"
							})]
						}, alert)),
						tab === "ledger" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LedgerPanel, {}) : null,
						tab === "once" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(OncePanel, {}) : null,
						tab === "status" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(StatusPanel, {}) : null,
						tab === "desk" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(DeskPanel, {}) : null
					]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("nav", {
					className: "fixed bottom-0 left-1/2 z-30 w-full max-w-md -translate-x-1/2 border-t border-line bg-surface",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-4",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(NavButton, {
								active: tab === "ledger",
								onClick: () => setTab("ledger"),
								label: "Ledger",
								icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Archive, { className: "size-5" })
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(NavButton, {
								active: tab === "once",
								onClick: () => setTab("once"),
								label: "Once",
								icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ImagePlus, { className: "size-5" })
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(NavButton, {
								active: tab === "status",
								onClick: () => setTab("status"),
								label: "Status",
								icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Eye, { className: "size-5" })
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(NavButton, {
								active: tab === "desk",
								onClick: () => setTab("desk"),
								label: "Desk",
								icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Settings2, { className: "size-5" })
							})
						]
					})
				})
			]
		})
	});
}
function NavButton({ active, onClick, label, icon }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
		type: "button",
		onClick,
		"aria-current": active ? "page" : void 0,
		className: active ? "flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-medium text-teal" : "flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-medium text-muted",
		children: [icon, label]
	});
}
function LedgerPanel() {
	const messages = useFolio((s) => s.messages);
	const platform = useFolio((s) => s.platform);
	const phase = useFolio((s) => s.phase);
	const ingestText = useFolio((s) => s.ingestText);
	const revokeMessage = useFolio((s) => s.revokeMessage);
	const notificationSupplement = useFolio((s) => s.notificationSupplement);
	const [chat, setChat] = (0, import_react.useState)("Weekend");
	const [sender, setSender] = (0, import_react.useState)("Maya R.");
	const [text, setText] = (0, import_react.useState)("");
	const [filter, setFilter] = (0, import_react.useState)("all");
	const [note, setNote] = (0, import_react.useState)(null);
	const visible = messages.filter((m) => filter === "recovered" ? m.deleted : true);
	const recovered = messages.filter((m) => m.deleted).length;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { children: [
		/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "flex items-end justify-between gap-3",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
				className: "font-display text-3xl",
				children: "Ledger"
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
				className: "pb-1 text-sm text-muted tabular-nums",
				children: [
					messages.length,
					" kept · ",
					recovered,
					" recovered"
				]
			})]
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "mt-2 text-sm leading-relaxed text-muted",
			children: "A message is stored the moment it arrives. A later revoke hides nothing that was already written. If the session is offline when it first arrives, it is gone."
		}),
		platform === "ios" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
			className: "mt-3 rounded-2xl bg-desk px-4 py-3 text-sm text-ink",
			children: [
				"Notification listening is ",
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "font-medium",
					children: "unsupported on iOS"
				}),
				". Recovery uses the ledger only."
			]
		}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "mt-3 text-sm text-muted",
			children: "Android can mark a stored row from a deletion notification. It cannot invent text that was never archived."
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
			className: "mt-4 space-y-2 rounded-2xl border border-line bg-surface p-3",
			onSubmit: (event) => {
				event.preventDefault();
				const error = ingestText({
					chatLabel: chat,
					senderLabel: sender,
					text
				});
				setNote(say(error, "Archived immediately."));
				if (!error) setText("");
			},
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "grid grid-cols-2 gap-2",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
						className: field,
						value: chat,
						onChange: (e) => setChat(e.target.value),
						"aria-label": "Chat"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
						className: field,
						value: sender,
						onChange: (e) => setSender(e.target.value),
						"aria-label": "Sender"
					})]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("textarea", {
					className: `${field} min-h-24 py-3`,
					value: text,
					onChange: (e) => setText(e.target.value),
					placeholder: "Message that just arrived",
					"aria-label": "Message"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					className: `${primary} w-full`,
					type: "submit",
					disabled: phase !== "connected",
					children: "Archive arrival"
				}),
				phase !== "connected" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "text-sm text-clay",
					children: "Start the session on Desk before new messages can be kept."
				}) : null
			]
		}),
		note ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "mt-3 text-sm text-ink",
			children: note
		}) : null,
		/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "mt-4 flex gap-2",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Filter, {
				on: filter === "all",
				label: "All",
				onClick: () => setFilter("all")
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Filter, {
				on: filter === "recovered",
				label: "Recovered",
				onClick: () => setFilter("recovered")
			})]
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("ul", {
			className: "mt-4 space-y-3",
			children: [visible.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("li", {
				className: "rounded-2xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted",
				children: "Nothing in this view yet."
			}) : null, visible.map((message) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
				className: "rounded-2xl border border-line bg-surface p-4",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-baseline justify-between gap-3",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "font-medium",
							children: message.senderLabel
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-xs text-muted tabular-nums",
							children: when(message.receivedAt)
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "text-xs text-muted",
						children: message.chatLabel
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "mt-2 text-base leading-relaxed break-words",
						children: message.text
					}),
					message.deleted ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
						className: "mt-3 text-xs font-medium tracking-wide text-clay uppercase",
						children: ["Deleted, still here", message.recoverySource === "notification-supplement" ? " · notification" : " · protocol"]
					}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "mt-3 flex flex-wrap gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							className: quiet,
							onClick: () => setNote(say(revokeMessage(message.id), "Marked deleted. The text stayed.")),
							children: "Sender revokes"
						}), platform === "android" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							className: quiet,
							onClick: () => setNote(say(notificationSupplement(message.id), "Notification matched this row. The text stayed.")),
							children: "Notification deleted"
						}) : null]
					})
				]
			}, message.id))]
		})
	] });
}
function Filter({ on, label, onClick }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
		type: "button",
		onClick,
		className: on ? primary : quiet,
		"aria-pressed": on,
		children: label
	});
}
function OncePanel() {
	const items = useFolio((s) => s.viewOnce);
	const phase = useFolio((s) => s.phase);
	const policy = useFolio((s) => s.receiptPolicy);
	const captureViewOnce = useFolio((s) => s.captureViewOnce);
	const capturePurgedViewOnce = useFolio((s) => s.capturePurgedViewOnce);
	const manualRetry = useFolio((s) => s.manualRetry);
	const releaseReceipt = useFolio((s) => s.releaseReceipt);
	const [sender, setSender] = (0, import_react.useState)("Lina Q.");
	const [note, setNote] = (0, import_react.useState)(null);
	const [swatch, setSwatch] = (0, import_react.useState)(0);
	const study = SWATCHES[swatch % SWATCHES.length];
	function arrive(purged) {
		const input = {
			chatLabel: sender.trim() || "Direct",
			senderLabel: sender.trim() || "Someone",
			mime: "image/svg+xml",
			url: study.url
		};
		const error = purged ? capturePurgedViewOnce(input) : captureViewOnce(input);
		setSwatch((n) => n + 1);
		setNote(say(error, purged ? "CDN was empty. No receipt was sent." : "Saved in the sandbox before any receipt."));
	}
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { children: [
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
			className: "font-display text-3xl",
			children: "View once"
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "mt-2 text-sm leading-relaxed text-muted",
			children: "A sealed photo is written into the sandbox as soon as it arrives. The default is to send no read receipt. A retry is one tap, and the rate limit can refuse it."
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "mt-4 space-y-2 rounded-2xl border border-line bg-surface p-3",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
					className: field,
					value: sender,
					"aria-label": "From",
					onChange: (e) => setSender(e.target.value)
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex flex-wrap gap-2",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							className: primary,
							disabled: phase !== "connected",
							onClick: () => arrive(false),
							children: ["Receive ", study.label]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							className: quiet,
							disabled: phase !== "connected",
							onClick: () => arrive(true),
							children: "Receive purged"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
							className: `${quiet} cursor-pointer`,
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "file",
								accept: "image/*",
								className: "sr-only",
								onChange: (event) => {
									const file = event.target.files?.[0];
									event.target.value = "";
									if (!file) return;
									shrinkImage(file).then((url) => {
										const error = captureViewOnce({
											chatLabel: sender.trim() || "Direct",
											senderLabel: sender.trim() || "Someone",
											mime: "image/jpeg",
											url
										});
										setNote(say(error, "Photo saved in the sandbox. Receipt withheld."));
									}).catch(() => setNote("That file could not be read as an image."));
								}
							}), "Upload a photo"]
						})
					]
				}),
				phase !== "connected" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "text-sm text-clay",
					children: "New view-once items wait for a session."
				}) : null
			]
		}),
		note ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "mt-3 text-sm",
			children: note
		}) : null,
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
			className: "mt-4 space-y-3",
			children: items.map((item) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
				className: "overflow-hidden rounded-2xl border border-line bg-surface",
				children: [item.sandboxUrl ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
					src: item.sandboxUrl,
					alt: "",
					className: "aspect-square w-full object-cover"
				}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex aspect-square flex-col items-center justify-center gap-2 bg-desk px-6 text-center",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldAlert, { className: "size-6 text-clay" }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-sm text-ink",
							children: "The file was already gone."
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-xs text-muted",
							children: "No receipt was sent."
						})
					]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "space-y-3 p-4",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-baseline justify-between gap-3",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "font-medium",
								children: item.senderLabel
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-xs text-muted tabular-nums",
								children: when(item.arrivedAt)
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-sm text-muted",
							children: item.sandboxUrl ? item.receiptDecision === "released-local" ? "Local receipt flag only. No server was told." : "Receipt withheld." : "Nothing saved yet."
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex flex-wrap gap-2",
							children: [!item.sandboxUrl ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								className: primary,
								onClick: () => {
									const result = manualRetry(item.id);
									const wait = result.error === "RATE_LIMITED" && result.retryAfterMs ? ` Try again in ${Math.ceil(result.retryAfterMs / 1e3)}s.` : "";
									setNote(`${say(result.error, "Re-upload saved. Receipt still withheld.")}${wait}`);
								},
								children: "Ask for one re-upload"
							}) : null, policy === "after-download" && item.sandboxUrl && item.receiptDecision === "withheld" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								className: quiet,
								onClick: () => setNote(say(releaseReceipt(item.id), "Flagged locally. Nothing was sent.")),
								children: "Release local flag"
							}) : null]
						})
					]
				})]
			}, item.id))
		})
	] });
}
function StatusPanel() {
	const statuses = useFolio((s) => s.statuses);
	const viewStatus = useFolio((s) => s.viewStatus);
	const saveStatus = useFolio((s) => s.saveStatus);
	const sent = useFolio(receiptsSent);
	const [open, setOpen] = (0, import_react.useState)(null);
	const [note, setNote] = (0, import_react.useState)(null);
	const current = open ? statuses.find((s) => s.id === open.id) ?? open : null;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { children: [
		/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "flex items-end justify-between gap-3",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
				className: "font-display text-3xl",
				children: "Status"
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
				className: "pb-1 text-sm text-muted tabular-nums",
				children: ["Receipts sent ", sent]
			})]
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "mt-2 text-sm leading-relaxed text-muted",
			children: "Opening a status marks it seen only on this device. Folio never sends a seen record."
		}),
		note ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "mt-3 text-sm",
			children: note
		}) : null,
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
			className: "mt-4 space-y-3",
			children: statuses.map((status) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("li", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
				type: "button",
				className: "flex w-full items-center gap-3 rounded-2xl border border-line bg-surface p-3 text-left",
				onClick: () => {
					const error = viewStatus(status.id);
					setNote(say(error, "Opened locally. No seen record was sent."));
					if (!error) setOpen(status);
				},
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "size-14 shrink-0 overflow-hidden rounded-full border border-line",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
						src: status.mediaUrl,
						alt: "",
						className: "size-full object-cover"
					})
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
					className: "min-w-0",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "block font-medium",
						children: status.authorLabel
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "mt-1 block text-sm text-muted",
						children: [status.localViewedAt ? `Seen here ${when(status.localViewedAt)}` : "Not opened here", " · receipt not sent"]
					})]
				})]
			}) }, status.id))
		}),
		current ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "fixed inset-0 z-40 flex flex-col bg-ink text-paper",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center justify-between px-4 py-3",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "font-medium",
						children: current.authorLabel
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
						className: "text-xs text-desk",
						children: [when(current.postedAt), " · receipt not sent"]
					})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						className: "min-h-11 rounded-full bg-paper px-4 text-sm font-medium text-ink",
						onClick: () => setOpen(null),
						children: "Close"
					})]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
					src: current.mediaUrl,
					alt: "",
					className: "min-h-0 w-full flex-1 object-contain"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "space-y-3 px-4 py-4",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "text-base leading-relaxed",
						children: current.caption
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						className: "inline-flex min-h-11 w-full items-center justify-center rounded-full bg-paper text-sm font-medium text-ink",
						onClick: () => setNote(say(saveStatus(current.id), "Saved in the sandbox. Still no receipt.")),
						children: current.sandboxUrl ? "Saved in the sandbox" : "Save a sandbox copy"
					})]
				})
			]
		}) : null
	] });
}
function DeskPanel() {
	const now = useNow();
	const store = useFolio();
	const left = rateRemaining(store.outboundStamps, now, store.rate);
	const [note, setNote] = (0, import_react.useState)(null);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
		className: "space-y-4",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
				className: "font-display text-3xl",
				children: "Desk"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "text-sm leading-relaxed text-muted",
				children: "Transport, the session lock, and the rate limit live here. Outbound actions cannot skip the limiter."
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Card, {
				title: "Session",
				icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LockKeyhole, { className: "size-4" }),
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
						className: "text-sm text-muted",
						children: [
							store.transport === "unix-socket" ? "Local socket" : "Tunnel label only",
							" · lock",
							" ",
							store.lockHeld ? "held" : "free",
							store.tokenHint ? ` · token ····${store.tokenHint}` : ""
						]
					}),
					store.phase === "offline" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						className: `${primary} mt-3 w-full`,
						onClick: () => setNote(say(store.beginPairing(), "Pairing code issued. It is not a WhatsApp code.")),
						children: "Start local session"
					}) : null,
					store.phase === "pairing" && store.pairingCode ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "mt-3 rounded-2xl bg-desk p-4",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-xs tracking-widest text-muted uppercase",
								children: "Shown once"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "mt-1 font-display text-3xl break-all",
								children: store.pairingCode
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "mt-2 text-sm text-muted",
								children: "Locks this browser only. Not a WhatsApp pairing code."
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								className: `${primary} mt-3 w-full`,
								onClick: () => setNote(say(store.confirmPairing(), "Session locked. Archive probe passed.")),
								children: "Confirm and lock"
							})
						]
					}) : null,
					store.phase === "connected" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						className: `${quiet} mt-3 w-full`,
						onClick: () => {
							store.endSession();
							setNote("Session closed. A revoke that arrives now will not be applied.");
						},
						children: "Close session"
					}) : null,
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "mt-3 grid grid-cols-2 gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Toggle, {
							on: store.transport === "unix-socket",
							label: "Socket",
							onClick: () => store.setTransport("unix-socket")
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Toggle, {
							on: store.transport === "tunnel",
							label: "Tunnel",
							onClick: () => store.setTransport("tunnel")
						})]
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Card, {
				title: "Phone",
				icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Radio, { className: "size-4" }),
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "grid grid-cols-2 gap-2",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Toggle, {
						on: store.platform === "android",
						label: "Android",
						onClick: () => store.setPlatform("android")
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Toggle, {
						on: store.platform === "ios",
						label: "iOS",
						onClick: () => store.setPlatform("ios")
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "mt-3 text-sm text-muted",
					children: store.platform === "ios" ? "UNSUPPORTED_ON_IOS — the notification bridge is not in this build." : "Notification listening is a supplement. The ledger is still the source of truth."
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Card, {
				title: "Receipts",
				icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Eye, { className: "size-4" }),
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "grid grid-cols-2 gap-2",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Toggle, {
						on: store.receiptPolicy === "never",
						label: "Never send",
						onClick: () => store.setReceiptPolicy("never")
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Toggle, {
						on: store.receiptPolicy === "after-download",
						label: "After save",
						onClick: () => store.setReceiptPolicy("after-download")
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
					className: "mt-3 text-sm text-muted",
					children: [
						"Default is never. After save only sets a local flag, and only once the file is already in the sandbox. Receipts sent: ",
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "tabular-nums",
							children: receiptsSent(store)
						}),
						"."
					]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Card, {
				title: "Rate limit",
				icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldAlert, { className: "size-4" }),
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
						className: "text-sm text-muted tabular-nums",
						children: [
							left.secondLeft,
							" left this second · ",
							left.minuteLeft,
							" left this minute. Cap ",
							left.perSecond,
							"/s and ",
							left.perMinute,
							"/min."
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
						className: "mt-3 block text-sm",
						children: ["Per second", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							className: "mt-2 w-full accent-teal",
							type: "range",
							min: 1,
							max: 2,
							step: 1,
							value: store.rate.perSecond,
							onChange: (event) => store.setRate({
								...store.rate,
								perSecond: Number(event.target.value)
							})
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
						className: "mt-3 block text-sm",
						children: ["Per minute", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							className: "mt-2 w-full accent-teal",
							type: "range",
							min: 1,
							max: 30,
							step: 1,
							value: store.rate.perMinute,
							onChange: (event) => store.setRate({
								...store.rate,
								perMinute: Number(event.target.value)
							})
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "mt-2 text-xs text-muted",
						children: "There is no off switch. The ceiling cannot be raised."
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						className: `${quiet} mt-3 w-full`,
						onClick: () => {
							const result = store.historySync();
							const wait = result.error === "RATE_LIMITED" && result.retryAfterMs ? ` Wait ${Math.ceil(result.retryAfterMs / 1e3)}s.` : "";
							setNote(`${say(result.error, "Remote history was refused. The local ledger did not change.")}${wait}`);
						},
						children: "Guarded history sync"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
						className: "mt-3 flex items-center justify-between gap-3 text-sm",
						children: ["Sender can re-upload", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							type: "checkbox",
							className: "size-5 accent-teal",
							checked: store.senderCanReupload,
							onChange: (event) => store.setSenderCanReupload(event.target.checked)
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
						className: "mt-3 flex items-center justify-between gap-3 text-sm",
						children: ["Archive writable", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							type: "checkbox",
							className: "size-5 accent-teal",
							checked: store.archiveWritable,
							onChange: (event) => store.setArchiveWritable(event.target.checked)
						})]
					})
				]
			}),
			note ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "text-sm",
				children: note
			}) : null,
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Card, {
				title: "Audit",
				icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Archive, { className: "size-4" }),
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
					className: "max-h-80 space-y-3 overflow-y-auto",
					children: store.audit.map((entry) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
						className: "border-b border-line pb-3 last:border-0",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-sm font-medium",
								children: entry.action
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-sm text-muted",
								children: entry.result
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-xs text-muted tabular-nums",
								children: when(entry.at)
							})
						]
					}, entry.id))
				})
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
				type: "button",
				className: `${quiet} w-full`,
				onClick: () => {
					store.resetLedger();
				},
				children: "Reset this browser’s ledger"
			})
		]
	});
}
function Card({ title, icon, children }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
		className: "rounded-2xl border border-line bg-surface p-4",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h3", {
			className: "flex items-center gap-2 font-display text-2xl",
			children: [icon, title]
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "mt-3",
			children
		})]
	});
}
function Toggle({ on, label, onClick }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
		type: "button",
		"aria-pressed": on,
		onClick,
		className: on ? primary : quiet,
		children: label
	});
}
function shrinkImage(file) {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onerror = () => reject(/* @__PURE__ */ new Error("read"));
		reader.onload = () => {
			const img = new Image();
			img.onload = () => {
				const scale = Math.min(1, 720 / Math.max(img.width, img.height));
				const canvas = document.createElement("canvas");
				canvas.width = Math.max(1, Math.round(img.width * scale));
				canvas.height = Math.max(1, Math.round(img.height * scale));
				const ctx = canvas.getContext("2d");
				if (!ctx) {
					reject(/* @__PURE__ */ new Error("canvas"));
					return;
				}
				ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
				resolve(canvas.toDataURL("image/jpeg", .82));
			};
			img.onerror = () => reject(/* @__PURE__ */ new Error("image"));
			img.src = String(reader.result);
		};
		reader.readAsDataURL(file);
	});
}
function Home() {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(FolioApp, {});
}
export { Home as component };
