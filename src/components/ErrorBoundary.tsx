import React from 'react';
import { reportClientError } from '../lib/telemetry';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Rvision Casino ErrorBoundary:', error);
    reportClientError('error_boundary', error, window.location.pathname);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0C100F] text-[#F4F1EA] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#131917] border border-[#F4F1EA]/10 rounded-xl p-8 text-center">
            <h1 className="font-display text-3xl font-semibold text-[#C9A25B] mb-3">
              Table Interrupted
            </h1>
            <p className="text-sm text-[#9BA59E] mb-6 leading-relaxed">
              Something went wrong while rendering this view. Your chip balance is safe.
            </p>
            <button
              onClick={() => window.location.reload()}
              className="px-6 py-2.5 bg-[#C9A25B] text-[#0C100F] text-sm font-semibold rounded-lg hover:bg-[#D6B370] transition-colors"
            >
              Reload Casino
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
