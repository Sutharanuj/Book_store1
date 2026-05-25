const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = 3000;

const DATA_DIR = path.join(__dirname, 'data');
const BOOKS_FILE = path.join(DATA_DIR, 'books.json');
const APPLICATIONS_FILE = path.join(DATA_DIR, 'applications.json');
const ISSUED_FILE = path.join(DATA_DIR, 'issued.json');

const ONE_WEEK_MS = 7 * 24 * 60 * 60 * 1000;

app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'frontend')));

function ensureDataFiles() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

  if (!fs.existsSync(BOOKS_FILE)) {
    const seedBooks = [
      { id: 'B001', title: 'The Great Gatsby', author: 'F. Scott Fitzgerald', category: 'Fiction', isbn: '9780743273565', totalCopies: 3, availableCopies: 3 },
      { id: 'B002', title: 'To Kill a Mockingbird', author: 'Harper Lee', category: 'Fiction', isbn: '9780061120084', totalCopies: 2, availableCopies: 2 },
      { id: 'B003', title: '1984', author: 'George Orwell', category: 'Dystopian', isbn: '9780451524935', totalCopies: 4, availableCopies: 4 },
      { id: 'B004', title: 'Clean Code', author: 'Robert C. Martin', category: 'Programming', isbn: '9780132350884', totalCopies: 5, availableCopies: 5 },
      { id: 'B005', title: 'The Pragmatic Programmer', author: 'Andrew Hunt', category: 'Programming', isbn: '9780201616224', totalCopies: 3, availableCopies: 3 },
      { id: 'B006', title: 'Sapiens', author: 'Yuval Noah Harari', category: 'History', isbn: '9780062316097', totalCopies: 2, availableCopies: 2 },
      { id: 'B007', title: 'Atomic Habits', author: 'James Clear', category: 'Self-Help', isbn: '9780735211292', totalCopies: 4, availableCopies: 4 },
      { id: 'B008', title: 'The Alchemist', author: 'Paulo Coelho', category: 'Fiction', isbn: '9780062315007', totalCopies: 3, availableCopies: 3 },
      { id: 'B009', title: 'Introduction to Algorithms', author: 'Thomas H. Cormen', category: 'Programming', isbn: '9780262033848', totalCopies: 2, availableCopies: 2 },
      { id: 'B010', title: 'Pride and Prejudice', author: 'Jane Austen', category: 'Fiction', isbn: '9780141439518', totalCopies: 2, availableCopies: 2 }
    ];
    fs.writeFileSync(BOOKS_FILE, JSON.stringify(seedBooks, null, 2));
  }

  if (!fs.existsSync(APPLICATIONS_FILE)) fs.writeFileSync(APPLICATIONS_FILE, '[]');
  if (!fs.existsSync(ISSUED_FILE)) fs.writeFileSync(ISSUED_FILE, '[]');
}

function readJSON(file) {
  return JSON.parse(fs.readFileSync(file, 'utf-8'));
}

function writeJSON(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

function generateId(prefix) {
  return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 6).toUpperCase();
}

ensureDataFiles();

app.get('/api/books', (req, res) => {
  const books = readJSON(BOOKS_FILE);
  const q = (req.query.q || '').toLowerCase().trim();
  if (!q) return res.json(books);
  const filtered = books.filter(b =>
    b.title.toLowerCase().includes(q) ||
    b.author.toLowerCase().includes(q) ||
    b.category.toLowerCase().includes(q) ||
    b.isbn.includes(q)
  );
  res.json(filtered);
});

app.post('/api/books', (req, res) => {
  const { title, author, category, isbn, totalCopies } = req.body;
  if (!title || !author) return res.status(400).json({ error: 'Title and author are required' });
  const books = readJSON(BOOKS_FILE);
  const copies = Math.max(1, parseInt(totalCopies) || 1);
  const newBook = {
    id: generateId('B'),
    title: title.trim(),
    author: author.trim(),
    category: (category || 'General').trim(),
    isbn: (isbn || '').trim(),
    totalCopies: copies,
    availableCopies: copies
  };
  books.push(newBook);
  writeJSON(BOOKS_FILE, books);
  res.json(newBook);
});

app.delete('/api/books/:id', (req, res) => {
  const { id } = req.params;
  const books = readJSON(BOOKS_FILE);
  const idx = books.findIndex(b => b.id === id);
  if (idx === -1) return res.status(404).json({ error: 'Book not found' });

  const issued = readJSON(ISSUED_FILE);
  const activeLoan = issued.find(i => i.bookId === id && !i.returnedAt);
  if (activeLoan) {
    return res.status(400).json({
      error: `Cannot remove "${books[idx].title}" — ${activeLoan.borrowerName} still has a copy out (due ${activeLoan.dueDate.slice(0,10)}). Mark it returned first.`
    });
  }

  const applications = readJSON(APPLICATIONS_FILE);
  const pendingForBook = applications.find(a => a.bookId === id && a.status === 'pending');
  if (pendingForBook) {
    return res.status(400).json({
      error: `Cannot remove "${books[idx].title}" — there are pending applications. Approve or reject them first.`
    });
  }

  const removed = books.splice(idx, 1)[0];
  writeJSON(BOOKS_FILE, books);
  res.json({ removed: removed.id, title: removed.title });
});

app.post('/api/applications', (req, res) => {
  const { bookId, userName, userPhone, userEmail } = req.body;
  if (!bookId || !userName || !userPhone) {
    return res.status(400).json({ error: 'Book, name, and phone number are required' });
  }
  const books = readJSON(BOOKS_FILE);
  const book = books.find(b => b.id === bookId);
  if (!book) return res.status(404).json({ error: 'Book not found' });
  if (book.availableCopies <= 0) return res.status(400).json({ error: 'No copies currently available' });

  const applications = readJSON(APPLICATIONS_FILE);
  const newApp = {
    id: generateId('A'),
    bookId,
    bookTitle: book.title,
    bookAuthor: book.author,
    userName: userName.trim(),
    userPhone: userPhone.trim(),
    userEmail: (userEmail || '').trim(),
    appliedAt: new Date().toISOString(),
    status: 'pending'
  };
  applications.push(newApp);
  writeJSON(APPLICATIONS_FILE, applications);
  res.json(newApp);
});

app.get('/api/applications', (req, res) => {
  const applications = readJSON(APPLICATIONS_FILE);
  const status = req.query.status;
  if (status) {
    return res.json(applications.filter(a => a.status === status));
  }
  res.json(applications);
});

app.get('/api/applications/lookup', (req, res) => {
  const phone = (req.query.phone || '').trim();
  if (!phone) return res.json([]);
  const applications = readJSON(APPLICATIONS_FILE);
  res.json(applications.filter(a => a.userPhone === phone));
});

app.post('/api/applications/:id/approve', (req, res) => {
  const { id } = req.params;
  const applications = readJSON(APPLICATIONS_FILE);
  const app = applications.find(a => a.id === id);
  if (!app) return res.status(404).json({ error: 'Application not found' });
  if (app.status !== 'pending') return res.status(400).json({ error: 'Application already processed' });

  const books = readJSON(BOOKS_FILE);
  const book = books.find(b => b.id === app.bookId);
  if (!book) return res.status(404).json({ error: 'Book no longer exists' });
  if (book.availableCopies <= 0) return res.status(400).json({ error: 'No copies available' });

  book.availableCopies -= 1;
  app.status = 'approved';
  const now = new Date();
  const dueDate = new Date(now.getTime() + ONE_WEEK_MS);
  app.approvedAt = now.toISOString();
  app.dueDate = dueDate.toISOString();

  const issued = readJSON(ISSUED_FILE);
  issued.push({
    id: generateId('I'),
    applicationId: app.id,
    bookId: book.id,
    bookTitle: book.title,
    bookAuthor: book.author,
    borrowerName: app.userName,
    borrowerPhone: app.userPhone,
    borrowerEmail: app.userEmail,
    issuedAt: now.toISOString(),
    dueDate: dueDate.toISOString(),
    returnedAt: null
  });

  writeJSON(BOOKS_FILE, books);
  writeJSON(APPLICATIONS_FILE, applications);
  writeJSON(ISSUED_FILE, issued);

  res.json(app);
});

app.post('/api/applications/:id/reject', (req, res) => {
  const { id } = req.params;
  const applications = readJSON(APPLICATIONS_FILE);
  const app = applications.find(a => a.id === id);
  if (!app) return res.status(404).json({ error: 'Application not found' });
  if (app.status !== 'pending') return res.status(400).json({ error: 'Application already processed' });
  app.status = 'rejected';
  app.rejectedAt = new Date().toISOString();
  writeJSON(APPLICATIONS_FILE, applications);
  res.json(app);
});

app.get('/api/issued', (req, res) => {
  const issued = readJSON(ISSUED_FILE);
  const q = (req.query.q || '').toLowerCase().trim();
  const active = req.query.active;
  let result = issued;
  if (active === 'true') result = result.filter(i => !i.returnedAt);
  if (q) {
    result = result.filter(i =>
      i.borrowerName.toLowerCase().includes(q) ||
      i.borrowerPhone.includes(q) ||
      i.bookTitle.toLowerCase().includes(q) ||
      i.bookAuthor.toLowerCase().includes(q)
    );
  }
  res.json(result);
});

app.post('/api/issued/:id/return', (req, res) => {
  const { id } = req.params;
  const issued = readJSON(ISSUED_FILE);
  const record = issued.find(i => i.id === id);
  if (!record) return res.status(404).json({ error: 'Record not found' });
  if (record.returnedAt) return res.status(400).json({ error: 'Book already returned' });
  record.returnedAt = new Date().toISOString();

  const books = readJSON(BOOKS_FILE);
  const book = books.find(b => b.id === record.bookId);
  if (book) {
    book.availableCopies = Math.min(book.totalCopies, book.availableCopies + 1);
    writeJSON(BOOKS_FILE, books);
  }

  const applications = readJSON(APPLICATIONS_FILE);
  const app = applications.find(a => a.id === record.applicationId);
  if (app) {
    app.status = 'returned';
    app.returnedAt = record.returnedAt;
    writeJSON(APPLICATIONS_FILE, applications);
  }

  writeJSON(ISSUED_FILE, issued);
  res.json(record);
});

app.get('/api/stats', (req, res) => {
  const books = readJSON(BOOKS_FILE);
  const applications = readJSON(APPLICATIONS_FILE);
  const issued = readJSON(ISSUED_FILE);
  const now = Date.now();
  const active = issued.filter(i => !i.returnedAt);
  const overdue = active.filter(i => new Date(i.dueDate).getTime() < now);
  res.json({
    totalBooks: books.reduce((sum, b) => sum + b.totalCopies, 0),
    uniqueTitles: books.length,
    availableNow: books.reduce((sum, b) => sum + b.availableCopies, 0),
    pendingApplications: applications.filter(a => a.status === 'pending').length,
    activeIssues: active.length,
    overdue: overdue.length
  });
});

app.get('/api/export/issued.csv', (req, res) => {
  const issued = readJSON(ISSUED_FILE);
  const header = 'Record ID,Book Title,Author,Borrower Name,Phone,Email,Issued At,Due Date,Returned At\n';
  const rows = issued.map(i => [
    i.id,
    `"${i.bookTitle.replace(/"/g, '""')}"`,
    `"${i.bookAuthor.replace(/"/g, '""')}"`,
    `"${i.borrowerName.replace(/"/g, '""')}"`,
    i.borrowerPhone,
    i.borrowerEmail || '',
    i.issuedAt,
    i.dueDate,
    i.returnedAt || ''
  ].join(',')).join('\n');
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="issued-books.csv"');
  res.send(header + rows);
});

app.listen(PORT, () => {
  console.log(`\n  Library Management System running`);
  console.log(`  Open: http://localhost:${PORT}\n`);
});
