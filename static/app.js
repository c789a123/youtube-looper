let player;
let isPlayerReady = false;
let currentVideoId = null;

let markingStart = null;
let activeLoop = null;
let loops = [];
let loopCheckerInterval;

// History State
let recentVideos = [];

// Edit Mode State
let editingLoopId = null;
let tuningPoint = 'start'; // 'start' or 'end'
let tempLoopState = null;

// DOM Elements
const urlInput = document.getElementById('url-input');
const loadBtn = document.getElementById('load-btn');
const statusOverlay = document.getElementById('status-overlay');
const btnPlayPause = document.getElementById('btn-play-pause');
const btnMark = document.getElementById('btn-mark');
const btnClear = document.getElementById('btn-clear');
const loopsList = document.getElementById('loops-list');
const videosList = document.getElementById('videos-list');

// YouTube API Ready callback
function onYouTubeIframeAPIReady() {
    loadHistoryFromAPI();
}

// Extract Video ID
function extractVideoId(url) {
    const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=)([^#\&\?]*).*/;
    const match = url.match(regExp);
    return (match && match[2].length === 11) ? match[2] : null;
}

loadBtn.addEventListener('click', () => {
    const url = urlInput.value.trim();
    if (!url) return;
    
    const videoId = extractVideoId(url);
    if (videoId) {
        loadVideo(videoId);
    } else {
        showStatus("Invalid YouTube URL");
    }
});

function loadVideo(videoId) {
    currentVideoId = videoId;
    markingStart = null;
    activeLoop = null;
    editingLoopId = null;
    btnMark.textContent = "Mark Start (A)";
    
    loops = [];
    renderLoops();
    renderHistory(); // Update active state on history list
    
    loadLoopsFromAPI(videoId);

    if (player) {
        player.loadVideoById(videoId);
        enableControls();
    } else {
        player = new YT.Player('player', {
            height: '100%',
            width: '100%',
            videoId: videoId,
            playerVars: {
                'playsinline': 1,
                'rel': 0,
                'modestbranding': 1,
                'origin': window.location.origin
            },
            events: {
                'onReady': onPlayerReady,
                'onStateChange': onPlayerStateChange
            }
        });
    }
}

function onPlayerReady(event) {
    isPlayerReady = true;
    enableControls();
    showStatus("Video Loaded");
    event.target.playVideo();
}

function onPlayerStateChange(event) {
    if (event.data == YT.PlayerState.PLAYING) {
        const title = player.getVideoData().title;
        addToHistory(currentVideoId, title);
        
        if (!loopCheckerInterval) {
            loopCheckerInterval = setInterval(checkLoop, 50);
        }
    } else if (event.data != YT.PlayerState.PLAYING && loopCheckerInterval) {
        clearInterval(loopCheckerInterval);
        loopCheckerInterval = null;
    }
}

function enableControls() {
    btnPlayPause.disabled = false;
    btnMark.disabled = (activeLoop !== null);
    btnClear.disabled = (activeLoop === null);
}

// Logic Functions
function togglePlayPause() {
    if (!isPlayerReady) return;
    const state = player.getPlayerState();
    if (state === YT.PlayerState.PLAYING) {
        player.pauseVideo();
        showStatus("Paused");
    } else {
        player.playVideo();
        showStatus("Playing");
    }
}

function handleMark() {
    if (!isPlayerReady) return;
    const currentTime = player.getCurrentTime();

    if (markingStart === null) {
        markingStart = currentTime;
        btnMark.textContent = "Mark End (B)";
        showStatus(`Marked Start: ${formatTime(currentTime)}`);
    } else {
        const end = currentTime;
        if (end > markingStart) {
            const newLoop = {
                id: Date.now().toString(),
                start: markingStart,
                end: end
            };
            loops.push(newLoop);
            saveLoopsToAPI();
            renderLoops();
            
            activateLoop(newLoop.id);
            showStatus(`Saved Loop: ${formatTime(markingStart)} - ${formatTime(end)}`);
        } else {
            showStatus("End time must be after start time");
        }
        
        markingStart = null;
        btnMark.textContent = "Mark Start (A)";
    }
}

function clearLoop() {
    if (activeLoop && player) {
        player.seekTo(activeLoop.end, true);
        player.playVideo();
    }
    activeLoop = null;
    showStatus("Looping Cleared");
    enableControls();
    renderLoops();
}

function checkLoop() {
    if (activeLoop && isPlayerReady) {
        const currentTime = player.getCurrentTime();
        if (currentTime >= activeLoop.end) {
            player.seekTo(activeLoop.start, true);
        }
    }
}

function activateLoop(id) {
    if (editingLoopId) return; 
    const loop = loops.find(l => l.id === id);
    if (loop) {
        activeLoop = loop;
        player.seekTo(loop.start, true);
        player.playVideo();
        showStatus(`Looping: ${formatTime(loop.start)} - ${formatTime(loop.end)}`);
        enableControls();
        renderLoops();
    }
}

// Edit Mode Logic
window.startEdit = function(id, event) {
    event.stopPropagation();
    const loop = loops.find(l => l.id === id);
    if (!loop) return;
    
    editingLoopId = id;
    tuningPoint = 'start';
    tempLoopState = { ...loop };
    
    player.pauseVideo();
    player.seekTo(tempLoopState.start, true);
    
    renderLoops();
};

window.setTuningPoint = function(point) {
    tuningPoint = point;
    const time = tuningPoint === 'start' ? tempLoopState.start : tempLoopState.end;
    player.pauseVideo();
    player.seekTo(time, true);
    renderLoops();
};

window.saveEdit = function() {
    const loopIndex = loops.findIndex(l => l.id === editingLoopId);
    if (loopIndex > -1) {
        if (tempLoopState.start >= tempLoopState.end) {
            showStatus("Start must be before End!");
            return;
        }
        loops[loopIndex] = { ...tempLoopState };
        saveLoopsToAPI();
        if (activeLoop && activeLoop.id === editingLoopId) {
            activeLoop = loops[loopIndex];
        }
    }
    editingLoopId = null;
    tempLoopState = null;
    renderLoops();
    showStatus("Loop Updated");
};

window.cancelEdit = function() {
    editingLoopId = null;
    tempLoopState = null;
    renderLoops();
};

window.deleteLoop = function(id, event) {
    event.stopPropagation();
    if (confirm("Are you sure you want to delete this loop?")) {
        loops = loops.filter(l => l.id !== id);
        saveLoopsToAPI();
        if (activeLoop && activeLoop.id === id) {
            clearLoop();
        } else {
            renderLoops();
        }
        showStatus("Loop Deleted");
    }
};

// API Interactions (Replaces LocalStorage)
async function saveLoopsToAPI() {
    if (!currentVideoId) return;
    try {
        await fetch(`/api/loops/${currentVideoId}`, {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify(loops)
        });
    } catch(e) {
        console.error("Failed to save loops:", e);
    }
}

async function loadLoopsFromAPI(videoId) {
    try {
        const res = await fetch(`/api/loops/${videoId}`);
        loops = await res.json();
        renderLoops();
    } catch(e) {
        console.error("Failed to load loops:", e);
    }
}

async function addToHistory(videoId, title) {
    if (!title) return;
    try {
        await fetch('/api/history', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({id: videoId, title: title})
        });
        await loadHistoryFromAPI();
    } catch(e) {
        console.error("Failed to save history:", e);
    }
}

async function loadHistoryFromAPI() {
    try {
        const res = await fetch('/api/history');
        recentVideos = await res.json();
        renderHistory();
    } catch(e) {
        console.error("Failed to load history:", e);
    }
}

// UI Helpers
function renderLoops() {
    loopsList.innerHTML = '';
    loops.forEach((loop, index) => {
        const li = document.createElement('li');
        li.className = 'loop-item';
        
        if (editingLoopId === loop.id) {
            li.classList.add('editing');
            li.innerHTML = `
                <div class="loop-title">Editing Loop ${index + 1}</div>
                <div class="loop-time">${formatTime(tempLoopState.start)} - ${formatTime(tempLoopState.end)}</div>
                <div class="edit-controls" onclick="event.stopPropagation()">
                    <p>Tuning: 
                        <label><input type="radio" name="tunePoint" value="start" ${tuningPoint === 'start' ? 'checked' : ''} onchange="setTuningPoint('start')"> Start</label> 
                        <label><input type="radio" name="tunePoint" value="end" ${tuningPoint === 'end' ? 'checked' : ''} onchange="setTuningPoint('end')"> End</label>
                    </p>
                    <p class="hint">Use &larr; / &rarr; keys to adjust by 0.1s</p>
                    <div class="edit-actions">
                        <button class="btn-save" onclick="saveEdit()">Confirm</button>
                        <button class="btn-cancel" onclick="cancelEdit()">Cancel</button>
                    </div>
                </div>
            `;
        } else {
            if (activeLoop && activeLoop.id === loop.id) {
                li.classList.add('active');
            }
            li.innerHTML = `
                <div class="loop-title">Loop ${index + 1}</div>
                <div class="loop-time">${formatTime(loop.start)} - ${formatTime(loop.end)}</div>
                <div class="loop-actions">
                    <button class="action-btn delete-btn" onclick="deleteLoop('${loop.id}', event)">Delete</button>
                    <button class="action-btn edit-btn" onclick="startEdit('${loop.id}', event)">Edit</button>
                </div>
            `;
            li.onclick = () => activateLoop(loop.id);
        }
        
        loopsList.appendChild(li);
    });
}

function renderHistory() {
    videosList.innerHTML = '';
    recentVideos.forEach(v => {
        const li = document.createElement('li');
        li.className = 'video-item';
        if (currentVideoId === v.id) {
            li.classList.add('active');
        }
        li.innerHTML = `<div class="video-title">${v.title}</div>`;
        li.onclick = () => {
            urlInput.value = `https://youtube.com/watch?v=${v.id}`;
            loadVideo(v.id);
        };
        videosList.appendChild(li);
    });
}

function showStatus(msg) {
    statusOverlay.textContent = msg;
    statusOverlay.style.opacity = '1';
    
    if (window.statusTimeout) clearTimeout(window.statusTimeout);
    window.statusTimeout = setTimeout(() => {
        statusOverlay.style.opacity = '0';
    }, 2000);
}

function formatTime(seconds) {
    const min = Math.floor(seconds / 60);
    const sec = Math.floor(seconds % 60);
    const ms = Math.floor((seconds % 1) * 10);
    return `${min.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}.${ms}`;
}

// Event Listeners for Buttons
btnPlayPause.addEventListener('click', togglePlayPause);
btnMark.addEventListener('click', handleMark);
btnClear.addEventListener('click', clearLoop);

// Keyboard Shortcuts
document.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' && e.target.type !== 'radio') return;
    
    if (editingLoopId) {
        if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
            e.preventDefault();
            const delta = e.code === 'ArrowRight' ? 0.1 : -0.1;
            tempLoopState[tuningPoint] += delta;
            if (tempLoopState[tuningPoint] < 0) tempLoopState[tuningPoint] = 0;
            
            player.pauseVideo();
            player.seekTo(tempLoopState[tuningPoint], true);
            renderLoops();
            return;
        } else if (e.code === 'Enter') {
            saveEdit();
            return;
        } else if (e.code === 'Escape') {
            cancelEdit();
            return;
        }
    }
    
    if (e.code === 'Space') {
        e.preventDefault();
        togglePlayPause();
    } else if (e.code === 'KeyM') {
        e.preventDefault();
        if (!btnMark.disabled) {
            handleMark();
        }
    } else if (e.code === 'Escape') {
        e.preventDefault();
        if (!btnClear.disabled) {
            clearLoop();
        }
    }
});
