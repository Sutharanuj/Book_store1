const bookGrid = document.getElementById('bookGrid');
const noResults = document.getElementById('noResults');
const searchInput = document.getElementById('searchInput');
const searchBtn = document.getElementById('searchBtn');
const clearBtn = document.getElementById('clearBtn');
const modal = document.getElementById('applyModal');
const modalBookInfo = document.getElementById('modalBookInfo');
const applyForm = document.getElementById('applyForm');
const cancelApply = document.getElementById('cancelApply');
const modalClose = document.getElementById('modalClose');
const formMessage = document.getElementById('formMessage');
const lookupBtn = document.getElementById('lookupBtn');
const lookupPhone = document.getElementById('lookupPhone');
const myApplications = document.getElementById('myApplications');
const toast = document.getElementById('toast');

let selectedBookId = null;
let toastTimer = null;

function showToast(message, kind) {
  toast.textContent = message;
  toast.className = 'toast ' + (kind || 'info');
  toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.add('hidden'), 3200);
}

function fmtDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function bookCard(book) {
  const available = book.availableCopies > 0;
  const badge = available
    ? `<span class="badge ok">${book.availableCopies} of ${book.totalCopies} available</span>`
    : `<span class="badge danger">Currently out</span>`;
  return `
    <article class="book-card ${available ? '' : 'out'}">
      <div class="book-meta">
        <span class="book-tag">${book.category}</span>
        <span class="book-id">${book.id}</span>
      </div>
      <h3>${escapeHtml(book.title)}</h3>
      <p class="book-author">by ${escapeHtml(book.author)}</p>
      ${book.isbn ? `<p class="book-isbn">ISBN: ${escapeHtml(book.isbn)}</p>` : ''}
      ${badge}
      <button class="btn primary apply-btn" data-id="${book.id}" data-title="${escapeAttr(book.title)}" data-author="${escapeAttr(book.author)}" ${available ? '' : 'disabled'}>
        ${available ? 'Apply for this book' : 'Unavailable'}
      </button>
    </article>
  `;
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
function escapeAttr(str) { return escapeHtml(str); }

async function loadBooks(query) {
  const url = query ? `/api/books?q=${encodeURIComponent(query)}` : '/api/books';
  const res = await fetch(url);
  const books = await res.json();
  if (!books.length) {
    bookGrid.innerHTML = '';
    noResults.classList.remove('hidden');
    return;
  }
  noResults.classList.add('hidden');
  bookGrid.innerHTML = books.map(bookCard).join('');
  document.querySelectorAll('.apply-btn').forEach(btn => {
    btn.addEventListener('click', () => openApplyModal(btn.dataset.id, btn.dataset.title, btn.dataset.author));
  });
}

function openApplyModal(id, title, author) {
  selectedBookId = id;
  modalBookInfo.textContent = `${title} — ${author}`;
  applyForm.reset();
  formMessage.textContent = '';
  formMessage.className = 'form-message';
  modal.classList.remove('hidden');
}

function closeModal() {
  modal.classList.add('hidden');
  selectedBookId = null;
}

applyForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!selectedBookId) return;
  const fd = new FormData(applyForm);
  const payload = {
    bookId: selectedBookId,
    userName: fd.get('userName'),
    userPhone: fd.get('userPhone'),
    userEmail: fd.get('userEmail')
  };
  try {
    const res = await fetch('/api/applications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) {
      formMessage.textContent = data.error || 'Could not submit application.';
      formMessage.className = 'form-message error';
      return;
    }
    formMessage.textContent = `Application submitted! Reference: ${data.id}. The librarian will review it shortly.`;
    formMessage.className = 'form-message ok';
    showToast('Application submitted successfully', 'ok');
    setTimeout(() => { closeModal(); loadBooks(searchInput.value.trim()); }, 1400);
  } catch (err) {
    formMessage.textContent = 'Network error. Try again.';
    formMessage.className = 'form-message error';
  }
});

cancelApply.addEventListener('click', closeModal);
modalClose.addEventListener('click', closeModal);
modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });

searchBtn.addEventListener('click', () => loadBooks(searchInput.value.trim()));
searchInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') loadBooks(searchInput.value.trim()); });
clearBtn.addEventListener('click', () => { searchInput.value = ''; loadBooks(); });

lookupBtn.addEventListener('click', async () => {
  const phone = lookupPhone.value.trim();
  if (!phone) { myApplications.innerHTML = '<p class="empty">Enter a phone number first.</p>'; return; }
  const res = await fetch(`/api/applications/lookup?phone=${encodeURIComponent(phone)}`);
  const apps = await res.json();
  if (!apps.length) {
    myApplications.innerHTML = '<p class="empty">No applications found for that number.</p>';
    return;
  }
  myApplications.innerHTML = `
    <table class="data-table">
      <thead><tr><th>Book</th><th>Applied</th><th>Status</th><th>Due Date</th></tr></thead>
      <tbody>
        ${apps.map(a => `
          <tr>
            <td data-label="Book"><strong>${escapeHtml(a.bookTitle)}</strong><br><span class="muted small">${escapeHtml(a.bookAuthor || '')}</span></td>
            <td data-label="Applied">${fmtDate(a.appliedAt)}</td>
            <td data-label="Status"><span class="status ${a.status}">${a.status}</span></td>
            <td data-label="Due Date">${a.dueDate ? fmtDate(a.dueDate) : '&mdash;'}</td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
});
lookupPhone.addEventListener('keydown', (e) => { if (e.key === 'Enter') lookupBtn.click(); });

loadBooks();
