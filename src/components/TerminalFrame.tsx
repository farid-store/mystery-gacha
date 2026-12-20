"use client";

export function TerminalFrame({ name }: { name: string }) {
  return (
    <div className="gb-terminal-frame-shell">
      <iframe
        className="gb-terminal-frame"
        src={`/api/terminal-page/${encodeURIComponent(name)}`}
        title="Golden Break Trading Workspace"
        allow="clipboard-read; clipboard-write; fullscreen"
        scrolling="yes"
      />
      <style jsx global>{`
        .gb-shell:has(.gb-terminal-frame-shell) { min-height: 100dvh; }
        .gb-shell:has(.gb-terminal-frame-shell) > .gb-main {
          width: 100%; max-width: none; margin: 0; padding: 0;
          min-height: 0; flex: 1 1 auto;
        }
        .gb-shell:has(.gb-terminal-frame-shell) > .gb-footer { display: block; }
        .gb-terminal-frame-shell {
          width: 100%; height: calc(100dvh - 108px); min-height: 360px;
          overflow: visible; background: transparent;
        }
        .gb-terminal-frame {
          display: block; width: 100%; height: 100%; min-height: 360px;
          border: 0; background: transparent; overflow: auto;
        }
        @media (max-width: 900px) {
          .gb-terminal-frame-shell {
            height: calc(100dvh - 60px - 66px - 34px - env(safe-area-inset-bottom));
            min-height: 320px;
          }
          .gb-terminal-frame { min-height: 320px; }
        }
      `}</style>
    </div>
  );
}
