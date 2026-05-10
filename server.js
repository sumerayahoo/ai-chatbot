import express from 'express';
import { GoogleGenerativeAI } from '@google/generative-ai';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

dotenv.config();

const __dirname = dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(join(__dirname, 'public')));

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

const model = genAI.getGenerativeModel({
  model: 'gemini-1.5-flash',   // You can change to 'gemini-2.0-flash' if available
  systemInstruction: `You are Aether, a thoughtful and articulate AI assistant.
You respond with clarity, depth, and a touch of elegance.
Format responses with proper markdown when appropriate.
Be concise but never superficial. Be warm but never sycophantic.`,
  // Optional: Add safety settings
  safetySettings: [
    { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
    { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
  ],
});

app.post('/api/chat', async (req, res) => {
  const { messages } = req.body;

  if (!messages || !Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({ error: 'Messages array is required and must not be empty.' });
  }

  if (!process.env.GEMINI_API_KEY) {
    return res.status(500).json({ error: 'GEMINI_API_KEY is not configured in .env file.' });
  }

  try {
    // Convert OpenAI-style messages to Gemini history
    const history = messages.slice(0, -1).map((msg) => ({
      role: msg.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: msg.content }],
    }));

    const lastMessage = messages[messages.length - 1];

    if (lastMessage.role !== 'user') {
      return res.status(400).json({ error: 'Last message must be from user.' });
    }

    const chat = model.startChat({ history });

    const result = await chat.sendMessage(lastMessage.content);

    // ✅ Recommended & cleaner way to get text
    const text = result.response.text();

    res.json({ text });

  } catch (err) {
    console.error('Gemini API Error:', err);

    // Better error categorization
    const errorMessage = err.message?.toLowerCase() || '';

    if (errorMessage.includes('api_key') || errorMessage.includes('invalid')) {
      return res.status(401).json({ error: 'Invalid Gemini API key.' });
    }
    if (errorMessage.includes('quota') || errorMessage.includes('resource_exhausted') || errorMessage.includes('429')) {
      return res.status(429).json({ error: 'Quota exceeded. Please try again later.' });
    }
    if (errorMessage.includes('safety') || errorMessage.includes('blocked')) {
      return res.status(403).json({ error: 'Request blocked by safety filters.' });
    }

    res.status(500).json({
      error: 'Failed to generate response from Gemini.',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    model: 'gemini-1.5-flash',
    hasApiKey: !!process.env.GEMINI_API_KEY,
    timestamp: new Date().toISOString()
  });
});

// SPA fallback
app.get('*', (req, res) => {
  res.sendFile(join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`\n🚀 Aether is running at http://localhost:${PORT}`);
  console.log(`   Model : gemini-1.5-flash`);
  console.log(`   API Key : ${process.env.GEMINI_API_KEY ? '✅ Loaded' : '❌ Missing (add GEMINI_API_KEY to .env)'}`);
  console.log(`   Environment : ${process.env.NODE_ENV || 'development'}\n`);
});