const COLORS = [
  '#e17076', '#7bc862', '#6ec9cb', '#e5ca77',
  '#65aadd', '#ee7aae', '#a695e7', '#f4a460',
  '#2ecc71', '#e74c3c', '#9b59b6', '#1abc9c',
];

function hashName(name: string): number {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = ((hash << 5) - hash + name.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0][0].toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function getColorForName(name: string): string {
  return COLORS[hashName(name) % COLORS.length];
}

interface AvatarProps {
  name: string;
  size?: number;
}

export function Avatar({ name, size = 40 }: AvatarProps) {
  const bg = getColorForName(name);
  const initials = getInitials(name);
  const fontSize = size * 0.4;

  return (
    <div
      className="avatar"
      style={{
        width: size,
        height: size,
        minWidth: size,
        backgroundColor: bg,
        borderRadius: '50%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: '#fff',
        fontWeight: 600,
        fontSize,
        lineHeight: 1,
        userSelect: 'none',
      }}
    >
      {initials}
    </div>
  );
}
