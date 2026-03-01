export function ChatListSkeleton() {
  return (
    <div className="chat-list">
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className="chat-item" style={{ pointerEvents: 'none' }}>
          <div className="skeleton" style={{ width: 50, height: 50, borderRadius: '50%', flexShrink: 0 }} />
          <div className="chat-item-info" style={{ gap: 8 }}>
            <div className="skeleton" style={{ width: '60%', height: 14, borderRadius: 4 }} />
            <div className="skeleton" style={{ width: '80%', height: 12, borderRadius: 4 }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function MessageListSkeleton() {
  const widths = [45, 70, 55, 80, 40, 65, 50];
  return (
    <div style={{ padding: '16px 40px', display: 'flex', flexDirection: 'column', gap: 8 }}>
      {widths.map((w, i) => (
        <div
          key={i}
          style={{
            alignSelf: i % 3 === 0 ? 'flex-start' : 'flex-end',
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
          }}
        >
          <div
            className="skeleton"
            style={{
              width: `${w}%`,
              maxWidth: 360,
              height: 42,
              borderRadius: 8,
            }}
          />
        </div>
      ))}
    </div>
  );
}
