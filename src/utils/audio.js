let audioCtx = null;

/** Play a gentle synthesized chime via Web Audio API using a singleton AudioContext. */
export function playChime(muted) {
  if (muted) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!audioCtx) audioCtx = new AudioCtx();
    if (audioCtx.state === 'suspended') audioCtx.resume();

    const notes = [523.25, 659.25, 783.99, 659.25, 1046.5];
    const startTimes = [0, 0.26, 0.52, 0.84, 1.18];
    const durations = [0.55, 0.55, 0.65, 0.55, 1.3];

    notes.forEach((freq, i) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      const start = audioCtx.currentTime + startTimes[i];
      osc.type = i === notes.length - 1 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.16, start + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + durations[i]);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(start);
      osc.stop(start + durations[i] + 0.05);
    });
  } catch (err) {
    console.warn('Web Audio API unavailable:', err);
  }
}
