export function tutorial(name: string) {
  return 'https://www.youtube.com/results?search_query=' + encodeURIComponent(name.trim() + ' nasıl yapılır');
}

// Arm only a live countdown. Remounting an expired draft must stay silent.
export function timerCue(play: () => void) {
  let armed: number | undefined;
  return (deadline: number | undefined, left: number) => {
    const elapsed = !!deadline && !left && armed === deadline;
    if (elapsed) play();
    armed = left > 0 ? deadline : undefined;
    return elapsed;
  };
}
