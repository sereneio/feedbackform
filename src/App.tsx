import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { auth, db, googleProvider } from './firebase';
import { handleFirestoreError, OperationType } from './firestoreErrors';
import {
  FORMSPREE_ENDPOINT,
  GAME_URL,
  NAME_MAX_LENGTH,
  RATING_LABELS,
  TEXT_MAX_LENGTH,
} from './constants';
import { Atmosphere } from './components/Atmosphere';
import { NunFigure, PixelCandleSvg, WaxSeal } from './components/PixelArt';
import { LedgerView } from './components/LedgerView';
import { useAmbientAudio } from './hooks/useAmbientAudio';

type ViewMode = 'confess' | 'ledger';

export default function App() {
  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const [view, setView] = useState<ViewMode>('confess');
  const [flashesEnabled, setFlashesEnabled] = useState(!prefersReduced);
  const [noticeDismissed, setNoticeDismissed] = useState(false);

  const [name, setName] = useState('');
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isVerifyingEmail, setIsVerifyingEmail] = useState(false);
  const [rating, setRating] = useState(0);
  const [hoveredRating, setHoveredRating] = useState(0);
  const [feedback, setFeedback] = useState('');
  const [improvements, setImprovements] = useState('');

  const [nameError, setNameError] = useState('');
  const [emailError, setEmailError] = useState('');
  const [ratingError, setRatingError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [shakeTarget, setShakeTarget] = useState<'name' | 'email' | 'rating' | null>(null);

  const [endingActive, setEndingActive] = useState(false);
  const [endingText, setEndingText] = useState('');
  const [endingShowActions, setEndingShowActions] = useState(false);
  const [endingNunMode, setEndingNunMode] = useState<'none' | 'flash' | 'soft'>('none');

  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const verifyEmailBtnRef = useRef<HTMLButtonElement | null>(null);
  const candleRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const timersRef = useRef<number[]>([]);
  const typeIntervalRef = useRef<number | null>(null);

  const verifiedEmail =
    authUser && authUser.emailVerified && authUser.email ? authUser.email : '';

  const {
    soundEnabled,
    audioUnavailable,
    toggleSound,
    dimForEnding,
    restoreAfterEnding,
  } = useAmbientAudio();

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setAuthUser(nextUser);
      setAuthReady(true);
      if (nextUser?.emailVerified && nextUser.email) {
        setEmailError('');
      }
    });
    return unsub;
  }, []);

  useEffect(() => {
    document.body.classList.toggle('flashes-off', !flashesEnabled);
  }, [flashesEnabled]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      if (typeIntervalRef.current !== null) {
        window.clearInterval(typeIntervalRef.current);
      }
    };
  }, []);

  const completedCount =
    (name.trim().length > 0 ? 1 : 0) +
    (verifiedEmail.length > 0 ? 1 : 0) +
    (rating >= 1 ? 1 : 0) +
    (feedback.trim().length > 0 ? 1 : 0) +
    (improvements.trim().length > 0 ? 1 : 0);

  const triggerShake = (target: 'name' | 'email' | 'rating') => {
    setShakeTarget(null);
    window.requestAnimationFrame(() => setShakeTarget(target));
  };

  const handleVerifyEmail = async (forceAccountPicker = false) => {
    if (isVerifyingEmail) return;
    setEmailError('');
    setIsVerifyingEmail(true);
    try {
      googleProvider.setCustomParameters(
        forceAccountPicker ? { prompt: 'select_account' } : {}
      );
      const result = await signInWithPopup(auth, googleProvider);
      if (!result.user.emailVerified || !result.user.email) {
        setEmailError('That Google account does not have a verified email.');
      }
    } catch (error) {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: unknown }).code)
          : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setEmailError('Verification cancelled. Please verify your email to continue.');
      } else if (code === 'auth/popup-blocked') {
        setEmailError('Popup was blocked by your browser. Allow popups and try again.');
      } else {
        setEmailError(
          error instanceof Error
            ? error.message
            : 'Could not verify your email right now. Please try again.'
        );
      }
    } finally {
      setIsVerifyingEmail(false);
    }
  };

  const handleSwitchEmail = async () => {
    setEmailError('');
    await signOut(auth);
    void handleVerifyEmail(true);
  };

  const validate = (): boolean => {
    let valid = true;
    setNameError('');
    setEmailError('');
    setRatingError('');

    const trimmedName = name.trim();
    if (trimmedName.length === 0) {
      setNameError('The ledger refuses an unnamed soul. Speak your name.');
      triggerShake('name');
      nameInputRef.current?.focus();
      valid = false;
    }

    if (!verifiedEmail) {
      setEmailError('Verify your email with Google before sealing your confession.');
      if (valid) {
        triggerShake('email');
        verifyEmailBtnRef.current?.focus();
      }
      valid = false;
    }

    if (rating < 1 || rating > 5) {
      setRatingError('Light at least one candle to measure your dread.');
      if (valid) {
        triggerShake('rating');
        candleRefs.current[0]?.focus();
      }
      valid = false;
    }

    return valid;
  };

  const startEndingSequence = (playerName: string) => {
    dimForEnding();
    setEndingText('');
    setEndingShowActions(false);
    setEndingNunMode('none');
    setEndingActive(true);

    const fullLine = `Your confession has been heard, ${playerName}.`;

    timersRef.current.push(
      window.setTimeout(() => {
        setEndingNunMode(flashesEnabled ? 'flash' : 'soft');
      }, 260)
    );

    const startTypingDelay = flashesEnabled ? 1180 : 420;
    timersRef.current.push(
      window.setTimeout(() => {
        if (!flashesEnabled) {
          setEndingText(fullLine);
          setEndingShowActions(true);
          return;
        }

        let idx = 0;
        if (typeIntervalRef.current !== null) {
          window.clearInterval(typeIntervalRef.current);
        }
        typeIntervalRef.current = window.setInterval(() => {
          idx++;
          setEndingText(fullLine.slice(0, idx));
          if (idx >= fullLine.length) {
            if (typeIntervalRef.current !== null) {
              window.clearInterval(typeIntervalRef.current);
              typeIntervalRef.current = null;
            }
            setEndingShowActions(true);
          }
        }, 52);
      }, startTypingDelay)
    );
  };

  const submitConfession = async () => {
    if (isSubmitting) return;
    setSubmitError('');
    if (!validate()) return;

    const trimmedName = name.trim().slice(0, NAME_MAX_LENGTH);
    const trimmedFeedback = feedback.trim().slice(0, TEXT_MAX_LENGTH);
    const trimmedImprovements = improvements.trim().slice(0, TEXT_MAX_LENGTH);
    const ratingLabel = RATING_LABELS[rating - 1];

    if (!authUser || !authUser.emailVerified || !authUser.email) {
      setEmailError('Verify your email with Google before sealing your confession.');
      triggerShake('email');
      verifyEmailBtnRef.current?.focus();
      return;
    }

    const activeEmail = authUser.email;
    const activeUid = authUser.uid;

    setIsSubmitting(true);
    try {
      await addDoc(collection(db, 'confessions'), {
        name: trimmedName,
        email: activeEmail,
        emailVerified: true,
        authorUid: activeUid,
        rating,
        ratingLabel,
        feedback: trimmedFeedback,
        improvements: trimmedImprovements,
        submittedAt: serverTimestamp(),
      });

      // Optional non-blocking copy to Formspree if user configures FORMSPREE_ENDPOINT
      if (FORMSPREE_ENDPOINT && !FORMSPREE_ENDPOINT.includes('YOUR_FORM_ID')) {
        void fetch(FORMSPREE_ENDPOINT, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            name: trimmedName,
            email: activeEmail,
            email_verified: true,
            rating,
            rating_label: ratingLabel,
            feedback: trimmedFeedback,
            improvements: trimmedImprovements,
            submitted_at: new Date().toISOString(),
          }),
        }).catch(() => {
          // Firestore already persisted the confession
        });
      }

      startEndingSequence(trimmedName);
    } catch (error) {
      setSubmitError(
        'Could not seal your confession right now. Nothing you typed was lost — please try again.'
      );
      try {
        handleFirestoreError(error, OperationType.CREATE, 'confessions');
      } catch {
        // Logged via handleFirestoreError; keep user's typed text intact for retry
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitConfession();
  };

  const handleCandleKeyDown = (e: KeyboardEvent<HTMLButtonElement>, val: number) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      const next = val < 5 ? val + 1 : 1;
      setRating(next);
      setRatingError('');
      candleRefs.current[next - 1]?.focus();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      const prev = val > 1 ? val - 1 : 5;
      setRating(prev);
      setRatingError('');
      candleRefs.current[prev - 1]?.focus();
    }
  };

  const handleReset = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    if (typeIntervalRef.current !== null) {
      window.clearInterval(typeIntervalRef.current);
      typeIntervalRef.current = null;
    }

    setEndingActive(false);
    setEndingText('');
    setEndingShowActions(false);
    setEndingNunMode('none');
    setName('');
    setRating(0);
    setHoveredRating(0);
    setFeedback('');
    setImprovements('');
    setNameError('');
    setEmailError('');
    setRatingError('');
    setSubmitError('');
    restoreAfterEnding();
    window.setTimeout(() => nameInputRef.current?.focus(), 60);
  };

  const activeCandle = hoveredRating || rating;

  return (
    <>
      <Atmosphere
        flashesEnabled={flashesEnabled}
        completedCount={view === 'confess' ? completedCount : 0}
        paused={endingActive || view === 'ledger'}
      />

      <div className="page-wrap">
        <header className="top-bar">
          <a href={GAME_URL} className="brand-mark">
            THE HOLLOW
          </a>

          <nav className="top-nav" aria-label="Primary navigation">
            <button
              type="button"
              className={`top-link ${view === 'confess' ? 'is-active' : ''}`}
              onClick={() => setView('confess')}
            >
              Confess
            </button>
            <button
              type="button"
              className={`top-link ${view === 'ledger' ? 'is-active' : ''}`}
              onClick={() => setView('ledger')}
            >
              Ledger
            </button>
          </nav>

          <div className="utility-controls">
            <button
              type="button"
              className="util-btn"
              aria-pressed={soundEnabled}
              aria-label="Toggle ambient sound"
              onClick={toggleSound}
            >
              {audioUnavailable
                ? 'Audio unavailable'
                : soundEnabled
                ? 'Sound: On'
                : 'Sound: Off'}
            </button>
            <button
              type="button"
              className="util-btn"
              aria-pressed={flashesEnabled}
              aria-label="Toggle flashing effects"
              onClick={() => setFlashesEnabled((v) => !v)}
            >
              {flashesEnabled ? 'Flashes: On' : 'Flashes: Off'}
            </button>
          </div>
        </header>

        {!noticeDismissed && (
          <aside className="flash-notice" role="note" aria-label="Flashing effects notice">
            <span className="flash-notice-text">
              {flashesEnabled ? (
                <>
                  <strong>Warning:</strong> Contains subtle flicker, glitches, and a brief
                  flash on submit.
                </>
              ) : (
                'Flashing effects and screen glitches are turned off.'
              )}
            </span>
            <div className="flash-notice-actions">
              <button
                type="button"
                className="notice-btn"
                onClick={() => setFlashesEnabled((v) => !v)}
              >
                {flashesEnabled ? 'Disable flashes' : 'Enable flashes'}
              </button>
              <button
                type="button"
                className="notice-dismiss"
                aria-label="Dismiss warning"
                onClick={() => setNoticeDismissed(true)}
              >
                &times;
              </button>
            </div>
          </aside>
        )}

        <main className="book-stage">
          {view === 'ledger' ? (
            <LedgerView onBack={() => setView('confess')} />
          ) : (
            <section className="book-shell" aria-labelledby="confession-heading">
              <span className="book-clasp book-clasp--tl" aria-hidden="true" />
              <span className="book-clasp book-clasp--tr" aria-hidden="true" />
              <span className="book-clasp book-clasp--bl" aria-hidden="true" />
              <span className="book-clasp book-clasp--br" aria-hidden="true" />

              <div className="book-page">
                <div className="book-header">
                  <WaxSeal />
                  <p className="book-kicker">St. Jude Convent Ledger</p>
                  <h1 id="confession-heading" className="book-title">
                    CONFESS... IF YOU SURVIVED
                  </h1>
                  <p className="book-intro">
                    Leave your account in these pages before the candle burns out.
                  </p>
                </div>

                <form className="confession-form" onSubmit={handleSubmit} noValidate>
                  {/* 1. Name */}
                  <div className="form-group">
                    <label className="field-label" htmlFor="player-name">
                      <span>1. Who dares to speak?</span>
                      <span className="field-meta field-meta--required">Required</span>
                    </label>
                    <input
                      ref={nameInputRef}
                      type="text"
                      id="player-name"
                      name="name"
                      className={`field-input ${nameError ? 'is-invalid' : ''} ${
                        shakeTarget === 'name' ? 'is-shaking' : ''
                      }`}
                      autoComplete="name"
                      maxLength={NAME_MAX_LENGTH}
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        if (e.target.value.trim().length > 0 && nameError) {
                          setNameError('');
                        }
                      }}
                      placeholder="Write your name in the margin..."
                      aria-required="true"
                      aria-describedby="name-error"
                    />
                    <p
                      id="name-error"
                      className={`field-error ${nameError ? 'is-visible' : ''}`}
                      role="alert"
                      aria-live="assertive"
                    >
                      {nameError ? `! ${nameError}` : ''}
                    </p>
                  </div>

                  {/* 2. Verified Email (required) */}
                  <div className="form-group">
                    <div className="field-label" id="player-email-label">
                      <span>2. Verify your email</span>
                      <span className="field-meta field-meta--required">Required</span>
                    </div>
                    <div
                      className={`verify-email-box ${verifiedEmail ? 'is-verified' : ''} ${
                        emailError ? 'is-invalid' : ''
                      } ${shakeTarget === 'email' ? 'is-shaking' : ''}`}
                      role="group"
                      aria-labelledby="player-email-label"
                      aria-describedby="email-error"
                    >
                      {!authReady ? (
                        <p className="verify-email-hint">Checking verification status...</p>
                      ) : verifiedEmail ? (
                        <>
                          <div className="verify-email-info">
                            <span className="verify-email-address">{verifiedEmail}</span>
                            <span className="verify-email-hint">
                              <span className="verified-badge">✓ Verified</span>
                            </span>
                          </div>
                          <div className="verify-email-actions">
                            <button
                              type="button"
                              className="util-btn"
                              disabled={isVerifyingEmail}
                              onClick={() => void handleSwitchEmail()}
                            >
                              Switch
                            </button>
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="verify-email-info">
                            <p className="verify-email-hint">
                              Sign in with Google to prove you own your email. Your response
                              will be tied to this verified address.
                            </p>
                          </div>
                          <div className="verify-email-actions">
                            <button
                              ref={verifyEmailBtnRef}
                              type="button"
                              id="verify-email-btn"
                              className="verify-email-btn"
                              disabled={isVerifyingEmail}
                              onClick={() => void handleVerifyEmail(false)}
                            >
                              {isVerifyingEmail ? 'Verifying...' : 'Verify with Google'}
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                    <p
                      id="email-error"
                      className={`field-error ${emailError ? 'is-visible' : ''}`}
                      role="alert"
                      aria-live="assertive"
                    >
                      {emailError ? `! ${emailError}` : ''}
                    </p>
                  </div>

                  {/* 3. Rating (5 pixel candles) */}
                  <fieldset
                    className="form-group candles-fieldset"
                    aria-describedby="rating-error"
                  >
                    <legend className="field-label">
                      <span>3. How deeply did she haunt you?</span>
                      <span className="field-meta field-meta--required">Required</span>
                    </legend>

                    <div
                      className={`candles-row ${ratingError ? 'is-invalid' : ''} ${
                        shakeTarget === 'rating' ? 'is-shaking' : ''
                      }`}
                      role="radiogroup"
                      aria-label="Fear rating from 1 to 5 candles"
                      aria-required="true"
                      onPointerLeave={() => setHoveredRating(0)}
                    >
                      {RATING_LABELS.map((label, idx) => {
                        const val = idx + 1;
                        const lit = val <= activeCandle;
                        const selected = val === rating;
                        return (
                          <button
                            key={val}
                            ref={(el) => {
                              candleRefs.current[idx] = el;
                            }}
                            type="button"
                            className={`candle-btn ${lit ? 'is-lit' : ''} ${
                              selected ? 'is-selected' : ''
                            }`}
                            role="radio"
                            aria-checked={selected}
                            aria-label={`${val} out of 5: ${label}`}
                            tabIndex={selected || (rating === 0 && val === 1) ? 0 : -1}
                            onClick={() => {
                              setRating(val);
                              setRatingError('');
                            }}
                            onPointerEnter={() => setHoveredRating(val)}
                            onFocus={() => setHoveredRating(val)}
                            onBlur={() => setHoveredRating(0)}
                            onKeyDown={(e) => handleCandleKeyDown(e, val)}
                          >
                            <PixelCandleSvg index={idx} />
                            <span className="candle-num">{val}</span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="rating-ends" aria-hidden="true">
                      <span>Barely flinched</span>
                      <span>I&apos;m never sleeping again</span>
                    </div>

                    <div className="rating-readout" aria-live="polite">
                      {activeCandle > 0 ? (
                        <strong>
                          {activeCandle} / 5 — {RATING_LABELS[activeCandle - 1]}
                        </strong>
                      ) : (
                        <span>No candles lit yet</span>
                      )}
                    </div>

                    <p
                      id="rating-error"
                      className={`field-error ${ratingError ? 'is-visible' : ''}`}
                      role="alert"
                      aria-live="assertive"
                    >
                      {ratingError ? `! ${ratingError}` : ''}
                    </p>
                  </fieldset>

                  {/* 4. Feedback */}
                  <div className="form-group">
                    <label className="field-label" htmlFor="player-feedback">
                      <span>4. Tell me what you saw in The Hollow</span>
                      <span className="field-meta">Optional</span>
                    </label>
                    <textarea
                      id="player-feedback"
                      name="feedback"
                      className="field-textarea"
                      rows={4}
                      maxLength={TEXT_MAX_LENGTH}
                      value={feedback}
                      onChange={(e) => setFeedback(e.target.value)}
                      placeholder="Moments that broke your nerve, sounds in the hall, bugs..."
                    />
                  </div>

                  {/* 5. Improvements */}
                  <div className="form-group">
                    <label className="field-label" htmlFor="player-improvements">
                      <span>5. What should we change before she returns?</span>
                      <span className="field-meta">Optional</span>
                    </label>
                    <textarea
                      id="player-improvements"
                      name="improvements"
                      className="field-textarea"
                      rows={4}
                      maxLength={TEXT_MAX_LENGTH}
                      value={improvements}
                      onChange={(e) => setImprovements(e.target.value)}
                      placeholder="Pacing, scares, lighting, controls, endings..."
                    />
                  </div>

                  {/* Failure / Retry Panel */}
                  {submitError && (
                    <div
                      className="submit-error-box is-visible"
                      role="alert"
                      aria-live="assertive"
                    >
                      <p className="submit-error-title">! THE INK REFUSED TO BIND</p>
                      <p className="submit-error-msg">{submitError}</p>
                      <button
                        type="button"
                        className="retry-btn"
                        disabled={isSubmitting}
                        onClick={() => void submitConfession()}
                      >
                        {isSubmitting ? 'SEALING...' : 'RETRY SEAL'}
                      </button>
                    </div>
                  )}

                  <div className="submit-actions">
                    <button
                      type="submit"
                      className="submit-btn"
                      disabled={isSubmitting}
                    >
                      {isSubmitting ? 'SEALING...' : 'SEAL MY CONFESSION'}
                    </button>
                  </div>
                </form>

                <p className="book-footnote">
                  Done confessing? <a href={GAME_URL}>Return to The Hollow</a>
                  {' · '}
                  <button type="button" onClick={() => setView('ledger')}>
                    Open owner ledger
                  </button>
                </p>
              </div>
            </section>
          )}
        </main>
      </div>

      {/* Submission Ending Overlay */}
      <div
        className={`ending-overlay ${endingActive ? 'is-active' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ending-message"
        aria-hidden={!endingActive}
      >
        <NunFigure
          className={`ending-nun ${
            endingNunMode === 'flash'
              ? 'flash-now'
              : endingNunMode === 'soft'
              ? 'soft-fade'
              : ''
          }`}
          variant="ending"
        />

        <div className="ending-content">
          <p id="ending-message" className="ending-message" aria-live="polite">
            {endingText}
            {endingActive && flashesEnabled && !endingShowActions && (
              <span className="type-cursor" aria-hidden="true" />
            )}
          </p>
          <div className={`ending-actions ${endingShowActions ? 'is-visible' : ''}`}>
            <a href={GAME_URL} className="play-again-btn">
              Play again
            </a>
            <button type="button" className="reset-link" onClick={handleReset}>
              Write another confession
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
