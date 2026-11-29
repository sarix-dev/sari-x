import React, { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
  onReset?: () => void;
}

interface State {
  hasError: boolean;
  error?: Error;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('ErrorBoundary caught an error:', error, errorInfo);
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: undefined });
    if (this.props.onReset) {
      this.props.onReset();
    }
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 text-center text-white select-none">
          <div className="max-w-md w-full bg-neutral-900 border border-red-500/50 rounded-2xl p-5 shadow-2xl space-y-3">
            <div className="w-12 h-12 rounded-full bg-red-950 border border-red-500 text-red-400 flex items-center justify-center text-xl mx-auto">
              <i className="fa-solid fa-triangle-exclamation" />
            </div>
            <h3 className="text-sm font-black text-white">
              {this.props.fallbackTitle || 'حدث تنبيه مؤقت في الواجهة'}
            </h3>
            <p className="text-xs text-neutral-400 leading-relaxed">
              تم استعادة حالة التطبيق لمنع الخروج أو الإغلاق التلقائي. اضغط للمتابعة بسلاسة.
            </p>
            <button
              type="button"
              onClick={this.handleReset}
              className="py-2 px-5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-black text-xs transition-transform active:scale-95 cursor-pointer shadow-md"
            >
              استئناف وتشغيل الواجهة
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
