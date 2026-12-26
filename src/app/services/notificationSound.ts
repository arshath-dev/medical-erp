/**
 * Notification chimes, synthesised with the Web Audio API.
 *
 * Nothing is loaded from disk: the tones are generated from oscillators, so
 * there is no audio asset to ship, cache-bust or 404, and each severity can
 * have its own motif rather than everything sharing one beep.
 *
 * Browsers block audio until the user has interacted with the page, so an
 * AudioContext created on load starts "suspended" and stays silent. This
 * module arms one-time gesture listeners on import and resumes the context
 * at the first click, tap or keypress; until then play() reports that it
 * could not sound, and the caller can fall back to a visual cue.
 */
import type { NotificationSeverity } from "../domain/notification";

interface Note {
    /** Hz. */
    freq: number;
    /** Seconds after the chime starts. */
    at: number;
    /** Seconds the note rings for. */
    dur: number;
    /** Relative loudness, 0-1. */
    gain?: number;
}

/**
 * Motifs, chosen so the four are told apart without looking at the screen:
 * rising for good news, falling for a warning, and a repeated pulse for
 * something that needs attention now.
 */
const MOTIFS: Record<NotificationSeverity, Note[]> = {
    // A single soft bell.
    info: [{ freq: 784.0, at: 0, dur: 0.55 }],

    // Rising perfect fourth — "done".
    success: [
        { freq: 783.99, at: 0, dur: 0.4 },
        { freq: 1046.5, at: 0.11, dur: 0.6 },
    ],

    // Falling minor third — unresolved, so it reads as "look at this".
    warning: [
        { freq: 659.26, at: 0, dur: 0.34 },
        { freq: 554.37, at: 0.15, dur: 0.6 },
    ],

    // Three urgent pulses.
    critical: [
        { freq: 880.0, at: 0, dur: 0.17, gain: 1 },
        { freq: 880.0, at: 0.2, dur: 0.17, gain: 1 },
        { freq: 1174.7, at: 0.4, dur: 0.5, gain: 1 },
    ],
};

type AudioContextCtor = typeof AudioContext;

function getAudioContextCtor(): AudioContextCtor | null {
    if (typeof window === "undefined") return null;
    const w = window as unknown as { AudioContext?: AudioContextCtor; webkitAudioContext?: AudioContextCtor };
    return w.AudioContext || w.webkitAudioContext || null;
}

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let unlocked = false;
let lastPlayedAt = 0;

/** A burst of notifications should chime once, not once per item. */
const MIN_GAP_MS = 450;

function ensureContext(): AudioContext | null {
    if (ctx) return ctx;
    const Ctor = getAudioContextCtor();
    if (!Ctor) return null;
    try {
        ctx = new Ctor();
        master = ctx.createGain();
        master.gain.value = 0.6;
        master.connect(ctx.destination);
        return ctx;
    } catch {
        // Some embedded webviews throw rather than omitting the constructor.
        ctx = null;
        return null;
    }
}

/**
 * Reads the context's live state.
 *
 * Wrapped in a function on purpose: the state changes asynchronously when
 * the browser grants or revokes playback, so TypeScript's narrowing of
 * `context.state` across an `await` would be wrong.
 */
function audioState(context: AudioContext): AudioContextState {
    return context.state;
}

/**
 * Resumes the audio context. Safe to call repeatedly and from anywhere;
 * browsers only honour it when a genuine user gesture is in progress.
 */
export async function unlockAudio(): Promise<boolean> {
    const context = ensureContext();
    if (!context) return false;

    try {
        if (audioState(context) !== "running") await context.resume();
    } catch {
        return false;
    }

    unlocked = audioState(context) === "running";
    return unlocked;
}

/** True once the browser has allowed audio to start. */
export function isAudioUnlocked(): boolean {
    return unlocked && !!ctx && audioState(ctx) === "running";
}

// Arm the unlock on the first interaction of the session.
if (typeof window !== "undefined") {
    const events: (keyof WindowEventMap)[] = ["pointerdown", "keydown", "touchstart"];
    const onFirstGesture = () => {
        void unlockAudio().then((ok) => {
            if (ok) events.forEach((e) => window.removeEventListener(e, onFirstGesture));
        });
    };
    events.forEach((e) => window.addEventListener(e, onFirstGesture, { passive: true }));
}

/** The notes a severity is made of. Exported so tests can assert on them. */
export function motifFor(severity: NotificationSeverity): Note[] {
    return MOTIFS[severity] || MOTIFS.info;
}

/** How long a motif rings for, in seconds. */
export function motifDuration(severity: NotificationSeverity): number {
    return motifFor(severity).reduce((end, n) => Math.max(end, n.at + n.dur), 0);
}

function playNote(context: BaseAudioContext, destination: AudioNode, note: Note, startAt: number): void {
    const osc = context.createOscillator();
    const harmonic = context.createOscillator();
    const env = context.createGain();

    osc.type = "sine";
    osc.frequency.value = note.freq;

    // A quiet octave above gives the tone some shimmer so it reads as a
    // chime rather than a test beep.
    harmonic.type = "triangle";
    harmonic.frequency.value = note.freq * 2;

    const harmonicGain = context.createGain();
    harmonicGain.gain.value = 0.16;
    harmonic.connect(harmonicGain);
    harmonicGain.connect(env);
    osc.connect(env);
    env.connect(destination);

    const peak = 0.9 * (note.gain ?? 1);
    const t0 = startAt + note.at;

    // Ramp in and out: stopping an oscillator at full amplitude clicks.
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(peak, t0 + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + note.dur);

    osc.start(t0);
    harmonic.start(t0);
    osc.stop(t0 + note.dur + 0.05);
    harmonic.stop(t0 + note.dur + 0.05);
}

export interface PlayOptions {
    /** 0-1. Scales the whole chime. */
    volume?: number;
    /** Bypass the burst throttle — used by the Settings preview button. */
    force?: boolean;
}

/**
 * Sounds the chime for a severity.
 * @returns whether audio actually played, so the caller can tell the
 *          difference between "muted" and "the browser blocked it".
 */
export function playNotificationSound(
    severity: NotificationSeverity,
    options: PlayOptions = {}
): boolean {
    const { volume = 0.6, force = false } = options;
    if (volume <= 0) return false;

    const now = Date.now();
    if (!force && now - lastPlayedAt < MIN_GAP_MS) return false;

    const context = ensureContext();
    if (!context || !master) return false;

    if (audioState(context) !== "running") {
        // resume() is asynchronous, so this chime cannot sound. Kick the
        // unlock off anyway: once the user clicks anything, the next one will.
        void unlockAudio();
        return false;
    }

    master.gain.value = Math.max(0, Math.min(1, volume));
    scheduleChime(context, master, severity, context.currentTime + 0.02);

    lastPlayedAt = now;
    return true;
}

/**
 * Schedules a chime onto any audio graph.
 *
 * Split out from playNotificationSound so the synthesis can be rendered into
 * an OfflineAudioContext and inspected — otherwise there is no way to tell a
 * working chime from a silent one without a person listening.
 */
export function scheduleChime(
    context: BaseAudioContext,
    destination: AudioNode,
    severity: NotificationSeverity,
    startAt: number
): void {
    motifFor(severity).forEach((note) => playNote(context, destination, note, startAt));
}

/** Releases the audio context. Called when the app unmounts. */
export function disposeAudio(): void {
    try {
        void ctx?.close();
    } catch {
        /* nothing useful to do */
    }
    ctx = null;
    master = null;
    unlocked = false;
}
