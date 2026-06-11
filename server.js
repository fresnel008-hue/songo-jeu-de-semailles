const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = 8000;

app.use(cors());
app.use(express.json());
app.use(express.static(__dirname));

const dataDir = path.join(__dirname, 'data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir);

const gameStateFile = path.join(dataDir, 'game_state.json');
const historyFile = path.join(dataDir, 'history.json');
const playersFile = path.join(dataDir, 'players.json');
const chatFile = path.join(dataDir, 'chat.json');

function initGame() {
    return {
        pits: {1: [5,5,5,5,5,5,5], 2: [5,5,5,5,5,5,5]},
        scores: {1:0, 2:0},
        currentPlayer: 1,
        winner: null,
        gameOver: false
    };
}
function loadGameState() {
    if (!fs.existsSync(gameStateFile)) return initGame();
    return JSON.parse(fs.readFileSync(gameStateFile));
}
function saveGameState(state) {
    fs.writeFileSync(gameStateFile, JSON.stringify(state, null, 2));
}

app.get('/api/getState', (req, res) => { res.json({success: true, state: loadGameState()}); });
app.post('/api/reset', (req, res) => { saveGameState(initGame()); res.json({success: true}); });
app.post('/api/updateState', (req, res) => { saveGameState(req.body); res.json({success: true}); });

app.get('/api/heartbeat', (req, res) => {
    const pseudo = req.query.pseudo;
    if (!pseudo) return res.json({success: false});
    let players = fs.existsSync(playersFile) ? JSON.parse(fs.readFileSync(playersFile)) : {};
    players[pseudo] = Date.now();
    for (let p in players) if (Date.now() - players[p] > 15000) delete players[p];
    fs.writeFileSync(playersFile, JSON.stringify(players));
    res.json({success: true, players: Object.keys(players)});
});

app.post('/api/sendChat', (req, res) => {
    const {pseudo, message} = req.body;
    if (!pseudo || !message) return res.json({success: false});
    let chats = fs.existsSync(chatFile) ? JSON.parse(fs.readFileSync(chatFile)) : [];
    chats.push({pseudo, message, time: Date.now()});
    if (chats.length > 50) chats.shift();
    fs.writeFileSync(chatFile, JSON.stringify(chats));
    res.json({success: true});
});
app.get('/api/getChat', (req, res) => {
    let chats = fs.existsSync(chatFile) ? JSON.parse(fs.readFileSync(chatFile)) : [];
    res.json({success: true, messages: chats});
});

app.post('/api/saveHistory', (req, res) => {
    let history = fs.existsSync(historyFile) ? JSON.parse(fs.readFileSync(historyFile)) : [];
    history.unshift(req.body);
    if (history.length > 20) history.pop();
    fs.writeFileSync(historyFile, JSON.stringify(history));
    res.json({success: true});
});
app.get('/api/getHistory', (req, res) => {
    let history = fs.existsSync(historyFile) ? JSON.parse(fs.readFileSync(historyFile)) : [];
    res.json({success: true, history});
});

app.listen(PORT, () => console.log(`Serveur Songho sur http://localhost:${PORT}`));