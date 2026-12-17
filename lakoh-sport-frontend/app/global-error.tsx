"use client";
// Ralat dalam susun atur akar. Fail ini menggantikan seluruh dokumen, jadi gayanya sendiri.

export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  const button = { padding: "10px 18px", borderRadius: 999, border: 0, fontWeight: 600, cursor: "pointer" };
  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", background: "#0b1220", color: "#fff", fontFamily: "system-ui, sans-serif", textAlign: "center" }}>
        <title>Something went wrong · Lakoh Sport</title>
        <main style={{ padding: 24 }}>
          <h1 style={{ fontSize: 24 }}>Something went wrong</h1>
          <p style={{ color: "#b6c0d0" }}>Lakoh Sport couldn&apos;t load. Please try again.</p>
          <button type="button" onClick={() => retry()} style={{ ...button, background: "#c6f833", color: "#0b1220", marginRight: 8 }}>Try again</button>
          <button type="button" onClick={() => window.location.reload()} style={button}>Reload</button>
        </main>
      </body>
    </html>
  );
}
