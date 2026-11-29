import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

/** Prevents uncaught UI render errors from crashing the full application. */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message || 'Unexpected display error.' };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[ErrorBoundary]', error.message, info.componentStack);
  }

  handleReset = (): void => {
    this.setState({ hasError: false, message: '' });
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <main className="container main-content" role="alert">
          <div className="card card-alert">
            <h1 className="section-heading-lg">Something went wrong</h1>
            <p className="body-copy">{this.state.message}</p>
            <button type="button" className="btn btn-primary" onClick={this.handleReset}>
              Reload Assistant View
            </button>
          </div>
        </main>
      );
    }
    return this.props.children;
  }
}

