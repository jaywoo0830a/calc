// Keep the rules in this lazy chunk so the offline viewer needs no CDN.
import base from 'speech-rule-engine/lib/mathmaps/base.json?raw';
import en from 'speech-rule-engine/lib/mathmaps/en.json?raw';
import { setupEngine, toSpeech } from 'speech-rule-engine/mjs/common/system.js';

const ready = setupEngine({
  locale: 'en',
  domain: 'clearspeak',
  custom: async (locale) => ({ base, en })[locale],
});

export async function englishMath(math) {
  await ready;
  return toSpeech(new XMLSerializer().serializeToString(math)).trim();
}
