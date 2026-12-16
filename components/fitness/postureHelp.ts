export function tutorial(name: string) {
  return 'https://www.youtube.com/results?search_query=' + encodeURIComponent(name.trim() + ' nasıl yapılır');
}

// Arm only a live countdown. Remounting an expired draft must stay silent.
export function timerCue(play: () => void) {
  let armed: number | undefined;
  return (deadline: number | undefined, left: number) => {
    if (deadline && !left && armed === deadline) play();
    armed = left > 0 ? deadline : undefined;
  };
}

let audio: AudioContext | undefined;
export function unlockCue() {
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') void audio.resume().catch(() => {});
  } catch { /* Audio is optional on unsupported devices. */ }
}

export function playCue() {
  if (audio?.state !== 'running') return;
  for (const [offset, frequency] of [[0, 660], [.18, 880]]) {
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    const start = audio.currentTime + offset;
    tone.frequency.value = frequency;
    volume.gain.setValueAtTime(0, start);
    volume.gain.linearRampToValueAtTime(.24, start + .012);
    volume.gain.exponentialRampToValueAtTime(.001, start + .32);
    tone.connect(volume).connect(audio.destination);
    tone.start(start);
    tone.stop(start + .33);
  }
}
