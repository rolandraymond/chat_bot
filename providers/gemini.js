function requireEnv(name) {
  const v = process.env[name];
  if (!v) throw new Error(`Missing ${name} in .env`);
  return v;
}

function toGeminiContents(messages) {
  const contents = [];

  for (const m of messages) {
    if (m.role === 'system') {
      contents.push({
        role: 'user',
        parts: [{ text: m.content }],
      });
      continue;
    }

    const parts = [];
    if (m.content) parts.push({ text: m.content });

    if (m.imageDataUrl) {
      const match = m.imageDataUrl.match(/^data:(.+);base64,(.+)$/);
      if (match) {
        parts.push({
          inlineData: {
            mimeType: match[1],
            data: match[2],
          },
        });
      }
    }

    contents.push({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts,
    });
  }

  return contents;
}


async function runGeminiOnce({ model, messages }) {
  const apiKey = requireEnv('GEMINI_API_KEY');
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model,
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: toGeminiContents(messages),
    }),
  });

  if (!res.ok) {
    const raw = await res.text();
    throw new Error(`Gemini error (${res.status}): ${raw}`);
  }

  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts
    ?.map((p) => p.text || '')
    .join('')
    .trim();

  if (!text) throw new Error('Gemini returned empty message.');
  return text;
}

async function* streamGemini({ model, messages }) {
  // Gemini streaming endpoint: streamGenerateContent
  const apiKey = requireEnv('GEMINI_API_KEY');
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model,
  )}:streamGenerateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: toGeminiContents(messages),
    }),
  });

  if (!res.ok) {
    const raw = await res.text();
    throw new Error(`Gemini error (${res.status}): ${raw}`);
  }

  // Gemini streaming بيرجع JSON chunks
  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });

    // أغلب implementations بتكون newline delimited
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const line of lines) {
      const t = line.trim();
      if (!t) continue;

      let json;
      try {
        json = JSON.parse(t);
      } catch {
        continue;
      }

      const delta = json?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('');

      if (delta) yield delta;
    }
  }
}

export const geminiProvider = {
  name: 'gemini',

  supports: {
    streaming: true,
    vision: true,
  },

  async chat({ model, messages, stream = false }) {
    if (stream) return streamGemini({ model, messages });
    return runGeminiOnce({ model, messages });
  },
};
