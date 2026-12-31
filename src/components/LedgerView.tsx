import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  startAfter,
  type DocumentData,
  type QueryDocumentSnapshot,
  type Timestamp,
} from 'firebase/firestore';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { auth, db, googleProvider } from '../firebase';
import { handleFirestoreError, OperationType } from '../firestoreErrors';
import { ADMIN_EMAIL, RATING_LABELS } from '../constants';

interface ConfessionRecord {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  rating: number;
  ratingLabel: string;
  feedback: string;
  improvements: string;
  submittedAt: Timestamp | null;
}

const PAGE_SIZE = 25;

function formatDate(ts: Timestamp | null): string {
  if (!ts) return 'Just now';
  try {
    return ts.toDate().toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return 'Unknown date';
  }
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

interface LedgerViewProps {
  onBack: () => void;
}

export function LedgerView({ onBack }: LedgerViewProps) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [checkingRole, setCheckingRole] = useState(false);
  const [authError, setAuthError] = useState('');

  const [entries, setEntries] = useState<ConfessionRecord[]>([]);
  const [lastDoc, setLastDoc] =
    useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState('');

  const [ratingFilter, setRatingFilter] = useState<number>(0);
  const [searchTerm, setSearchTerm] = useState('');
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Verify admin access against bootstrapped email or /admins/{uid}
  useEffect(() => {
    if (!authReady || !user) {
      setIsAdmin(false);
      setCheckingRole(false);
      return;
    }

    if (
      user.emailVerified &&
      user.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase()
    ) {
      setIsAdmin(true);
      setCheckingRole(false);
      return;
    }

    let cancelled = false;
    setCheckingRole(true);
    const adminPath = `admins/${user.uid}`;
    getDoc(doc(db, 'admins', user.uid))
      .then((snap) => {
        if (!cancelled) {
          setIsAdmin(snap.exists());
          setCheckingRole(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          console.error('Admin check error:', err);
          setIsAdmin(false);
          setCheckingRole(false);
        }
      });

    void adminPath;
    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  const fetchEntries = useCallback(async (append: boolean, cursor?: QueryDocumentSnapshot<DocumentData> | null) => {
    if (append) {
      setLoadingMore(true);
    } else {
      setLoading(true);
    }
    setLoadError('');

    try {
      const baseRef = collection(db, 'confessions');
      const q =
        append && cursor
          ? query(
              baseRef,
              orderBy('submittedAt', 'desc'),
              startAfter(cursor),
              limit(PAGE_SIZE)
            )
          : query(baseRef, orderBy('submittedAt', 'desc'), limit(PAGE_SIZE));

      const snap = await getDocs(q);
      const mapped: ConfessionRecord[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          name: String(data.name ?? 'Unnamed'),
          email: String(data.email ?? '').trim(),
          emailVerified: Boolean(data.emailVerified),
          rating: Number(data.rating ?? 0),
          ratingLabel: String(data.ratingLabel ?? ''),
          feedback: String(data.feedback ?? ''),
          improvements: String(data.improvements ?? ''),
          submittedAt: (data.submittedAt as Timestamp | null) ?? null,
        };
      });

      setEntries((prev) => (append ? [...prev, ...mapped] : mapped));
      const newLast = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
      setLastDoc(newLast);
      setHasMore(snap.docs.length === PAGE_SIZE);
    } catch (error) {
      setLoadError('Could not read the sealed confessions right now.');
      handleFirestoreError(error, OperationType.LIST, 'confessions');
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, []);

  useEffect(() => {
    if (authReady && user && isAdmin) {
      void fetchEntries(false, null).catch(() => {
        // Error already displayed in loadError
      });
    } else {
      setEntries([]);
      setLastDoc(null);
      setHasMore(false);
    }
  }, [authReady, user, isAdmin, fetchEntries]);

  const handleSignIn = async () => {
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Sign-in was cancelled or blocked.'
      );
    }
  };

  const handleSignOut = async () => {
    setAuthError('');
    await signOut(auth);
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    setLoadError('');
    try {
      await deleteDoc(doc(db, 'confessions', id));
      setEntries((prev) => prev.filter((item) => item.id !== id));
      setPendingDeleteId(null);
    } catch (error) {
      setLoadError('Could not remove that confession.');
      handleFirestoreError(error, OperationType.DELETE, `confessions/${id}`);
    } finally {
      setDeletingId(null);
    }
  };

  const filteredEntries = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return entries.filter((item) => {
      if (ratingFilter > 0 && item.rating !== ratingFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.email.toLowerCase().includes(q) ||
        item.feedback.toLowerCase().includes(q) ||
        item.improvements.toLowerCase().includes(q) ||
        item.ratingLabel.toLowerCase().includes(q)
      );
    });
  }, [entries, ratingFilter, searchTerm]);

  const stats = useMemo(() => {
    const counts = [0, 0, 0, 0, 0];
    let sum = 0;
    for (const e of entries) {
      if (e.rating >= 1 && e.rating <= 5) {
        counts[e.rating - 1]++;
        sum += e.rating;
      }
    }
    const avg = entries.length > 0 ? sum / entries.length : 0;
    return { total: entries.length, avg, counts };
  }, [entries]);

  const handleExportCsv = () => {
    const headers = ['Date', 'Name', 'Email', 'Verified', 'Rating', 'Rating Label', 'What they saw', 'Improvements'];
    const rows = filteredEntries.map((item) => [
      formatDate(item.submittedAt),
      item.name,
      item.email,
      item.emailVerified ? 'Yes' : 'No',
      item.rating,
      item.ratingLabel,
      item.feedback,
      item.improvements,
    ]);
    const csv = [headers, ...rows]
      .map((row) => row.map(escapeCsvCell).join(','))
      .join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'the-hollow-confessions.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <section className="book-shell book-shell--wide" aria-labelledby="ledger-heading">
      <span className="book-clasp book-clasp--tl" aria-hidden="true" />
      <span className="book-clasp book-clasp--tr" aria-hidden="true" />
      <span className="book-clasp book-clasp--bl" aria-hidden="true" />
      <span className="book-clasp book-clasp--br" aria-hidden="true" />

      <div className="book-page">
        <div className="ledger-header">
          <div>
            <p className="book-kicker" style={{ textAlign: 'left', marginBottom: 6 }}>
              Keeper Archive
            </p>
            <h1 id="ledger-heading" className="book-title ledger-title">
              SEALED CONFESSIONS
            </h1>
          </div>
          <div className="ledger-top-actions">
            <button type="button" className="util-btn" onClick={onBack}>
              Back to form
            </button>
            {user && (
              <button type="button" className="util-btn" onClick={() => void handleSignOut()}>
                Sign out
              </button>
            )}
          </div>
        </div>

        {!authReady || checkingRole ? (
          <p className="ledger-state">Checking your seal...</p>
        ) : !user ? (
          <div className="ledger-gate">
            <p className="ledger-gate-copy">
              Player confessions are private and stored in Firebase. Sign in with the
              keeper Google account to read or export them.
            </p>
            {authError && (
              <p className="field-error is-visible" role="alert">
                ! {authError}
              </p>
            )}
            <button type="button" className="submit-btn ledger-signin-btn" onClick={() => void handleSignIn()}>
              Sign in with Google
            </button>
          </div>
        ) : !isAdmin ? (
          <div className="ledger-gate">
            <p className="ledger-gate-copy">
              Signed in as <span className="text-[#ffbe66]">{user.email}</span>, but this
              account does not have permission to read confessions.
            </p>
            <button type="button" className="retry-btn" onClick={() => void handleSignOut()}>
              Switch account
            </button>
          </div>
        ) : (
          <>
            {/* Summary strip */}
            <div className="ledger-stats">
              <div className="ledger-stat">
                <span className="ledger-stat-label">Confessions</span>
                <span className="ledger-stat-value tabular-nums">{stats.total}</span>
              </div>
              <div className="ledger-stat">
                <span className="ledger-stat-label">Average dread</span>
                <span className="ledger-stat-value tabular-nums">
                  {stats.total > 0 ? `${stats.avg.toFixed(1)} / 5` : '—'}
                </span>
              </div>
              <div className="ledger-stat ledger-stat--bars">
                <span className="ledger-stat-label">Candle distribution</span>
                <div className="dist-bars">
                  {stats.counts.map((count, i) => {
                    const pct =
                      stats.total > 0 ? Math.round((count / stats.total) * 100) : 0;
                    return (
                      <div key={i} className="dist-row" title={`${i + 1} — ${RATING_LABELS[i]}`}>
                        <span className="dist-num tabular-nums">{i + 1}</span>
                        <div className="dist-track">
                          <div className="dist-fill" style={{ width: `${pct}%` }} />
                        </div>
                        <span className="dist-count tabular-nums">{count}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Filter toolbar */}
            <div className="ledger-toolbar">
              <input
                type="search"
                className="field-input ledger-search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search name, email, sightings, or suggestions..."
                aria-label="Search confessions"
              />
              <div className="ledger-filter-row" role="group" aria-label="Filter by candle rating">
                {[0, 5, 4, 3, 2, 1].map((val) => (
                  <button
                    key={val}
                    type="button"
                    className={`filter-btn ${ratingFilter === val ? 'is-active' : ''}`}
                    onClick={() => setRatingFilter(val)}
                  >
                    {val === 0 ? 'All' : `${val}★`}
                  </button>
                ))}
              </div>
              <div className="ledger-action-row">
                <button
                  type="button"
                  className="util-btn"
                  onClick={() => void fetchEntries(false, null).catch(() => {})}
                  disabled={loading}
                >
                  {loading ? 'Loading...' : 'Refresh'}
                </button>
                <button
                  type="button"
                  className="util-btn"
                  onClick={handleExportCsv}
                  disabled={filteredEntries.length === 0}
                >
                  Export CSV
                </button>
              </div>
            </div>

            {loadError && (
              <div className="submit-error-box is-visible" role="alert">
                <p className="submit-error-title">! {loadError}</p>
              </div>
            )}

            {loading && entries.length === 0 ? (
              <p className="ledger-state">Opening the ledger...</p>
            ) : filteredEntries.length === 0 ? (
              <p className="ledger-state">
                {entries.length === 0
                  ? 'No souls have confessed yet. Share your link to start collecting feedback.'
                  : 'No confessions match your current filter.'}
              </p>
            ) : (
              <div className="ledger-list">
                {filteredEntries.map((entry) => (
                  <article key={entry.id} className="ledger-entry">
                    <div className="ledger-entry-head">
                      <div>
                        <h2 className="ledger-entry-name">{entry.name}</h2>
                        <p className="ledger-entry-meta">
                          <span className="text-[#ffbe66] tabular-nums">
                            {entry.rating}/5 — {entry.ratingLabel}
                          </span>
                          <span aria-hidden="true"> · </span>
                          <span>{formatDate(entry.submittedAt)}</span>
                        </p>
                        <p className="ledger-entry-email">
                          {entry.email ? (
                            <>
                              <a href={`mailto:${entry.email}`}>{entry.email}</a>
                              {entry.emailVerified && (
                                <span className="verified-badge">✓ Verified</span>
                              )}
                            </>
                          ) : (
                            <span>No email provided (legacy)</span>
                          )}
                        </p>
                      </div>
                      <div className="ledger-entry-delete">
                        {pendingDeleteId === entry.id ? (
                          <div className="confirm-delete-row">
                            <button
                              type="button"
                              className="delete-confirm-btn"
                              disabled={deletingId === entry.id}
                              onClick={() => void handleDelete(entry.id).catch(() => {})}
                            >
                              {deletingId === entry.id ? 'Removing...' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              className="util-btn"
                              onClick={() => setPendingDeleteId(null)}
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            className="util-btn"
                            onClick={() => setPendingDeleteId(entry.id)}
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </div>

                    {entry.feedback && (
                      <div className="ledger-entry-block">
                        <span className="ledger-entry-label">What they saw</span>
                        <p className="ledger-entry-text">{entry.feedback}</p>
                      </div>
                    )}

                    {entry.improvements && (
                      <div className="ledger-entry-block">
                        <span className="ledger-entry-label">Suggested changes</span>
                        <p className="ledger-entry-text">{entry.improvements}</p>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}

            {hasMore && (
              <div className="ledger-more">
                <button
                  type="button"
                  className="retry-btn"
                  disabled={loadingMore}
                  onClick={() => void fetchEntries(true, lastDoc).catch(() => {})}
                >
                  {loadingMore ? 'Loading...' : 'Load older confessions'}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
