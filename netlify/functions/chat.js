const axios = require('axios');

// Keep these in sync with server.js
const AI_API_URL = process.env.AI_API_URL || 'https://ai.hackclub.com/proxy/v1/chat/completions';
const AI_MODEL = process.env.AI_MODEL || 'qwen/qwen-2.5-72b-instruct';
const SYSTEM_PROMPT = "You are OVRA's menstrual and reproductive health education assistant. " +
    "Answer questions about periods, the menstrual cycle, puberty and reproductive health in a caring, comforting, " +
    "non-judgmental tone, using plain language that a teenager can follow. Keep answers short (a few paragraphs at most) " +
    "and write in plain text without markdown formatting. You give general education, not a diagnosis: for severe pain, " +
    "very heavy bleeding, fainting, missed periods with a possible pregnancy, or anything that worries the person, " +
    "encourage them to see a doctor or call local emergency services. If asked about topics unrelated to health, " +
    "politely steer back to menstrual and reproductive health.";

const CORS = { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' };

function reply(statusCode, body) {
    return { statusCode, headers: CORS, body: JSON.stringify(body) };
}

function buildMessages(input) {
    if (!Array.isArray(input)) return null;
    const turns = input
        .filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
        .slice(-12)
        .map(m => ({ role: m.role, content: m.content.slice(0, 2000) }));
    if (!turns.length || turns[turns.length - 1].role !== 'user') return null;
    return [{ role: 'system', content: SYSTEM_PROMPT }, ...turns];
}

exports.handler = async (event) => {
    if (event.httpMethod === 'OPTIONS') {
        return {
            statusCode: 200,
            headers: {
                'Access-Control-Allow-Origin': '*',
                'Access-Control-Allow-Headers': 'Content-Type',
                'Access-Control-Allow-Methods': 'POST, OPTIONS'
            },
            body: ''
        };
    }

    if (event.httpMethod !== 'POST') {
        return reply(405, { error: 'Method not allowed' });
    }

    if (!process.env.API_KEY) {
        console.error('API_KEY environment variable is not set');
        return reply(500, {
            error: 'The AI is not configured yet (API_KEY is missing). Set it in the Netlify site settings.',
            code: 'MISSING_API_KEY'
        });
    }

    let requestBody;
    try {
        requestBody = JSON.parse(event.body);
    } catch (parseError) {
        return reply(400, { error: 'Invalid JSON in request body' });
    }

    const messages = buildMessages(requestBody && requestBody.messages);
    if (!messages) {
        return reply(400, { error: 'Invalid request: send a messages array that ends with a user message.' });
    }

    try {
        const response = await axios.post(
            AI_API_URL,
            { model: AI_MODEL, messages },
            {
                headers: { 'Authorization': `Bearer ${process.env.API_KEY}` },
                timeout: 25000
            }
        );
        return reply(200, response.data);
    } catch (error) {
        const upstream = error.response && error.response.data;
        const detail = upstream && upstream.error && (upstream.error.message || upstream.error);
        console.error('Chat error:', {
            message: error.message,
            status: error.response && error.response.status,
            response: upstream
        });

        let errorMessage = (typeof detail === 'string' && detail) || error.message || 'Internal server error';
        let statusCode = (error.response && error.response.status) || 500;

        if (!error.response && error.code === 'ECONNABORTED') {
            errorMessage = 'Request timeout. The AI service took too long to respond.';
            statusCode = 504;
        } else if (!error.response && error.request) {
            errorMessage = 'No response from the AI service. Please try again.';
        }
        // never let a 404 from the AI provider look like "this function does not exist" to the browser
        if (statusCode === 404) statusCode = 502;

        return reply(statusCode, { error: errorMessage, code: error.code || 'UNKNOWN_ERROR' });
    }
};
