import express from 'express';
import { repo } from '../db/index.js';
import { defaultModels } from '../providers/index.js';

const router = express.Router();

router.get('/', async (req, res) => {
  if (!req.session.activeChatId) {
    const models = defaultModels();
    const chatId = await repo.createChat({
      title: 'New chat',
      provider: 'openai',
      model: models.openai,
    });
    req.session.activeChatId = chatId;
  }

  const chats = await repo.listChats(50);
  const activeChat = await repo.getChat(req.session.activeChatId);
  const messages = await repo.getMessages(req.session.activeChatId);

  res.render('index', {
    chats,
    activeChat,
    messages,
    models: defaultModels(),
  });
});

export default router;
