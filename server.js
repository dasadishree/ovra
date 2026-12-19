require('dotenv').config();
const express = require('express');
const cors = require('cors');
const axios = require('axios');

const app = express();
app.use(cors());
app.use(express.json({ limit: '50kb' }));
app.use(express.static('.'));

// Keep these in sync with netlify/functions/chat.js
const AI_API_URL = process.env.AI_API_URL || 'https://ai.hackclub.com/proxy/v1/chat/completions';
const AI_MODEL = process.env.AI_MODEL || 'qwen/qwen-2.5-72b-instruct';
const SYSTEM_PROMPT = "You are OVRA's menstrual and reproductive health education assistant. " +
    "Answer questions about periods, the menstrual cycle, puberty and reproductive health in a caring, comforting, " +
    "non-judgmental tone, using plain language that a teenager can follow. Keep answers short (a few paragraphs at most) " +
    "and write in plain text without markdown formatting. You give general education, not a diagnosis: for severe pain, " +
    "very heavy bleeding, fainting, missed periods with a possible pregnancy, or anything that worries the person, " +
    "encourage them to see a doctor or call local emergency services. If asked about topics unrelated to health, " +
    "politely steer back to menstrual and reproductive health.";

function buildMessages(input) {
    if (!Array.isArray(input)) return null;
    const turns = input
        .filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
        .slice(-12)
        .map(m => ({ role: m.role, content: m.content.slice(0, 2000) }));
    if (!turns.length || turns[turns.length - 1].role !== 'user') return null;
    return [{ role: 'system', content: SYSTEM_PROMPT }, ...turns];
}

app.post('/chat', async (req, res) => {
    const messages = buildMessages(req.body && req.body.messages);
    if (!messages) {
        return res.status(400).json({ error: 'Invalid request: send a messages array that ends with a user message.' });
    }
    if (!process.env.API_KEY) {
        return res.status(500).json({ error: 'The AI is not configured yet (API_KEY is missing on the server).' });
    }
    try {
        const response = await axios.post(AI_API_URL, { model: AI_MODEL, messages }, {
            headers: { 'Authorization': `Bearer ${process.env.API_KEY}` },
            timeout: 30000
        });
        res.json(response.data);
    } catch (error) {
        const upstream = error.response && error.response.data;
        const detail = upstream && (upstream.error && (upstream.error.message || upstream.error)) ;
        console.error('Chat error:', error.response ? error.response.status : '', detail || error.message);
        let status = (error.response && error.response.status) || 500;
        if (status === 404) status = 502; // an upstream 404 must not look like "no /chat route"
        res.status(status)
            .json({ error: (typeof detail === 'string' && detail) || error.message || 'Internal server error' });
    }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
