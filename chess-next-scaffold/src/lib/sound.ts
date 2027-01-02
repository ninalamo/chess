let audioCtx: AudioContext | null = null;
let musicTimer: number | null = null;
let musicNoteIndex = 0;

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!audioCtx) {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioContextClass) return null;
    audioCtx = new AudioContextClass();
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  freq: number,
  durationSec: number,
  type: OscillatorType = "triangle",
  gainPeak = 0.12,
  delaySec = 0
) {
  const ctx = getCtx();
  if (!ctx) return;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const start = ctx.currentTime + delaySec;

  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(start);
  osc.stop(start + durationSec + 0.02);
}

export function playMoveSound() {
  playTone(260, 0.08, "triangle", 0.14);
  playTone(390, 0.06, "sine", 0.08, 0.03);
}

const cryCache = new Map<number, HTMLAudioElement>();

export function playPokemonCry(pokemonId: number) {
  if (typeof window === "undefined") return;
  try {
    let audio = cryCache.get(pokemonId);
    if (!audio) {
      audio = new Audio(
        `https://raw.githubusercontent.com/PokeAPI/cries/main/cries/pokemon/latest/${pokemonId}.ogg`
      );
      audio.volume = 0.35;
      cryCache.set(pokemonId, audio);
    }
    audio.currentTime = 0;
    void audio.play().catch(() => {
      playMoveSound();
    });
  } catch {
    playMoveSound();
  }
}

export function playCaptureSound() {
  playTone(170, 0.12, "square", 0.09);
  playTone(110, 0.14, "triangle", 0.12, 0.04);
}

export function playCheckSound() {
  playTone(587.33, 0.12, "triangle", 0.13, 0);
  playTone(880, 0.18, "triangle", 0.14, 0.1);
}

export function playGameOverSound() {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((n, idx) => {
    playTone(n, 0.24, "triangle", 0.13, idx * 0.12);
  });
}

// Original Game Boy-style RPG battle/adventure chiptune loop (C minor / D# major feel)
const LEAD_HZ = [
  523.25, 0, 622.25, 587.33, 523.25, 0, 392.0, 0,
  466.16, 0, 523.25, 587.33, 622.25, 587.33, 523.25, 0,
  523.25, 622.25, 783.99, 0, 698.46, 622.25, 587.33, 0,
  466.16, 523.25, 587.33, 523.25, 466.16, 392.0, 349.23, 0,
];

const BASS_HZ = [
  130.81, 130.81, 155.56, 146.83, 130.81, 130.81, 98.0, 116.54,
  116.54, 116.54, 130.81, 146.83, 155.56, 146.83, 130.81, 98.0,
];

export function startBackgroundMusic() {
  if (musicTimer !== null || typeof window === "undefined") return;
  getCtx();
  musicNoteIndex = 0;

  musicTimer = window.setInterval(() => {
    const lead = LEAD_HZ[musicNoteIndex % LEAD_HZ.length];
    const bass = BASS_HZ[Math.floor(musicNoteIndex / 2) % BASS_HZ.length];

    if (lead > 0) {
      playTone(lead, 0.17, "square", 0.022);
      // Light sparkle octave echo on accented beats
      if (musicNoteIndex % 4 === 0) {
        playTone(lead * 2, 0.12, "triangle", 0.012, 0.03);
      }
    }

    if (musicNoteIndex % 2 === 0) {
      playTone(bass, 0.28, "triangle", 0.045);
    }

    musicNoteIndex += 1;
  }, 190);
}

export function stopBackgroundMusic() {
  if (musicTimer !== null && typeof window !== "undefined") {
    window.clearInterval(musicTimer);
    musicTimer = null;
  }
}
