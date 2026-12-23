import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { House } from 'lucide-react';

interface Props {
  children: ReactNode;
  onQuit: () => void;
}

/**
 * If the game screen fails, show what happened and a way back to the title,
 * rather than leaving a blank page. The journey up to the last save is kept.
 */
export default class Crash extends Component<Props, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Emberfold stopped:', error, info.componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return <NoPlay title="Emberfold stopped" detail={error.message} onQuit={this.props.onQuit} />;
  }
}

export function NoPlay({ title, body, detail, onQuit }: { title: string; body?: string; detail?: string; onQuit: () => void }) {
  return (
    <div className="screen title-sky flex items-center justify-center overflow-y-auto p-4 safe">
      <div className="panel rise w-full max-w-md p-5 text-center" role="alert">
        <h2 className="mb-2 text-2xl font-extrabold">{title}</h2>
        <p className="mb-3 leading-relaxed">
          {body ?? 'Something went wrong while drawing the game. Your journey up to the last save is kept on this device.'}
        </p>
        {detail && <p className="mb-4 break-words text-sm text-[var(--muted)]">{detail}</p>}
        <button className="btn btn-primary w-full" onClick={onQuit} autoFocus>
          <House size={18} /> Back to the title
        </button>
      </div>
    </div>
  );
}
