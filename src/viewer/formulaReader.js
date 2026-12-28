import { chemicalSpeech, mixedMathMarkup } from './chemicalSpeech.js';

async function spokenText(math) {
  const tex = math.querySelector('annotation[encoding="application/x-tex"]')?.textContent;
  if (tex?.includes('\\ce')) {
    const chemistry = chemicalSpeech(tex);
    if (chemistry) return chemistry;
    const markup = mixedMathMarkup(tex, math.getAttribute('display') === 'block');
    if (markup) {
      const doc = new DOMParser().parseFromString(markup, 'application/xml');
      math = doc.querySelector('math') ?? math;
    }
  }
  const { englishMath } = await import('./englishMath.js');
  return englishMath(math);
}

// Return a cleanup function immediately, even while the speech rules load.
export function readFormula(math, finish) {
  let cancelled = false;
  let utterance;

  async function speak() {
    try {
      const text = await spokenText(math);
      if (cancelled) return;
      if (!text) return finish(false);
      utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'en-US';
      utterance.onend = () => done(true);
      utterance.onerror = (event) => done(['canceled', 'interrupted'].includes(event.error));
      speechSynthesis.speak(utterance);
    } catch {
      done(false);
    }
  }

  function done(ok) {
    utterance = null;
    if (!cancelled) finish(ok);
  }

  speak();
  return () => {
    cancelled = true;
    if (utterance) speechSynthesis.cancel();
  };
}
