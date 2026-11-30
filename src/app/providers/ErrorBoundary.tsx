import { Component, type ErrorInfo, type ReactNode } from 'react';
import { ErrorState } from '@/components/feedback/States';
import { Button } from '@/components/ui/Button';

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[MUSORA] UI error', error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      const chunkError = /Failed to fetch dynamically imported module|Importing a module script failed/i.test(this.state.error.message);
      return (
        <ErrorState
          title={chunkError ? 'This screen is not available offline yet' : 'This screen crashed'}
          description={chunkError ? 'Reconnect once so MUSORA can cache it, then it will work offline.' : this.state.error.message}
          action={
            <div className="flex gap-2">
              <Button onClick={() => this.setState({ error: null })}>Try again</Button>
              <Button variant="ghost" onClick={() => window.location.reload()}>
                Reload app
              </Button>
            </div>
          }
        />
      );
    }
    return this.props.children;
  }
}
