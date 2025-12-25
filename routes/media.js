import express from 'express';
import multer from 'multer';

const router = express.Router();
const upload = multer({ limits: { fileSize: 25 * 1024 * 1024 } }); // 25MB مطابق للحد الشائع في STT docs :contentReference[oaicite:9]{index=9}

function requireEnv(name) {
  const v = process.env[name];
  if (!v) throw new Error(`Missing ${name} in .env`);
  return v;
}

// Image generation (OpenAI Images API) :contentReference[oaicite:10]{index=10}
router.post('/image/generate', async (req, res) => {
  try {
    const apiKey = requireEnv('OPENAI_API_KEY');
    const prompt = String(req.body.prompt || '').trim();
    if (!prompt) return res.status(400).json({ error: 'prompt is required.' });

    const model = process.env.OPENAI_IMAGE_MODEL || 'gpt-image-1.5';
    const size = String(req.body.size || '1024x1024');

    const r = await fetch('https://api.openai.com/v1/images/generations', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        prompt,
        n: 1,
        size,
      }),
    });

    if (!r.ok) {
      const raw = await r.text();
      throw new Error(`OpenAI Images error (${r.status}): ${raw}`);
    }

    const data = await r.json();
    const b64 = data?.data?.[0]?.b64_json;
    if (!b64) throw new Error('No image returned.');

    const dataUrl = `data:image/png;base64,${b64}`;
    res.json({ ok: true, dataUrl });
  } catch (err) {
    res.status(500).json({ error: err?.message || String(err) });
  }
});

// STT (OpenAI Audio transcriptions) :contentReference[oaicite:11]{index=11}
router.post('/audio/transcribe', upload.single('audio'), async (req, res) => {
  try {
    const apiKey = requireEnv('OPENAI_API_KEY');
    if (!req.file) return res.status(400).json({ error: 'audio file is required.' });

    const model = process.env.OPENAI_STT_MODEL || 'gpt-4o-mini-transcribe';

    const form = new FormData();
    form.append('model', model);
    form.append('file', new Blob([req.file.buffer]), req.file.originalname);

    const r = await fetch('https://api.openai.com/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
    });

    if (!r.ok) {
      const raw = await r.text();
      throw new Error(`OpenAI STT error (${r.status}): ${raw}`);
    }

    const data = await r.json();
    const text = data?.text || '';
    res.json({ ok: true, text });
  } catch (err) {
    res.status(500).json({ error: err?.message || String(err) });
  }
});

// TTS (OpenAI Audio speech) :contentReference[oaicite:12]{index=12}
router.post('/audio/speak', async (req, res) => {
  try {
    const apiKey = requireEnv('OPENAI_API_KEY');
    const input = String(req.body.text || '').trim();
    if (!input) return res.status(400).json({ error: 'text is required.' });

    const model = process.env.OPENAI_TTS_MODEL || 'gpt-4o-mini-tts';
    const voice = process.env.OPENAI_TTS_VOICE || 'alloy';

    const r = await fetch('https://api.openai.com/v1/audio/speech', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ model, voice, input }),
    });

    if (!r.ok) {
      const raw = await r.text();
      throw new Error(`OpenAI TTS error (${r.status}): ${raw}`);
    }

    // بيرجع صوت (binary). هنرجعه للعميل كـ base64
    const arrayBuf = await r.arrayBuffer();
    const b64 = Buffer.from(arrayBuf).toString('base64');
    const dataUrl = `data:audio/mpeg;base64,${b64}`;

    res.json({ ok: true, dataUrl });
  } catch (err) {
    res.status(500).json({ error: err?.message || String(err) });
  }
});

export default router;
