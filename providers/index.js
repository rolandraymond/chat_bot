import { openaiProvider } from './openai.js';
import { geminiProvider } from './gemini.js';
import { fireworksProvider } from './fireworks.js';

export function getProvider(providerName) {
  if (providerName === 'openai') return openaiProvider;
  if (providerName === 'gemini') return geminiProvider;
  if (providerName === 'deepseek') return fireworksProvider;

  throw new Error(`Unknown provider: ${providerName}`);
}

export function normalizeProviderInput(body) {
  const provider = String(body.provider || 'openai');
  const model = String(body.model || '');
  return { provider, model };
}

export function defaultModels() {
  return {
    openai: process.env.OPENAI_CHAT_MODEL || 'gpt-4o-mini',
    gemini: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
    deepseek: process.env.FIREWORKS_MODEL || 'accounts/fireworks/models/deepseek-v3p2',
  };
}
