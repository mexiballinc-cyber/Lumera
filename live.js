import { db } from './firebase.js';
import { doc, getDoc, collection, getDocs, addDoc } from 'https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js';

const params = new URLSearchParams(window.location.search);
const liveId = params.get('id');
const lang = localStorage.getItem('lumera_lang') || 'es';
const $ = id => document.getElementById(id);

function getActiveProfileName() {
  try {
    const raw = localStorage.getItem('lumera_active_profile');
    if (!raw || raw === 'null') return 'Usuario';
    const parsed = JSON.parse(raw);
    return parsed?.name || 'Usuario';
  } catch (e) {
    return 'Usuario';
  }
}

const video = $('liveVideoPlayer');
const chatMessages = $('chatMessages');
const chatInput = $('chatInput');
const chatSendBtn = $('chatSendBtn');
const liveTitleDisplay = $('liveTitleDisplay');
const liveStatusBadge = $('liveStatusBadge');

let currentLive = null;

async function loadComments() {
  if (!liveId) return;
  try {
    const snap = await getDocs(collection(db, 'live_comments'));
    const items = snap.docs.map(d => d.data())
      .filter(c => c.liveId === liveId)
      .sort((a,b) => (a.createdAt || 0) - (b.createdAt || 0));

    if (!items.length) {
      chatMessages.innerHTML = '<p style="color:#888; font-size:0.85rem; margin:10px 0;">¡Sé el primero en comentar en vivo! 💬</p>';
      return;
    }

    chatMessages.replaceChildren();
    items.forEach(c => {
      const msg = document.createElement('div');
      msg.className = 'chat-msg';
      msg.innerHTML = `<span class="chat-author">${escapeHtml(c.profileName || 'Usuario')}</span><div>${escapeHtml(c.text || '')}</div>`;
      chatMessages.appendChild(msg);
    });

    chatMessages.scrollTop = chatMessages.scrollHeight;
  } catch (e) {
    chatMessages.textContent = 'No se pudieron cargar los comentarios del Live.';
  }
}

async function sendLiveComment() {
  const text = chatInput.value.trim();
  if (!text) return;

  chatSendBtn.disabled = true;
  try {
    await addDoc(collection(db, 'live_comments'), {
      liveId,
      profileName: getActiveProfileName(),
      text,
      createdAt: Date.now()
    });
    chatInput.value = '';
    await loadComments();
  } catch (e) {
    alert('Error al enviar mensaje en el Live.');
  } finally {
    chatSendBtn.disabled = false;
  }
}

async function initLive() {
  if (!liveId) {
    try {
      const snap = await getDocs(collection(db, 'lives'));
      if (!snap.empty) {
        location.href = `live.html?id=${snap.docs[0].id}`;
        return;
      }
    } catch {}
    alert('No hay eventos Live activos.');
    location.href = 'home.html';
    return;
  }

  try {
    const snap = await getDoc(doc(db, 'lives', liveId));
    if (!snap.exists()) {
      alert('Evento Live no encontrado.');
      location.href = 'home.html';
      return;
    }

    currentLive = snap.data();
    const title = currentLive.i18n?.[lang]?.title || currentLive.i18n?.es?.title || currentLive.title || 'Evento Live 🔴';
    if (liveTitleDisplay) liveTitleDisplay.textContent = title;
    document.title = `${title} — Lumera Live`;

    if (currentLive.videoUrl) {
      video.src = currentLive.videoUrl;
      video.play().catch(() => {});
    }

    video.onended = () => {
      if (liveStatusBadge) {
        liveStatusBadge.style.background = 'rgba(100,100,100,0.8)';
        liveStatusBadge.innerHTML = 'RETRANSMISIÓN';
      }
    };

    chatSendBtn.onclick = sendLiveComment;
    chatInput.onkeydown = (e) => { if (e.key === 'Enter') sendLiveComment(); };

    await loadComments();
    setInterval(loadComments, 5000);
  } catch (e) {
    console.error('Error iniciando Live:', e);
  }
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

initLive();
