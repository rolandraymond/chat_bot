function requireEnv(name) {
  const v = process.env[name];
  if (!v) throw new Error(`Missing ${name} in .env`);
  return v;
}

function toOpenAiMessages(messages) {
  return messages.map((m) => {
    // لو في صورة: بنستخدم content parts (text + image_url)
    if (m.imageDataUrl) {
      return {
        role: m.role,
        content: [
          { type: 'text', text: m.content || '' },
          { type: 'image_url', image_url: { url: m.imageDataUrl } },
        ],
      };
    }
    return { role: m.role, content: m.content };
  });
}

async function* streamOpenAiChat({ model, messages, temperature }) {
  const apiKey = requireEnv('OPENAI_API_KEY');

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature,
      stream: true,
      messages: toOpenAiMessages(messages),
    }),
  });

  if (!res.ok) {
    const raw = await res.text();
    throw new Error(`OpenAI error (${res.status}): ${raw}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');

  let buffer = '';
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });

    // SSE: كل event سطرين/أكتر وبينهم \n\n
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

async function runOpenAiChatOnce({ model, messages, temperature }) {
  const apiKey = requireEnv('OPENAI_API_KEY');

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature,
      messages: toOpenAiMessages(messages),
    }),
  });

  if (!res.ok) {
    const raw = await res.text();
    throw new Error(`OpenAI error (${res.status}): ${raw}`);
  }

  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error('OpenAI returned empty message.');
  return text;
}

export const openaiProvider = {
  name: 'openai',

  supports: {
    streaming: true,
    vision: true,
  },

  async chat({ model, messages, temperature = 0.7, stream = false }) {
    if (stream) return streamOpenAiChat({ model, messages, temperature });
    const text = await runOpenAiChatOnce({ model, messages, temperature });
    return text;
  },
};
