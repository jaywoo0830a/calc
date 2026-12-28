async function readMath(button) {
  const math = button.parentElement.querySelector('.katex-mathml math');
  const { englishMath } = await import('./englishMath.js');
  return englishMath(math);
}

export function createFormulaReader(convert = readMath) {
  let active;

  function finish(request, failed = false) {
    if (active !== request) return;
    active = null;
    const { button } = request;
    button.removeAttribute('data-playing');
    button.setAttribute('aria-label', button.title = 'Read formula in English');
    if (failed) window.alert('Could not read this formula. Check that an English voice is available.');
  }

  function stop() {
    if (!active) return;
    const { utterance } = active;
    finish(active);
    if (utterance) window.speechSynthesis.cancel();
  }

  async function toggle(button) {
    const same = active?.button === button;
    stop();
    if (same) return;
    const request = { button };
    active = request;
    button.setAttribute('data-playing', '');
    button.setAttribute('aria-label', button.title = 'Stop reading formula');
    try {
      const text = await convert(button);
      if (active !== request) return;
      if (!text) return finish(request, true);
      const utterance = new window.SpeechSynthesisUtterance(text);
      utterance.lang = 'en-US';
      utterance.onend = () => finish(request);
      utterance.onerror = (event) => finish(request, !['canceled', 'interrupted'].includes(event.error));
      request.utterance = utterance;
      window.speechSynthesis.speak(utterance);
    } catch {
      finish(request, true);
    }
  }

  return { toggle, stop };
}
