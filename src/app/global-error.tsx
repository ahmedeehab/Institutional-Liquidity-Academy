'use client';

/**
 * Last-resort boundary for errors in the root layout itself. It replaces the whole document, so it
 * cannot rely on providers or the stylesheet loading; styles are inline.
 */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: '100dvh',
          display: 'grid',
          placeItems: 'center',
          background: '#0a0e12',
          color: '#ebeff2',
          fontFamily: 'system-ui, sans-serif',
        }}
      >
        <main style={{ maxWidth: 420, padding: 24, textAlign: 'center' }}>
          <h1 style={{ fontSize: 20, marginBottom: 8 }}>The academy could not start</h1>
          <p style={{ color: '#9ea5af', fontSize: 14, lineHeight: 1.5 }}>
            Your data on this device has not been changed. Reload to try again.
          </p>
          <button
            type="button"
            onClick={reset}
            style={{
              marginTop: 16,
              padding: '10px 16px',
              borderRadius: 8,
              border: 0,
              background: '#4ab8e8',
              color: '#0a0e12',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
