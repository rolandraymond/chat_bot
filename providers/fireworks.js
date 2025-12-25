function requireEnv(name) {
  const v = process.env[name];
  if (!v) throw new Error(`Missing ${name} in .env`);
  return v;
}

async function runFireworksOnce({ model, messages, temperature }) {
  const apiKey = requireEnv('FIREWORKS_API_KEY');

  const res = await fetch('https://api.fireworks.ai/inference/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature,
      stream: false,
      messages,
    }),
  });

  if (!res.ok) {
    const raw = await res.text();
    throw new Error(`Fireworks error (${res.status}): ${raw}`);
  }

  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error('Fireworks returned empty message.');
  return text;
}

async function* streamFireworks({ model, messages, temperature }) {
  const apiKey = requireEnv('FIREWORKS_API_KEY');

  const res = await fetch('https://api.fireworks.ai/inference/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature,
      stream: true,
      messages,
    }),
  });

  if (!res.ok) {
    const raw = await res.text();
    throw new Error(`Fireworks error (${res.status}): ${raw}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');

  let buffer = '';
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });

    const parts = buffer.split('\n\n');
    buffer = parts.pop() || '';

    for (const part of parts) {
      const line = part.split('\n').find((l) => l.startsWith('data: '));
      if (!line) continue;

      const data = line.replace('data: ', '').trim();
      if (data === '[DONE]') return;

      let json;
      try {
        json = JSON.parse(data);
      } catch {
        continue;
      }

      const delta = json?.choices?.[0]?.delta?.content;
      if (delta) yield delta;
    }
  }
}

export const fireworksProvider = {
  name: 'deepseek',

  supports: {
    streaming: true,
    vision: false,
  },

  async chat({ model, messages, temperature = 0.6, stream = false }) {
    if (stream) return streamFireworks({ model, messages, temperature });
    return runFireworksOnce({ model, messages, temperature });
  },
};
