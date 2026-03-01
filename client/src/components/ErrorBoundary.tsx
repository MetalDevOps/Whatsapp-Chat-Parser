import { Component, type ReactNode, type ErrorInfo } from 'react';

interface Props {
  children: ReactNode;
  fallbackMessage?: string;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ErrorBoundary caught:', error, info.componentStack);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          height: '100%',
          padding: 40,
          textAlign: 'center',
          color: 'var(--text-secondary)',
        }}>
          <h3 style={{ marginBottom: 8 }}>
            {this.props.fallbackMessage || 'Algo deu errado'}
          </h3>
          <p style={{ fontSize: 14, marginBottom: 16, opacity: 0.7 }}>
            {this.state.error?.message}
          </p>
          <button
            className="btn-primary"
            onClick={this.handleReset}
          >
            Tentar novamente
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
