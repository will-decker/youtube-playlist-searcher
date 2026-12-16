import { useState } from 'react';
import Link from 'next/link';
import Button from './Button';
import Input from './Input';

const PLAYLIST_SIZE_OPTIONS = [
  'Under 100 videos',
  '100–300 videos',
  '300–600 videos',
  '600–1,000 videos',
  '1,000+ videos',
];

const PRIMARY_GOAL_OPTIONS = [
  'Triage an overgrown playlist quickly',
  'AI review to flag outdated videos',
  'Remove duplicates & deleted videos',
  'Search inside transcripts & descriptions',
  'Copy kept videos to a new private playlist',
];

export default function PricingCard() {
  const [email, setEmail] = useState('');
  const [playlistSize, setPlaylistSize] = useState('');
  const [primaryGoal, setPrimaryGoal] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [confirmation, setConfirmation] = useState(null);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setErrorMessage('');

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch('/api/waitlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: trimmedEmail,
          playlistSize: playlistSize || undefined,
          primaryGoal: primaryGoal || undefined,
          sourcePath:
            typeof window !== 'undefined' ? window.location.pathname : '/',
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setErrorMessage(
          data.error ||
            data.message ||
            'Could not save your signup right now. Please try again.',
        );
        return;
      }

      setConfirmation({
        email: data.signup?.email || trimmedEmail.toLowerCase(),
        alreadyRegistered: Boolean(data.alreadyRegistered),
        message:
          data.message ||
          'You are on the early access list. We will reach out as private library invites open.',
      });
    } catch {
      setErrorMessage(
        'Network error while saving your signup. Check your connection and try again.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section
      id="waitlist"
      className="bg-suite-canvas py-20 sm:py-24"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Single split panel — zero nested bordered card inside card */}
        <div className="bg-suite-surface border border-suite-hairline rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12">
          {/* Left context column */}
          <div className="lg:col-span-6 p-7 sm:p-10 lg:p-12 flex flex-col justify-center space-y-5">
            <h2 className="font-display font-bold text-3xl sm:text-4xl tracking-[-0.025em] text-ink-primary">
              Get private playlist snapshots &amp; AI triage as invites open.
            </h2>
            <p className="text-base text-ink-secondary leading-relaxed">
              Public playlist search and our free utilities work today with no
              account required. Join Early Access to get notified as we roll
              out expanded YouTube OAuth access for private playlists, Focus
              Triage, and verified playlist copying.
            </p>

            <ul className="space-y-3 pt-2 text-sm text-[#D1D7E2]">
              <li className="flex items-start gap-2.5">
                <span
                  className="mt-1.5 w-1.5 h-1.5 rounded-full bg-triage-keep shrink-0"
                  aria-hidden="true"
                />
                <span>No credit card required and no spam—just invite updates.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span
                  className="mt-1.5 w-1.5 h-1.5 rounded-full bg-triage-keep shrink-0"
                  aria-hidden="true"
                />
                <span>Read-only YouTube permissions by default; source playlists are never modified.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span
                  className="mt-1.5 w-1.5 h-1.5 rounded-full bg-triage-keep shrink-0"
                  aria-hidden="true"
                />
                <span>
                  Have a public playlist right now?{' '}
                  <Link
                    href="/search"
                    className="text-[#FF784F] hover:text-signal underline underline-offset-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal rounded"
                  >
                    Try Free Playlist Search
                  </Link>
                  .
                </span>
              </li>
            </ul>
          </div>

          {/* Right flush form bay separated by a single 1px hairline */}
          <div className="lg:col-span-6 bg-suite-sidebar border-t lg:border-t-0 lg:border-l border-suite-subtle p-7 sm:p-10 lg:p-12 flex flex-col justify-center">
            {confirmation ? (
              <div
                role="status"
                aria-live="polite"
                className="space-y-4"
              >
                <div className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.12em] text-[#86EFAC]">
                  <span
                    className="w-2 h-2 rounded-full bg-triage-keep"
                    aria-hidden="true"
                  />
                  <span>
                    {confirmation.alreadyRegistered
                      ? 'Already Registered'
                      : 'Spot Reserved'}
                  </span>
                </div>
                <h3 className="font-display font-bold text-2xl text-ink-primary">
                  {confirmation.alreadyRegistered
                    ? 'You are already on the early access list.'
                    : 'You are on the early access list.'}
                </h3>
                <p className="text-sm text-[#D1D7E2] leading-relaxed">
                  {confirmation.alreadyRegistered ? (
                    <>
                      We already have{' '}
                      <span className="font-mono text-ink-primary">
                        {confirmation.email}
                      </span>{' '}
                      on file and will email you as private library invites
                      open.
                    </>
                  ) : (
                    <>
                      We have{' '}
                      <span className="font-mono text-ink-primary">
                        {confirmation.email}
                      </span>{' '}
                      saved and will email you as private library invites
                      open.
                    </>
                  )}
                </p>
                <div className="pt-2 flex flex-wrap gap-3">
                  <Link
                    href="/search"
                    className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-lg bg-signal hover:bg-signal-hover text-suite-canvas text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal"
                  >
                    Try Free Playlist Search
                  </Link>
                  <Link
                    href="/tools"
                    className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-lg bg-suite-surface hover:bg-suite-raised border border-suite-hairline text-ink-primary text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal"
                  >
                    Browse Free Tools
                  </Link>
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleSubmit}
                noValidate
                className="space-y-4"
              >
                <div>
                  <label
                    htmlFor="waitlist-email"
                    className="block text-sm font-medium text-ink-primary mb-1.5"
                  >
                    Email address
                  </label>
                  <Input
                    id="waitlist-email"
                    name="email"
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="you@domain.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={isSubmitting}
                    className="!bg-suite-canvas"
                    aria-invalid={errorMessage ? 'true' : 'false'}
                    aria-describedby={
                      errorMessage ? 'waitlist-error' : undefined
                    }
                  />
                </div>

                <div>
                  <label
                    htmlFor="waitlist-playlist-size"
                    className="block text-sm font-medium text-ink-primary mb-1.5"
                  >
                    Largest playlist size{' '}
                    <span className="text-ink-secondary font-normal">
                      (optional)
                    </span>
                  </label>
                  <select
                    id="waitlist-playlist-size"
                    name="playlistSize"
                    value={playlistSize}
                    onChange={(e) => setPlaylistSize(e.target.value)}
                    disabled={isSubmitting}
                    className="w-full min-h-[44px] bg-suite-canvas border border-suite-hairline rounded-lg px-4 py-2.5 font-sans text-sm sm:text-base text-ink-primary transition-colors duration-150 hover:border-suite-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal focus-visible:border-signal disabled:opacity-50"
                  >
                    <option value="">Select a playlist size...</option>
                    {PLAYLIST_SIZE_OPTIONS.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="waitlist-primary-goal"
                    className="block text-sm font-medium text-ink-primary mb-1.5"
                  >
                    What do you want most?{' '}
                    <span className="text-ink-secondary font-normal">
                      (optional)
                    </span>
                  </label>
                  <select
                    id="waitlist-primary-goal"
                    name="primaryGoal"
                    value={primaryGoal}
                    onChange={(e) => setPrimaryGoal(e.target.value)}
                    disabled={isSubmitting}
                    className="w-full min-h-[44px] bg-suite-canvas border border-suite-hairline rounded-lg px-4 py-2.5 font-sans text-sm sm:text-base text-ink-primary transition-colors duration-150 hover:border-suite-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal focus-visible:border-signal disabled:opacity-50"
                  >
                    <option value="">Choose your top workflow...</option>
                    {PRIMARY_GOAL_OPTIONS.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </div>

                {errorMessage && (
                  <div
                    id="waitlist-error"
                    role="alert"
                    className="rounded-lg bg-triage-remove-tint border border-triage-remove/45 px-3.5 py-2.5 text-sm text-[#FDA4AF]"
                  >
                    {errorMessage}
                  </div>
                )}

                <Button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full min-h-[48px] text-base"
                >
                  {isSubmitting ? 'Saving your spot...' : 'Join Early Access'}
                </Button>

                <p className="text-xs text-ink-secondary text-center">
                  Stored privately for invite notifications only. Never sold or shared.
                </p>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
