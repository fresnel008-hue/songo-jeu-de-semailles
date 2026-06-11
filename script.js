let mode = null;
let pseudo = '';
let playerId = null;
let pollingInterval = null;
let chatInterval = null;

let gameState = {
    pits: {1: [], 2: []},
    scores: {1: 0, 2: 0},
    currentPlayer: 1,
    winner: null,
    gameOver: false
};

// DOM elements
const modeSelectionDiv = document.getElementById('modeSelection');
const gameAreaDiv = document.getElementById('gameArea');
const btnLocal = document.getElementById('btnLocal');
const btnOnline = document.getElementById('btnOnline');
const backToMenu = document.getElementById('backToMenu');
const resetBtn = document.getElementById('reset');
const gameStatusDiv = document.getElementById('game-status');
const score1Span = document.getElementById('score1');
const score2Span = document.getElementById('score2');
const boardTop = document.getElementById('board-top');
const boardBottom = document.getElementById('board-bottom');
const chatArea = document.getElementById('onlinePanels');
const pseudoInput = document.getElementById('pseudoInput');
const helpDiv = document.getElementById('helpMessages');
const historyList = document.getElementById('historyList');
const clearHistoryBtn = document.getElementById('clearHistory');
const themeToggle = document.getElementById('themeToggle');

// ========== AIDE ==========
function showHelpMessage(msg) {
    helpDiv.innerHTML = `<strong>Aide :</strong> ${msg}`;
    setTimeout(() => updateHelpMessage(), 4000);
}

function updateHelpMessage() {
    if (!gameState) return;
    let msg = '';
    const p = gameState.currentPlayer;
    const isMyTurn = (mode === 'local') || (mode === 'online' && p == playerId);
    if (!isMyTurn && !gameState.winner) msg = 'Attendez votre tour.';
    else if (gameState.winner) msg = 'Partie terminée. Nouvelle partie disponible.';
    else {
        msg = 'Choisissez une case non vide. Capture possible si dernière case adverse = 2,3,4 graines.';
        const totalSeeds = gameState.pits[1].reduce((a,b)=>a+b,0) + gameState.pits[2].reduce((a,b)=>a+b,0);
        if (totalSeeds < 10) msg += ' Moins de 10 graines sur le plateau, fin imminente.';
        const opponent = p === 1 ? 2 : 1;
        const opponentEmpty = gameState.pits[opponent].every(v => v === 0);
        if (opponentEmpty) msg += ' Solidarité : donnez au moins 7 graines à l\'adversaire.';
    }
    helpDiv.innerHTML = `<strong>Aide :</strong> ${msg}`;
}

// ========== AFFICHAGE PLATEAU ==========
function renderBoard() {
    boardTop.innerHTML = '';
    boardBottom.innerHTML = '';
    // Joueur 2 (haut)
    for (let i = 0; i < 7; i++) {
        const cell = document.createElement('div');
        cell.className = 'cell';
        cell.textContent = gameState.pits[2][i];
        const active = (mode === 'local' && !gameState.winner && gameState.currentPlayer === 2) ||
                       (mode === 'online' && !gameState.winner && gameState.currentPlayer == playerId && playerId == 2);
        if (!active) cell.classList.add('disabled');
        cell.onclick = () => {
            if ((mode === 'local' && gameState.currentPlayer === 2) ||
                (mode === 'online' && gameState.currentPlayer == playerId && playerId == 2))
                playMove(2, i);
        };
        boardTop.appendChild(cell);
    }
    // Joueur 1 (bas)
    for (let i = 0; i < 7; i++) {
        const cell = document.createElement('div');
        cell.className = 'cell';
        cell.textContent = gameState.pits[1][i];
        const active = (mode === 'local' && !gameState.winner && gameState.currentPlayer === 1) ||
                       (mode === 'online' && !gameState.winner && gameState.currentPlayer == playerId && playerId == 1);
        if (!active) cell.classList.add('disabled');
        cell.onclick = () => {
            if ((mode === 'local' && gameState.currentPlayer === 1) ||
                (mode === 'online' && gameState.currentPlayer == playerId && playerId == 1))
                playMove(1, i);
        };
        boardBottom.appendChild(cell);
    }
    // Greniers
    let granLeft = document.getElementById('granary-left');
    let granRight = document.getElementById('granary-right');
    if (!granLeft) {
        const boardDiv = document.querySelector('.board');
        granLeft = document.createElement('div');
        granLeft.id = 'granary-left';
        granLeft.className = 'cell granary';
        granRight = document.createElement('div');
        granRight.id = 'granary-right';
        granRight.className = 'cell granary';
        boardDiv.insertBefore(granLeft, boardDiv.firstChild);
        boardDiv.appendChild(granRight);
    }
    granLeft.textContent = 'G ' + gameState.scores[1];
    granRight.textContent = 'G ' + gameState.scores[2];
    score1Span.textContent = gameState.scores[1];
    score2Span.textContent = gameState.scores[2];
    if (gameState.winner) {
        gameStatusDiv.textContent = gameState.winner === 'draw' ? 'Match nul' : `Victoire Joueur ${gameState.winner}`;
    } else {
        let txt = `Tour du Joueur ${gameState.currentPlayer}`;
        if (mode === 'online') txt += (gameState.currentPlayer == playerId) ? ' (vous)' : ' (adversaire)';
        gameStatusDiv.textContent = txt;
    }
}

// ========== LOGIQUE METIER ==========
function isValidMove(state, player, hole) {
    if (state.gameOver) return {ok: false, reason: "Partie terminée"};
    if (state.currentPlayer !== player) return {ok: false, reason: "Ce n'est pas votre tour"};
    if (state.pits[player][hole] === 0) return {ok: false, reason: "Case vide"};
    const temp = JSON.parse(JSON.stringify(state));
    const result = applyMove(temp, player, hole, true);
    if (result.emptyOpponent) return {ok: false, reason: "Ce coup vide le camp adverse (interdit)"};
    return {ok: true};
}

function applyMove(state, player, hole, isSimulation = false) {
    const opponent = player === 1 ? 2 : 1;
    let seeds = state.pits[player][hole];
    if (seeds === 0) return {emptyOpponent: false};
    state.pits[player][hole] = 0;
    let currentPlayer = player, currentIdx = hole, steps = 0, lastPitPlayer = null, lastPitIndex = null, fullCycles = 0;
    while (seeds > 0) {
        if (currentPlayer === player) {
            if (currentIdx > 0) currentIdx--;
            else { currentPlayer = opponent; currentIdx = 0; fullCycles++; continue; }
        } else {
            if (currentIdx < 6) currentIdx++;
            else { currentPlayer = player; currentIdx = 6; continue; }
        }
        state.pits[currentPlayer][currentIdx]++;
        seeds--; steps++;
        if (seeds === 0) { lastPitPlayer = currentPlayer; lastPitIndex = currentIdx; }
    }
    let captured = 0, emptyOpponent = false;
    if (lastPitPlayer === opponent && !isSimulation) {
        const finalCount = state.pits[opponent][lastPitIndex];
        const isFirst = (lastPitIndex === 0);
        const fullCycleDone = (steps >= 14);
        if (!(isFirst && fullCycleDone)) {
            if (finalCount >= 2 && finalCount <= 4) {
                captured = finalCount;
                state.pits[opponent][lastPitIndex] = 0;
                let idx = lastPitIndex - 1;
                while (idx >= 0) {
                    const cnt = state.pits[opponent][idx];
                    if (cnt >= 2 && cnt <= 4) { captured += cnt; state.pits[opponent][idx] = 0; idx--; }
                    else break;
                }
            }
        }
        state.scores[player] += captured;
    }
    const opponentTotal = state.pits[opponent].reduce((a,b)=>a+b,0);
    if (opponentTotal === 0 && captured > 0) {
        emptyOpponent = true;
        if (!isSimulation) state.scores[player] -= captured;
    }
    if (!isSimulation && !emptyOpponent) state.currentPlayer = opponent;
    const totalSeeds = state.pits[1].reduce((a,b)=>a+b,0) + state.pits[2].reduce((a,b)=>a+b,0);
    if (state.scores[player] >= 40) { state.winner = player; state.gameOver = true; }
    else if (state.scores[opponent] >= 40) { state.winner = opponent; state.gameOver = true; }
    else if (totalSeeds < 10) {
        state.scores[1] += state.pits[1].reduce((a,b)=>a+b,0);
        state.scores[2] += state.pits[2].reduce((a,b)=>a+b,0);
        state.pits[1] = [0,0,0,0,0,0,0]; state.pits[2] = [0,0,0,0,0,0,0];
        if (state.scores[1] >= 40) state.winner = 1;
        else if (state.scores[2] >= 40) state.winner = 2;
        else if (state.scores[1] > state.scores[2]) state.winner = 1;
        else if (state.scores[2] > state.scores[1]) state.winner = 2;
        else state.winner = 'draw';
        state.gameOver = true;
    }
    return {emptyOpponent, captured};
}

async function playMove(player, hole) {
    if (gameState.gameOver) { showHelpMessage("Partie terminée."); return; }
    const valid = isValidMove(gameState, player, hole);
    if (!valid.ok) { showHelpMessage(valid.reason); return; }
    const result = applyMove(gameState, player, hole, false);
    if (result.emptyOpponent) { showHelpMessage("Coup interdit : vide l'adversaire."); return; }
    renderBoard();
    updateHelpMessage();
    if (mode === 'online') await sendGameStateToServer();
    else saveLocalHistory();
}

// ========== MODE LOCAL ==========
function initLocalGame() {
    gameState = { pits: {1: [5,5,5,5,5,5,5], 2: [5,5,5,5,5,5,5]}, scores: {1:0,2:0}, currentPlayer:1, winner:null, gameOver:false };
    renderBoard();
    updateHelpMessage();
    loadLocalHistory();
}
function saveLocalHistory() {
    if (gameState.winner) {
        let history = JSON.parse(localStorage.getItem('songo_history') || '[]');
        history.unshift({ date: new Date().toLocaleString(), mode: 'local', winner: gameState.winner, score1: gameState.scores[1], score2: gameState.scores[2] });
        if (history.length > 15) history.pop();
        localStorage.setItem('songo_history', JSON.stringify(history));
        displayHistory(history);
    }
}
function loadLocalHistory() { displayHistory(JSON.parse(localStorage.getItem('songo_history') || '[]')); }
function displayHistory(history) {
    historyList.innerHTML = '';
    history.forEach(h => { let li = document.createElement('li'); li.textContent = `${h.date} - ${h.mode} - Vainqueur: ${h.winner} (${h.score1}-${h.score2})`; historyList.appendChild(li); });
}

// ========== MODE EN LIGNE (AJAX) ==========
async function startOnline() {
    playerId = prompt("Joueur 1 ou 2 ? (1/2)", "1");
    if (playerId !== '1' && playerId !== '2') { alert("Invalide"); return; }
    await fetch(`/api/heartbeat?pseudo=${pseudo}`);
    startGamePolling();
    startChatPolling();
    startPlayersPolling();
    loadOnlineHistory();
    await fetch('/api/reset', {method: 'POST'});
    await fetchGameState();
}
async function fetchGameState() {
    const resp = await fetch('/api/getState');
    const data = await resp.json();
    if (data.success) { gameState = data.state; renderBoard(); updateHelpMessage(); }
}
async function sendGameStateToServer() {
    await fetch('/api/updateState', {method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(gameState)});
}
function startGamePolling() { if(pollingInterval) clearInterval(pollingInterval); pollingInterval = setInterval(fetchGameState, 1500); }

// CHAT
async function sendChatMessage() {
    const input = document.getElementById('chatInput');
    const msg = input.value.trim();
    if (!msg) return;
    await fetch('/api/sendChat', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({pseudo, message: msg})
    });
    input.value = '';
}
async function fetchChat() {
    const resp = await fetch('/api/getChat');
    const data = await resp.json();
    if (data.success) {
        const container = document.getElementById('chatMessages');
        container.innerHTML = data.messages.map(m => `<strong>${m.pseudo}:</strong> ${m.message}`).join('<br>');
        container.scrollTop = container.scrollHeight;
    }
}
function startChatPolling() {
    fetchChat();
    if(chatInterval) clearInterval(chatInterval);
    chatInterval = setInterval(fetchChat, 2000);
}

// JOUEURS EN LIGNE
async function fetchPlayers() {
    const resp = await fetch(`/api/heartbeat?pseudo=${pseudo}`);
    const data = await resp.json();
    if (data.success) {
        const list = document.getElementById('playersList');
        list.innerHTML = '';
        data.players.forEach(p => {
            const li = document.createElement('li');
            li.textContent = p === pseudo ? `${p} (vous)` : p;
            if (p !== pseudo) li.onclick = () => alert(`Défi à ${p} (option à venir)`);
            list.appendChild(li);
        });
    }
}
function startPlayersPolling() { fetchPlayers(); setInterval(fetchPlayers, 5000); }

async function loadOnlineHistory() {
    const resp = await fetch('/api/getHistory');
    const data = await resp.json();
    if (data.success) displayHistory(data.history);
}

// ========== INITIALISATION & EVENEMENTS ==========
btnLocal.onclick = () => {
    if (!pseudoInput.value.trim()) { alert("Entrez un pseudo"); return; }
    pseudo = pseudoInput.value.trim(); mode = 'local';
    modeSelectionDiv.style.display = 'none'; gameAreaDiv.style.display = 'block'; chatArea.style.display = 'none';
    initLocalGame();
    resetBtn.onclick = () => initLocalGame();
};

btnOnline.onclick = () => {
    if (!pseudoInput.value.trim()) { alert("Entrez un pseudo"); return; }
    pseudo = pseudoInput.value.trim(); mode = 'online';
    modeSelectionDiv.style.display = 'none'; gameAreaDiv.style.display = 'block'; chatArea.style.display = 'flex';
    startOnline();
    resetBtn.onclick = () => fetch('/api/reset', {method: 'POST'}).then(() => fetchGameState());
};

backToMenu.onclick = () => {
    modeSelectionDiv.style.display = 'block'; gameAreaDiv.style.display = 'none';
    if (pollingInterval) clearInterval(pollingInterval);
    if (chatInterval) clearInterval(chatInterval);
    mode = null;
};

clearHistoryBtn.onclick = () => {
    if (mode === 'local') { localStorage.removeItem('songo_history'); loadLocalHistory(); }
    else alert("Non implémenté en ligne");
};

themeToggle.onclick = () => {
    document.body.classList.toggle('dark');
    themeToggle.textContent = document.body.classList.contains('dark') ? 'Mode clair' : 'Mode sombre';
};

// Attachement des événements du chat (après chargement DOM)
document.addEventListener('DOMContentLoaded', () => {
    const chatSend = document.getElementById('chatSend');
    const chatInput = document.getElementById('chatInput');
    if (chatSend) chatSend.addEventListener('click', sendChatMessage);
    if (chatInput) chatInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') sendChatMessage(); });
});

loadLocalHistory();