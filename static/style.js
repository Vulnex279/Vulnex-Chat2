const socket = io();
let partner = null;
const me = document.body.dataset.user;
let typingTimeout;

// 1. VOICE NOTE LOGIC
let mediaRecorder;
let audioChunks = [];

function startRecording() {
    navigator.mediaDevices.getUserMedia({ audio: true }).then(stream => {
        mediaRecorder = new MediaRecorder(stream);
        mediaRecorder.start();
        audioChunks = [];
        mediaRecorder.ondataavailable = e => audioChunks.push(e.data);
        // Visual indicator
        document.getElementById('mic-btn').querySelector('svg').style.fill = '#ff5c5c';
    });
}

function stopRecording() {
    if (!mediaRecorder) return;
    mediaRecorder.stop();
    // Reset visual
    document.getElementById('mic-btn').querySelector('svg').style.fill = '#3390ec';
    mediaRecorder.onstop = () => {
        const blob = new Blob(audioChunks, { type: 'audio/webm' });
        const file = new File([blob], "voice_note.webm");
        uploadData(file, 'audio');
    };
}

// 2. UPLOAD LOGIC
function uploadFile() {
    const input = document.getElementById('file-up');
    if (input.files[0]) uploadData(input.files[0], 'file');
}

function uploadData(file, forcedType) {
    let formData = new FormData();
    formData.append('file', file);
    fetch('/upload', { method: 'POST', body: formData })
        .then(res => res.json())
        .then(data => {
            const type = forcedType === 'audio' ? 'audio' : data.type;
            socket.emit('private_message', { msg: data.url, sender: me, recipient: partner, type: type });
        });
}

// 3. CHAT LOGIC
function loadUsers() {
    fetch('/get_users').then(r => r.json()).then(users => {
        const term = document.getElementById('user-search').value.toLowerCase();
        const filtered = users.filter(u => u.username.toLowerCase().includes(term));
        document.getElementById('user-list').innerHTML = filtered.map(u => `
            <div class="user-item" onclick="startChat('${u.username}')">
                <div class="avatar">${u.username[0].toUpperCase()}</div>
                <div style="flex:1;">
                    <div style="font-weight:bold;">${u.username}</div>
                    <div style="font-size:0.75rem; color:#708499;">${u.online ? 'Online' : 'Offline'}</div>
                </div>
                <span class="dot ${u.online ? 'on' : ''}"></span>
            </div>
        `).join('');
    });
}
function searchUsers() { loadUsers(); }

function startChat(u) {
    partner = u;
    document.getElementById('active-user').innerText = u;
    document.getElementById('message-area').innerHTML = "";
    document.body.classList.add('mobile-active');
    socket.emit('join_private', {username: me, partner: u});
    fetch(`/get_history/${u}`).then(r => r.json()).then(data => data.forEach(renderMsg));
}
function closeChat() { document.body.classList.remove('mobile-active'); partner = null; }

function sendMessage() {
    const i = document.getElementById('msg-in');
    if(i.value.trim() && partner) {
        socket.emit('private_message', {msg: i.value, sender: me, recipient: partner, type: 'text'});
        i.value = "";
    }
}
document.getElementById('send-btn').onclick = sendMessage;
document.getElementById('msg-in').addEventListener("keypress", (e) => {
    if (e.key === "Enter") { e.preventDefault(); sendMessage(); }
    else if(partner) socket.emit('typing', {sender: me, recipient: partner});
});

function renderMsg(d) {
    const area = document.getElementById('message-area');
    const div = document.createElement('div');
    const isMe = d.sender === me;
    div.className = `bubble ${isMe ? 'sent' : 'received'}`;
    
    let content = d.message || d.msg;
    if(d.type === 'image') content = `<img src="${content}" style="max-width:100%; border-radius:10px; cursor:pointer;" onclick="showLightbox('${content}')">`;
    else if(d.type === 'audio') content = `<audio controls src="${content}" style="max-width:200px;"></audio>`;
    
    const time = new Date(d.timestamp * 1000).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'});
    const tick = d.seen === 1 ? 'color:#3390ec;' : 'color:#708499;';
    div.innerHTML = `${content} <span class="ts">${time} <span style="${tick}">${isMe ? '✔️✔️' : ''}</span></span>`;
    area.appendChild(div);
    area.scrollTop = area.scrollHeight;
    if(!isMe) document.getElementById('pop-sound').play().catch(()=>{});
}

function toggleEmoji() { document.getElementById('emoji-picker').classList.toggle('hidden'); }
document.querySelectorAll('#emoji-picker span').forEach(e => {
    e.onclick = () => { document.getElementById('msg-in').value += e.innerText; toggleEmoji(); }
});
function showLightbox(src) { document.getElementById('lightbox').style.display='flex'; document.getElementById('lb-img').src=src; }

socket.on('new_message', renderMsg);
socket.on('status_change', () => loadUsers());
socket.on('is_typing', d => {
    if(d.sender === partner) {
        const el = document.getElementById('typing-status');
        el.innerText = "typing...";
        clearTimeout(typingTimeout);
        typingTimeout = setTimeout(() => el.innerText = "", 2000);
    }
});
loadUsers();