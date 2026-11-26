const API_BASE = '';
const WS_NAMESPACE_MAIN = '/main';
const WS_NAMESPACE_ADMIN = '/admin';
const WS_NAMESPACE_COMMANDS = '/commands';

let socketMain = null;
let socketAdmin = null;
let socketCommands = null;
let botState = {};

// Connect to Socket.IO namespaces
function connectSockets() {
    // Main namespace
    socketMain = io(WS_NAMESPACE_MAIN, {
        transports: ['websocket', 'polling'],
    });

    socketMain.on('connect', () => {
        console.log('Connected to main namespace');
        updateConnectionStatus(true);
        requestStatus();
    });

    socketMain.on('disconnect', () => {
        console.log('Disconnected from main namespace');
        updateConnectionStatus(false);
        setTimeout(connectSockets, 2000);
    });

    socketMain.on('status_update', (data) => {
        botState = data;
        updateStatusDisplay(data);
    });

    socketMain.on('players_update', (data) => {
        renderPlayers(data.players || []);
    });

    socketMain.on('features_update', (data) => {
        renderFeatures(data.features || {});
    });

    socketMain.on('chat_message', (data) => {
        appendChatMessage(data.from || 'system', data.message || '');
    });

    socketMain.on('memory_update', (data) => {
        renderMemory(data);
    });

    socketMain.on('error', (data) => {
        console.error('Socket error:', data);
        appendChatMessage('system', `Error: ${data.message || 'unknown error'}`);
    });

    // Admin namespace
    socketAdmin = io(WS_NAMESPACE_ADMIN, {
        transports: ['websocket', 'polling'],
    });

    socketAdmin.on('connect', () => {
        console.log('Connected to admin namespace');
    });

    socketAdmin.on('disconnect', () => {
        console.log('Disconnected from admin namespace');
    });

    // Commands namespace
    socketCommands = io(WS_NAMESPACE_COMMANDS, {
        transports: ['websocket', 'polling'],
    });

    socketCommands.on('connect', () => {
        console.log('Connected to commands namespace');
    });

    socketCommands.on('disconnect', () => {
        console.log('Disconnected from commands namespace');
    });

    socketCommands.on('command_result', (data) => {
        appendChatMessage('system', `Command result: ${data.result || data.error || 'done'}`);
    });
}

function updateConnectionStatus(connected) {
    const dot = document.querySelector('#connectionStatus .dot');
    const text = document.getElementById('connectionText');
    if (connected) {
        dot.classList.add('connected');
        text.textContent = 'Connected';
    } else {
        dot.classList.remove('connected');
        text.textContent = 'Disconnected';
    }
}

// REST API helpers
async function apiGet(path) {
    const res = await fetch(`${API_BASE}${path}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

async function apiPost(path, body = {}) {
    const res = await fetch(`${API_BASE}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

async function requestStatus() {
    try {
        const [status, players, features] = await Promise.all([
            apiGet('/api/status'),
            apiGet('/api/players'),
            apiGet('/api/features'),
        ]);
        botState = status;
        updateStatusDisplay(status);
        renderPlayers(players.players || []);
        renderFeatures(features.features || {});
    } catch (err) {
        console.error('Failed to fetch status:', err);
    }
}

function updateStatusDisplay(status) {
    document.getElementById('stateValue').textContent = status.state || '-';
    document.getElementById('usernameValue').textContent = status.username || '-';
    document.getElementById('positionValue').textContent =
        status.position ? `${Math.round(status.position.x)}, ${Math.round(status.position.y)}, ${Math.round(status.position.z)}` : '-';
    document.getElementById('healthValue').textContent = status.health != null ? status.health : '-';
    document.getElementById('foodValue').textContent = status.food != null ? status.food : '-';
    document.getElementById('uptimeValue').textContent = status.uptime != null ? `${status.uptime}s` : '-';
    const indicator = document.getElementById('statusIndicator');
    indicator.textContent = status.state || 'Disconnected';
}

function renderPlayers(players) {
    const container = document.getElementById('playersList');
    if (!players || players.length === 0) {
        container.innerHTML = '<div style="color: var(--muted); font-size: 0.9rem;">No players found</div>';
        return;
    }
    container.innerHTML = players.map(p => `
        <div class="player-card">
            <div>
                <div style="font-weight: 600;">${p.username || 'Unknown'}</div>
                <div style="font-size: 0.8rem; color: var(--muted);">${p.health != null ? `HP: ${p.health}` : ''} ${p.distance != null ? `• ${Math.round(p.distance)}m` : ''}</div>
            </div>
            <div>
                ${p.distance != null && p.distance < 5 ? '<span style="color: var(--success);">● Nearby</span>' : ''}
            </div>
        </div>
    `).join('');
}

function renderFeatures(features) {
    const container = document.getElementById('featuresList');
    const entries = Object.entries(features || {});
    if (entries.length === 0) {
        container.innerHTML = '<div style="color: var(--muted); font-size: 0.9rem;">No features found</div>';
        return;
    }
    container.innerHTML = entries.map(([name, enabled]) => `
        <div class="feature-card">
            <div class="toggle-label">${name.replace(/([A-Z])/g, ' $1').trim()}</div>
            <label class="toggle-switch">
                <input type="checkbox" ${enabled ? 'checked' : ''} onchange="toggleFeature('${name}', this.checked)">
                <span class="slider"></span>
            </label>
        </div>
    `).join('');
}

function renderMemory(data) {
    const factsContainer = document.getElementById('memoryFacts');
    const rulesContainer = document.getElementById('memoryRules');

    const facts = data.facts || [];
    const rules = data.rules || [];

    if (facts.length === 0) {
        factsContainer.innerHTML = '<div style="color: var(--muted); font-size: 0.9rem;">No facts stored</div>';
    } else {
        factsContainer.innerHTML = facts.map(f => `
            <div class="fact-card">
                <div><strong>${f.key || 'key'}:</strong> ${f.value || ''}</div>
            </div>
        `).join('');
    }

    if (rules.length === 0) {
        rulesContainer.innerHTML = '<div style="color: var(--muted); font-size: 0.9rem;">No rules stored</div>';
    } else {
        rulesContainer.innerHTML = rules.map(r => `
            <div class="rule-card">
                <div>${r}</div>
            </div>
        `).join('');
    }
}

// Chat
function appendChatMessage(from, message) {
    const container = document.getElementById('chatMessages');
    const div = document.createElement('div');
    div.className = 'chat-msg';
    div.innerHTML = `<span class="from">${escapeHtml(from)}:</span> ${escapeHtml(message)}`;
    container.appendChild(div);
    container.scrollTop = container.scrollHeight;
}

function sendChatMessage() {
    const input = document.getElementById('chatInput');
    const text = input.value.trim();
    if (!text || !socketMain) return;
    socketMain.emit('chat_message', { message: text });
    appendChatMessage('you', text);
    input.value = '';
}

document.getElementById('chatInput')?.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') sendChatMessage();
});

// Navigation
function showSection(name) {
    document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    document.getElementById(name).classList.add('active');
    document.querySelector(`button[onclick="showSection('${name}')"]`)?.classList.add('active');
}

// Quick actions
function sendQuickCommand() {
    const input = document.getElementById('quickCommand');
    const text = input.value.trim();
    if (!text) return;
    apiPost('/api/chat', { message: text }).then(() => {
        input.value = '';
        requestStatus();
    }).catch(err => {
        appendChatMessage('system', `Failed to send: ${err.message}`);
    });
}

function executeCommand() {
    const input = document.getElementById('execCommand');
    const text = input.value.trim();
    if (!text || !socketCommands) return;
    socketCommands.emit('execute_command', { command: text });
    appendChatMessage('system', `Executing: ${text}`);
    input.value = '';
}

function toggleFeature(name, checked) {
    if (checked === undefined) {
        // Toggle current state
        const el = document.querySelector(`input[onchange*="${name}"]`);
        checked = el ? !el.checked : true;
    }
    if (socketMain) {
        socketMain.emit('toggle_feature', { feature: name, enabled: checked });
    }
    apiPost('/api/features/toggle', { feature: name, enabled: checked }).catch(err => {
        console.error('Failed to toggle feature:', err);
    });
}

// Memory
async function loadMemory() {
    try {
        const data = await apiGet('/api/memory');
        renderMemory(data);
    } catch (err) {
        console.error('Failed to load memory:', err);
    }
}

function addFact() {
    const keyInput = document.getElementById('factKey');
    const valueInput = document.getElementById('factValue');
    const key = keyInput.value.trim();
    const value = valueInput.value.trim();
    if (!key || !value) return;
    apiPost('/api/memory/facts', { key, value }).then(() => {
        keyInput.value = '';
        valueInput.value = '';
        loadMemory();
    }).catch(err => {
        appendChatMessage('system', `Failed to add fact: ${err.message}`);
    });
}

function addRule() {
    const input = document.getElementById('ruleInput');
    const rule = input.value.trim();
    if (!rule) return;
    apiPost('/api/memory/rules', { rule }).then(() => {
        input.value = '';
        loadMemory();
    }).catch(err => {
        appendChatMessage('system', `Failed to add rule: ${err.message}`);
    });
}

// Escape HTML
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// Initialize
connectSockets();
requestStatus();
setInterval(requestStatus, 5000);
