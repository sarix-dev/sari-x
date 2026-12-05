import React from  react ;
import { createRoot } from  react-dom/client ;
import App from  ./App.tsx ;
import  ./index.css ;
import { registerSariServiceWorker } from  ./services/pushNotificationService.ts ;

function showFatalError(title: string, detail: string) {
  const root = document.getElementById( root );
  if (root) {
    root.innerHTML =
       <div style=padding:16px;color:#fff;background:#18181b;font-family:monospace;white-space:pre-wrap;direction:ltr;text-align:left;min-height:100vh>  +
       <h3 style=color:#f87171;margin:0;margin-bottom:8px>  + title +  </h3>  +
       <div style=font-size:12px;line-height:1.5;color:#e4e4e7>  + detail +  </div>  +
       </div> ;
  }
}

window.addEventListener( error , (event) => {
  const err = event?.error;
  const msg = (err && err.stack) || event?.message || String(event);
  showFatalError( Runtime Error , msg);
});

window.addEventListener( unhandledrejection , (event) => {
  const r = event?.reason;
  const reason = (r && (r.stack || r.message)) || String(event?.reason ||   );
  showFatalError( Unhandled Promise Rejection , reason);
});

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error, info: React.ErrorInfo) {
    showFatalError(
       React Render Error ,
      (error.stack || error.message) +  \n\nComponent Stack:\n  + (info.componentStack ||   )
    );
  }
  render() {
    if (this.state.error) {
      return null;
    }
    return this.props.children;
  }
}

try {
  const p = registerSariServiceWorker();
  if (p && typeof (p as Promise<unknown>).catch ===  function ) {
    (p as Promise<unknown>).catch(() => {});
  }
} catch {}

try {
  createRoot(document.getElementById( root )!).render(
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  );
} catch (e) {
  const err = e as Error;
  showFatalError( Mount Error , (err && err.stack) || String(e));
}

