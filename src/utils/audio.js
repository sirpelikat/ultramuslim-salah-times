let audioCtx = null;
let activeNodes = [];
let activeAudio = null;

function getAudioContext() {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!audioCtx) audioCtx = new AudioCtx();
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

/** Unlock Web Audio API on the first user gesture for mobile browsers. */
export function unlockAudio() {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
}

/** Immediately stop any currently playing chime or Adhan audio. */
export function stopAudio() {
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.currentTime = 0;
    } catch {}
    activeAudio = null;
  }
  activeNodes.forEach(({ osc, gain }) => {
    try {
      const now = audioCtx ? audioCtx.currentTime : 0;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(Math.max(gain.gain.value, 0.0001), now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
      osc.stop(now + 0.07);
    } catch {}
  });
  activeNodes = [];
}

function scheduleSequence(notes, { type = 'triangle', overtone = true, peakGain = 0.16 } = {}) {
  const ctx = getAudioContext();
  if (!ctx) return;
  stopAudio();

  const baseTime = ctx.currentTime + 0.02;
  notes.forEach(({ freq, at, dur, gainScale = 1 }) => {
    const start = baseTime + at;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);

    const targetGain = peakGain * gainScale;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(targetGain, start + 0.06);
    gain.gain.exponentialRampToValueAtTime(targetGain * 0.65, start + dur * 0.55);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + dur + 0.06);
    activeNodes.push({ osc, gain });

    if (overtone) {
      const harmonic = ctx.createOscillator();
      const hGain = ctx.createGain();
      harmonic.type = 'sine';
      harmonic.frequency.setValueAtTime(freq * 2, start);
      hGain.gain.setValueAtTime(0.0001, start);
      hGain.gain.exponentialRampToValueAtTime(targetGain * 0.22, start + 0.08);
      hGain.gain.exponentialRampToValueAtTime(0.0001, start + dur * 0.85);
      harmonic.connect(hGain);
      hGain.connect(ctx.destination);
      harmonic.start(start);
      harmonic.stop(start + dur + 0.06);
      activeNodes.push({ osc: harmonic, gain: hGain });
    }
  });
}

/** Play a gentle synthesized chime via Web Audio API. */
export function playChime(muted) {
  if (muted) return;
  try {
    scheduleSequence(
      [
        { freq: 523.25, at: 0, dur: 0.55 },
        { freq: 659.25, at: 0.26, dur: 0.55 },
        { freq: 783.99, at: 0.52, dur: 0.65 },
        { freq: 659.25, at: 0.84, dur: 0.55 },
        { freq: 1046.5, at: 1.18, dur: 1.3 },
      ],
      { type: 'triangle', overtone: false, peakGain: 0.16 }
    );
  } catch (err) {
    console.warn('Web Audio API unavailable:', err);
  }
}

function playSubuhFallback() {
  scheduleSequence(
    [
      { freq: 261.63, at: 0.0, dur: 0.75, gainScale: 0.9 },
      { freq: 311.13, at: 0.65, dur: 0.85, gainScale: 1.0 },
      { freq: 369.99, at: 1.40, dur: 1.15, gainScale: 1.05 },
      { freq: 392.00, at: 2.45, dur: 1.35, gainScale: 1.0 },
      { freq: 369.99, at: 4.00, dur: 0.85, gainScale: 0.95 },
      { freq: 311.13, at: 4.80, dur: 0.90, gainScale: 0.95 },
      { freq: 261.63, at: 5.65, dur: 1.20, gainScale: 0.9 },
      { freq: 311.13, at: 7.05, dur: 0.70, gainScale: 1.0 },
      { freq: 369.99, at: 7.70, dur: 0.75, gainScale: 1.05 },
      { freq: 415.30, at: 8.40, dur: 1.10, gainScale: 1.0 },
      { freq: 392.00, at: 9.45, dur: 1.00, gainScale: 0.95 },
      { freq: 311.13, at: 10.40, dur: 0.85, gainScale: 0.9 },
      { freq: 261.63, at: 11.20, dur: 1.65, gainScale: 0.85 },
    ],
    { type: 'sine', overtone: true, peakGain: 0.18 }
  );
}

/**
 * Play the Adhan for prayer time.
 * Subuh (Fajr) plays the dedicated Subuh Adhan MP3 (with synthesized fallback);
 * standard prayers play the Hijaz-inspired Adhan melody.
 */
export function playAdhan({ muted = false, isFajr = false } = {}) {
  if (muted) return;
  try {
    if (isFajr) {
      stopAudio();
      const audio = new Audio('./audio/adhan-subuh.mp3');
      audio.preload = 'auto';
      activeAudio = audio;
      audio.addEventListener('ended', () => {
        if (activeAudio === audio) activeAudio = null;
      });
      audio.play().catch(() => {
        if (activeAudio === audio) activeAudio = null;
        playSubuhFallback();
      });
      return;
    }

    // Standard Adhan (Dhuhr, Asr, Maghrib, Isha): Hijaz D4 bright call
    scheduleSequence(
      [
        // Opening Takbir
        { freq: 293.66, at: 0.0, dur: 0.60, gainScale: 0.9 },   // D4
        { freq: 369.99, at: 0.52, dur: 0.75, gainScale: 1.0 },  // F#4
        { freq: 392.00, at: 1.20, dur: 0.85, gainScale: 1.05 }, // G4
        { freq: 440.00, at: 1.95, dur: 1.20, gainScale: 1.1 },  // A4
        // Second phrase
        { freq: 466.16, at: 3.30, dur: 0.80, gainScale: 1.05 }, // Bb4
        { freq: 440.00, at: 4.05, dur: 0.75, gainScale: 1.0 },  // A4
        { freq: 392.00, at: 4.75, dur: 0.80, gainScale: 0.95 }, // G4
        { freq: 369.99, at: 5.50, dur: 0.95, gainScale: 0.95 }, // F#4
        // Closing resolution
        { freq: 392.00, at: 6.60, dur: 0.65, gainScale: 0.95 }, // G4
        { freq: 369.99, at: 7.20, dur: 0.75, gainScale: 0.9 },  // F#4
        { freq: 293.66, at: 7.90, dur: 1.45, gainScale: 0.85 }, // D4
      ],
      { type: 'triangle', overtone: true, peakGain: 0.16 }
    );
  } catch (err) {
    console.warn('Web Audio API unavailable:', err);
  }
}

/** Play the appropriate alert sound for a prayer notification. */
export function playPrayerSound({ muted = false, soundMode = 'adhan', prayerKey = '', phase = 'during' } = {}) {
  if (muted) return;
  if (soundMode === 'adhan' && phase === 'during' && prayerKey !== 'Sunrise') {
    playAdhan({ muted, isFajr: prayerKey === 'Fajr' });
    return;
  }
  playChime(muted);
}
