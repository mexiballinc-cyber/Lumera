import { db } from './firebase.js';
import { doc, getDoc, addDoc, collection, getDocs, deleteDoc } from 'https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js';
import { getLanguage, t, applyTranslations } from './i18n.js';

const params = new URLSearchParams(location.search);
const mediaId = params.get('id');
const language = getLanguage();
const $ = (id) => document.getElementById(id);

const TYPE_LABELS = {
  es: { movie: 'Película', series: 'Serie' },
  en: { movie: 'Movie', series: 'Series' },
  pt: { movie: 'Filme', series: 'Série' },
  fr: { movie: 'Film', series: 'Série' }
};

const PARTICIPANTS_LABELS = {
  es: { cast: 'Reparto y Participantes', director: 'Dirección', more: 'Leer más', less: 'Leer menos' },
  en: { cast: 'Cast & Participants', director: 'Director', more: 'Read more', less: 'Read less' },
  pt: { cast: 'Elenco e Participantes', director: 'Direção', more: 'Ler mais', less: 'Ler menos' },
  fr: { cast: 'Casting et Participants', director: 'Réalisation', more: 'Lire la suite', less: 'Lire moins' }
};

function textFor(item, key) {
  return item.i18n?.[language]?.[key] || item.i18n?.es?.[key] || item[key] || '';
}

function trailerOf(item) {
  if (!item) return '';
  const lang = language || 'es';
  if (typeof item.trailers === 'string' && item.trailers.trim()) return item.trailers.trim();
  if (typeof item.trailer === 'string' && item.trailer.trim()) return item.trailer.trim();
  if (typeof item.trailerUrl === 'string' && item.trailerUrl.trim()) return item.trailerUrl.trim();
  return item.trailers?.[lang]
      || item.i18n?.[lang]?.trailer
      || item.trailers?.es
      || item.i18n?.es?.trailer
      || item.sources?.trailer
      || '';
}

function showError(message) {
  $('detailsError').textContent = message;
  $('detailsError').hidden = false;
  $('mediaTitle').textContent = t('detailsUnavailable');
}

async function loadMediaDetails() {
  applyTranslations();
  if (!mediaId) return showError(t('missingMedia'));
  try {
    const snapshot = await getDoc(doc(db, 'content', mediaId));
    if (!snapshot.exists()) return showError(t('missingMedia'));
    const media = snapshot.data();
    const banner = media.images?.banner || media.banner || media.images?.poster || media.poster || '';
    if (banner) $('detailsHero').style.backgroundImage = `url("${banner.replace(/["\\]/g, '')}")`;
    
    $('mediaTitle').textContent = textFor(media, 'title') || t('untitled');
    $('mediaYear').textContent = media.year || '';
    $('mediaAge').textContent = media.ageRating ? `${media.ageRating}+` : '';
    $('mediaType').textContent = TYPE_LABELS[language]?.[media.type] || media.type || '';

    const synopsisEl = $('mediaSynopsis');
    const synopsisText = textFor(media, 'synopsis') || t('noDescription');
    synopsisEl.textContent = synopsisText;
    setupSynopsisToggle(synopsisEl, synopsisText);

    document.title = `${$('mediaTitle').textContent} — Lumera`;

    const mainPlayBtn = $('mainPlayBtn');
    mainPlayBtn.hidden = false;

    // BOTÓN VER TRÁILER
    const trailerUrl = trailerOf(media);
    const trailerBtn = $('trailerBtn');
    if (trailerBtn) {
      if (trailerUrl) {
        trailerBtn.hidden = false;
        trailerBtn.onclick = () => {
          location.href = `play.html?id=${encodeURIComponent(mediaId)}&trailer=true`;
        };
      } else {
        trailerBtn.hidden = true;
      }
    }

    // BOTÓN GRANDOTE ARRIBA EN EL HERO
    if (media.type === 'movie') {
      mainPlayBtn.onclick = () => {
        location.href = `play.html?id=${encodeURIComponent(mediaId)}&type=movie`;
      };
      $('episodesSection').hidden = true;
    } else {
      mainPlayBtn.onclick = () => {
        const firstSeason = media.seasons?.[0];
        const firstEp = firstSeason?.episodes?.[0];
        const epNum = firstEp?.episodeNumber || 1;
        const seasonNum = firstSeason?.seasonNumber || 1;
        location.href = `play.html?id=${encodeURIComponent(mediaId)}&ep=${epNum}&season=${seasonNum}`;
      };
      $('episodesSection').hidden = false;
      renderEpisodes(media);
    }

    // SECCIÓN DESTACADA DE PARTICIPANTES/REPARTO Y OPINIONES ABAJO
    renderParticipants(media);
    setupReviewsSection();

  } catch (error) {
    console.error('No se cargaron detalles:', error);
    showError(t('detailsLoadError'));
  }
}

function setupSynopsisToggle(synopsisEl, text) {
  const prevBtn = $('synopsisToggleBtn');
  if (prevBtn) prevBtn.remove();
  synopsisEl.classList.remove('is-clamped');

  if (!text || text.length < 150) return;

  synopsisEl.classList.add('is-clamped');
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.id = 'synopsisToggleBtn';
  btn.className = 'synopsis-toggle-btn';
  btn.textContent = PARTICIPANTS_LABELS[language]?.more || 'Leer más';

  btn.addEventListener('click', () => {
    const clamped = synopsisEl.classList.toggle('is-clamped');
    btn.textContent = clamped
      ? (PARTICIPANTS_LABELS[language]?.more || 'Leer más')
      : (PARTICIPANTS_LABELS[language]?.less || 'Leer menos');
  });

  synopsisEl.insertAdjacentElement('afterend', btn);
}

function renderEpisodes(media) {
  const container = $('episodesContainer');
  container.replaceChildren();
  (media.seasons || []).forEach((season, seasonIndex) => {
    const section = document.createElement('section');
    section.className = 'details-season';
    const heading = document.createElement('h3');
    heading.textContent = season.i18n?.[language]?.title || season.i18n?.es?.title || season.title || `${t('season')} ${season.seasonNumber || seasonIndex + 1}`;
    section.appendChild(heading);

    (season.episodes || []).forEach((episode) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'episode-card';
      const label = document.createElement('strong');
      label.textContent = `E${episode.episodeNumber}: ${episode.i18n?.[language]?.title || episode.i18n?.es?.title || episode.title || ''}`;
      const play = document.createElement('span');
      play.setAttribute('aria-hidden', 'true');
      play.textContent = '▶';
      button.append(label, play);
      button.addEventListener('click', () => {
        location.href = `play.html?id=${encodeURIComponent(mediaId)}&ep=${episode.episodeNumber}&season=${season.seasonNumber || seasonIndex + 1}`;
      });
      section.appendChild(button);
    });
    container.appendChild(section);
  });

  if (!container.childElementCount) {
    const empty = document.createElement('p');
    empty.className = 'details-state';
    empty.textContent = t('noEpisodes');
    container.appendChild(empty);
  }
}

function renderParticipants(media) {
  let participantsSection = $('participantsSection');
  if (!participantsSection) {
    participantsSection = document.createElement('section');
    participantsSection.id = 'participantsSection';
    participantsSection.className = 'participants-block';
    const parent = $('episodesSection')?.parentElement || document.body;
    parent.appendChild(participantsSection);
  }

  participantsSection.replaceChildren();

  // Compatibilidad total con i18n.participants (CMS Admin), cast, participants y reparto
  const i18nParticipants = media.i18n?.[language]?.participants || media.i18n?.es?.participants;
  const castList = i18nParticipants || media.cast || media.participants || media.reparto || media.actors || [];
  const directorsList = media.director || media.directors || media.directores || [];

  const rawCast = Array.isArray(castList) ? castList.join(', ') : String(castList || '');
  const rawDirector = Array.isArray(directorsList) ? directorsList.join(', ') : String(directorsList || '');

  if (!rawCast && !rawDirector) {
    participantsSection.hidden = true;
    return;
  }

  participantsSection.hidden = false;

  const titleHeading = document.createElement('h2');
  titleHeading.className = 'participants-heading';
  titleHeading.textContent = PARTICIPANTS_LABELS[language]?.cast || 'Reparto y Participantes';
  participantsSection.appendChild(titleHeading);

  if (rawDirector) {
    const dirBox = document.createElement('div');
    dirBox.className = 'participants-director';
    dirBox.innerHTML = `<strong style="color: var(--accent-color, #d4af37); font-weight: 700;">${PARTICIPANTS_LABELS[language]?.director || 'Dirección'}:</strong> <span style="font-weight: 600; color: #fff;">${escapeHtml(rawDirector)}</span>`;
    participantsSection.appendChild(dirBox);
  }

  if (rawCast) {
    const castBox = document.createElement('div');
    castBox.className = 'participants-card';
    castBox.innerHTML = `<span class="participants-card-label">${PARTICIPANTS_LABELS[language]?.cast || 'Reparto'}:</span><span class="participants-card-text">${escapeHtml(rawCast)}</span>`;
    participantsSection.appendChild(castBox);
  }
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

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

let selectedRating = 5;

function setupReviewsSection() {
  const starPicker = $('starRatingPicker');
  const reviewInput = $('reviewTextInput');
  const submitBtn = $('submitReviewBtn');
  const reviewsList = $('reviewsList');

  if (!starPicker || !reviewInput || !submitBtn || !reviewsList) return;

  const updateStarUI = (val) => {
    selectedRating = val;
    starPicker.querySelectorAll('span[data-star]').forEach((s, idx) => {
      s.style.color = idx < val ? 'var(--accent-color, #d4af37)' : '#555';
    });
  };

  updateStarUI(5);

  starPicker.querySelectorAll('span[data-star]').forEach(s => {
    s.onclick = () => updateStarUI(Number(s.dataset.star));
  });

  const loadReviews = async () => {
    try {
      reviewsList.textContent = 'Cargando opiniones…';
      const activeName = getActiveProfileName();
      const snap = await getDocs(collection(db, 'reviews'));
      const items = snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(r => r.mediaId === mediaId).sort((a,b) => (b.createdAt || 0) - (a.createdAt || 0));

      if (items.length > 0) {
        const sum = items.reduce((acc, r) => acc + Number(r.rating || 5), 0);
        const avg = (sum / items.length).toFixed(1);
        if ($('mediaRating')) $('mediaRating').textContent = `★ ${avg} (${items.length})`;
      } else {
        if ($('mediaRating')) $('mediaRating').textContent = `★ 5.0`;
      }

      if (!items.length) {
        reviewsList.innerHTML = '<p style="color:#a6a39c; font-size:0.9rem;">Todavía no hay opiniones sobre este título. ¡Sé el primero en calificar!</p>';
        return;
      }

      reviewsList.replaceChildren();
      items.forEach(r => {
        const card = document.createElement('div');
        card.className = 'participants-card';
        const starsText = '★'.repeat(r.rating || 5) + '☆'.repeat(5 - (r.rating || 5));
        const isMine = r.profileName === activeName;
        const delBtnHtml = isMine ? `<button class="del-rev-btn" style="background:none; border:none; color:#ff4757; cursor:pointer; font-size:12px; margin-left:10px;">Eliminar ✕</button>` : '';

        card.innerHTML = `
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
            <span class="participants-card-label" style="margin:0;">${escapeHtml(r.profileName || 'Usuario')} ${delBtnHtml}</span>
            <span style="color:var(--accent-color, #d4af37); font-weight:700;">${starsText}</span>
          </div>
          <div class="participants-card-text">${escapeHtml(r.comment || '')}</div>
        `;

        const delBtn = card.querySelector('.del-rev-btn');
        if (delBtn) {
          delBtn.onclick = async () => {
            if (confirm('¿Eliminar tu opinión?')) {
              await deleteDoc(doc(db, 'reviews', r.id));
              loadReviews();
            }
          };
        }

        reviewsList.appendChild(card);
      });
    } catch (e) {
      reviewsList.textContent = 'No se pudieron cargar las opiniones.';
    }
  };

  submitBtn.onclick = async (e) => {
    if (e) e.preventDefault();
    const text = reviewInput.value.trim();
    if (!text) {
      alert('Escribe una opinión antes de publicar.');
      return;
    }
    submitBtn.disabled = true;
    try {
      await addDoc(collection(db, 'reviews'), {
        mediaId,
        profileName: getActiveProfileName(),
        rating: selectedRating,
        comment: text,
        createdAt: Date.now()
      });
      reviewInput.value = '';
      updateStarUI(5);
      await loadReviews();
    } catch (err) {
      console.error('Error al guardar la opinión:', err);
      alert('No se pudo guardar la opinión. Inténtalo de nuevo.');
    } finally {
      submitBtn.disabled = false;
    }
  };

  loadReviews();
}

loadMediaDetails();