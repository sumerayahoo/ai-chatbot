/* ── State ──────────────────────────────────── */
const state = {
  sessions: JSON.parse(localStorage.getItem('aether_sessions') || '[]'),
  currentId: null,
  isLoading: false,
};

/* ── DOM refs ───────────────────────────────── */
const messagesEl  = document.getElementById('messages');
const inputEl     = document.getElementById('messageInput');
const sendBtn     = document.getElementById('sendBtn');
const emptyState  = document.getElementById('emptyState');
const historyList = document.getElementById('historyList');
const newChatBtn  = document.getElementById('newChatBtn');

/* ── Init ───────────────────────────────────── */
renderHistory();
if (state.sessions.length > 0) {
  loadSession(state.sessions[0].id);
} else {
  newSession();
}

/* ── Session management ─────────────────────── */
function newSession() {
  const id = Date.now().toString();
  const session = { id, title: 'New conversation', messages: [], createdAt: new Date().toISOString() };
  state.sessions.unshift(session);
  state.currentId = id;
  saveToStorage();
  renderHistory();
  renderMessages();
}

function loadSession(id) {
  state.currentId = id;
  renderHistory();
  renderMessages();
  inputEl.focus();
}

function currentSession() {
  return state.sessions.find(s => s.id === state.currentId);
}

function saveToStorage() {
  localStorage.setItem('aether_sessions', JSON.stringify(state.sessions));
}

/* ── Render history ─────────────────────────── */
function renderHistory() {
  historyList.innerHTML = '';
  state.sessions.forEach(session => {
    const li = document.createElement('li');
    li.className = 'history-item' + (session.id === state.currentId ? ' active' : '');
    li.textContent = session.title;
    li.addEventListener('click', () => loadSession(session.id));
    historyList.appendChild(li);
  });
}

/* ── Render messages ────────────────────────── */
function renderMessages() {
  const session = currentSession();
  messagesEl.innerHTML = '';
  if (!session || session.messages.length === 0) {
    emptyState.classList.remove('hidden');
    return;
  }
  emptyState.classList.add('hidden');
  session.messages.forEach(msg => appendMessage(msg.role, msg.content, false));
  scrollToBottom();
}

/* ── Append a message bubble ────────────────── */
function appendMessage(role, content, animate = true) {
  const isUser = role === 'user';
  const msgEl = document.createElement('div');
  msgEl.className = `message ${isUser ? 'user' : 'ai'}`;
  if (!animate) msgEl.style.animation = 'none';

  const avatarEl = document.createElement('div');
  avatarEl.className = `message-avatar ${isUser ? 'user-avatar' : 'ai-avatar'}`;
  avatarEl.textContent = isUser ? 'U' : 'Æ';

  const bodyEl = document.createElement('div');
  bodyEl.className = 'message-body';

  const bubbleEl = document.createElement('div');
  bubbleEl.className = 'message-bubble';
  bubbleEl.innerHTML = formatContent(content);

  const metaEl = document.createElement('div');
  metaEl.className = 'message-meta';
  metaEl.textContent = formatTime(new Date());

  bodyEl.appendChild(bubbleEl);
  bodyEl.appendChild(metaEl);
  msgEl.appendChild(avatarEl);
  msgEl.appendChild(bodyEl);
  messagesEl.appendChild(msgEl);

  return { msgEl, bubbleEl };
}

/* ── Typing indicator ───────────────────────── */
function showTyping() {
  const msgEl = document.createElement('div');
  msgEl.className = 'message ai';
  msgEl.id = 'typingMsg';

  const avatarEl = document.createElement('div');
  avatarEl.className = 'message-avatar ai-avatar';
  avatarEl.textContent = 'Æ';

  const bodyEl = document.createElement('div');
  bodyEl.className = 'message-body';

  const indicator = document.createElement('div');
  indicator.className = 'typing-indicator';
  indicator.innerHTML = '<span></span><span></span><span></span>';

  bodyEl.appendChild(indicator);
  msgEl.appendChild(avatarEl);
  msgEl.appendChild(bodyEl);
  messagesEl.appendChild(msgEl);
  scrollToBottom();
}

function hideTyping() {
  const el = document.getElementById('typingMsg');
  if (el) el.remove();
}

/* ── Format helpers ─────────────────────────── */
function formatContent(text) {
  let html = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  html = html.replace(/```(\w*)\n?([\s\S]*?)```/g, (_, lang, code) =>
    `<pre><code class="lang-${lang}">${code.trim()}</code></pre>`);
  html = html.replace(/`([^`]+)`/g, '<code>$1</code>');
  html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/\*(.*?)\*/g, '<em>$1</em>');
  html = html.replace(/^[-•]\s(.+)$/gm, '<li>$1</li>');
  html = html.replace(/(<li>.*<\/li>)/s, '<ul>$1</ul>');
  html = html.replace(/\n\n+/g, '</p><p>');
  html = html.replace(/\n/g, '<br>');
  if (!html.startsWith('<pre') && !html.startsWith('<ul')) {
    html = `<p>${html}</p>`;
  }
  return html;
}

function formatTime(date) {
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function scrollToBottom() {
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

/* ── Send message ───────────────────────────── */
async function sendMessage(text) {
  if (!text.trim() || state.isLoading) return;

  const session = currentSession();
  emptyState.classList.add('hidden');

  session.messages.push({ role: 'user', content: text });
  if (session.messages.length === 1) {
    session.title = text.slice(0, 42) + (text.length > 42 ? '…' : '');
  }
  saveToStorage();
  appendMessage('user', text);
  renderHistory();

  inputEl.value = '';
  inputEl.style.height = 'auto';
  sendBtn.disabled = true;
  state.isLoading = true;

  showTyping();
  scrollToBottom();

  try {
    const response = await fetch('http://localhost:3000/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: session.messages }),
    });

    hideTyping();

    if (!response.ok) {
      const err = await response.json().catch(() => ({ error: 'Unknown error' }));
      throw new Error(err.error || `Server error ${response.status}`);
    }

    const data = await response.json();
    session.messages.push({ role: 'assistant', content: data.text });
    saveToStorage();
    appendMessage('assistant', data.text);
    scrollToBottom();

  } catch (err) {
    hideTyping();
    const { bubbleEl } = appendMessage('assistant', `Error: ${err.message}`);
    bubbleEl.classList.add('error-bubble');
    scrollToBottom();
  } finally {
    state.isLoading = false;
    sendBtn.disabled = inputEl.value.trim() === '';
    inputEl.focus();
  }
}

/* ── Events ─────────────────────────────────── */
sendBtn.addEventListener('click', () => sendMessage(inputEl.value));

inputEl.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendMessage(inputEl.value);
  }
});

inputEl.addEventListener('input', () => {
  sendBtn.disabled = inputEl.value.trim() === '' || state.isLoading;
  inputEl.style.height = 'auto';
  inputEl.style.height = Math.min(inputEl.scrollHeight, 180) + 'px';
});

newChatBtn.addEventListener('click', () => newSession());

document.querySelectorAll('.suggestion-chip').forEach(chip => {
  chip.addEventListener('click', () => {
    const text = chip.dataset.text;
    inputEl.value = text;
    inputEl.dispatchEvent(new Event('input'));
    sendMessage(text);
  });
});