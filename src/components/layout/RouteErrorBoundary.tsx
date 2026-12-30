import React from 'react';

const RELOAD_KEY = 'fermium_chunk_reload';

function isChunkLoadError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /dynamically imported module|importing a module script failed|module script/i.test(message);
}

interface Props {
  isIt: boolean;
  /** Changing this value (e.g. the current path) clears a previous error. */
  resetKey: string;
  children: React.ReactNode;
}

/**
 * Keeps the navbar and footer usable if a page crashes. After a new deploy an
 * open tab may ask for a page file that no longer exists: reload once to fix it.
 */
export class RouteErrorBoundary extends React.Component<Props, { error: unknown }> {
  state: { error: unknown } = { error: null };

  static getDerivedStateFromError(error: unknown) {
    return { error: error ?? new Error('Unknown error') };
  }

  componentDidCatch(error: unknown) {
    console.error('Page error:', error);
    if (!isChunkLoadError(error)) return;
    try {
      const last = Number(window.sessionStorage.getItem(RELOAD_KEY) || 0);
      if (Date.now() - last < 60_000) return;
      window.sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
      window.location.reload();
    } catch {
      // storage unavailable: leave the manual reload button
    }
  }

  componentDidUpdate(prev: Props) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) {
      this.setState({ error: null });
    }
  }

  render() {
    if (!this.state.error) return this.props.children;
    const { isIt } = this.props;
    return (
      <div role="alert" className="min-h-screen flex items-center justify-center px-4 pt-32 pb-20">
        <div className="glass-panel rounded-2xl p-8 max-w-md text-center">
          <h1 className="text-xl font-heading font-bold text-text-primary mb-2">
            {isIt ? 'Questa pagina non si è caricata' : 'This page did not load'}
          </h1>
          <p className="text-sm text-text-secondary mb-6">
            {isIt
              ? 'Ricarica per riprovare. Se succede ancora, scrivici su Discord.'
              : 'Reload to try again. If it keeps happening, tell us on Discord.'}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-5 py-2.5 rounded-xl bg-accent-cyan text-[#061018] text-sm font-heading font-semibold hover:bg-accent-cyan-hover cursor-pointer"
          >
            {isIt ? 'Ricarica la pagina' : 'Reload page'}
          </button>
        </div>
      </div>
    );
  }
}
