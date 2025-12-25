const chatArea = document.getElementById('chatArea');
const userInput = document.getElementById('userInput');
const sendBtn = document.getElementById('sendBtn');
const statusEl = document.getElementById('status');

const newChatBtn = document.getElementById('newChatBtn');
const providerSelect = document.getElementById('providerSelect');
const modelSelect = document.getElementById('modelSelect');

const regenBtn = document.getElementById('regenBtn');
const editLastBtn = document.getElementById('editLastBtn');
const deleteLastBtn = document.getElementById('deleteLastBtn');

const imageInput = document.getElementById('imageInput');

const sttBtn = document.getElementById('sttBtn');
const ttsBtn = document.getElementById('ttsBtn');
const imgGenBtn = document.getElementById('imgGenBtn');

function scrollToBottom() {
  chatArea.scrollTop = chatArea.scrollHeight;
}

function escapeHtml(s) {
  return String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function addMessageToUI(role, content, imageDataUrl = null) {
  const wrap = document.createElement('div');
  wrap.className = `msg ${role}`;

  const meta = document.createElement('div');
  meta.className = 'meta';
  meta.innerHTML = `<span class="badge text-bg-light border">${
    role === 'user' ? 'You' : 'Assistant'
  }</span>
                    <span class="time">${new Date().toISOString()}</span>`;

  wrap.appendChild(meta);

  if (imageDataUrl) {
    const img = document.createElement('img');
    img.className = 'img-attach';
    img.alt = 'Attached image';
    img.src = imageDataUrl;
    wrap.appendChild(img);
  }

  const pre = document.createElement('pre');
  pre.className = 'bubble';
  pre.innerHTML = escapeHtml(content);

  wrap.appendChild(pre);
  chatArea.appendChild(wrap);
  scrollToBottom();

  return pre; // useful for streaming updates
}

function setBusy(isBusy, msg = '') {
  userInput.disabled = isBusy;
  sendBtn.disabled = isBusy;
  newChatBtn.disabled = isBusy;
  providerSelect.disabled = isBusy;
  modelSelect.disabled = isBusy;
  regenBtn.disabled = isBusy;
  editLastBtn.disabled = isBusy;
  deleteLastBtn.disabled = isBusy;
  imageInput.disabled = isBusy;
  sttBtn.disabled = isBusy;
  ttsBtn.disabled = isBusy;
  imgGenBtn.disabled = isBusy;

  statusEl.textContent = msg;
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error('Failed to read file.'));
    r.readAsDataURL(file);
  });
}

async function refreshMessages() {
  const res = await fetch('/api/chat/messages');
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Failed to load messages.');

  chatArea.innerHTML = '';
  for (const m of data.messages) {
    addMessageToUI(m.role, m.content, m.image_data_url || null);
  }
}

async function selectChat(chatId) {
  await fetch('/api/chats/select', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chatId }),
  });
  location.reload();
}

document.querySelectorAll('.chat-item').forEach((btn) => {
  btn.addEventListener('click', () => selectChat(btn.dataset.chatId));
});

newChatBtn.addEventListener('click', async () => {
  setBusy(true, 'Creating chat...');
  try {
    const res = await fetch('/api/chats/new', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider: providerSelect.value,
        model: modelSelect.value,
        title: 'New chat',
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to create chat.');
    location.reload();
  } catch (e) {
    setBusy(false, e.message);
  }
});

async function sendStreamMessage() {
  const text = userInput.value.trim();
  const file = imageInput.files?.[0] || null;
  const imageDataUrl = file ? await fileToDataUrl(file) : null;

  if (!text && !imageDataUrl) {
    statusEl.textContent = 'Write a message or attach an image.';
    return;
  }

  userInput.value = '';
  imageInput.value = '';

  addMessageToUI('user', text || '', imageDataUrl);

  setBusy(true, 'Streaming...');

  const assistantPre = addMessageToUI('assistant', '');
  let full = '';

  const url = new URL('/api/chat/stream', location.origin);
  url.searchParams.set('userText', text || '');
  url.searchParams.set('provider', providerSelect.value);
  url.searchParams.set('model', modelSelect.value);

  if (imageDataUrl) url.searchParams.set('imageDataUrl', imageDataUrl);

  const es = new EventSource(url.toString());

  es.onmessage = async (evt) => {
    const payload = JSON.parse(evt.data);

    if (payload.type === 'delta') {
      full += payload.chunk;
      assistantPre.textContent = full;
      scrollToBottom();
      return;
    }

    if (payload.type === 'done') {
      es.close();
      setBusy(false, '');
      return;
    }

    if (payload.type === 'error') {
      es.close();
      assistantPre.textContent = `Error: ${payload.message}`;
      setBusy(false, 'Error');
    }
  };

  es.onerror = () => {
    es.close();
    assistantPre.textContent = 'Error: Stream connection failed.';
    setBusy(false, 'Error');
  };
}

sendBtn.addEventListener('click', () => {
  sendStreamMessage().catch((e) => setBusy(false, e.message));
});

userInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendStreamMessage().catch((err) => setBusy(false, err.message));
  }
});

regenBtn.addEventListener('click', async () => {
  setBusy(true, 'Regenerating...');
  try {
    const r = await fetch('/api/chat/regenerate', { method: 'POST' });
    const data = await r.json();
    if (!r.ok) throw new Error(data?.error || 'Failed.');
    await refreshMessages();
    setBusy(false, '');
  } catch (e) {
    setBusy(false, e.message);
  }
});

editLastBtn.addEventListener('click', async () => {
  const newText = prompt('Edit last user prompt:');
  if (!newText) return;

  setBusy(true, 'Editing...');
  try {
    const r = await fetch('/api/chat/edit-last', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ newText }),
    });
    const data = await r.json();
    if (!r.ok) throw new Error(data?.error || 'Failed.');
    await refreshMessages();
    setBusy(false, '');
  } catch (e) {
    setBusy(false, e.message);
  }
});

deleteLastBtn.addEventListener('click', async () => {
  setBusy(true, 'Deleting...');
  try {
    const r = await fetch('/api/chat/delete-last', { method: 'POST' });
    const data = await r.json();
    if (!r.ok) throw new Error(data?.error || 'Failed.');
    await refreshMessages();
    setBusy(false, '');
  } catch (e) {
    setBusy(false, e.message);
  }
});

// STT: رفع ملف صوت -> يرجع نص -> يحطه في input
sttBtn.addEventListener('click', async () => {
  const pick = document.createElement('input');
  pick.type = 'file';
  pick.accept = 'audio/*';
  pick.onchange = async () => {
    const file = pick.files?.[0];
    if (!file) return;

    setBusy(true, 'Transcribing...');
    try {
      const form = new FormData();
      form.append('audio', file, file.name);

      const r = await fetch('/api/audio/transcribe', {
        method: 'POST',
        body: form,
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data?.error || 'Transcription failed.');

      userInput.value = (userInput.value ? userInput.value + '\n' : '') + data.text;
      setBusy(false, '');
      userInput.focus();
    } catch (e) {
      setBusy(false, e.message);
    }
  };
  pick.click();
});

// TTS: ينطق آخر رد assistant (آخر bubble assistant)
ttsBtn.addEventListener('click', async () => {
  const assistants = Array.from(chatArea.querySelectorAll('.msg.assistant .bubble'));
  const last = assistants.at(-1);
  const text = last ? last.textContent.trim() : '';
  if (!text) {
    statusEl.textContent = 'No assistant text to speak.';
    return;
  }

  setBusy(true, 'Speaking...');
  try {
    const r = await fetch('/api/audio/speak', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });
    const data = await r.json();
    if (!r.ok) throw new Error(data?.error || 'TTS failed.');

    const audio = new Audio(data.dataUrl);
    await audio.play();
    setBusy(false, '');
  } catch (e) {
    setBusy(false, e.message);
  }
});

// Image Gen: يطلب prompt ويعرض الصورة في الشات
imgGenBtn.addEventListener('click', async () => {
  const promptText = prompt('Image prompt:');
  if (!promptText) return;

  setBusy(true, 'Generating image...');
  try {
    const r = await fetch('/api/image/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: promptText, size: '1024x1024' }),
    });
    const data = await r.json();
    if (!r.ok) throw new Error(data?.error || 'Image generation failed.');

    addMessageToUI('assistant', 'Generated image:', data.dataUrl);
    setBusy(false, '');
  } catch (e) {
    setBusy(false, e.message);
  }
});

scrollToBottom();
