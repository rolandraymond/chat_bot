import express from 'express';
import dotenv from 'dotenv';
import session from 'express-session';

import { initDb } from './db/index.js';
import uiRoutes from './routes/ui.js';
import chatRoutes from './routes/chat.js';
import mediaRoutes from './routes/media.js';

dotenv.config();

const app = express();

await initDb();

app.set('view engine', 'ejs');
app.use(express.static('public'));
app.use(express.json({ limit: '10mb' }));

app.use(
  session({
    secret: process.env.SESSION_SECRET || 'dev-secret-change-me',
    resave: false,
    saveUninitialized: true,
    cookie: { httpOnly: true },
  }),
);

app.use('/', uiRoutes);
app.use('/api', chatRoutes);
app.use('/api', mediaRoutes);

const port = Number(process.env.PORT || 3000);
app.listen(port, () => {
  console.log(`Server running on http://localhost:${port}`);
});
