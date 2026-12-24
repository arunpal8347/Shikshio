import React, { useState, useEffect } from 'react';
import { api } from '../../../services/api.js';
import { useAuth } from '../../../context/AuthContext.jsx';
import { Card, Button } from '../../../components/Card.jsx';
import { Modal, Table } from '../../../components/Modal.jsx';

export function LibraryPage() {
  const { user } = useAuth();
  const isStaff = ['school_admin', 'teacher'].includes(user?.role);

  const [tab, setTab] = useState(isStaff ? 'catalog' : 'issues');
  const [books, setBooks] = useState([]);
  const [issues, setIssues] = useState([]);
  const [students, setStudents] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const [bookModal, setBookModal] = useState(false);
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [isbn, setIsbn] = useState('');
  const [category, setCategory] = useState('General');
  const [totalCopies, setTotalCopies] = useState(5);
  const [shelfCode, setShelfCode] = useState('');

  const [issueModal, setIssueModal] = useState(false);
  const [issueBookId, setIssueBookId] = useState('');
  const [issueStudentId, setIssueStudentId] = useState('');
  const [issueDueDate, setIssueDueDate] = useState(
    new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0]
  );
  const [issueRemarks, setIssueRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const reqs = [
        api.get(`/library/books${search ? `?search=${encodeURIComponent(search)}` : ''}`),
        api.get('/library/issues'),
      ];
      if (isStaff) {
        reqs.push(api.get('/students?limit=200'));
      }
      const [resBooks, resIssues, resStudents] = await Promise.all(reqs);
      setBooks(resBooks.data.data || []);
      setIssues(resIssues.data.data || []);
      if (resStudents) {
        const sData = resStudents.data?.data;
        setStudents(Array.isArray(sData) ? sData : (sData?.students || []));
      }
    } catch (err) {
      console.error('Failed to load library data', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [isStaff]);

  const handleAddBook = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/library/books', {
        title,
        author,
        isbn,
        category,
        totalCopies: Number(totalCopies) || 1,
        shelfCode,
      });
      setBookModal(false);
      setTitle('');
      setAuthor('');
      setIsbn('');
      setShelfCode('');
      await loadData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to add book');
    } finally {
      setSubmitting(false);
    }
  };

  const handleIssueBook = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/library/issue', {
        bookId: issueBookId,
        studentId: issueStudentId,
        dueDate: new Date(issueDueDate).toISOString(),
        remarks: issueRemarks,
      });
      setIssueModal(false);
      setIssueBookId('');
      setIssueStudentId('');
      setIssueRemarks('');
      await loadData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to issue book');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReturnBook = async (issueId) => {
    const fineStr = prompt('Optional late fine in INR (leave 0 for none):', '0');
    if (fineStr === null) return;
    try {
      await api.post(`/library/return/${issueId}`, {
        fineAmount: Math.max(0, Number(fineStr) || 0),
      });
      await loadData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to return book');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">School Library</h2>
          <p className="text-xs text-slate-500">
            {isStaff
              ? 'Manage book catalog, issue books to students, and track returns'
              : 'Browse library catalog and view your issued books'}
          </p>
        </div>
        {isStaff && (
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => setIssueModal(true)}>Issue Book</Button>
            <Button size="sm" onClick={() => setBookModal(true)}>+ Add Book</Button>
          </div>
        )}
      </div>

      <div className="flex gap-2 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setTab('catalog')}
          className={`px-4 py-1.5 rounded-lg text-xs font-semibold ${
            tab === 'catalog' ? 'bg-primary-600 text-white' : 'bg-white text-slate-600 border'
          }`}
        >
          Book Catalog ({books.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('issues')}
          className={`px-4 py-1.5 rounded-lg text-xs font-semibold ${
            tab === 'issues' ? 'bg-primary-600 text-white' : 'bg-white text-slate-600 border'
          }`}
        >
          {isStaff ? 'Issued & Returned' : 'My Issued Books'} ({issues.length})
        </button>
      </div>

      {tab === 'catalog' && (
        <Card>
          <div className="p-4 border-b border-slate-100 flex gap-2">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by book title, author, or ISBN..."
              className="flex-1 px-3 py-1.5 text-sm border rounded-lg"
            />
            <Button size="sm" variant="outline" onClick={loadData}>Search</Button>
          </div>

          {loading ? (
            <div className="p-8 text-center text-xs text-slate-400">Loading catalog...</div>
          ) : books.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">No books found in library.</div>
          ) : (
            <Table headers={['Title & Author', 'Category', 'ISBN', 'Shelf', 'Availability', ...(isStaff ? ['Action'] : [])]}>
              {books.map((b) => (
                <tr key={b._id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 text-xs">
                    <div className="font-semibold text-slate-900">{b.title}</div>
                    <div className="text-[11px] text-slate-400">{b.author || 'Unknown Author'}</div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">{b.category}</td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-500">{b.isbn || '—'}</td>
                  <td className="px-4 py-3 text-xs text-slate-500">{b.shelfCode || '—'}</td>
                  <td className="px-4 py-3 text-xs">
                    <span
                      className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                        b.availableCopies > 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700'
                      }`}
                    >
                      {b.availableCopies} / {b.totalCopies} avail
                    </span>
                  </td>
                  {isStaff && (
                    <td className="px-4 py-3 text-xs">
                      <button
                        type="button"
                        disabled={b.availableCopies <= 0}
                        onClick={() => {
                          setIssueBookId(b._id);
                          setIssueModal(true);
                        }}
                        className="text-primary-600 hover:underline font-semibold disabled:opacity-40"
                      >
                        Issue
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </Table>
          )}
        </Card>
      )}

      {tab === 'issues' && (
        <Card>
          {loading ? (
            <div className="p-8 text-center text-xs text-slate-400">Loading issued books...</div>
          ) : issues.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">No book issue records found.</div>
          ) : (
            <Table headers={['Book', 'Student', 'Issued On', 'Due Date', 'Status', ...(isStaff ? ['Action'] : [])]}>
              {issues.map((i) => (
                <tr key={i._id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 text-xs">
                    <div className="font-semibold text-slate-900">{i.bookId?.title || 'Book'}</div>
                    <div className="text-[11px] text-slate-400">{i.bookId?.shelfCode ? `Shelf ${i.bookId.shelfCode}` : ''}</div>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <div className="font-medium text-slate-800">{i.studentId?.name || 'Student'}</div>
                    <div className="text-[11px] text-slate-400">{i.studentId?.admissionNo}</div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">{new Date(i.issuedAt).toLocaleDateString()}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{new Date(i.dueDate).toLocaleDateString()}</td>
                  <td className="px-4 py-3 text-xs">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        i.status === 'returned' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {i.status}
                    </span>
                    {i.fineAmount > 0 && <span className="ml-1.5 text-[10px] text-red-600 font-semibold">Fine ₹{i.fineAmount}</span>}
                  </td>
                  {isStaff && (
                    <td className="px-4 py-3 text-xs">
                      {i.status === 'issued' ? (
                        <button
                          type="button"
                          onClick={() => handleReturnBook(i._id)}
                          className="text-emerald-600 hover:underline font-semibold"
                        >
                          Mark Returned
                        </button>
                      ) : (
                        <span className="text-slate-400">
                          {i.returnedAt ? new Date(i.returnedAt).toLocaleDateString() : 'Returned'}
                        </span>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </Table>
          )}
        </Card>
      )}

      <Modal isOpen={bookModal} onClose={() => setBookModal(false)} title="Add Book to Library">
        <form onSubmit={handleAddBook} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Book Title *</label>
            <input type="text" required value={title} onChange={(e) => setTitle(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Author</label>
              <input type="text" value={author} onChange={(e) => setAuthor(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
              <input type="text" value={category} onChange={(e) => setCategory(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">ISBN</label>
              <input type="text" value={isbn} onChange={(e) => setIsbn(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Copies *</label>
              <input type="number" min="1" required value={totalCopies} onChange={(e) => setTotalCopies(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Shelf Code</label>
              <input type="text" value={shelfCode} onChange={(e) => setShelfCode(e.target.value)} placeholder="A-12" className="w-full px-3 py-2 text-sm border rounded-lg" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" type="button" onClick={() => setBookModal(false)}>Cancel</Button>
            <Button size="sm" loading={submitting} type="submit">Add Book</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={issueModal} onClose={() => setIssueModal(false)} title="Issue Book to Student">
        <form onSubmit={handleIssueBook} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Select Book *</label>
            <select required value={issueBookId} onChange={(e) => setIssueBookId(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg">
              <option value="">Select available book</option>
              {books.filter((b) => b.availableCopies > 0).map((b) => (
                <option key={b._id} value={b._id}>{b.title} ({b.availableCopies} avail)</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Select Student *</label>
            <select required value={issueStudentId} onChange={(e) => setIssueStudentId(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg">
              <option value="">Select student</option>
              {students.map((s) => (
                <option key={s._id} value={s._id}>{s.name} ({s.admissionNo})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Return Due Date *</label>
            <input type="date" required value={issueDueDate} onChange={(e) => setIssueDueDate(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Remarks</label>
            <input type="text" value={issueRemarks} onChange={(e) => setIssueRemarks(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" type="button" onClick={() => setIssueModal(false)}>Cancel</Button>
            <Button size="sm" loading={submitting} type="submit">Issue Book</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

