// Chat client for the OVRA menstrual health AI expert.
// The system prompt, model and API key live on the server; the browser only
// sends the conversation so far (user and assistant turns).
const CHAT_ENDPOINTS = ['/.netlify/functions/chat', '/chat']; // Netlify first, Express (Render / local) second
const MAX_HISTORY = 12;

const chatBox = document.getElementById('chat');
const inputEl = document.getElementById('msg');
const sendBtn = document.getElementById('send-btn');
const history = [];
let busy = false;
let workingEndpoint = null;

function addBubble(kind, text) {
    const el = document.createElement('div');
    el.className = kind;
    el.textContent = text; // textContent: user and model text is never parsed as HTML
    chatBox.appendChild(el);
    chatBox.scrollTop = chatBox.scrollHeight;
    return el;
}

async function postChat(messages) {
    const endpoints = workingEndpoint ? [workingEndpoint] : CHAT_ENDPOINTS;
    let lastError = null;
    for (const url of endpoints) {
        let response;
        try {
            response = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ messages })
            });
        } catch (networkError) {
            lastError = new Error('Unable to connect to the server. Please check your internet connection.');
            continue;
        }
        // wrong host for this endpoint (e.g. Netlify path on Express): try the next one
        if (response.status === 404 || response.status === 405) {
            lastError = new Error('The chat service is not available on this server.');
            continue;
        }
        const data = await response.json().catch(() => ({}));
        if (!response.ok || data.error) {
            throw new Error(data.error || 'Server error ' + response.status);
        }
        workingEndpoint = url;
        return data;
    }
    throw lastError || new Error('Could not reach the AI.');
}

async function send() {
    if (busy) return;
    const text = inputEl.value.trim();
    if (!text) return;

    busy = true;
    inputEl.value = '';
    inputEl.disabled = true;
    if (sendBtn) sendBtn.disabled = true;

    addBubble('user-bubble', text);
    history.push({ role: 'user', content: text });
    const pending = addBubble('ai-bubble is-pending', 'Thinking...');

    try {
        const data = await postChat(history.slice(-MAX_HISTORY));
        const reply = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
        if (!reply) throw new Error('The AI returned an empty answer. Please try again.');
        pending.remove();
        addBubble('ai-bubble', reply.trim());
        history.push({ role: 'assistant', content: reply.trim() });
    } catch (error) {
        pending.remove();
        history.pop(); // drop the unanswered question so a retry does not double it
        addBubble('error-bubble', error.message || 'Could not reach the AI.');
    } finally {
        busy = false;
        inputEl.disabled = false;
        if (sendBtn) sendBtn.disabled = false;
        inputEl.focus();
    }
}

window.send = send;
