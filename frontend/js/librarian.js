const statsRow = document.getElementById('statsRow');
const pendingList = document.getElementById('pendingList');
const issuedList = document.getElementById('issuedList');
const catalogueList = document.getElementById('catalogueList');
const issuedSearch = document.getElementById('issuedSearch');
const activeOnly = document.getElementById('activeOnly');
const addBookForm = document.getElementById('addBookForm');
const addMessage = document.getElementById('addMessage');
const toast = document.getElementById('toast');
const countPending = document.getElementById('countPending');
const countIssued = document.getElementById('countIssued');
const refreshPending = document.getElementById('refreshPending');

let toastTimer = null;
function showToast(msg, kind) {
  toast.textContent = msg;
  toast.className = 'toast ' + (kind || 'info');
  toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.add('hidden'), 3000);
}

function escapeHtml(str) {
  return String(str == null ? '' : str).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

function fmtDateTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function fmtDate(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function daysUntil(iso) {
  if (!iso) return null;
  const ms = new Date(iso).getTime() - Date.now();
  return Math.ceil(ms / (1000 * 60 * 60 * 24));
}

document.querySelectorAll('.tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.add('hidden'));
    tab.classList.add('active');
    document.getElementById('panel-' + tab.dataset.tab).classList.remove('hidden');
    if (tab.dataset.tab === 'issued') loadIssued();
    if (tab.dataset.tab === 'catalogue') loadCatalogue();
    if (tab.dataset.tab === 'pending') loadPending();
  });
});

async function loadStats() {
  const res = await fetch('/api/stats');
  const s = await res.json();
  statsRow.innerHTML = `
    <div class="stat-card"><div class="stat-num">${s.uniqueTitles}</div><div class="stat-label">Titles</div></div>
    <div class="stat-card"><div class="stat-num">${s.totalBooks}</div><div class="stat-label">Total copies</div></div>
    <div class="stat-card"><div class="stat-num">${s.availableNow}</div><div class="stat-label">Available now</div></div>
    <div class="stat-card warn"><div class="stat-num">${s.pendingApplications}</div><div class="stat-label">Pending</div></div>
    <div class="stat-card"><div class="stat-num">${s.activeIssues}</div><div class="stat-label">Out on loan</div></div>
    <div class="stat-card ${s.overdue ? 'danger' : ''}"><div class="stat-num">${s.overdue}</div><div class="stat-label">Overdue</div></div>
  `;
  countPending.textContent = s.pendingApplications;
  countIssued.textContent = s.activeIssues;
}

async function loadPending() {
  const res = await fetch('/api/applications?status=pending');
  const apps = await res.json();
  if (!apps.length) {
    pendingList.innerHTML = '<p class="empty">No pending applications. All caught up.</p>';
    return;
  }
  pendingList.innerHTML = `
    <table class="data-table">
      <thead>
        <tr>
          <th>Reference</th><th>Book</th><th>Applicant</th><th>Phone</th><th>Email</th><th>Applied</th><th>Action</th>
        </tr>
      </thead>
      <tbody>
        ${apps.map(a => `
          <tr data-id="${a.id}">
            <td class="mono" data-label="Reference">${a.id}</td>
            <td data-label="Book"><strong>${escapeHtml(a.bookTitle)}</strong><br><span class="muted small">${escapeHtml(a.bookAuthor || '')}</span></td>
            <td data-label="Applicant">${escapeHtml(a.userName)}</td>
            <td class="mono" data-label="Phone">${escapeHtml(a.userPhone)}</td>
            <td data-label="Email">${escapeHtml(a.userEmail) || '<span class="muted">&mdash;</span>'}</td>
            <td data-label="Applied">${fmtDateTime(a.appliedAt)}</td>
            <td class="actions" data-label="Action">
              <button class="btn primary small approve-btn" data-id="${a.id}">Approve</button>
              <button class="btn danger small reject-btn" data-id="${a.id}">Reject</button>
            </td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
  pendingList.querySelectorAll('.approve-btn').forEach(b => b.addEventListener('click', () => approve(b.dataset.id)));
  pendingList.querySelectorAll('.reject-btn').forEach(b => b.addEventListener('click', () => reject(b.dataset.id)));
}

async function approve(id) {
  const res = await fetch(`/api/applications/${id}/approve`, { method: 'POST' });
  const data = await res.json();
  if (!res.ok) { showToast(data.error || 'Approval failed', 'error'); return; }
  showToast(`Approved. Due ${fmtDate(data.dueDate)}.`, 'ok');
  loadPending(); loadStats();
}

async function reject(id) {
  if (!confirm('Reject this application?')) return;
  const res = await fetch(`/api/applications/${id}/reject`, { method: 'POST' });
  const data = await res.json();
  if (!res.ok) { showToast(data.error || 'Reject failed', 'error'); return; }
  showToast('Application rejected.', 'info');
  loadPending(); loadStats();
}

async function loadIssued() {
  const params = new URLSearchParams();
  const q = issuedSearch.value.trim();
  if (q) params.set('q', q);
  if (activeOnly.checked) params.set('active', 'true');
  const res = await fetch('/api/issued?' + params.toString());
  const items = await res.json();
  if (!items.length) {
    issuedList.innerHTML = '<p class="empty">No matching issued records.</p>';
    return;
  }
  issuedList.innerHTML = `
    <table class="data-table">
      <thead>
        <tr><th>Book</th><th>Borrower</th><th>Phone</th><th>Issued</th><th>Due</th><th>Status</th><th>Action</th></tr>
      </thead>
      <tbody>
        ${items.map(i => {
          const days = daysUntil(i.dueDate);
          let statusBadge;
          if (i.returnedAt) {
            statusBadge = `<span class="status returned">returned ${fmtDate(i.returnedAt)}</span>`;
          } else if (days < 0) {
            statusBadge = `<span class="status overdue">${-days}d overdue</span>`;
          } else if (days <= 2) {
            statusBadge = `<span class="status due-soon">due in ${days}d</span>`;
          } else {
            statusBadge = `<span class="status approved">${days}d left</span>`;
          }
          return `
            <tr>
              <td data-label="Book"><strong>${escapeHtml(i.bookTitle)}</strong><br><span class="muted small">${escapeHtml(i.bookAuthor)}</span></td>
              <td data-label="Borrower">${escapeHtml(i.borrowerName)}</td>
              <td class="mono" data-label="Phone">${escapeHtml(i.borrowerPhone)}</td>
              <td data-label="Issued">${fmtDate(i.issuedAt)}</td>
              <td data-label="Due">${fmtDate(i.dueDate)}</td>
              <td data-label="Status">${statusBadge}</td>
              <td class="actions" data-label="Action">
                ${i.returnedAt ? '<span class="muted">&mdash;</span>' : `<button class="btn ghost small return-btn" data-id="${i.id}">Mark returned</button>`}
              </td>
            </tr>
          `;
        }).join('')}
      </tbody>
    </table>
  `;
  issuedList.querySelectorAll('.return-btn').forEach(b => b.addEventListener('click', () => markReturned(b.dataset.id)));
}

async function markReturned(id) {
  const res = await fetch(`/api/issued/${id}/return`, { method: 'POST' });
  const data = await res.json();
  if (!res.ok) { showToast(data.error || 'Could not mark returned', 'error'); return; }
  showToast('Book marked as returned.', 'ok');
  loadIssued(); loadStats();
}

async function loadCatalogue() {
  const res = await fetch('/api/books');
  const books = await res.json();
  if (!books.length) { catalogueList.innerHTML = '<p class="empty">Catalogue is empty.</p>'; return; }
  catalogueList.innerHTML = `
    <table class="data-table">
      <thead><tr><th>ID</th><th>Title</th><th>Author</th><th>Category</th><th>ISBN</th><th>Available</th><th>Total</th><th>Action</th></tr></thead>
      <tbody>
        ${books.map(b => `
          <tr>
            <td class="mono" data-label="ID">${b.id}</td>
            <td data-label="Title">${escapeHtml(b.title)}</td>
            <td data-label="Author">${escapeHtml(b.author)}</td>
            <td data-label="Category">${escapeHtml(b.category)}</td>
            <td class="mono" data-label="ISBN">${escapeHtml(b.isbn || '')}</td>
            <td data-label="Available">${b.availableCopies}</td>
            <td data-label="Total">${b.totalCopies}</td>
            <td class="actions" data-label="Action">
              <button class="btn danger small remove-book-btn" data-id="${b.id}" data-title="${escapeHtml(b.title)}">Remove</button>
            </td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
  catalogueList.querySelectorAll('.remove-book-btn').forEach(btn => {
    btn.addEventListener('click', () => removeBook(btn.dataset.id, btn.dataset.title));
  });
}

async function removeBook(id, title) {
  if (!confirm(`Remove "${title}" from the catalogue? This cannot be undone.`)) return;
  const res = await fetch(`/api/books/${id}`, { method: 'DELETE' });
  const data = await res.json();
  if (!res.ok) { showToast(data.error || 'Could not remove book', 'error'); return; }
  showToast(`Removed "${data.title}"`, 'ok');
  loadCatalogue();
  loadStats();
}

issuedSearch.addEventListener('input', () => loadIssued());
activeOnly.addEventListener('change', () => loadIssued());
refreshPending.addEventListener('click', () => { loadPending(); loadStats(); });

addBookForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(addBookForm);
  const payload = Object.fromEntries(fd.entries());
  const res = await fetch('/api/books', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json();
  if (!res.ok) {
    addMessage.textContent = data.error || 'Could not add book';
    addMessage.className = 'form-message error';
    return;
  }
  addMessage.textContent = `Added "${data.title}" (${data.id}) with ${data.totalCopies} copies.`;
  addMessage.className = 'form-message ok';
  addBookForm.reset();
  loadStats();
  showToast('Book added to catalogue', 'ok');
});

loadStats();
loadPending();
setInterval(loadStats, 15000);
