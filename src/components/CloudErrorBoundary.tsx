import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class CloudErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  public state: State = { hasError: false, message: '' };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'Unexpected cloud service error.',
    };
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f1014] text-[#f3ead8] p-6">
          <div className="max-w-md w-full border border-[#c9a35a]/60 bg-[#171920] p-6 shadow-2xl">
            <div className="text-[11px] uppercase tracking-[0.2em] text-[#c9a35a]">
              Outer Rim Datapad Recovery
            </div>
            <h1 className="text-lg font-bold mt-1">Connection Interrupted</h1>
            <p className="text-xs text-[#d6c6a5] mt-2 leading-relaxed break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 min-h-[40px] px-4 bg-[#c9a35a] hover:bg-[#dab870] text-[#14100a] text-xs font-bold cursor-pointer"
            >
              Reload Session
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
