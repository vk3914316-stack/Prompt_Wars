import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      message: '',
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let readable =
      'An unexpected interface error occurred. Reload to restore your workspace.';
    if (error.message.startsWith('{') && error.message.includes('operationType')) {
      readable =
        'Your learning progress could not be synchronized due to an account permission check. You can continue learning safely.';
    }
    return {
      hasError: true,
      message: readable,
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('LearnMate ErrorBoundary caught error:', error, info);
  }

  handleReset = (): void => {
    this.setState({ hasError: false, message: '' });
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="flex min-h-screen items-center justify-center bg-[#FFFFFF] px-6 py-12 text-[#111827]"
        >
          <div className="max-w-md rounded-xl border border-[#E5E7EB] bg-[#F8F9FB] p-8">
            <h1 className="font-display text-[20px] font-semibold tracking-[-0.02em] text-[#111827]">
              Something went wrong
            </h1>
            <p className="mt-3 text-[14.5px] leading-[1.6] text-[#4B5563]">
              {this.state.message}
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={this.handleReset}
                className="inline-flex min-h-[42px] items-center rounded-lg bg-[#465685] px-4 py-2 text-[14px] font-medium text-white transition-colors hover:bg-[#37456E] cursor-pointer"
              >
                Try again
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex min-h-[42px] items-center rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] px-4 py-2 text-[14px] font-medium text-[#111827] transition-colors hover:bg-[#F3F4F6] cursor-pointer"
              >
                Reload page
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
