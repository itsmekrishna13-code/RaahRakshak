import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || 'Unexpected rendering error.' };
  }

  componentDidCatch(error: Error) {
    // eslint-disable-next-line no-console
    console.error('RAAHRAKSHAK UI ErrorBoundary:', error);
  }

  private handleReset = () => {
    try {
      localStorage.removeItem('raahrakshak_api_base_url');
      sessionStorage.clear();
    } catch {
      // ignore
    }
    window.location.href = '/';
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#0B111A] p-6 text-[#E8F0FA]">
          <div className="max-w-md rounded-2xl border border-white/15 bg-[#111C2D] p-6 text-center shadow-xl">
            <h1 className="text-xl font-bold text-white">Display Issue Detected</h1>
            <p className="mt-2 text-sm text-[#A8B8CD]">{this.state.message}</p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="rounded-lg bg-[#E4FF97] px-4 py-2 text-sm font-semibold text-[#111111]"
              >
                Reload Page
              </button>
              <button
                type="button"
                onClick={this.handleReset}
                className="rounded-lg border border-white/20 px-4 py-2 text-sm font-semibold text-white"
              >
                Reset &amp; Sign In Again
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
